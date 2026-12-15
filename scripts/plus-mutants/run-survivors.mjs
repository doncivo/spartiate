// PLUS-0324 (14/12) : juge final des survivants du contrôle 1 (p2 NON ROUGE ou ERREUR dans .codex-tmp/full.jsonl), rejoués après
// l'ajout de leurs tests avec la sélection LARGE (graphe d'import), sur une instance persistante, sans filtre -t.
// Usage, à la racine du dépôt : node scripts/plus-mutants/run-survivors.mjs <k> <N> ; écrit .codex-tmp/surv.jsonl (reprise : lignes déjà
// écrites sautées). Sortie 4 après RECYCLE mutants (le lanceur relance), 0 à la fin.
import console from 'node:console';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import process from 'node:process';
import { buildSelector } from './graph.mjs';
import { openPersistent } from './run-persistent.mjs';

const [k, N] = [Number(process.argv[2] ?? 0), Number(process.argv[3] ?? 1)];
const OUT = '.codex-tmp/surv.jsonl';
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const specs = new Map(JSON.parse(readFileSync('docs/refonte/inventaire/plus-mutants.specs.json', 'utf8')).map((s) => [s.id, s]));
// Avec eux, les INSTABLE du contrôle 2 (p3 NON ROUGE : ROUGE au contrôle 1 par l'échec fortuit d'un autre test).
const surv = read('.codex-tmp/full.jsonl').filter((r) => (r.phase === 'p2' || r.phase === 'p3') && r.verdict !== 'ROUGE');
const done = new Set(read(OUT).map((r) => r.id));
// 7e relecture : IDS=a,b,c rejoue ces ids (ligne nouvelle, la dernière fait foi), avec NOBAIL=1 tous les tests sont joués.
const only = process.env['IDS'] ? new Set(process.env['IDS'].split(',')) : null;
const pool = only ? [...only].map((id) => ({ id, ids: [id] })) : surv.filter((r) => !done.has(r.id));
const mine = pool.filter((_, i) => i % N === k);
const wide = buildSelector();
const recycle = process.env['RECYCLE'] === undefined ? null : Number(process.env['RECYCLE']);
const p = await openPersistent({ workers: 1, bail: process.env['NOBAIL'] === '1' ? 0 : 1 });
let played = 0;
for (const r0 of mine) {
  const s = specs.get(r0.id);
  const tests = wide(s.mut).filter((t) => !t.endsWith('PlusScreen.inventory.test.tsx'));
  const t0 = Date.now();
  let r;
  try {
    r = await p.run({ mut: s.mut, pairs: [[s.from, s.to]], tests });
  } catch (e) {
    r = { verdict: 'ERREUR', tests: [String(e?.message ?? e).slice(0, 200)], ms: Date.now() - t0 };
  }
  appendFileSync(OUT, `${JSON.stringify({ id: r0.id, ids: r0.ids, verdict: r.verdict, ms: r.ms, tests: r.tests, failFiles: r.failFiles ?? [], crash: r.crash ?? false, nobail: process.env['NOBAIL'] === '1', sel: tests.length })}\n`);
  console.log(`${r.verdict}\t${(r.ms / 1000).toFixed(0)}s\t${r0.id}`);
  if (recycle !== null && ++played >= recycle) {
    await p.close();
    process.exit(4);
  }
}
await p.close();
process.exit(0);
