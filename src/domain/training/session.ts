import type { DeviceId, Hlc, IsoDateTime } from '../types';
import { REPS_MAX, RIR_MAX } from './routineRules';
import type { Difficulty, ExerciseMetric, RoutineExerciseSpec } from './types';

/**
 * Séance active (PRD § 13.1–13.4, 13.7–13.8 ; I1-02, D-27, D-71). Module pur, sans horloge ni stockage : le temps est toujours un argument.
 *
 * Une séance ouverte est LOCALE (jamais publiée avant clôture, I1-03). Les références à la routine, au jour et à l'exercice sont logiques
 * (aucune clé étrangère) ; `exerciseName` fige le nom à l'ajout. Aucune cible de progression n'est inventée ici (I2) : les valeurs par
 * défaut de saisie ne sont que celles de la routine ou de la séance copiée.
 */

export const SET_KINDS = ['warmup', 'work', 'drop', 'partial', 'timed'] as const;
export const WORKOUT_SOURCES = ['empty', 'routine', 'copy'] as const;
export type SetKind = (typeof SET_KINDS)[number];
export type WorkoutSource = (typeof WORKOUT_SOURCES)[number];
/** MYO-0340 (D-1170, D-1216) : technique d'une série de travail (`workout_set.technique`, migration 0030) ; `set_kind` reste inchangé. */
export const SET_TECHNIQUES = ['myo', 'rest_pause'] as const;
export type SetTechnique = (typeof SET_TECHNIQUES)[number];
/** MYO-0340 (D-1221) : répétitions (ou secondes) de chaque côté d'une série d'un exercice unilatéral. */
export interface SetSides {
  readonly left: number;
  readonly right: number;
}

export const LOAD_MAX_KG = 1000;
export const DURATION_MAX_SEC = 36_000;
/** MOTEUR-0307 (BL-112) : distance maximale d'une série (100 km), en mètres ; même borne que `setDistance` (DATA-0293). */
export const DISTANCE_MAX_M = 100_000;
/** Durée maximale d'un repos programmé ou prolongé (secondes). */
export const REST_TIMER_MAX_SEC = 3600;
/** Prolongation d'un repos par « +30 s ». */
export const REST_EXTEND_SEC = 30;
/**
 * Séries d'une séance, au plus (I1-03) : la séance close et toutes ses séries partent en un groupe de même hlc, qui doit tenir dans un
 * appel d’ajout au journal (1 Mio chiffré, ADR 0011) ; 200 séries en occupent moins du tiers (test de la borne).
 */
export const WORKOUT_SETS_MAX = 200;
/** Séance ouverte abandonnée (supprimée logiquement, jamais publiée) effacée physiquement au démarrage d'une séance après ce délai. */
export const ABANDONED_WORKOUT_KEEP_MS = 30 * 86_400_000;

interface RowMeta {
  readonly createdAt: IsoDateTime;
  readonly updatedAt: IsoDateTime;
  readonly deletedAt: IsoDateTime | null;
  readonly deviceId: DeviceId;
  readonly hlc: Hlc;
}

export interface Workout extends RowMeta {
  readonly id: string;
  /** Référence logique (aucune clé étrangère) ; null hors départ depuis une routine. */
  readonly routineId: string | null;
  readonly routineDayId: string | null;
  readonly name: string;
  readonly startedAt: IsoDateTime;
  /** Null tant que la séance est ouverte (clôture : I1-03). */
  readonly endedAt: IsoDateTime | null;
  readonly source: WorkoutSource;
  readonly copiedFromWorkoutId: string | null;
  /** Date de fin du repos en cours (ISO UTC) ; null sans repos. Seule source du temps restant. */
  readonly restTimerEndAt: IsoDateTime | null;
  /** Durée totale du dernier repos lancé (secondes). */
  readonly restTimerSeconds: number;
  readonly notes: string;
  /** SESS-0302 (migration 0024, D-658) : début de la pause en cours (ISO UTC) ; absent ou null : pas de pause. Toujours null sur une séance close. */
  readonly pausedAt?: IsoDateTime | null;
  /** SESS-0302 : cumul des pauses terminées (ms) ; absent : 0 (ligne, export ou journal d'avant la 0024). */
  readonly pausedMs?: number;
  /** MAX-0340 (migration 0031, D-1250) : séance effort maximal ; absent : séance ordinaire. */
  readonly maxEffort?: boolean;
  /** MAX-0340 (D-1435) : exercices prévus par le test, seuls à recaler leur 1RM ; absent : séance ordinaire, ou liste illisible (aucun recalage) ; vide : plus aucun mouvement testé. */
  readonly maxEffortExercises?: readonly string[];
}

