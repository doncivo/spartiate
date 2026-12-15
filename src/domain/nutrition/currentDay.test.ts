import { describe, expect, it } from 'vitest';
import type { LocalDate } from '../types';
import { splitCurrentDay } from './currentDay';
import { weeklyBalance } from './journal';
import { coverageOfWindow } from './coverage';
import type { DayTotals } from './types';

/** BILAN-0330 (D-1064, Q-64 A) : le jour en cours est séparé des jours clos ; il n'entre ni dans la couverture ni dans la balance. Valeurs inventées. */
const day = (date: string, kcal: number | null, complete: boolean): DayTotals => ({
  date: date as LocalDate,
  state: complete ? 'complete' : 'partial',
  origin: complete ? 'declared' : 'inferred',
  entryCount: kcal === null ? 0 : 3,
  spanHours: kcal === null ? null : 10,
  kcal,
  proteinG: kcal === null ? null : 100,
  fatG: kcal === null ? null : 60,
  carbG: kcal === null ? null : 200,
  usableForTdee: complete && kcal !== null,
  reasons: [],
});

const TODAY = '2026-12-15' as LocalDate;
const days = [day('2026-12-12', 2000, true), day('2026-12-13', 2200, true), day('2026-12-14', 2400, true), day('2026-12-15', 900, true)];

describe('BILAN-0330 : splitCurrentDay', () => {
  it('Given un jour en cours marqué complet, When on sépare, Then il sort de la liste des jours clos', () => {
    const { current, closed } = splitCurrentDay(days, TODAY);
    expect(current?.date).toBe(TODAY);
    expect(current?.kcal).toBe(900);
    expect(closed.map((d) => d.date)).toEqual(['2026-12-12', '2026-12-13', '2026-12-14']);
  });
  it('Given aucun jour à la date du jour, Then current vaut null (jamais un jour vide inventé)', () => {
    expect(splitCurrentDay(days.slice(0, 3), TODAY).current).toBeNull();
  });
  it('Given un jour futur, Then il n\'est ni en cours ni clos', () => {
    const { current, closed } = splitCurrentDay([...days, day('2026-12-16', 1500, true)], TODAY);
    expect(current?.date).toBe(TODAY);
    expect(closed).toHaveLength(3);
  });
  it('Given les jours clos seuls, When on calcule balance et couverture à la veille, Then le jour en cours ne compte pas', () => {
    const { closed } = splitCurrentDay(days, TODAY);
    const balance = weeklyBalance(closed, [], null, '2026-12-14' as LocalDate);
    expect(balance.completeDays).toBe(3);
    expect(balance.averageKcal).toBe(2200);
    expect(coverageOfWindow(closed, [], '2026-12-14' as LocalDate).completeDays).toBe(3);
  });
});
