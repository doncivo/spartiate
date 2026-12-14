// PLUS-0324 (méthode 7, le mutant est le seul juge) : UNE instance Vitest reste ouverte entre les mutants (API Node, sans veille).
// Le mutant courant est l'état partagé `globalThis.__plusMut`, lu par le plugin de vitest.mut.config.ts (même processus : c'est le
// processus principal qui transforme les modules ; les workers les reçoivent par RPC). Après chaque mutant : état remis à « aucun »
// puis module invalidé (graphe Vite de tous les projets et cache de transformation de Vitest), le suivant part d'un code sain.
// Mêmes verdicts que run-one.mjs : ROUGE / NON ROUGE / ABSENT / ERREUR ; un fichier qui ne se charge pas n'est jamais un ROUGE.
import console from 'node:console';
import { relative, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { createVitest } from 'vitest/node';

const CONFIG = process.env['MUT_CONFIG'] ?? 'scripts/plus-mutants/vitest.mut.config.ts';
const COMPILE = /MUTANT ABSENT|Transform failed|SyntaxError|Failed to resolve import/;

/** Ouvre l'instance (coût payé une fois). @returns {Promise<{ run: Function, close: Function, startMs: number }>} */
export async function openPersistent(opt = {}) {
  const t0 = Date.now();
  const vitest = await createVitest('test', {
    watch: false,
    run: true,
    config: resolve(CONFIG),
    bail: opt.bail ?? 1,
    maxWorkers: opt.workers ?? 2,
    coverage: { enabled: false },
    reporters: [],
  });
  await vitest.init();
  const abs = (f) => resolve(f);
  const key = (f) => abs(f).split('\\').join('/'); // le graphe Vite indexe les fichiers avec des barres obliques

  /** @param {{ mut: string, pairs: [string, string][], tests: string[] }} m */
  async function run(m) {
    const t1 = Date.now();
    const target = key(m.mut);
    globalThis.__plusMut = { file: m.mut, pairs: m.pairs };
    vitest.invalidateFile(target);
    let res;
    try {
      res = await vitest.runTestFiles(m.tests.map(abs), false);
    } finally {
      globalThis.__plusMut = { file: '', pairs: [] };
      vitest.invalidateFile(target);
    }
    const failed = [];
    const failFiles = new Set();
    let crash = false;
    let compile = false;
    let absent = false;
    for (const e of res.unhandledErrors ?? []) if (COMPILE.test(String(e?.message ?? e))) {
      absent ||= /MUTANT ABSENT/.test(String(e?.message ?? e));
      compile = true;
    }
    // `testModules` cumule les fichiers déjà joués par les mutants précédents : on ne garde que ceux de CE mutant.
    const asked = new Set(m.tests.map(key));
    const mods = res.testModules.filter((x) => asked.has(x.moduleId.split('\\').join('/')));
    for (const mod of mods) {
      for (const e of mod.errors()) {
        const msg = String(e?.message ?? '');
        if (COMPILE.test(msg)) {
          compile = true;
          absent ||= /MUTANT ABSENT/.test(msg);
        }
      }
      for (const t of mod.children.allTests('failed')) {
        failed.push(t.fullName);
        failFiles.add(relative(process.cwd(), mod.moduleId).split('\\').join('/'));
        const d = (t.result().errors ?? []).map((x) => String(x.message ?? '')).join(' ');
        if (/TypeError|Cannot read prop|is not a function/.test(d)) crash = true;
      }
    }
    const ms = Date.now() - t1;
    const files = mods.length;
    if (absent) return { verdict: 'ABSENT', tests: [], failFiles: [], files, ms, crash: false };
    if (compile) return { verdict: 'ERREUR', tests: failed, failFiles: [...failFiles], files, ms, crash };
    return { verdict: failed.length > 0 ? 'ROUGE' : 'NON ROUGE', tests: failed, failFiles: [...failFiles], files, ms, crash };
  }

  return { run, close: () => vitest.close(), startMs: Date.now() - t0 };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Usage : node scripts/plus-mutants/run-persistent.mjs <fichier JSON de mutants [{id, mut, from, to, tests}]>
  const { readFileSync } = await import('node:fs');
  const items = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const p = await openPersistent({ workers: Number(process.argv[3] ?? 2) });
  console.log(`démarrage ${(p.startMs / 1000).toFixed(1)}s`);
  for (const it of items) {
    const r = await p.run({ mut: it.mut, pairs: it.from === undefined ? [] : [[it.from, it.to]], tests: it.tests });
    console.log(`${r.verdict}\t${(r.ms / 1000).toFixed(1)}s\t${r.files}f\t${r.tests.length}t\t${it.id}`);
  }
  await p.close();
}
