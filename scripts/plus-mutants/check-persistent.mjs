// PLUS-0324 : contrôles de justesse de run-persistent.mjs (a : base verte ; b : mutant tué ROUGE ; c : base reverte ; d : survivants NON ROUGE).
// Usage : node scripts/plus-mutants/check-persistent.mjs [workers]
import process from 'node:process';
import console from 'node:console';
import { readFileSync } from 'node:fs';
import { buildNearSelector } from './graph.mjs';
import { openPersistent } from './run-persistent.mjs';

const specs = JSON.parse(readFileSync('docs/refonte/inventaire/plus-mutants.specs.json', 'utf8'));
const testsOf = buildNearSelector();
const byId = (id) => specs.find((s) => s.id === id);
const p = await openPersistent({ workers: Number(process.argv[2] ?? 2) });
console.log(`démarrage ${(p.startMs / 1000).toFixed(1)}s`);
const go = async (label, s, tests = testsOf(s.mut)) => {
  const r = await p.run({ mut: s.mut, pairs: s.from === undefined ? [] : [[s.from, s.to]], tests });
  console.log(`${label}\t${r.verdict}\t${(r.ms / 1000).toFixed(1)}s\t${r.files} fichiers\t${r.tests.length} tests en échec\t${s.id ?? ''}\t${r.tests.join(" || ").slice(0, 200)}`);
  return r;
};
const base = byId('plus.accueil-iphone.groupe-moi.profil-resume-aujourdhui');
const rows = readFileSync('docs/refonte/inventaire/plus-mutants.tsv', 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t'));
const tests = rows.find((r) => r[0] === base.id)[3].split(','); // tests consignés pour ce mutant tué (run-one.mjs)
await go('a base', { mut: base.mut }, tests);
await go('b tué', base, tests);
await go('c base', { mut: base.mut }, tests);
// Le titre n'est tué que par PlusErgo02 (hors des tests voisins de PlusHome) : contrôle de la sélection large.
await go('b2 titre', byId('plus.accueil-iphone.ecran.titre'), ['src/features/settings/PlusErgo02.test.tsx']);
await go('c2 base', { mut: base.mut }, tests);
await go('d survivant 1', byId('plus.accueil-iphone.ecran.erreur-reglages-enregistrement'));
await go('d survivant 2', byId('plus.accueil-pc.panneau.panneau-raccourcis'));
await p.close();
process.exit(0);
