// Comptage des tests par job pour le résumé de tests.yml.
//   node scripts/ci/test-counts.mjs write <vitest|playwright|cargo> <fichier de rapport> <sortie.json> <étiquette>
//   node scripts/ci/test-counts.mjs summary <dossier de sorties>   (Markdown sur la sortie standard)
//   node scripts/ci/test-counts.mjs check <dossier de sorties> <baseline.json>   (code 1 si un nombre de tests baisse sans ligne nommée)
// Aucune dépendance : s'exécute avant ou sans `npm ci`.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const [mode, ...args] = process.argv.slice(2);

// CI-0311c (C-179, D-986, D-991) : plancher par libellé dans scripts/ci/test-counts-baseline.json (`minimums`) ; une baisse n'est
// admise que si `baisses` porte une ligne {ticket, label, plancher, raison} dont le plancher couvre le nombre constaté.
// AUDIT-CI (CI-3) : le plancher compte aussi les tests ignorés ; `ignoresMax` les borne donc par libellé (absent : aucun admis).
export function checkCounts(totals, baseline, skipped = {}) {
  const errors = [];
  for (const [label, min] of Object.entries(baseline.minimums ?? {})) {
    const total = totals[label] ?? 0;
    if (total >= min) continue;
    const justified = (baseline.baisses ?? []).some(
      (b) => b.label === label && String(b.ticket ?? '').trim() !== '' && String(b.raison ?? '').trim() !== '' && Number.isInteger(b.plancher) && b.plancher <= total,
    );
    if (!justified) {
      errors.push(`${label} : ${total} tests, plancher ${min}. Une baisse exige une ligne dans « baisses » de scripts/ci/test-counts-baseline.json (ticket, raison, plancher ≤ ${total}).`);
    }
  }
  for (const [label, count] of Object.entries(skipped)) {
    const max = baseline.ignoresMax?.[label] ?? 0;
    if (count > max) errors.push(`${label} : ${count} tests ignorés, plafond ${max}. Un ignoré de plus se justifie dans le commit qui relève « ignoresMax » (scripts/ci/test-counts-baseline.json).`);
  }
  return { ok: errors.length === 0, errors };
}

function totalsByLabel(dir, field = 'total') {
  const totals = {};
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    const r = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    totals[r.label] = (totals[r.label] ?? 0) + (r[field] ?? 0);
  }
  return totals;
}

function parse(kind, file) {
  const raw = readFileSync(file, 'utf8');
  if (kind === 'vitest') {
    const r = JSON.parse(raw);
    return { total: r.numTotalTests, passed: r.numPassedTests, failed: r.numFailedTests, skipped: r.numPendingTests + (r.numTodoTests ?? 0) };
  }
  if (kind === 'playwright') {
    const s = JSON.parse(raw).stats;
    // retries vaut 0 (consigne d'Ali) : « flaky » doit rester à 0 ; colonne à part pour que toute dérive se voie.
    return { total: s.expected + s.unexpected + s.flaky + s.skipped, passed: s.expected, failed: s.unexpected, flaky: s.flaky, skipped: s.skipped };
  }
  if (kind === 'cargo') {
    const t = { total: 0, passed: 0, failed: 0, skipped: 0 };
    for (const m of raw.matchAll(/test result: \w+\. (\d+) passed; (\d+) failed; (\d+) ignored/g)) {
      t.passed += Number(m[1]);
      t.failed += Number(m[2]);
      t.skipped += Number(m[3]);
    }
    t.total = t.passed + t.failed + t.skipped;
    return t;
  }
  throw new Error(`type inconnu : ${kind}`);
}

if (process.argv[1] !== fileURLToPath(import.meta.url)) {
  // importé par un test : rien à exécuter
} else if (mode === 'write') {
  const [kind, file, out, label] = args;
  writeFileSync(out, JSON.stringify({ label, ...parse(kind, file) }));
} else if (mode === 'summary') {
  const byLabel = new Map();
  for (const f of readdirSync(args[0]).filter((n) => n.endsWith('.json'))) {
    const r = JSON.parse(readFileSync(join(args[0], f), 'utf8'));
    const t = byLabel.get(r.label) ?? { shards: 0, total: 0, passed: 0, failed: 0, flaky: 0, skipped: 0 };
    t.shards += 1;
    for (const k of ['total', 'passed', 'failed', 'flaky', 'skipped']) t[k] += r[k] ?? 0;
    byLabel.set(r.label, t);
  }
  const rows = [...byLabel.entries()].sort(([a], [b]) => a.localeCompare(b));
  const sum = (k) => rows.reduce((n, [, t]) => n + t[k], 0);
  const lines = ['| Job | Tranches | Tests | Réussis | Échoués | Instables | Ignorés |', '|---|---:|---:|---:|---:|---:|---:|'];
  for (const [label, t] of rows) lines.push(`| ${label} | ${t.shards} | ${t.total} | ${t.passed} | ${t.failed} | ${t.flaky} | ${t.skipped} |`);
  lines.push(`| **Total** | ${rows.reduce((n, [, t]) => n + t.shards, 0)} | **${sum('total')}** | ${sum('passed')} | ${sum('failed')} | ${sum('flaky')} | ${sum('skipped')} |`);
  process.stdout.write(lines.join('\n') + '\n');
} else if (mode === 'check') {
  const result = checkCounts(totalsByLabel(args[0]), JSON.parse(readFileSync(args[1], 'utf8')), totalsByLabel(args[0], 'skipped'));
  for (const e of result.errors) process.stderr.write(`::error::${e}\n`);
  if (!result.ok) process.exit(1);
  process.stdout.write('Nombre de tests : aucun libellé sous son plancher ni au-dessus de son plafond d’ignorés.\n');
} else {
  throw new Error('usage : write|summary|check');
}
