import { describe, expect, it } from 'vitest';
import { input, session, target } from '../../../tests/fixtures/training/progression';
import { epley } from './estimate1rm';
import { prescribe } from './prescribe';

/**
 * MAX-0340 (D-1250) : la séance effort maximal compte dans le 1RM, mais n'est jamais la référence de la double progression ni une séance
 * comparée (fatigue, stagnation). Vecteurs inventés (barre 20 kg, pas 2,5 kg du profil par défaut).
 */

describe('séance effort maximal dans le moteur (D-1250)', () => {
  const work = session(10, 70, [8, 8, 8]);
  const max = session(3, 85, [6], { maxEffort: true });

  it('la référence reste la dernière séance ordinaire (70 kg × 8-8-8 → échelle de répétitions, pas l\'AMRAP)', () => {
    const p = prescribe(input({ history: [max, work], target: target(8, 10) }));
    expect(p.reference).toMatchObject({ loadKg: 70, reps: [8, 8, 8] });
    expect(p.sets.map((s) => s.loadKg)).toEqual([70, 70, 70]);
    expect(p.headline).toBe('rep-ladder');
  });

  it('sans le marqueur, la même séance serait la référence (preuve du marqueur)', () => {
    const plain = session(3, 85, [6]);
    const p = prescribe(input({ history: [plain, work], target: target(8, 10) }));
    expect(p.reference?.loadKg).toBe(85);
  });

  it('l\'AMRAP compte dans le 1RM courant (moyenne pondérée des séances valides)', () => {
    const p = prescribe(input({ history: [max, work], target: target(8, 10) }));
    const amrap = epley(85, 6);
    const ordinary = epley(70, 8);
    expect(p.estimated1rmKg).toBeCloseTo((1 * amrap + 0.6 * ordinary) / 1.6, 6);
  });

  it('une baisse de répétitions dans la séance effort maximal n\'est jamais une fatigue', () => {
    const lowMax = session(3, 70, [3], { maxEffort: true });
    const p = prescribe(input({ history: [lowMax, work], target: target(8, 10) }));
    expect(p.reasons).not.toContain('fatigue');
  });
});
