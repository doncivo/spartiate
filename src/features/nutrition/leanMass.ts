import type { DataAccess } from '../../db/repositories/dataAccess';
import { logFailure } from '../../platform/desktop/log';

/** D-1340 : dernière masse maigre importée de Santé ; `null` si aucune (jamais 0) ; lecture impossible : `null` et `leanMassUnreadable`, journalisé sans la valeur. */
export async function readLeanMassKg(access: DataAccess): Promise<{ readonly leanMassKg: number | null; readonly leanMassUnreadable?: true }> {
  try {
    const rows = await (await access.repos.measurements()).list('health_lean_mass_kg');
    const last = rows.length === 0 ? null : rows[rows.length - 1];
    return { leanMassKg: last !== null && last !== undefined && last.value > 0 ? last.value : null };
  } catch {
    logFailure('nutrition', 'lean-mass-read-failed');
    return { leanMassKg: null, leanMassUnreadable: true };
  }
}
