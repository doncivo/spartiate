import type { IsoDateTime } from '../types';
import { isAssistedEquipment } from './assisted';
import { confidenceOf } from './confidence';
import { DEFAULT_PROGRESSION_CONFIG } from './config';
import { bodyLoadOf, isUnconfirmedOutlier, analyzeHistory, type BodyLoad } from './estimate1rm';
import { boundedMaxEffortEstimates } from './maxEffort';
import { isMiniSet, isTechniqueLead } from './setTechnique';
import type { Difficulty, Exercise, ExerciseSession, HistorySet } from './types';

/**
 * ERGO-02 : chiffres de la fiche exercice (aperçu Fiche-apres, PC-Fiche-apres), lus de l'historique clos de l'exercice. Aucune règle neuve :
 * le 1RM estimé et sa confiance sont ceux du moteur (`analyzeHistory`, `current1rmFromSessions` via `boundedMaxEffortEstimates`, `confidenceOf`, config du PRD) ; le reste est
 * une lecture (meilleure série validée, séances récentes). Module pur (déplacé de l'écran en ERGO-02b), importé directement par la fiche
 * (hors de l'index du domaine) : il reste à la demande, avec elle.
 */

export type SheetOneRm =
  | { readonly kind: 'value'; readonly kg: number; readonly confidence: number; readonly sessions: number; /** Q-222 B (D-1408) : exercice lesté, lest équivalent à `kg` (charge totale). */ readonly ballastKg?: number }
  | { readonly kind: 'none'; readonly reason: 'noHistory' | 'noValid' | 'notLoad' | 'bodyweight' | 'assisted' };

export interface SheetRecord {
  readonly loadKg: number;
  readonly reps: number;
  readonly endedAt: IsoDateTime;
}

/** Évolution du 1RM estimé : une valeur par séance valide des 8 dernières semaines, de la plus ancienne à la plus récente. */
export interface SheetTrend {
  readonly values: readonly number[];
  /** SEANCE-0307 (§ 14.2 a) : mêmes valeurs avec la fin de leur séance (axe du temps et tableau du graphique). */
  readonly points: readonly { readonly endedAt: IsoDateTime; readonly kg: number }[];
  readonly deltaKg: number;
}

/** Séries de travail validées d'une séance, groupées par charge consécutive (« 67,5 × 8, 8, 7 »). */
export interface SheetSession {
  readonly workoutId: string;
  readonly endedAt: IsoDateTime;
  readonly difficulty: Difficulty | null;
  readonly deload: boolean;
  /** Q-152 A (D-1327) : `minis` : mini-séries validées qui suivent l'activation, dernière série du groupe (nombre, répétitions cumulées). */
  readonly groups: readonly { readonly loadKg: number | null; readonly reps: readonly number[]; readonly minis?: { readonly count: number; readonly reps: number } }[];
}

export interface SheetStats {
  readonly oneRm: SheetOneRm;
  readonly record: SheetRecord | null;
  /** Null : moins de deux séances valides en 8 semaines. */
  readonly trend: SheetTrend | null;
  /** Séances closes ayant au moins une série de travail validée, de la plus récente à la plus ancienne. */
  readonly sessions: readonly SheetSession[];
}

/** COURBE-0330 : raisons pour lesquelles un exercice n'a ni 1RM ni courbe (hors historique). */
export type SheetUnavailable = 'notLoad' | 'bodyweight' | 'assisted';

export const TREND_DAYS = 56;
const DAY_MS = 86_400_000;

const byRecent = (a: { readonly endedAt: string }, b: { readonly endedAt: string }): number => (a.endedAt < b.endedAt ? 1 : a.endedAt > b.endedAt ? -1 : 0);

/** Séries de travail validées (répétitions saisies) d'une séance, dans l'ordre des séries. */
// MYO-0340 (D-1218) : une mini-série n'est ni une meilleure série ni un record.
const workSets = (session: ExerciseSession): HistorySet[] => session.sets.filter((s) => s.done && s.setKind === 'work' && s.reps !== null && (s.techniqueParentId ?? null) === null).sort((a, b) => a.position - b.position);

/** Série retenue pour un record : charge et répétitions renseignées. */
export type RecordSet = HistorySet & { readonly loadKg: number; readonly reps: number };

/**
 * COURBE-0330 (D-1025) : séries d'une séance retenues pour les records de la fiche (règle de `sheetRecord`, partagée avec la courbe de
 * l'exercice, jamais copiée) : séries de travail validées avec répétitions, charge > 0, hors aberrantes non confirmées de `history` ; dans
 * l'ordre des positions. `outliers: false` : aucun repérage (exercice lesté).
 */
export function recordSetsOf(history: readonly ExerciseSession[], options: { readonly outliers?: boolean } = {}): (session: ExerciseSession) => RecordSet[] {
  const outlier = isUnconfirmedOutlier(analyzeHistory(history, DEFAULT_PROGRESSION_CONFIG, null, { outliers: options.outliers !== false }));
  return (session) => workSets(session).filter((set): set is RecordSet => !outlier(session.workoutId, set.position) && set.loadKg !== null && set.loadKg > 0);
}

/**
 * Record de la fiche : charge la plus lourde d'une série de travail validée, puis le plus de répétitions à cette charge ; à égalité, la séance
 * la plus ancienne l'a établi. Charge nulle ou absente : jamais un record. Null : aucune série retenue. FIX-ABERR (C-005) : une série aberrante
 * non confirmée (`analyzeHistory`) n'est jamais le record ; `outliers: false` (exercice lesté, revue 1) : aucun repérage sur le lest seul.
 */
