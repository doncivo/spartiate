import type { IsoDateTime } from '../types';
import { CATALOG_ASSISTED_IDS, CATALOG_BODYWEIGHT_LOAD_IDS } from './assisted';
import { DEFAULT_PROGRESSION_CONFIG } from './config';
import { analyzeHistory, isUnconfirmedOutlier } from './estimate1rm';
import type { ExerciseSession, RoutineDay } from './types';
import type { WorkoutSet, WorkoutWithSets } from './session';
import { pausedMsAt, type PauseFields } from './pause';
import { liftedReps } from './setTechnique';

/**
 * Clôture d'une séance (I1-03 ; PRD § 13.5, § 13.8) : résumé (durée, séries, tonnage, records), écarts avec la routine d'origine
 * (« Mettre à jour la routine ? »). Règles pures ; seul le repérage des charges aberrantes (FIX-ABERR) reprend celui du moteur.
 *
 * Tonnage (§ 13.5 « volume hors drop / partielles / chrono ») : somme charge × répétitions des séries de TRAVAIL (`work`) validées qui
 * portent une charge et des répétitions. Échauffement, séries dégressives (`drop`), partielles et chronométrées sont exclus ; une série
 * au poids du corps sans charge saisie compte 0.
 *
 * Records (PR) d'une séance, par exercice, contre l'historique des séances closes antérieures (séries de travail validées) :
 * - `load` : charge la plus lourde jamais soulevée (au moins une répétition) ;
 * - `set-volume` : meilleure série (charge × répétitions).
 * Un exercice sans historique ne donne pas de record (une première fois n'est pas un record ; règle à confirmer par le rôle training).
 * FIX-ABERR (C-005, § 11.5) : une série aberrante non confirmée (> 150 % du 1RM courant, `analyzeHistory`) n'est jamais un record, ni dans
 * la séance, ni comme meilleure valeur antérieure. Les séances de décharge ne sont pas connues ici : elles comptent comme ordinaires.
 */

export interface PersonalRecord {
  readonly exerciseId: string;
  /** Nom figé de la série (D-71, P-09) : affichable même si l'exercice n'existe plus. */
  readonly exerciseName: string;
  readonly kind: 'load' | 'set-volume';
  /** Nouvelle valeur (kg, ou kg × répétitions). */
  readonly value: number;
  /** Meilleure valeur antérieure. */
  readonly previous: number;
  /** Série qui établit le record. */
  readonly setId: string;
}

export interface WorkoutSummary {
  /** Secondes entre le début et la fin ; null tant que la séance est ouverte ou si une date est invalide. */
  readonly durationSec: number | null;
  /** Séries validées, échauffements compris. */
  readonly validatedSets: number;
  /** Séries validées hors échauffement. */
  readonly validatedWorkSets: number;
  /** Séries prévues (non supprimées), échauffements compris. */
  readonly plannedSets: number;
  /** Tonnage en kg (séries `work` validées seulement). */
  readonly tonnageKg: number;
  readonly records: readonly PersonalRecord[];
}

/**
 * Série comptée dans le tonnage : travail, validée, charge et répétitions renseignées, exercice non assisté. FIX-ASSIST (audit C-011) : la charge
 * saisie d'un assisté est l'assistance, jamais une charge soulevée : hors tonnage et hors records (catalogue toujours ; `assisted` : exercices
 * personnalisés assistés passés par l'appelant).
 */
export function countsInTonnage(set: WorkoutSet): boolean {
  return countsWith(set, NONE);
}

const NONE: ReadonlySet<string> = new Set();

function countsWith(set: WorkoutSet, assisted: ReadonlySet<string>): boolean {
  return !CATALOG_ASSISTED_IDS.has(set.exerciseId) && !assisted.has(set.exerciseId) && set.done && set.setKind === 'work' && set.loadKg !== null && set.reps !== null && set.deletedAt === null;
}

/** Tonnage d'une série (0 hors du tonnage). */
export function setTonnageKg(set: WorkoutSet, assisted: ReadonlySet<string> = NONE): number {
  // MYO-0340 (D-1219, D-1222) : mini-séries comprises ; une série gauche/droite compte G + D.
  return countsWith(set, assisted) ? (set.loadKg as number) * (liftedReps(set) as number) : 0;
}

/** Tonnage d'une liste de séries, arrondi au centième (somme de flottants). */
export function tonnageKg(sets: readonly WorkoutSet[], assisted: ReadonlySet<string> = NONE): number {
  return Math.round(sets.reduce((sum, s) => sum + setTonnageKg(s, assisted), 0) * 100) / 100;
}

