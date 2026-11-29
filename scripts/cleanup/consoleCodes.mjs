/* eslint-disable no-undef -- outil Node (process, console) hors du code de l'app */
/**
 * SHELL-0311 (C-162, § 22 b, D-863) : relevé des mots que les appelants de `logFailure` / `logDesktopFailure` déclarent dans leurs messages
 * (parties statiques des chaînes et des gabarits, jamais les interpolations). Sert la garde `src/platform/desktop/logConsole.test.ts` :
 * la liste fermée `CONSOLE_CODES` de `src/platform/desktop/log.ts` doit contenir chacun de ces mots.
 * Usage : `node scripts/cleanup/consoleCodes.mjs` imprime la liste triée ; `--write` réécrit la liste de log.ts (à relire).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(import.meta.url), '..', '..', '..');

/** Fichiers de src (hors tests) qui appellent le journal : `git grep` suffit, un balayage de tout src est trop lent sous antivirus. */
function journalFiles() {
  const out = execFileSync('git', ['grep', '-lE', 'log(Desktop)?Failure[(]', '--', 'src', ':!*.test.ts', ':!*.test.tsx'], { cwd: ROOT, encoding: 'utf8' });
  return out.split(/\r?\n/).filter(Boolean).map((file) => join(ROOT, file));
}

/** Corps de chaque appel, jusqu'à la parenthèse fermante. */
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
  // Valeurs de repli écrites dans des interpolations (`?? 'unknown'`), non relevées par les littéraux.
  const words = new Set(['unknown', 'erreur']);
  for (const file of journalFiles()) {
    const source = readFileSync(file, 'utf8');
    const bodies = callBodies(source);
    // Codes passés par variable (`logSeenFailure('carry-report-seen-failed', …)`) : tout littéral en kebab-case d'un fichier qui journalise.
    if (bodies.length > 0) {
      for (const m of source.matchAll(/'([a-z][a-z0-9]*(?:-[a-z0-9]+)*-(?:failed|unreadable|unwritable|rejected|refused|unavailable))'/g)) {
        if (!/\d{4}/.test(m[1])) words.add(m[1]);
      }
    }
    for (const body of bodies) {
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

/** Codes porteurs de compteur : mot statique suivi directement d'interpolations (`migration ${n}`, `schema-newer ${a} ${b}`) ; arité = nombre d'interpolations. Clés d'objet JSON : arité 1. */
export function countedCodes() {
  const counted = new Map();
  for (const file of journalFiles()) {
    for (const body of callBodies(readFileSync(file, 'utf8'))) {
      for (const m of body.matchAll(/([a-z][a-z0-9.-]*)((?:[ ]\$\{[^}]*\})+)/g)) {
        if (/\d{4}/.test(m[1])) continue;
        counted.set(m[1], Math.max(counted.get(m[1]) ?? 0, (m[2].match(/\$\{/g) ?? []).length));
      }
      for (const key of body.matchAll(/[{,]\s*([a-z][a-z0-9_]*)\s*[:,}]/g)) counted.set(key[1], Math.max(counted.get(key[1]) ?? 0, 1));
    }
  }
  // Ni lettre isolée ni mot générique (`k`, `v`, `message`, `code`…) : ils ne portent pas un compteur, ils nomment une valeur quelconque.
  const GENERIC = new Set(['message', 'code', 'error', 'event', 'reason', 'name', 'shown']);
  return new Map([...counted].filter(([code]) => code.length >= 3 && !GENERIC.has(code)).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** Table mise en forme `'code': arité,`, 150 signes par ligne au plus. */
export function formatCounted(counted) {
  const lines = [];
  let line = '  ';
  for (const [code, arity] of counted) {
    const item = `'${code}': ${String(arity)}, `;
    if ((line + item).length > 150) {
      lines.push(line.trimEnd());
      line = '  ';
    }
    line += item;
  }
  lines.push(line.trimEnd());
  return lines.join('\n');
}

/** Liste mise en forme, 150 signes par ligne au plus. */
export function formatList(words) {
  const lines = [];
  let line = '  ';
  for (const word of words) {
    const item = `'${word}', `;
    if ((line + item).length > 150) {
      lines.push(line.trimEnd());
      line = '  ';
    }
    line += item;
  }
  lines.push(line.trimEnd());
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const words = declaredWords();
  if (process.argv.includes('--write')) {
    // Réécrit la liste fermée de log.ts (à relire : un mot ajouté doit être un code, jamais une donnée).
    const file = join(ROOT, 'src', 'platform', 'desktop', 'log.ts');
    const text = readFileSync(file, 'utf8');
    const next = text.replace(/(export const CONSOLE_CODES = \[\n)[\s\S]*?(\n\] as const;)/, (_all, open, close) => open + formatList(words) + close);
    const withCounted = next.replace(/(export const CONSOLE_COUNTED: Readonly<Record<string, number>> = \{\n)[\s\S]*?(\n\};)/, (_all, open, close) => open + formatCounted(countedCodes()) + close);
    writeFileSync(file, withCounted);
  } else console.log(words.join('\n'));
}
