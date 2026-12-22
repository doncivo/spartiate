#!/usr/bin/env node
/* global console, process, URL */
// SHELL-0295 (BL-044, D-641) : relevé par script des « skip » conditionnels, pauses et plafonds de délai des tests (D-51).
// `node scripts/release/test-markers.mjs` imprime le relevé par module ; `--check` compare à tests/test-markers.json (exact dans les deux
// sens) ; `--write` réécrit la liste (un ajout se justifie dans le commit qui la réécrit).
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const BASELINE = 'tests/test-markers.json';
const KINDS = ['skipProjet', 'skipCondition', 'pause', 'plafond', 'plafondArg', 'interdit'];
/** AUDIT-CI (TE-3) : ces genres figent la valeur en ms de chaque plafond ; les autres, un nombre. */
const VALUED = new Set(['plafond', 'plafondArg']);

// AUDIT-CI (CI-3) : appel de test précédé d'aucun point ni guillemet, avec ses modificateurs intermédiaires et de fin.
const CALL = String.raw`(?<![\w'"\`/.])(?:test|it|describe)`;
const CHAIN = String.raw`(?:\.(?:describe|concurrent|sequential|serial|parallel|shuffle))*`;
const TAIL = String.raw`(?:\.(?:each|for|concurrent|sequential))*\s*[(\`]`;
/** Option passée juste après le titre : `it('x', { skip: true }, …)`. */
const OPTION = (names) => new RegExp(String.raw`${CALL}${CHAIN}\(\s*(?:'[^']*'|"[^"]*"|\`[^\`]*\`)\s*,\s*\{[^{}]*\b(?:${names})\s*:\s*true`);
const FORBIDDEN = [
  new RegExp(String.raw`${CALL}${CHAIN}\.(?:only|fixme|todo|fails)${TAIL}`),
  /(?<![\w'"`/.])xit\(/,
  OPTION('only|todo|fails'),
  /(?<![\w'"`/.])test\.describe\.configure\(.*\bretries\s*:\s*[1-9]/,
];
const SKIPPED = [new RegExp(String.raw`${CALL}${CHAIN}\.(?:skip|skipIf|runIf)${TAIL}`), /(?<![\w'"`/.])(?:context|ctx)\.skip\(/, OPTION('skip')];

/** Genre d'une ligne : skip filtré par projet Playwright, skip sur une autre condition, pause fixe, plafond de délai, marqueur interdit. */
export function classifyLine(line) {
  // Rejet rapide : la plupart des lignes ne portent aucun des mots cherchés.
  if (!/skip|runIf|only|fixme|todo|fails|retries|xit|[tT]imeout|test\.slow/.test(line)) return null;
  // Motif cité entre guillemets (garde qui le cherche comme donnée) : pas un appel.
  if (FORBIDDEN.some((re) => re.test(line))) return 'interdit';
  if (SKIPPED.some((re) => re.test(line))) return /isPhone|isPc|isMobile|projectName|project\.name|browserName/.test(line) ? 'skipProjet' : 'skipCondition';
  if (/\bwaitForTimeout\(|setTimeout\(\s*(?:r|res|resolve|done)\s*,|=>\s*setTimeout\(\s*(?:r|res|resolve|done)\b/.test(line)) return 'pause';
  if (/\btestTimeout\s*:|\btimeout\s*:\s*[\d_]+|\b(?:test|it)\.setTimeout\(|\btest\.slow\(/.test(line)) return 'plafond';
  return null;
}

/** Fichiers de test suivis par git (et aides de tests/), hors ce relevé et ses gardes, qui citent les motifs comme données. */
const SELF = new Set(['scripts/release/test-markers.mjs', 'scripts/release/testMarkers.test.ts', 'scripts/release/auditCi3.test.ts', 'scripts/release/auditTe3.test.ts', 'tests/unit/testIsolation.test.ts']);
function testFiles(root) {
  return execFileSync('git', ['ls-files', 'src', 'tests', 'scripts'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter((f) => !SELF.has(f) && (/\.(?:test|spec)\.(?:ts|tsx|mjs)$/.test(f) || (/^tests\//.test(f) && /\.(?:ts|tsx|mjs)$/.test(f))));
}

// AUDIT-CI (TE-3) : les plafonds et leur valeur se lisent sur l'arbre syntaxique (délai en dernier argument, constantes du fichier).
const BUDGET_ROOTS = new Set(['it', 'test', 'describe', 'suite', 'beforeAll', 'beforeEach', 'afterAll', 'afterEach']);
const TIMEOUT_NAMES = new Set(['timeout', 'testTimeout', 'hookTimeout']);
/**
 * Seuls les fichiers dont un plafond ne se lit pas sur sa ligne sont analysés (délai en dernier argument, constante, objet de plafonds) :
 * l'analyse de tous les fichiers dépasserait le délai par défaut des tests qui lancent ce relevé.
 */
const NEEDS_TREE = new RegExp(
  [
    // Dernier argument : nombre d'au moins quatre caractères, ou constante dont le nom dit un délai.
    String.raw`(?:,|^)\s*(?:\d[\d_]{3,}|\w*(?:_MS|BUDGET|TIMEOUT|[Tt]imeout)\w*)\s*,?\s*\)`,
    // Produit ou somme en dernier argument (`2 * 60_000`).
    String.raw`(?:,|^)\s*\d[\d_]*\s*[*+]\s*\w+\s*,?\s*\)`,
    // Dernier argument nommé librement : après un bloc, ou sur la ligne d'un test ou d'un crochet.
    String.raw`\}\s*,\s*[A-Za-z_][\w.]*\s*,?\s*\)\s*;?\s*$`,
    String.raw`^\s*(?:it|test|before(?:All|Each)|after(?:All|Each))\b.*,\s*[A-Za-z_]\w*\s*\)\s*;?\s*$`,
    // Valeur non lisible sur sa ligne (expression, ligne suivante, hookTimeout).
    String.raw`[tT]imeout\s*:\s*(?:\d[\d_]*\s*[*+/-]|$)|hookTimeout\s*:|\b(?:test|it|testInfo|info)\.setTimeout\((?!\s*\d[\d_]*\s*\))`,
    // Valeur non littérale, raccourci `{ timeout }`, objet de plusieurs plafonds.
    String.raw`[tT]imeout\s*:\s*[A-Za-z_]|[{,]\s*timeout\s*[,}]|[tT]imeout\s*:\s*\d[\d_]*\s*,\s*\w|\d\s*,\s*timeout\s*:`,
  ].join('|'),
  'm',
);
/** Valeurs littérales écrites sur la ligne d'un plafond, pour un fichier non analysé. */
const literals = (line) => {
  if (/\btest\.slow\(/.test(line)) return ['slow'];
  const found = [...line.matchAll(/(?:\b(?:testTimeout|hookTimeout|timeout)\s*:|\b(?:test|it)\.setTimeout\()\s*(\d[\d_]*)/g)].map((m) => Number(m[1].replaceAll('_', '')));
  return found.length > 0 ? found : [line.trim()];
};
/** Constante numérique exportée par une aide de test : sa valeur est suivie dans les fichiers qui l'importent. */
const EXPORTED = /^export const ([A-Z][A-Z\d_]*) = (\d[\d_]*);/gm;

function chain(expression) {
  let node = expression;
  let method = ts.isPropertyAccessExpression(node) ? node.name.text : '';
  while (ts.isPropertyAccessExpression(node) || ts.isCallExpression(node) || ts.isTaggedTemplateExpression(node)) node = ts.isTaggedTemplateExpression(node) ? node.tag : node.expression;
  return { root: ts.isIdentifier(node) ? node.text : '', method };
}

/** @returns {{ line: number, ms: number | string, positional: boolean }[]} */
function ceilings(file, text, exported) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const constants = new Map();
  const found = [];
  const evaluate = (node, seen = new Set()) => {
    if (ts.isNumericLiteral(node)) return Number(node.text);
    if (ts.isParenthesizedExpression(node)) return evaluate(node.expression, seen);
    if (ts.isIdentifier(node) && constants.has(node.text) && !seen.has(node.text)) return evaluate(constants.get(node.text), new Set([...seen, node.text]));
    if (ts.isIdentifier(node) && exported.has(node.text)) return exported.get(node.text);
    if (ts.isBinaryExpression(node)) {
      const [a, b] = [evaluate(node.left, seen), evaluate(node.right, seen)];
      const op = node.operatorToken.kind;
      if (a === undefined || b === undefined) return undefined;
      if (op === ts.SyntaxKind.AsteriskToken) return a * b;
      if (op === ts.SyntaxKind.PlusToken) return a + b;
      if (op === ts.SyntaxKind.MinusToken) return a - b;
      if (op === ts.SyntaxKind.SlashToken) return a / b;
    }
    return undefined;
  };
  const add = (node, value, positional) =>
    found.push({ line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, ms: evaluate(value) ?? value.getText(source), positional });
  const isFunction = (node) => ts.isArrowFunction(node) || ts.isFunctionExpression(node);
  const visitConstants = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) constants.set(node.name.text, node.initializer);
    ts.forEachChild(node, visitConstants);
  };
  const visit = (node) => {
    if (ts.isPropertyAssignment(node) && TIMEOUT_NAMES.has(node.name.getText(source))) add(node, node.initializer, false);
    else if (ts.isShorthandPropertyAssignment(node) && TIMEOUT_NAMES.has(node.name.text)) add(node, node.name, false);
    else if (ts.isCallExpression(node)) {
      const { root, method } = chain(node.expression);
      const args = node.arguments;
      if (method === 'setTimeout' && /^(?:test|it|testInfo|info)$/.test(root) && args[0]) add(node, args[0], false);
      else if (method === 'slow' && root === 'test') found.push({ line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, ms: 'slow', positional: false });
      else if (args.length >= 2 && (BUDGET_ROOTS.has(root) || (root === 'vi' && (method === 'waitFor' || method === 'waitUntil')))) {
        const last = args[args.length - 1];
        const named = ts.isIdentifier(last) || ts.isPropertyAccessExpression(last) || ts.isBinaryExpression(last);
        if (evaluate(last) !== undefined || (named && isFunction(args[args.length - 2]))) add(last, last, true);
      }
    }
    // Objet de plafonds passé à un banc (`{ timeout, title, ready }`) : ses voisins numériques sont des plafonds aussi.
    if (ts.isObjectLiteralExpression(node) && node.properties.some((p) => p.name && TIMEOUT_NAMES.has(p.name.getText(source)))) {
      for (const p of node.properties) {
        if (ts.isPropertyAssignment(p) && !TIMEOUT_NAMES.has(p.name.getText(source)) && evaluate(p.initializer) !== undefined) add(p, p.initializer, true);
      }
    }
    ts.forEachChild(node, visit);
  };
  visitConstants(source);
  visit(source);
  return found;
}

export function collectMarkers(root) {
  const out = [];
  const sources = testFiles(root).map((file) => [file, readFileSync(resolve(root, file), 'utf8')]);
  const exported = new Map(sources.flatMap(([, text]) => [...text.matchAll(EXPORTED)].map((m) => [m[1], Number(m[2].replaceAll('_', ''))])));
  for (const [file, text] of sources) {
    const found = NEEDS_TREE.test(text) ? ceilings(file, text, exported) : [];
    const explicit = new Set();
    text.split('\n').forEach((line, i) => {
      if (/^\s*(?:\/\/|\*)/.test(line)) return;
      const kind = classifyLine(line);
      if (!kind) return;
      if (kind !== 'plafond') return void out.push({ file, line: i + 1, kind });
      const here = found.filter((c) => !c.positional && c.line === i + 1);
      here.forEach((c) => explicit.add(c));
      // Fichier non analysé ou motif porté par une chaîne : la valeur écrite sur la ligne, à défaut la ligne.
      out.push({ file, line: i + 1, kind, ms: here.length > 0 ? here.map((c) => c.ms) : literals(line) });
    });
    for (const c of found) if (!explicit.has(c)) out.push({ file, line: c.line, kind: 'plafondArg', ms: [c.ms] });
  }
  return out;
}

export function countByFile(markers) {
  const files = {};
  for (const m of markers) {
    files[m.file] ??= {};
    if (VALUED.has(m.kind)) (files[m.file][m.kind] ??= []).push(...m.ms);
    else files[m.file][m.kind] = (files[m.file][m.kind] ?? 0) + 1;
  }
  // Valeurs triées : déplacer un test dans son fichier ne change rien au relevé.
  const ordered = (value) => (Array.isArray(value) ? [...value].sort((a, b) => String(a).localeCompare(String(b), 'en', { numeric: true })) : value);
  return Object.fromEntries(Object.keys(files).sort().map((f) => [f, Object.fromEntries(KINDS.filter((k) => files[f][k]).map((k) => [k, ordered(files[f][k])]))]));
}

/** Écarts « fichier : genre avant → après », triés. */
export function compareBaseline(current, baseline) {
  const diffs = [];
  const names = [...new Set([...Object.keys(current), ...Object.keys(baseline.fichiers ?? {})])].sort();
  for (const f of names) {
    for (const k of KINDS) {
      const a = baseline.fichiers?.[f]?.[k] ?? 0;
      const b = current[f]?.[k] ?? 0;
      const show = (value) => (Array.isArray(value) ? `[${value.join(', ')}]` : String(value));
      if (show(a) !== show(b)) diffs.push(`${f} : ${k} ${show(a)} → ${show(b)}`);
    }
  }
  return diffs;
}

const moduleKey = (file) => file.split('/').slice(0, file.startsWith('tests/') ? 2 : 3).join('/').replace(/\.[^/]*$/, '');

function totals(markers) {
  return Object.fromEntries(KINDS.map((k) => [k, markers.filter((m) => m.kind === k).length]));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
  const markers = collectMarkers(root);
  const current = countByFile(markers);
  if (process.argv.includes('--write')) {
    writeFileSync(resolve(root, BASELINE), `${JSON.stringify({ version: 1, totaux: totals(markers), fichiers: current }, null, 2)}\n`);
    console.log(`${BASELINE} réécrit`);
  } else if (process.argv.includes('--check')) {
    const diffs = compareBaseline(current, JSON.parse(readFileSync(resolve(root, BASELINE), 'utf8')));
    if (diffs.length > 0) {
      console.error(`Relevé différent de ${BASELINE} (justifier puis --write) :\n${diffs.join('\n')}`);
      process.exit(1);
    }
    console.log('relevé conforme');
  } else {
    const byModule = {};
    for (const m of markers) {
      const key = moduleKey(m.file);
      byModule[key] ??= Object.fromEntries(KINDS.map((k) => [k, 0]));
      byModule[key][m.kind] += 1;
    }
    console.log(`| Module | ${KINDS.join(' | ')} |\n|---|${KINDS.map(() => '---').join('|')}|`);
    for (const key of Object.keys(byModule).sort()) console.log(`| ${key} | ${KINDS.map((k) => byModule[key][k]).join(' | ')} |`);
    console.log(`| total | ${KINDS.map((k) => totals(markers)[k]).join(' | ')} |`);
  }
}
