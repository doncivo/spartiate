import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createManualClock } from '../../../../src/domain/clock';
import { DEFAULT_GENERATION_CONFIG } from '../../../../src/domain/training/config';
import { createMesocycleSpec } from '../../../../src/domain/training/mesocycle';
import type { LocalDate } from '../../../../src/domain/types';
import { createSimDevice, pair, setupFirst, syncFolders, selectSimSchema, warmSimDevices, type SimDevice, type SimSchema } from '../../../sim/syncDevice';

/**
 * MAX-0340 (D-1245, D-1248, D-26) : à deux bases, le refus publié sur le cycle (`mesocycle.max_effort_ignored_block`) et le repère du 1RM
 * (`progression_profile.max_effort_1rm_kg`, `max_effort_workout_id`) arrivent sur l'autre appareil ; un appareil resté au schéma 28 garde les champs
 * dans `sync_unknown` et les réintègre après sa mise à jour (non-régression : rien ne disparaît). Données synthétiques.
 */
const A_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbb340';
const B_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa340';
const ROUTINE = '5c1d0e2f-0000-4000-8000-000000000341';
const DAY = '5c1d0e2f-0000-4000-8000-000000000342';
const LINE = '5c1d0e2f-0000-4000-8000-000000000343';
const W_MAX = '5c1d0e2f-0000-4000-8000-000000000344';

selectSimSchema('i0');
let devices: SimDevice[] = [];
beforeAll(async () => {
  await warmSimDevices();
}, 120_000);
afterEach(async () => {
  await Promise.all(devices.map((d) => d.close()));
  devices = [];
});
async function two(bSchema: SimSchema = 'i0'): Promise<{ a: SimDevice; b: SimDevice }> {
  const a = await createSimDevice(A_ID, { name: 'PC', schema: 'i0' });
  const b = await createSimDevice(B_ID, { name: 'iPhone', schema: bSchema, clock: createManualClock(a.clock.nowMs()) });
  devices = [a, b];
  await setupFirst(a);
  await a.cycle();
  await pair(a, b);
  await b.cycle();
  syncFolders(devices);
  await a.cycle();
  return { a, b };
}
async function roundTrip(times = 2): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    for (const d of devices) {
      d.clock.advance(1_000);
      await d.cycle();
    }
    syncFolders(devices);
  }
}
/** Cycle de 4 semaines suivi sur A, refus de la séance effort maximal du bloc 0. */
async function ignoredOn(a: SimDevice): Promise<string> {
  await a.data.transaction(async (r) =>
    (await r.trainingRoutines()).create({
      id: ROUTINE,
      name: 'Haut / Bas',
      mode: 'programme',
      days: [{ id: DAY, name: 'Haut A', dayOrder: 1, exercises: [{ id: LINE, exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché', sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 150, position: 0 }] }],
    }),
  );
  const spec = createMesocycleSpec({ routineId: ROUTINE, startDate: '2026-09-01' as LocalDate, weeks: 4 }, DEFAULT_GENERATION_CONFIG);
  if (spec === null) throw new Error('spec');
  const started = await a.data.transaction(async (r) => (await r.mesocycles()).start(spec, { today: spec.startDate }));
  await a.data.transaction(async (r) => {
    const repo = await r.mesocycles();
    const rec = await repo.get(started.id);
    if (rec === null) throw new Error('cycle');
    await repo.save(rec.id, { ...rec, maxEffortIgnoredBlock: 0 });
  });
  return started.id;
}
const anchorOn = (d: SimDevice) => d.data.transaction(async (r) => (await r.progression()).saveMaxEffortAnchor('bench-press-barbell', { e1rmKg: 102, workoutId: W_MAX }));
const anchorRow = (d: SimDevice) => d.driver.select("SELECT max_effort_1rm_kg, max_effort_workout_id FROM progression_profile WHERE exercise_id = 'bench-press-barbell'");

describe('MAX-0340 : refus et repère du 1RM à deux bases', () => {
  it('refus du cycle et repère publiés : reçus par l’autre appareil, aucune ligne de côté, aucun conflit', async () => {
    const { a, b } = await two();
    const id = await ignoredOn(a);
    await anchorOn(a);
    await roundTrip(2);
    expect(await b.driver.select('SELECT max_effort_ignored_block FROM mesocycle WHERE id = ?', [id])).toEqual([{ max_effort_ignored_block: 0 }]);
    expect(await anchorRow(b)).toEqual([{ max_effort_1rm_kg: 102, max_effort_workout_id: W_MAX }]);
    expect((await (await b.data.repos.progression()).maxEffortAnchor('bench-press-barbell'))?.e1rmKg).toBe(102);
    expect(await b.driver.select('SELECT 1 FROM sync_parked')).toEqual([]);
    expect((await b.driver.select<{ n: number }>('SELECT COUNT(*) AS n FROM conflict_log'))[0]?.n).toBe(0);
  });

  it('appareil resté au schéma 28 : champs gardés dans sync_unknown, réintégrés après sa mise à jour', async () => {
    const { a, b } = await two('v28');
    const id = await ignoredOn(a);
    await anchorOn(a);
    await roundTrip(3);
    expect(await b.driver.select('SELECT routine_id FROM mesocycle WHERE id = ?', [id])).toEqual([{ routine_id: ROUTINE }]);
    const unknown = (await b.driver.select<{ t: string; field: string }>("SELECT table_name AS t, field FROM sync_unknown WHERE field LIKE 'max_effort%' ORDER BY t, field")).map((r) => `${r.t}.${r.field}`);
    expect(unknown).toEqual(['mesocycle.max_effort_ignored_block', 'progression_profile.max_effort_1rm_kg', 'progression_profile.max_effort_workout_id']);
    await b.upgradeSchema('i0');
    await roundTrip(3);
    expect(await b.driver.select('SELECT max_effort_ignored_block FROM mesocycle WHERE id = ?', [id])).toEqual([{ max_effort_ignored_block: 0 }]);
    expect(await anchorRow(b)).toEqual([{ max_effort_1rm_kg: 102, max_effort_workout_id: W_MAX }]);
    expect(await b.driver.select("SELECT 1 FROM sync_unknown WHERE field LIKE 'max_effort%'")).toEqual([]);
  });
});
