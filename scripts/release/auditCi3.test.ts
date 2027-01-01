// AUDIT-CI, constat CI-3 : toutes les formes de désactivation sont relevées, et le plancher du nombre de tests ne peut plus être tenu par
// des tests ignorés (plafond `ignoresMax` par libellé dans scripts/ci/test-counts-baseline.json).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- module JavaScript sans déclaration de types (script de relevé)
import { classifyLine } from './test-markers.mjs';

const root = resolve(__dirname, '..', '..');

describe('CI-3 : formes de désactivation', () => {
  it.each([
    ["test.describe.skip('x', () => {});", 'skipCondition'],
    ["test.describe.serial.skip('x', () => {});", 'skipCondition'],
    ["it.skip.each([1])('x', () => {});", 'skipCondition'],
    ["describe.skip.each`a`('x', () => {});", 'skipCondition'],
    ["it.concurrent.skip('x', () => {});", 'skipCondition'],
    ["it.skip.for([1])('x', () => {});", 'skipCondition'],
    ["  context.skip('script absent');", 'skipCondition'],
    ["  ctx.skip();", 'skipCondition'],
    ["it('x', { skip: true }, () => {});", 'skipCondition'],
    ["test.describe.skip(isPhone(info), 'x');", 'skipProjet'],
    ["test.describe.fixme('x', () => {});", 'interdit'],
    ["test.describe.only('x', () => {});", 'interdit'],
    ["it.only.each([1])('x', () => {});", 'interdit'],
    ["it.fails('x', () => {});", 'interdit'],
    ["describe('x', { only: true }, () => {});", 'interdit'],
    ["it('x', { todo: true });", 'interdit'],
    ["test.describe.configure({ retries: 2 });", 'interdit'],
    ["test.describe.configure({ mode: 'serial' });", null],
    ["const options = { skip: true };", null],
    ["it('passe la ligne avec skip', () => { expect(run({ skip: false })).toBe(1); });", null],
    ["const found = list.filter((x) => x.skip);", null],
  ])('%s → %s', (line, kind) => {
    expect(classifyLine(line)).toBe(kind);
  });
});

describe('CI-3 : plafond des tests ignorés par libellé', () => {
  const script = resolve(root, 'scripts', 'ci', 'test-counts.mjs');
  const run = (skipped: number, ignoresMax: Record<string, number>) => {
    const dir = mkdtempSync(join(tmpdir(), 'ci3-'));
    writeFileSync(join(dir, 'a.json'), JSON.stringify({ label: 'e2e pc', total: 60, skipped }));
    writeFileSync(join(dir, 'b.json'), JSON.stringify({ label: 'e2e pc', total: 42, skipped: 0 }));
    const baseline = join(mkdtempSync(join(tmpdir(), 'ci3b-')), 'baseline.json');
    writeFileSync(baseline, JSON.stringify({ version: 1, minimums: { 'e2e pc': 102 }, ignoresMax, baisses: [] }));
    return spawnSync(process.execPath, [script, 'check', dir, baseline], { encoding: 'utf8' });
  };
  it('au plafond ou dessous : succès', () => {
    expect(run(34, { 'e2e pc': 34 }).status).toBe(0);
    expect(run(33, { 'e2e pc': 34 }).status).toBe(0);
  });
  it('un ignoré de plus, total inchangé : échec qui nomme le libellé et les deux nombres', () => {
    const r = run(35, { 'e2e pc': 34 });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/e2e pc.*35.*34/);
  });
  it('libellé sans plafond : aucun ignoré admis', () => {
    expect(run(1, {}).status).toBe(1);
  });
  it('la baseline versionnée porte les plafonds relevés sur la CI', () => {
    const baseline = JSON.parse(readFileSync(resolve(root, 'scripts', 'ci', 'test-counts-baseline.json'), 'utf8')) as { ignoresMax?: Record<string, number> };
    expect(baseline.ignoresMax).toEqual({ 'Vitest node': 1, 'cargo test': 2, 'e2e pc': 34, 'e2e iphone': 15 });
  });
});