export interface WorkoutSet extends RowMeta {
  readonly id: string;
  readonly workoutId: string;
  /** Référence logique à un exercice embarqué (kebab-case) ou personnalisé (UUID) ; `exerciseName` en fige le nom (D-71). */
  readonly exerciseId: string;
  readonly exerciseName: string;
  /** Rang de la série dans la séance (0, 1, 2…, contigu, les séries d'un exercice sont voisines). */
  readonly position: number;
  readonly setKind: SetKind;
  readonly targetRepsMin: number | null;
  readonly targetRepsMax: number | null;
  readonly targetLoadKg: number | null;
  readonly targetRestSec: number | null;
  readonly reps: number | null;
  readonly loadKg: number | null;
  readonly durationSec: number | null;
  readonly rir: number | null;
  readonly done: boolean;
  readonly doneAt: IsoDateTime | null;
  /** Dernière correction d'une série d'une séance close (§ 13.8, I1-03) ; absent ou null : jamais corrigée. */
  readonly correctedAt?: IsoDateTime | null;
  /** I2-01 : difficulté Facile / Juste / Dur de l'exercice dans la séance, portée par chacune de ses séries ; absent ou null : non saisie. */
  readonly difficulty?: Difficulty | null;
  /** I6-03 : identifiant du groupe (superset, triset, circuit) de l'exercice dans la séance ; absent ou null : exercice hors groupe. Publié avec la séance close. */
  readonly circuitId?: string | null;
  /** I6-03 : repos entre deux exercices du groupe (secondes, 0 = aucun) ; porté par chaque série du groupe, null hors groupe. */
  readonly circuitRestSec?: number | null;
  /** DATA-0293 (BL-135, D-481) : série ajoutée en séance, en plus du programme ; absent ou null : série du programme (ou séance d'avant). */
  readonly added?: boolean | null;
  /** DATA-0293 (C-072, Q-13 B) : valeurs d'avant la dernière correction ; absent ou null : jamais corrigée (ou d'avant). */
  readonly correctedFrom?: { readonly reps: number | null; readonly loadKg: number | null; readonly durationSec: number | null; readonly rir: number | null; readonly distanceM?: number | null; readonly sides?: { readonly left: number; readonly right: number } } | null;
  /** DATA-0293 (BL-112) : distance parcourue en mètres (exercice à distance) ; absent ou null : non saisie. */
  readonly distanceM?: number | null;
  /**
   * MYO-0340 (D-1170, migration 0030) : technique de la série (myo-reps, rest-pause) ; absent ou null : série ordinaire. Sur une mini-série,
   * `techniqueParentId` désigne la série d'activation (ou initiale) ; absent ou null : activation, ou série ordinaire.
   */
  readonly technique?: SetTechnique | null;
  readonly techniqueParentId?: string | null;
  /** MYO-0340 (D-1221, D-1222) : côtés gauche/droite ; `reps` (ou `durationSec`) porte le plus faible. Absent ou null : un seul chiffre (série d'avant). */
  readonly sides?: SetSides | null;
}

export interface WorkoutWithSets extends Workout {
  /** Séries non supprimées, par `position`. */
  readonly sets: readonly WorkoutSet[];
}

// -----------------------------------------------------------------------------------------------------------------------------------
// Saisie
// -----------------------------------------------------------------------------------------------------------------------------------

/** Valeurs saisies d'une série (null : non renseigné). */
export interface SetEntry {
  readonly reps: number | null;
  readonly loadKg: number | null;
  readonly durationSec: number | null;
  readonly rir: number | null;
  /** MOTEUR-0307 (BL-112) : distance (m) d'un exercice de distance ; absent : inchangée (pas une valeur de la saisie). */
  readonly distanceM?: number | null;
  /** MYO-0340 (D-1221) : côtés gauche/droite ; absent : inchangés ; null : effacés. Les répétitions (ou la durée) valent le plus faible. */
  readonly sides?: SetSides | null;
}

export type SetEntryIssue = 'reps' | 'load' | 'duration' | 'rir' | 'distance' | 'sides' | 'empty';

const isInt = (n: number, min: number, max: number): boolean => Number.isInteger(n) && n >= min && n <= max;

