import { afterEach, describe, expect, it } from 'vitest';
import { createManualClock } from '../../../../src/domain/clock';
import { SYNC_CATALOGUE } from '../../../../src/domain/sync/syncTables';
import type { IsoDateTime } from '../../../../src/domain/types';
import { migrate } from '../../../../src/db/migrator';
import { migrations } from '../../../../src/db/migrations';
import { reintegrateUnknownFields } from '../../../../src/db/repositories';
import { resetAllData } from '../../../../src/sync/dataReset';
import { createMemorySyncLogger } from '../../../../src/sync/log';
import { createSimDevice, pair, setupFirst, syncFolders, type SimDevice, type SimSchema } from '../../../sim/syncDevice';

/**
 * VIDEO-0340 (D-26, BL-222, D-1195, D-1198) : liens vidéo communs au PC et à l'iPhone, table publiée `exercise_video_link`. Périmètre de non-régression :
 * (a) lien changé sur l'un, vu sur l'autre ; rendu au lien proposé sur l'autre ; (b) conflits hors ligne : le même exercice changé des deux côtés donne
 * UNE ligne, dernière écriture gagne, même journal des conflits des deux côtés ; (c) instantané : un appareil qui rejoint tard reçoit les liens ;
 * (d) « Repartir de zéro » : liens effacés partout (donnée de l'utilisateur, D-181) ; (e) appareil resté en 0.33.x (sv 28) : lignes gardées dans
 * `sync_unknown`, réintégrées après la migration 0029. Horloges manuelles, aucun délai réel.
 */
const PC = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const IPHONE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CUSTOM = '20000000-0000-4000-8000-000000000001';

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
const links = async (d: SimDevice) => [...(await (await d.data.repos.exerciseVideoLinks()).list())];
const set = async (d: SimDevice, exerciseId: string, url: string) => (await d.data.repos.exerciseVideoLinks()).set(exerciseId, url);
const rows = (d: SimDevice) => d.driver.select('SELECT id, exercise_id, url, deleted_at IS NOT NULL AS gone FROM exercise_video_link ORDER BY id');

describe('(a) lien changé sur un appareil, vu sur l’autre', () => {
  it('changé sur l’iPhone (exercice du contenu et exercice personnel) → vu sur le PC ; rendu au lien proposé sur le PC → retiré sur l’iPhone', async () => {
    const [pc, iphone] = await pcAndIphone();
    await set(iphone, 'bench-press-barbell', 'https://youtu.be/abc');
    await set(iphone, CUSTOM, 'https://example.com/mon-exercice');
    await roundTrip();
    expect(await links(pc)).toEqual([
      [CUSTOM, 'https://example.com/mon-exercice'],
      ['bench-press-barbell', 'https://youtu.be/abc'],
    ]);
    await (await pc.data.repos.exerciseVideoLinks()).clear('bench-press-barbell');
    await roundTrip();
    expect(await links(iphone)).toEqual([[CUSTOM, 'https://example.com/mon-exercice']]);
    expect(await rows(pc)).toEqual(await rows(iphone));
    for (const d of [pc, iphone]) {
      expect(await d.driver.select('SELECT 1 FROM sync_unknown')).toEqual([]);
      expect(await d.driver.select('SELECT 1 FROM sync_parked')).toEqual([]);
    }
  });
});

