/* global console, process, URL */
// DATA-0311b (C-148) : relevé déterministe du code sans appelant dans src-tauri/src/sync/**. Chaque fn, const, static, struct, enum, type
// ou trait défini là est cherché par mot entier dans src-tauri/src et src-tauri/tests (hors de sa propre définition) ; un nom sans aucune
// autre occurrence n'a pas d'appelant. Les `#[allow(dead_code)]` et `#[allow(unused…)]` (qui masquent le relevé du compilateur) et les modules `#[cfg(test)]` de la bibliothèque sont aussi relevés : `test = false` (Cargo.toml) fait
// qu'ils ne sont jamais compilés ni exécutés. Les méthodes de traits standard (appelées par le compilateur) sont écartées par nom.
import fs from 'node:fs';
import path from 'node:path';

const TRAIT_METHODS = new Set(['main', 'new', 'default', 'fmt', 'drop', 'from', 'eq', 'deref', 'deref_mut', 'clone', 'hash', 'partial_cmp', 'cmp', 'try_from', 'from_str', 'as_ref']);
const DEFINITION = /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:const\s+)?(?:async\s+)?(?:unsafe\s+)?(fn|const|static|struct|enum|type|trait)\s+([A-Za-z_][A-Za-z0-9_]*)/;

function rustFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'target' ? [] : rustFiles(full);
    return entry.name.endsWith('.rs') ? [full] : [];
  });
}

/** Rend la liste triée `fichier:ligne genre nom` des définitions sans appelant et des modules de test jamais compilés. */
export function scanSyncDeadCode(root) {
  const files = [...rustFiles(path.join(root, 'src-tauri', 'src')), ...rustFiles(path.join(root, 'src-tauri', 'tests'))];
  const texts = new Map(files.map((file) => [file, fs.readFileSync(file, 'utf8')]));
  const syncDir = path.join(root, 'src-tauri', 'src', 'sync') + path.sep;
  const found = [];
  for (const [file, text] of texts) {
    if (!file.startsWith(syncDir)) continue;
    const rel = path.relative(root, file).split(path.sep).join('/');
    const lines = text.split('\n');
    lines.forEach((line, index) => {
      if (/^\s*#\[cfg\(test\)\]/.test(line)) found.push(`${rel}:${index + 1} cfg-test ${(lines[index + 1] ?? '').trim()}`);
      if (/allow[(](?:dead_code|unused)/.test(line)) found.push(`${rel}:${index + 1} allow ${line.trim()}`);
      const match = DEFINITION.exec(line);
      if (!match || TRAIT_METHODS.has(match[2])) return;
      const word = new RegExp('(?<![A-Za-z0-9_])' + match[2] + '(?![A-Za-z0-9_])', 'g');
      let uses = -1;
      for (const other of texts.values()) uses += (other.match(word) ?? []).length;
      if (uses <= 0) found.push(`${rel}:${index + 1} ${match[1]} ${match[2]}`);
    });
  }
  return found.sort();
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  const found = scanSyncDeadCode(process.cwd());
  console.log(found.length === 0 ? 'aucun code sans appelant dans src-tauri/src/sync' : found.join('\n'));
  process.exitCode = found.length === 0 ? 0 : 1;
}
