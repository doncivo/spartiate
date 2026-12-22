/* global process, console */
// CI-PUB (C-172) : le check « suite verte » du SHA d'un tag doit être vert avant toute compilation de publication.
// AUDIT-CI (CI-2) : ce SHA doit aussi être dans main (une tête de PR verte porte le même check).
// Usage : node check-suite-verte.mjs <check-runs.json> <sha> <compare.json> ; le premier fichier est la liste `check_runs` de
// `gh api repos/<dépôt>/commits/<sha>/check-runs`, le troisième argument (`<compare.json>`) la réponse de `gh api repos/<dépôt>/compare/<sha>...main`.
// Code de sortie 1 et message clair sinon.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const CHECK_NAME = 'suite verte';

/** @returns {{ ok: boolean, message: string }} */
export function evaluateSuiteVerte(runs, sha = '') {
  const label = sha ? ` sur ${sha.slice(0, 12)}` : '';
  const list = Array.isArray(runs) ? runs.filter((r) => r && r.name === CHECK_NAME) : [];
  if (list.length === 0) {
    return { ok: false, message: `Check « ${CHECK_NAME} » absent${label} : publication refusée (la suite doit avoir tourné sur ce commit de main).` };
  }
  const latest = [...list].sort((a, b) => String(b.started_at ?? '').localeCompare(String(a.started_at ?? '')))[0];
  if (latest.status !== 'completed') {
    return { ok: false, message: `Check « ${CHECK_NAME} »${label} pas terminé (${latest.status}) : attendre la fin de la suite puis relancer.` };
  }
  if (latest.conclusion !== 'success') {
    return { ok: false, message: `Check « ${CHECK_NAME} »${label} non vert (${latest.conclusion}) : publication refusée.` };
  }
  return { ok: true, message: `Check « ${CHECK_NAME} » vert${label}.` };
}

/** `compare` : réponse de compare/<sha>...main ; son `status` décrit main par rapport au SHA. @returns {{ ok: boolean, message: string }} */
export function evaluateDansMain(compare, sha = '') {
  const label = sha ? sha.slice(0, 12) : 'du tag';
  const status = compare?.status;
  if (status === 'identical' || status === 'ahead') return { ok: true, message: `Commit ${label} présent dans main.` };
  return { ok: false, message: `Commit ${label} hors de main (${String(status ?? 'comparaison illisible')}) : publication refusée, le tag doit viser un commit fusionné dans main.` };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [file, sha, compareFile] = process.argv.slice(2);
  if (!file || !compareFile) {
    console.error('Usage : node check-suite-verte.mjs <check-runs.json> <sha> <compare.json>');
    process.exit(2);
  }
  const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
  const main = evaluateDansMain(readJson(compareFile), sha);
  const result = main.ok ? evaluateSuiteVerte(readJson(file), sha) : main;
  if (result.ok) console.log(result.message);
  else {
    console.error(`::error::${result.message}`);
    process.exit(1);
  }
}
