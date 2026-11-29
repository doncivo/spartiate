import { afterEach, describe, expect, it } from 'vitest';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from './testSetup';

/**
 * RECUP-0311 (CP-7 B, D-951) : rythme de perte ou de prise au profil (`profile.goal_rate_kg`, migration 0026). Écrit, relu, gardé par une
 * modification qui ne le nomme pas, effacé quand l'objectif change ou n'est plus une perte ni une prise, refusé hors bornes. Données synthétiques.
 */
const A = '60000000-0000-4000-8000-0000000311c1' as DeviceId;
const opened: TestDb[] = [];
afterEach(async () => {
  await Promise.all(opened.splice(0).map((d) => d.close()));
});
const open = async (): Promise<TestDb> => {
  const db = await openBaseDb(A, '2026-11-29T10:00:00.000Z');
  opened.push(db);
  return db;
};
const rateOf = async (db: TestDb) => db.driver.select('SELECT goal, goal_rate_kg FROM profile');

describe('RECUP-0311 : dépôt du profil, rythme partagé', () => {
  it('écrit avec la sorte, relu ; une modification qui ne le nomme pas le garde', async () => {
    const db = await open();
    const repo = await db.data.repos.profile();
    expect((await repo.save({ goal: 'loss', goalRateKg: 0.4 }, 2026)).goalRateKg).toBe(0.4);
    expect((await repo.save({ heightCm: 180 }, 2026)).goalRateKg).toBe(0.4);
    expect(await rateOf(db)).toEqual([{ goal: 'loss', goal_rate_kg: 0.4 }]);
  });

  it('profil créé sans rythme : nul (jamais zéro)', async () => {
    const db = await open();
    const repo = await db.data.repos.profile();
    expect((await repo.save({ goal: 'gain' }, 2026)).goalRateKg).toBeNull();
    expect(await rateOf(db)).toEqual([{ goal: 'gain', goal_rate_kg: null }]);
  });

  it('l’objectif change : le rythme de l’ancienne sorte est effacé ; maintien : aucun rythme', async () => {
    const db = await open();
    const repo = await db.data.repos.profile();
    await repo.save({ goal: 'loss', goalRateKg: 0.6 }, 2026);
    expect((await repo.save({ goal: 'gain' }, 2026)).goalRateKg).toBeNull();
    await repo.save({ goalRateKg: 0.3 }, 2026);
    expect((await repo.save({ goal: 'maintain' }, 2026)).goalRateKg).toBeNull();
    // Même sorte réenregistrée : le rythme est gardé.
    await repo.save({ goal: 'loss', goalRateKg: 0.5 }, 2026);
    expect((await repo.save({ goal: 'loss' }, 2026)).goalRateKg).toBe(0.5);
  });

  it('un rythme avec une sorte nouvelle dans le même enregistrement est gardé ; hors bornes : refusé, rien d’écrit', async () => {
    const db = await open();
    const repo = await db.data.repos.profile();
    await repo.save({ goal: 'loss', goalRateKg: 0.6 }, 2026);
    expect((await repo.save({ goal: 'gain', goalRateKg: 0.2 }, 2026)).goalRateKg).toBe(0.2);
    for (const bad of [0, -0.1, 1.2]) await expect(repo.save({ goalRateKg: bad }, 2026)).rejects.toMatchObject({ code: 'invalid' });
    expect(await rateOf(db)).toEqual([{ goal: 'gain', goal_rate_kg: 0.2 }]);
  });

  it('une écriture du rythme part en file champ par champ (publié)', async () => {
    const db = await open();
    const repo = await db.data.repos.profile();
    await repo.save({ goal: 'loss' }, 2026);
    await db.driver.execute('DELETE FROM sync_outbox');
    db.clock.advance(1_000);
    await repo.save({ goalRateKg: 0.35 }, 2026);
    expect(await db.driver.select("SELECT field FROM sync_outbox WHERE table_name = 'profile' ORDER BY field")).toEqual([{ field: 'goal_rate_kg' }]);
  });
});
