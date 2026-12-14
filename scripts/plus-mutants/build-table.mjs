// PLUS-0324 : écrit docs/refonte/inventaire/plus-mutants.tsv à partir de .codex-tmp/full.jsonl (run-full.mjs) et de specs.json.
// Colonnes : id, fichier muté, de (JSON), vers (JSON), tests rouges (noms, séparés par « || »), résultat, fichiers de test (virgules).
// Résultat : ROUGE (rouge ; pour un survivant ou un INSTABLE, rouge au rejeu en sélection large après ses tests ; rouge deux fois avec le même test s'il est dans l'échantillon du contrôle 2) | INSTABLE | EN ATTENTE (contrôle 1 pas encore joué) | SURVIVANT (NON ROUGE aussi en sélection large) | ABSENT | ERREUR | ÉCARTÉ.
import console from 'node:console';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { buildSelector } from './graph.mjs';

const all = JSON.parse(readFileSync('docs/refonte/inventaire/plus-mutants.specs.json', 'utf8'));
const rec = new Map();
for (const l of readFileSync('.codex-tmp/full.jsonl', 'utf8').split('\n').filter(Boolean)) {
  const r = JSON.parse(l);
  rec.set(`${r.phase}|${r.id}`, r);
}
// Survivants rejoués après leurs tests (run-survivors.mjs, sélection large) : leur verdict final remplace celui des contrôles 1 et 2.
const surv = new Map();
for (const l of existsSync('.codex-tmp/surv.jsonl') ? readFileSync('.codex-tmp/surv.jsonl', 'utf8').split('\n').filter(Boolean) : []) {
  const r = JSON.parse(l);
  surv.set(r.id, r);
}
const wide = buildSelector();
const clean = (s) => s.replace(/[\t\r\n]+/g, ' ');
const out = ['id\tfichier muté\tchaîne mutée\tvers\ttests rouges\trésultat\tfichiers de test'];
const stats = {};
for (const s of all) {
  let row;
  if (!s.mut) row = [s.id, '', '""', '""', '', 'ÉCARTÉ', ''];
  else {
    const first = all.find((x) => x.mut === s.mut && x.from === s.from && x.to === s.to).id;
    const p1 = rec.get(`p1|${first}`);
    const p2 = rec.get(`p2|${first}`);
    const p3 = rec.get(`p3|${first}`);
    const red = p1?.verdict === 'ROUGE' ? p1 : p2?.verdict === 'ROUGE' ? p2 : null;
    let res;
    let src;
    if (p1 === undefined) {
      res = 'ERREUR';
      src = { tests: ['non joué'], failFiles: [] };
    }
    else if (red !== null) {
      src = red;
      // Contrôle 2 par échantillon (Ali, 11/12) : un ROUGE hors échantillon (pas de p3) reste ROUGE ; INSTABLE seulement si le rejeu le dément.
      res = p3 === undefined || (p3.verdict === 'ROUGE' && p3.tests.some((t) => red.tests.includes(t))) ? 'ROUGE' : 'INSTABLE';
    } else if (p1.verdict === 'NON ROUGE') {
      res = p2 === undefined ? 'EN ATTENTE' : p2.verdict === 'NON ROUGE' ? 'SURVIVANT' : 'ERREUR';
      src = { tests: [], failFiles: wide(s.mut) };
    }
    else {
      res = p1.verdict;
      src = { tests: p1.tests, failFiles: [] };
    }
    // 7e relecture : ROUGE obtenu seulement par un plantage (TypeError…) = mutant non détecté.
    if (res === 'ROUGE' && (src.crash || p3?.crash)) res = 'PLANTAGE';
    const fin = surv.get(first);
    if (fin !== undefined) {
      res = fin.verdict !== 'ROUGE' ? 'SURVIVANT' : fin.crash ? 'PLANTAGE' : 'ROUGE';
      src = { tests: fin.tests, failFiles: fin.failFiles?.length ? fin.failFiles : wide(s.mut) };
    }
    // 8e relecture : les fichiers qui portent l'id sont aussi cités en tête.
    const carries = (f, id) => existsSync(f) && readFileSync(f, 'utf8').includes(id);
    const cited = [...src.tests].sort((a, b) => Number(b.includes(s.id)) - Number(a.includes(s.id)));
    row = [s.id, s.mut, JSON.stringify(s.from), JSON.stringify(s.to), clean(cited.join(' || ')), res, [...src.failFiles].sort((a, b) => Number(carries(b, s.id)) - Number(carries(a, s.id))).join(',')];
  }
  stats[row[5]] = (stats[row[5]] ?? 0) + 1;
  out.push(row.join('\t'));
}
writeFileSync('docs/refonte/inventaire/plus-mutants.tsv', `${out.join('\n')}\n`);
console.log(stats);
