import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { buildExportArchive, EXPORT_SV, parseExportArchive, type ExportData } from '../../../domain/exportImport/archive';
import { planImport } from '../../../domain/exportImport/plan';
import { sha256Hex } from '../../../domain/exportImport/sha256';
import { buildZip, readZip } from '../../../domain/exportImport/zip';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from './testSetup';

/**
 * MYO-0340 (D-1170, D-1216, D-1221, D-1222) : séries myo-reps et rest-pause (activation, mini-séries) et gauche/droite dans le repository des
 * séances, l'historique du moteur, l'export et l'import (lecture d'une archive d'avant le schéma 30). Base SQLite réelle, données synthétiques.
 */
const A = '60000000-0000-4000-8000-0000000340a1' as DeviceId;
const B = '60000000-0000-4000-8000-0000000340b1' as DeviceId;
const AT = '2026-12-15T17:00:00.000Z';
const W = '3c5d7e9f-0000-4000-8000-000000000340';
const opened: TestDb[] = [];
// Image de la base migrée préparée une fois pour le fichier (ouverture à froid), hors du temps de chaque test.
beforeAll(async () => {
  await (await openBaseDb(A, AT)).close();
});
afterEach(async () => {
  await Promise.all(opened.splice(0).map((d) => d.close()));
});
const open = async (device: DeviceId): Promise<TestDb> => {
  const db = await openBaseDb(device, AT);
  opened.push(db);
  return db;
};
const must = <T,>(v: T | null | undefined): T => {
  if (v === undefined || v === null) throw new Error('absent');
  return v;
};

async function myoSession(db: TestDb) {
  const r = await db.data.repos.workouts();
  await r.start({ source: 'empty', id: W, name: 'Séance' });
  const w = await r.addExercise(W, { exerciseId: 'split-squat-dumbbell', exerciseName: 'Fente', sets: 2, targetRepsMin: 8, targetRepsMax: 12 });
  const [first, second] = [must(w.sets[0]), must(w.sets[1])];
  return { r, first, second };
}

