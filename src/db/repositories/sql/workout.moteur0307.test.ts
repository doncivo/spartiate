import { afterEach, describe, expect, it } from 'vitest';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from './testSetup';

/**
 * MOTEUR-0307 (BL-112, D-900) : série d'un exercice de distance validée avec sa distance, brouillon gardé, historique du moteur qui la lit ;
 * surcharges par exercice relues. Base SQLite réelle, données synthétiques. Aucune colonne nouvelle (`workout_set.distance_m`, migration 0023).
 */
const DEVICE = '60000000-0000-4000-8000-000000000307' as DeviceId;
const W = '3c5d7e9f-0000-4000-8000-000000000307';
let db: TestDb;
afterEach(async () => {
  await (db as TestDb | undefined)?.close();
  db = undefined as never;
});
const must = <T,>(v: T | null | undefined): T => {
  if (v === undefined || v === null) throw new Error('absent');
  return v;
};

async function openCarry() {
  db = await openBaseDb(DEVICE, '2026-11-29T17:00:00.000Z');
  const r = await db.data.repos.workouts();
  await r.start({ source: 'empty', id: W, name: 'Séance' });
  const w = await r.addExercise(W, { exerciseId: 'farmer-carry', exerciseName: 'Marche du fermier', sets: 2, targetRepsMin: 20, targetRepsMax: 20 });
  return { r, sets: w.sets };
}

describe('MOTEUR-0307 : distance saisie à la validation', () => {
  it('validateSet écrit la distance seule (sans répétitions) ; updateSet garde le brouillon ; séance close : distance relue par l’historique du moteur', async () => {
    const { r, sets } = await openCarry();
    const [a, b] = [must(sets[0]), must(sets[1])];
    expect((await r.updateSet(b.id, { loadKg: 24, distanceM: 18 })).distanceM).toBe(18);
    const done = await r.validateSet(a.id, { loadKg: 24, distanceM: 20 });
    expect(done).toMatchObject({ done: true, reps: null, loadKg: 24, distanceM: 20 });
    await r.validateSet(b.id, { distanceM: 19.5 });
    await expect(r.validateSet(b.id, { distanceM: 0 })).rejects.toMatchObject({ code: 'invalid' });
    await r.close(W);
    // Colonne sans déclencheur (0023) : jamais changée sur une séance close.
    await expect(r.updateSet(a.id, { distanceM: 30 })).rejects.toMatchObject({ code: 'invalid' });
    const history = await (await db.data.repos.progression()).history('farmer-carry');
    expect(history[0]?.sets.map((s) => [s.loadKg, s.reps, s.distanceM])).toEqual([
      [24, null, 20],
      [24, null, 19.5],
    ]);
  });

  it('une série sans distance ni répétitions reste refusée à la validation', async () => {
    const { r, sets } = await openCarry();
    await expect(r.validateSet(must(sets[0]).id, { loadKg: 24 })).rejects.toMatchObject({ code: 'invalid' });
  });
});
