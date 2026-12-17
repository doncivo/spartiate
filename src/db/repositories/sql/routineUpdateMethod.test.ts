import { afterEach, describe, expect, it } from 'vitest';
import stronglifts from '../../../../content/programs/stronglifts-5x5.json';
import type { DeviceId, Id } from '../../../domain/types';
import { programRoutine } from '../../../../tests/fixtures/training/programRoutine';
import { openBaseDb, type TestDb } from './testSetup';

/**
 * PROG-0341, Q-149 A (D-1323, remplace l'appariement par ordre de D-1309) : à la mise à jour de la routine après une séance, la méthode d'une ligne
 * retirée n'est reportée que s'il y a EXACTEMENT une ligne retirée et une ligne ajoutée le même jour, l'ajoutée restant à charge ; sinon les lignes
 * ajoutées sont en double progression. Données synthétiques.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003b1' as DeviceId;
let db: TestDb;
afterEach(async () => db.close());
let n = 0;
const ids = { next: () => `42000000-0000-4000-8000-${String(++n).padStart(12, '0')}` as Id };

async function replaceAndUpdate(replacements: readonly (readonly [string, string, string])[]) {
  db = await openBaseDb(DEVICE, '2026-12-17T08:00:00.000Z');
  const routine = programRoutine(stronglifts, ids);
  await db.data.transaction(async (r) => (await r.trainingRoutines()).create(routine));
  const workouts = await db.data.repos.workouts();
  const w = await workouts.start({ source: 'routine', routineId: routine.id, dayId: routine.days[0]?.id as string });
  for (const [from, to, name] of replacements) await workouts.replaceExercise(w.id, from, { exerciseId: to, exerciseName: name, targetLoadKg: null });
  const live = await workouts.get(w.id);
  for (const set of live?.sets ?? []) await workouts.validateSet(set.id, { loadKg: 20, reps: 5 });
  const result = await db.data.transaction(async (r) => {
    await (await r.workouts()).close(w.id);
    return (await r.workouts()).applyRoutineUpdate(w.id, { keepsMethod: () => true });
  });
  const lines = await db.driver.select<{ exercise_id: string; method_prescription: string | null }>(
    'SELECT exercise_id, method_prescription FROM routine_exercise WHERE routine_day_id = ? AND deleted_at IS NULL ORDER BY position',
    [routine.days[0]?.id ?? ''],
  );
  return { result, lines };
}

describe('Q-149 A : méthode d’une ligne remplacée', () => {
  it('un seul remplacement le même jour (développé couché → curl) : la méthode est reportée sur la ligne ajoutée', async () => {
    const { result, lines } = await replaceAndUpdate([['bench-press-barbell', 'curl-dumbbell', 'Curl aux haltères']]);
    expect(result.method).toBe('kept');
    expect(lines.find((l) => l.exercise_id === 'curl-dumbbell')?.method_prescription).not.toBeNull();
  });

  it('deux remplacements le même jour (développé couché → curl, rowing → tirage) : aucune méthode reportée, double progression', async () => {
    const { result, lines } = await replaceAndUpdate([
      ['bench-press-barbell', 'curl-dumbbell', 'Curl aux haltères'],
      ['row-barbell', 'lat-pulldown', 'Tirage vertical'],
    ]);
    expect(lines.find((l) => l.exercise_id === 'curl-dumbbell')?.method_prescription).toBeNull();
    expect(lines.find((l) => l.exercise_id === 'lat-pulldown')?.method_prescription).toBeNull();
    expect(result.method).toBe('unpaired');
  });
});
