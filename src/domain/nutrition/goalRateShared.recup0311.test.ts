import { describe, expect, it } from 'vitest';
import { validateProfile } from '../bodyProfile';
import { DEFAULT_GOAL_RATE_KG, effectiveGoal } from './prefs';

/**
 * RECUP-0311 (CP-7 B, D-951) : le rythme vient du profil (publié, une seule valeur sur le PC et l'iPhone) ; sans rythme choisi : 0,25 kg par
 * semaine (D-691) ; profil sans objectif : l'ancien choix des préférences est gardé. Aucun rythme n'est jamais zéro.
 */
describe('effectiveGoal avec le rythme du profil (RECUP-0311)', () => {
  const prefsLoss = { kind: 'loss', weeklyRateKg: 0.7 } as const;

  it('perte ou prise : le rythme du profil, lui seul (les préférences locales ne le contredisent plus)', () => {
    expect(effectiveGoal('loss', prefsLoss, 0.4)).toEqual({ kind: 'loss', weeklyRateKg: 0.4 });
    expect(effectiveGoal('gain', { kind: 'maintain' }, 0.3)).toEqual({ kind: 'gain', weeklyRateKg: 0.3 });
  });

  it('perte ou prise sans rythme au profil : 0,25 par défaut, même si les préférences locales en gardent un (reliquat périmé)', () => {
    expect(effectiveGoal('loss', prefsLoss, null)).toEqual({ kind: 'loss', weeklyRateKg: DEFAULT_GOAL_RATE_KG });
    expect(effectiveGoal('gain', prefsLoss)).toEqual({ kind: 'gain', weeklyRateKg: DEFAULT_GOAL_RATE_KG });
  });

  it('maintien : aucun rythme ; profil sans objectif : choix des préférences gardé', () => {
    expect(effectiveGoal('maintain', prefsLoss, 0.4)).toEqual({ kind: 'maintain' });
    expect(effectiveGoal(null, prefsLoss, 0.4)).toEqual(prefsLoss);
  });

  it('profil : le rythme est nul ou dans ]0, 1] kg par semaine', () => {
    expect(validateProfile({ goal: 'loss', goalRateKg: 0.5 }, 2026)).toEqual([]);
    expect(validateProfile({ goal: 'loss', goalRateKg: null }, 2026)).toEqual([]);
    for (const bad of [0, -1, 1.5, Number.NaN]) expect(validateProfile({ goalRateKg: bad }, 2026)).toEqual([{ field: 'goalRateKg', code: 'range' }]);
  });
});
