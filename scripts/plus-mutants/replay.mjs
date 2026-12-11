// PLUS-0324 : rejoue les mutants de docs/refonte/inventaire/plus-mutants.tsv (un par id) et exige ROUGE pour chacun.
// Usage, à la racine du dépôt : node scripts/plus-mutants/replay.mjs [filtre d'id]. Sortie non nulle si un mutant survit.
import { spawnSync } from 'node:child_process';
import console from 'node:console';
import process from 'node:process';
import { readFileSync } from 'node:fs';

const filter = process.argv[2] ?? '';
const rows = readFileSync('docs/refonte/inventaire/plus-mutants.tsv', 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t'));
let survivors = 0;
for (const [id, file, from, tests] of rows) {
  if (!id.includes(filter)) continue;
  const to = from.replace(/(\w+)(\W*)$/, '$1__MUT$2');
  const r = spawnSync('npx', ['vitest', 'run', '--coverage.enabled=false', '--config', 'scripts/plus-mutants/vitest.mut.config.ts', ...tests.split(','), '-t', `"${id}"`], {
    encoding: 'utf8', shell: true, env: { ...process.env, MUT_FILE: file, MUT_PAIRS: JSON.stringify([[from, to]]) },
  });
  const txt = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  const red = /Tests\s+\d+ failed/.test(txt) && !/MUTANT ABSENT/.test(txt);
  if (!red) survivors++;
  console.log(`${red ? 'ROUGE' : 'NON ROUGE'}\t${id}`);
}
if (survivors > 0) {
  console.error(`${survivors} mutant(s) non rouge(s)`);
  process.exit(1);
}
