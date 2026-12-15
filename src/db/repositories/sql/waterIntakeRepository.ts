import type { WriteStamper } from '../../../domain/hlc';
import { uuidGenerator, type IdGenerator } from '../../../domain/id';
import { waterEntryOk, type WaterIntake } from '../../../domain/nutrition/water';
import { isLocalDate, isLocalTime, type LocalDate } from '../../../domain/types';
import type { SqlExecutor, SqlRow } from '../../driver';
import { RepositoryError } from '../common';
import type { WaterIntakeRepository } from '../waterIntakeRepository';

interface WaterRow extends SqlRow {
  readonly id: string;
  readonly date: string;
  readonly time: string;
  readonly ml: number;
}

/**
 * Verres d'eau publiés (EAU-0330, D-1026). Toute écriture prend son tampon HLC juste avant son `db.execute`. Validation par le domaine avant toute
 * écriture ; les CHECK de la migration 0028 restent le dernier recours.
 */
export function createWaterIntakeRepository(db: SqlExecutor, stamper: WriteStamper, ids: IdGenerator = uuidGenerator): WaterIntakeRepository {
  const toGlass = (row: WaterRow): WaterIntake => ({ id: row.id, date: row.date as LocalDate, time: row.time, ml: Number(row.ml) });
  const flip = async (id: string, from: 'live' | 'gone'): Promise<boolean> => {
    const stamp = stamper.next();
    const done =
      from === 'live'
        ? await db.execute('UPDATE water_intake SET deleted_at = ?, updated_at = ?, device_id = ?, hlc = ? WHERE id = ? AND deleted_at IS NULL', [stamp.at, stamp.at, stamp.deviceId, stamp.hlc, id])
        : await db.execute('UPDATE water_intake SET deleted_at = NULL, updated_at = ?, device_id = ?, hlc = ? WHERE id = ? AND deleted_at IS NOT NULL', [stamp.at, stamp.deviceId, stamp.hlc, id]);
    return done.rowsAffected > 0;
  };

  return {
    async add(draft) {
      const id = String(ids.next());
      if (!waterEntryOk(draft.ml) || !isLocalDate(draft.date) || !isLocalTime(draft.time)) throw new RepositoryError('invalid', 'water_intake', id);
      const stamp = stamper.next();
      await db.execute('INSERT INTO water_intake (id, date, time, ml, created_at, updated_at, device_id, hlc) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [id, draft.date, draft.time, draft.ml, stamp.at, stamp.at, stamp.deviceId, stamp.hlc]);
      return { id, date: draft.date, time: draft.time, ml: draft.ml };
    },

    remove: (id) => flip(id, 'live'),
    restore: (id) => flip(id, 'gone'),

    async listBetween(from, to) {
      const rows = await db.select<WaterRow>('SELECT id, date, time, ml FROM water_intake WHERE deleted_at IS NULL AND date >= ? AND date <= ? ORDER BY date, time, created_at, id', [from, to]);
      return rows.map(toGlass);
    },
  };
}
