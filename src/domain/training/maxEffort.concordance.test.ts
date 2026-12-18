import { describe, expect, it } from 'vitest';
import { NOW, input, session, target } from '../../../tests/fixtures/training/progression';
import type { LocalDate } from '../types';
import { exerciseCurve } from './exerciseCurve';
import { sheetStats } from './exerciseSheet';
import { prescribe } from './prescribe';
import { strengthScore, type ReferenceLift } from './strengthScore';
import type { ExerciseSession } from './types';

/**
 * MAX-0340, Q-165 C (D-1343, Ali le 18/12) : un seul 1RM partout. L'AMRAP de la séance effort maximal est borné à ± `maxGainPerSession` du
 * 1RM d'avant, comme le recalage, dans la fiche, la courbe de Progrès, le Strength Score et le 1RM courant de la prescription. Exemple de
 * Q-165 : 1RM 100 (75 kg × 10), AMRAP 85 kg × 10 (Epley 113,3) : 110 partout (et non 107 ni 113,3). Données SYNTHÉTIQUES.
 */
const base = (): ExerciseSession[] => [session(20, 75, [10, 10, 10]), session(15, 75, [10, 10, 10]), session(10, 75, [10, 10, 10])];
const amrap = (): ExerciseSession => session(5, 85, [10], { maxEffort: true });
const LOAD = { metric: 'load-reps', bodyweightFraction: null, equipment: ['barbell'] } as const;
const dayOf = (iso: string): LocalDate => iso.slice(0, 10) as LocalDate;
const BENCH_LIFT: readonly ReferenceLift[] = [{ key: 'bench', groups: ['chest'], totalLoad: false }];

const sheetKg = (history: readonly ExerciseSession[]): number | null => {
  const oneRm = sheetStats(history, LOAD, NOW).oneRm;
  return oneRm.kind === 'value' ? oneRm.kg : null;
};
const curveKg = (history: readonly ExerciseSession[], workoutId: string): number | null => {
  const curve = exerciseCurve(history, LOAD, dayOf);
  return curve.kind === 'value' ? (curve.sessions.find((s) => s.workoutId === workoutId)?.e1rmKg ?? null) : null;
};
const strengthKg = (history: readonly ExerciseSession[]): number | null =>
  strengthScore({ sex: 'male', weighIns: [{ date: '2026-10-01' as LocalDate, kg: 80 }], lifts: BENCH_LIFT, thresholds: { bench: { male: [40, 60, 80, 100, 120], female: [20, 30, 40, 50, 60] } }, exercises: [{ id: 'bench', nameFr: 'Développé couché', key: 'bench', history }] }).lifts[0]?.e1rmKg ?? null;
const prescribedKg = (history: readonly ExerciseSession[]): number | null => prescribe(input({ history, target: target(8, 10) })).estimated1rmKg;

describe('un seul 1RM après une séance effort maximal (Q-165 C, D-1343)', () => {
  it('courbe de Progrès : le point de la séance effort maximal est le 1RM recalé (110), jamais l’AMRAP brut (113,3)', () => {
    const max = amrap();
    expect(curveKg([...base(), max], max.workoutId)).toBeCloseTo(110, 6);
  });

  it('Strength Score : l’e1RM du mouvement est le 1RM recalé (110)', () => {
    expect(strengthKg([...base(), amrap()])).toBeCloseTo(110, 6);
  });

  it('prescription : le 1RM courant est le 1RM recalé (110), même sans repère fourni', () => {
    expect(prescribedKg([...base(), amrap()])).toBeCloseTo(110, 6);
  });

  it('concordance : fiche, courbe, Strength Score et prescription lisent le même 1RM (110)', () => {
    const max = amrap();
    const history = [...base(), max];
    const values = [sheetKg(history), curveKg(history, max.workoutId), strengthKg(history), prescribedKg(history)];
    for (const v of values) expect(v).toBeCloseTo(110, 6);
  });

  it('concordance après une séance ordinaire : fiche, Strength Score et prescription lisent la même moyenne bornée', () => {
    const history = [...base(), amrap(), session(2, 75, [10, 10, 10])];
    const expected = (100 + 0.6 * 110 + 0.3 * 100) / 1.9;
    for (const v of [sheetKg(history), strengthKg(history), prescribedKg(history)]) expect(v).toBeCloseTo(expected, 6);
  });
});
