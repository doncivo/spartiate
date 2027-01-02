import { buildBaseline } from '../recovery/baseline';
import { RECOVERY_CONFIG } from '../recovery/config';
import type { ProgressionConfig } from './config';
import { isLowRecovery } from './constraints';

/**
 * MAX-0340, Q-228 B (D-1414, complète D-1249) : raisons de reporter la séance effort maximal d'un jour : score bas, sommeil trop court ou FC de
 * repos trop haute, aux seuils du moteur (`isLowRecovery`, § 11.3 : 33, 6 h, + 8 %). Module pur, lu seulement par les écrans de cette séance
 * (hors du départ). Une mesure absente ne reporte jamais.
 */

/** Jour de récupération publié (`recovery_day`), vu par cette règle. */
export interface RecoveryDayView {
  readonly day: string;
  readonly recovery: number | null;
  readonly sleepMinutes: number | null;
  readonly restingHr: number | null;
  readonly hrvMs: number | null;
}

export type MaxEffortPostponement =
  | { readonly kind: 'recovery'; readonly score: number }
  | { readonly kind: 'sleep'; readonly minutes: number }
  | { readonly kind: 'restingHr'; readonly bpm: number; readonly baseBpm: number };

/** Jours à lire avant `today` pour la base de la FC de repos. */
export const RESTING_HR_WINDOW_DAYS = RECOVERY_CONFIG.baselineWindowDays;

/** Base de la FC de repos : celle du score de récupération (`buildBaseline`, nuits valides jusqu'à la veille) ; null sous `minNights` nuits. */
export function restingHrBaseOf(days: readonly RecoveryDayView[], today: string): number | null {
  const nights = days.map((d) => ({ day: d.day, hrvMs: d.hrvMs, restingHr: d.restingHr, asleepMinutes: d.sleepMinutes, bedtimeMinutes: null, wakeMinutes: null }));
  const base = buildBaseline(nights, today, 'restingHr');
  return base.validNights >= RECOVERY_CONFIG.minNights ? base.stats.mean : null;
}

/** D-1447 : score, sommeil et FC de repos du jour tous lus : un import Santé en échec ensuite n'empêche pas de juger la journée. */
export function recoveryReadFor(days: readonly RecoveryDayView[], today: string): boolean {
  const now = days.find((d) => d.day === today);
  return now !== undefined && now.recovery !== null && now.sleepMinutes !== null && now.restingHr !== null;
}

/** Raisons de report du jour, dans l'ordre score, sommeil, FC de repos ; vide : rien ne reporte. */
export function maxEffortPostponements(days: readonly RecoveryDayView[], today: string, config: ProgressionConfig): MaxEffortPostponement[] {
  const now = days.find((d) => d.day === today);
  if (now === undefined) return [];
  const { recovery, sleepMinutes, restingHr } = now;
  const none = { recovery: null, sleepHours: null, restingHrDelta: null };
  const out: MaxEffortPostponement[] = [];
  if (recovery !== null && isLowRecovery({ ...none, recovery }, config)) out.push({ kind: 'recovery', score: recovery });
  if (sleepMinutes !== null && isLowRecovery({ ...none, sleepHours: sleepMinutes / 60 }, config)) out.push({ kind: 'sleep', minutes: sleepMinutes });
  const base = restingHr === null ? null : restingHrBaseOf(days, today);
  if (restingHr !== null && base !== null && base > 0 && isLowRecovery({ ...none, restingHrDelta: restingHr / base - 1 }, config)) out.push({ kind: 'restingHr', bpm: restingHr, baseBpm: base });
  return out;
}