describe('MYO-0340 : myo-reps et rest-pause dans la séance ouverte', () => {
  it('la série devient l’activation ; « + mini-série » ajoute une ligne juste après le groupe, même charge pré-remplie, sans cible de reps', async () => {
    const db = await open(A);
    const { r, first, second } = await myoSession(db);
    const leadSet = await r.updateSet(first.id, { setKind: 'work', technique: 'myo' });
    expect(leadSet).toMatchObject({ setKind: 'work', technique: 'myo', techniqueParentId: null });
    await r.validateSet(first.id, { reps: 12, loadKg: 20 });
    const m1 = await r.addMiniSet(first.id);
    const m2 = await r.addMiniSet(first.id);
    expect(m1).toMatchObject({ setKind: 'work', technique: 'myo', techniqueParentId: first.id, targetLoadKg: 20, targetRepsMin: null, targetRepsMax: null, done: false });
    const sets = must(await r.get(W)).sets;
    expect(sets.map((s) => s.id)).toEqual([first.id, m1.id, m2.id, second.id]);
    expect(sets.map((s) => s.position)).toEqual([0, 1, 2, 3]);
  });

  it('refus : mini-série d’une série sans technique, ou d’une mini-série ; technique sur une échauffement ou sur une mini-série', async () => {
    const db = await open(A);
    const { r, first, second } = await myoSession(db);
    await expect(r.addMiniSet(second.id)).rejects.toMatchObject({ code: 'invalid' });
    await r.updateSet(first.id, { technique: 'rest_pause' });
    const m1 = await r.addMiniSet(first.id);
    expect(m1.technique).toBe('rest_pause');
    await expect(r.addMiniSet(m1.id)).rejects.toMatchObject({ code: 'invalid' });
    await expect(r.updateSet(m1.id, { technique: 'myo' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(r.updateSet(second.id, { setKind: 'warmup', technique: 'myo' })).rejects.toMatchObject({ code: 'invalid' });
  });

  it('Q-139 A (D-1313) : activation retirée ou changée de type : ses mini-séries sont retirées avec elle ; autre changement : gardées', async () => {
    const db = await open(A);
    const { r, first, second } = await myoSession(db);
    await r.updateSet(first.id, { technique: 'myo' });
    await r.addMiniSet(first.id);
    await r.addMiniSet(first.id);
    await r.updateSet(first.id, { rir: 1 });
    expect(must(await r.get(W)).sets).toHaveLength(4);
    await r.updateSet(first.id, { technique: 'rest_pause' });
    expect(must(await r.get(W)).sets.map((s) => s.id)).toEqual([first.id, second.id]);
    await r.addMiniSet(first.id);
    await r.updateSet(first.id, { setKind: 'drop', technique: null });
    expect(must(await r.get(W)).sets.map((s) => s.id)).toEqual([first.id, second.id]);
    await r.updateSet(first.id, { setKind: 'work', technique: 'myo' });
    await r.addMiniSet(first.id);
    await r.removeSet(first.id);
    expect(must(await r.get(W)).sets.map((s) => [s.id, s.position])).toEqual([[second.id, 0]]);
  });

  it('séance close : technique inchangeable ; l’historique du moteur porte la technique et la mini-série', async () => {
    const db = await open(A);
    const { r, first } = await myoSession(db);
    await r.updateSet(first.id, { technique: 'myo' });
    await r.validateSet(first.id, { reps: 12, loadKg: 20 });
    const m1 = await r.addMiniSet(first.id);
    await r.validateSet(m1.id, { reps: 4, loadKg: 20 });
    await r.close(W);
    await expect(r.updateSet(first.id, { technique: null })).rejects.toBeDefined();
    const history = await (await db.data.repos.progression()).history('split-squat-dumbbell');
    expect(history[0]?.sets.slice(0, 2)).toEqual([
      expect.objectContaining({ position: 0, reps: 12, technique: 'myo' }),
      expect.objectContaining({ position: 1, reps: 4, technique: 'myo', techniqueParentId: first.id }),
    ]);
  });
});

describe('relecture #354 (2) : type d’une activation ou d’une mini-série d’une séance close', () => {
  it('correction : type inchangeable pour l’activation et la mini-série (refus), valeurs corrigeables', async () => {
    const db = await open(A);
    const { r, first } = await myoSession(db);
    await r.updateSet(first.id, { technique: 'myo' });
    await r.validateSet(first.id, { reps: 12, loadKg: 20 });
    const m1 = await r.addMiniSet(first.id);
    await r.validateSet(m1.id, { reps: 4, loadKg: 20 });
    await r.close(W);
    await expect(r.correctSet(first.id, { setKind: 'drop' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(r.correctSet(m1.id, { setKind: 'warmup' })).rejects.toMatchObject({ code: 'invalid' });
    expect(await r.correctSet(m1.id, { setKind: 'work', reps: 5 })).toMatchObject({ reps: 5, setKind: 'work', techniqueParentId: first.id });
  });
});

describe('relecture #354 (1) : historique des séances closes', () => {
  it('l’historique porte les côtés d’une série gauche/droite (volume de la courbe), les répétitions restent le côté faible', async () => {
    const db = await open(A);
    const { r, first } = await myoSession(db);
    await r.validateSet(first.id, { reps: 8, loadKg: 20, sides: { left: 10, right: 8 } });
    await r.close(W);
    const history = await (await db.data.repos.progression()).history('split-squat-dumbbell');
    expect(history[0]?.sets[0]).toEqual(expect.objectContaining({ reps: 8, sides: { left: 10, right: 8 } }));
  });
});

describe('MYO-0340 : gauche/droite', () => {
  it('validation : côtés gardés, répétitions = côté le plus faible ; incohérents : refus', async () => {
    const db = await open(A);
    const { r, first, second } = await myoSession(db);
    const done = await r.validateSet(first.id, { reps: 8, loadKg: 20, sides: { left: 10, right: 8 } });
    expect(done).toMatchObject({ reps: 8, sides: { left: 10, right: 8 } });
    await expect(r.validateSet(second.id, { reps: 9, loadKg: 20, sides: { left: 10, right: 8 } })).rejects.toMatchObject({ code: 'invalid' });
    expect(must(await r.get(W)).sets[1]).not.toHaveProperty('sides');
  });

  it('correction d’une séance close : côtés et répétitions corrigés ensemble, mis en file champ par champ, valeur d’avant tracée', async () => {
    const db = await open(A);
    const { r, first } = await myoSession(db);
    await r.validateSet(first.id, { reps: 8, loadKg: 20, sides: { left: 10, right: 8 } });
    await r.close(W);
    await db.driver.execute('DELETE FROM sync_outbox');
    const fixed = await r.correctSet(first.id, { reps: 9, sides: { left: 10, right: 9 } });
    expect(fixed).toMatchObject({ reps: 9, sides: { left: 10, right: 9 } });
    expect(fixed.correctedFrom).toMatchObject({ reps: 8 });
    // Relecture #354 (4) : la valeur d'avant garde aussi les côtés ; une série sans côtés n'en porte pas.
    expect(fixed.correctedFrom).toEqual({ reps: 8, loadKg: 20, durationSec: null, rir: null, sides: { left: 10, right: 8 } });
    const fields = (await db.driver.select<{ field: string }>("SELECT field FROM sync_outbox WHERE table_name = 'workout_set' AND row_id = ? ORDER BY field", [first.id])).map((x) => x.field);
    expect(fields).toEqual(expect.arrayContaining(['reps', 'side_right']));
    expect(fields).not.toContain('side_left');
  });
});

describe('MYO-0340 : export et import', () => {
  // Base source et archives construites une fois (deux bases par test sinon) ; chaque test importe dans une base neuve.
  let source: TestDb;
  let current: ExportData;
  let older: ExportData;
  const cols = (db: TestDb) => db.driver.select('SELECT position, reps, technique, technique_parent_id IS NOT NULL AS mini, side_left, side_right FROM workout_set ORDER BY position');
  beforeAll(async () => {
    source = await openBaseDb(A, AT);
    const { r, first, second } = await myoSession(source);
    await r.updateSet(first.id, { technique: 'myo' });
    await r.validateSet(first.id, { reps: 12, loadKg: 20 });
    const m1 = await r.addMiniSet(first.id);
    await r.validateSet(m1.id, { reps: 4, loadKg: 20 });
    await r.validateSet(second.id, { reps: 8, loadKg: 20, sides: { left: 10, right: 8 } });
    await r.close(W);
    const data = await (await source.data.repos.exportImport()).readExportData();
    current = (await parseExportArchive((await buildExportArchive(data, { date: AT, sv: EXPORT_SV })).bytes, { currentSv: EXPORT_SV, currentYear: 2026 })).data;
    // Archive d'avant (schéma 28) : mêmes séries, sans les quatre colonnes de la 0030.
    const built = await buildExportArchive(data, { date: AT, sv: 28 });
    const json = JSON.parse(new TextDecoder().decode(readZip(built.bytes).find((e) => e.name === 'data.json')?.data)) as { training: Record<string, Record<string, unknown>[]> };
    const dropped = ['technique', 'technique_parent_id', 'side_left', 'side_right'];
    json.training['workout_set'] = (json.training['workout_set'] ?? []).map((row) => Object.fromEntries(Object.entries(row).filter(([k]) => !dropped.includes(k))));
    const bytes = new TextEncoder().encode(JSON.stringify(json));
    const zip = buildZip([
      { name: 'data.json', data: bytes },
      { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify({ app: 'spartiate', sv: 28, date: AT, sha256: sha256Hex(bytes) })) },
    ]);
    older = (await parseExportArchive(zip, { currentSv: EXPORT_SV, currentYear: 2026 })).data;
  });
  afterAll(async () => {
    await source.close();
  });
  const importInto = (db: TestDb, data: ExportData, mode: 'merge' | 'replace') =>
    db.data.transaction(async (r) => {
      const repo = await r.exportImport();
      await repo.applyImport(planImport(await repo.readExportData(), data, mode), 2026);
    });

  it('schéma 30 : la version d’export suit la dernière migration ; technique, mini-série et côtés reviennent tels quels', async () => {
    expect(EXPORT_SV).toBe(31); // MAX-0340 : schéma 31 ; la 0030 reste lue.
    const b = await open(B);
    await importInto(b, current, 'replace');
    expect(await cols(b)).toEqual([
      { position: 0, reps: 12, technique: 'myo', mini: 0, side_left: null, side_right: null },
      { position: 1, reps: 4, technique: 'myo', mini: 1, side_left: null, side_right: null },
      { position: 2, reps: 8, technique: null, mini: 0, side_left: 10, side_right: 8 },
    ]);
  });

  it('archive d’avant (schéma 28, sans les quatre colonnes) : lue sans perte, colonnes nulles, séries normales', async () => {
    const b = await open(B);
    await importInto(b, older, 'replace');
    expect(await cols(b)).toEqual([
      { position: 0, reps: 12, technique: null, mini: 0, side_left: null, side_right: null },
      { position: 1, reps: 4, technique: null, mini: 0, side_left: null, side_right: null },
      { position: 2, reps: 8, technique: null, mini: 0, side_left: null, side_right: null },
    ]);
  });
});
