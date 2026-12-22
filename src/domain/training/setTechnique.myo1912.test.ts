import { describe, expect, it } from 'vitest';
import { setRow } from '../../../tests/fixtures/training/workout';
import type { LocalDate } from '../types';
import { volumeZones } from './bodyMap';
import { movementBalance } from './movementBalance';
import { volumeRangeStatus, volumeUnits, weeklyMuscleVolume, type ProgressWorkout } from './progressStats';
import type { WorkoutSet } from './session';
import { MINI_REST_SEC, techniqueRestSeconds } from './setTechnique';

/**
 * MYO-1912 (réponses d'Ali du 18/12) :
 * - D-1347 (Q-169 B, amende D-1217) : repos du rest-pause 20 s, comme les myo-reps ;
 * - D-1342 (Q-164 B, amende D-1219) : volume d'une série myo-reps = activation 1 + une part par mini-série.
 * Réponses d'Ali du 22/12 :
 * - D-1353 (Q-173 B, amende D-1342) : la part vaut ⅔ au lieu de ⅓, la série vaut au plus 3 ;
 * - D-1354 (Q-174 B, amende D-1219) : même règle pour le rest-pause, par reprise validée.
 * Kg soulevés inchangés. Vecteurs inventés, calculés à la main.
 */

const DAY = '2026-11-18' as LocalDate;
const set = (index: number, over: Partial<WorkoutSet> = {}): WorkoutSet => setRow(index, { done: true, reps: 8, loadKg: 60, exerciseId: 'bench', ...over });
/** Activation `leadId` (12 reps) puis `minis` mini-séries de 4, à partir de la position `from`. */
const myoGroup = (leadId: string, from: number, minis: number, technique: 'myo' | 'rest_pause' = 'myo'): WorkoutSet[] => [
  set(from, { id: leadId, technique, reps: 12 }),
  ...Array.from({ length: minis }, (_, i) => set(from + 1 + i, { technique, techniqueParentId: leadId, reps: 4 })),
];
const LEAD_A = 'a0000000-0000-4000-8000-0000000000a1';
const LEAD_B = 'a0000000-0000-4000-8000-0000000000b1';
const chestTotal = (sets: readonly WorkoutSet[], weight = 1): number | undefined => {
  const workouts: ProgressWorkout[] = [{ day: DAY, sets }];
  return weeklyMuscleVolume({ workouts, musclesOf: () => [{ id: 'chest', weight }], today: DAY }).muscles.find((m) => m.muscleId === 'chest')?.total;
};

describe('D-1347 (Q-169 B) : repos du rest-pause 20 s, comme les myo-reps', () => {
  it('20 s après l’initiale et entre deux mini-séries, en myo-reps comme en rest-pause ; après la dernière : repos normal (null)', () => {
    expect(MINI_REST_SEC).toEqual({ myo: 20, rest_pause: 20 });
    const rp = myoGroup(LEAD_A, 0, 2, 'rest_pause').map((s, i) => (i === 0 ? s : { ...s, done: false }));
    expect(techniqueRestSeconds(rp, LEAD_A)).toBe(20);
    expect(techniqueRestSeconds(rp, setRow(1).id)).toBe(20);
    expect(techniqueRestSeconds(rp, setRow(2).id)).toBeNull();
  });
});

