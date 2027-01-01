import { isLeanMassOutdated, leanMassInForceKg } from '../../domain/nutrition/checkIn';
import type { LocalDate } from '../../domain/types';
import type { DataAccess } from '../../db/repositories/dataAccess';
import { logFailure } from '../../platform/desktop/log';

/** D-1340 : dernière masse maigre importée de Santé, 90 jours au plus à `today` (D-1405) ; `null` si aucune ou trop ancienne (jamais 0), et `leanMassOutdated` dans ce second cas (D-1432) ; lecture impossible : `null` et `leanMassUnreadable`, journalisé sans la valeur. */
export async function readLeanMassKg(access: DataAccess, today: LocalDate): Promise<{ readonly leanMassKg: number | null; readonly leanMassUnreadable?: true; readonly leanMassOutdated?: true }> {
  try {
    const rows = await (await access.repos.measurements()).list('health_lean_mass_kg');
    const last = rows.at(-1);
    const measure = last === undefined ? null : { date: last.day, kg: last.value };
    return { leanMassKg: leanMassInForceKg(measure, today), ...(isLeanMassOutdated(measure, today) ? { leanMassOutdated: true as const } : {}) };
  } catch {
    logFailure('nutrition', 'lean-mass-read-failed');
    return { leanMassKg: null, leanMassUnreadable: true };
  }
}
