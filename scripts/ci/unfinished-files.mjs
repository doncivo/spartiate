// CI-0321 (BL-219) : lit le journal de scripts/ci/progress-reporter.mjs et liste ce qui a commencé sans finir.
//   node scripts/ci/unfinished-files.mjs <vitest-progress.jsonl> [--slow=<secondes>]   (Markdown sur la sortie standard)
// Aucune dépendance : s'exécute même si la tranche a été tuée.
import { readFileSync } from 'node:fs';
import { console } from 'node:console';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

/** @param {string} text journal JSONL ; une ligne tronquée (processus tué en cours d'écriture) est ignorée. */
export function analyse(text, slowSeconds = 30) {
  const files = new Map();
  let last = 0;
  let ended = false;
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    let e;
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    last = Math.max(last, e.ms ?? 0);
    if (e.ev === 'run-end') ended = true;
    if (e.ev === 'file-start') files.set(e.file, { start: e.ms, cases: new Map(), end: undefined });
    const f = files.get(e.file);
    if (!f) continue;
    if (e.ev === 'file-end') f.end = e.ms;
    if (e.ev === 'case-start') f.cases.set(e.name, e.ms);
    if (e.ev === 'case-end') f.cases.delete(e.name);
  }
  const unfinished = [];
  const slow = [];
  for (const [file, f] of files) {
    if (f.end === undefined) unfinished.push({ file, since: (last - f.start) / 1000, openCases: [...f.cases.keys()] });
    else if ((f.end - f.start) / 1000 >= slowSeconds) slow.push({ file, seconds: (f.end - f.start) / 1000 });
  }
  slow.sort((a, b) => b.seconds - a.seconds);
  return { runEnded: ended, started: files.size, unfinished, slow, lastEventSeconds: last / 1000 };
}

export function toMarkdown(r) {
  const out = [`### Fichiers Vitest commencés mais non terminés (${r.unfinished.length})`, ''];
  out.push(`Tranche terminée normalement : ${r.runEnded ? 'oui' : 'non'} ; fichiers commencés : ${r.started} ; dernier événement à ${r.lastEventSeconds.toFixed(0)} s.`, '');
  for (const u of r.unfinished) out.push(`- \`${u.file}\` depuis ${u.since.toFixed(0)} s${u.openCases.length ? ` ; test en cours : ${u.openCases.map((c) => `« ${c} »`).join(', ')}` : ' ; aucun test en cours (chargement ou hook)'}`);
  if (r.slow.length) {
    out.push('', '### Fichiers les plus lents', '');
    for (const s of r.slow.slice(0, 15)) out.push(`- \`${s.file}\` : ${s.seconds.toFixed(1)} s`);
  }
  return out.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [path, ...rest] = process.argv.slice(2);
  if (!path) {
    console.error('usage : node scripts/ci/unfinished-files.mjs <vitest-progress.jsonl> [--slow=<secondes>]');
    process.exit(2);
  }
  const slowArg = rest.find((a) => a.startsWith('--slow='));
  let text = '';
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    console.log(`Journal de progression absent : ${path}`);
    process.exit(0);
  }
  console.log(toMarkdown(analyse(text, slowArg ? Number(slowArg.slice(7)) : 30)));
}
