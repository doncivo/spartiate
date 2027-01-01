import { describe, expect, it } from 'vitest';
import { SCHEMA_REPUBLISH } from '../../domain/sync/schemaRepublish';
import { publishedColumns, SYNC_CATALOGUE } from '../../domain/sync/syncTables';
import type { SqlDriver } from '../driver';
import { openSqliteWasmDriver } from '../drivers/sqliteWasm';
import { migrate } from '../migrator';
import { migration0031MaxEffort } from './0031_max_effort';
import { migrations } from './index';

/**
 * MAX-0340 (BL-225, D-1245, D-1248, D-1250) : migration 0031 (schéma 31), additive. Refus publié sur le cycle, séance marquée (publiée avec la
 * séance close), repère du 1RM publié sur le profil de progression. Données synthétiques.
 */
const DEV = '0f8fad5b-d9cb-469f-a165-70867728950e';
const AT = '2026-12-15T18:00:00.000Z';
const u = (n: number): string => `7a1b0c2d-0000-4000-8000-${String(n).padStart(12, '0')}`;
const h = (ms: number): string => `${String(ms).padStart(15, '0')}-0000-${DEV}`;

const dbAt = async (version: number): Promise<SqlDriver> => {
  const db = await openSqliteWasmDriver();
  await migrate(db, migrations.filter((m) => m.version <= version));
  return db;
};
const mesocycle = (db: SqlDriver, id: string) =>
  db.execute(
    "INSERT INTO mesocycle (id, routine_id, start_date, weeks, unlimited, deload_week, block_origin_week, block_origin_index, rotation_index, pauses, status, outcome, ended_on, created_at, updated_at, device_id, hlc) VALUES (?, ?, '2026-11-02', 5, 0, NULL, 1, 0, 0, '[]', 'active', NULL, NULL, ?, ?, ?, ?)",
    [id, u(90), AT, AT, DEV, h(1)],
  );
const workout = (db: SqlDriver, id: string, endedAt: string | null = null) =>
  db.execute("INSERT INTO workout (id, name, started_at, ended_at, source, notes, created_at, updated_at, device_id, hlc) VALUES (?, 'Séance', ?, ?, 'empty', '', ?, ?, ?, ?)", [id, AT, endedAt, AT, AT, DEV, h(1)]);
const profile = (db: SqlDriver, exerciseId: string) =>
  db.execute('INSERT INTO progression_profile (id, exercise_id, engine_version, created_at, updated_at, device_id, hlc) VALUES (?, ?, 1, ?, ?, ?, ?)', [`progression|${exerciseId}`, exerciseId, AT, AT, DEV, h(1)]);
const outbox = async (db: SqlDriver, table: string): Promise<string[]> => (await db.select<{ field: string }>('SELECT field FROM sync_outbox WHERE table_name = ? ORDER BY field', [table])).map((r) => r.field);

