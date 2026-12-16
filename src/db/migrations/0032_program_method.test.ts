import { describe, expect, it } from 'vitest';
import type { SqlDriver } from '../driver';
import { openSqliteWasmDriver } from '../drivers/sqliteWasm';
import { migrate } from '../migrator';
import { CAPTURE_TABLES_V32, migration0032ProgramMethod } from './0032_program_method';
import { migrations } from './index';

/**
 * PROG-0341 (ADR 0021, Q-88 A) : migration 0032 (schéma 32) — méthode des programmes connus sur `routine` et `routine_exercise` (colonnes publiées,
 * déclencheurs propres), table publiée `program_method_state` (identifiant naturel). Strictement additive : aucun objet existant modifié, lignes
 * existantes inchangées. Données synthétiques.
 */
const DEV = '0f8fad5b-d9cb-469f-a165-70867728950e';
const h = (ms: number): string => `${String(ms).padStart(15, '0')}-0000-${DEV}`;
const AT = '2026-12-16T08:00:00.000Z';
const R = '30000000-0000-4000-8000-000000000001';
const D = '30000000-0000-4000-8000-000000000002';
const L = '30000000-0000-4000-8000-000000000003';
const before32 = (): typeof migrations => migrations.filter((m) => m.version < 32);
const outbox = (db: SqlDriver) => db.select<{ table_name: string; row_id: string; field: string }>('SELECT table_name, row_id, field FROM sync_outbox ORDER BY seq');

async function withRoutine(db: SqlDriver): Promise<void> {
  await db.execute('INSERT INTO routine (id, name, mode, created_at, updated_at, device_id, hlc) VALUES (?, ?, ?, ?, ?, ?, ?)', [R, '5/3/1', 'programme', AT, AT, DEV, h(1)]);
  await db.execute('INSERT INTO routine_day (id, routine_id, name, day_order, created_at, updated_at, device_id, hlc) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [D, R, 'Jour 1', 1, AT, AT, DEV, h(2)]);
  await db.execute(
    'INSERT INTO routine_exercise (id, routine_day_id, exercise_id, exercise_name, sets, rep_min, rep_max, rir, rest_sec, position, created_at, updated_at, device_id, hlc) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [L, D, 'squat-barbell', 'Squat', 3, 5, 5, null, 180, 0, AT, AT, DEV, h(3)],
  );
}

describe('migration 0032 : méthode des programmes connus (PROG-0341, schéma 32)', () => {
  it('registre : version 32, nom program_method, dernière migration', () => {
    expect(migrations.at(-1)).toBe(migration0032ProgramMethod);
    expect(migration0032ProgramMethod.version).toBe(32);
    expect(migration0032ProgramMethod.name).toBe('program_method');
  });

  it('base antérieure → 32 : objets nouveaux seulement ; objets existants identiques hors colonnes ajoutées ; lignes existantes inchangées, rien mis en file', async () => {
    const db = await openSqliteWasmDriver();
    await migrate(db, before32());
    await withRoutine(db);
    const rowsBefore = await db.select('SELECT id, name, mode FROM routine');
    await db.execute('DELETE FROM sync_outbox');
    const before = await db.select<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name");
    await migrate(db, migrations);
    const after = await db.select<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name");
    const names = new Set(before.map((r) => r.name));
    for (const row of before) if (row.name !== 'routine' && row.name !== 'routine_exercise') expect(after.find((r) => r.name === row.name), row.name).toEqual(row);
    expect(after.filter((r) => !names.has(r.name)).map((r) => r.name).sort()).toEqual([
      'program_method_state',
      'program_method_state_routine',
      'sync_program_method_state_ai',
      'sync_program_method_state_au',
      'sync_routine_exercise_method_au',
      'sync_routine_method_au',
    ]);
    expect(await db.select('SELECT id, name, mode FROM routine')).toEqual(rowsBefore);
    expect(await db.select('SELECT progression_method FROM routine')).toEqual([{ progression_method: null }]);
    expect(await db.select('SELECT method_prescription FROM routine_exercise')).toEqual([{ method_prescription: null }]);
    expect(await outbox(db)).toEqual([]);
    await db.close();
  });

  it('copie figée des colonnes capturées : l’état est UN champ JSON (relecture de la #362, point 5)', () => {
    expect(CAPTURE_TABLES_V32[0][0]).toBe('program_method_state');
    expect(CAPTURE_TABLES_V32[0][1]).toEqual(['routine_id', 'exercise_id', 'slot', 'state', 'created_at', 'deleted_at']);
  });

  it('écriture des colonnes ajoutées : capturée champ par champ (déclencheurs propres)', async () => {
    const db = await openSqliteWasmDriver();
    await migrate(db, migrations);
    await withRoutine(db);
    await db.execute('DELETE FROM sync_outbox');
    await db.execute('UPDATE routine SET progression_method = ?, hlc = ? WHERE id = ?', ['wendler-531', h(10), R]);
    await db.execute('UPDATE routine_exercise SET method_prescription = ?, hlc = ? WHERE id = ?', ['{"v":1}', h(11), L]);
    expect(await outbox(db)).toEqual([
      { table_name: 'routine', row_id: R, field: 'progression_method' },
      { table_name: 'routine_exercise', row_id: L, field: 'method_prescription' },
    ]);
    await db.close();
  });

  it('état : insertion publiée en ligne entière, mise à jour publiée en un seul champ `state` ; CHECK de longueur', async () => {
    const db = await openSqliteWasmDriver();
    await migrate(db, migrations);
    await withRoutine(db);
    await db.execute('DELETE FROM sync_outbox');
    const id = `${R}|tm|squat-barbell`;
    await db.execute('INSERT INTO program_method_state (id, routine_id, exercise_id, slot, state, created_at, updated_at, device_id, hlc) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [id, R, 'squat-barbell', 'tm', '{"v":1}', AT, AT, DEV, h(20)]);
    await db.execute("UPDATE program_method_state SET state = '{\"v\":1,\"weeksDone\":1}', hlc = ? WHERE id = ?", [h(21), id]);
    expect(await outbox(db)).toEqual([
      { table_name: 'program_method_state', row_id: id, field: '*' },
      { table_name: 'program_method_state', row_id: id, field: 'state' },
    ]);
    const bad = (sql: string) => expect(db.execute(sql, [id])).rejects.toThrow();
    await bad("UPDATE program_method_state SET state = '' WHERE id = ?");
    await bad(`UPDATE program_method_state SET state = '${'x'.repeat(2001)}' WHERE id = ?`);
    await bad('UPDATE program_method_state SET state = NULL WHERE id = ?');
    await db.close();
  });
});
