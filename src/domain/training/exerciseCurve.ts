import type { IsoDateTime, LocalDate } from '../types';
import type { SheetUnavailable } from './exerciseSheet';
import type { Exercise, ExerciseSession } from './types';

/**
 * COURBE-0330 (BL-209, D-1025) : courbes d'un exercice dans le temps (1RM estimé, meilleure série, volume par séance), records marqués,
 * périodes. Stub des tests rouges.
 */

export const CURVE_PERIODS = ['3m', '6m', '1y', 'all'] as const;
export type CurvePeriod = (typeof CURVE_PERIODS)[number];
export const DEFAULT_CURVE_PERIOD: CurvePeriod = '3m';
export const CURVE_METRICS = ['e1rm', 'bestSet', 'volume'] as const;
export type CurveMetric = (typeof CURVE_METRICS)[number];
export const CURVE_SESSIONS_LOADED = 900;

export interface CurveBestSet {
  readonly loadKg: number;
  readonly reps: number;
  readonly kg: number;
}

export interface CurveSession {
  readonly workoutId: string;
  readonly endedAt: IsoDateTime;
  readonly day: LocalDate;
  readonly excluded: 'deload' | 'noSet' | null;
  readonly e1rmKg: number | null;
  readonly bestSet: CurveBestSet | null;
  readonly volumeKg: number | null;
  readonly records: readonly CurveMetric[];
}

export type ExerciseCurve = { readonly kind: 'none'; readonly reason: SheetUnavailable } | { readonly kind: 'value'; readonly sessions: readonly CurveSession[] };

export interface CurvePoint {
  readonly workoutId: string;
  readonly date: LocalDate;
  readonly value: number;
  readonly record: boolean;
}

type CurveExercise = Pick<Exercise, 'metric' | 'bodyweightFraction'> & { readonly equipment?: readonly string[] };

export function curvePeriodStart(_period: CurvePeriod, _today: LocalDate): LocalDate | null {
  throw new Error('COURBE-0330 : à écrire');
}

export function exerciseCurve(_history: readonly ExerciseSession[], _exercise: CurveExercise, _dayOf: (iso: IsoDateTime) => LocalDate): ExerciseCurve {
  throw new Error('COURBE-0330 : à écrire');
}

export function inCurvePeriod(_sessions: readonly CurveSession[], _period: CurvePeriod, _today: LocalDate): CurveSession[] {
  throw new Error('COURBE-0330 : à écrire');
}

export function curvePoints(_sessions: readonly CurveSession[], _metric: CurveMetric): CurvePoint[] {
  throw new Error('COURBE-0330 : à écrire');
}
