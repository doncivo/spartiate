import { afterEach, describe, expect, it } from 'vitest';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from './testSetup';

/**
 * MOTEUR-0311 (BL-112, Q-56 A, D-989) : la distance d'une série d'une séance CLOSE se corrige dans l'historique par `correctSet`, comme la
 * charge et les répétitions : écriture tracée (`corrected_at`, valeur d'avant dans `corrected_from`), une entrée de file `distance_m`
 * (déclencheur propre de la 0027), le moteur relit la valeur corrigée. Base SQLite réelle, données synthétiques.
 */
const DEVICE = '60000000-0000-4000-8000-000000000311' as DeviceId;
const W = '3c5d7e9f-0000-4000-8000-000000000311';
let db: TestDb;
afterEach(async () => {
  await (db as TestDb | undefined)?.close();
  db = undefined as never;
});
const must = <T,>(v: T | null | undefined): T => {
  if (v === undefined || v === null) throw new Error('absent');
  return v;
};

async function closedCarry() {
  db = await openBaseDb(DEVICE, '2026-11-29T17:00:00.000Z');
  const r = await db.data.repos.workouts();
  await r.start({ source: 'empty', id: W, name: 'Séance' });
  const w = await r.addExercise(W, { exerciseId: 'farmer-carry', exerciseName: 'Marche du fermier', sets: 2, targetRepsMin: 20, targetRepsMax: 40 });
  const [a, b] = [must(w.sets[0]), must(w.sets[1])];
  await r.validateSet(a.id, { loadKg: 24, distanceM: 20 });
  await r.validateSet(b.id, { loadKg: 24, distanceM: 20 });
  await r.close(W);
  await db.driver.execute('DELETE FROM sync_outbox');
  return { r, a, b };
}
const outbox = async (id: string): Promise<string[]> =>
  (await db.driver.select<{ field: string }>("SELECT field FROM sync_outbox WHERE table_name = 'workout_set' AND row_id = ? ORDER BY field", [id])).map((x) => x.field);

describe('MOTEUR-0311 : correction d’une distance d’une séance close', () => {
  it('correctSet écrit la distance, la trace (corrected_at, valeur d’avant) et la met en file champ par champ', async () => {
    const { r, a } = await closedCarry();
    const fixed = await r.correctSet(a.id, { distanceM: 1200 });
    expect(fixed).toMatchObject({ loadKg: 24, reps: null, distanceM: 1200 });
    expect(fixed.correctedAt).not.toBeNull();
    expect(fixed.correctedFrom).toMatchObject({ loadKg: 24, reps: null, distanceM: 20 });
    expect(await outbox(a.id)).toEqual(expect.arrayContaining(['distance_m', 'corrected_at', 'corrected_from']));
    expect((await r.getClosed(W))?.sets.map((s) => s.distanceM)).toEqual([1200, 20]);
  });

  it('distance et charge corrigées ensemble ; même distance : rien n’est écrit', async () => {
    const { r, a, b } = await closedCarry();
    const fixed = await r.correctSet(a.id, { loadKg: 26, distanceM: 22.5 });
    expect(fixed).toMatchObject({ loadKg: 26, distanceM: 22.5 });
    expect(await outbox(a.id)).toEqual(expect.arrayContaining(['distance_m', 'load_kg']));
    const same = await r.correctSet(b.id, { distanceM: 20 });
    expect(same.correctedAt ?? null).toBeNull();
    expect(await outbox(b.id)).toEqual([]);
  });

  it('distance hors bornes (0, négative, > 100 km) ou effacée sur une série validée sans répétitions : refusée, rien d’écrit', async () => {
    const { r, a } = await closedCarry();
    for (const bad of [0, -5, 100_001]) await expect(r.correctSet(a.id, { distanceM: bad })).rejects.toMatchObject({ code: 'invalid' });
    await expect(r.correctSet(a.id, { distanceM: null })).rejects.toMatchObject({ code: 'invalid' });
    expect(await outbox(a.id)).toEqual([]);
    expect((await r.getClosed(W))?.sets[0]?.distanceM).toBe(20);
  });

  it('relecture : charge seule corrigée, la distance reste 20 (ni valeur d’avant changée, ni distance_m en file)', async () => {
    const { r, a } = await closedCarry();
    const fixed = await r.correctSet(a.id, { loadKg: 26 });
    expect(fixed).toMatchObject({ loadKg: 26, distanceM: 20 });
    expect(fixed.correctedFrom).toMatchObject({ loadKg: 24, distanceM: 20 });
    const queued = await outbox(a.id);
    expect(queued).toContain('load_kg');
    expect(queued).not.toContain('distance_m');
  });

  it('le moteur relit la distance corrigée (historique de progression)', async () => {
    const { r, a } = await closedCarry();
    await r.correctSet(a.id, { distanceM: 30 });
    const history = await (await db.data.repos.progression()).history('farmer-carry');
    expect(history[0]?.sets.map((s) => s.distanceM)).toEqual([30, 20]);
  });
});
