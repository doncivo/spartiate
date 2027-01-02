import { addMonths } from '../bodyProgress/period';
import type { IsoDateTime, LocalDate } from '../types';
import { isLocalDate } from '../types';
import { DEFAULT_PROGRESSION_CONFIG } from './config';
import { bodyLoadOf, compareInstants, isEligibleSet } from './estimate1rm';
import { boundedMaxEffortEstimates } from './maxEffort';
import { isMiniSet, liftedReps } from './setTechnique';
import { loadUnavailable, recordSetsOf, type SheetUnavailable } from './exerciseSheet';
import type { Exercise, ExerciseSession } from './types';

/**
 * COURBE-0330 (BL-209, D-1025) : courbes d'un exercice dans le temps, une valeur par séance close, records marqués, périodes. Module pur,
 * importé directement par le bloc à la demande de la courbe (hors de l'index du domaine).
 *
 * Aucune règle neuve, deux sources seulement :
 * - 1RM estimé : `analyzeHistory` du moteur (Epley ; échauffements, drops, partielles, chronos, séries non faites, aberrantes non confirmées,
 *   séances à moins de 50 % et décharges exclus) ;
 * - meilleure série et volume : séries retenues par le record de la fiche (`recordSetsOf`, la fonction de `sheetRecord` : travail validé,
 *   charge > 0 et répétitions, hors aberrantes non confirmées), séances de décharge exclues par le même marqueur que le moteur (`deload`).
 * Q-222 B (D-1408) : exercice lesté au poids de corps connu : 1RM en charge totale seulement (`metrics`), sans lest compris ; meilleure série et
 * volume du lest seul ne sont pas tracés.
 * Record d'une courbe : valeur strictement au-dessus de toutes les séances antérieures de cette courbe (historique complet, avant la période
 * comprise) ; la première séance n'en est jamais un (règle de `personalRecords`).
 */

export const CURVE_PERIODS = ['3m', '6m', '1y', 'all'] as const;
export type CurvePeriod = (typeof CURVE_PERIODS)[number];
/** 3 mois par défaut, comme la courbe de Corps (D-718). */
export const DEFAULT_CURVE_PERIOD: CurvePeriod = '3m';
export const CURVE_METRICS = ['e1rm', 'bestSet', 'volume'] as const;
export type CurveMetric = (typeof CURVE_METRICS)[number];
/**
 * Séances lues pour la courbe (« Tout ») : plus de cinq ans à trois séances par semaine. Bornée sous 999 (paramètres d'une requête SQLite du
 * dépôt, liste des séances) ; une lecture pleine est dite à l'écran, jamais coupée en silence.
 */
export const CURVE_SESSIONS_LOADED = 900;

export interface CurveBestSet {
  readonly loadKg: number;
  readonly reps: number;
  /** Charge × répétitions. */
  readonly kg: number;
}

/** Une séance close de l'exercice vue par la courbe. */
export interface CurveSession {
  readonly workoutId: string;
  readonly endedAt: IsoDateTime;
  /** Jour local de la fin de séance. */
  readonly day: LocalDate;
  /** Séance hors des trois courbes : décharge, ou aucune série retenue ; null : tracée. */
  readonly excluded: 'deload' | 'noSet' | null;
  /** Null : séance non retenue par le moteur (partielle, décharge, seules séries écartées). */
  readonly e1rmKg: number | null;
  readonly bestSet: CurveBestSet | null;
  readonly volumeKg: number | null;
  /** Courbes dont cette séance est un record, dans l'ordre de `CURVE_METRICS`. */
  readonly records: readonly CurveMetric[];
}

export type ExerciseCurve = { readonly kind: 'none'; readonly reason: SheetUnavailable } | {
      readonly kind: 'value';
      readonly sessions: readonly CurveSession[];
      /** Courbes de cet exercice. */
      readonly metrics: readonly CurveMetric[];
      /** Exercice lesté : part du corps dans la charge totale (kg) ; null : exercice ordinaire. */
      readonly baseKg: number | null;
    };

export interface CurvePoint {
  readonly workoutId: string;
  readonly date: LocalDate;
  readonly value: number;
  readonly record: boolean;
}

type CurveExercise = Pick<Exercise, 'metric' | 'bodyweightFraction'> & { readonly equipment?: readonly string[] };

const MONTHS: Readonly<Record<Exclude<CurvePeriod, 'all'>, number>> = { '3m': 3, '6m': 6, '1y': 12 };