/** Durée d'une séance close (secondes) ; SESS-0302 (D-658) : temps de pause retiré (cumul, et pause restée ouverte jusqu'à la fin). */
export function workoutDurationSec(workout: PauseFields & { readonly startedAt: string; readonly endedAt: string | null }): number | null {
  if (workout.endedAt === null) return null;
  const start = Date.parse(workout.startedAt);
  const end = Date.parse(workout.endedAt);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  return Math.round(Math.max(0, end - start - pausedMsAt(workout, end)) / 1000);
}

const best = (sets: readonly WorkoutSet[], value: (s: WorkoutSet) => number): { value: number; set: WorkoutSet } | null => {
  let out: { value: number; set: WorkoutSet } | null = null;
  for (const s of sets) {
    const v = value(s);
    if (out === null || v > out.value || (v === out.value && s.position < out.set.position)) out = { value: v, set: s };
  }
  return out;
};

/** Séance la plus récente : après toute séance close (ordre de `analyzeHistory`). */
const LIVE_END = '9999-12-31T23:59:59.999Z' as IsoDateTime;

/**
 * BL-092 : ce que les séries seules ne disent pas d'une séance close antérieure : sa fin (`ended_at`) et les exercices où une décharge a été
 * retenue (lus par le dépôt comme pour le moteur, D-323 (2) : une décharge ne confirme pas une aberrante).
 */
export interface PastSessionMeta {
  readonly endedAt: IsoDateTime;
  readonly deloadExercises: ReadonlySet<string>;
}
const NO_META: ReadonlyMap<string, PastSessionMeta> = new Map();

/**
 * Séances d'un exercice (antérieures puis la séance en cours), pour `analyzeHistory` ; fin d'une séance passée : `ended_at` quand le dépôt le
 * donne (BL-092), sinon sa dernière série validée ; décharge retenue marquée.
 */
function sessionsOf(exerciseId: string, mine: readonly WorkoutSet[], past: readonly WorkoutSet[], meta: ReadonlyMap<string, PastSessionMeta> = NO_META): ExerciseSession[] {
  const groups = new Map<string, WorkoutSet[]>();
  for (const s of [...past, ...mine]) if (s.exerciseId === exerciseId && s.deletedAt === null) groups.set(s.workoutId, [...(groups.get(s.workoutId) ?? []), s]);
  const liveId = mine[0]?.workoutId;
  return [...groups].map(([workoutId, list]) => ({
    workoutId,
    endedAt: workoutId === liveId ? LIVE_END : (meta.get(workoutId)?.endedAt ?? (list.reduce<string>((max, s) => { const at = s.doneAt ?? s.updatedAt; return at > max ? at : max; }, '') as IsoDateTime)),
    difficulty: null,
    sets: list.map((s) => ({ position: s.position, setKind: s.setKind, done: s.done, reps: s.reps, loadKg: s.loadKg, rir: s.rir, ...((s.techniqueParentId ?? null) !== null ? { techniqueParentId: s.techniqueParentId } : {}), ...((s.sides ?? null) !== null ? { sides: s.sides } : {}) })),
    ...(workoutId !== liveId && meta.get(workoutId)?.deloadExercises.has(exerciseId) === true ? { deload: true } : {}),
  }));
}

/**
 * Records de `sets` (une séance) contre `history` (séries des séances closes ANTÉRIEURES, tous exercices confondus ; seules les séries de
 * travail validées avec charge comptent). Un record est strictement supérieur à la meilleure valeur antérieure.
 */
