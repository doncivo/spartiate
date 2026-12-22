import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SqlDriver } from '../../db/driver';
import { openSqliteWasmDriver } from '../../db/drivers/sqliteWasm';
import { legacyMigrations as migrations } from '../../../tests/fixtures/legacy-schema';
import { migrate } from '../../db/migrator';
import { openTestDb } from '../../db/repositories/sql/testSetup';
import { migrations as appMigrations } from '../../db/migrations';
import { asEntityId, type DeviceId } from '../../domain/types';

const compact = (sql: string): string => sql.split(/\s+/).filter(Boolean).join(' ');

const source = readFileSync(resolve(import.meta.dirname, '../../../src-tauri/src/backup_triggers.rs'), 'utf8');

/** Entrées `("nom", "table", r##"SQL"##)` d'un tableau Rust déclaré `NAME: [(...); N] = [ ... \n];`. */
function entriesOf(name: string): { readonly count: number; readonly entries: { readonly name: string; readonly table: string; readonly sql: string; readonly since?: number; readonly until?: number }[] } {
  const block = new RegExp(`${name}: \\[\\([^\\]]*\\); (\\d+)\\] = \\[([\\s\\S]*?)\\n\\];`).exec(source);
  expect(block, name).not.toBeNull();
  const entries = [...(block?.[2] ?? '').matchAll(/\(\s*"([a-z_]+)",\s*"([a-z_]+)",\s*r##"([\s\S]*?)"##(?:,\s*(\d+),\s*(\d+))?,?\s*\)/g)].map((match) => ({
    name: match[1] ?? '',
    table: match[2] ?? '',
    sql: compact(match[3] ?? ''),
    ...(match[4] === undefined ? {} : { since: Number(match[4]), until: Number(match[5]) }),
  }));
  return { count: Number(block?.[1]), entries };
}

const triggersOf = async (db: SqlDriver) =>
  (await db.select<{ name: string; tbl_name: string; sql: string }>("SELECT name, tbl_name, sql FROM sqlite_master WHERE type = 'trigger' ORDER BY name")).map((row) => ({ name: row.name, table: row.tbl_name, sql: compact(row.sql) }));

/**
 * P-04 : `REFERENCE_TRIGGERS` de `src-tauri/src/backup_triggers.rs` (déclencheurs admis dans une base à restaurer, et recréés après une
 * restauration) doit être exactement ce que créent les migrations : même nom, même table, même SQL (espaces compactés). Sinon une
 * sauvegarde saine serait refusée, ou un déclencheur au corps modifié admis. `SUPERSEDED_TRIGGERS` garde les corps remplacés par une
 * migration ultérieure avec leur intervalle de versions (ADR 0008 §10.2) : ils doivent être ceux d'une base arrêtée à la version précédente.
 */
describe('Déclencheurs de référence d’une sauvegarde (P-04)', () => {
  it('la référence de Rust est la chaîne de l’ancien projet (sauf les noms repris par Spartiate) plus les déclencheurs réels de 0001, 0002, 0004, 0006, 0007, 0008 et 0009, sans aucune vue', async () => {
    const { count, entries } = entriesOf('REFERENCE_TRIGGERS');
    expect(entries).toHaveLength(count);
    const db = await openTestDb(asEntityId<DeviceId>('60000000-0000-4000-8000-0000000000b9'));
    const live = await openSqliteWasmDriver();
    try {
      await migrate(live, appMigrations);
      const spartiate = await triggersOf(live);
      // 24 déclencheurs de capture : profile, body_weight (0001) ; exercise, equipment_profile, routine, routine_day, routine_exercise (0002) ;
      // workout, workout_set, gardés : séance close seulement (0004, I1-03) ; progression_profile, recommendation_decision et la difficulté des
      // séries d'une séance close, décisions mises en file à la clôture (0006, I2-01) ; mesocycle (0007, I3-02) ; food, food_portion, meal_entry, nutrition_target (0008, I4-02) ; day_completeness, recipe, recipe_ingredient (0009, I4-07) ; recovery_day, muscle_recovery (0010, I5-01) ; recovery_factor (0011, I6-01) ; mesures et photos (0012, I6-02) ; colonnes de groupe des lignes de routine (0014, I6-03b, déclencheur propre) ; favoris (0015, FIX-0181) ; remises à zéro (0016, RESET-01).
      expect(spartiate).toHaveLength(80); // MAX-0340 : deux de plus (refus du cycle et repère du profil, 0031). MYO-0340 : un de plus (côtés d’une séance close, 0030). VIDEO-0340 : deux de plus (exercise_video_link, 0029). EAU-0330 : deux de plus (water_intake, 0028). MOTEUR-0311 : un de plus (distance d’une séance close, 0027). RECUP-0311 : un de plus (rythme au profil, 0026). EQUIP-0302 : un de plus (poids du gilet, 0025). DATA-0293 : deux de plus (0023). SYNC-0291 : quatre de plus (exercise_exclusion et injury, 0021). // PROG-04 : un de plus (jour de la semaine, 0020). // I6-06 : deux de plus (cardio_session, 0018). // I6-05 : quatre de plus (compléments et prises, 0017).
      const taken = new Set(spartiate.map((row) => row.name));
      const legacy = (await triggersOf(db.driver)).filter((row) => !taken.has(row.name));
      const expected = [...legacy, ...spartiate].sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0));
      expect(entries.map(({ name, table, sql }) => ({ name, table, sql }))).toEqual(expected);
      expect(await db.driver.select("SELECT name FROM sqlite_master WHERE type = 'view'")).toEqual([]);
      expect(await live.select("SELECT name FROM sqlite_master WHERE type = 'view'")).toEqual([]);
    } finally {
      await live.close();
      await db.close();
    }
  });

  it('les corps remplacés (version 15 à 17) sont ceux d’une base arrêtée en version 17, et diffèrent de ceux d’aujourd’hui', async () => {
    const { count, entries } = entriesOf('SUPERSEDED_TRIGGERS');
    expect(entries).toHaveLength(count);
    expect(entries.map((entry) => [entry.name, entry.since, entry.until])).toEqual([
      ['sync_settings_ai', 15, 18],
      ['sync_settings_au', 15, 18],
      ['sync_task_au', 15, 18],
    ]);
    const previous = await openSqliteWasmDriver();
    const current = await openSqliteWasmDriver();
    try {
      await migrate(previous, migrations.slice(0, 17));
      await migrate(current, migrations);
      const old = await triggersOf(previous);
      const now = await triggersOf(current);
      for (const entry of entries) {
        expect(old.find((row) => row.name === entry.name)).toEqual({ name: entry.name, table: entry.table, sql: entry.sql });
        expect(now.find((row) => row.name === entry.name)?.sql, entry.name).not.toBe(entry.sql);
      }
      // Tous les autres déclencheurs de la version 17 sont inchangés en 18 (sync_task_ai ne cite aucune colonne).
      const replaced = new Set(entries.map((entry) => entry.name));
      expect(old.filter((row) => !replaced.has(row.name))).toEqual(now.filter((row) => !replaced.has(row.name)));
    } finally {
      await previous.close();
      await current.close();
    }
  });
});
