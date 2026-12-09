// PLUS-0324 : enregistre dans le dépôt la liste des ids « toujours » de plus.json sur main, pour que le contrôle B2 tourne aussi en CI
// (checkout superficiel, sans `git show`). Usage : node scripts/release/plus-toujours-main.mjs [référence] (défaut : origin/main).
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import process from 'node:process';

const ref = process.argv[2] ?? 'origin/main';
const text = execFileSync('git', ['show', `${ref}:docs/refonte/inventaire/plus.json`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const ids = JSON.parse(text).elements.filter((e) => e.condition === 'toujours').map((e) => e.id).sort();
const sha = execFileSync('git', ['rev-parse', ref], { encoding: 'utf8' }).trim();
writeFileSync('docs/refonte/inventaire/plus.toujours-main.json', `${JSON.stringify({ source: `${ref}:docs/refonte/inventaire/plus.json`, commit: sha, ids }, null, 2)}\n`);
process.stdout.write(`${ids.length} ids « toujours » sur ${ref} (${sha.slice(0, 9)})\n`);
