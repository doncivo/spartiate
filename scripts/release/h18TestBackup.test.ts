import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { createManualClock } from '../../src/domain/clock';
import { exportSqliteWasmImage, openSqliteWasmDriver } from '../../src/db/drivers/sqliteWasm';
import { migrate } from '../../src/db/migrator';
import { migrations } from '../../src/db/migrations';

/**
 * H18-0305 (§ 23.1 c, H-18) : sauvegarde de test SYNTHÉTIQUE que Ali restaure sur son PC (docs/constats-ali.md, section 0.30.5). Produite par la
 * base Wasm des tests avec les migrations de l'app (schéma 25) et des valeurs inventées : routine « Essai H-18 », poids 77,7 kg. Aucune
 * identité d'appareil, aucune file d'envoi, aucun état de synchro : rien ne peut être publié. Le fichier est lu par
 * `src-tauri/tests/desktop/h18_restore_backup.rs`. Régénération : `node scripts/backup/export-h18-backup.mjs`.
 */
const FILE = resolve(import.meta.dirname, '../../tests/fixtures/backup/h18/spartiate-daily-20260101.db');
const AUTHOR = 'essai-h18';
const HLC = (n: number): string => `${String(1_793_000_000_000 + n).padStart(15, '0')}-0000-${AUTHOR}`;

async function build(): Promise<Uint8Array> {
  const driver = await openSqliteWasmDriver();
  try {
    await migrate(driver, migrations, { clock: createManualClock('2026-11-01T08:00:00.000Z') });
    // Garde de synchro : les écritures ne passent pas par les déclencheurs de capture (file d'envoi vide).
    await driver.execute('INSERT INTO sync_guard (id) VALUES (1)');
    await driver.execute(
      "INSERT INTO routine (id, name, mode, created_at, updated_at, device_id, hlc) VALUES ('a18a18a1-8000-4000-8000-000000000001', 'Essai H-18', 'libre', '2026-11-01T08:00:00.000Z', '2026-11-01T08:00:00.000Z', ?, ?)",
      [AUTHOR, HLC(1)],
    );
    const weights: readonly [string, number, number][] = [
      ['2026-11-01', 78, 2],
      ['2026-11-02', 77.7, 3],
    ];
    for (const [date, kg, n] of weights) {
      await driver.execute(
        "INSERT INTO body_weight (id, date, kg, source, timezone, created_at, updated_at, device_id, hlc) VALUES (?, ?, ?, 'manual', 'Europe/Paris', '2026-11-02T08:00:00.000Z', '2026-11-02T08:00:00.000Z', ?, ?)",
        [`weight|${date}|manual`, date, kg, AUTHOR, HLC(n)],
      );
    }
    await driver.execute('DELETE FROM sync_guard');
    expect(await driver.select('SELECT 1 FROM sync_outbox')).toEqual([]);
    return await exportSqliteWasmImage(driver);
  } finally {
    await driver.close();
  }
}

/** Contenu logique (schéma, lignes) d'une image : indépendant des octets d'en-tête. */
async function dump(image: Uint8Array): Promise<unknown> {
  const driver = await openSqliteWasmDriver({}, image);
  try {
    const master = await driver.select<{ type: string; name: string; sql: string | null }>("SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name");
    const tables = master.filter((m) => m.type === 'table').map((m) => m.name);
    const rows: Record<string, unknown[]> = {};
    for (const table of tables) rows[table] = await driver.select(`SELECT * FROM "${table}"`);
    return { master, rows };
  } finally {
    await driver.close();
  }
}

it('la sauvegarde de test H-18 existe, est au schéma courant, porte les valeurs d’essai et correspond à son générateur', async () => {
  const expected = await build();
  if (process.env.UPDATE_H18_TEST_BACKUP === '1') {
    mkdirSync(resolve(FILE, '..'), { recursive: true });
    writeFileSync(FILE, expected);
  }
  expect(existsSync(FILE), 'fichier absent : node scripts/backup/export-h18-backup.mjs').toBe(true);
  const committed = new Uint8Array(readFileSync(FILE));
  const actual = (await dump(committed)) as { rows: Record<string, { name?: string; kg?: number; version?: number }[] | undefined> };
  const rowsOf = (table: string) => actual.rows[table] ?? [];
  expect(actual, 'fichier périmé : node scripts/backup/export-h18-backup.mjs').toEqual(await dump(expected));
  expect(Math.max(...rowsOf('schema_migrations').map((r) => r.version ?? 0))).toBe(migrations[migrations.length - 1]?.version);
  expect(rowsOf('routine').map((r) => r.name)).toEqual(['Essai H-18']);
  expect(rowsOf('body_weight').map((r) => r.kg)).toEqual([78, 77.7]);
  expect(rowsOf('sync_outbox')).toEqual([]);
  expect(rowsOf('sync_meta')).toEqual([]);
  expect(rowsOf('sync_state')).toEqual([]);
  expect(rowsOf('settings')).toEqual([]);
}, 120_000);
