import { afterEach, describe, expect, it } from 'vitest';
import type { SyncField, SyncOp } from '../../../../src/domain/sync/format';
import { SYNC_CATALOGUE } from '../../../../src/domain/sync/syncTables';
import type { DeviceId, Hlc, IsoDateTime } from '../../../../src/domain/types';
import { openBaseDb, type TestDb } from '../../../../src/db/repositories/sql/testSetup';
import { applyOps } from '../../../../src/sync/apply';
import { guarded } from '../../../../src/sync/guarded';
import { retryParked } from '../../../../src/sync/maintenance';
import type { SyncDeps } from '../../../../src/sync/deps';
import { createMemorySyncLogger } from '../../../../src/sync';

/**
 * SYNC-0305 (BL-189, trous 2 et 3 ; D-817, D-818, ADR 0011 avenant 40). (2) Une opération mise de côté garde le `sv` de son écrivain quand il est
 * inférieur au schéma local ; son rejeu (`retryParked`) l'applique avec ce `sv`, jamais celui de l'appareil : la garde de l'inventaire long joue.
 * (3) Après une valeur gardée et republiée (`reassertField`), le cache de la ligne marque le champ lui-même en attente (comme la base), pas `'+'`.
 * Données synthétiques.
 */
const SELF = '60000000-0000-4000-8000-000000000305' as DeviceId;
const OLD = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0305';
const NEW = 'cccccccc-cccc-4ccc-8ccc-cccccccc0305';
const AT = '2026-10-05T08:00:00.000Z' as IsoDateTime;
const P = '5c1d0e2f-0000-4000-8000-000000000305';
const h = (n: number, dev = OLD): Hlc => `${String(Date.parse(AT) + n).padStart(15, '0')}-0000-${dev}` as Hlc;
const ids = (n: number): string[] => Array.from({ length: n }, (_, i) => `item-${i}`);
const inv = (available: string[]): string =>
  JSON.stringify({ available, forced: [], forbidden: [], bodyweight: false, barbells: [], platesPerSideKg: [], dumbbells: null, kettlebellsKg: [], machines: [], cables: [] });
const LONG = inv(ids(70));
const EMPTY = inv([]);
const VEST = inv(['weighted-vest']);

let db: TestDb | null = null;
afterEach(async () => {
  await db?.close();
  db = null;
});
const open = (): TestDb => {
  if (!db) throw new Error('base absente');
  return db;
};
const op = (fields: Record<string, SyncField>): SyncOp => ({ t: 'equipment_profile', id: P, at: AT, f: new Map(Object.entries(fields)) });
const created = (inventory: string, n: number, dev: string): SyncOp => {
  const f = (v: SyncField[0]): SyncField => [v, h(n, dev), null];
  return op({ name: f('Salle'), kind: f('salle'), inventory: f(inventory), increments: f('{}'), created_at: f(AT), deleted_at: f(null), vest_kg: f(null) });
};
async function apply(ops: SyncOp[], remoteSv: number, fromSnapshot = false) {
  const logger = createMemorySyncLogger();
  const result = await guarded(open().data, (repos) => applyOps(repos, ops, { catalogue: SYNC_CATALOGUE, localSv: 25, remoteSv, now: AT, knows: () => false, logger, ...(fromSnapshot ? { fromSnapshot } : {}) }));
  return { result, logger };
}
const retry = () =>
  retryParked({ catalogue: SYNC_CATALOGUE, data: open().data, clock: { nowMs: () => Date.parse('2026-10-06T08:00:00.000Z') }, sv: 25, logger: createMemorySyncLogger() } as unknown as SyncDeps, { carryHeld: 0, released: [] });
const stored = async () => (await open().driver.select<{ inventory: string }>('SELECT inventory FROM equipment_profile WHERE id = ?', [P]))[0]?.inventory;
const conflicts = () => open().driver.select<{ field: string; discarded_value: string }>('SELECT field, discarded_value FROM conflict_log ORDER BY id');
const parkedOps = async () => (await open().driver.select<{ op: string }>('SELECT op FROM sync_parked')).map((p) => JSON.parse(p.op) as Record<string, unknown>);

describe('SYNC-0305 : rejeu d’une opération mise de côté au sv de son écrivain', () => {
  it('écriture partielle du sv 24 mise de côté, ligne créée ensuite avec 70 matériels : rejeu gardé, écart inscrit, rien d’écrasé', async () => {
    db = await openBaseDb(SELF, '2026-10-06T08:00:00.000Z');
    // Écriture d'inventaire d'un appareil au 24 reçue avant la ligne (ligne absente) : mise de côté, `sv` 24 noté.
    expect((await apply([op({ inventory: [EMPTY, h(5), h(1)] })], 24)).result.outcomes).toEqual(['parked']);
    expect((await parkedOps())[0]?.sv).toBe(24);
    // Création complète d'un appareil à jour avec la liste longue (hlc plus ancien que l'écriture du 24).
    expect((await apply([created(LONG, 1, NEW)], 25)).result.outcomes).toEqual(['applied']);
    await retry();
    expect(await stored()).toBe(LONG);
    const logged = await conflicts();
    expect(logged.map((c) => c.field)).toEqual(['inventory']);
    expect(logged[0]?.discarded_value).toBe(JSON.stringify(EMPTY));
    expect(await open().driver.select('SELECT 1 FROM sync_parked')).toEqual([]);
    // Rejeu terminé : un second passage ne change rien.
    await retry();
    expect(await stored()).toBe(LONG);
    expect(await conflicts()).toHaveLength(1);
  });

  it('écriture partielle du sv 25 mise de côté : rien noté, rejeu par la règle ordinaire (appliquée)', async () => {
    db = await openBaseDb(SELF, '2026-10-06T08:00:00.000Z');
    expect((await apply([op({ inventory: [VEST, h(5, NEW), h(1, NEW)] })], 25)).result.outcomes).toEqual(['parked']);
    expect((await parkedOps())[0]?.sv).toBeUndefined();
    await apply([created(LONG, 1, NEW)], 25);
    await retry();
    expect(await stored()).toBe(VEST);
    expect(await conflicts()).toEqual([]);
  });

  it('liste locale de 64 ou moins : rejeu du sv 24 appliqué comme avant', async () => {
    db = await openBaseDb(SELF, '2026-10-06T08:00:00.000Z');
    await apply([op({ inventory: [VEST, h(5), h(1)] })], 24);
    await apply([created(inv(ids(64)), 1, NEW)], 25);
    await retry();
    expect(await stored()).toBe(VEST);
  });
});

describe('SYNC-0305 : cache de la ligne après une valeur gardée (refreshRow)', () => {
  it('instantané du sv 24 : la seconde écriture écartée de la même ligne est inscrite aussi (champ en attente, pas « + »)', async () => {
    db = await openBaseDb(SELF, '2026-10-06T08:00:00.000Z');
    await apply([created(LONG, 1, NEW)], 25);
    // Deux enregistrements de la même ligne dans un lot d'instantané (ligne découpée) : le premier est gardé et republié, le second, plus
    // ancien que la valeur republiée, perd par hlc et, la valeur locale étant en attente, son écart est inscrit.
    await apply([op({ inventory: [EMPTY, h(5), null] }), op({ inventory: [VEST, h(6), null] })], 24, true);
    expect(await stored()).toBe(LONG);
    expect((await conflicts()).map((c) => c.discarded_value)).toEqual([JSON.stringify(EMPTY), JSON.stringify(VEST)]);
  });
});
