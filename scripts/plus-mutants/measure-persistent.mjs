// PLUS-0324 : mesure d'une instance persistante sur une part des mutants de docs/refonte/inventaire/plus-mutants.specs.json.
// Usage : node scripts/plus-mutants/measure-persistent.mjs <indices séparés par des virgules> [workers]
import process from 'node:process';
import console from 'node:console';
import { readFileSync } from 'node:fs';
import { buildNearSelector } from './graph.mjs';
import { openPersistent } from './run-persistent.mjs';

const specs = JSON.parse(readFileSync('docs/refonte/inventaire/plus-mutants.specs.json', 'utf8'));
const testsOf = buildNearSelector();
const idx = process.argv[2].split(',').map(Number);
const p = await openPersistent({ workers: Number(process.argv[3] ?? 2) });
console.log(`démarrage ${(p.startMs / 1000).toFixed(1)}s`);
for (const i of idx) {
  const s = specs[i];
  const r = await p.run({ mut: s.mut, pairs: [[s.from, s.to]], tests: testsOf(s.mut) });
  console.log(`${r.verdict}\t${(r.ms / 1000).toFixed(1)}s\t${r.files}f\t${s.id}`);
}
process.exit(0);
