/* global process, console */
// AUDIT-CI (CI-1) : la release PC publiée n'est marquée « latest » que si aucune version PC supérieure n'est déjà publiée.
// Usage : node latest-flag.mjs <X.Y.Z> <releases.json> ; le fichier est la réponse de `gh release list --json tagName`.
// Imprime « true » ou « false » (valeur de `--latest=`). Les tags ios-v* ne comptent pas : ils ne portent pas latest.json.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const parse = (version) => /^(\d+)\.(\d+)\.(\d+)$/.exec(version)?.slice(1).map(Number);
const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** @returns {{ latest: boolean, higher: string | undefined }} */
export function latestFlag(version, releases) {
  const mine = parse(String(version));
  if (!mine) throw new Error(`Version invalide : ${String(version)}`);
  if (!Array.isArray(releases)) throw new Error('Liste des publications illisible');
  const higher = releases
    .map((r) => /^v(\d+\.\d+\.\d+)$/.exec(String(r?.tagName))?.[1])
    .filter((v) => v !== undefined && compare(parse(v), mine) > 0)
    .sort((a, b) => compare(parse(b), parse(a)))[0];
  return { latest: higher === undefined, higher };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [version, file] = process.argv.slice(2);
  try {
    const { latest, higher } = latestFlag(version, JSON.parse(readFileSync(file, 'utf8')));
    if (!latest) console.error(`::warning::La version ${higher} est déjà publiée : ${version} n'est pas marquée « latest ».`);
    console.log(String(latest));
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}
