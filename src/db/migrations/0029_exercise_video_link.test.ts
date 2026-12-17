import { describe, expect, it } from 'vitest';
import type { SqlDriver } from '../driver';
import { openSqliteWasmDriver } from '../drivers/sqliteWasm';
import { migrate } from '../migrator';
import { CAPTURE_TABLES_V29, migration0029ExerciseVideoLink } from './0029_exercise_video_link';
import { migrations } from './index';

/**
 * VIDEO-0340 (BL-222, D-1195, D-1198) : migration 0029 (schéma 29) — `exercise_video_link`, lien vidéo choisi par Ali pour un exercice (du contenu ou
 * personnel), table PUBLIÉE écrite par les deux appareils, identifiant naturel `video|<exercice>`. Table NEUVE ; AUCUNE table existante n'est modifiée ;
 * aucune donnée migrée. Données synthétiques.
 */
const DEV = '0f8fad5b-d9cb-469f-a165-70867728950e';
const h = (ms: number): string => `${String(ms).padStart(15, '0')}-0000-${DEV}`;
const AT = '2026-12-15T08:00:00.000Z';
const BASE = 29;
const ID = 'video|bench-press-barbell';

type Row = Record<string, string | number | null>;
const link = (over: Row = {}): Row => ({ id: ID, exercise_id: 'bench-press-barbell', url: 'https://youtu.be/abc', created_at: AT, updated_at: AT, device_id: DEV, hlc: h(1), ...over });
const insert = (db: SqlDriver, row: Row): Promise<unknown> => {
  const cols = Object.keys(row);
  return db.execute(`INSERT INTO exercise_video_link (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c] ?? null));
};
const outbox = (db: SqlDriver) => db.select<{ table_name: string; row_id: string; field: string }>('SELECT table_name, row_id, field FROM sync_outbox ORDER BY seq');
const fresh = async (): Promise<SqlDriver> => {
  const db = await openSqliteWasmDriver();
  await migrate(db, migrations.slice(0, BASE));
  return db;
};

describe('migration 0029 : liens vidéo publiés (VIDEO-0340, schéma 29)', () => {
  it('registre : 0001 à 0029 ; version 29, nom exercise_video_link', () => {
    expect(migrations.slice(0, 29).map((m) => m.version)).toEqual(Array.from({ length: 29 }, (_, i) => i + 1));
    expect(migrations[28]).toBe(migration0029ExerciseVideoLink);
    expect(migration0029ExerciseVideoLink.name).toBe('exercise_video_link');
  });

  it('base 0028 → 0029 : nouveaux objets seulement (table et ses deux déclencheurs), vide, rien mis en file, AUCUN objet existant modifié', async () => {
    const db = await openSqliteWasmDriver();
    await migrate(db, migrations.slice(0, BASE - 1));
    await db.execute('DELETE FROM sync_outbox');
    const before = await db.select<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name");
    await migrate(db, migrations.slice(0, BASE));
    const after = await db.select<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name");
    const beforeNames = new Set(before.map((r) => r.name));
    for (const row of before) expect(after.find((r) => r.name === row.name), row.name).toEqual(row);
    expect(after.filter((r) => !beforeNames.has(r.name)).map((r) => r.name).sort()).toEqual(['exercise_video_link', 'sync_exercise_video_link_ai', 'sync_exercise_video_link_au']);
    expect(await db.select('SELECT * FROM exercise_video_link')).toEqual([]);
    expect(await outbox(db)).toEqual([]);
    await db.close();
  });

  it('copie figée des colonnes capturées : exercise_id, url, created_at, deleted_at', () => {
    expect(CAPTURE_TABLES_V29[0]).toEqual(['exercise_video_link', ['exercise_id', 'url', 'created_at', 'deleted_at']]);
  });

  it('CHECK : identifiant video|<exercice>, exercice de 1 à 118 caractères sans « | », adresse https de 2 048 caractères au plus', async () => {
    const db = await fresh();
    await insert(db, link());
    const uuid = '20000000-0000-4000-8000-000000000001';
    await insert(db, link({ id: `video|${uuid}`, exercise_id: uuid, url: `https://example.com/${'a'.repeat(2048 - 20)}` }));
    const bad: Row[] = [
      link({ id: 'video|autre' }),
      link({ id: 'video|a|b', exercise_id: 'a|b' }),
      link({ id: 'video|', exercise_id: '' }),
      link({ id: 'video|x', exercise_id: 'x', url: 'http://youtu.be/abc' }),
      link({ id: 'video|y', exercise_id: 'y', url: 'javascript:alert(1)' }),
      link({ id: 'video|z', exercise_id: 'z', url: `https://example.com/${'a'.repeat(2048)}` }),
      link({ id: 'video|w', exercise_id: 'w', url: null }),
      link({ id: 'video|v', exercise_id: 'v', created_at: null }),
    ];
    for (const row of bad) await expect(insert(db, row), JSON.stringify(row).slice(0, 80)).rejects.toThrow();
    expect(await db.select('SELECT COUNT(*) AS n FROM exercise_video_link')).toEqual([{ n: 2 }]);
    await db.close();
  });

  it('capture : insertion = ligne entière ; lien changé = champ url ; retour au lien proposé = deleted_at ; garde : rien', async () => {
    const db = await fresh();
    await insert(db, link());
    expect(await outbox(db)).toEqual([{ table_name: 'exercise_video_link', row_id: ID, field: '*' }]);
    await db.execute('DELETE FROM sync_outbox');
    await db.execute('UPDATE exercise_video_link SET url = ?, updated_at = ?, hlc = ? WHERE id = ?', ['https://youtu.be/def', AT, h(2), ID]);
    expect(await outbox(db)).toEqual([{ table_name: 'exercise_video_link', row_id: ID, field: 'url' }]);
    await db.execute('DELETE FROM sync_outbox');
    await db.execute('UPDATE exercise_video_link SET deleted_at = ?, updated_at = ?, hlc = ? WHERE id = ?', [AT, AT, h(3), ID]);
    expect(await outbox(db)).toEqual([{ table_name: 'exercise_video_link', row_id: ID, field: 'deleted_at' }]);
    await db.execute('DELETE FROM sync_outbox');
    await db.execute('INSERT OR IGNORE INTO sync_guard (id) VALUES (1)');
    await insert(db, link({ id: 'video|squat', exercise_id: 'squat' }));
    await db.execute('DELETE FROM sync_guard');
    expect(await outbox(db)).toEqual([]);
    await db.close();
  });
});
