import { describe, expect, it } from 'vitest';
import { addDays } from '../localDate';
import type { IsoDateTime, LocalDate } from '../types';
import { CURVE_METRICS, CURVE_PERIODS, CURVE_SESSIONS_LOADED, curvePoints, exerciseCurve, inCurvePeriod } from './exerciseCurve';
import type { ExerciseSession } from './types';

/**
 * COURBE-0330 (D-1025, § 23.1 « graphiques < 300 ms ») : séries de la courbe d'un exercice calculées sur la lecture maximale
 * (`CURVE_SESSIONS_LOADED` séances, soit plus de cinq ans à trois séances par semaine), cinq séries chacune, échauffement compris ; toutes
 * les périodes et les trois courbes. Hors rendu (SVG de quelques centaines de points). `npm run test:perf`. Données SYNTHÉTIQUES.
 */
const BUDGET_MS = 300;
const TODAY = '2026-12-15' as LocalDate;

const history: ExerciseSession[] = Array.from({ length: CURVE_SESSIONS_LOADED }, (_, i) => {
  const day = addDays(TODAY, -Math.round(i * 2.33));
  const load = 60 + ((CURVE_SESSIONS_LOADED - i) % 40) * 0.5;
  return {
    workoutId: `w-${String(i)}`,
    endedAt: `${day}T18:00:00.000Z` as IsoDateTime,
    difficulty: null,
    ...(i % 6 === 5 ? { deload: true } : {}),
    sets: [
      { position: 0, setKind: 'warmup' as const, done: true, reps: 10, loadKg: 40, rir: null },
      ...Array.from({ length: 4 }, (_, k) => ({ position: k + 1, setKind: 'work' as const, done: k !== 3 || i % 4 !== 0, reps: 8 - k, loadKg: load, rir: null })),
    ],
  };
});

describe('courbe par exercice < 300 ms (§ 23.1)', () => {
  it(`${String(CURVE_SESSIONS_LOADED)} séances : calcul complet, quatre périodes, trois courbes`, () => {
    const start = performance.now();
    const curve = exerciseCurve(history, { metric: 'load-reps', bodyweightFraction: null, equipment: ['barbell'] }, (iso) => iso.slice(0, 10) as LocalDate);
    if (curve.kind !== 'value') throw new Error('courbe attendue');
    let points = 0;
    for (const period of CURVE_PERIODS) {
      const window = inCurvePeriod(curve.sessions, period, TODAY);
      for (const metric of CURVE_METRICS) points += curvePoints(window, metric).length;
    }
    const ms = performance.now() - start;
    expect(points).toBeGreaterThan(0);
    expect(ms).toBeLessThan(BUDGET_MS);
  });
});
