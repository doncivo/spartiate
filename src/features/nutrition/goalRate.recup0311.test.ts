import { afterEach, describe, expect, it } from 'vitest';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import type { DeviceId, LocalDate } from '../../domain/types';
import { adoptLocalGoalRate } from './goalRate';
import { loadNutritionSnapshot } from './useCases';

/**
 * RECUP-0311 (CP-7 B, D-951, D-691) : reprise UNIQUE du rythme local (`nutrition.prefs`) dans le profil publié. Règle de conflit : le rythme déjà
 * au profil (reçu de l'autre appareil ou déjà repris) l'emporte, la valeur locale est abandonnée ; sinon la valeur locale de la même sorte est
 * écrite (deux appareils qui la reprennent avant de se synchroniser : la dernière écriture par hlc l'emporte, test de synchro). Marqueur local,
 * idempotent, rejoué proprement après une coupure. Données synthétiques.
 */
const TODAY = '2026-11-29' as LocalDate;
const A = '60000000-0000-4000-8000-0000000311e1' as DeviceId;
const opened: TestDb[] = [];
afterEach(async () => {
  await Promise.all(opened.splice(0).map((d) => d.close()));
});
const open = async (): Promise<TestDb> => {
  const db = await openBaseDb(A, '2026-11-29T10:00:00.000Z');
  opened.push(db);
  return db;
};
const prefs = (goal: unknown) => ({ activity: null, style: 'collaborative', goal, checkInWeekday: 1 });
const rate = async (db: TestDb) => (await (await db.data.repos.profile()).get())?.goalRateKg ?? null;
const marker = async (db: TestDb) => db.data.repos.settings.get('nutrition.goalRateShared');

describe('RECUP-0311 : reprise du rythme local', () => {
  it('profil en perte, rythme local 0,4 en perte : repris dans le profil, marqueur posé, préférences intactes', async () => {
    const db = await open();
    await (await db.data.repos.profile()).save({ goal: 'loss' }, 2026);
    await db.data.repos.settings.set('nutrition.prefs', prefs({ kind: 'loss', weeklyRateKg: 0.4 }));
    await adoptLocalGoalRate(db.data, TODAY);
    expect(await rate(db)).toBe(0.4);
    expect(await marker(db)).toBe(true);
    expect(await db.data.repos.settings.get('nutrition.prefs')).toEqual(prefs({ kind: 'loss', weeklyRateKg: 0.4 }));
  });

  it('conflit : un rythme déjà au profil (autre appareil) l’emporte, la valeur locale est abandonnée', async () => {
    const db = await open();
    await (await db.data.repos.profile()).save({ goal: 'loss', goalRateKg: 0.6 }, 2026);
    await db.data.repos.settings.set('nutrition.prefs', prefs({ kind: 'loss', weeklyRateKg: 0.4 }));
    await adoptLocalGoalRate(db.data, TODAY);
    expect(await rate(db)).toBe(0.6);
    expect(await marker(db)).toBe(true);
  });

  it('rythme local d’une autre sorte que le profil : non repris (jamais celui d’une perte pour une prise), marqueur posé', async () => {
    const db = await open();
    await (await db.data.repos.profile()).save({ goal: 'gain' }, 2026);
    await db.data.repos.settings.set('nutrition.prefs', prefs({ kind: 'loss', weeklyRateKg: 0.4 }));
    await adoptLocalGoalRate(db.data, TODAY);
    expect(await rate(db)).toBeNull();
    expect(await marker(db)).toBe(true);
  });

  it('profil en maintien : rien à reprendre, le marqueur n’est pas posé (un objectif de perte ou de prise réveillera la reprise)', async () => {
    const db = await open();
    await (await db.data.repos.profile()).save({ goal: 'maintain' }, 2026);
    await db.data.repos.settings.set('nutrition.prefs', prefs({ kind: 'loss', weeklyRateKg: 0.4 }));
    await adoptLocalGoalRate(db.data, TODAY);
    expect(await marker(db)).toBeNull();
    expect(await rate(db)).toBeNull();
    await (await db.data.repos.profile()).save({ goal: 'loss' }, 2026);
    await adoptLocalGoalRate(db.data, TODAY);
    expect(await rate(db)).toBe(0.4);
    expect(await marker(db)).toBe(true);
  });

  it('profil sans objectif ou absent : rien n’est fait, pas de marqueur (la reprise se rejoue plus tard)', async () => {
    const db = await open();
    await db.data.repos.settings.set('nutrition.prefs', prefs({ kind: 'loss', weeklyRateKg: 0.4 }));
    await adoptLocalGoalRate(db.data, TODAY);
    expect(await marker(db)).toBeNull();
    await (await db.data.repos.profile()).save({ heightCm: 180 }, 2026);
    await adoptLocalGoalRate(db.data, TODAY);
    expect(await marker(db)).toBeNull();
    await (await db.data.repos.profile()).save({ goal: 'loss' }, 2026);
    await adoptLocalGoalRate(db.data, TODAY);
    expect(await rate(db)).toBe(0.4);
    expect(await marker(db)).toBe(true);
  });

  it('idempotente : une fois le marqueur posé, le rythme local n’est plus repris (pas de retour d’un reliquat périmé)', async () => {
    const db = await open();
    await (await db.data.repos.profile()).save({ goal: 'loss', goalRateKg: 0.5 }, 2026);
    await db.data.repos.settings.set('nutrition.prefs', prefs({ kind: 'loss', weeklyRateKg: 0.4 }));
    await adoptLocalGoalRate(db.data, TODAY);
    await (await db.data.repos.profile()).save({ goal: 'gain' }, 2026);
    await (await db.data.repos.profile()).save({ goal: 'loss' }, 2026);
    await adoptLocalGoalRate(db.data, TODAY);
    expect(await rate(db)).toBeNull();
  });

  it('coupure entre l’écriture du rythme et le marqueur : rejouée sans effet de plus (le rythme déjà au profil l’emporte)', async () => {
    const db = await open();
    await (await db.data.repos.profile()).save({ goal: 'loss', goalRateKg: 0.4 }, 2026);
    await db.data.repos.settings.set('nutrition.prefs', prefs({ kind: 'loss', weeklyRateKg: 0.4 }));
    expect(await marker(db)).toBeNull();
    await adoptLocalGoalRate(db.data, TODAY);
    await adoptLocalGoalRate(db.data, TODAY);
    expect(await rate(db)).toBe(0.4);
    expect(await marker(db)).toBe(true);
  });

  it('le calcul de la cible : l’instantané suit le rythme du profil (repris au premier chargement), 0,25 sans rythme', async () => {
    const db = await open();
    await (await db.data.repos.profile()).save({ goal: 'gain' }, 2026);
    await db.data.repos.settings.set('nutrition.prefs', prefs({ kind: 'gain', weeklyRateKg: 0.3 }));
    expect((await loadNutritionSnapshot(db.data, TODAY)).goal).toEqual({ kind: 'gain', weeklyRateKg: 0.3 });
    await (await db.data.repos.profile()).save({ goal: 'loss' }, 2026);
    expect((await loadNutritionSnapshot(db.data, TODAY)).goal).toEqual({ kind: 'loss', weeklyRateKg: 0.25 });
  });
});
