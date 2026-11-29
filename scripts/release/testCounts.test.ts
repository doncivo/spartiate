// CI-0311c (C-179, Q-53 A, D-986) : une baisse du nombre de tests est bloquante, sauf ligne nommée (ticket et raison) dans
// scripts/ci/test-counts-baseline.json, sur le modèle de `ajouts` de tests/bundle/start-modules.json.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '..', '..');
const script = resolve(root, 'scripts', 'ci', 'test-counts.mjs');
const baselinePath = resolve(root, 'scripts', 'ci', 'test-counts-baseline.json');

type Baseline = { version: number; minimums: Record<string, number>; baisses: { ticket: string; label: string; plancher: number; raison: string }[] };
const { checkCounts } = (await import(script)) as {
  checkCounts: (totals: Record<string, number>, baseline: Baseline) => { ok: boolean; errors: string[] };
};

const base = (extra: Partial<Baseline> = {}): Baseline => ({ version: 1, minimums: { 'Vitest node': 100, 'e2e pc': 10 }, baisses: [], ...extra });

describe('checkCounts', () => {
  it('égalité et hausse : succès', () => {
    expect(checkCounts({ 'Vitest node': 100, 'e2e pc': 10 }, base()).ok).toBe(true);
    expect(checkCounts({ 'Vitest node': 140, 'e2e pc': 12 }, base()).ok).toBe(true);
  });
  it('baisse sans justification : échec, avec le libellé, l’ancien et le nouveau nombre', () => {
    const r = checkCounts({ 'Vitest node': 97, 'e2e pc': 10 }, base());
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toMatch(/Vitest node.*100.*97/s);
  });
  it('baisse justifiée (ticket, raison, plancher atteint) : succès', () => {
    const baisses = [{ ticket: 'CLEAN-9999', label: 'Vitest node', plancher: 97, raison: 'banc retiré' }];
    expect(checkCounts({ 'Vitest node': 97, 'e2e pc': 10 }, base({ baisses })).ok).toBe(true);
  });
  it('justification insuffisante (plancher plus haut que le nombre) ou sans ticket ni raison : échec', () => {
    const trop = [{ ticket: 'CLEAN-9999', label: 'Vitest node', plancher: 99, raison: 'banc retiré' }];
    expect(checkCounts({ 'Vitest node': 97, 'e2e pc': 10 }, base({ baisses: trop })).ok).toBe(false);
    const vide = [{ ticket: '', label: 'Vitest node', plancher: 90, raison: '' }];
    expect(checkCounts({ 'Vitest node': 97, 'e2e pc': 10 }, base({ baisses: vide })).ok).toBe(false);
  });
  it('libellé absent des relevés : compté 0, donc échec', () => {
    expect(checkCounts({ 'Vitest node': 100 }, base()).ok).toBe(false);
  });
  it('libellé nouveau, hors baseline : succès', () => {
    expect(checkCounts({ 'Vitest node': 100, 'e2e pc': 10, nouveau: 3 }, base()).ok).toBe(true);
  });
});

describe('test-counts.mjs check (ligne de commande)', () => {
  const run = (rows: Record<string, number>, baseline: Baseline) => {
    const dir = mkdtempSync(join(tmpdir(), 'counts-'));
    Object.entries(rows).forEach(([label, total], i) => {
      writeFileSync(join(dir, `${i}.json`), JSON.stringify({ label, total: total - 1 }));
      writeFileSync(join(dir, `${i}b.json`), JSON.stringify({ label, total: 1 }));
    });
    const file = join(dir, 'baseline.json');
    writeFileSync(file, JSON.stringify(baseline));
    return spawnSync(process.execPath, [script, 'check', dir, file], { encoding: 'utf8' });
  };
  it('additionne les tranches ; baisse = code 1, hausse = code 0', () => {
    expect(run({ 'Vitest node': 100, 'e2e pc': 10 }, base()).status).toBe(0);
    expect(run({ 'Vitest node': 120, 'e2e pc': 10 }, base()).status).toBe(0);
    const r = run({ 'Vitest node': 90, 'e2e pc': 10 }, base());
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('Vitest node');
  });
});

describe('baseline versionnée', () => {
  const baseline = JSON.parse(readFileSync(baselinePath, 'utf8')) as Baseline;
  it('couvre chaque libellé écrit par tests.yml', () => {
    const wf = readFileSync(resolve(root, '.github', 'workflows', 'tests.yml'), 'utf8');
    for (const label of ['Vitest node', 'Vitest dom', 'cargo test', 'e2e iphone-webkit', 'perf e2e', 'perf Vitest', 'smoke Windows', 'garde-fou NSIS', 'e2e pc', 'e2e iphone']) {
      expect(baseline.minimums[label], label).toBeGreaterThan(0);
    }
    expect(wf).toContain('test-counts.mjs check counts scripts/ci/test-counts-baseline.json');
  });
  it('chaque baisse nomme un ticket, une raison et un plancher', () => {
    for (const b of baseline.baisses) {
      expect(b.ticket).toMatch(/^[A-Z][A-Z0-9-]*-\d/);
      expect(b.raison.length).toBeGreaterThan(5);
      expect(Number.isInteger(b.plancher)).toBe(true);
      expect(baseline.minimums[b.label]).toBeDefined();
    }
  });
  it('l’étape de contrôle n’est plus informative (pas de continue-on-error ni de || true)', () => {
    const wf = readFileSync(resolve(root, '.github', 'workflows', 'tests.yml'), 'utf8');
    const i = wf.indexOf('test-counts.mjs check');
    const line = wf.slice(wf.lastIndexOf('\n', i), wf.indexOf('\n', i));
    expect(line).not.toMatch(/\|\|\s*true/);
  });
});
