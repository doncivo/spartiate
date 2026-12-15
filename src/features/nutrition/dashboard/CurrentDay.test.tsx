import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { aggregateDays } from '../../../domain/nutrition/dayTotals';
import { DEFAULT_NUTRITION_PREFS } from '../../../domain/nutrition/prefs';
import { estimateTdee } from '../../../domain/nutrition/tdee';
import type { MealEntryInput } from '../../../domain/nutrition/types';
import type { LocalDate } from '../../../domain/types';
import { tNutrition } from '../../../i18n/nutritionText';
import type { NutritionSnapshot } from '../useCases';
import { DashboardView } from './DashboardView';

/** BILAN-0330 (D-1064) : « Aujourd'hui, en cours » est un bloc à part, avec ses saisies ; il n'entre pas dans la couverture. */
const TODAY = '2026-11-09' as LocalDate;
afterEach(cleanup);

function snapshot(withEntries: boolean): NutritionSnapshot {
  const entries: MealEntryInput[] = withEntries ? [{ date: TODAY, time: '08:30', kcal: 420, proteinG: 30, fatG: 10, carbG: 50 } as MealEntryInput] : [];
  const days = aggregateDays('2026-09-11' as LocalDate, TODAY, entries, withEntries ? { [TODAY]: 'complete' } : {});
  const tdee = estimateTdee({ endDate: '2026-11-08' as LocalDate, days, weighIns: [], profile: null, activity: null, previousSmoothed: null });
  return {
    today: TODAY, reference: '2026-11-08' as LocalDate, days, weighIns: [], trend: [], tdee, prefs: DEFAULT_NUTRITION_PREFS, goal: DEFAULT_NUTRITION_PREFS.goal, profile: null, target: null, targets: [],
    todayEntries: withEntries ? [{ time: '08:30', name: 'Skyr nature', kcal: 420, source: 'ciqual' }] : [],
  } as NutritionSnapshot;
}

describe('BILAN-0330 : bloc « Aujourd\'hui, en cours »', () => {
  it('Given une saisie ce matin et le jour marqué complet, Then le bloc la liste et la couverture dit toujours aucun jour complet', () => {
    render(<DashboardView snapshot={snapshot(true)} />);
    const block = screen.getByRole('region', { name: tNutrition('currentDayTitle') });
    expect(tNutrition('currentDayTitle')).toBe('Aujourd’hui, en cours');
    expect(within(block).getByText(/Skyr nature/)).toBeTruthy();
    expect(within(block).getByText(/08:30/)).toBeTruthy();
    expect(screen.getByText(new RegExp(tNutrition('daysCompleteNone')))).toBeTruthy();
  });
  it('Given aucune saisie, Then le bloc dit « Rien de saisi », sans 0 kcal', () => {
    render(<DashboardView snapshot={snapshot(false)} />);
    const block = screen.getByRole('region', { name: tNutrition('currentDayTitle') });
    expect(within(block).getByText(tNutrition('currentDayEmpty'))).toBeTruthy();
    expect(within(block).queryByText(/\b0 kcal/)).toBeNull();
  });
});
