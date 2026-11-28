/* global process */
// H18-0305 (H-18) : régénère la sauvegarde de test synthétique `tests/fixtures/backup/h18/spartiate-daily-20260101.db` (schéma courant,
// routine « Essai H-18 », poids 77,7 kg, aucune donnée réelle) par le test `scripts/release/h18TestBackup.test.ts`.
// Usage : node scripts/backup/export-h18-backup.mjs
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const result = spawnSync(
  'npx',
  ['vitest', 'run', '--coverage.enabled=false', '--project', 'node', 'scripts/release/h18TestBackup.test.ts'],
  { cwd: root, stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, UPDATE_H18_TEST_BACKUP: '1' } },
);
process.exit(result.status ?? 1);
