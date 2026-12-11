import { describe, expect, it } from 'vitest';
import { tNutrition } from '../../../i18n/nutritionText';
import { buildCauses, type CauseInput } from './whyCauses';

const base: CauseInput = {
  profileComplete: true,
  hasTarget: true,
  tdeeValue: 2600,
  tdeeReasons: [],
  coverageSufficient: true,
  lastWeighInDate: null,
  healthImport: true,
  checkInReasons: [],
};

describe('buildCauses (NUTRI-0322) : une cause n’est dite qu’une fois, rien ne disparaît', () => {
  it('aucune cause quand tout est couvert', () => {
    expect(buildCauses(base)).toEqual([]);
  });

  it('dépense non estimée signalée par le Bilan et par le check-in : une seule ligne, les deux liens gardés', () => {
    const causes = buildCauses({ ...base, tdeeValue: null, checkInReasons: ['no-tdee'] });
    const tdee = causes.filter((c) => c.key === 'tdee');
    expect(causes).toHaveLength(1);
    expect(tdee).toHaveLength(1);
    expect(tdee[0]?.text).toBe(tNutrition('tdeeNone'));
    expect(tdee[0]?.fixes).toEqual(expect.arrayContaining(['profile', 'objective']));
  });

  it('couverture insuffisante signalée deux fois : une seule ligne', () => {
    const causes = buildCauses({ ...base, coverageSufficient: false, checkInReasons: ['insufficient-coverage'] });
    expect(causes.map((c) => c.key)).toEqual(['coverage']);
    expect(causes[0]?.fixes).toEqual(['journal']);
  });

  it('pesée absente signalée deux fois : une seule ligne', () => {
    const causes = buildCauses({ ...base, tdeeReasons: ['no-recent-weigh-in-at-end'], checkInReasons: ['no-weight'] });
    expect(causes.map((c) => c.key)).toEqual(['weigh']);
  });

  it('les causes distinctes restent toutes affichées', () => {
    const causes = buildCauses({
      ...base,
      profileComplete: false,
      hasTarget: false,
      tdeeValue: null,
      coverageSufficient: false,
      checkInReasons: ['no-tdee', 'insufficient-coverage', 'no-goal-rate', 'no-weight'],
    });
    expect(causes.map((c) => c.key)).toEqual(['profile', 'target', 'tdee', 'coverage', 'no-goal-rate', 'weigh']);
    expect(new Set(causes.map((c) => c.key)).size).toBe(causes.length);
  });

  it('une raison de check-in sans équivalent côté Bilan reste affichée', () => {
    const causes = buildCauses({ ...base, checkInReasons: ['no-goal-rate'] });
    expect(causes.map((c) => c.key)).toEqual(['no-goal-rate']);
    expect(causes[0]?.text).toBe(tNutrition('reasonNoGoalRate'));
  });

  it('la raison du check-in fusionnée garde son texte dans extra (rien ne disparaît)', () => {
    const [cause] = buildCauses({ ...base, tdeeValue: null, checkInReasons: ['no-tdee'] });
    expect(cause?.extra).toBe(tNutrition('reasonNoTdee'));
  });

  it('PC : aucune consigne d’import Santé ; iPhone : la mention reste', () => {
    const weigh = { ...base, tdeeReasons: ['no-recent-weigh-in-at-end'], lastWeighInDate: '2026-12-01' };
    expect(buildCauses({ ...weigh, healthImport: false })[0]?.extra).not.toMatch(/Santé/);
    expect(buildCauses({ ...weigh, healthImport: false })[0]?.extra).toMatch(/Aucune pesée depuis le/);
    expect(buildCauses({ ...weigh, healthImport: true })[0]?.extra).toMatch(/Santé/);
  });

  it('chaque raison du check-in garde son texte, seule ou fusionnée (poids, couverture, rythme)', () => {
    expect(buildCauses({ ...base, checkInReasons: ['no-weight'] })[0]?.text).toBe(tNutrition('reasonNoWeight'));
    expect(buildCauses({ ...base, checkInReasons: ['insufficient-coverage'] })[0]?.text).toBe(tNutrition('reasonCoverage'));
    expect(buildCauses({ ...base, checkInReasons: ['no-goal-rate'] })[0]?.text).toBe(tNutrition('reasonNoGoalRate'));
    // FIX-0323 (BL-234, D-1059) : couverture du Bilan et du check-in réunies en une seule phrase, qui dit les deux règles ; aucune redite.
    const merged = buildCauses({ ...base, coverageSufficient: false, checkInReasons: ['insufficient-coverage'] })[0];
    expect(merged?.text).toBe(tNutrition('coverageInsufficient'));
    expect(merged?.extra).toBeUndefined();
  });
});
