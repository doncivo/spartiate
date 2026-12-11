// PLUS-0324, méthode 7 (le mutant est le seul juge) : rejoue les mutants de docs/refonte/inventaire/plus-mutants.tsv et exige ROUGE.
// Usage, à la racine du dépôt : node scripts/plus-mutants/replay.mjs [filtre d'id]. Sortie non nulle si un mutant n'est pas rouge.
// Les tests joués sont ceux de la colonne « fichiers de test » (sélection par le graphe d'import, puis par exécution : voir la fiche), SANS filtre -t.
import console from 'node:console';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { runMutant } from './run-one.mjs';

const filter = process.argv[2] ?? '';
const rows = readFileSync('docs/refonte/inventaire/plus-mutants.tsv', 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t'));
const seen = new Map();
let bad = 0;
for (const [id, file, from, to, , result, tests] of rows) {
  if (!id.includes(filter) || result !== 'ROUGE') continue;
  const key = [file, from, to].join('\t');
  if (!seen.has(key)) {
    const r = runMutant({ mut: file, pairs: [[JSON.parse(from), JSON.parse(to)]], tests: tests.split(',') });
    seen.set(key, r);
  }
  const r = seen.get(key);
  if (r.verdict !== 'ROUGE') bad++;
  console.log(`${r.verdict}\t${id}`);
}
if (bad > 0) {
  console.error(`${bad} mutant(s) non rouge(s)`);
  process.exit(1);
}