export function personalRecords(
  sets: readonly WorkoutSet[],
  history: readonly WorkoutSet[],
  assisted: ReadonlySet<string> = NONE,
  bodyweighted: ReadonlySet<string> = NONE,
  pastMeta: ReadonlyMap<string, PastSessionMeta> = NO_META,
): PersonalRecord[] {
  const counted = (s: WorkoutSet): boolean => countsWith(s, assisted);
  const records: PersonalRecord[] = [];
  const exercises = [...new Set(sets.filter(counted).map((s) => s.exerciseId))];
  for (const exerciseId of exercises) {
    // FIX-ABERR revue 1 : exercice lesté (catalogue ou `bodyweighted` de l'appelant), aucun repérage sur le lest seul (la saisie, elle, compare
    // la charge totale) : un vrai progrès de lest n'est jamais écarté sans signal.
    const weighted = CATALOG_BODYWEIGHT_LOAD_IDS.has(exerciseId) || bodyweighted.has(exerciseId);
    const outlier = isUnconfirmedOutlier(analyzeHistory(sessionsOf(exerciseId, sets, history, pastMeta), DEFAULT_PROGRESSION_CONFIG, null, { outliers: !weighted }));
    // MYO-0340 (D-1218) : une mini-série n'établit aucun record ; une série gauche/droite compte par son côté le plus faible (`reps`, D-1222).
    const eligible = (s: WorkoutSet): boolean => counted(s) && (s.techniqueParentId ?? null) === null && !outlier(s.workoutId, s.position);
    const mine = sets.filter((s) => eligible(s) && s.exerciseId === exerciseId);
    const past = history.filter((s) => eligible(s) && s.exerciseId === exerciseId);
    if (past.length === 0) continue;
    const kinds: readonly [PersonalRecord['kind'], (s: WorkoutSet) => number][] = [
      ['load', (s) => s.loadKg as number],
      ['set-volume', (s) => (s.loadKg as number) * (s.reps as number)],
    ];
    for (const [kind, value] of kinds) {
      const now = best(mine, value);
      const before = best(past, value);
      if (now && before && now.value > before.value) records.push({ exerciseId, exerciseName: now.set.exerciseName, kind, value: now.value, previous: before.value, setId: now.set.id });
    }
  }
  return records;
}

export function summarizeWorkout(
  workout: WorkoutWithSets,
  history: readonly WorkoutSet[] = [],
  assisted: ReadonlySet<string> = NONE,
  bodyweighted: ReadonlySet<string> = NONE,
  pastMeta: ReadonlyMap<string, PastSessionMeta> = NO_META,
): WorkoutSummary {
  const live = workout.sets.filter((s) => s.deletedAt === null);
  return {
    durationSec: workoutDurationSec(workout),
    validatedSets: live.filter((s) => s.done).length,
    // MYO-0340 (D-1219) : une série myo-reps ou rest-pause entière compte pour une série.
    validatedWorkSets: live.filter((s) => s.done && s.setKind !== 'warmup' && (s.techniqueParentId ?? null) === null).length,
    plannedSets: live.length,
    tonnageKg: tonnageKg(live, assisted),
    records: personalRecords(live, history, assisted, bodyweighted, pastMeta),
  };
}

// -----------------------------------------------------------------------------------------------------------------------------------
// « Mettre à jour la routine ? » (§ 13.8)
// -----------------------------------------------------------------------------------------------------------------------------------

export interface RoutineDiffAdded {
  readonly exerciseId: string;
  readonly exerciseName: string;
  /** Séries hors échauffement de la séance. */
  readonly sets: number;
  /** Cibles reprises de la première série de la séance (null : celles par défaut de la routine). */
  readonly repMin: number | null;
  readonly repMax: number | null;
  readonly restSec: number | null;
}

export interface RoutineDiffRemoved {
  readonly lineId: string;
  readonly exerciseId: string;
  readonly exerciseName: string;
}

export interface RoutineDiffSets {
  readonly lineId: string;
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly from: number;
  readonly to: number;
}

export interface RoutineDiff {
  readonly added: readonly RoutineDiffAdded[];
  readonly removed: readonly RoutineDiffRemoved[];
  readonly setsChanged: readonly RoutineDiffSets[];
  /** Vrai s'il y a au moins un écart : la question n'est posée qu'alors. */
  readonly hasChanges: boolean;
}

const NO_DIFF: RoutineDiff = { added: [], removed: [], setsChanged: [], hasChanges: false };

/**
 * FIX-PROGRAMME (C-003) : séries de la séance d'un exercice réparties entre ses lignes du jour (même exercice sur deux lignes hors groupe, admis
 * par `validateRoutineDay`). Les séries forment des blocs dans l'ordre de la séance (séries consécutives du même exercice hors groupe, ou
 * toutes celles d'un même groupe) ; autant de blocs que de lignes : le bloc n va à la ligne n. Sinon, répartition dans l'ordre des lignes :
 * chaque ligne reçoit au plus ses séries prévues, la dernière reçoit le reste. Jamais le total de l'exercice sur chaque ligne.
 */
function splitAmongLines(lines: readonly RoutineDay['exercises'][number][], blocks: readonly number[]): number[] {
  if (blocks.length === lines.length) return [...blocks];
  let remaining = blocks.reduce((a, b) => a + b, 0);
  return lines.map((l, i) => {
    const take = i === lines.length - 1 ? remaining : Math.min(l.sets, remaining);
    remaining -= take;
    return take;
  });
}

