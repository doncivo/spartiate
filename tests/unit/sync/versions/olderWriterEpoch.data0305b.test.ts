import { afterEach, describe, expect, it } from 'vitest';
import { createManualClock } from '../../../../src/domain/clock';
import type { RestoreMarker } from '../../../../src/platform/sync/types';
import { propagate } from '../../../sim/syncCloudSim';
import { createSimDevice, pair, setupFirst, syncFolders, type SimDevice } from '../../../sim/syncDevice';

/**
 * DATA-0305b (BL-122, D-405, D-847) : l'écrivain d'une partie gardée (`w`) noté par le chemin du CHANGEMENT D'ÉPOQUE (`epochSwitch.ts`, fusion
 * d'une réinitialisation : `writer: progress.from.deviceId`) et gardé à travers un vrai report d'époque (« Appliquer partout » d'un autre
 * appareil, M2 de l'ADR 0018). A est resté au schéma 18 (colonnes de la 0019 absentes), B et C sont à jour. Tests de non-régression : le
 * comportement était déjà correct, ils le figent. Données synthétiques.
 */
const NEW_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OLD_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const THIRD_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const M1 = '5c1d0e2f-0000-4000-8000-000000000401';
const ROUTINE = '5c1d0e2f-0000-4000-8000-000000000403';

let devices: SimDevice[] = [];
afterEach(async () => {
  await Promise.all(devices.map((d) => d.close()));
  devices = [];
});

const INSERT = `INSERT INTO mesocycle (id, routine_id, start_date, weeks, unlimited, deload_week, block_origin_week, block_origin_index, rotation_index, pauses, status, outcome, ended_on, created_at, updated_at, device_id, hlc)
  VALUES (?, ?, '2026-11-16', 5, 0, NULL, 1, 0, 0, '[]', 'active', NULL, NULL, ?, ?, ?, ?)`;
const createCycleOn18 = (a: SimDevice) => {
  const at = new Date(a.clock.nowMs()).toISOString();
  return a.driver.execute(INSERT, [M1, ROUTINE, at, at, a.id, a.hlc.now()]);
};
const parkedOf = (d: SimDevice) => d.driver.select<{ op: string; reason: string }>("SELECT op, reason FROM sync_parked WHERE reason = 'missing-row'");
const warnings = (d: SimDevice): readonly string[] => d.service.status().warnings ?? [];
const events = (d: SimDevice): string[] => d.logger.entries.map((e) => e.event);

async function roundTrip(list: readonly SimDevice[], times = 2): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    for (const d of list) {
      syncFolders(list);
      d.clock.advance(1_000);
      await d.cycle();
    }
  }
}

async function backupOf(device: SimDevice): Promise<Map<string, unknown[]>> {
  const tables = await device.driver.select<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'search_index%' AND name NOT LIKE 'sqlite_%'");
  const copy = new Map<string, unknown[]>();
  for (const { name } of tables) copy.set(name, await device.driver.select(`SELECT * FROM ${name}`));
  return copy;
}

async function restore(device: SimDevice, copy: Map<string, unknown[]>): Promise<void> {
  await device.driver.execute('PRAGMA foreign_keys = OFF');
  await device.driver.transaction(async (tx) => {
    await tx.execute('INSERT INTO sync_guard (id) VALUES (1)');
    for (const [table, rows] of copy) {
      if (table === 'sync_guard' || table === 'schema_migrations') continue;
      await tx.execute(`DELETE FROM ${table}`);
      for (const row of rows as Record<string, string | number | null>[]) {
        const cols = Object.keys(row);
        await tx.execute(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c] ?? null));
      }
    }
    await tx.execute('DELETE FROM sync_guard');
  });
  await device.driver.execute('PRAGMA foreign_keys = ON');
  const marker: RestoreMarker = { backup: 'spartiate-daily-20261116.db', backupTakenAt: '2026-11-16T07:00:00.000Z' as RestoreMarker['backupTakenAt'], restoredAt: new Date(device.clock.nowMs()).toISOString() as RestoreMarker['restoredAt'], schemaVersion: 18 };
  device.platform.testing.setRestoreMarker(marker);
  await device.restart();
}