describe('(b) conflits hors ligne', () => {
  it('le même exercice changé des deux côtés : UNE ligne, le plus récent gagne partout, même journal des conflits', async () => {
    const [pc, iphone] = await pcAndIphone();
    await set(pc, 'squat-barbell', 'https://youtu.be/pc');
    iphone.clock.advance(5_000);
    await set(iphone, 'squat-barbell', 'https://youtu.be/iphone');
    await roundTrip();
    for (const d of [pc, iphone]) {
      expect(await links(d), d.id).toEqual([['squat-barbell', 'https://youtu.be/iphone']]);
      expect(await d.driver.select('SELECT COUNT(*) AS n FROM exercise_video_link')).toEqual([{ n: 1 }]);
    }
    const log = (d: SimDevice) => d.driver.select("SELECT table_name, row_id, field FROM conflict_log WHERE table_name = 'exercise_video_link' ORDER BY row_id, field");
    expect(await log(pc)).toEqual(await log(iphone));
  });

  it('changé sur le PC, rendu au lien proposé plus tard sur l’iPhone : rendu partout (dernière écriture)', async () => {
    const [pc, iphone] = await pcAndIphone();
    await set(pc, 'plank', 'https://youtu.be/a');
    await roundTrip();
    await set(pc, 'plank', 'https://youtu.be/b');
    iphone.clock.advance(5_000);
    await (await iphone.data.repos.exerciseVideoLinks()).clear('plank');
    await roundTrip();
    for (const d of [pc, iphone]) expect(await links(d), d.id).toEqual([]);
  });
});

describe('(c) instantané : un appareil qui rejoint tard', () => {
  it('les liens arrivent par l’instantané', async () => {
    const writer = await createSimDevice(PC, { name: 'PC', schema: 'i0' });
    const late = await createSimDevice(IPHONE, { name: 'iPhone', schema: 'i0', devicePlatform: 'ios', clock: createManualClock(writer.clock.nowMs()) });
    devices = [writer, late];
    await setupFirst(writer);
    await writer.cycle();
    await set(writer, 'bench-press-barbell', 'https://youtu.be/abc');
    await writer.cycle();
    writer.clock.advance(8 * 86_400_000);
    late.clock.advance(8 * 86_400_000);
    await writer.cycle();
    writer.clock.advance(11 * 60_000);
    late.clock.advance(11 * 60_000);
    await pair(writer, late);
    await late.cycle();
    expect(await rows(late)).toEqual(await rows(writer));
    expect(await links(late)).toEqual([['bench-press-barbell', 'https://youtu.be/abc']]);
  });
});

describe('(d) « Repartir de zéro »', () => {
  it('les liens choisis sont effacés sur les deux appareils ; les liens proposés du contenu restent (ils ne sont pas en base)', async () => {
    const [pc, iphone] = await pcAndIphone();
    await set(pc, 'bench-press-barbell', 'https://youtu.be/abc');
    await set(iphone, CUSTOM, 'https://example.com/x');
    await roundTrip();
    pc.clock.advance(1_000);
    expect((await resetAllData(pc.data, SYNC_CATALOGUE, createMemorySyncLogger())).kind).toBe('done');
    await roundTrip();
    await roundTrip();
    for (const d of [pc, iphone]) {
      expect(await links(d), d.id).toEqual([]);
      expect(await d.driver.select('SELECT COUNT(*) AS n FROM exercise_video_link WHERE deleted_at IS NULL')).toEqual([{ n: 0 }]);
    }
  });
});

describe('(e) appareil resté en 0.33.x (sv 28, ADR 0011 §7.2)', () => {
  it('lignes reçues : aucune erreur, gardées dans sync_unknown ; réintégrées après la migration 0029', async () => {
    const [pc, iphone] = await pcAndIphone('v28');
    await set(iphone, 'bench-press-barbell', 'https://youtu.be/abc');
    await roundTrip();
    expect((await pc.driver.select<{ table_name: string }>('SELECT DISTINCT table_name FROM sync_unknown ORDER BY table_name')).map((r) => r.table_name)).toEqual(['exercise_video_link']);
    expect(await pc.driver.select("SELECT 1 FROM sqlite_master WHERE name = 'exercise_video_link'")).toEqual([]);
    expect(await pc.driver.select('SELECT 1 FROM sync_parked')).toEqual([]);
    await migrate(pc.driver, migrations);
    await reintegrateUnknownFields(pc.driver, { catalogue: SYNC_CATALOGUE, now: new Date(pc.clock.nowMs()).toISOString() as IsoDateTime });
    expect(await pc.driver.select('SELECT 1 FROM sync_unknown')).toEqual([]);
    expect(await rows(pc)).toEqual(await rows(iphone));
    expect(await links(pc)).toEqual([['bench-press-barbell', 'https://youtu.be/abc']]);
  });
});