describe.each(['myo', 'rest_pause'] as const)('D-1353, D-1354 (Q-173 B, Q-174 B) : volume d’une série %s = 1 + ⅔ par mini-série validée, au plus 3', (technique) => {
  const group = (leadId: string, from: number, minis: number): WorkoutSet[] => myoGroup(leadId, from, minis, technique);

  it('exemple d’Ali : 12 puis 3 mini-séries de 4 → 3 séries ; deux telles séries dans la semaine → 6 séries', () => {
    expect(chestTotal(group(LEAD_A, 0, 3))).toBe(3);
    expect(chestTotal([...group(LEAD_A, 0, 3), ...group(LEAD_B, 4, 3)])).toBe(6);
  });

  it('au plus 3 séries : 5 mini-séries → 3 ; 2 mini-séries → 2,3 ; 1 mini-série → 1,7 ; activation seule → 1', () => {
    expect(chestTotal(group(LEAD_A, 0, 5))).toBe(3);
    expect(chestTotal(group(LEAD_A, 0, 2))).toBe(2.3);
    expect(chestTotal(group(LEAD_A, 0, 1))).toBe(1.7);
    expect(chestTotal(group(LEAD_A, 0, 0))).toBe(1);
  });

  it('sommes exactes, sans dérive flottante : n séries de 3 mini-séries → 3 × n, en unités entières', () => {
    for (let n = 1; n <= 30; n += 1) {
      const sets = Array.from({ length: n }, (_, i) => group(`a0000000-0000-4000-8000-1000000000${String(i).padStart(2, '0')}`, 4 * i, 3)).flat();
      expect(chestTotal(sets), String(n)).toBe(3 * n);
      const units = volumeUnits(sets);
      expect(units.every((u) => Number.isInteger(u.units))).toBe(true);
      expect(units.reduce((sum, u) => sum + u.units, 0) / (units[0]?.units ?? 0), String(n)).toBe(3 * n);
    }
  });

  it('mini-série non validée : hors volume (activation et 1 mini-série validée sur 3 → 1,7)', () => {
    expect(chestTotal(group(LEAD_A, 0, 3).map((s, i) => (i >= 2 ? { ...s, done: false } : s)))).toBe(1.7);
  });

  it('muscle secondaire (poids 0,5) : la série de 3 mini-séries lui apporte 1,5 série', () => {
    expect(chestTotal(group(LEAD_A, 0, 3), 0.5)).toBe(1.5);
  });

  it('plage 10–20 et carte du corps : 2 séries à 3 mini-séries et 4 normales la semaine dernière → 10, dans la plage', () => {
    const sets = [...group(LEAD_A, 0, 3), ...group(LEAD_B, 4, 3), set(8), set(9), set(10), set(11)];
    const { muscles } = weeklyMuscleVolume({ workouts: [{ day: DAY, sets }], musclesOf: () => [{ id: 'chest', weight: 1 }], today: '2026-11-25' as LocalDate });
    expect(muscles.map((m) => volumeRangeStatus(m))).toEqual([{ status: 'within', sets: 10 }]);
    expect(volumeZones(muscles).filter((z) => z.sets !== null).map((z) => [z.tier, z.sets])).toEqual([['within', 10]]);
  });

  it('équilibre des mouvements (séries des types comptés par le volume) : même règle', () => {
    const balance = (sets: readonly WorkoutSet[]) =>
      movementBalance({ workouts: [{ day: DAY, sets }], categoryOf: () => ({ pushPull: 'push', upperLower: 'upper' }), from: DAY, to: '2026-11-19' as LocalDate });
    expect(balance([...group(LEAD_A, 0, 3), set(4)])).toMatchObject({ push: 4, upper: 4 });
    expect(balance(group(LEAD_A, 0, 1))).toMatchObject({ push: 1.7 });
  });
});

describe('relecture #375 (1, 3) : activation non validée, exercice introuvable', () => {
  it('mini-séries validées sous une activation non cochée : hors volume, comme l’activation (aucune part orpheline)', () => {
    const orphan = myoGroup(LEAD_A, 0, 3).map((s, i) => (i === 0 ? { ...s, done: false } : s));
    expect(chestTotal(orphan)).toBeUndefined();
    const balance = movementBalance({ workouts: [{ day: DAY, sets: orphan }], categoryOf: () => ({ pushPull: 'push', upperLower: 'upper' }), from: DAY, to: '2026-11-19' as LocalDate });
    expect(balance.push).toBe(0);
  });

  it('exercice introuvable : l’équilibre compte ses séries comme le volume par muscle (séries entières, mini-séries hors du compte)', () => {
    const sets = [...myoGroup(LEAD_A, 0, 3), set(4)];
    const workouts: ProgressWorkout[] = [{ day: DAY, sets }];
    const volume = weeklyMuscleVolume({ workouts, musclesOf: () => null, today: DAY });
    const balance = movementBalance({ workouts, categoryOf: () => null, from: DAY, to: '2026-11-19' as LocalDate });
    expect(volume.unknownSets).toBe(2);
    expect(balance.unknownSets).toBe(volume.unknownSets);
  });
});