/** Bornes de chaque valeur renseignée (sans exiger qu'une valeur le soit) : sert à corriger une série sans la valider. */
export function validateSetBounds(entry: SetEntry): SetEntryIssue[] {
  const issues: SetEntryIssue[] = [];
  if (entry.reps !== null && !isInt(entry.reps, 1, REPS_MAX)) issues.push('reps');
  if (entry.loadKg !== null && !(Number.isFinite(entry.loadKg) && entry.loadKg >= 0 && entry.loadKg <= LOAD_MAX_KG)) issues.push('load');
  if (entry.durationSec !== null && !isInt(entry.durationSec, 1, DURATION_MAX_SEC)) issues.push('duration');
  if (entry.rir !== null && !isInt(entry.rir, 0, RIR_MAX)) issues.push('rir');
  const d = entry.distanceM;
  if (d !== undefined && d !== null && !(Number.isFinite(d) && d > 0 && d <= DISTANCE_MAX_M)) issues.push('distance');
  // MYO-0340 (D-1222) : côtés entiers dans les bornes de la valeur qu'ils portent ; la valeur enregistrée est le plus faible.
  const sides = entry.sides;
  if (sides !== undefined && sides !== null) {
    const timed = entry.durationSec !== null;
    const max = timed ? DURATION_MAX_SEC : REPS_MAX;
    const value = timed ? entry.durationSec : entry.reps;
    if (!isInt(sides.left, 1, max) || !isInt(sides.right, 1, max) || value !== Math.min(sides.left, sides.right)) issues.push('sides');
  }
  return issues;
}

/**
 * Règles de validation d'une série : bornes, et au moins des répétitions ou une durée ; une série chronométrée exige une durée. Il n'y a
 * jamais de validation implicite : une série sans saisie ne devient pas une série de travail réussie.
 */
export function validateSetEntry(entry: SetEntry, kind: SetKind): SetEntryIssue[] {
  const issues = validateSetBounds(entry);
  if (kind === 'timed') {
    if (entry.durationSec === null && !issues.includes('duration')) issues.push('duration');
  } else if (entry.reps === null && entry.durationSec === null && (entry.distanceM ?? null) === null) {
    issues.push('empty');
  }
  return issues;
}

/**
 * SEANCE-0292 (C-078, D-521) : saisie en cours d'une série à faire gardée en base (séance ouverte, jamais publiée avant la clôture). Seuls les
 * champs lisibles et dans leurs bornes sont gardés (vide : null) ; un champ illisible n'écrit rien. La série reste à faire.
 */
type NumericEntryKey = Exclude<keyof SetEntry, 'sides'>;
export function draftEntryPatch(fields: { readonly [K in NumericEntryKey]?: number | null | undefined }): Partial<SetEntry> {
  const out: { -readonly [K in NumericEntryKey]?: number | null } = {};
  for (const key of ['reps', 'loadKg', 'durationSec', 'rir', 'distanceM'] as const) {
    const value = fields[key];
    if (value === undefined) continue;
    const probe: SetEntry = { reps: null, loadKg: null, durationSec: null, rir: null, [key]: value };
    if (value === null || validateSetBounds(probe).length === 0) out[key] = value;
  }
  return out;
}

/**
 * SEANCE-0292 (C-072, D-520) : correction d'une série validée. Un exercice à charge (`load-reps`) dont la série avait une charge ne la perd
 * pas à la correction (vider la charge la sortirait du tonnage et du 1RM sans le dire) ; la modifier reste permis. Les autres métriques (lest,
 * assistance, durée) peuvent revenir à vide.
 */
export type CorrectionIssue = 'load-cleared';
export function correctionIssues(before: SetEntry, after: SetEntry, metric: ExerciseMetric): CorrectionIssue[] {
  return metric === 'load-reps' && before.loadKg !== null && after.loadKg === null ? ['load-cleared'] : [];
}

/** Valeurs actuellement saisies (jamais les cibles). */
export function entryOf(set: WorkoutSet): SetEntry {
  return { reps: set.reps, loadKg: set.loadKg, durationSec: set.durationSec, rir: set.rir };
}

/**
 * Pré-remplissage de la saisie : la valeur déjà saisie, sinon la cible explicite de la routine ou de la séance copiée. Une plage de
 * répétitions n'est pas pré-remplie (choisir une borne serait inventer une cible) ; une cible unique l'est.
 */
export function defaultEntry(set: WorkoutSet): SetEntry {
  const single = set.targetRepsMin !== null && set.targetRepsMin === set.targetRepsMax ? set.targetRepsMin : null;
  const timed = set.setKind === 'timed';
  return {
    reps: set.reps ?? (timed ? null : single),
    loadKg: set.loadKg ?? set.targetLoadKg,
    durationSec: set.durationSec ?? (timed ? single : null),
    rir: set.rir,
  };
}

