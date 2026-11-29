import { afterEach, describe, expect, it } from 'vitest';
import { createManualClock } from '../../../../src/domain/clock';
import { adoptLocalGoalRate } from '../../../../src/features/nutrition/goalRate';
import { loadNutritionSnapshot } from '../../../../src/features/nutrition/useCases';
import type { LocalDate } from '../../../../src/domain/types';
import { setSnapshotTestHooks } from '../../../../src/sync/snapshot';
import { createSimDevice, pair, setupFirst, syncFolders, type SimDevice, type SimSchema } from '../../../sim/syncDevice';

/**
 * RECUP-0311 (CP-7 B, D-951, D-26) : `profile.goal_rate_kg` (migration 0026) à deux bases. Le rythme écrit sur un appareil est reçu par l'autre, la
 * cible suivie est la même ; deux valeurs locales différentes reprises avant la première synchro convergent vers la dernière écriture (hlc) ; une
 * valeur déjà synchronisée l'emporte sur la valeur locale de l'autre appareil. Un appareil resté au schéma 25 garde le champ dans `sync_unknown`.
 * Données synthétiques.
 */
const A_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0311';
const B_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0311';
const TODAY = '2026-11-29' as LocalDate;
const prefs = (rate: number) => ({ activity: null, style: 'collaborative', goal: { kind: 'loss', weeklyRateKg: rate }, checkInWeekday: 1 });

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
const save = async (d: SimDevice, input: Parameters<Awaited<ReturnType<SimDevice['data']['repos']['profile']>>['save']>[0]) => (await d.data.repos.profile()).save(input, 2026);
const rate = (d: SimDevice) => d.driver.select('SELECT goal, goal_rate_kg FROM profile');
const conflicts = async (d: SimDevice) => (await d.driver.select<{ n: number }>('SELECT COUNT(*) AS n FROM conflict_log'))[0]?.n;

describe('RECUP-0311 : rythme partagé à deux bases', () => {
  it('rythme réglé sur le PC : reçu par l’iPhone, même cible suivie des deux côtés, aucun conflit', async () => {
    const { a, b } = await two();
    await save(a, { goal: 'loss', goalRateKg: 0.4 });
    await roundTrip();
    expect(await rate(b)).toEqual([{ goal: 'loss', goal_rate_kg: 0.4 }]);
    expect((await loadNutritionSnapshot(a.data, TODAY)).goal).toEqual({ kind: 'loss', weeklyRateKg: 0.4 });
    expect((await loadNutritionSnapshot(b.data, TODAY)).goal).toEqual({ kind: 'loss', weeklyRateKg: 0.4 });
    await save(b, { goalRateKg: 0.55 });
    await roundTrip();
    expect(await rate(a)).toEqual([{ goal: 'loss', goal_rate_kg: 0.55 }]);
    expect(await conflicts(a)).toBe(0);
    expect(await conflicts(b)).toBe(0);
  });

  it('mise à jour avec deux valeurs locales différentes, avant toute synchro : les deux convergent vers la dernière écriture (hlc), même cible', async () => {
    const { a, b } = await two();
    await save(a, { goal: 'loss' });
    await roundTrip();
    await a.data.repos.settings.set('nutrition.prefs', prefs(0.3));
    await b.data.repos.settings.set('nutrition.prefs', prefs(0.5));
    await adoptLocalGoalRate(a.data, TODAY);
    b.clock.advance(5_000);
    await adoptLocalGoalRate(b.data, TODAY);
    await roundTrip(3);
    expect(await rate(a)).toEqual([{ goal: 'loss', goal_rate_kg: 0.5 }]);
    expect(await rate(b)).toEqual([{ goal: 'loss', goal_rate_kg: 0.5 }]);
    expect((await loadNutritionSnapshot(a.data, TODAY)).goal).toEqual((await loadNutritionSnapshot(b.data, TODAY)).goal);
  });

  it('un appareil reprend et se synchronise d’abord : sa valeur est gardée par l’autre, la valeur locale de celui-ci est abandonnée', async () => {
    const { a, b } = await two();
    await save(a, { goal: 'loss' });
    await roundTrip();
    await a.data.repos.settings.set('nutrition.prefs', prefs(0.3));
    await b.data.repos.settings.set('nutrition.prefs', prefs(0.5));
    await adoptLocalGoalRate(a.data, TODAY);
    await roundTrip(2);
    await adoptLocalGoalRate(b.data, TODAY);
    await roundTrip(2);
    expect(await rate(a)).toEqual([{ goal: 'loss', goal_rate_kg: 0.3 }]);
    expect(await rate(b)).toEqual([{ goal: 'loss', goal_rate_kg: 0.3 }]);
    expect(await b.data.repos.settings.get('nutrition.goalRateShared')).toBe(true);
  });

  it('appareil resté au schéma 25 : le rythme reçu reste dans sync_unknown, puis est repris à sa mise à jour', async () => {
    const { a, b } = await two('v25');
    await save(a, { goal: 'loss', goalRateKg: 0.45 });
    await roundTrip();
    expect((await b.driver.select<{ field: string }>("SELECT field FROM sync_unknown WHERE table_name = 'profile' ORDER BY field")).map((r) => r.field)).toEqual(['goal_rate_kg']);
    await b.upgradeSchema('i0');
    await roundTrip(3);
    expect(await rate(b)).toEqual([{ goal: 'loss', goal_rate_kg: 0.45 }]);
  });
  it('objectif changé plus tard sur un appareil sans rythme : le rythme de l’ancienne sorte réglé ailleurs avant la synchro ne survit pas', async () => {
    const { a, b } = await two();
    await save(a, { goal: 'loss' });
    await roundTrip();
    await save(b, { goalRateKg: 0.5 });
    a.clock.advance(5_000);
    await save(a, { goal: 'gain' });
    await roundTrip(3);
    expect(await rate(a)).toEqual([{ goal: 'gain', goal_rate_kg: null }]);
    expect(await rate(b)).toEqual([{ goal: 'gain', goal_rate_kg: null }]);
    expect((await loadNutritionSnapshot(b.data, TODAY)).goal).toEqual({ kind: 'gain', weeklyRateKg: 0.25 });
  });

});
