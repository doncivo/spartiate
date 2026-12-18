import { describe, expect, it } from 'vitest';
import type { IsoDateTime } from '../types';
import { coefficientOfVariation, exerciseRating, RATING_MIN_SESSIONS, RATING_WINDOW_DAYS } from './exerciseRating';
import type { ExerciseSession, HistorySet } from './types';

/**
 * SUCCES-0340 (D-1256) : note sur 10 = stabilité 5 × (1 − CV / 0,2) + progression 2,5 + 2,5 × (variation / 10 %), parties bornées à [0, 5],
 * au moins 3 séances valides des 12 dernières semaines. Données SYNTHÉTIQUES ; Epley : 75 × 10 → 100, 78 × 10 → 104, 81 × 10 → 108.
 */
const at = (day: string): IsoDateTime => `${day}T18:00:00.000Z` as IsoDateTime;
const NOW = at('2026-12-15');
const set = (loadKg: number, reps = 10, over: Partial<HistorySet> = {}): HistorySet => ({ position: 1, setKind: 'work', done: true, reps, loadKg, rir: null, ...over });
const session = (day: string, loadKg: number, over: Partial<ExerciseSession> = {}): ExerciseSession => ({ workoutId: `w-${day}`, endedAt: at(day), difficulty: null, sets: [set(loadKg)], ...over });

describe('note par exercice (exerciseRating)', () => {
  it('fenêtre de 12 semaines et au moins 3 séances', () => {
    expect(RATING_WINDOW_DAYS).toBe(84);
    expect(RATING_MIN_SESSIONS).toBe(3);
  });

  it('100, 104, 108 : CV ≈ 0,0314 → stabilité 4,2 ; +8 % → progression 4,5 ; note 8,7', () => {
    const r = exerciseRating([session('2026-11-20', 78), session('2026-11-10', 75), session('2026-12-01', 81)], NOW);
    expect(r).toMatchObject({ kind: 'value', score: 8.7, stability: 4.2, progression: 4.5, sessions: 3 });
    expect(r.kind === 'value' ? r.change : null).toBeCloseTo(0.08, 10);
  });

  it('note = somme des deux parties affichées (D-1333) : 4,3 + 2,2 = 6,5, jamais 6,4 arrondi depuis les valeurs exactes', () => {
    // 1RM 100 ; 93,3 ; 98,7 : stabilité ≈ 4,260 → 4,3 ; progression ≈ 2,167 → 2,2 ; somme exacte ≈ 6,427 (arrondie : 6,4).
    const r = exerciseRating([session('2026-11-10', 75), session('2026-11-20', 70), session('2026-12-01', 74)], NOW);
    expect(r).toMatchObject({ kind: 'value', stability: 4.3, progression: 2.2, score: 6.5 });
  });

  it('les trois chiffres concordent toujours (D-1333), sans résidu flottant', () => {
    for (let a = 70; a <= 85; a += 0.5)
      for (let b = 70; b <= 85; b += 0.5) {
        const r = exerciseRating([session('2026-11-10', 75), session('2026-11-20', a), session('2026-12-01', b)], NOW);
        if (r.kind !== 'value') continue;
        expect(Math.round(r.score * 10)).toBe(Math.round(r.stability * 10) + Math.round(r.progression * 10));
        expect(r.score).toBe(Math.round(r.score * 10) / 10);
      }
  });

  it('1RM stable : stabilité 5, progression 2,5, note 7,5', () => {
    expect(exerciseRating([session('2026-11-10', 75), session('2026-11-20', 75), session('2026-12-01', 75)], NOW)).toMatchObject({ score: 7.5, stability: 5, progression: 2.5 });
  });

  it('baisse de 12 % : progression bornée à 0 ; hausse de 20 % : bornée à 5', () => {
    const down = exerciseRating([session('2026-11-10', 75), session('2026-11-20', 71.25), session('2026-12-01', 66)], NOW);
    expect(down).toMatchObject({ kind: 'value', progression: 0 });
    const up = exerciseRating([session('2026-11-10', 75), session('2026-11-20', 82.5), session('2026-12-01', 90)], NOW);
    expect(up).toMatchObject({ kind: 'value', progression: 5 });
  });

  it('moins de 3 séances valides : aucune note (décharge, échauffement et séance hors fenêtre exclus)', () => {
    const history = [
      session('2026-09-01', 75),
      session('2026-11-10', 75),
      session('2026-11-20', 78, { deload: true }),
      session('2026-11-25', 78, { sets: [set(78, 10, { setKind: 'warmup' })] }),
      session('2026-12-01', 81),
    ];
    expect(exerciseRating(history, NOW)).toEqual({ kind: 'none', sessions: 2 });
    expect(exerciseRating([], NOW)).toEqual({ kind: 'none', sessions: 0 });
  });

  it('séance postérieure à « maintenant » ignorée', () => {
    expect(exerciseRating([session('2026-11-10', 75), session('2026-11-20', 75), session('2026-12-20', 75)], NOW)).toEqual({ kind: 'none', sessions: 2 });
  });
});

describe('coefficient de variation', () => {
  it('population ; 0 sans valeur ou moyenne nulle', () => {
    expect(coefficientOfVariation([])).toBe(0);
    expect(coefficientOfVariation([0, 0])).toBe(0);
    expect(coefficientOfVariation([5, 5, 5])).toBe(0);
    expect(coefficientOfVariation([2, 4])).toBeCloseTo(1 / 3, 10);
  });
});
