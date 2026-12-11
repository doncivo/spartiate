// PLUS-0324 (méthode 7, le mutant est le seul juge) : joue UN mutant en mémoire et rend son verdict.
// Tests joués : ceux que le graphe d'import désigne pour le fichier qui affiche l'élément (graph.mjs), SANS filtre -t, SANS liaison déclarée.
// ROUGE = au moins un TEST (pas un fichier qui ne se charge pas) échoue, et aucune erreur n'est « MUTANT ABSENT » ni une erreur de compilation.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';

const CONFIG = process.env['MUT_CONFIG'] ?? 'scripts/plus-mutants/vitest.mut.config.ts';
let seq = 0;

function vitest(env, tests, workers) {
  const dir = join(tmpdir(), 'plus-mutants');
  mkdirSync(dir, { recursive: true });
  const out = join(dir, `${process.pid}-${seq++}.json`);
  const t0 = Date.now();
  const r = spawnSync('npx', ['vitest', 'run', '--coverage.enabled=false', '--bail=1', `--maxWorkers=${workers}`, '--config', CONFIG, '--reporter=json', `--outputFile=${out}`], {
    encoding: 'utf8',
    shell: true,
    maxBuffer: 1 << 28,
    env: { ...process.env, ...env, MUT_TESTS: JSON.stringify(tests) },
  });
  return { r, out, ms: Date.now() - t0 };
}

/**
 * @param {{ mut: string, pairs: [string, string][], tests: string[] }} m
 * @param {{ workers?: number }} [opt]
 */
export function runMutant(m, opt = {}) {
  const { r, out, ms } = vitest({ MUT_FILE: m.mut, MUT_PAIRS: JSON.stringify(m.pairs) }, m.tests, opt.workers ?? 2);
  const text = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  if (/MUTANT ABSENT/.test(text)) return { verdict: 'ABSENT', tests: [], files: 0, ms, crash: false };
  if (!existsSync(out)) return { verdict: 'ERREUR', tests: [], files: 0, ms, crash: false };
  const json = JSON.parse(readFileSync(out, 'utf8'));
  rmSync(out);
  const failed = [];
  let crash = false;
  let compile = false;
  for (const f of json.testResults ?? []) {
    if (/MUTANT ABSENT|Transform failed|SyntaxError|Failed to resolve import/.test(f.message ?? '')) compile = true;
    for (const a of f.assertionResults ?? []) {
      if (a.status !== 'failed') continue;
      failed.push(a.fullName);
      if (/TypeError|Cannot read prop|is not a function/.test((a.failureMessages ?? []).join(' '))) crash = true;
    }
  }
  const files = (json.testResults ?? []).length;
  if (compile) return { verdict: 'ERREUR', tests: failed, files, ms, crash };
  return { verdict: failed.length > 0 ? 'ROUGE' : 'NON ROUGE', tests: failed, files, ms, crash };
}

/** Passe de trace (sans mutation) : TRACE_SPECS = [{ mut, lits }], les accès sont écrits dans `traceOut`. */
export function runTrace(specs, tests, traceOut, workers = 2) {
  const { r, ms } = vitest({ TRACE_SPECS: JSON.stringify(specs), TRACE_OUT: traceOut }, tests, workers);
  return { status: r.status, ms, tail: `${r.stdout ?? ''}${r.stderr ?? ''}`.slice(-2000) };
}
