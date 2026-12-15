/**
 * BILAN-0330 (D-1064, Q-64 A) : le jour en cours est séparé des jours clos. Il est affiché à part (« Aujourd'hui, en cours ») et
 * n'entre ni dans la couverture ni dans la balance, même marqué « Complète » : seuls les jours clos (strictement avant `today`) comptent.
 * Un jour futur n'est ni en cours ni clos. Aucun jour vide n'est inventé : `current` vaut `null` sans jour à la date du jour.
 */
import type { LocalDate } from '../types';
import type { DayTotals } from './types';

export interface SplitDays {
  readonly current: DayTotals | null;
  readonly closed: readonly DayTotals[];
}

export function splitCurrentDay(days: readonly DayTotals[], today: LocalDate): SplitDays {
  return { current: days.find((d) => d.date === today) ?? null, closed: days.filter((d) => d.date < today) };
}
