import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_GENERATION_CONFIG as CONFIG } from '../../../domain/training/config';
import { createMesocycleSpec, type MesocycleSpec } from '../../../domain/training/mesocycle';
import { pauseProgram } from '../../../domain/training/programPause';
import type { DeviceId } from '../../../domain/types';
import { day, OTHER_ROUTINE_ID, ROUTINE_ID, START } from '../../../../tests/fixtures/training/mesocycle';
import { openBaseDb, type TestDb } from './testSetup';

/**
 * FIX-0320c (BL-194, D-1016) : `MesocycleRepository.keep` règle deux cycles actifs (commencés sur deux appareils). Le cycle gardé ne change
 * pas ; chaque autre cycle actif est clos (`completed`, `stopped`) à la date de début du cycle gardé, ou au jour `today` si ce début est
 * futur (D-1010), par la même écriture que la clôture de `start` (horodatage, appareil, HLC) : la ligne est donc capturée pour la synchro
 * comme toute clôture. Aucune migration.
 */

const DEVICE = '60000000-0000-4000-8000-0000000003c0' as DeviceId;
const M1 = '6d3c2b1a-0000-4000-8000-0000000003c1';
const M2 = '6d3c2b1a-0000-4000-8000-0000000003c2';
const M3 = '6d3c2b1a-0000-4000-8000-0000000003c3';
let db: TestDb;
afterEach(async () => db.close());

const spec = (routineId = ROUTINE_ID, startDate = START): MesocycleSpec => {
  const s = createMesocycleSpec({ routineId, startDate, weeks: 5 }, CONFIG);
  if (s === null) throw new Error('spec');
  return s;
};
const repo = () => db.data.repos.mesocycles();
const outbox = () => db.driver.select<{ row_id: string; field: string }>("SELECT row_id, field FROM sync_outbox WHERE table_name = 'mesocycle' ORDER BY row_id, field");

/** Cycle `id` actif reçu d'un autre appareil (copie de M1, autre début), sans passer par `start` qui clôt les actifs. */
async function receivedActive(id: string, startDate: string, routineId = OTHER_ROUTINE_ID): Promise<void> {
  await db.driver.execute(
    `INSERT INTO mesocycle (id, routine_id, start_date, weeks, unlimited, deload_week, block_origin_week, block_origin_index, rotation_index, pauses, status, outcome, ended_on, created_at, updated_at, device_id, hlc)
     SELECT ?, ?, ?, weeks, unlimited, deload_week, block_origin_week, block_origin_index, rotation_index, pauses, status, outcome, ended_on, created_at, updated_at, device_id, hlc FROM mesocycle WHERE id = ?`,
    [id, routineId, startDate, M1],
  );
}
/** File déjà publiée : seules les écritures suivantes y entrent. */
const published = () => db.driver.execute('DELETE FROM sync_outbox');
async function twoActive(secondStart = day(3)): Promise<void> {
  db = await openBaseDb(DEVICE, `${day(20)}T08:00:00.000Z`);
  await db.data.transaction(async (repos) => (await repos.mesocycles()).start(spec(), { id: M1, today: START }));
  await receivedActive(M2, secondStart);
  expect(await (await repo()).activeCount()).toBe(2);
  await published();
}