/** Premier jour (inclus) de la période finissant `today` (inclus) ; null pour « Tout ». */
export function curvePeriodStart(period: CurvePeriod, today: LocalDate): LocalDate | null {
  return period === 'all' ? null : addMonths(today, -MONTHS[period]);
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

export function exerciseCurve(history: readonly ExerciseSession[], exercise: CurveExercise, dayOf: (iso: IsoDateTime) => LocalDate, bodyweightKg: number | null = null): ExerciseCurve {
  const reason = loadUnavailable(exercise, bodyweightKg);
  if (reason !== null) return { kind: 'none', reason };
  const body = bodyLoadOf({ bodyweightFraction: exercise.bodyweightFraction }, bodyweightKg);
  const metrics: readonly CurveMetric[] = body === null ? CURVE_METRICS : ['e1rm'];
  // Q-165 C (D-1343) : séance effort maximal bornée comme le recalage, un seul 1RM partout.
  const e1rmOf = new Map(boundedMaxEffortEstimates(history, DEFAULT_PROGRESSION_CONFIG, body).estimates.map((e) => [e.workoutId, e.e1rmKg]));
  const retained = recordSetsOf(history);
  const ordered = [...history].sort((a, b) => compareInstants(a.endedAt, b.endedAt) || (a.workoutId < b.workoutId ? -1 : a.workoutId > b.workoutId ? 1 : 0));
  const best: Record<CurveMetric, number | null> = { e1rm: null, bestSet: null, volume: null };
  const sessions = ordered.map((session): CurveSession => {
    const base = { workoutId: session.workoutId, endedAt: session.endedAt, day: dayOf(session.endedAt) };
    if (session.deload === true) return { ...base, excluded: 'deload', e1rmKg: null, bestSet: null, volumeKg: null, records: [] };
    if (body !== null) {
      const e1rmKg = e1rmOf.get(session.workoutId) ?? null;
      const record = e1rmKg !== null && best.e1rm !== null && e1rmKg > best.e1rm;
      if (e1rmKg !== null) best.e1rm = Math.max(best.e1rm ?? e1rmKg, e1rmKg);
      return { ...base, excluded: session.sets.some((s) => isEligibleSet(s, body)) ? null : 'noSet', e1rmKg, bestSet: null, volumeKg: null, records: record ? ['e1rm'] : [] };
    }
    const sets = retained(session);
    if (sets.length === 0) return { ...base, excluded: 'noSet', e1rmKg: null, bestSet: null, volumeKg: null, records: [] };
    // Meilleure série : charge × répétitions maximale, la première par position à égalité (`recordSetsOf` rend l'ordre des positions).
    const top = sets.reduce((a, s) => (s.loadKg * s.reps > a.loadKg * a.reps ? s : a));
    const bestSet = { loadKg: top.loadKg, reps: top.reps, kg: round2(top.loadKg * top.reps) };
    // D-1219, D-1222 a (relecture #354, 1) : volume = kg soulevés du journal : mini-séries comprises, série gauche/droite à charge × (G + D).
    const minis = session.sets.filter((s) => s.done && s.setKind === 'work' && isMiniSet(s) && s.reps !== null && s.loadKg !== null && s.loadKg > 0);
    const volumeKg = round2([...sets, ...minis].reduce((sum, s) => sum + (s.loadKg ?? 0) * (liftedReps(s) ?? 0), 0));
    const e1rmKg = e1rmOf.get(session.workoutId) ?? null;
    const values: Record<CurveMetric, number | null> = { e1rm: e1rmKg, bestSet: bestSet.kg, volume: volumeKg };
    const records = CURVE_METRICS.filter((metric) => {
      const value = values[metric];
      if (value === null) return false;
      const before = best[metric];
      best[metric] = before === null ? value : Math.max(before, value);
      return before !== null && value > before;
    });
    return { ...base, excluded: null, e1rmKg, bestSet, volumeKg, records };
  });
  return { kind: 'value', sessions, metrics, baseKg: body?.baseKg ?? null };
}

/** Séances de la période (jour local lisible, de son début à `today` inclus), dans l'ordre reçu. */
export function inCurvePeriod(sessions: readonly CurveSession[], period: CurvePeriod, today: LocalDate): CurveSession[] {
  const start = curvePeriodStart(period, today);
  return sessions.filter((s) => isLocalDate(s.day) && (start === null || s.day >= start) && s.day <= today);
}

const valueOf = (session: CurveSession, metric: CurveMetric): number | null => (metric === 'e1rm' ? session.e1rmKg : metric === 'bestSet' ? (session.bestSet?.kg ?? null) : session.volumeKg);

/** Points d'une courbe : séances qui ont une valeur pour elle, dans l'ordre reçu (chronologique), record dit. */
export function curvePoints(sessions: readonly CurveSession[], metric: CurveMetric): CurvePoint[] {
  const points: CurvePoint[] = [];
  for (const s of sessions) {
    const value = valueOf(s, metric);
    if (value !== null) points.push({ workoutId: s.workoutId, date: s.day, value, record: s.records.includes(metric) });
  }
  return points;
}
