import { describe, expect, it } from 'vitest';

import { addDays } from '../localDate';
import type { LocalDate } from '../types';
import { STEPS_ADJUSTMENT } from './config';
import { adjustForSteps, type StepsDay } from './stepsAdjustment';

/** D-1341 (Q-163 B) : énergie par pas = 0,5 kcal/kg/km × poids de tendance × longueur de pas (équation de marche ACSM). Affichage seul. */
const DATE = '2026-11-20' as LocalDate;
const days = (base: number, today: number | null): StepsDay[] => {
  const out: StepsDay[] = Array.from({ length: 28 }, (_, i) => ({ day: addDays(DATE, -(i + 1)), steps: base }));
  if (today !== null) out.push({ day: DATE, steps: today });
  return out;
};
const estimate = { value: 2500, weightMeasured: 0 };

describe('NUTRI-1812 : énergie par pas selon le poids (D-1341)', () => {
  it('constantes : 0,5 kcal/kg/km, pas de 0,75 m, plus de coefficient fixe', () => {
    expect(STEPS_ADJUSTMENT).toMatchObject({ kcalPerKgPerKm: 0.5, stepLengthM: 0.75, baselineWindowDays: 28, minBaselineDays: 14, maxAdjustKcal: 300 });
    expect(STEPS_ADJUSTMENT).not.toHaveProperty('kcalPerStep');
  });
  it('80 kg : 0,03 kcal par pas, 4 000 pas de plus = 120 kcal', () => {
    expect(adjustForSteps({ date: DATE, steps: days(8000, 12000), estimate, weightKg: 80 })).toMatchObject({ status: 'adjusted', rawKcal: 120, appliedKcal: 120, adjusted: 2620 });
  });
  it('60 kg : 0,0225 kcal par pas, 4 000 pas de moins = −90 kcal (le poids change le résultat)', () => {
    expect(adjustForSteps({ date: DATE, steps: days(8000, 4000), estimate, weightKg: 60 })).toMatchObject({ status: 'adjusted', rawKcal: -90 });
  });
  it('poids de tendance inconnu : aucun ajustement, raison dite, jamais un poids inventé', () => {
    expect(adjustForSteps({ date: DATE, steps: days(8000, 12000), estimate, weightKg: null })).toEqual({ status: 'none', reason: 'no-weight' });
    expect(adjustForSteps({ date: DATE, steps: days(8000, 12000), estimate })).toEqual({ status: 'none', reason: 'no-weight' });
  });
  it('la borne de 300 kcal reste appliquée', () => {
    expect(adjustForSteps({ date: DATE, steps: days(8000, 60000), estimate, weightKg: 80 })).toMatchObject({ rawKcal: 300, capped: true });
  });
});