describe('MesocycleRepository.keep (FIX-0320c, D-1016)', () => {
  it('garder le plus récent : l’autre est clos (stopped) à la date de début du cycle gardé ; le gardé garde ses valeurs, réaffirmées pour la synchro', async () => {
    await twoActive();
    const keptBefore = await (await repo()).get(M2);
    if (!keptBefore) throw new Error('M2');
    const result = await db.data.transaction(async (repos) => (await repos.mesocycles()).keep(M2, { today: day(20), closeIds: [M1] }));
    expect(result.closedIds).toEqual([M1]);
    expect(result.closedOn).toBe(day(3));
    const { updatedAt: _u, hlc: _h, ...values } = keptBefore;
    expect(result.kept).toMatchObject(values);
    expect(await (await repo()).get(M1)).toMatchObject({ status: 'completed', outcome: 'stopped', endedOn: day(3), deviceId: DEVICE });
    const kept = await (await repo()).get(M2);
    expect(kept).toMatchObject(values);
    const closed = await (await repo()).get(M1);
    // Relecture sync-icloud : le cycle gardé est réaffirmé au MÊME hlc que les clôtures (un seul tampon) : deux choix croisés ne closent
    // jamais les deux, et l'autre appareil ne voit jamais un groupe coupé.
    expect(kept?.hlc).toBeDefined();
    expect(kept?.hlc).toBe(closed?.hlc);
    expect(await (await repo()).activeCount()).toBe(1);
    expect((await (await repo()).current())?.id).toBe(M2);
    expect((await outbox()).filter((r) => r.row_id === M1).map((r) => r.field)).toEqual(expect.arrayContaining(['ended_on', 'outcome', 'status']));
    expect((await outbox()).filter((r) => r.row_id === M2).map((r) => r.field)).toEqual(['ended_on', 'outcome', 'pauses', 'status']);
    // Valeurs du gardé inchangées dans la base, horloges de champ à son hlc.
    const clocks = await db.driver.select<{ field: string; hlc: string }>("SELECT field, hlc FROM sync_field_clock WHERE table_name = 'mesocycle' AND row_id = ? AND field IN ('status', 'outcome', 'ended_on', 'pauses') ORDER BY field", [M2]);
    expect(clocks.map((c) => c.hlc)).toEqual(Array(4).fill(kept?.hlc));
  });

  it('revue : l’ensemble des cycles annoncés à clore a changé (troisième cycle reçu entre l’affichage et la confirmation) : `conflict`, rien n’est écrit', async () => {
    await twoActive();
    await receivedActive(M3, day(10));
    await published();
    const before = await db.driver.select('SELECT * FROM mesocycle');
    await expect(db.data.transaction(async (repos) => (await repos.mesocycles()).keep(M2, { today: day(20), closeIds: [M1] }))).rejects.toMatchObject({ code: 'conflict' });
    await expect(db.data.transaction(async (repos) => (await repos.mesocycles()).keep(M2, { today: day(20), closeIds: [M1, M3, M2] }))).rejects.toMatchObject({ code: 'conflict' });
    expect(await db.driver.select('SELECT * FROM mesocycle')).toEqual(before);
    expect(await outbox()).toEqual([]);
    // Ordre indifférent : même ensemble.
    await db.data.transaction(async (repos) => (await repos.mesocycles()).keep(M2, { today: day(20), closeIds: [M1, M3] }));
    expect(await (await repo()).activeCount()).toBe(1);
  });

  it('garder l’autre : le plus récent est clos au début du cycle gardé, pause en cours terminée au même jour', async () => {
    await twoActive();
    const paused = pauseProgram(spec(OTHER_ROUTINE_ID, day(3)), day(5));
    if (paused === null) throw new Error('pause');
    await (await repo()).save(M2, paused);
    await db.data.transaction(async (repos) => (await repos.mesocycles()).keep(M1, { today: day(20), closeIds: [M2] }));
    expect(await (await repo()).get(M2)).toMatchObject({ status: 'completed', outcome: 'stopped', endedOn: START, pauses: [{ from: day(5), to: day(5), lightWeek: false }] });
    expect((await (await repo()).current())?.id).toBe(M1);
  });

  it('D-1010 : cycle gardé qui commence dans le futur : l’autre est clos au jour `today`, jamais à une date future', async () => {
    await twoActive(day(28));
    const result = await db.data.transaction(async (repos) => (await repos.mesocycles()).keep(M2, { today: day(20), closeIds: [M1] }));
    expect(result.closedOn).toBe(day(20));
    expect(await (await repo()).get(M1)).toMatchObject({ status: 'completed', endedOn: day(20) });
  });

  it('trois cycles actifs : un seul gardé, les deux autres clos à la même date', async () => {
    await twoActive();
    await receivedActive(M3, day(10));
    const result = await db.data.transaction(async (repos) => (await repos.mesocycles()).keep(M2, { today: day(20), closeIds: [M3, M1] }));
    expect(result.closedIds).toEqual([M3, M1]);
    expect((await (await repo()).list()).map((m) => [m.id, m.status, m.endedOn])).toEqual([
      [M3, 'completed', day(3)],
      [M2, 'active', null],
      [M1, 'completed', day(3)],
    ]);
  });

  it('relecture sync-icloud (a) : un seul tampon pour les écritures finales (clôtures et cycle gardé), groupe de même hlc jamais coupé', async () => {
    await twoActive();
    await receivedActive(M3, day(10));
    await db.data.transaction(async (repos) => (await repos.mesocycles()).keep(M2, { today: day(20), closeIds: [M3, M1] }));
    const rows = await db.driver.select<{ id: string; hlc: string; updated_at: string }>('SELECT id, hlc, updated_at FROM mesocycle ORDER BY id');
    expect(new Set(rows.map((r) => r.hlc)).size).toBe(1);
    const clocks = await db.driver.select<{ hlc: string }>(
      "SELECT DISTINCT hlc FROM sync_field_clock WHERE table_name = 'mesocycle' AND field IN ('status', 'outcome', 'ended_on', 'pauses') AND row_id IN (?, ?, ?)",
      [M1, M2, M3],
    );
    expect(clocks.map((c) => c.hlc)).toEqual([rows[0]?.hlc]);
  });

  it('relecture sync-icloud (b) : `pauses` du cycle gardé identique octet pour octet après `keep` (jamais réécrit par le domaine)', async () => {
    await twoActive();
    const raw = '[ {"from": "2026-11-05", "to": "2026-11-06", "lightWeek": false} ]';
    await db.driver.execute('UPDATE mesocycle SET pauses = ? WHERE id = ?', [raw, M2]);
    await published();
    await db.data.transaction(async (repos) => (await repos.mesocycles()).keep(M2, { today: day(20), closeIds: [M1] }));
    expect(await db.driver.select('SELECT pauses FROM mesocycle WHERE id = ?', [M2])).toEqual([{ pauses: raw }]);
  });

  it('refus sans rien écrire : cycle gardé introuvable, déjà clos (clôture arrivée entre-temps) ou jour illisible', async () => {
    await twoActive();
    const before = await db.driver.select('SELECT * FROM mesocycle');
    await expect(db.data.transaction(async (repos) => (await repos.mesocycles()).keep(M3, { today: day(20), closeIds: [M1, M2] }))).rejects.toMatchObject({ code: 'not-found' });
    await expect(db.data.transaction(async (repos) => (await repos.mesocycles()).keep(M2, { today: '20/11/2026' as never, closeIds: [M1] }))).rejects.toMatchObject({ code: 'invalid' });
    expect(await db.driver.select('SELECT * FROM mesocycle')).toEqual(before);
    expect(await outbox()).toEqual([]);
    await db.driver.execute("UPDATE mesocycle SET status = 'completed', outcome = 'stopped', ended_on = ? WHERE id = ?", [day(3), M2]);
    await published();
    const closed = await db.driver.select('SELECT * FROM mesocycle');
    await expect(db.data.transaction(async (repos) => (await repos.mesocycles()).keep(M2, { today: day(20), closeIds: [M1] }))).rejects.toMatchObject({ code: 'conflict' });
    expect(await db.driver.select('SELECT * FROM mesocycle')).toEqual(closed);
    expect(await outbox()).toEqual([]);
  });
});
