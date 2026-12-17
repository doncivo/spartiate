import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createManualClock } from '../../../../src/domain/clock';
import { setSnapshotTestHooks } from '../../../../src/sync/snapshot';
import { createSimDevice, pair, setupFirst, syncFolders, type SimDevice, type SimSchema } from '../../../sim/syncDevice';

/**
 * MYO-0340 (D-1170, D-26, D-27) : séances closes avec myo-reps (activation et mini-série) et gauche/droite, à deux bases. Publiées avec la
 * séance close, reçues entières ; correction des côtés d'une séance close champ par champ (déclencheur propre de la 0030), sans conflit.
 * Appareil resté au schéma 28 : la séance arrive (répétitions = côté le plus faible), les quatre colonnes sont gardées dans `sync_unknown`,
 * jamais perdues, puis réintégrées après sa migration. Séance ouverte : jamais publiée. Données synthétiques.
 */
const A_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0340';
const B_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0340';
const W = '4d5e6f70-0000-4000-8000-000000000340';
const OPEN = '4d5e6f70-0000-4000-8000-000000000341';

let devices: SimDevice[] = [];
// Images des bases migrées (schéma courant et schéma 28) préparées une fois pour le fichier, hors du temps de chaque test.
beforeAll(async () => {
  for (const schema of ['i0', 'v28'] as const) await (await createSimDevice(A_ID, { name: 'PC', schema })).close();
});
afterEach(async () => {
  setSnapshotTestHooks({});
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
/** Séance close : activation myo (12) + une mini-série (4), puis une série gauche/droite 10/8. Rend l'identifiant de la série G/D. */
async function closedMyo(a: SimDevice, id = W, close = true): Promise<string> {
  let sided = '';
  await a.data.transaction(async (repos) => {
    const r = await repos.workouts();
    await r.start({ source: 'empty', id, name: 'Séance' });
    const w = await r.addExercise(id, { exerciseId: 'split-squat-dumbbell', exerciseName: 'Fente', sets: 2, targetRepsMin: 8, targetRepsMax: 12 });
    const [first, second] = [w.sets[0]?.id ?? '', w.sets[1]?.id ?? ''];
    await r.updateSet(first, { technique: 'myo' });
    await r.validateSet(first, { reps: 12, loadKg: 20 });
    const m = await r.addMiniSet(first);
    await r.validateSet(m.id, { reps: 4, loadKg: 20 });
    await r.validateSet(second, { reps: 8, loadKg: 20, sides: { left: 10, right: 8 } });
    sided = second;
    if (close) await r.close(id);
  });
  return sided;
}
const rows = (d: SimDevice, workoutId = W) =>
  d.driver.select('SELECT position, reps, technique, technique_parent_id IS NOT NULL AS mini, side_left, side_right FROM workout_set WHERE workout_id = ? ORDER BY position', [workoutId]);
const conflicts = async (d: SimDevice) => (await d.driver.select<{ n: number }>('SELECT COUNT(*) AS n FROM conflict_log'))[0]?.n;
const EXPECTED = [
  { position: 0, reps: 12, technique: 'myo', mini: 0, side_left: null, side_right: null },
  { position: 1, reps: 4, technique: 'myo', mini: 1, side_left: null, side_right: null },
  { position: 2, reps: 8, technique: null, mini: 0, side_left: 10, side_right: 8 },
];

describe('MYO-0340 : myo-reps et gauche/droite à deux bases', () => {
  it('séance close reçue entière ; côtés corrigés sur l’iPhone, reçus par le PC ; aucun conflit', async () => {
    const { a, b } = await two();
    const sided = await closedMyo(a);
    await roundTrip();
    expect(await rows(b)).toEqual(EXPECTED);
    const history = await (await b.data.repos.progression()).history('split-squat-dumbbell');
    expect(history[0]?.sets.map((s) => [s.technique ?? null, (s.techniqueParentId ?? null) !== null])).toEqual([
      ['myo', false],
      ['myo', true],
      [null, false],
    ]);
    b.clock.advance(60_000);
    await b.data.transaction(async (repos) => (await repos.workouts()).correctSet(sided, { reps: 9, sides: { left: 10, right: 9 } }));
    await roundTrip();
    expect((await rows(a))[2]).toEqual({ position: 2, reps: 9, technique: null, mini: 0, side_left: 10, side_right: 9 });
    expect(await rows(a)).toEqual(await rows(b));
    expect(await conflicts(a)).toBe(0);
    expect(await conflicts(b)).toBe(0);
  });

  it('relecture #354 (3) : côtés corrigés hors ligne sur deux appareils, chacun un côté : répétitions = côté le plus faible partout', async () => {
    const { a, b } = await two();
    const sided = await closedMyo(a);
    await roundTrip();
    // iPhone d'abord : droite 8 → 11 (répétitions 8 → 10) ; PC ensuite, sans l'avoir reçue : gauche 10 → 12 (répétitions inchangées, 8).
    b.clock.advance(60_000);
    await b.data.transaction(async (repos) => (await repos.workouts()).correctSet(sided, { reps: 10, sides: { left: 10, right: 11 } }));
    a.clock.advance(120_000);
    await a.data.transaction(async (repos) => (await repos.workouts()).correctSet(sided, { reps: 8, sides: { left: 12, right: 8 } }));
    await roundTrip(3);
    for (const d of [a, b]) {
      const set = (await (await d.data.repos.workouts()).get(W))?.sets.find((s) => s.id === sided);
      expect(set?.sides).toEqual({ left: 12, right: 11 });
      expect(set?.reps).toBe(11);
      const history = await (await d.data.repos.progression()).history('split-squat-dumbbell');
      expect(history[0]?.sets[2]?.reps).toBe(11);
    }
  });

  it('séance ouverte : rien de publié ; à la clôture, la ligne entière part', async () => {
    const { a, b } = await two();
    await closedMyo(a, OPEN, false);
    await roundTrip();
    expect(await rows(b, OPEN)).toEqual([]);
    await a.data.transaction(async (repos) => void (await (await repos.workouts()).close(OPEN)));
    await roundTrip();
    expect(await rows(b, OPEN)).toEqual(EXPECTED);
  });

  it('iPhone resté au schéma 28 : séries normales (côté le plus faible), colonnes gardées de côté, réintégrées après sa migration', async () => {
    const { a, b } = await two('v28');
    await closedMyo(a);
    await roundTrip();
    expect(await b.driver.select('SELECT position, reps FROM workout_set WHERE workout_id = ? ORDER BY position', [W])).toEqual([
      { position: 0, reps: 12 },
      { position: 1, reps: 4 },
      { position: 2, reps: 8 },
    ]);
    const kept = (await b.driver.select<{ field: string }>("SELECT DISTINCT field FROM sync_unknown WHERE table_name = 'workout_set' ORDER BY field")).map((r) => r.field);
    expect(kept).toEqual(['side_left', 'side_right', 'technique', 'technique_parent_id']);
    expect(await b.driver.select('SELECT 1 FROM sync_parked')).toEqual([]);
    await b.upgradeSchema('i0');
    await roundTrip();
    expect(await rows(b)).toEqual(EXPECTED);
    expect(await conflicts(b)).toBe(0);
  });
});
