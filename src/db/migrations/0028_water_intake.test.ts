import { describe, expect, it } from 'vitest';
import type { SqlDriver } from '../driver';
import { openSqliteWasmDriver } from '../drivers/sqliteWasm';
import { migrate } from '../migrator';
import { CAPTURE_TABLES_V28, migration0028WaterIntake } from './0028_water_intake';
import { migrations } from './index';

/**
 * EAU-0330 (BL-208, D-1026, D-1095) : migration 0028 (schéma 28) — `water_intake`, verres d'eau, table PUBLIÉE écrite par les deux appareils,
 * identifiant UUID. Table NEUVE ; AUCUNE table existante n'est modifiée ; aucune donnée migrée. Données synthétiques.
 */
const DEV = '0f8fad5b-d9cb-469f-a165-70867728950e';
const h = (ms: number): string => `${String(ms).padStart(15, '0')}-0000-${DEV}`;
const AT = '2026-12-15T08:00:00.000Z';
const BASE = 28;
const U = '20000000-0000-4000-8000-000000000001';

type Row = Record<string, string | number | null>;
const glass = (over: Row = {}): Row => ({ id: U, date: '2026-12-15', time: '09:30', ml: 250, created_at: AT, updated_at: AT, device_id: DEV, hlc: h(1), ...over });
const insert = (db: SqlDriver, row: Row): Promise<unknown> => {
  const cols = Object.keys(row);
  return db.execute(`INSERT INTO water_intake (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c] ?? null));
};
const outbox = (db: SqlDriver) => db.select<{ table_name: string; row_id: string; field: string }>('SELECT table_name, row_id, field FROM sync_outbox ORDER BY seq');
const fresh = async (): Promise<SqlDriver> => {
  const db = await openSqliteWasmDriver();
  await migrate(db, migrations.slice(0, BASE));
  return db;
};

describe('migration 0028 : verres d’eau publiés (EAU-0330, schéma 28)', () => {
  it('registre : 0001 à 0028 ; version 28, nom water_intake', () => {
    expect(migrations.slice(0, 28).map((m) => m.version)).toEqual(Array.from({ length: 28 }, (_, i) => i + 1));
    expect(migrations[27]).toBe(migration0028WaterIntake);
    expect(migration0028WaterIntake.name).toBe('water_intake');
  });

  it('base 0027 → 0028 : nouveaux objets seulement (table et ses deux déclencheurs), vide, rien mis en file, AUCUN objet existant modifié', async () => {
    const db = await openSqliteWasmDriver();
    await migrate(db, migrations.slice(0, BASE - 1));
    await db.execute('DELETE FROM sync_outbox');
    const before = await db.select<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name");
    await migrate(db, migrations.slice(0, BASE));
    const after = await db.select<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name");
    const beforeNames = new Set(before.map((r) => r.name));
    for (const row of before) expect(after.find((r) => r.name === row.name), row.name).toEqual(row);
    expect(after.filter((r) => !beforeNames.has(r.name)).map((r) => r.name).sort()).toEqual(['sync_water_intake_ai', 'sync_water_intake_au', 'water_intake']);
    expect(await db.select('SELECT * FROM water_intake')).toEqual([]);
    expect(await outbox(db)).toEqual([]);
    await db.close();
  });

  it('copie figée des colonnes capturées : date, time, ml, created_at, deleted_at', () => {
    expect(CAPTURE_TABLES_V28[0]).toEqual(['water_intake', ['date', 'time', 'ml', 'created_at', 'deleted_at']]);
  });

  it('CHECK : date locale, heure HH:mm, millilitres entiers de 1 à 5 000', async () => {
    const db = await fresh();
    await insert(db, glass());
    await insert(db, glass({ id: '20000000-0000-4000-8000-000000000002', time: '00:00', ml: 1 }));
    await insert(db, glass({ id: '20000000-0000-4000-8000-000000000003', time: '23:59', ml: 5000 }));
    const bad: Row[] = [
      glass({ id: '20000000-0000-4000-8000-000000000004', ml: 0 }),
      glass({ id: '20000000-0000-4000-8000-000000000005', ml: -250 }),
      glass({ id: '20000000-0000-4000-8000-000000000006', ml: 5001 }),
      glass({ id: '20000000-0000-4000-8000-000000000007', ml: 250.5 }),
      glass({ id: '20000000-0000-4000-8000-000000000008', ml: null }),
      glass({ id: '20000000-0000-4000-8000-000000000009', date: '15/12/2026' }),
      glass({ id: '20000000-0000-4000-8000-00000000000a', time: '24:00' }),
      glass({ id: '20000000-0000-4000-8000-00000000000b', time: '9h30' }),
      glass({ id: '20000000-0000-4000-8000-00000000000c', created_at: null }),
    ];
    for (const row of bad) await expect(insert(db, row), JSON.stringify(row)).rejects.toThrow();
    expect(await db.select('SELECT COUNT(*) AS n FROM water_intake')).toEqual([{ n: 3 }]);
    await db.close();
  });

  it('capture : insertion = ligne entière ; annulation = champ deleted_at ; rétablissement = « + » ; garde : rien', async () => {
    const db = await fresh();
    await insert(db, glass());
    expect(await outbox(db)).toEqual([{ table_name: 'water_intake', row_id: U, field: '*' }]);
    await db.execute('DELETE FROM sync_outbox');
    await db.execute('UPDATE water_intake SET deleted_at = ?, updated_at = ?, hlc = ? WHERE id = ?', [AT, AT, h(2), U]);
    expect(await outbox(db)).toEqual([{ table_name: 'water_intake', row_id: U, field: 'deleted_at' }]);
    await db.execute('DELETE FROM sync_outbox');
    await db.execute('UPDATE water_intake SET deleted_at = NULL, updated_at = ?, hlc = ? WHERE id = ?', [AT, h(3), U]);
    expect((await outbox(db)).map((r) => r.field).sort()).toEqual(['+', 'deleted_at']);
    await db.execute('DELETE FROM sync_outbox');
    await db.execute('INSERT OR IGNORE INTO sync_guard (id) VALUES (1)');
    await insert(db, glass({ id: '20000000-0000-4000-8000-000000000002' }));
    await db.execute('DELETE FROM sync_guard');
    expect(await outbox(db)).toEqual([]);
    await db.close();
  });
});