// -----------------------------------------------------------------------------------------------------------------------------------
// Plans de départ
// -----------------------------------------------------------------------------------------------------------------------------------

/** Série à créer au démarrage ; les identifiants et horodatages sont ajoutés par le repository. */
export interface PlannedSet {
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly setKind: SetKind;
  readonly targetRepsMin: number | null;
  readonly targetRepsMax: number | null;
  readonly targetLoadKg: number | null;
  readonly targetRestSec: number | null;
  /** I6-03 : groupe de la série (copie d'une séance passée : l'identifiant de la source, remplacé par un neuf au démarrage) ; absent : hors groupe. */
  readonly circuitId?: string | null;
  readonly circuitRestSec?: number | null;
}

/**
 * Séries d'un jour de routine : lignes par position, `sets` séries de travail chacune, cibles de la routine, aucune charge. I6-03b : les lignes d'un
 * même groupe (au moins deux lignes portant le même `circuitId`) forment un bloc à la place de la première, séries alternées tour par tour (A1 B1 A2
 * B2 ; une ligne sans série dans un tour est sautée), chaque série portant l'identifiant de la routine (remplacé par un neuf au démarrage) et le
 * repos entre exercices. Un identifiant porté par une seule ligne : ligne libre.
 */
export function planFromRoutineDay(lines: readonly RoutineExerciseSpec[]): PlannedSet[] {
  const sorted = [...lines].sort((a, b) => a.position - b.position);
  const membersOf = new Map<string, RoutineExerciseSpec[]>();
  for (const line of sorted) if (line.circuitId) membersOf.set(line.circuitId, [...(membersOf.get(line.circuitId) ?? []), line]);
  const grouped = (line: RoutineExerciseSpec): readonly RoutineExerciseSpec[] | null => {
    const members = line.circuitId ? membersOf.get(line.circuitId) : undefined;
    return members !== undefined && members.length >= 2 ? members : null;
  };
  const setOf = (line: RoutineExerciseSpec, inGroup: boolean): PlannedSet => ({
    exerciseId: line.exerciseId,
    exerciseName: line.exerciseName,
    setKind: 'work',
    targetRepsMin: line.repMin,
    targetRepsMax: line.repMax,
    targetLoadKg: null,
    targetRestSec: line.restSec,
    ...(inGroup ? { circuitId: line.circuitId as string, circuitRestSec: line.circuitRestSec ?? 0 } : {}),
  });
  const placed = new Set<string>();
  const out: PlannedSet[] = [];
  for (const line of sorted) {
    const members = grouped(line);
    if (members === null) {
      out.push(...Array.from({ length: line.sets }, () => setOf(line, false)));
      continue;
    }
    const id = line.circuitId as string;
    if (placed.has(id)) continue;
    placed.add(id);
    const rounds = Math.max(...members.map((m) => m.sets));
    for (let round = 0; round < rounds; round += 1) for (const m of members) if (round < m.sets) out.push(setOf(m, true));
  }
  return out;
}

/**
 * Copie d'une séance passée (§ 13.8) et rejeu (I6-03) : séries validées, dans l'ordre ; les dernières valeurs deviennent les cibles, jamais des séries
 * faites. Les groupes de circuit sont conservés (même ordre alterné, même repos) tant qu'au moins deux exercices du groupe ont des séries validées ;
 * sinon le groupe est dissous.
 */
export function planFromPastWorkout(past: WorkoutWithSets): PlannedSet[] {
  // MYO-0340 (D-1172) : une mini-série n'est pas recopiée ; l'activation (ou la série initiale) redevient une série normale.
  const done = [...past.sets].filter((s) => s.done && (s.techniqueParentId ?? null) === null).sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  const exercisesOf = new Map<string, Set<string>>();
  for (const s of done) if (s.circuitId) exercisesOf.set(s.circuitId, (exercisesOf.get(s.circuitId) ?? new Set<string>()).add(s.exerciseId));
  return done.map((s): PlannedSet => {
    const target = s.setKind === 'timed' ? s.durationSec : s.reps;
    const grouped = s.circuitId ? (exercisesOf.get(s.circuitId)?.size ?? 0) >= 2 : false;
    return {
      exerciseId: s.exerciseId,
      exerciseName: s.exerciseName,
      setKind: s.setKind,
      targetRepsMin: target,
      targetRepsMax: target,
      targetLoadKg: s.loadKg,
      targetRestSec: s.targetRestSec,
      ...(grouped ? { circuitId: s.circuitId as string, circuitRestSec: s.circuitRestSec ?? null } : {}),
    };
  });
}

