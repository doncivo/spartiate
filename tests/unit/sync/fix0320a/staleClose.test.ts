import { afterEach, describe, expect, it } from 'vitest';
import { createManualClock } from '../../../../src/domain/clock';
import { epochId, type DeviceAck } from '../../../../src/domain/sync/format';
import { SYNC_CATALOGUE } from '../../../../src/domain/sync/syncTables';
import type { DeviceId, IsoDateTime } from '../../../../src/domain/types';
import { applyOps } from '../../../../src/sync/apply';
import { guarded } from '../../../../src/sync/guarded';
import { materializeOutbox } from '../../../../src/sync/publisher';
import { snapshotPages } from '../../../../src/sync/snapshot';
import { createSimDevice, I0_SCHEMA_VERSION, pair, setupFirst, syncFolders, type SimDevice } from '../../../sim/syncDevice';

/**
 * FIX-0320a (D-1014, D-27) : séance restée ouverte close à l'heure de sa dernière activité (`close(id, { endedAt })`). Deux appareils simulés,
 * catalogue de production, fixtures synthétiques (cadre de `tests/unit/sync/workoutClosure.test.ts`). La clôture datée publie toujours l'agrégat
 * d'un bloc (un hlc), `ended_at` = dernière activité, `updated_at` = heure du geste ; l'autre appareil reçoit la même ligne ; instantané identique ;
 * rejeu idempotent ; rien de publié avant la clôture ; clôture pendant une pause : `paused_at` nul, `paused_ms` publié.
 */

const A_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const W1 = '7d2e1c3a-0000-4000-8000-000000032001';
const H = 3_600_000;

let devices: SimDevice[] = [];
afterEach(async () => {
  await Promise.all(devices.map((d) => d.close()));
  devices = [];
});

async function twoDevices(): Promise<[SimDevice, SimDevice]> {
  const a = await createSimDevice(A_ID, { name: 'iPhone', schema: 'i0' });
  const b = await createSimDevice(B_ID, { name: 'PC', schema: 'i0', clock: createManualClock(a.clock.nowMs()) });
  devices = [a, b];
  await setupFirst(a);
  await a.cycle();
  await pair(a, b);
  await b.cycle();
  syncFolders(devices);
  await a.cycle();
  return [a, b];
}

async function roundTrip(): Promise<void> {
  for (let i = 0; i < 2; i += 1) {
    for (const d of devices) {
      d.clock.advance(1_000);
      await d.cycle();
    }
    syncFolders(devices);
  }
}

/** Séance ouverte sur `d` : deux séries prévues, une validée à l'instant T rendu. */
async function openWithOneDone(d: SimDevice): Promise<string> {
  const r = await d.data.repos.workouts();
  await r.start({ source: 'empty', id: W1, name: 'Haut A' });
  const w = await r.addExercise(W1, { exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché', sets: 2 });
  d.clock.advance(20 * 60_000);
  const first = w.sets[0];
  if (!first) throw new Error('aucune série');
  const done = await r.validateSet(first.id, { reps: 8, loadKg: 60 });
  return done.doneAt as string;
}

type Row = { ended_at: string | null; updated_at: string; hlc: string; paused_at: string | null; paused_ms: number | null };
const workoutRow = async (d: SimDevice): Promise<Row | undefined> =>
  (await d.driver.select<Row>('SELECT ended_at, updated_at, hlc, paused_at, paused_ms FROM workout WHERE id = ?', [W1]))[0];
const outboxWorkout = (d: SimDevice) => d.driver.select("SELECT 1 FROM sync_outbox WHERE table_name IN ('workout', 'workout_set')");
const journalOps = async (d: SimDevice) => (await materializeOutbox(d.data.repos, SYNC_CATALOGUE, d.id, null)).ops.filter((op) => op.op.t.startsWith('workout'));
async function snapshotText(d: SimDevice): Promise<string> {
  const out: string[] = [];
  for await (const page of snapshotPages(d.data.repos, SYNC_CATALOGUE, epochId(1, d.id), new Map<DeviceId, DeviceAck>(), 4)) out.push(...page);
  return out.join('\n');
}
const field = (op: { op: { f: ReadonlyMap<string, unknown> } } | undefined, name: string): unknown => (op?.op.f.get(name) as readonly unknown[] | undefined)?.[0];

describe('FIX-0320a : clôture datée d’une séance restée ouverte, deux appareils', () => {
  it('un hlc pour l’agrégat, ended_at = T, updated_at = geste ; B reçoit la même ligne ; instantané identique ; rejeu idempotent', async () => {
    const [a, b] = await twoDevices();
    const t = await openWithOneDone(a);
    for (const d of devices) d.clock.advance(400 * H);
    await roundTrip();
    // Rien de publié avant la clôture.
    expect(await outboxWorkout(a)).toEqual([]);
    expect(await journalOps(a)).toEqual([]);

    const gesture = new Date(a.clock.nowMs()).toISOString();
    await a.data.transaction(async (repos) => (await repos.workouts()).close(W1, { endedAt: t }));
    const ops = await journalOps(a);
    expect(ops.map((op) => op.op.t)).toEqual(['workout', 'workout_set', 'workout_set']);
    expect(new Set(ops.map((op) => op.hlc)).size).toBe(1);
    expect(field(ops[0], 'ended_at')).toBe(t);
    const onA = await workoutRow(a);
    expect(onA?.ended_at).toBe(t);
    expect(onA?.updated_at).toBe(gesture);
    // Instantané de A : la ligne close, avec ended_at = T.
    const snap = await snapshotText(a);
    expect(snap).toContain(W1);
    expect(snap).toContain(t);

    await roundTrip();
    const onB = await workoutRow(b);
    expect(onB?.ended_at).toBe(t);
    expect(onB?.hlc).toBe(onA?.hlc);
    expect((await (await b.data.repos.workouts()).getClosed(W1))?.sets).toHaveLength(2);
    expect(await b.driver.select('SELECT * FROM sync_parked')).toEqual([]);

    // Rejeu des mêmes opérations sur B : rien ne change, rien n'est republié.
    const before = await b.driver.select('SELECT * FROM workout WHERE id = ?', [W1]);
    await guarded(b.data, (repos) =>
      applyOps(
        repos,
        ops.map((op) => op.op),
        { catalogue: SYNC_CATALOGUE, localSv: I0_SCHEMA_VERSION, remoteSv: I0_SCHEMA_VERSION, now: new Date(b.clock.nowMs()).toISOString() as IsoDateTime, knows: () => false, logger: b.logger },
      ),
    );
    expect(await b.driver.select('SELECT * FROM workout WHERE id = ?', [W1])).toEqual(before);
    expect(await outboxWorkout(b)).toEqual([]);
  });

  it('pause en cours à la clôture : paused_at nul, paused_ms publié (pause postérieure à la dernière activité : 0)', async () => {
    const [a, b] = await twoDevices();
    const t = await openWithOneDone(a);
    a.clock.advance(10 * 60_000);
    await (await a.data.repos.workouts()).pauseWorkout(W1);
    for (const d of devices) d.clock.advance(400 * H);
    await a.data.transaction(async (repos) => (await repos.workouts()).close(W1, { endedAt: t }));
    const ops = await journalOps(a);
    expect(field(ops[0], 'paused_at')).toBeNull();
    expect(field(ops[0], 'paused_ms')).toBe(0);
    expect(field(ops[0], 'ended_at')).toBe(t);
    await roundTrip();
    expect(await workoutRow(b)).toMatchObject({ ended_at: t, paused_at: null, paused_ms: 0 });
  });
});
