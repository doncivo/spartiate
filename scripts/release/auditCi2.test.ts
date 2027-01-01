// AUDIT-CI, constat CI-2 : la garde « suite verte » refuse un tag posé sur un commit qui n'est pas dans main (une tête de PR verte porte
// aussi le check). Appartenance lue par `gh api repos/<dépôt>/compare/<sha>...main` : aucun historique local nécessaire.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '..', '..');
const script = resolve(root, 'scripts', 'release', 'check-suite-verte.mjs');
const SHA = 'a'.repeat(40);
const GREEN = [{ name: 'suite verte', status: 'completed', conclusion: 'success', started_at: '2026-12-22T10:00:00Z' }];

function run(compare: unknown) {
  const dir = mkdtempSync(join(tmpdir(), 'ci2-'));
  writeFileSync(join(dir, 'runs.json'), JSON.stringify(GREEN));
  const args = [script, join(dir, 'runs.json'), SHA];
  if (compare !== undefined) {
    writeFileSync(join(dir, 'compare.json'), JSON.stringify(compare));
    args.push(join(dir, 'compare.json'));
  }
  return spawnSync(process.execPath, args, { encoding: 'utf8' });
}

describe('CI-2 : le commit du tag doit être dans main', () => {
  // `status` décrit main par rapport au SHA du tag : ahead ou identical = le SHA est un ancêtre de main.
  it.each(['identical', 'ahead'])('suite verte et compare « %s » : accepté', (status) => {
    expect(run({ status }).status).toBe(0);
  });
  it.each(['diverged', 'behind'])('suite verte mais compare « %s » (branche jamais fusionnée) : refusé', (status) => {
    const r = run({ status });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('hors de main');
  });
  it('réponse illisible ou comparaison absente : refusé', () => {
    expect(run({ message: 'Not Found' }).status).toBe(1);
    expect(run(undefined).status).not.toBe(0);
  });
  it.each(['build-windows.yml', 'build-ios.yml'])('%s : le job garde interroge compare/<sha>...main et le passe au script', (name) => {
    const text = readFileSync(resolve(root, '.github', 'workflows', name), 'utf8');
    const garde = text.slice(text.indexOf('\n  garde:'), text.indexOf('\n    steps:', text.indexOf('\n  garde:') + 1) + 2000);
    expect(garde).toContain('compare/${GITHUB_SHA}...main');
    expect(garde).toMatch(/check-suite-verte\.mjs check-runs\.json "\$\{GITHUB_SHA\}" compare\.json/);
  });
});
