import { describe, expect, it } from 'vitest';

import { completeDay } from '../../../tests/fixtures/nutrition/dayKit';
import { addDays } from '../localDate';
import type { LocalDate } from '../types';
import { NUTRITION_CONFIG } from './config';
import { measuredTdee } from './tdee';
import { computeTrend } from './weightTrend';

/** D-1338 (Q-160 B) : demi-vie de la tendance de poids 6,6 jours (Hacker's Diet, lissage 0,9) au lieu de 14. */
const d0 = '2026-09-07' as LocalDate;

describe('NUTRI-1812 : tendance de poids, demi-vie 6,6 jours (D-1338)', () => {
  it('la constante vaut 6,6 jours', () => {
    expect(NUTRITION_CONFIG.trendHalfLifeDays).toBe(6.6);
  });

  it('après 6,6 jours, alpha = 0,5 ; après 1 jour, alpha vaut environ 0,1 (lissage 0,9)', () => {
    const half = computeTrend([{ date: d0, kg: 80 }, { date: addDays(d0, 7), kg: 79 }]);
    expect(half[1]?.trend).toBeCloseTo(80 - (1 - 2 ** (-7 / 6.6)), 10);
    const one = computeTrend([{ date: d0, kg: 80 }, { date: addDays(d0, 1), kg: 79 }]);
    expect(80 - (one[1]?.trend ?? 0)).toBeCloseTo(0.1, 1);
  });

  it('perte de 0,5 kg/semaine, 2 000 kcal mangées, vraie dépense 2 550 : à J28 la dépense mesurée est proche de 2 450', () => {
    const weighIns = Array.from({ length: 29 }, (_, i) => ({ date: addDays(d0, i), kg: 80 - (0.5 / 7) * i }));
    const days = Array.from({ length: 29 }, (_, i) => completeDay(addDays(d0, i), 2000));
    const m = measuredTdee({ days, trend: computeTrend(weighIns), endDate: addDays(d0, 28) });
    expect(m.value).not.toBeNull();
    expect(m.value ?? 0).toBeGreaterThan(2400);
    expect(m.value ?? 0).toBeLessThan(2550);
  });
});
