import { afterEach, describe, expect, it } from 'vitest';
import { createManualClock } from '../../../../src/domain/clock';
import { setSnapshotTestHooks } from '../../../../src/sync/snapshot';
import { createSimDevice, pair, setupFirst, syncFolders, type SimDevice, type SimSchema } from '../../../sim/syncDevice';

/**
 * MOTEUR-0311 (BL-112, Q-56 A, D-989, D-26, D-27) : la distance corrigée d'une série d'une séance CLOSE (`correctSet`, déclencheur propre de la
 * migration 0027) part champ par champ et arrive sur l'autre base ; le moteur de l'autre appareil relit la valeur corrigée ; aucun conflit.
 * Un appareil resté au schéma 26 (colonne connue depuis la 0023) l'applique directement. Une séance ouverte n'est toujours pas publiée.
 * Données synthétiques.
 */
const A_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0312';
const B_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0312';
const W = '4d5e6f70-0000-4000-8000-000000000311';
const OPEN = '4d5e6f70-0000-4000-8000-000000000312';

let devices: SimDevice[] = [];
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
async function closedCarry(a: SimDevice): Promise<string> {
  let first = '';
  await a.data.transaction(async (repos) => {
    const r = await repos.workouts();
    await r.start({ source: 'empty', id: W, name: 'Séance' });
    const w = await r.addExercise(W, { exerciseId: 'farmer-carry', exerciseName: 'Marche du fermier', sets: 2, targetRepsMin: 20, targetRepsMax: 40 });
    for (const s of w.sets) await r.validateSet(s.id, { loadKg: 24, distanceM: 20 });
    first = w.sets[0]?.id ?? '';
    await r.close(W);
  });
  return first;
}
const correct = async (d: SimDevice, setId: string, distanceM: number) => {
  d.clock.advance(60_000);
  await d.data.transaction(async (repos) => (await repos.workouts()).correctSet(setId, { distanceM }));
};
const distances = (d: SimDevice, workoutId = W) => d.driver.select('SELECT distance_m, load_kg FROM workout_set WHERE workout_id = ? ORDER BY position', [workoutId]);
const conflicts = async (d: SimDevice) => (await d.driver.select<{ n: number }>('SELECT COUNT(*) AS n FROM conflict_log'))[0]?.n;

describe('MOTEUR-0311 : distance corrigée à deux bases', () => {
  it('corrigée sur le PC : reçue par l’iPhone, relue par son moteur ; corrigée ensuite sur l’iPhone : reçue par le PC ; aucun conflit', async () => {
    const { a, b } = await two();
    const setId = await closedCarry(a);
    await roundTrip();
    expect(await distances(b)).toEqual([{ distance_m: 20, load_kg: 24 }, { distance_m: 20, load_kg: 24 }]);
    await correct(a, setId, 1200);
    await roundTrip();
    expect(await distances(b)).toEqual([{ distance_m: 1200, load_kg: 24 }, { distance_m: 20, load_kg: 24 }]);
    const history = await (await b.data.repos.progression()).history('farmer-carry');
    expect(history[0]?.sets.map((s) => s.distanceM)).toEqual([1200, 20]);
    await correct(b, setId, 25);
    await roundTrip();
    expect(await distances(a)).toEqual([{ distance_m: 25, load_kg: 24 }, { distance_m: 20, load_kg: 24 }]);
    expect(await distances(b)).toEqual(await distances(a));
    expect(await conflicts(a)).toBe(0);
    expect(await conflicts(b)).toBe(0);
  });

  it('séance ouverte : la distance saisie n’est pas publiée ; à la clôture, la ligne entière part', async () => {
    const { a, b } = await two();
    await a.data.transaction(async (repos) => {
      const r = await repos.workouts();
      await r.start({ source: 'empty', id: OPEN, name: 'Séance' });
      const w = await r.addExercise(OPEN, { exerciseId: 'farmer-carry', exerciseName: 'Marche du fermier', sets: 1, targetRepsMin: 20, targetRepsMax: 40 });
      await r.validateSet(w.sets[0]?.id ?? '', { loadKg: 24, distanceM: 30 });
    });
    await roundTrip();
    expect(await distances(b, OPEN)).toEqual([]);
    await a.data.transaction(async (repos) => void (await (await repos.workouts()).close(OPEN)));
    await roundTrip();
    expect(await distances(b, OPEN)).toEqual([{ distance_m: 30, load_kg: 24 }]);
  });

  it('iPhone resté au schéma 26 : la distance corrigée est appliquée (colonne connue), rien de côté ni de parqué', async () => {
    const { a, b } = await two('v26');
    const setId = await closedCarry(a);
    await roundTrip();
    await correct(a, setId, 1200);
    await roundTrip();
    expect(await distances(b)).toEqual([{ distance_m: 1200, load_kg: 24 }, { distance_m: 20, load_kg: 24 }]);
    // MYO-0340 (schéma 30) : seules les colonnes de la 0030 (technique, côtés), inconnues au schéma 26, sont gardées de côté ; jamais la distance.
    const kept = (await b.driver.select<{ field: string }>("SELECT DISTINCT field FROM sync_unknown WHERE table_name = 'workout_set' ORDER BY field")).map((r) => r.field);
    expect(kept).toEqual(['side_left', 'side_right', 'technique', 'technique_parent_id']);
    expect(await b.driver.select('SELECT 1 FROM sync_parked')).toEqual([]);
    expect(await conflicts(b)).toBe(0);
  });
});
