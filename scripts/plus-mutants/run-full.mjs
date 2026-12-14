// PLUS-0324 (méthode 7) : passe complète sur UNE instance persistante, part k de N des mutants distincts de docs/refonte/inventaire/plus-mutants.specs.json.
// Usage : node scripts/plus-mutants/run-full.mjs <k> <N> ; reprise : relancer (les lignes déjà écrites dans .codex-tmp/full.jsonl sont sautées).
//   p1 : sélection voisine (<Composant>.*.test.tsx), bail 1.
//   p2 : les NON ROUGE de p1 rejoués avec la sélection LARGE (graphe d'import) ; survivant réel = encore NON ROUGE.
//   p3 : les ROUGE rejoués une seconde fois sur les fichiers de leur test en échec ; pas ROUGE deux fois avec le même test = INSTABLE.
// Une ligne par mutant distinct : { phase, id (premier), ids, verdict, ms, files, tests, failFiles, crash, sel }.
import { setTimeout } from 'node:timers';
import console from 'node:console';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import process from 'node:process';
import { buildNearSelector, buildSelector } from './graph.mjs';
import { openPersistent } from './run-persistent.mjs';

const [k, N] = [Number(process.argv[2] ?? 0), Number(process.argv[3] ?? 1)];
const OUT = '.codex-tmp/full.jsonl';
const specs = JSON.parse(readFileSync('docs/refonte/inventaire/plus-mutants.specs.json', 'utf8')).filter((s) => s.mut);
const groups = new Map();
for (const s of specs) {
  const g = [s.mut, s.from, s.to].join('\u0001');
  if (!groups.has(g)) groups.set(g, { gid: g, ids: [], mut: s.mut, from: s.from, to: s.to });
  groups.get(g).ids.push(s.id);
}
const mine = [...groups.values()].filter((_, i) => i % N === k);
const near = buildNearSelector();
const wide = buildSelector();
const lines = () => (existsSync(OUT) ? readFileSync(OUT, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const state = () => {
  const m = new Map();
  for (const r of lines()) m.set(`${r.phase}|${r.ids[0]}`, r);
  return m;
};
const recycle = process.env['RECYCLE'] === undefined ? null : Number(process.env['RECYCLE']);
let played = 0;
const p = await openPersistent({ workers: 1 });
const play = async (phase, g, tests) => {
  // La garde PlusScreen.inventory.test.tsx lit plus-mutants.tsv (la table que cette passe écrit) : elle n'est jamais juge d'un mutant
  // (11/12 : table partielle poussée, la garde rouge sans mutant a donné 40 faux ROUGE en p2, retirés et rejoués).
  tests = tests.filter((t) => !t.endsWith('PlusScreen.inventory.test.tsx'));
  let r;
  const dog = new Promise((res) => setTimeout(() => res('TIMEOUT'), 10 * 60_000).unref());
  const t0 = Date.now();
  try {
    r = await Promise.race([p.run({ mut: g.mut, pairs: [[g.from, g.to]], tests }), dog]);
  } catch (e) {
    r = { verdict: 'ERREUR', tests: [String(e?.message ?? e).slice(0, 200)], failFiles: [], files: 0, ms: Date.now() - t0, crash: false };
  }
  if (r === 'TIMEOUT') {
    appendFileSync(OUT, `${JSON.stringify({ phase, id: g.ids[0], ids: g.ids, verdict: 'ERREUR', ms: Date.now() - t0, files: 0, tests: ['TIMEOUT 10 min'], failFiles: [], crash: false, sel: tests.length })}\n`);
    process.exit(3); // le lanceur relance : l'instance est peut-être bloquée par une boucle infinie du mutant
  }
  const rec = { phase, id: g.ids[0], ids: g.ids, verdict: r.verdict, ms: r.ms, files: r.files, tests: r.tests, failFiles: r.failFiles, crash: r.crash, sel: tests.length };
  appendFileSync(OUT, `${JSON.stringify(rec)}\n`);
  // Mémoire (décision d'Ali du 11/12) : RECYCLE=n arrête l'instance après n mutants (sortie 4), le lanceur la rouvre et reprend.
  if (recycle !== null && ++played >= recycle) {
    console.log(`${phase}\t${r.verdict}\t${(r.ms / 1000).toFixed(0)}s\t${g.ids[0]}`);
    await p.close();
    process.exit(4);
  }
  console.log(`${phase}\t${r.verdict}\t${(r.ms / 1000).toFixed(0)}s\t${g.ids[0]}`);
  return rec;
};

let st = state();
for (const g of mine) if (!st.has(`p1|${g.ids[0]}`)) await play('p1', g, near(g.mut));
st = state();
for (const g of mine) {
  const r1 = st.get(`p1|${g.ids[0]}`);
  if (r1?.verdict === 'NON ROUGE' && !st.has(`p2|${g.ids[0]}`)) await play('p2', g, wide(g.mut));
}
st = state();
// Contrôle 2 (décision d'Ali du 11/12) : si P3_SAMPLE=n est posé, p3 ne rejoue qu'un échantillon tiré au hasard de n ROUGE par
// instance (rang = sha1 de « PLUS-0324|id », reproductible) ; un seul INSTABLE dans l'échantillon impose de tout rejouer (P3_SAMPLE absent).
const sampleN = process.env['P3_SAMPLE'] === undefined ? null : Number(process.env['P3_SAMPLE']);
const rank = (id) => createHash('sha1').update(`PLUS-0324|${id}`).digest('hex');
const firstRed = (g) => {
  const r1 = st.get(`p1|${g.ids[0]}`);
  const r2 = st.get(`p2|${g.ids[0]}`);
  return r1?.verdict === 'ROUGE' ? r1 : r2?.verdict === 'ROUGE' ? r2 : null;
};
const reds = mine.filter((g) => firstRed(g) !== null);
const p3set = sampleN === null ? reds : [...reds].sort((a, b) => (rank(a.ids[0]) < rank(b.ids[0]) ? -1 : 1)).slice(0, sampleN);
for (const g of p3set) {
  if (!st.has(`p3|${g.ids[0]}`)) await play('p3', g, firstRed(g).failFiles);
}
await p.close();
process.exit(0);
