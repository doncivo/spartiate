import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { addDays } from '../../../domain/localDate';
import { aggregateDays } from '../../../domain/nutrition/dayTotals';
import { DEFAULT_NUTRITION_PREFS } from '../../../domain/nutrition/prefs';
import { estimateTdee } from '../../../domain/nutrition/tdee';
import type { MealEntryInput, WeighIn } from '../../../domain/nutrition/types';
import { computeTrend } from '../../../domain/nutrition/weightTrend';
import type { LocalDate } from '../../../domain/types';
import { formatDayShort } from '../../../i18n/nutritionText';
import type { NutritionSnapshot } from '../useCases';
import { openRow } from '../testing/openInfo';
import { DashboardView } from './DashboardView';
import { dashboardModel } from './model';

/**
 * FIX-0320b (D-1015) : la valeur de poids du tableau de bord dit « tendance » ou « dernière pesée le … » ; la courbe a sa légende.
 * Données synthétiques : 80 kg constants, une pesée tous les 3 jours.
 */
const TODAY = '2026-11-09' as LocalDate;
const d = (n: number): LocalDate => addDays(TODAY, n);

function snapshot(weighFrom: number): NutritionSnapshot {
  const entries: MealEntryInput[] = [];
  for (let i = -59; i <= -1; i += 1) {
    for (const time of ['07:00', '13:00', '19:00']) entries.push({ date: d(i), time, kcal: 800, proteinG: 50, fatG: 25, carbG: 100 } as MealEntryInput);
  }
  const days = aggregateDays(d(-59), TODAY, entries, {});
  const weighIns: WeighIn[] = [];
  for (let i = weighFrom; i <= -2; i += 3) weighIns.push({ date: d(i), kg: 80 });
  const tdee = estimateTdee({ endDate: d(-1), days, weighIns, profile: null, activity: null, previousSmoothed: null });
  return { today: TODAY, reference: d(-1), days, weighIns, trend: computeTrend(weighIns), tdee, prefs: DEFAULT_NUTRITION_PREFS, goal: DEFAULT_NUTRITION_PREFS.goal, profile: null, target: null, targets: [] };
}

afterEach(cleanup);
const norm = (text: string): string => text.replace(/\s+/g, ' ');
const LEGEND = 'Points : pesées · ligne : tendance';

describe('FIX-0320b : poids du tableau de bord, nommé', () => {
  it('en apprentissage : la valeur en grand est la dernière pesée, datée ; la ligne « Dernière pesée : » n’est plus répétée', async () => {
    const snap = snapshot(-14);
    const model = dashboardModel(snap);
    expect(model.learning).toBe(true);
    const date = formatDayShort(model.lastWeighIn?.date as LocalDate);
    render(<DashboardView snapshot={snap} />);
    expect(screen.getByText(norm(`80 kg · dernière pesée le ${date}`))).toBeInTheDocument();
    expect(screen.queryByText(/Dernière pesée :/)).toBeNull();
    expect(screen.queryByText(/kg · tendance$/)).toBeNull();
    await openRow('Tendance du poids sur 28 jours');
    expect(screen.getByText(LEGEND)).toBeInTheDocument();
  });

  it('hors apprentissage : la valeur en grand est dite « tendance », la dernière pesée reste sur sa ligne', async () => {
    const snap = snapshot(-59);
    const model = dashboardModel(snap);
    expect(model.learning).toBe(false);
    render(<DashboardView snapshot={snap} />);
    expect(screen.getByText(/^80 kg · tendance$/)).toBeInTheDocument();
    expect(screen.getByText(/^Dernière pesée : 80 kg/)).toBeInTheDocument();
    expect(screen.queryByText(/kg · dernière pesée le/)).toBeNull();
    await openRow('Tendance du poids sur 28 jours');
    expect(screen.getByText(LEGEND)).toBeInTheDocument();
  });
});
