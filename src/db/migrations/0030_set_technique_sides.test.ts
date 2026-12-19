import { describe, expect, it } from 'vitest';
import { SCHEMA_REPUBLISH, SCHEMA_REPUBLISH_EXEMPT } from '../../domain/sync/schemaRepublish';
import { publishedColumns, SYNC_CATALOGUE } from '../../domain/sync/syncTables';
import type { SqlDriver } from '../driver';
import { openSqliteWasmDriver } from '../drivers/sqliteWasm';
import { migrate } from '../migrator';
import { migration0030SetTechniqueSides } from './0030_set_technique_sides';
import { migrations } from './index';

/**
 * MYO-0340 (BL-223, D-1051, D-1170) : migration 0030 (schéma 30), additive. Quatre colonnes nullables de `workout_set` publiées avec la
 * séance close : `technique` (myo, rest_pause), `technique_parent_id` (mini-série), `side_left` et `side_right` (gauche/droite). Un déclencheur
 * propre capture la correction des côtés d'une séance CLOSE (modèle de la 0027) ; une séance ouverte n'est jamais capturée. Données synthétiques.
 */
const DEV = '0f8fad5b-d9cb-469f-a165-70867728950e';
const AT = '2026-12-15T18:00:00.000Z';
const u = (n: number): string => `7a1b0c2d-0000-4000-8000-${String(n).padStart(12, '0')}`;
const h = (ms: number): string => `${String(ms).padStart(15, '0')}-0000-${DEV}`;
const BEFORE = 28;

const dbAt = async (version: number): Promise<SqlDriver> => {
  const db = await openSqliteWasmDriver();
  await migrate(db, migrations.filter((m) => m.version <= version));
  return db;
};
const workout = (db: SqlDriver, id: string, endedAt: string | null = null) =>
  db.execute("INSERT INTO workout (id, name, started_at, ended_at, source, notes, created_at, updated_at, device_id, hlc) VALUES (?, 'Séance', ?, ?, 'empty', '', ?, ?, ?, ?)", [id, AT, endedAt, AT, AT, DEV, h(1)]);
const wset = (db: SqlDriver, id: string, workoutId: string, position = 0) =>
  db.execute("INSERT INTO workout_set (id, workout_id, exercise_id, exercise_name, position, set_kind, reps, load_kg, done, created_at, updated_at, device_id, hlc) VALUES (?, ?, 'split-squat-dumbbell', 'Fente', ?, 'work', 8, 20, 1, ?, ?, ?, ?)", [
    id,
    workoutId,
    position,
    AT,
    AT,
    DEV,
    h(1),
  ]);
const outbox = async (db: SqlDriver): Promise<string[]> => (await db.select<{ field: string }>("SELECT field FROM sync_outbox WHERE table_name = 'workout_set' ORDER BY field")).map((r) => r.field);
const COLUMNS = ['technique', 'technique_parent_id', 'side_left', 'side_right'];

