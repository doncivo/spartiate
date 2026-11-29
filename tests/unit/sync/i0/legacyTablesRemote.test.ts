import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openTestDb, type TestDb } from '../../../../src/db/repositories/sql/testSetup';
import type { SyncField, SyncOp } from '../../../../src/domain/sync/format';
import { SYNC_CATALOGUE } from '../../../../src/domain/sync/syncTables';
import type { DeviceId, Hlc, IsoDateTime } from '../../../../src/domain/types';
import { applyOps, type ApplyContext } from '../../../../src/sync/apply';
import { guarded } from '../../../../src/sync/guarded';
import { createMemorySyncLogger } from '../../../../src/sync/log';

// CLEAN-0311 (D-915, BL-003) : un journal distant écrit par un appareil plus ancien peut contenir des opérations sur les tables héritées de CircleTasks
// (`task`, `reminder`, `goal`, `space`…), que le catalogue de production ne publie plus. Le moteur les ignore sans planter et de façon visible :
// journal technique `apply-rejected` (`unknown-table`) quand les versions sont égales ; rangées dans `sync_unknown` (rien n'est perdu) quand l'émetteur est plus récent.
const SELF = '60000000-0000-4000-8000-0000000000c1' as DeviceId;
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const AT = '2026-10-05T08:00:00.000Z' as IsoDateTime;
const hlc = `${String(1_791_187_200_000).padStart(15, '0')}-0000-${B}` as Hlc;
const ID = '11111111-1111-4111-8111-111111111111';
const LEGACY_TABLES = ['task', 'reminder', 'goal', 'space', 'project', 'routine_log', 'checklist', 'checklist_item', 'recurrence'];

let db: TestDb;
let logger: ReturnType<typeof createMemorySyncLogger>;
const ctx = (remoteSv: number): ApplyContext => ({ catalogue: SYNC_CATALOGUE, localSv: 25, remoteSv, now: AT, knows: () => false, logger });
const ops = (): SyncOp[] => LEGACY_TABLES.map((t) => ({ t, id: ID, at: AT, f: new Map<string, SyncField>([['title', ['Ancienne ligne', hlc, null]]]) }));

beforeEach(async () => {
  db = await openTestDb(SELF, AT);
  logger = createMemorySyncLogger();
});
afterEach(() => db.close());

describe('journal distant avec des tables héritées retirées du catalogue', () => {
  it('le catalogue de production ne publie aucune table héritée', () => {
    for (const t of LEGACY_TABLES) expect(SYNC_CATALOGUE.table(t), t).toBeUndefined();
  });

  it('même version : chaque opération est refusée, journalisée (apply-rejected, unknown-table), rien n’est écrit ni rangé', async () => {
    const outcome = await guarded(db.data, (repos) => applyOps(repos, ops(), ctx(25)));
    expect(outcome.outcomes).toEqual(LEGACY_TABLES.map(() => 'rejected'));
    const rejected = logger.entries.filter((e) => e.event === 'apply-rejected');
    expect(rejected).toHaveLength(LEGACY_TABLES.length);
    for (const e of rejected) expect(e.detail).toEqual(expect.objectContaining({ table: 'unknown-table', reason: 'unknown-table' }));
    expect(await db.driver.select('SELECT * FROM sync_unknown')).toEqual([]);
    expect(await db.driver.select('SELECT * FROM sync_outbox')).toEqual([]);
  });

  it('émetteur plus récent : les champs sont rangés dans sync_unknown (visible, rien de perdu), sans exception', async () => {
    const outcome = await guarded(db.data, (repos) => applyOps(repos, ops(), ctx(26)));
    expect(outcome.outcomes).toEqual(LEGACY_TABLES.map(() => 'unknown'));
    const rows = await db.driver.select<{ table_name: string }>('SELECT table_name FROM sync_unknown ORDER BY table_name');
    expect(rows.map((r) => r.table_name).sort()).toEqual([...LEGACY_TABLES].sort());
  });
});
