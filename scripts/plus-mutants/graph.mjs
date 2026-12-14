// PLUS-0324, méthode 7 : sélection MÉCANIQUE des tests d'un mutant par le graphe d'import (aucune liaison déclarée, aucun filtre -t).
// Tests retenus pour un fichier muté F : tous les fichiers *.test.ts(x) qui importent F, directement ou transitivement (import statique,
// import() dynamique, vi.mock), restreints à src/features/settings, src/features/sync, tests/unit/settings et au dossier de F.
import { readdirSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';

const ROOTS = ['src', 'tests', 'scripts'];
const SCOPES = ['src/features/settings/', 'src/features/sync/', 'tests/unit/settings/'];

function walk(dir, out) {
  for (const n of readdirSync(dir, { withFileTypes: true })) {
    if (n.name === 'node_modules' || n.name.startsWith('.')) continue;
    const p = `${dir}/${n.name}`;
    if (n.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|mjs)$/.test(n.name)) out.push(p);
  }
}

/** @returns {(file: string) => string[]} fonction qui rend les fichiers de test sélectionnés pour un fichier muté. */
export function buildSelector() {
  const files = [];
  for (const r of ROOTS) walk(r, files);
  const all = new Set(files);
  const resolve = (from, spec) => {
    if (!spec.startsWith('.')) return null;
    const b = posix.normalize(posix.join(posix.dirname(from), spec));
    for (const c of [b, `${b}.ts`, `${b}.tsx`, `${b}/index.ts`, `${b}/index.tsx`, b.replace(/\.js$/, '.ts'), b.replace(/\.js$/, '.tsx')]) if (all.has(c)) return c;
    return null;
  };
  const rev = new Map();
  const re = /(?:from\s+|import\s*\(\s*|import\s+|vi\.mock\(\s*|vi\.importActual\(\s*)['"]([^'"]+)['"]/g;
  for (const f of files) {
    const s = readFileSync(f, 'utf8');
    for (const m of s.matchAll(re)) {
      const r = resolve(f, m[1]);
      if (r === null) continue;
      if (!rev.has(r)) rev.set(r, new Set());
      rev.get(r).add(f);
    }
  }
  return (file) => {
    const seen = new Set([file]);
    const stack = [file];
    while (stack.length > 0) {
      const x = stack.pop();
      for (const y of rev.get(x) ?? []) if (!seen.has(y)) {
        seen.add(y);
        stack.push(y);
      }
    }
    const scopes = [...SCOPES, `${posix.dirname(file)}/`];
    return [...seen].filter((f) => /\.test\.tsx?$/.test(f) && scopes.some((s) => f.startsWith(s))).sort();
  };
}

/** Tests de l'écran : ceux qui portent le nom du composant à côté de lui (`<Composant>.*.test.tsx`) ; à défaut, toute la sélection du graphe. */
export function buildNearSelector() {
  const sel = buildSelector();
  return (mut) => {
    const all = sel(mut);
    const dir = mut.slice(0, mut.lastIndexOf('/') + 1);
    const base = mut.split('/').pop().replace(/\.tsx?$/, '');
    const near = all.filter((t) => t.startsWith(`${dir}${base}.`));
    return near.length > 0 ? near : all;
  };
}
