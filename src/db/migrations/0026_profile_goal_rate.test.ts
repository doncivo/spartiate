import { describe, expect, it } from 'vitest';
import { SCHEMA_REPUBLISH } from '../../domain/sync/schemaRepublish';
import { publishedColumns, SYNC_CATALOGUE } from '../../domain/sync/syncTables';
import type { SqlDriver } from '../driver';
import { openSqliteWasmDriver } from '../drivers/sqliteWasm';
import { migrate } from '../migrator';
import { migration0026ProfileGoalRate } from './0026_profile_goal_rate';
import { migrations } from './index';

/**
 * RECUP-0311 (CP-7 B, D-951, D-691) : migration 0026 (schéma 26), additive : `profile.goal_rate_kg` (rythme de perte ou de prise, kg par semaine, nul =
 * aucun rythme choisi), PUBLIÉE avec le profil ; une modification est capturée par un déclencheur PROPRE (modèle de la 0025) ; aucune valeur par défaut
 * SQL (garde FIX-A009b). Aucune donnée migrée en SQL : la reprise du rythme local se fait une fois par le dépôt. Données synthétiques.
 */
const DEV = '0f8fad5b-d9cb-469f-a165-70867728950e';
const AT = '2026-11-29T18:00:00.000Z';
const ID = 'profile|singleton';
const h = (ms: number): string => `${String(ms).padStart(15, '0')}-0000-${DEV}`;

const dbAt = async (version: number): Promise<SqlDriver> => {
  const db = await openSqliteWasmDriver();
  await migrate(db, migrations.filter((m) => m.version <= version));
  return db;
};
const profile = (db: SqlDriver) => db.execute("INSERT INTO profile (id, goal, created_at, updated_at, device_id, hlc) VALUES (?, 'loss', ?, ?, ?, ?)", [ID, AT, AT, DEV, h(1)]);
const outbox = async (db: SqlDriver): Promise<string[]> => (await db.select<{ field: string }>("SELECT field FROM sync_outbox WHERE table_name = 'profile' ORDER BY field")).map((r) => r.field);

describe('migration 0026 : profile_goal_rate (RECUP-0311)', () => {
  it('registre : 0001 à 0026 ; version 26, nom profile_goal_rate', () => {
    expect(migrations.slice(0, 26).map((m) => m.version)).toEqual(Array.from({ length: 26 }, (_, i) => i + 1));
    expect(migrations[25]).toBe(migration0026ProfileGoalRate);
    expect(migration0026ProfileGoalRate.name).toBe('profile_goal_rate');
  });

  it('une colonne ajoutée et un déclencheur propre, rien d’autre (aucune donnée migrée en SQL)', () => {
    const [column, trigger, ...rest] = migration0026ProfileGoalRate.statements;
    expect(column?.trim()).toMatch(/^ALTER TABLE profile ADD COLUMN goal_rate_kg REAL /);
    expect(trigger?.trim()).toMatch(/^CREATE TRIGGER sync_profile_goal_rate_au AFTER UPDATE OF goal_rate_kg, goal ON profile/);
    expect(rest).toEqual([]);
  });

  it('depuis la version 25 : profil intact, rythme nul, rien de mis en file', async () => {
    const db = await dbAt(25);
    await profile(db);
    await db.execute('DELETE FROM sync_outbox');
    const before = await db.select('SELECT id, goal, hlc FROM profile');
    await migrate(db, migrations);
    expect(await db.select('SELECT id, goal, hlc FROM profile')).toEqual(before);
    expect(await db.select('SELECT goal_rate_kg FROM profile')).toEqual([{ goal_rate_kg: null }]);
    expect(await db.select('SELECT 1 FROM sync_outbox')).toEqual([]);
    expect(await db.select('SELECT version FROM schema_migrations WHERE version = 26')).toEqual([{ version: 26 }]);
    await db.close();
  });

  it('contraintes : nul, ou ]0, 1] kg par semaine ; aucune valeur par défaut', async () => {
    const db = await dbAt(26);
    await profile(db);
    expect(await db.select("SELECT dflt_value FROM pragma_table_info('profile') WHERE name = 'goal_rate_kg'")).toEqual([{ dflt_value: null }]);
    for (const bad of [0, -0.25, 1.05]) await expect(db.execute('UPDATE profile SET goal_rate_kg = ?', [bad])).rejects.toThrow();
    for (const ok of [0.25, 1, null]) await expect(db.execute('UPDATE profile SET goal_rate_kg = ?', [ok])).resolves.toBeDefined();
    await db.close();
  });

  it('création : la ligne entière part (« * ») ; modification du rythme : capturée champ par champ, rien sans changement', async () => {
    const db = await dbAt(26);
    await profile(db);
    expect(await outbox(db)).toEqual(['*']);
    await db.execute('DELETE FROM sync_outbox');
    await db.execute('UPDATE profile SET goal_rate_kg = 0.5, hlc = ? WHERE id = ?', [h(2), ID]);
    expect(await outbox(db)).toEqual(['goal_rate_kg']);
    await db.execute('DELETE FROM sync_outbox');
    await db.execute('UPDATE profile SET goal_rate_kg = 0.5, hlc = ? WHERE id = ?', [h(3), ID]);
    expect(await outbox(db)).toEqual([]);
    await db.close();
  });

  it('changement d’objectif : goal_rate_kg est capturé aussi sans changement de sa valeur (une écriture, NULL publié) ; le déclencheur général ne le capture pas en double', async () => {
    const db = await dbAt(26);
    await profile(db);
    await db.execute('DELETE FROM sync_outbox');
    await db.execute("UPDATE profile SET goal = 'gain', hlc = ? WHERE id = ?", [h(2), ID]);
    expect(await outbox(db)).toEqual(['goal', 'goal_rate_kg']);
    expect(await db.select("SELECT hlc FROM sync_field_clock WHERE table_name = 'profile' AND field = 'goal_rate_kg'")).toEqual([{ hlc: h(2) }]);
    await db.execute('DELETE FROM sync_outbox');
    await db.execute('UPDATE profile SET height_cm = 180, hlc = ? WHERE id = ?', [h(3), ID]);
    expect(await outbox(db)).toEqual(['height_cm']);
    await db.close();
  });

  it('catalogue : goal_rate_kg (réel) publié, facultatif ; profile republié au schéma 26', () => {
    const t = SYNC_CATALOGUE.table('profile');
    if (!t) throw new Error('profile');
    expect([...publishedColumns(t)]).toEqual(expect.arrayContaining(['goal_rate_kg']));
    expect(t.columns.find((c) => c.name === 'goal_rate_kg')).toMatchObject({ type: 'real', nullable: true });
    expect(SCHEMA_REPUBLISH[26]).toEqual(['profile']);
  });
});
