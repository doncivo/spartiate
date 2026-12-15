import { afterEach, describe, expect, it } from 'vitest';
import { createManualClock } from '../../../../src/domain/clock';
import { SYNC_CATALOGUE } from '../../../../src/domain/sync/syncTables';
import type { IsoDateTime, LocalDate } from '../../../../src/domain/types';
import { migrate } from '../../../../src/db/migrator';
import { migrations } from '../../../../src/db/migrations';
import { reintegrateUnknownFields } from '../../../../src/db/repositories';
import { resetAllData } from '../../../../src/sync/dataReset';
import { createMemorySyncLogger } from '../../../../src/sync/log';
import { createSimDevice, pair, setupFirst, syncFolders, type SimDevice, type SimSchema } from '../../../sim/syncDevice';

/**
 * EAU-0330 (D-26, BL-208, D-1026) : verres d'eau communs au PC et à l'iPhone, table publiée `water_intake`. Périmètre de non-régression :
 * (a) verre ajouté sur l'un, vu sur l'autre, annulé sur l'autre, rétabli ; (b) conflits hors ligne : deux verres au même instant restent deux lignes,
 * annulé d'un côté et rétabli de l'autre (dernière écriture) ; (c) instantané : un appareil qui rejoint tard reçoit les verres ; (d) « Repartir de
 * zéro » : verres effacés partout ; (e) appareil resté en 0.32.x (sv 27) : lignes gardées dans `sync_unknown`, réintégrées après la migration 0028.
 * Horloges manuelles, aucun délai réel.
 */
const PC = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const IPHONE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const day = (s: string) => s as LocalDate;
const DAY = day('2026-12-15');

let devices: SimDevice[] = [];
afterEach(async () => {
  await Promise.all(devices.map((d) => d.close()));
  devices = [];
});

async function pcAndIphone(schemaPc: SimSchema = 'i0'): Promise<[SimDevice, SimDevice]> {
  const pc = await createSimDevice(PC, { name: 'PC', schema: schemaPc });
  const iphone = await createSimDevice(IPHONE, { name: 'iPhone', schema: 'i0', devicePlatform: 'ios', clock: createManualClock(pc.clock.nowMs()) });
  devices = [pc, iphone];
  await setupFirst(pc);
  await pc.cycle();
  await pair(pc, iphone);
  await iphone.cycle();
  syncFolders(devices);
  await pc.cycle();
  return [pc, iphone];
}
async function roundTrip(list: readonly SimDevice[] = devices): Promise<void> {
  for (let i = 0; i < 2; i += 1) {
    for (const d of list) {
      d.clock.advance(1_000);
      await d.cycle();
    }
    syncFolders(list);
  }
}
const add = async (d: SimDevice, ml: number, time = '09:30', date: LocalDate = DAY) => (await d.data.repos.waterIntakes()).add({ date, time, ml });
const total = async (d: SimDevice, date: LocalDate = DAY) => (await (await d.data.repos.waterIntakes()).listBetween(date, date)).reduce((sum, g) => sum + g.ml, 0);
const rows = (d: SimDevice) => d.driver.select('SELECT id, date, time, ml, deleted_at IS NOT NULL AS gone FROM water_intake ORDER BY id');

describe('(a) verre ajouté sur un appareil, vu sur l’autre', () => {
  it('ajouté sur l’iPhone → total du PC ; annulé sur le PC → retiré sur l’iPhone ; rétabli sur l’iPhone → de retour sur le PC', async () => {
    const [pc, iphone] = await pcAndIphone();
    const glass = await add(iphone, 250);
    await add(iphone, 330, '12:00');
    await roundTrip();
    expect(await total(pc)).toBe(580);
    expect(await (await pc.data.repos.waterIntakes()).remove(glass.id)).toBe(true);
    await roundTrip();
    expect(await total(iphone)).toBe(330);
    iphone.clock.advance(5_000);
    expect(await (await iphone.data.repos.waterIntakes()).restore(glass.id)).toBe(true);
    await roundTrip();
    for (const d of [pc, iphone]) expect(await total(d)).toBe(580);
    expect(await rows(pc)).toEqual(await rows(iphone));
    for (const d of [pc, iphone]) {
      expect(await d.driver.select('SELECT 1 FROM sync_unknown')).toEqual([]);
      expect(await d.driver.select('SELECT 1 FROM sync_parked')).toEqual([]);
    }
  });
});

