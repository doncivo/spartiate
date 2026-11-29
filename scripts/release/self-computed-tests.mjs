#!/usr/bin/env node
/* global console, process, URL */
// SHELL-0311 (C-176, D-51) : relevé par script des assertions dont l'attendu est calculé par le code testé (le test se recalcule avec le code :
// si la fonction change, l'attendu change avec elle et le test reste vert).
// Un test `a.test.ts` est rapproché des modules relatifs qu'il importe et dont le nom de fichier commence par `a` (le module testé) ; une
// assertion `expect(X).toBe|toEqual|toStrictEqual|toBeCloseTo(Y)` sur une seule ligne est relevée si Y appelle un nom importé de ce module.
//   determinisme : Y est identique à l'argument de expect (X) : même appel deux fois, vérification voulue de pureté ;
//   recalcul     : Y appelle une fonction du module testé (attendu non écrit en dur) : relation (commutativité, invariance) ou recalcul.
// `node scripts/release/self-computed-tests.mjs` imprime le relevé (JSON) ; `--summary` imprime les comptes par genre et par dossier ;
// `--write` réécrit tests/self-computed-tests.json ; la garde `tests/unit/selfComputedTests.test.ts` le compare exactement, dans les deux sens :
// un recalcul de plus se justifie dans le commit qui réécrit la liste, un recalcul de moins (attendu écrit en dur) la réduit.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BASELINE = 'tests/self-computed-tests.json';

/** Comptes par fichier et par genre. */
export function countByFile(found) {
  const files = {};
  for (const item of found) {
    files[item.file] ??= {};
    files[item.file][item.kind] = (files[item.file][item.kind] ?? 0) + 1;
  }
  return Object.fromEntries(Object.keys(files).sort().map((file) => [file, files[file]]));
}

function testFiles(root) {
  return execFileSync('git', ['ls-files', 'src', 'tests', 'scripts'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter((file) => /\.test\.(?:ts|tsx)$/.test(file));
}

/** Noms importés (hors types) des modules relatifs dont le fichier commence par le nom du test. */
export function testedNames(file, text) {
  const stem = basename(file).split('.')[0];
  const names = new Set();
  for (const match of text.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+'(\.[^']*)'/g)) {
    const target = basename(match[2]);
    if (!target.startsWith(stem) || /\.(?:test|spec)$/.test(target)) continue;
    for (const part of match[1].split(',')) {
      const name = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/).pop();
      if (name && !/^type\s/.test(part.trim()) && /^[a-z]\w*$/.test(name)) names.add(name);
    }
  }
  return names;
}

const balanced = (text, open) => {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '(') depth += 1;
    else if (text[i] === ')') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
};

export function scanText(file, text) {
  const names = testedNames(file, text);
  if (names.size === 0) return [];
  const found = [];
  const lines = text.split('\n');
  lines.forEach((line, index) => {
    const start = line.indexOf('expect(');
    if (start < 0) return;
    const close = balanced(line, start + 6);
    if (close < 0) return;
    const actual = line.slice(start + 7, close).replace(/^await\s+/, '').trim();
    const rest = /^\)?\.(?:not\.)?(?:resolves\.)?(?:toBe|toEqual|toStrictEqual|toBeCloseTo)\(/.exec(line.slice(close));
    if (!rest) return;
    const open = close + rest[0].length - 1;
    const end = balanced(line, open);
    if (end < 0) return;
    const expected = line.slice(open + 1, end).trim();
    if (!new RegExp(`(?:^|[^\\w.])(?:${[...names].join('|')})\\(`).test(expected)) return;
    found.push({ file, line: index + 1, kind: expected === actual ? 'determinisme' : 'recalcul', text: line.trim().slice(0, 160) });
  });
  return found;
}

export function collect(root) {
  return testFiles(root).flatMap((file) => scanText(file, readFileSync(resolve(root, file), 'utf8')));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const found = collect(root);
  if (process.argv.includes('--summary')) {
    const byDir = {};
    for (const item of found) {
      const dir = item.file.split('/').slice(0, 3).join('/');
      byDir[dir] ??= { determinisme: 0, recalcul: 0 };
      byDir[dir][item.kind] += 1;
    }
    console.log(JSON.stringify({ total: found.length, determinismes: found.filter((i) => i.kind === 'determinisme').length, fichiers: new Set(found.map((i) => i.file)).size, parDossier: byDir }, null, 2));
  } else if (process.argv.includes('--write')) {
    writeFileSync(resolve(root, BASELINE), `${JSON.stringify({ version: 1, total: found.length, fichiers: countByFile(found) }, null, 2)}
`);
    console.log(`${BASELINE} réécrit`);
  } else console.log(JSON.stringify(found, null, 2));
}
