import { describe, expect, it } from 'vitest';
import { setRow } from '../../../tests/fixtures/training/workout';
import type { LocalDate } from '../types';
import { trainingSessionFr as session } from '../../i18n/fr.trainingSession';
import { movementBalance } from './movementBalance';
import { weeklyMuscleVolume, type ProgressWorkout } from './progressStats';
import type { WorkoutSet } from './session';
import { MINI_REST_SEC, techniqueRestSeconds } from './setTechnique';

/**
 * MYO-1912 (réponses d'Ali du 18/12) :
 * - D-1347 (Q-169 B, amende D-1217) : repos du rest-pause 20 s, comme les myo-reps ;
 * - D-1342 (Q-164 B, amende D-1219) : volume d'une série myo-reps = activation 1 + ⅓ par mini-série, au plus 3 (Fagerli via StrengthLog).
 *   Rest-pause : 1 série (D-1219 inchangé, Q- proposée). Kg soulevés inchangés. Vecteurs inventés, calculés à la main.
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

describe('D-1342 (Q-164 B) : volume d’une série myo-reps = 1 + ⅓ par mini-série, au plus 3', () => {
  it('exemple d’Ali : activation 12 puis 3 mini-séries de 4 → 2 séries ; deux telles séries dans la semaine → 4 séries', () => {
    expect(chestTotal(myoGroup(LEAD_A, 0, 3))).toBe(2);
    expect(chestTotal([...myoGroup(LEAD_A, 0, 3), ...myoGroup(LEAD_B, 4, 3)])).toBe(4);
  });

  it('au plus 3 mini-séries comptées : 5 mini-séries → 2 séries ; 1 mini-série → 1,3 ; activation seule → 1', () => {
    expect(chestTotal(myoGroup(LEAD_A, 0, 5))).toBe(2);
    expect(chestTotal(myoGroup(LEAD_A, 0, 1))).toBe(1.3);
    expect(chestTotal(myoGroup(LEAD_A, 0, 0))).toBe(1);
  });

  it('mini-série non validée : hors volume (activation et 1 mini-série validée sur 3 → 1,3)', () => {
    const sets = myoGroup(LEAD_A, 0, 3).map((s, i) => (i >= 2 ? { ...s, done: false } : s));
    expect(chestTotal(sets)).toBe(1.3);
  });

  it('muscle secondaire (poids 0,5) : la série myo-reps de 3 mini-séries lui apporte 1 série', () => {
    expect(chestTotal(myoGroup(LEAD_A, 0, 3), 0.5)).toBe(1);
  });

  it('rest-pause inchangé (D-1219) : la série entière compte pour 1 série, quel que soit le nombre de reprises', () => {
    expect(chestTotal(myoGroup(LEAD_A, 0, 3, 'rest_pause'))).toBe(1);
  });

  it('équilibre des mouvements (séries des types comptés par le volume) : même règle ; rest-pause = 1 série', () => {
    const balance = (sets: readonly WorkoutSet[]) =>
      movementBalance({ workouts: [{ day: DAY, sets }], categoryOf: () => ({ pushPull: 'push', upperLower: 'upper' }), from: DAY, to: '2026-11-19' as LocalDate });
    expect(balance([...myoGroup(LEAD_A, 0, 3), set(4)])).toMatchObject({ push: 3, upper: 3 });
    expect(balance(myoGroup(LEAD_A, 0, 1))).toMatchObject({ push: 1.3 });
    expect(balance(myoGroup(LEAD_A, 0, 3, 'rest_pause'))).toMatchObject({ push: 1 });
  });

  it('texte d’aide du sélecteur : la règle de volume des myo-reps et du rest-pause est dite', () => {
    expect(session.kindHelpTechnique).toContain('⅓');
    expect(session.kindHelpTechnique).toContain('3 au plus');
  });
});

describe('relecture #375 (1, 3) : activation non validée, exercice introuvable', () => {
  it('mini-séries validées sous une activation non cochée : hors volume, comme l’activation (aucun ⅓ orphelin)', () => {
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