/**
 * Écarts entre la séance et le jour de routine dont elle est partie : exercices ajoutés (dans la séance, absents du jour), retirés (dans
 * le jour, sans aucune série dans la séance ; un remplacement apparaît comme un retrait plus un ajout) et nombre de séries différent. On
 * compare la STRUCTURE de la séance (séries non supprimées hors échauffement, validées ou non) : ce que l'utilisateur a ajouté ou retiré.
 * Un exercice sur plusieurs lignes : séries appariées aux lignes (`splitAmongLines`) ; une ligne sans série est retirée.
 * Séance sans routine, jour absent ou supprimé : aucun écart (la question n'est pas posée). MAX-0340 : séance effort maximal, aucun écart non plus :
 * elle ne retient qu'une série par mouvement principal (D-1246, D-1247), sa structure n'est jamais celle de la routine.
 */
export function routineDiff(workout: WorkoutWithSets, day: RoutineDay | null): RoutineDiff {
  if (workout.maxEffort === true || workout.routineDayId === null || day === null || day.id !== workout.routineDayId || day.deletedAt !== null) return NO_DIFF;
  const lines = day.exercises.filter((l) => l.deletedAt === null).sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  const counts = new Map<string, { name: string; count: number; first: WorkoutSet; blocks: number[] }>();
  let previous: { exerciseId: string; circuitId: string | null } | null = null;
  const groupBlock = new Map<string, number>();
  // C-010 : un exercice fait seulement en dégressives ou partielles a été fait (ni retiré ni modifié).
  const withExtraSets = new Set<string>();
  for (const s of [...workout.sets].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))) {
    // C-010 : seules les séries de travail et chronométrées forment la structure (échauffement, dégressive et partielle exclues).
    if (s.deletedAt === null && (s.setKind === 'drop' || s.setKind === 'partial')) withExtraSets.add(s.exerciseId);
    // MYO-0340 (D-1219) : une mini-série ne forme pas la structure (la série entière compte pour une).
    if (s.deletedAt !== null || (s.setKind !== 'work' && s.setKind !== 'timed') || (s.techniqueParentId ?? null) !== null) continue;
    const circuitId = s.circuitId ?? null;
    const entry = counts.get(s.exerciseId) ?? { name: s.exerciseName, count: 0, first: s, blocks: [] };
    counts.set(s.exerciseId, entry);
    entry.count += 1;
    const key = circuitId === null ? null : `${circuitId} ${s.exerciseId}`;
    const known = key === null ? undefined : groupBlock.get(key);
    if (known !== undefined) entry.blocks[known] = (entry.blocks[known] ?? 0) + 1;
    else if (circuitId === null && previous !== null && previous.exerciseId === s.exerciseId && previous.circuitId === null) entry.blocks[entry.blocks.length - 1] = (entry.blocks[entry.blocks.length - 1] ?? 0) + 1;
    else {
      if (key !== null) groupBlock.set(key, entry.blocks.length);
      entry.blocks.push(1);
    }
    previous = { exerciseId: s.exerciseId, circuitId };
  }
  const inRoutine = new Set(lines.map((l) => l.exerciseId));
  const added: RoutineDiffAdded[] = [...counts]
    .filter(([id]) => !inRoutine.has(id))
    .map(([exerciseId, e]) => ({ exerciseId, exerciseName: e.name, sets: e.count, repMin: e.first.targetRepsMin, repMax: e.first.targetRepsMax, restSec: e.first.targetRestSec }));
  const done = new Map<string, number>();
  for (const exerciseId of inRoutine) {
    const own = lines.filter((l) => l.exerciseId === exerciseId);
    const shares = splitAmongLines(own, counts.get(exerciseId)?.blocks ?? []);
    own.forEach((l, i) => done.set(l.id, shares[i] ?? 0));
  }
  const doneOnlyExtra = (l: (typeof lines)[number]): boolean => withExtraSets.has(l.exerciseId) && !counts.has(l.exerciseId);
  const removed: RoutineDiffRemoved[] = lines.filter((l) => (done.get(l.id) ?? 0) === 0 && !doneOnlyExtra(l)).map((l) => ({ lineId: l.id, exerciseId: l.exerciseId, exerciseName: l.exerciseName }));
  const setsChanged: RoutineDiffSets[] = lines.flatMap((l) => {
    const to = done.get(l.id) ?? 0;
    return to > 0 && to !== l.sets ? [{ lineId: l.id, exerciseId: l.exerciseId, exerciseName: l.exerciseName, from: l.sets, to }] : [];
  });
  return { added, removed, setsChanged, hasChanges: added.length + removed.length + setsChanged.length > 0 };
}
