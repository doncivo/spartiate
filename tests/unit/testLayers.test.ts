import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * SHELL-0294e (BL-145, ADR 0001) : les tests suivent les couches de leur code. ESLint ignore les fichiers de test (forbidLayers) ; cette garde
 * les lit : un test de `src/<couche>` n'importe pas une couche que cette couche n'a pas le droit d'importer. Les fixtures partagées vivent
 * dans `tests/fixtures`, jamais dans une autre couche de `src`. Les exceptions sont nommées et motivées ; une exception qui n'a plus lieu d'être
 * est refusée (la liste ne ment pas).
 * SHELL-0311 (BL-145) : la règle ESLint « features → db/drivers, platform/tauri » est reprise ici (`FORBIDDEN_SUBPATHS`) : un test de `src/features`
 * qui ouvre une vraie base passe par le kit `tests/fixtures/db/sqliteWasmKit.ts` (moteur SQL de test), jamais par le driver.
 */
const SRC = resolve(import.meta.dirname, '..', '..', 'src');

const FORBIDDEN: Readonly<Record<string, readonly string[]>> = {
  domain: ['db', 'features', 'ui', 'sync', 'platform', 'i18n'],
  db: ['features', 'ui', 'sync', 'platform', 'i18n'],
  sync: ['features', 'ui'],
  i18n: ['db', 'features', 'ui', 'sync', 'platform'],
  ui: ['db', 'features', 'sync', 'platform'],
  platform: ['features', 'ui'],
};

/** Sous-dossiers interdits en plus de la couche (règle ESLint des features, qui ignore les tests). */
const FORBIDDEN_SUBPATHS: Readonly<Record<string, readonly string[]>> = {
  features: ['db/drivers', 'platform/tauri'],
};

/** Exceptions : fichier (relatif à src, séparateur /) → motif. */
const EXCEPTIONS: Readonly<Record<string, string>> = {
  'i18n/plural.test.ts': 'lit le dossier src/i18n lui-même (fs relatif au fichier) : le déplacer casserait son balayage',
};

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, out);
    else if (/\.test\.tsx?$/.test(entry.name)) out.push(path);
  }
  return out;
}

function violations(): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const file of walk(SRC)) {
    const parts = relative(SRC, file).split(sep);
    const layer = parts[0] ?? '';
    const forbidden = FORBIDDEN[layer] ?? [];
    const subpaths = FORBIDDEN_SUBPATHS[layer] ?? [];
    if (forbidden.length === 0 && subpaths.length === 0) continue;
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/(?:from|import\()\s*'(\.[^']*)'/g)) {
      const target = relative(SRC, resolve(join(file, '..'), match[1] ?? '')).split(sep);
      const targetLayer = target[0] ?? '';
      // src/domain/sync est du domaine pur (ADR 0011) : ce n'est pas la couche src/sync.
      const sameDomain = layer === 'domain' && targetLayer === 'domain';
      const targetPath = target.join('/');
      const subpath = subpaths.find((path) => targetPath === path || targetPath.startsWith(`${path}/`));
      if (subpath !== undefined) {
        const key = parts.join('/');
        found.set(key, [...(found.get(key) ?? []), `${subpath} (${match[1] ?? ''})`]);
      } else if (!sameDomain && forbidden.includes(targetLayer)) {
        const key = parts.join('/');
        found.set(key, [...(found.get(key) ?? []), `${targetLayer} (${match[1] ?? ''})`]);
      }
    }
  }
  return found;
}

/**
 * Relecture SHELL-0311 : la garde ne lit que les tests de src ; une fixture pourrait ré-exporter un driver à leur place. Les fixtures et aides de
 * test (`tests/fixtures`, `tests/setup`) qui importent `src/db/drivers` ou `src/platform/tauri` sont donc listées, exactes dans les deux sens :
 * le kit SQLite WASM est la seule porte.
 */
const FIXTURE_DRIVER_KITS: readonly string[] = ['tests/fixtures/db/sqliteWasmKit.ts'];
const ROOT = resolve(SRC, '..');

function fixtureDriverImporters(): string[] {
  const out: string[] = [];
  const scan = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) scan(path);
      else if (/\.(?:ts|tsx)$/.test(entry.name)) {
        const text = readFileSync(path, 'utf8');
        for (const match of text.matchAll(/(?:from|import\()\s*'(\.[^']*)'/g)) {
          const target = relative(ROOT, resolve(join(path, '..'), match[1] ?? '')).split(sep).join('/');
          if (target === 'src/db/drivers' || target.startsWith('src/db/drivers/') || target === 'src/platform/tauri' || target.startsWith('src/platform/tauri/')) {
            out.push(relative(ROOT, path).split(sep).join('/'));
            break;
          }
        }
      }
    }
  };
  scan(join(ROOT, 'tests', 'fixtures'));
  scan(join(ROOT, 'tests', 'setup'));
  return out.sort();
}

describe('BL-145 : les tests respectent les couches (ADR 0001)', () => {
  it('seules les fixtures listées importent un driver ou platform/tauri (le kit SQLite WASM)', () => {
    expect(fixtureDriverImporters()).toEqual([...FIXTURE_DRIVER_KITS].sort());
  });

  const found = violations();

  it('aucun test ne franchit une couche, hors exceptions motivées', () => {
    const unexpected = [...found.entries()].filter(([file]) => EXCEPTIONS[file] === undefined);
    expect(unexpected).toEqual([]);
  });

  it('chaque exception existe encore et franchit encore une couche', () => {
    expect(Object.keys(EXCEPTIONS).filter((file) => !found.has(file))).toEqual([]);
  });
});