describe('migration 0031 : max_effort (MAX-0340)', () => {
  it('registre : dernière entrée, version 31, nom max_effort ; versions strictement croissantes', () => {
    expect(migrations.at(-1)).toBe(migration0031MaxEffort);
    expect(migration0031MaxEffort.version).toBe(31);
    expect(migration0031MaxEffort.name).toBe('max_effort');
    const versions = migrations.map((m) => m.version);
    expect(versions.every((v, i) => i === 0 || v > (versions[i - 1] as number))).toBe(true);
  });

  it('additive : colonnes ajoutées et déclencheurs propres seulement (aucune table recréée, aucune contrainte existante élargie)', () => {
    for (const sql of migration0031MaxEffort.statements) expect(sql.trim()).toMatch(/^(ALTER TABLE (mesocycle|workout|progression_profile) ADD COLUMN |CREATE TRIGGER sync_)/);
  });

  it('depuis la version 28 : lignes intactes, colonnes nulles, rien de mis en file', async () => {
    const db = await dbAt(28);
    await mesocycle(db, u(1));
    await workout(db, u(2), AT);
    await profile(db, 'squat-barbell');
    await db.execute('DELETE FROM sync_outbox');
    await migrate(db, migrations);
    expect(await db.select('SELECT max_effort_ignored_block FROM mesocycle')).toEqual([{ max_effort_ignored_block: null }]);
    expect(await db.select('SELECT max_effort, max_effort_exercises FROM workout')).toEqual([{ max_effort: null, max_effort_exercises: null }]);
    expect(await db.select('SELECT max_effort_1rm_kg, max_effort_workout_id FROM progression_profile')).toEqual([{ max_effort_1rm_kg: null, max_effort_workout_id: null }]);
    expect(await db.select('SELECT 1 FROM sync_outbox')).toEqual([]);
    expect(await db.select('SELECT version FROM schema_migrations WHERE version = 31')).toEqual([{ version: 31 }]);
    await db.close();
  });

  it('contraintes ; aucune valeur par défaut', async () => {
    const db = await dbAt(31);
    await mesocycle(db, u(1));
    await workout(db, u(2));
    await profile(db, 'squat-barbell');
    for (const [table, cols] of [
      ['mesocycle', ['max_effort_ignored_block']],
      ['workout', ['max_effort', 'max_effort_exercises']],
      ['progression_profile', ['max_effort_1rm_kg', 'max_effort_workout_id']],
    ] as const) {
      const rows = await db.select<{ dflt_value: string | null }>(`SELECT dflt_value FROM pragma_table_info('${table}') WHERE name IN (${cols.map((c) => `'${c}'`).join(', ')})`);
      expect(rows).toEqual(cols.map(() => ({ dflt_value: null })));
    }
    await expect(db.execute('UPDATE mesocycle SET max_effort_ignored_block = -1')).rejects.toThrow();
    await expect(db.execute('UPDATE mesocycle SET max_effort_ignored_block = 1.5')).rejects.toThrow();
    await expect(db.execute('UPDATE mesocycle SET max_effort_ignored_block = 0')).resolves.toBeDefined();
    await expect(db.execute('UPDATE workout SET max_effort = 2')).rejects.toThrow();
    await expect(db.execute('UPDATE workout SET max_effort = 1')).resolves.toBeDefined();
    // D-1435 : liste des exercices prévus, bornée ; le contenu est validé à l'écriture par le dépôt, un texte illisible reste lisible comme « inconnu ».
    await expect(db.execute("UPDATE workout SET max_effort_exercises = ''")).rejects.toThrow();
    await expect(db.execute('UPDATE workout SET max_effort_exercises = ?', [`["${'x'.repeat(4093)}"]`])).rejects.toThrow();
    await expect(db.execute('UPDATE workout SET max_effort_exercises = ?', ['["squat-barbell"]'])).resolves.toBeDefined();
    await expect(db.execute('UPDATE progression_profile SET max_effort_1rm_kg = 0')).rejects.toThrow();
    await expect(db.execute("UPDATE progression_profile SET max_effort_workout_id = ''")).rejects.toThrow();
    await expect(db.execute('UPDATE progression_profile SET max_effort_1rm_kg = 102.5, max_effort_workout_id = ?', [u(2)])).resolves.toBeDefined();
    await db.close();
  });

  it('captures : refus et repère partent champ par champ ; séance marquée : jamais avant la clôture, puis la ligne entière', async () => {
    const db = await dbAt(31);
    await mesocycle(db, u(1));
    await workout(db, u(2));
    await profile(db, 'squat-barbell');
    await db.execute('DELETE FROM sync_outbox');
    await db.execute('UPDATE mesocycle SET max_effort_ignored_block = 0, hlc = ?', [h(2)]);
    expect(await outbox(db, 'mesocycle')).toEqual(['max_effort_ignored_block']);
    await db.execute('UPDATE progression_profile SET max_effort_1rm_kg = 102, max_effort_workout_id = ?, hlc = ?', [u(2), h(3)]);
    expect(await outbox(db, 'progression_profile')).toEqual(['max_effort_1rm_kg', 'max_effort_workout_id']);
    await db.execute('UPDATE workout SET max_effort = 1, max_effort_exercises = ?, hlc = ? WHERE id = ?', ['["squat-barbell"]', h(4), u(2)]);
    expect(await outbox(db, 'workout')).toEqual([]);
    await db.execute('UPDATE workout SET ended_at = ?, hlc = ? WHERE id = ?', [AT, h(5), u(2)]);
    expect(await outbox(db, 'workout')).toEqual(['*']);
    await db.close();
  });

  it('catalogue : cinq colonnes publiées, facultatives, masquées ; tables republiées au schéma 31', () => {
    const col = (table: string, name: string) => SYNC_CATALOGUE.table(table)?.columns.find((c) => c.name === name);
    for (const [table, name] of [
      ['mesocycle', 'max_effort_ignored_block'],
      ['workout', 'max_effort'],
      ['workout', 'max_effort_exercises'],
      ['progression_profile', 'max_effort_1rm_kg'],
      ['progression_profile', 'max_effort_workout_id'],
    ] as const) {
      const t = SYNC_CATALOGUE.table(table);
      if (!t) throw new Error(table);
      expect([...publishedColumns(t)]).toContain(name);
      expect(col(table, name)).toMatchObject({ nullable: true, conflictVisible: false });
    }
    expect(col('workout', 'max_effort')).toMatchObject({ type: 'int', values: [0, 1] });
    expect(col('workout', 'max_effort_exercises')).toMatchObject({ type: 'text', max: 4096 });
    expect(SCHEMA_REPUBLISH[31]).toEqual(['mesocycle', 'workout', 'progression_profile']);
  });
});
