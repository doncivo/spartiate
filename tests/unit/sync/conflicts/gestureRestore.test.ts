import { afterEach, describe, expect, it } from 'vitest';
import { createManualClock } from '../../../../src/domain/clock';
import { EXPORT_SV, TRAINING_EXPORT_TABLES, type ExportData, type TrainingTable } from '../../../../src/domain/exportImport/archive';
import { planImport } from '../../../../src/domain/exportImport/plan';
import { uuidGenerator } from '../../../../src/domain/id';
import { SYNC_CATALOGUE } from '../../../../src/domain/sync/syncTables';
import { createUndoStack } from '../../../../src/features/app/undo';
import { createSyncConflictUseCases, type SyncConflictUseCases } from '../../../../src/features/sync/syncConflictUseCases';
import { createSimDevice, pair, setupFirst, syncFolders, type SimDevice } from '../../../sim/syncDevice';

/**
 * AUDIT-SYNC, SY-1, relecture sync-icloud de 8aba1ea7c : « Rétablir » rend l'élément ENTIER ou refuse. Import « Remplacer » (un tampon par
 * élément supprimé), suppressions d'avant cette version ou d'un appareil en 0.34.6 (un tampon par ligne). Données synthétiques.
 */

const PC = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const IPHONE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const u = (n: number): string => `5a1e0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const MINUTE = 60_000;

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
const conflictsOf = (d: SimDevice): SyncConflictUseCases =>
  createSyncConflictUseCases({ catalogue: SYNC_CATALOGUE, clock: d.clock, ids: uuidGenerator, data: d.data, undo: createUndoStack(), logger: d.logger });
const live = async (d: SimDevice, table: string): Promise<string[]> => (await d.driver.select<{ id: string }>(`SELECT id FROM ${table} WHERE deleted_at IS NULL ORDER BY id`)).map((r) => r.id);
const conflictOn = async (d: SimDevice, rowId: string) => {
  const found = (await conflictsOf(d).list(1)).items.find((v) => v.column.name === 'deleted_at' && v.rowId === rowId);
  if (!found) throw new Error(`conflit attendu sur ${rowId}`);
  return found;
};

async function createFood(d: SimDevice, id: number, portions: readonly number[]): Promise<void> {
  await d.data.transaction(async (repos) => {
    const foods = await repos.foods();
    await foods.create({ source: 'custom', barcode: null, name: `Fiche ${id}`, brand: null, per100g: { kcal: 100, proteinG: null, fatG: null, carbG: null, fiberG: null }, fetchedAt: null }, { id: u(id) });
    for (const p of portions) await foods.addPortion(u(id), { label: `portion ${p}`, grams: p }, { id: u(p) });
  });
}
const line = (id: number, position: number) => ({ id: u(id), exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché', sets: 3, repMin: 6, repMax: 10, rir: 2, restSec: 120, position });
const createRoutine = (d: SimDevice): Promise<void> =>
  d.data.transaction(async (repos) => {
    await (await repos.trainingRoutines()).create({ id: u(30), name: 'Haut / Bas', mode: 'programme', days: [{ id: u(31), name: 'Haut A', dayOrder: 0, exercises: [line(32, 0), line(33, 1)] }] });
  });

/** Import « Remplacer » d'une archive sans aucune ligne d'entraînement ni de nutrition. */
async function importEmpty(d: SimDevice): Promise<void> {
  const training = Object.fromEntries(TRAINING_EXPORT_TABLES.map((t) => [t, []])) as unknown as Record<TrainingTable, []>;
  await d.data.transaction(async (repos) => {
    const exportImport = await repos.exportImport();
    const local: ExportData = { ...(await exportImport.readExportData()), settings: {} };
    await exportImport.applyImport(planImport(local, { profile: null, weights: [], settings: {}, training, archiveSv: EXPORT_SV }, 'replace'), 2026);
  });
}
/** Suppression ligne par ligne, un tampon chacune, enfants d'abord : celle des versions antérieures. */
async function deleteOneByOne(d: SimDevice, rows: readonly (readonly [string, number])[]): Promise<void> {
  const at = new Date(d.clock.nowMs()).toISOString();
  await d.data.transaction(async (repos) => {
    for (const [name, id] of rows) {
      const table = SYNC_CATALOGUE.table(name);
      const column = SYNC_CATALOGUE.column(name, 'deleted_at');
      if (!table || !column) throw new Error('catalogue');
      await repos.syncConflicts.writeField(table, column, u(id), at);
    }
  });
}

describe('SY-1 : import « Remplacer »', () => {
  it('fiche renommée ailleurs : rétablie avec ses portions sur les deux appareils, les autres fiches supprimées par l’import le restent', async () => {
    const [pc, iphone] = await twoDevices();
    await createFood(pc, 10, [11, 12]);
    await createFood(pc, 15, [16]);
    await exchange();
    advance(MINUTE);
    await (await iphone.data.repos.foods()).update(u(10), { name: 'Fiche renommée' });
    advance(MINUTE);
    await importEmpty(pc);
    await exchange();
    for (const d of devices) expect(await live(d, 'food_portion'), d.name).toEqual([]);
    const conflict = await conflictOn(pc, u(10));
    advance(1_000);
    expect(await conflictsOf(pc).restore(conflict.id)).toEqual({ status: 'restored' });
    await exchange();
    for (const d of devices) {
      expect(await live(d, 'food'), d.name).toEqual([u(10)]);
      expect(await live(d, 'food_portion'), d.name).toEqual([u(11), u(12)]);
    }
  });

  it('routine : exercice corrigé ailleurs, tout l’arbre revient', async () => {
    const [pc, iphone] = await twoDevices();
    await createRoutine(pc);
    await exchange();
    advance(MINUTE);
    await (await iphone.data.repos.trainingRoutines()).updateExercise(u(32), { sets: 4 });
    advance(MINUTE);
    await importEmpty(pc);
    await exchange();
    const conflict = await conflictOn(iphone, u(32));
    advance(1_000);
    expect(await conflictsOf(iphone).restore(conflict.id)).toEqual({ status: 'restored' });
    await exchange();
    for (const d of devices) {
      expect(await live(d, 'routine'), d.name).toEqual([u(30)]);
      expect(await live(d, 'routine_day'), d.name).toEqual([u(31)]);
      expect(await live(d, 'routine_exercise'), d.name).toEqual([u(32), u(33)]);
    }
  });

  it('un tampon par élément supprimé, partagé par toutes ses lignes et par elles seules', async () => {
    const [pc] = await twoDevices();
    await createFood(pc, 10, [11, 12]);
    await createFood(pc, 15, [16]);
    await importEmpty(pc);
    const stamps = new Map<string, string>();
    for (const table of ['food', 'food_portion']) {
      for (const r of await pc.driver.select<{ id: string; hlc: string }>(`SELECT p.id, c.hlc FROM ${table} p JOIN sync_field_clock c ON c.table_name = '${table}' AND c.row_id = p.id AND c.field = 'deleted_at' WHERE p.hlc = c.hlc`)) stamps.set(r.id, r.hlc);
    }
    expect([...stamps.keys()].sort()).toEqual([10, 11, 12, 15, 16].map(u));
    expect(new Set([10, 11, 12].map((n) => stamps.get(u(n)))).size).toBe(1);
    expect(stamps.get(u(16))).toBe(stamps.get(u(15)));
    expect(stamps.get(u(10))).not.toBe(stamps.get(u(15)));
  });
});

describe('SY-1 : geste non reconnaissable (versions antérieures) : refus, jamais un élément vide', () => {
  it('routine supprimée ligne par ligne : refus annoncé d’avance, rien n’est écrit', async () => {
    const [pc, iphone] = await twoDevices();
    await createRoutine(pc);
    await exchange();
    advance(MINUTE);
    await (await iphone.data.repos.trainingRoutines()).update(u(30), { name: 'Renommée' });
    advance(MINUTE);
    await deleteOneByOne(pc, [['routine_exercise', 32], ['routine_exercise', 33], ['routine_day', 31], ['routine', 30]]);
    await exchange();
    for (const d of devices) {
      const conflict = await conflictOn(d, u(30));
      expect(conflict.blocked, d.name).toBe('incomplete');
      expect(await conflictsOf(d).restore(conflict.id), d.name).toEqual({ status: 'refused', reason: 'incomplete' });
      expect(await live(d, 'routine'), d.name).toEqual([]);
      expect((await conflictOn(d, u(30))).restored, d.name).toBe(false);
    }
  });

  it('portion retirée depuis l’autre appareil bien avant : la fiche revient sans elle', async () => {
    const [pc, iphone] = await twoDevices();
    await createFood(pc, 10, [11, 12]);
    await exchange();
    await (await iphone.data.repos.foods()).removePortion(u(11));
    await exchange();
    advance(2 * 60 * MINUTE);
    await (await iphone.data.repos.foods()).update(u(10), { name: 'Fiche renommée' });
    advance(MINUTE);
    await pc.data.transaction(async (repos) => (await repos.foods()).softDelete(u(10)));
    await exchange();
    const conflict = await conflictOn(pc, u(10));
    advance(1_000);
    expect(await conflictsOf(pc).restore(conflict.id)).toEqual({ status: 'restored' });
    await exchange();
    for (const d of devices) expect(await live(d, 'food_portion'), d.name).toEqual([u(12)]);
  });

  it('seule portion supprimée peu avant par un autre tampon : doute, donc refus ; bien avant : la fiche revient', async () => {
    const [pc, iphone] = await twoDevices();
    await createFood(pc, 10, [11]);
    await createFood(pc, 15, [16]);
    await exchange();
    await deleteOneByOne(pc, [['food_portion', 16]]);
    advance(2 * 60 * MINUTE);
    await (await iphone.data.repos.foods()).update(u(10), { name: 'Fiche renommée' });
    await (await iphone.data.repos.foods()).update(u(15), { name: 'Autre fiche renommée' });
    advance(MINUTE);
    await deleteOneByOne(pc, [['food_portion', 11], ['food', 10], ['food', 15]]);
    await exchange();
    expect((await conflictOn(pc, u(10))).blocked).toBe('incomplete');
    const earlier = await conflictOn(pc, u(15));
    expect(earlier.blocked).toBeNull();
    expect(await conflictsOf(pc).restore(earlier.id)).toEqual({ status: 'restored' });
    expect(await live(pc, 'food')).toEqual([u(15)]);
    expect(await live(pc, 'food_portion')).toEqual([]);
  });
});
