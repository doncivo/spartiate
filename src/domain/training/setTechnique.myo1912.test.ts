import { describe, expect, it } from 'vitest';
import { setRow } from '../../../tests/fixtures/training/workout';
import type { WorkoutSet } from './session';
import { MINI_REST_SEC, techniqueRestSeconds } from './setTechnique';

/**
 * MYO-1912 (réponses d'Ali du 18/12) :
 * - D-1347 (Q-169 B, amende D-1217) : repos du rest-pause 20 s, comme les myo-reps ;
 * - D-1342 (Q-164 B, amende D-1219) : volume d'une série myo-reps = activation 1 + ⅓ par mini-série, au plus 3 (Fagerli via StrengthLog).
 *   Rest-pause : 1 série (D-1219 inchangé, Q- proposée). Kg soulevés inchangés. Vecteurs inventés, calculés à la main.
 */

const set = (index: number, over: Partial<WorkoutSet> = {}): WorkoutSet => setRow(index, { done: true, reps: 8, loadKg: 60, exerciseId: 'bench', ...over });
/** Activation `leadId` (12 reps) puis `minis` mini-séries de 4, à partir de la position `from`. */
const myoGroup = (leadId: string, from: number, minis: number, technique: 'myo' | 'rest_pause' = 'myo'): WorkoutSet[] => [
  set(from, { id: leadId, technique, reps: 12 }),
  ...Array.from({ length: minis }, (_, i) => set(from + 1 + i, { technique, techniqueParentId: leadId, reps: 4 })),
];
const LEAD_A = 'a0000000-0000-4000-8000-0000000000a1';
describe('D-1347 (Q-169 B) : repos du rest-pause 20 s, comme les myo-reps', () => {
  it('20 s après l’initiale et entre deux mini-séries, en myo-reps comme en rest-pause ; après la dernière : repos normal (null)', () => {
    expect(MINI_REST_SEC).toEqual({ myo: 20, rest_pause: 20 });
    const rp = myoGroup(LEAD_A, 0, 2, 'rest_pause').map((s, i) => (i === 0 ? s : { ...s, done: false }));
    expect(techniqueRestSeconds(rp, LEAD_A)).toBe(20);
    expect(techniqueRestSeconds(rp, setRow(1).id)).toBe(20);
    expect(techniqueRestSeconds(rp, setRow(2).id)).toBeNull();
  });
});
