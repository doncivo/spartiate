import { afterEach, describe, expect, it } from 'vitest';
import { createManualClock } from '../../../../src/domain/clock';
import { uuidGenerator } from '../../../../src/domain/id';
import { SYNC_CATALOGUE } from '../../../../src/domain/sync/syncTables';
import { createUndoStack, type UndoStack } from '../../../../src/features/app/undo';
import { onSyncedDataApplied } from '../../../../src/features/sync/remoteChanges';
import { createSyncConflictUseCases, type SyncConflictUseCases } from '../../../../src/features/sync/syncConflictUseCases';
import { createSimDevice, pair, setupFirst, syncFolders, type SimDevice } from '../../../sim/syncDevice';

/**
 * AUDIT-SYNC, SY-1 : « Rétablir » un conflit de suppression remet tout ce que le même geste avait supprimé (séance et séries, fiche et
 * portions, recette et ingrédients, routine et jours), ou refuse avec `parent-gone`. Deux appareils simulés, base réelle, catalogue de
 * production, données synthétiques.
 */

const PC = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const IPHONE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const u = (n: number): string => `5a1e0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const W1 = u(1);

let devices: SimDevice[] = [];
afterEach(async () => {
  await Promise.all(devices.map((d) => d.close()));
  devices = [];
});

async function twoDevices(): Promise<[SimDevice, SimDevice]> {
  const pc = await createSimDevice(PC, { name: 'PC', schema: 'i0' });
  const iphone = await createSimDevice(IPHONE, { name: 'iPhone', schema: 'i0', devicePlatform: 'ios', clock: createManualClock(pc.clock.nowMs()) });
  devices = [pc, iphone];
  await setupFirst(pc);
  await pc.cycle();
  await pair(pc, iphone);
  await iphone.cycle();
  syncFolders(devices);
  await pc.cycle();
  return [pc, iphone];
}
async function exchange(): Promise<void> {
  for (let i = 0; i < 2; i += 1) {
    for (const d of devices) {
      d.clock.advance(1_000);
      await d.cycle();
    }
    syncFolders(devices);
  }
}
const advance = (ms: number): void => devices.forEach((d) => void d.clock.advance(ms));
const conflictsOf = (d: SimDevice, undo: UndoStack = createUndoStack()): SyncConflictUseCases =>
  createSyncConflictUseCases({ catalogue: SYNC_CATALOGUE, clock: d.clock, ids: uuidGenerator, data: d.data, undo, logger: d.logger });
const live = async (d: SimDevice, table: string): Promise<string[]> => (await d.driver.select<{ id: string }>(`SELECT id FROM ${table} WHERE deleted_at IS NULL ORDER BY id`)).map((r) => r.id);
const deletionConflicts = async (d: SimDevice) => (await conflictsOf(d).list(1)).items.filter((v) => v.column.name === 'deleted_at');

/** Séance close de trois séries, connue des deux appareils. */
async function sharedWorkout(iphone: SimDevice): Promise<string[]> {
  const workouts = await iphone.data.repos.workouts();
  await workouts.start({ source: 'empty', id: W1, name: 'Haut A' });
  const added = await workouts.addExercise(W1, { exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché', sets: 3 });
  for (const s of added.sets) {
    iphone.clock.advance(60_000);
    await workouts.validateSet(s.id, { reps: 8, loadKg: 60 });
  }
  await iphone.data.transaction(async (repos) => (await repos.workouts()).close(W1));
  devices[0]?.clock.advance(180_000);
  await exchange();
  return added.sets.map((s) => s.id).sort();
}
/** Série corrigée sur l'iPhone, séance supprimée ensuite sur le PC, chacun hors ligne ; puis échange. */
async function crossedDeletion(pc: SimDevice, iphone: SimDevice, corrected: readonly string[]): Promise<void> {
  advance(60_000);
  for (const id of corrected) await (await iphone.data.repos.workouts()).correctSet(id, { loadKg: 62.5 });
  advance(60_000);
  await pc.data.transaction(async (repos) => (await repos.workouts()).deleteClosed(W1));
  await exchange();
}

describe('SY-1 : suppression d’une séance contre correction d’une série', () => {
  it('rétablir la série remet la séance entière, sur les deux appareils, correction gardée', async () => {
    const [pc, iphone] = await twoDevices();
    const sets = await sharedWorkout(iphone);
    await crossedDeletion(pc, iphone, [sets[1] as string]);
    for (const d of devices) expect(await live(d, 'workout')).toEqual([]);
    const [conflict] = await deletionConflicts(pc);
    expect(conflict).toMatchObject({ rowId: sets[1], blocked: null });

    advance(60_000);
    expect(await conflictsOf(pc).restore(conflict?.id ?? 0)).toEqual({ status: 'restored' });
    await exchange();
    for (const d of devices) {
      expect(await live(d, 'workout'), d.name).toEqual([W1]);
      expect(await live(d, 'workout_set'), d.name).toEqual(sets);
      const closed = await (await d.data.repos.workouts()).getClosed(W1);
      expect(closed?.sets.find((s) => s.id === sets[1])?.loadKg, d.name).toBe(62.5);
      expect((await d.driver.select('SELECT id FROM conflict_log')).length, d.name).toBe(1);
      expect(await d.driver.select('SELECT * FROM sync_parked'), d.name).toEqual([]);
    }
  });

  it('l’annulation remet toute la séance dans l’état supprimé, et « Rétablir » fonctionne encore ensuite', async () => {
    const [pc, iphone] = await twoDevices();
    const sets = await sharedWorkout(iphone);
    await crossedDeletion(pc, iphone, [sets[0] as string]);
    const [conflict] = await deletionConflicts(pc);
    const undo = createUndoStack();
    const announced: string[][] = [];
    const stop = onSyncedDataApplied((tables) => void announced.push([...tables].sort()));
    advance(1_000);
    expect(await conflictsOf(pc, undo).restore(conflict?.id ?? 0)).toEqual({ status: 'restored' });
    expect(await live(pc, 'workout_set')).toEqual(sets);
    advance(1_000);
    expect((await undo.undoLast()).status).toBe('undone');
    stop();
    expect(announced).toEqual([['workout', 'workout_set'], ['workout', 'workout_set']]);
    expect(await live(pc, 'workout')).toEqual([]);
    expect(await live(pc, 'workout_set')).toEqual([]);
    advance(1_000);
    expect(await conflictsOf(pc).restore(conflict?.id ?? 0)).toEqual({ status: 'restored' });
    await exchange();
    for (const d of devices) {
      expect(await live(d, 'workout'), d.name).toEqual([W1]);
      expect(await live(d, 'workout_set'), d.name).toEqual(sets);
    }
  });

  it('annulation refusée si une autre ligne rétablie a changé depuis (rien n’est écrasé)', async () => {
    const [pc, iphone] = await twoDevices();
    const sets = await sharedWorkout(iphone);
    await crossedDeletion(pc, iphone, [sets[0] as string]);
    const [conflict] = await deletionConflicts(pc);
    const undo = createUndoStack();
    advance(1_000);
    await conflictsOf(pc, undo).restore(conflict?.id ?? 0);
    advance(1_000);
    const table = SYNC_CATALOGUE.table('workout_set');
    const column = SYNC_CATALOGUE.column('workout_set', 'deleted_at');
    if (!table || !column) throw new Error('catalogue');
    await pc.data.transaction(async (repos) => repos.syncConflicts.writeField(table, column, sets[1] as string, '2026-10-06T08:00:00.000Z'));
    expect((await undo.undoLast()).status).toBe('stale');
    expect(await live(pc, 'workout')).toEqual([W1]);
    expect(await live(pc, 'workout_set')).toEqual([sets[0], sets[2]]);
  });

  it('deux séries en conflit : la première remet tout, la seconde est déjà en place', async () => {
    const [pc, iphone] = await twoDevices();
    const sets = await sharedWorkout(iphone);
    await crossedDeletion(pc, iphone, [sets[0] as string, sets[2] as string]);
    const found = await deletionConflicts(iphone);
    expect(found).toHaveLength(2);
    advance(1_000);
    expect(await conflictsOf(iphone).restore(found[0]?.id ?? 0)).toEqual({ status: 'restored' });
    expect(await live(iphone, 'workout')).toEqual([W1]);
    expect(await conflictsOf(iphone).restore(found[1]?.id ?? 0)).toEqual({ status: 'already' });
  });

  it('séance supprimée par un autre geste : refus nommé, affiché d’avance, rien n’est écrit', async () => {
    const [pc, iphone] = await twoDevices();
    const sets = await sharedWorkout(iphone);
    await crossedDeletion(pc, iphone, [sets[1] as string]);
    // Séance supprimée une seconde fois, par un autre geste (horloge du champ différente de celle des séries).
    advance(1_000);
    const workout = SYNC_CATALOGUE.table('workout');
    const column = SYNC_CATALOGUE.column('workout', 'deleted_at');
    if (!workout || !column) throw new Error('catalogue');
    await pc.data.transaction(async (repos) => repos.syncConflicts.writeField(workout, column, W1, '2026-10-06T08:00:00.000Z'));
    const [conflict] = await deletionConflicts(pc);
    expect(conflict?.blocked).toBe('parent-gone');
    expect(await conflictsOf(pc).restore(conflict?.id ?? 0)).toEqual({ status: 'refused', reason: 'parent-gone' });
    expect(await live(pc, 'workout_set')).toEqual([]);
    expect((await deletionConflicts(pc))[0]?.restored).toBe(false);
  });
});

describe('SY-1 : parent rétabli avec ses lignes', () => {
  it('fiche d’aliment : portions supprimées par le même geste rétablies, portion retirée avant laissée supprimée', async () => {
    const [pc, iphone] = await twoDevices();
    await pc.data.transaction(async (repos) => {
      const foods = await repos.foods();
      await foods.create({ source: 'custom', barcode: null, name: 'Fiche synthétique', brand: null, per100g: { kcal: 100, proteinG: null, fatG: null, carbG: null, fiberG: null }, fetchedAt: null }, { id: u(10) });
      await foods.addPortion(u(10), { label: '1 tranche', grams: 30 }, { id: u(11) });
      await foods.addPortion(u(10), { label: '1 pot', grams: 125 }, { id: u(12) });
      await foods.addPortion(u(10), { label: 'Ancienne', grams: 5 }, { id: u(13) });
    });
    advance(1_000);
    await (await pc.data.repos.foods()).removePortion(u(13));
    await exchange();
    advance(60_000);
    await (await iphone.data.repos.foods()).update(u(10), { name: 'Fiche renommée' });
    advance(60_000);
    await pc.data.transaction(async (repos) => (await repos.foods()).softDelete(u(10)));
    await exchange();
    const [conflict] = await deletionConflicts(pc);
    expect(conflict?.table.name).toBe('food');
    advance(1_000);
    expect(await conflictsOf(pc).restore(conflict?.id ?? 0)).toEqual({ status: 'restored' });
    await exchange();
    for (const d of devices) {
      expect(await live(d, 'food'), d.name).toEqual([u(10)]);
      expect(await live(d, 'food_portion'), d.name).toEqual([u(11), u(12)]);
    }
  });

  it('recette : ingrédients rétablis avec elle', async () => {
    const [pc, iphone] = await twoDevices();
    const ingredient = (name: string) => ({ name, source: 'custom' as const, foodRef: null, grams: 300, per100g: { kcal: 130, proteinG: 2.7, fatG: 0.3, carbG: 28, fiberG: null } });
    await pc.data.transaction(async (repos) => (await repos.recipes()).create({ name: 'Recette synthétique', servings: 4, cookedWeightG: 1200, ingredients: [ingredient('Riz'), ingredient('Poulet')] }, { id: u(20) }));
    await exchange();
    const before = await live(pc, 'recipe_ingredient');
    expect(before).toHaveLength(2);
    advance(60_000);
    const recipe = SYNC_CATALOGUE.table('recipe');
    const name = SYNC_CATALOGUE.column('recipe', 'name');
    if (!recipe || !name) throw new Error('catalogue');
    await iphone.data.transaction(async (repos) => repos.syncConflicts.writeField(recipe, name, u(20), 'Recette renommée'));
    advance(60_000);
    await pc.data.transaction(async (repos) => (await repos.recipes()).softDelete(u(20)));
    await exchange();
    const [conflict] = await deletionConflicts(iphone);
    expect(conflict?.table.name).toBe('recipe');
    advance(1_000);
    expect(await conflictsOf(iphone).restore(conflict?.id ?? 0)).toEqual({ status: 'restored' });
    await exchange();
    for (const d of devices) {
      expect(await live(d, 'recipe'), d.name).toEqual([u(20)]);
      expect(await live(d, 'recipe_ingredient'), d.name).toEqual(before);
    }
  });

  it('routine : rétablir un exercice corrigé remet le jour et la routine supprimés par le même geste', async () => {
    const [pc, iphone] = await twoDevices();
    const line = (id: string, position: number) => ({ id, exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché', sets: 3, repMin: 6, repMax: 10, rir: 2, restSec: 120, position });
    await pc.data.transaction(async (repos) =>
      (await repos.trainingRoutines()).create({ id: u(30), name: 'Haut / Bas', mode: 'programme', days: [{ id: u(31), name: 'Haut A', dayOrder: 0, exercises: [line(u(32), 0), line(u(33), 1)] }] }),
    );
    await exchange();
    advance(60_000);
    await (await iphone.data.repos.trainingRoutines()).updateExercise(u(32), { sets: 4 });
    advance(60_000);
    await pc.data.transaction(async (repos) => (await repos.trainingRoutines()).softDelete(u(30)));
    await exchange();
    const [conflict] = await deletionConflicts(pc);
    expect(conflict?.rowId).toBe(u(32));
    advance(1_000);
    expect(await conflictsOf(pc).restore(conflict?.id ?? 0)).toEqual({ status: 'restored' });
    await exchange();
    for (const d of devices) {
      expect(await live(d, 'routine'), d.name).toEqual([u(30)]);
      expect(await live(d, 'routine_day'), d.name).toEqual([u(31)]);
      expect(await live(d, 'routine_exercise'), d.name).toEqual([u(32), u(33)]);
    }
  });
});