export function sheetRecord(history: readonly ExerciseSession[], options: { readonly outliers?: boolean } = {}): SheetRecord | null {
  let record: SheetRecord | null = null;
  const retained = recordSetsOf(history, options);
  for (const session of [...history].sort(byRecent)) {
    for (const set of retained(session)) {
      if (record === null || set.loadKg > record.loadKg || (set.loadKg === record.loadKg && set.reps >= record.reps)) record = { loadKg: set.loadKg, reps: set.reps, endedAt: session.endedAt };
    }
  }
  return record;
}

/** Exercice vu par la fiche ; `equipment` absent : non assisté. */
type SheetExercise = Pick<Exercise, 'metric' | 'bodyweightFraction'> & { readonly equipment?: readonly string[] };

/**
 * COURBE-0330 : exercice sans 1RM ni courbe, quel que soit l'historique (raison) ; null : exercice à charge. Q-222 B (D-1408) : un exercice lesté a un
 * 1RM en charge totale dès que le poids de corps (`bodyweightKg`) est connu ; sans lui, `bodyweight`.
 */
export function loadUnavailable(exercise: SheetExercise, bodyweightKg: number | null = null): SheetUnavailable | null {
  if (exercise.metric !== 'load-reps') return 'notLoad';
  // FIX-ASSIST (audit C-011) : la charge saisie d'un assisté est l'assistance : ni 1RM ni record de charge.
  if (isAssistedEquipment(exercise.equipment)) return 'assisted';
  if (exercise.bodyweightFraction && bodyLoadOf(exercise, bodyweightKg) === null) return 'bodyweight';
  return null;
}

/** Lest équivalent à une charge totale (Q-222 B, D-1408), jamais négatif. */
export const ballastOf = (totalKg: number, baseKg: number): number => Math.max(0, totalKg - baseKg);

function oneRmOf(history: readonly ExerciseSession[], exercise: SheetExercise, now: IsoDateTime, bodyweightKg: number | null, body: BodyLoad | null): SheetOneRm {
  const unavailable = loadUnavailable(exercise, bodyweightKg);
  if (unavailable !== null) return { kind: 'none', reason: unavailable };
  if (history.length === 0) return { kind: 'none', reason: 'noHistory' };
  // Q-165 C (D-1343) : séance effort maximal bornée comme le recalage, un seul 1RM partout.
  const { estimates, current1rmKg: kg } = boundedMaxEffortEstimates(history, DEFAULT_PROGRESSION_CONFIG, body);
  if (kg === null) return { kind: 'none', reason: 'noValid' };
  return { kind: 'value', kg, confidence: confidenceOf(estimates, now, DEFAULT_PROGRESSION_CONFIG), sessions: estimates.length, ...(body === null ? {} : { ballastKg: ballastOf(kg, body.baseKg) }) };
}

export function sheetStats(history: readonly ExerciseSession[], exercise: SheetExercise, now: IsoDateTime, bodyweightKg: number | null = null): SheetStats {
  const body = bodyLoadOf({ bodyweightFraction: exercise.bodyweightFraction }, bodyweightKg);
  const sessions: SheetSession[] = [];
  for (const session of [...history].sort(byRecent)) {
    const work = workSets(session);
    if (work.length === 0) continue;
    // Q-152 A (D-1327) : chaque mini-série validée revient à l'activation qui la précède (position), comme dans l'historique.
    const leads = work.filter(isTechniqueLead);
    const minis = new Map<number, { count: number; reps: number }>();
    for (const mini of session.sets.filter((s) => s.done && isMiniSet(s) && s.reps !== null)) {
      const lead = leads.filter((l) => l.position < mini.position && l.technique === mini.technique).at(-1);
      if (lead === undefined) continue;
      const now = minis.get(lead.position) ?? { count: 0, reps: 0 };
      minis.set(lead.position, { count: now.count + 1, reps: now.reps + (mini.reps ?? 0) });
    }
    const groups: { loadKg: number | null; reps: number[]; minis?: { count: number; reps: number } }[] = [];
    for (const set of work) {
      const last = groups.at(-1);
      if (last !== undefined && last.minis === undefined && last.loadKg === set.loadKg) last.reps.push(set.reps as number);
      else groups.push({ loadKg: set.loadKg, reps: [set.reps as number] });
      const own = minis.get(set.position);
      const current = groups.at(-1);
      if (own !== undefined && current !== undefined) current.minis = own;
    }
    sessions.push({ workoutId: session.workoutId, endedAt: session.endedAt, difficulty: session.difficulty, deload: session.deload === true, groups });
  }
  const oneRm = oneRmOf(history, exercise, now, bodyweightKg, body);
  let trend: SheetTrend | null = null;
  if (oneRm.kind === 'value') {
    const from = Date.parse(now) - TREND_DAYS * DAY_MS;
    const points = boundedMaxEffortEstimates(history, DEFAULT_PROGRESSION_CONFIG, body)
      .estimates.filter((e) => Date.parse(e.endedAt) >= from)
      .map((e) => ({ endedAt: e.endedAt, kg: e.e1rmKg }))
      .reverse();
    const values = points.map((p) => p.kg);
    const first = values[0];
    const last = values.at(-1);
    if (values.length >= 2 && first !== undefined && last !== undefined) trend = { values, points, deltaKg: last - first };
  }
  return { oneRm, record: isAssistedEquipment(exercise.equipment) ? null : sheetRecord(history, { outliers: !(exercise.bodyweightFraction ?? 0) }), trend, sessions };
}