describe('BL-122 : `w` noté par le changement d’époque et gardé par un vrai report', () => {
  it('réinitialisation ouverte par l’appareil resté en 18 : B, à jour, fusionne son instantané et note { sv: 18, w: A }', async () => {
    const b = await createSimDevice(NEW_ID, { name: 'PC', schema: 'i0' });
    const a = await createSimDevice(OLD_ID, { name: 'iPhone', schema: 'v18', clock: createManualClock(b.clock.nowMs()) });
    devices = [b, a];
    await setupFirst(b);
    await b.cycle();
    await pair(b, a);
    await a.cycle();
    syncFolders(devices);
    await b.cycle();
    await createCycleOn18(a);
    // A réinitialise : l'instantané d'ouverture de l'époque n+1 porte le cycle sans les colonnes de la 0019.
    expect((await a.service.resetSync()).kind).toBe('started');
    propagate(a.folder, b.folder, a.id);
    b.clock.advance(1_000);
    expect((await b.cycle()).phase).toBe('reset-required');
    // Ce que B aurait gardé en lisant le journal de l'époque n est retiré : seule la fusion du changement d'époque peut le noter.
    await b.driver.execute("DELETE FROM sync_parked WHERE reason = 'missing-row'");
    syncFolders(devices);
    const recovery = await (async () => {
      await a.platform.key.openPairing('show');
      const payload = await a.platform.key.pairingPayload();
      await a.platform.key.closePairing();
      return payload.recoveryKey;
    })();
    await b.platform.key.openPairing('import');
    await b.platform.key.import({ recoveryKey: recovery });
    await roundTrip(devices, 3);
    expect(b.service.status().reset?.step).toBe('done');
    const parked = await parkedOf(b);
    expect(parked).toHaveLength(1);
    expect(JSON.parse(parked[0]?.op ?? '{}')).toMatchObject({ id: M1, sv: 18, w: a.id });
    expect(warnings(b)).toContain('older-device');
    expect(warnings(b)).not.toContain('received-unapplied');
  });

  it('M2 par un vrai report : C restaure et applique partout ; la partie gardée par B garde { sv: 18, w: A }, toujours « appareil plus ancien »', async () => {
    const b = await createSimDevice(NEW_ID, { name: 'PC', schema: 'i0' });
    const a = await createSimDevice(OLD_ID, { name: 'iPhone', schema: 'v18', clock: createManualClock(b.clock.nowMs()) });
    const c = await createSimDevice(THIRD_ID, { name: 'Portable', schema: 'i0', clock: createManualClock(b.clock.nowMs()) });
    devices = [b, a, c];
    await setupFirst(b);
    await b.cycle();
    await pair(b, a);
    await pair(b, c);
    await roundTrip(devices);
    const copy = await backupOf(c);
    await createCycleOn18(a);
    await roundTrip(devices);
    expect(JSON.parse((await parkedOf(b))[0]?.op ?? '{}')).toMatchObject({ sv: 18, w: a.id });
    // C restaure une sauvegarde d'avant le cycle et ouvre l'époque n+1 (« Appliquer partout ») ; B change d'époque par le report.
    await restore(c, copy);
    await c.service.chooseRestoreOption('apply-everywhere');
    await roundTrip(devices, 3);
    expect(events(b)).toContain('epoch-carry');
    const parked = await parkedOf(b);
    expect(parked).toHaveLength(1);
    expect(JSON.parse(parked[0]?.op ?? '{}')).toMatchObject({ id: M1, sv: 18, w: a.id });
    expect(warnings(b)).toContain('older-device');
    expect(warnings(b)).not.toContain('received-unapplied');
  });
});
