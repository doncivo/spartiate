#!/usr/bin/env node
/* global process, console */
// VIDEO-0340 (D-1194, D-51) : lien vidéo proposé de chaque exercice embarqué, règle R1 relue par Ali (docs/VIDEO-0340-liens.md) : recherche YouTube
// construite depuis le premier nom anglais (`aliasesEn[0]`) suivi de « exercise technique ». Aucune vidéo précise, aucun appel réseau.
// `node scripts/content/video-links.mjs --write` réécrit le champ `videoUrl` de content/exercises/exercises.json (placé après `media`).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function videoSearchUrl(aliasEn) {
  return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(`${aliasEn} exercise technique`).replace(/%20/g, '+');
}

/** Exercice avec `videoUrl` juste après `media` (ordre des clés stable, diff lisible). */
export function withVideoUrl(exercise) {
  const out = {};
  for (const [key, value] of Object.entries(exercise)) {
    if (key === 'videoUrl') continue;
    out[key] = value;
    if (key === 'media') out.videoUrl = videoSearchUrl(exercise.aliasesEn[0]);
  }
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'content', 'exercises', 'exercises.json');
  const text = readFileSync(file, 'utf8');
  const json = JSON.parse(text);
  json.exercises = json.exercises.map(withVideoUrl);
  const indent = /^\{\n( +)"/.exec(text)?.[1] ?? '  ';
  const next = JSON.stringify(json, null, indent) + (text.endsWith('\n') ? '\n' : '');
  if (process.argv.includes('--write')) writeFileSync(file, next);
  console.log(`${json.exercises.length} liens ${process.argv.includes('--write') ? 'écrits' : 'calculés'}`);
}
