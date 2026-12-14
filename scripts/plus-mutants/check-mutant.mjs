// PLUS-0324 (tests des survivants, 14/12) : joue UN mutant de docs/refonte/inventaire/plus-mutants.specs.json, en mémoire (aucun fichier touché sur disque),
// contre les fichiers de test donnés, SANS filtre -t. Usage, à la racine du dépôt :
//   node scripts/plus-mutants/check-mutant.mjs <id> <fichier de test> [autres fichiers…]
// Écrit le verdict (ROUGE attendu) et sort en 1 si le mutant n'est pas ROUGE. Le juge final reste la sélection large (run-survivors.mjs).
import console from 'node:console';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { runMutant } from './run-one.mjs';

const [id, ...tests] = process.argv.slice(2);
if (!id || tests.length === 0) {
  console.error('usage : node scripts/plus-mutants/check-mutant.mjs <id> <fichier de test>…');
  process.exit(2);
}
const spec = JSON.parse(readFileSync('docs/refonte/inventaire/plus-mutants.specs.json', 'utf8')).find((s) => s.id === id);
if (!spec?.mut) {
  console.error(`mutant inconnu : ${id}`);
  process.exit(2);
}
const r = runMutant({ mut: spec.mut, pairs: [[spec.from, spec.to]], tests }, { workers: 1 });
const verdict = r.verdict === 'ROUGE' && r.crash ? 'PLANTAGE' : r.verdict; // 7e relecture : un plantage ne prouve rien
console.log(`${verdict}\t${id}\t${(r.ms / 1000).toFixed(0)}s\t${(r.tests ?? []).slice(0, 2).join(' | ')}`);
process.exit(verdict === 'ROUGE' ? 0 : 1);
