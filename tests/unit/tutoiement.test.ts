import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** SHELL-0306 (C-131) : l'app tutoie partout (textes, boîtes natives, Info.plist) ; aucun vouvoiement dans le code, commentaires compris. */
const ROOT = resolve(import.meta.dirname, '..', '..');
const VOUVOIEMENT = /\b(vous|votre|vos|veuillez|voulez-vous|souhaitez-vous)\b/i;

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!['node_modules', 'target', 'vendor', 'gen'].includes(entry.name)) walk(path, out);
    } else if (/\.(ts|tsx|rs|swift)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) out.push(path);
  }
  return out;
}

describe('tutoiement (C-131)', () => {
  it('aucun mot de vouvoiement dans src, src-tauri/src, les plugins Swift et l’Info.plist iOS', () => {
    const files = [...walk(join(ROOT, 'src')), ...walk(join(ROOT, 'src-tauri', 'src')), ...walk(join(ROOT, 'src-tauri', 'plugins')), join(ROOT, 'src-tauri', 'Info.ios.plist')];
    const found = files.flatMap((file) => readFileSync(file, 'utf8').split('\n').flatMap((line, i) => (VOUVOIEMENT.test(line) ? [`${file.slice(ROOT.length + 1)}:${i + 1}`] : [])));
    expect(found).toEqual([]);
  });
});