describe('migration 0030 : set_technique_sides (MYO-0340)', () => {
  it('registre : trentième migration (la 0031 suit, MAX-0340), version 30, nom set_technique_sides', () => {
    expect(migrations[29]).toBe(migration0030SetTechniqueSides);
    expect(migration0030SetTechniqueSides.version).toBe(30);
    expect(migration0030SetTechniqueSides.name).toBe('set_technique_sides');
  });

  it('additive : quatre colonnes ajoutées à workout_set, puis un seul déclencheur créé (aucun DROP, aucune table reconstruite)', () => {
    const [a, b, c, d, trigger, ...rest] = migration0030SetTechniqueSides.statements;
    for (const sql of [a, b, c, d]) expect(sql?.trim()).toMatch(/^ALTER TABLE workout_set ADD COLUMN /);
    expect(trigger?.trim()).toMatch(/^CREATE TRIGGER sync_workout_set_sides_au AFTER UPDATE OF side_left, side_right ON workout_set/);
    expect(rest).toEqual([]);
    for (const sql of migration0030SetTechniqueSides.statements) expect(sql).not.toMatch(/\bDROP\b|\bRENAME\b/i);
  });

  it(`depuis la version ${String(BEFORE)} : séries intactes, colonnes nouvelles nulles, sans valeur par défaut, rien mis en file`, async () => {
    const db = await dbAt(BEFORE);
    await workout(db, u(1), AT);
    await wset(db, u(11), u(1));
    await db.execute('DELETE FROM sync_outbox');
    const before = await db.select('SELECT id, reps, load_kg, set_kind, hlc FROM workout_set');
    await migrate(db, migrations);
    expect(await db.select('SELECT id, reps, load_kg, set_kind, hlc FROM workout_set')).toEqual(before);
    expect(await db.select('SELECT technique, technique_parent_id, side_left, side_right FROM workout_set')).toEqual([{ technique: null, technique_parent_id: null, side_left: null, side_right: null }]);
    expect(await db.select(`SELECT dflt_value FROM pragma_table_info('workout_set') WHERE name IN (${COLUMNS.map((c) => `'${c}'`).join(', ')})`)).toEqual(COLUMNS.map(() => ({ dflt_value: null })));
    expect(await db.select('SELECT 1 FROM sync_outbox')).toEqual([]);
    await db.close();
  });

  it('contraintes : technique myo ou rest_pause ; côtés entiers >= 1 ; parent seulement avec une technique', async () => {
    const db = await dbAt(30);
    await workout(db, u(1));
    await wset(db, u(11), u(1));
    await expect(db.execute("UPDATE workout_set SET technique = 'drop'")).rejects.toThrow();
    await expect(db.execute("UPDATE workout_set SET technique = 'myo'")).resolves.toBeDefined();
    await expect(db.execute("UPDATE workout_set SET technique = 'rest_pause', technique_parent_id = ?", [u(12)])).resolves.toBeDefined();
    await expect(db.execute('UPDATE workout_set SET technique = NULL, technique_parent_id = ?', [u(12)])).rejects.toThrow();
    await expect(db.execute('UPDATE workout_set SET side_left = 0, side_right = 8')).rejects.toThrow();
    await expect(db.execute('UPDATE workout_set SET side_left = 8.5, side_right = 8')).rejects.toThrow();
    await expect(db.execute('UPDATE workout_set SET technique = NULL, technique_parent_id = NULL, side_left = 10, side_right = 8')).resolves.toBeDefined();
    await db.close();
  });

  it('séance ouverte : rien capturé ; clôture : ligne entière ; correction des côtés d’une séance close : champ par champ', async () => {
    const db = await dbAt(30);
    await workout(db, u(1));
    await wset(db, u(11), u(1));
    await db.execute('DELETE FROM sync_outbox');
    await db.execute("UPDATE workout_set SET technique = 'myo', side_left = 10, side_right = 8, hlc = ? WHERE id = ?", [h(2), u(11)]);
    expect(await outbox(db)).toEqual([]);
    await db.execute('UPDATE workout SET ended_at = ?, hlc = ? WHERE id = ?', [AT, h(3), u(1)]);
    await db.execute('DELETE FROM sync_outbox');
    await db.execute('UPDATE workout_set SET side_left = 11, hlc = ? WHERE id = ?', [h(4), u(11)]);
    expect(await outbox(db)).toEqual(['side_left']);
    await db.execute('UPDATE workout_set SET side_right = 9, hlc = ? WHERE id = ?', [h(5), u(11)]);
    expect(await outbox(db)).toEqual(['side_left', 'side_right']);
    await db.close();
  });

  it('catalogue : quatre colonnes publiées, facultatives, masquées du journal des conflits ; workout_set hors republication au schéma 30', () => {
    const t = SYNC_CATALOGUE.table('workout_set');
    if (!t) throw new Error('workout_set');
    expect([...publishedColumns(t)]).toEqual(expect.arrayContaining(COLUMNS));
    expect(t.columns.find((c) => c.name === 'technique')).toMatchObject({ type: 'enum', nullable: true, values: ['myo', 'rest_pause'], conflictVisible: false });
    expect(t.columns.find((c) => c.name === 'technique_parent_id')).toMatchObject({ nullable: true, conflictVisible: false });
    expect(t.columns.find((c) => c.name === 'side_left')).toMatchObject({ type: 'int', nullable: true, conflictVisible: false });
    expect(t.columns.find((c) => c.name === 'side_right')).toMatchObject({ type: 'int', nullable: true, conflictVisible: false });
    expect(t.columns.find((c) => c.name === 'set_kind')).toMatchObject({ values: ['warmup', 'work', 'drop', 'partial', 'timed'] });
    // D-1173 (CI de #354) : une série créée par un appareil resté au schéma < 30 serait gardée de côté pour toujours chez l'appareil à jour
    // (exemption réservée à l'historique d'avant la 0.24.0) : elle est republiée entière, une fois, après la migration de son appareil.
    expect(SCHEMA_REPUBLISH[30]).toEqual(['workout_set']);
    expect(SCHEMA_REPUBLISH_EXEMPT[30]).toBeUndefined();
  });
});
