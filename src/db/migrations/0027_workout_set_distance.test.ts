import { describe, expect, it } from 'vitest';
import type { SqlDriver } from '../driver';
import { openSqliteWasmDriver } from '../drivers/sqliteWasm';
import { migrate } from '../migrator';
import { migration0027WorkoutSetDistance } from './0027_workout_set_distance';
import { migrations } from './index';

/**
 * MOTEUR-0311 (BL-112, Q-56 A, D-989) : migration 0027 (schéma 27), aucune colonne : un déclencheur PROPRE pour `workout_set.distance_m`
 * (colonne de la 0023, publiée avec la séance close, jusqu'ici sans déclencheur) : la correction d'une distance d'une séance CLOSE part champ
 * par champ, comme `corrected_from` (garde de la séance close de la 0023) ; une séance ouverte n'est toujours pas capturée. Données synthétiques.
 */
const DEV = '0f8fad5b-d9cb-469f-a165-70867728950e';
const AT = '2026-11-29T18:00:00.000Z';
const u = (n: number): string => `7a1b0c2d-0000-4000-8000-${String(n).padStart(12, '0')}`;
const h = (ms: number): string => `${String(ms).padStart(15, '0')}-0000-${DEV}`;

const dbAt = async (version: number): Promise<SqlDriver> => {
  const db = await openSqliteWasmDriver();
  await migrate(db, migrations.filter((m) => m.version <= version));
  return db;
};
const workout = (db: SqlDriver, id: string) =>
  db.execute("INSERT INTO workout (id, name, started_at, source, notes, created_at, updated_at, device_id, hlc) VALUES (?, 'Séance', ?, 'empty', '', ?, ?, ?, ?)", [id, AT, AT, AT, DEV, h(1)]);
const wset = (db: SqlDriver, id: string, workoutId: string) =>
  db.execute("INSERT INTO workout_set (id, workout_id, exercise_id, exercise_name, position, set_kind, distance_m, created_at, updated_at, device_id, hlc) VALUES (?, ?, 'farmer-carry', 'Marche du fermier', 0, 'work', 20, ?, ?, ?, ?)", [
    id,
    workoutId,
    AT,
    AT,
    DEV,
    h(1),
  ]);
const outbox = async (db: SqlDriver): Promise<string[]> => (await db.select<{ field: string }>("SELECT field FROM sync_outbox WHERE table_name = 'workout_set' ORDER BY field")).map((r) => r.field);

describe('migration 0027 : workout_set_distance (MOTEUR-0311)', () => {
  it('registre : 0001 à 0027 ; version 27, nom workout_set_distance', () => {
    expect(migrations.slice(0, 27).map((m) => m.version)).toEqual(Array.from({ length: 27 }, (_, i) => i + 1));
    expect(migrations[26]).toBe(migration0027WorkoutSetDistance);
    expect(migration0027WorkoutSetDistance.name).toBe('workout_set_distance');
  });

  it('BL-097 : un déclencheur propre, rien d’autre (aucune colonne, aucune donnée)', () => {
    const [trigger, ...rest] = migration0027WorkoutSetDistance.statements;
    expect(trigger?.trim()).toMatch(/^CREATE TRIGGER sync_workout_set_distance_au AFTER UPDATE OF distance_m ON workout_set/);
    expect(rest).toEqual([]);
  });

  it('depuis la version 26 : séries intactes, rien de mis en file', async () => {
    const db = await dbAt(26);
    await workout(db, u(1));
    await wset(db, u(2), u(1));
    await db.execute('UPDATE workout SET ended_at = ?, hlc = ? WHERE id = ?', [AT, h(2), u(1)]);
    await db.execute('DELETE FROM sync_outbox');
    const before = await db.select<Record<string, unknown>>('SELECT * FROM workout_set');
    await migrate(db, migrations);
    // MYO-0340 : la 0030 ajoute des colonnes nulles (vérifiées par son test) ; les colonnes d'avant restent intactes.
    const keys = Object.keys(before[0] ?? {});
    expect((await db.select<Record<string, unknown>>('SELECT * FROM workout_set')).map((r) => Object.fromEntries(keys.map((k) => [k, r[k]])))).toEqual(before);
    expect(await db.select('SELECT 1 FROM sync_outbox')).toEqual([]);
    expect(await db.select('SELECT version FROM schema_migrations WHERE version = 27')).toEqual([{ version: 27 }]);
    await db.close();
  });

  it('séance CLOSE : distance corrigée capturée champ par champ (une entrée, une horloge) ; garde de synchro : rien', async () => {
    const db = await dbAt(27);
    await workout(db, u(1));
    await wset(db, u(2), u(1));
    await db.execute('UPDATE workout SET ended_at = ?, hlc = ? WHERE id = ?', [AT, h(2), u(1)]);
    await db.execute('DELETE FROM sync_outbox');
    await db.execute('DELETE FROM sync_field_clock');
    await db.execute('UPDATE workout_set SET distance_m = ?, updated_at = ?, hlc = ? WHERE id = ?', [1200, AT, h(5), u(2)]);
    expect(await outbox(db)).toEqual(['distance_m']);
    expect(await db.select("SELECT hlc, base_hlc FROM sync_field_clock WHERE table_name = 'workout_set' AND field = 'distance_m'")).toEqual([{ hlc: h(5), base_hlc: h(1) }]);
    // Même valeur réécrite : rien de plus.
    await db.execute('DELETE FROM sync_outbox');
    await db.execute('UPDATE workout_set SET distance_m = ?, hlc = ? WHERE id = ?', [1200, h(6), u(2)]);
    expect(await outbox(db)).not.toContain('distance_m');
    await db.execute('DELETE FROM sync_outbox');
    await db.execute('INSERT INTO sync_guard (id) VALUES (1)');
    await db.execute('UPDATE workout_set SET distance_m = NULL, hlc = ? WHERE id = ?', [h(7), u(2)]);
    expect(await outbox(db)).toEqual([]);
    await db.close();
  });

  it('séance OUVERTE : distance changée, rien n’est capturé (la clôture publie la ligne entière)', async () => {
    const db = await dbAt(27);
    await workout(db, u(1));
    await wset(db, u(2), u(1));
    await db.execute('UPDATE workout_set SET distance_m = 25, hlc = ? WHERE id = ?', [h(3), u(2)]);
    expect(await outbox(db)).toEqual([]);
    expect(await db.select("SELECT 1 FROM sync_field_clock WHERE table_name = 'workout_set'")).toEqual([]);
    await db.close();
  });
});
