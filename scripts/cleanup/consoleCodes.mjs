/**
 * SHELL-0311 (C-162, § 22 b, D-863) : relevé des mots que les appelants de `logFailure` / `logDesktopFailure` déclarent dans leurs messages
 * (parties statiques des chaînes et des gabarits, jamais les interpolations). Sert la garde `src/platform/desktop/logConsole.test.ts` :
 * la liste fermée `CONSOLE_CODES` de `src/platform/desktop/log.ts` doit contenir chacun de ces mots.
 * Usage : `node scripts/cleanup/consoleCodes.mjs` imprime la liste triée.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(import.meta.url), '..', '..', '..');

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, out);
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) out.push(path);
  }
  return out;
}

/** Texte du premier argument de chaîne et du second (corps de l'appel), jusqu'à la parenthèse fermante. */
function callBodies(text) {
  const bodies = [];
  for (const match of text.matchAll(/\blog(?:Desktop)?Failure\(/g)) {
    let depth = 1;
    let i = match.index + match[0].length;
    const start = i;
    while (i < text.length && depth > 0) {
      const c = text[i];
      if (c === '(') depth += 1;
      else if (c === ')') depth -= 1;
      i += 1;
    }
    bodies.push(text.slice(start, i - 1));
  }
  return bodies;
}

/** Parties statiques des littéraux ('…', "…", `…` sans le contenu des ${…}). */
function staticParts(body) {
  const parts = [];
  for (const m of body.matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) {
    const raw = m[1] ?? m[2] ?? m[3] ?? '';
    parts.push(raw.replace(/\$\{[^}]*\}/g, ' '));
  }
  return parts;
}

export function declaredWords() {
  const words = new Set();
  for (const file of walk(join(ROOT, 'src'))) {
    for (const body of callBodies(readFileSync(file, 'utf8'))) {
      for (const key of body.matchAll(/[{,]\s*([a-z][a-z0-9_]*)\s*[:,}]/g)) words.add(key[1]);
      for (const part of staticParts(body)) {
        for (const word of part.match(/[\p{L}\p{N}_]+(?:[.-][\p{L}\p{N}_]+)*/gu) ?? []) {
          if (word.length >= 2 && /^\p{Ll}[\p{Ll}\p{N}_.-]*$/u.test(word) && !/\d{4}/.test(word) && word !== 'undefined') words.add(word);
        }
      }
    }
  }
  return [...words].sort();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(declaredWords().join('\n'));
