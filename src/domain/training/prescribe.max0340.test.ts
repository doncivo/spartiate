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

  it('la référence reste la dernière séance ordinaire (70 kg × 8-8-8 → échelle de répétitions, pas un AMRAP sans recalage)', () => {
    // Séance effort maximal la plus ancienne : aucun 1RM d'avant, donc aucun recalage ; la séance ordinaire partielle qui suit ne compte pas.
    const p = prescribe(input({ history: [session(2, 70, [8, 8, 8]), session(5, 85, [6], { maxEffort: true })], target: target(8, 10) }));
    expect(p.reference).toMatchObject({ loadKg: 70, reps: [8, 8, 8] });
    expect(p.sets.map((s) => s.loadKg)).toEqual([70, 70, 70]);
    expect(p.headline).toBe('rep-ladder');
  });

  it('seule séance, sans 1RM d\'avant (aucun recalage) : jamais la référence, « à saisir »', () => {
    const p = prescribe(input({ history: [max], target: target(8, 10) }));
    expect(p.headline).toBe('to-enter');
    expect(p.loadKg).toBeNull();
  });

  it('sans le marqueur, la même séance serait la référence (preuve du marqueur)', () => {
    const plain = session(3, 85, [6]);
    const p = prescribe(input({ history: [plain, work], target: target(8, 10) }));
    expect(p.reference?.loadKg).toBe(85);
  });

  it('l\'AMRAP compte dans le 1RM courant, borné comme le recalage (Q-165 C, D-1343) : 102 > 88,67 × 1,1 → 97,53, le repère tant qu\'il vaut', () => {
    const p = prescribe(input({ history: [max, work], target: target(8, 10) }));
    expect(epley(85, 6)).toBeGreaterThan(epley(70, 8) * 1.1);
    expect(p.estimated1rmKg).toBeCloseTo(Math.round(epley(70, 8) * 1.1 * 100) / 100, 6);
  });

  it('une baisse de répétitions dans la séance effort maximal n\'est jamais une fatigue', () => {
    const lowMax = session(3, 70, [3], { maxEffort: true });
    const p = prescribe(input({ history: [lowMax, work], target: target(8, 10) }));
    expect(p.reasons).not.toContain('fatigue');
  });
});

describe('semaine 1 du cycle suivant depuis le repère (D-1248, D-1296)', () => {
  const work = session(10, 70, [8, 8, 8]);
  const max = session(3, 85, [6], { maxEffort: true });
  // 1RM d'avant 88,67 ; AMRAP 85 × 6 (Epley 102) borné à +10 % : 97,53, relu dans l'historique (D-1343), aucun repère à fournir.

  it('toutes les séries à 97,53 / (1 + (10 + 2) / 30) = 69,67 → 67,5 kg, répétitions au haut de la plage ; phrase de la séance effort maximal', () => {
    const p = prescribe(input({ history: [max, work], target: { ...target(8, 10), rir: 2 } }));
    expect(p.headline).toBe('max-effort');
    expect(p.sets).toEqual([
      { reps: 10, loadKg: 67.5 },
      { reps: 10, loadKg: 67.5 },
      { reps: 10, loadKg: 67.5 },
    ]);
    expect(p.reasons).toContain('max-effort-reference');
    expect(p.reference).toMatchObject({ loadKg: 67.5, e1rmKg: 97.53 });
  });

  it('une séance ordinaire a suivi la séance effort maximal : repère ignoré, double progression ordinaire', () => {
    const after = session(1, 72.5, [10, 10, 10]);
    const p = prescribe(input({ history: [after, max, work], target: { ...target(8, 10), rir: 2 } }));
    expect(p.headline).not.toBe('max-effort');
    expect(p.reasons).not.toContain('max-effort-reference');
  });

  it('décharge : réduite comme une décision (séries ÷ 2, charge × 0,8), raison gardée', () => {
    const p = prescribe(input({ history: [max, work], target: { ...target(8, 10), rir: 2 }, deload: true }));
    expect(p.headline).toBe('deload');
    expect(p.reasons).toContain('max-effort-reference');
    expect(p.sets.length).toBe(1);
    expect(p.loadKg).toBeLessThanOrEqual(67.5 * 0.8);
  });

  /** Journal corrigé après la clôture (`correctSet`) : 1RM d'avant 100 (75 × 10), AMRAP 85 kg. */
  const corrected = (reps: number) => {
    const base = [session(20, 75, [10, 10, 10]), session(15, 75, [10, 10, 10]), session(10, 75, [10, 10, 10])];
    return prescribe(input({ history: [...base, session(3, 85, [reps], { maxEffort: true })], target: { ...target(8, 10), rir: 2 } }));
  };
  it('AMRAP 85 × 10 corrigé à 3 : 1RM 110 → 93,5, semaine 1 à 77,5 → 65 kg ; le 1RM de la phrase est celui de la fiche', () => {
    expect(corrected(10)).toMatchObject({ headline: 'max-effort', loadKg: 77.5, estimated1rmKg: 110, reference: { e1rmKg: 110 } });
    expect(corrected(3)).toMatchObject({ headline: 'max-effort', loadKg: 65, estimated1rmKg: 93.5, reference: { e1rmKg: 93.5 } });
  });

  it('AMRAP corrigé à 0 : aucun recalage, double progression ordinaire depuis 75 kg (D-1248 : rien ne change)', () => {
    const p = corrected(0);
    expect(p.headline).toBe('increase');
    expect(p.reasons).not.toContain('max-effort-reference');
    expect(p.reference).toMatchObject({ loadKg: 75 });
  });
});