describe('(b) conflits hors ligne', () => {
  it('deux verres bus au même instant sur les deux appareils : deux lignes, total additionné, aucune perte', async () => {
    const [pc, iphone] = await pcAndIphone();
    await add(pc, 250, '09:30');
    await add(iphone, 250, '09:30');
    await roundTrip();
    for (const d of [pc, iphone]) {
      expect(await total(d)).toBe(500);
      expect(await d.driver.select('SELECT COUNT(*) AS n FROM water_intake')).toEqual([{ n: 2 }]);
    }
    expect(await rows(pc)).toEqual(await rows(iphone));
  });

  it('annulé sur le PC, annulé puis rétabli plus tard sur l’iPhone : rétabli partout (dernière écriture) ; même conflict_log des deux côtés', async () => {
    const [pc, iphone] = await pcAndIphone();
    const glass = await add(pc, 250);
    await roundTrip();
    await (await pc.data.repos.waterIntakes()).remove(glass.id);
    iphone.clock.advance(500);
    await (await iphone.data.repos.waterIntakes()).remove(glass.id);
    iphone.clock.advance(5_000);
    await (await iphone.data.repos.waterIntakes()).restore(glass.id);
    await roundTrip();
    for (const d of [pc, iphone]) expect(await total(d), d.id).toBe(250);
    const log = (d: SimDevice) => d.driver.select("SELECT table_name, row_id, field FROM conflict_log WHERE table_name = 'water_intake' ORDER BY row_id, field");
    expect(await log(pc)).toEqual(await log(iphone));
  });
});

describe('(c) instantané : un appareil qui rejoint tard', () => {
  it('les verres du jour et des jours précédents arrivent par l’instantané', async () => {
    const writer = await createSimDevice(PC, { name: 'PC', schema: 'i0' });
    const late = await createSimDevice(IPHONE, { name: 'iPhone', schema: 'i0', devicePlatform: 'ios', clock: createManualClock(writer.clock.nowMs()) });
    devices = [writer, late];
    await setupFirst(writer);
    await writer.cycle();
    await add(writer, 250, '09:30', day('2026-12-14'));
    await add(writer, 500, '10:30');
    await writer.cycle();
    writer.clock.advance(8 * 86_400_000);
    late.clock.advance(8 * 86_400_000);
    await writer.cycle();
    writer.clock.advance(11 * 60_000);
    late.clock.advance(11 * 60_000);
    await pair(writer, late);
    await late.cycle();
    expect(await rows(late)).toEqual(await rows(writer));
    expect(await total(late, day('2026-12-14'))).toBe(250);
    expect(await total(late)).toBe(500);
  });
});

describe('(d) « Repartir de zéro »', () => {
  it('les verres sont effacés sur les deux appareils (donnée de l’utilisateur, comme le journal)', async () => {
    const [pc, iphone] = await pcAndIphone();
    await add(pc, 250);
    await add(iphone, 330, '12:00');
    await roundTrip();
    pc.clock.advance(1_000);
    expect((await resetAllData(pc.data, SYNC_CATALOGUE, createMemorySyncLogger())).kind).toBe('done');
    expect(await total(pc)).toBe(0);
    await roundTrip();
    await roundTrip();
    for (const d of [pc, iphone]) {
      expect(await total(d), d.id).toBe(0);
      expect(await d.driver.select('SELECT COUNT(*) AS n FROM water_intake WHERE deleted_at IS NULL')).toEqual([{ n: 0 }]);
    }
  });
});

describe('(e) appareil resté en 0.32.x (sv 27, ADR 0011 §7.2)', () => {
  it('lignes reçues : aucune erreur, gardées dans sync_unknown ; réintégrées après la migration 0028', async () => {
    const [pc, iphone] = await pcAndIphone('v27');
    await add(iphone, 250);
    await roundTrip();
    expect((await pc.driver.select<{ table_name: string }>('SELECT DISTINCT table_name FROM sync_unknown ORDER BY table_name')).map((r) => r.table_name)).toEqual(['water_intake']);
    expect(await pc.driver.select("SELECT 1 FROM sqlite_master WHERE name = 'water_intake'")).toEqual([]);
    expect(await pc.driver.select('SELECT 1 FROM sync_parked')).toEqual([]);
    await migrate(pc.driver, migrations);
    await reintegrateUnknownFields(pc.driver, { catalogue: SYNC_CATALOGUE, now: new Date(pc.clock.nowMs()).toISOString() as IsoDateTime });
    expect(await pc.driver.select('SELECT 1 FROM sync_unknown')).toEqual([]);
    expect(await rows(pc)).toEqual(await rows(iphone));
    expect(await total(pc)).toBe(250);
  });
});
