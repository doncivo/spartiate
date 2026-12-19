import { cleanup, render, screen } from '@testing-library/react';
import { openInfo, tipText } from '../testing/openInfo';
import { afterEach, describe, expect, it } from 'vitest';
import { addDays } from '../../../domain/localDate';
import { aggregateDays } from '../../../domain/nutrition/dayTotals';
import { DEFAULT_NUTRITION_PREFS } from '../../../domain/nutrition/prefs';
import { estimateTdee } from '../../../domain/nutrition/tdee';
import type { WeighIn } from '../../../domain/nutrition/types';
import { computeTrend } from '../../../domain/nutrition/weightTrend';
import type { StepsDay } from '../../../domain/nutrition/stepsAdjustment';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { openBaseDb } from '../../../db/repositories/sql/testSetup';
import { tNutrition } from '../../../i18n/nutritionText';
import { loadNutritionSnapshot, type NutritionSnapshot } from '../useCases';
import { DashboardView } from './DashboardView';

/** REPAS-029b : dépense ajustée aux pas, affichage seul, avec sa source ; raisons dites ; jamais comptée deux fois (C-9, C-10). */
const TODAY = '2026-11-09' as LocalDate;
const d = (n: number): LocalDate => addDays(TODAY, n);
const DEVICE = '60000000-0000-4000-8000-0000000000ea' as DeviceId;

function snapshot(stepsDays: readonly StepsDay[] | null, weightMeasured?: number): NutritionSnapshot {
  const days = aggregateDays(d(-59), TODAY, [], {});
  const weighIns: WeighIn[] = [{ date: d(-2), kg: 80 }];
  const tdee = estimateTdee({ endDate: d(-1), days, weighIns, profile: { sex: 'male', birthYear: 1990, heightCm: 180 }, activity: 'moderate', previousSmoothed: null });
  const shown = weightMeasured === undefined ? tdee : { ...tdee, weightMeasured };
  return { today: TODAY, reference: d(-1), days, weighIns, trend: computeTrend(weighIns), tdee: shown, prefs: DEFAULT_NUTRITION_PREFS, goal: DEFAULT_NUTRITION_PREFS.goal, profile: null, target: null, targets: [], stepsDays };
}
const base = (steps: number): StepsDay[] => Array.from({ length: 28 }, (_, i) => ({ day: d(-2 - i), steps }));
const norm = (t: string): string => t.replace(/\s+/g, ' ');

afterEach(cleanup);

describe('Dashboard : dépense ajustée aux pas', () => {
  it('pas d\'hier au-dessus de la base : ajustement signé, source affichée', async () => {
    render(<DashboardView snapshot={snapshot([...base(8000), { day: d(-1), steps: 12000 }])} />);
    await openInfo('Dépense estimée');
    expect(tipText(/\+120 kcal sur la part formule \(100 %\)/)).toBeTruthy();
    expect(tipText(norm(tNutrition('stepsAdjSource')))).toBeTruthy();
  });
  it('les pas de la veille très au-dessus de la base : écart plafonné, la mention de plafond est dite', async () => {
    render(<DashboardView snapshot={snapshot([...base(2000), { day: d(-1), steps: 40000 }])} />);
    await openInfo('Dépense estimée');
    expect(tipText(/[+]300 kcal sur la part formule/)).toBeTruthy();
    expect(tipText(tNutrition('stepsAdjCapped'))).toBeTruthy();
  });
  it('les pas de la veille proches de la base : aucune mention de plafond', async () => {
    render(<DashboardView snapshot={snapshot([...base(8000), { day: d(-1), steps: 9000 }])} />);
    await openInfo('Dépense estimée');
    expect(screen.queryByText(tNutrition('stepsAdjCapped'), { exact: false })).toBeNull();
  });
  it('aucun pas importé : la raison, jamais un ajustement à 0', async () => {
    render(<DashboardView snapshot={snapshot([])} />);
    await openInfo('Dépense estimée');
    expect(tipText(tNutrition('stepsAdjNoSteps'))).toBeTruthy();
    expect(screen.queryByText(/sur la part formule/)).toBeNull();
  });
  it('lecture impossible : la raison', async () => {
    render(<DashboardView snapshot={snapshot(null)} />);
    await openInfo('Dépense estimée');
    expect(tipText(tNutrition('stepsAdjUnreadable'))).toBeTruthy();
  });
  it('dépense mesurée seule : déjà comprise, aucun ajustement', async () => {
    render(<DashboardView snapshot={snapshot([...base(8000), { day: d(-1), steps: 12000 }], 1)} />);
    await openInfo('Dépense estimée');
    expect(tipText(tNutrition('stepsAdjMeasuredOnly'))).toBeTruthy();
  });
});

describe('REPAS-029b C-9 : la dépense du moteur (check-in) ignore les pas', () => {
  it('l\'instantané garde la même dépense avec ou sans pas importés', async () => {
    const db = await openBaseDb(DEVICE, '2026-11-09T11:00:00.000Z');
    try {
      const without = await loadNutritionSnapshot(db.data, TODAY);
      const samples = await db.data.repos.recoverySamples();
      const rows = Array.from({ length: 29 }, (_, i) => ({ type: 'pas' as const, startAt: `${d(-1 - i)}T12:00:00.000Z`, endAt: `${d(-1 - i)}T12:00:00.000Z`, value: 20_000 + i, stage: null, source: 'pas.csv' }));
      await samples.upsertTotals(rows, '2026-11-09T11:00:00.000Z');
      const withSteps = await loadNutritionSnapshot(db.data, TODAY);
      expect(withSteps.tdee).toEqual(without.tdee);
      expect(withSteps.stepsDays?.length).toBe(29);
      expect(without.stepsDays).toEqual([]);
    } finally {
      await db.close();
    }
  });
});

describe('NUTRI-1812 (D-1341) : énergie par pas selon le poids de tendance', () => {
  it('poids de tendance inconnu : la raison est dite, aucun ajustement', async () => {
    render(<DashboardView snapshot={{ ...snapshot([...base(8000), { day: d(-1), steps: 12000 }]), trend: [] }} />);
    await openInfo('Dépense estimée');
    expect(tipText(tNutrition('stepsAdjNoWeight'))).toBeTruthy();
    expect(screen.queryByText(/sur la part formule/)).toBeNull();
  });
  it('le poids de tendance (et non un coefficient fixe) règle l\'énergie : 80 kg, 4 000 pas de plus = +120 kcal', async () => {
    render(<DashboardView snapshot={snapshot([...base(8000), { day: d(-1), steps: 12000 }])} />);
    await openInfo('Dépense estimée');
    expect(tipText(/\+120 kcal sur la part formule/)).toBeTruthy();
  });
});
