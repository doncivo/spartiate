import { cleanup, render, screen } from '@testing-library/react';
import { openInfo, tipText } from '../testing/openInfo';
import { afterEach, describe, expect, it } from 'vitest';
import { addDays } from '../../../domain/localDate';
import { aggregateDays } from '../../../domain/nutrition/dayTotals';
import { DEFAULT_NUTRITION_PREFS } from '../../../domain/nutrition/prefs';
import { estimateTdee } from '../../../domain/nutrition/tdee';
import type { MealEntryInput, WeighIn } from '../../../domain/nutrition/types';
import { computeTrend } from '../../../domain/nutrition/weightTrend';
import type { LocalDate } from '../../../domain/types';
import { formatDayShort, formatInt, formatTenth, tNutrition } from '../../../i18n/nutritionText';
import type { NutritionSnapshot } from '../useCases';
import { DashboardView } from './DashboardView';
import { dashboardModel } from './model';

/** NUTRI-b (C-194) : le dashboard dit en toutes lettres quels jours sont estimés, avec l'incertitude ; rien n'est écrit comme une mesure. */
const TODAY = '2026-11-09' as LocalDate;
const d = (n: number): LocalDate => addDays(TODAY, n);

function snapshot(unlogged: readonly number[], loggedFrom = -59, weighFrom = -59, partial: readonly number[] = []): NutritionSnapshot {
  const entries: MealEntryInput[] = [];
  for (let i = loggedFrom; i <= -1; i += 1) {
    if (unlogged.includes(i)) continue;
    if (partial.includes(i)) {
      entries.push({ date: d(i), time: '12:00', kcal: 1000, proteinG: 50, fatG: 25, carbG: 100 } as MealEntryInput);
      continue;
    }
    for (const time of ['07:00', '13:00', '19:00']) entries.push({ date: d(i), time, kcal: 800, proteinG: 50, fatG: 25, carbG: 100 } as MealEntryInput);
  }
  const days = aggregateDays(d(-59), TODAY, entries, {});
  const weighIns: WeighIn[] = [];
  for (let i = weighFrom; i <= -2; i += 3) weighIns.push({ date: d(i), kg: 80 });
  const tdee = estimateTdee({ endDate: d(-1), days, weighIns, profile: null, activity: null, previousSmoothed: null });
  return { today: TODAY, reference: d(-1), days, weighIns, trend: computeTrend(weighIns), tdee, prefs: DEFAULT_NUTRITION_PREFS, goal: DEFAULT_NUTRITION_PREFS.goal, profile: null, target: null, targets: [] };
}

afterEach(cleanup);

/** Le DOM normalise les espaces (fines insécables comprises) : on normalise de même le texte attendu. */
const norm = (text: string): string => text.replace(/\s+/g, ' ');

describe('NUTRI-b : modèle du dashboard', () => {
  it('deux jours non loggés de la semaine : imputés à 2 400 kcal ± 120, marqués imputés', () => {
    const model = dashboardModel(snapshot([-3, -2]));
    expect(model.imputedKcal.reason).toBeNull();
    expect(model.imputedKcal.days.map((x) => x.date)).toEqual([d(-3), d(-2)]);
    expect(model.imputedKcal.days.every((x) => x.kcal === 2400 && x.spread === 120 && x.basis === 'imputed')).toBe(true);
  });
  it('les barres chiffrées restent celles du journal : un jour non logué garde kcal null', () => {
    const model = dashboardModel(snapshot([-3]));
    expect(model.bars.find((b) => b.date === d(-3))?.kcal).toBeNull();
  });
  it('aujourd’hui sans pesée : poids estimé par la tendance avec incertitude', () => {
    const model = dashboardModel(snapshot([]));
    expect(model.imputedWeightToday).toMatchObject({ date: TODAY, kg: 80, spread: 0.3, basis: 'imputed' });
  });
});

describe('NUTRI-b : écran', () => {
  it('dit les jours estimés, la valeur et l’incertitude en texte', async () => {
    render(<DashboardView snapshot={snapshot([-3, -2])} />);
    await openInfo('Balance 7 jours');
    expect(tipText(norm(tNutrition('imputedKcalLine', { n: 2, kcal: formatInt(2400), spread: formatInt(120) })))).toBeTruthy();
  });
  it('dit le poids estimé du jour sans pesée', async () => {
    render(<DashboardView snapshot={snapshot([])} />);
    await openInfo('Tendance de poids · 28 jours');
    expect(tipText(norm(tNutrition('imputedWeightLine', { kg: formatTenth(80), spread: formatTenth(0.3) })))).toBeTruthy();
  });
  it('la liste textuelle de la barre d’un jour estimé dit « estimé », la valeur et l’incertitude', () => {
    render(<DashboardView snapshot={snapshot([-3])} />);
    expect(screen.getByText(norm(tNutrition('barItemImputed', { day: formatDayShort(d(-3)), kcal: formatInt(2400), spread: formatInt(120) })))).toBeTruthy();
  });
  it('tendance en apprentissage (moins de 14 pesées) : le poids estimé, qui est la tendance, n’est pas affiché', () => {
    render(<DashboardView snapshot={snapshot([], -59, -14)} />);
    expect(screen.queryByText(/Ce n’est pas une mesure/)).toBeNull();
  });
  it('jour partiel : reste partiel, absent de la ligne des jours estimés', async () => {
    const model = dashboardModel(snapshot([-3], -59, -59, [-2]));
    expect(model.imputedKcal.days.map((x) => x.date)).toEqual([d(-3)]);
    render(<DashboardView snapshot={snapshot([-3], -59, -59, [-2])} />);
    await openInfo('Balance 7 jours');
    expect(tipText(norm(tNutrition('imputedKcalLine', { n: 1, kcal: formatInt(2400), spread: formatInt(120) })))).toBeTruthy();
  });
  it('trop peu de jours complets : pas d’estimation, la raison est dite', async () => {
    render(<DashboardView snapshot={snapshot([], -3)} />);
    await openInfo('Balance 7 jours');
    expect(tipText(tNutrition('imputedKcalNone'))).toBeTruthy();
    expect(screen.queryByText(/estimés, non mesurés/)).toBeNull();
  });
});
