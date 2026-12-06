import { addDays, weekdayOf } from '../localDate';
import { isLocalDate, type LocalDate } from '../types';
import { daysBetween } from './programPause';

/**
 * Date de début d'un cycle (CYCLE-0316, demande d'Ali du 06/12 ; D-1010). Module pur, sans horloge : la date locale du jour est fournie.
 *
 * - Aujourd'hui par défaut ; « lundi prochain » en un geste (toujours après aujourd'hui : un lundi propose le lundi suivant).
 * - Jamais dans le passé : une date antérieure à aujourd'hui est refusée (`null`).
 * - Avant la date, le cycle est « pas commencé » (`mesocycleState`) et aucun jour n'est manqué (`countsAsMissedDay`).
 * - La date est la colonne `start_date` existante de `mesocycle` : aucune migration, aucun changement de ce qui est publié.
 */

export type CycleStartChoice = 'today' | 'nextMonday';
export const CYCLE_START_CHOICES: readonly CycleStartChoice[] = ['today', 'nextMonday'];

/** Lundi strictement après `today`. */
export function nextMonday(today: LocalDate): LocalDate {
  return addDays(today, 8 - weekdayOf(today));
}

/** Date de début du choix `choice` à la date `today`. */
export const cycleStartFor = (choice: CycleStartChoice, today: LocalDate): LocalDate => (choice === 'nextMonday' ? nextMonday(today) : today);

/** Date de début acceptée (aujourd'hui ou plus tard) ; `null` : illisible ou passée. */
export function acceptCycleStart(start: unknown, today: LocalDate): LocalDate | null {
  if (typeof start !== 'string' || !isLocalDate(start) || !isLocalDate(today)) return null;
  return daysBetween(today, start) >= 0 ? start : null;
}

/**
 * Jour de clôture (`stopped`) d'un cycle actif remplacé par un cycle qui commence à `start` : le jour du geste `today` si le nouveau
 * commence plus tard (lundi prochain), sinon son début ; jamais une date future.
 */
export const stoppedOnFor = (start: LocalDate, today: LocalDate): LocalDate => (daysBetween(today, start) > 0 ? today : start);

/** Le jour précède-t-il le début du cycle ? */
export const isBeforeCycleStart = (startDate: LocalDate, date: LocalDate): boolean => daysBetween(startDate, date) < 0;
