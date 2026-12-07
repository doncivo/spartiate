import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DeviceId } from '../../../domain/types';
import { RepositoryError } from '../common';
import { openBaseDb, type TestDb } from './testSetup';

/** FIX-0320a (D-1014) : `close(id, { endedAt })` pose l'heure donnée ; hlc et `updated_at` restent ceux du geste ; hors de [début, maintenant] : refus. */

const DEVICE = '60000000-0000-4000-8000-0000000003a1' as DeviceId;
const H = 3_600_000;
const START = '2026-12-03T17:00:00.000Z';
let db: TestDb;

beforeEach(async () => {
  db = await openBaseDb(DEVICE, START);
});
afterEach(async () => {
  await db.close();
});

async function openWithOneSet(): Promise<string> {
  const repo = await db.data.repos.workouts();
  const w = await db.data.transaction(async (repos) => (await repos.workouts()).start({ source: 'empty', name: 'Jambes' }));
  await repo.addExercise(w.id, { exerciseId: 'squat-barbell', exerciseName: 'Squat', sets: 1, targetRepsMin: 5, targetRepsMax: 5, targetRestSec: null });
  const open = await repo.getOpen();
  db.clock.advance(H);
  await repo.validateSet(open?.sets[0]?.id ?? '', { reps: 5, loadKg: 100 });
  return w.id;
}
const row = async () => (await db.driver.select<{ ended_at: string | null; updated_at: string }>('SELECT ended_at, updated_at FROM workout'))[0];

describe('clôture à une heure donnée', () => {
  it('ended_at = heure donnée, updated_at = heure du geste', async () => {
    const id = await openWithOneSet();
    const last = new Date(Date.parse(START) + H).toISOString();
    db.clock.advance(400 * H);
    await (await db.data.repos.workouts()).close(id, { endedAt: last });
    const r = await row();
    expect(r?.ended_at).toBe(last);
    expect(r?.updated_at).toBe(new Date(Date.parse(START) + 401 * H).toISOString());
  });

  it('avant le début, après maintenant ou illisible : refus, rien n’est écrit', async () => {
    const id = await openWithOneSet();
    const repo = await db.data.repos.workouts();
    for (const endedAt of ['2026-12-03T16:59:59.999Z', new Date(db.clock.nowMs() + 1).toISOString(), 'illisible']) {
      await expect(repo.close(id, { endedAt })).rejects.toBeInstanceOf(RepositoryError);
      expect((await row())?.ended_at).toBeNull();
    }
  });
});
