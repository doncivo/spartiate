// PLUS-0324 (méthode 7), contrôle 2 (décision d'Ali du 11/12) : 20 ROUGE tirés au hasard (rang sha1 de « PLUS-0324-one|id »,
// reproductible), rejoués par run-one.mjs (un processus Vitest neuf par mutant, l'ancienne méthode) sur les fichiers de leur test en échec.
// Usage, à la racine du dépôt, après run-full.mjs : node scripts/plus-mutants/sample-one.mjs [n=20]. Sortie non nulle si un seul n'est pas ROUGE.
import console from 'node:console';
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import process from 'node:process';
import { runMutant } from './run-one.mjs';

const n = Number(process.argv[2] ?? 20);
const specs = JSON.parse(readFileSync('docs/refonte/inventaire/plus-mutants.specs.json', 'utf8'));
const byId = new Map(specs.map((s) => [s.id, s]));
const rows = readFileSync('.codex-tmp/full.jsonl', 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const first = new Map();
for (const r of rows) if ((r.phase === 'p1' || r.phase === 'p2') && r.verdict === 'ROUGE' && !first.has(r.id)) first.set(r.id, r);
const rank = (id) => createHash('sha1').update(`PLUS-0324-one|${id}`).digest('hex');
const pick = [...first.keys()].sort((a, b) => (rank(a) < rank(b) ? -1 : 1)).slice(0, n);
let bad = 0;
for (const id of pick) {
  const s = byId.get(id);
  const r = runMutant({ mut: s.mut, pairs: [[s.from, s.to]], tests: first.get(id).failFiles });
  if (r.verdict !== 'ROUGE') bad++;
  appendFileSync('.codex-tmp/sample-one.jsonl', `${JSON.stringify({ id, verdict: r.verdict, ms: r.ms, tests: r.tests })}\n`);
  console.log(`${r.verdict}\t${(r.ms / 1000).toFixed(0)}s\t${id}`);
}
console.log(`${pick.length - bad}/${pick.length} ROUGE par run-one.mjs`);
process.exit(bad > 0 ? 1 : 0);