// -----------------------------------------------------------------------------------------------------------------------------------
// Lecture : blocs, résumé, repos, reprise
// -----------------------------------------------------------------------------------------------------------------------------------

export interface ExerciseBlock {
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly sets: readonly WorkoutSet[];
}

const byPosition = (a: WorkoutSet, b: WorkoutSet): number => a.position - b.position || a.id.localeCompare(b.id);

/** Séries regroupées par exercice, dans l'ordre de la première série de chacun. */
export function groupByExercise(sets: readonly WorkoutSet[]): ExerciseBlock[] {
  const blocks = new Map<string, { exerciseId: string; exerciseName: string; sets: WorkoutSet[] }>();
  for (const set of [...sets].sort(byPosition)) {
    const block = blocks.get(set.exerciseId) ?? { exerciseId: set.exerciseId, exerciseName: set.exerciseName, sets: [] };
    block.sets.push(set);
    blocks.set(set.exerciseId, block);
  }
  return [...blocks.values()];
}

export interface SetsSummary {
  /** Séries validées / prévues (échauffements compris). */
  readonly validated: number;
  readonly planned: number;
  /** Séries hors échauffement. */
  readonly validatedWork: number;
  readonly plannedWork: number;
}

export function summarizeSets(sets: readonly WorkoutSet[]): SetsSummary {
  const work = sets.filter((s) => s.setKind !== 'warmup');
  return {
    validated: sets.filter((s) => s.done).length,
    planned: sets.length,
    validatedWork: work.filter((s) => s.done).length,
    plannedWork: work.length,
  };
}

/** Temps de repos restant en ms, recalculé depuis la date de fin (jamais un compteur) ; 0 si absente, invalide ou écoulée. */
export function restRemainingMs(endAtIso: string | null, nowMs: number): number {
  if (endAtIso === null) return 0;
  const end = Date.parse(endAtIso);
  return Number.isNaN(end) ? 0 : Math.max(0, end - nowMs);
}

/** Valide une durée de repos en secondes (entier de 1 à `REST_TIMER_MAX_SEC`). */
export const isRestSeconds = (seconds: number): boolean => isInt(seconds, 1, REST_TIMER_MAX_SEC);

/** Date de fin d'un repos démarré à `nowMs`. */
export function restEndAt(nowMs: number, seconds: number): IsoDateTime {
  return new Date(nowMs + seconds * 1000).toISOString() as IsoDateTime;
}

/** Prolonge le repos : depuis l'échéance en cours si elle est future, sinon depuis maintenant. */
export function extendRestEnd(endAtIso: string | null, nowMs: number, addSec: number = REST_EXTEND_SEC): IsoDateTime {
  const end = endAtIso === null ? Number.NaN : Date.parse(endAtIso);
  const base = !Number.isNaN(end) && end > nowMs ? end : nowMs;
  return new Date(base + addSec * 1000).toISOString() as IsoDateTime;
}

export interface RestState {
  readonly endAt: IsoDateTime;
  readonly remainingMs: number;
  readonly expired: boolean;
}

export interface ResumeState {
  readonly workout: Workout;
  /** Séries par position. */
  readonly sets: readonly WorkoutSet[];
  readonly blocks: readonly ExerciseBlock[];
  readonly summary: SetsSummary;
  /** Première série non validée, dans l'ordre ; null si tout est validé. */
  readonly nextSetId: string | null;
  /** Null sans repos enregistré. */
  readonly rest: RestState | null;
}

/** État à restaurer à la réouverture de l'app (verrouillage, fermeture forcée, redémarrage) ; null sans séance ouverte. */
export function resumeState(workout: WorkoutWithSets | null, nowMs: number): ResumeState | null {
  if (workout === null) return null;
  const { sets: rawSets, ...header } = workout;
  const sets = [...rawSets].sort(byPosition);
  const remainingMs = restRemainingMs(header.restTimerEndAt, nowMs);
  return {
    workout: header,
    sets,
    blocks: groupByExercise(sets),
    summary: summarizeSets(sets),
    nextSetId: sets.find((s) => !s.done)?.id ?? null,
    rest: header.restTimerEndAt === null ? null : { endAt: header.restTimerEndAt, remainingMs, expired: remainingMs === 0 },
  };
}
