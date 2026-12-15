/**
 * Suivi de l'eau (EAU-0330, BL-208, D-1026). Module pur : aucun accès base, aucune horloge (le jour local est donné par l'appelant).
 *
 * - Un verre = une ligne PUBLIÉE `water_intake` (migration 0028) : date locale, heure, millilitres. Annuler un verre = suppression logique.
 * - Cible quotidienne (2 500 ml par défaut) et taille du verre (250 ml par défaut) : réglage local `nutrition.water`, jamais publié (D-55).
 * - Un jour sans verre n'est JAMAIS un zéro : il est « aucune saisie » (null), comme un jour non loggé de la nutrition (§ 15.1). Aucune
 *   formulation de santé : le total et la cible, rien d'autre.
 */

import { addDays } from '../localDate';
import type { LocalDate, LocalTime } from '../types';

export interface WaterSettings {
  readonly targetMl: number;
  readonly glassMl: number;
}

export const WATER_DEFAULTS: WaterSettings = { targetMl: 2500, glassMl: 250 };
export const WATER_TARGET_RANGE = { min: 500, max: 10_000 } as const;
export const WATER_GLASS_RANGE = { min: 50, max: 1_000 } as const;
/** Borne d'un verre enregistré (CHECK de la migration 0028). */
export const WATER_ENTRY_MAX_ML = 5_000;
export const WATER_WEEK_DAYS = 7;

export interface WaterIntake {
  readonly id: string;
  readonly date: LocalDate;
  readonly time: LocalTime | string;
  readonly ml: number;
}

const inRange = (n: unknown, range: { readonly min: number; readonly max: number }): n is number => typeof n === 'number' && Number.isInteger(n) && n >= range.min && n <= range.max;

/** Un verre saisi : entier de 1 à 5 000 ml. */
export function waterEntryOk(ml: number): boolean {
  return Number.isInteger(ml) && ml >= 1 && ml <= WATER_ENTRY_MAX_ML;
}

/** Champs refusés d'un réglage (liste vide : valide). */
export function validateWaterSettings(settings: WaterSettings): readonly ('target' | 'glass')[] {
  const issues: ('target' | 'glass')[] = [];
  if (!inRange(settings.targetMl, WATER_TARGET_RANGE)) issues.push('target');
  if (!inRange(settings.glassMl, WATER_GLASS_RANGE)) issues.push('glass');
  return issues;
}

/** Lecture d'une valeur NON fiable (`nutrition.water`, `{ v: 1, targetMl, glassMl }`) : défaut champ par champ, jamais d'exception. */
export function parseWaterSettings(raw: unknown): WaterSettings {
  if (typeof raw !== 'object' || raw === null) return WATER_DEFAULTS;
  const value = raw as Record<string, unknown>;
  if (value['v'] !== 1) return WATER_DEFAULTS;
  return {
    targetMl: inRange(value['targetMl'], WATER_TARGET_RANGE) ? value['targetMl'] : WATER_DEFAULTS.targetMl,
    glassMl: inRange(value['glassMl'], WATER_GLASS_RANGE) ? value['glassMl'] : WATER_DEFAULTS.glassMl,
  };
}

/** Total des verres du jour local, ou null s'il n'y en a aucun (jamais 0). */
export function waterDayTotal(entries: readonly WaterIntake[], date: LocalDate): number | null {
  let total = 0;
  let any = false;
  for (const entry of entries) {
    if (entry.date !== date) continue;
    total += entry.ml;
    any = true;
  }
  return any ? total : null;
}

export interface WaterDay {
  readonly date: LocalDate;
  /** Total du jour, ou null : aucun verre saisi (jamais 0). */
  readonly ml: number | null;
  readonly reached: boolean;
}

export interface WaterWeek {
  /** Du plus ancien au plus récent ; le dernier est `endDate`. */
  readonly days: readonly WaterDay[];
  readonly loggedDays: number;
  /** Moyenne des SEULS jours saisis, arrondie ; null sans aucun jour saisi. */
  readonly averageMl: number | null;
  readonly daysReached: number;
}

/** Historique des 7 jours se terminant à `endDate` (jour local donné par l'appelant). */
export function waterWeek(entries: readonly WaterIntake[], endDate: LocalDate, targetMl: number): WaterWeek {
  const days: WaterDay[] = [];
  for (let back = WATER_WEEK_DAYS - 1; back >= 0; back -= 1) {
    const date = addDays(endDate, -back);
    const ml = waterDayTotal(entries, date);
    days.push({ date, ml, reached: ml !== null && ml >= targetMl });
  }
  const logged = days.filter((day): day is WaterDay & { ml: number } => day.ml !== null);
  return {
    days,
    loggedDays: logged.length,
    averageMl: logged.length === 0 ? null : Math.round(logged.reduce((sum, day) => sum + day.ml, 0) / logged.length),
    daysReached: days.filter((day) => day.reached).length,
  };
}
