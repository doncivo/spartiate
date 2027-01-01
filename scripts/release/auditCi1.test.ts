// AUDIT-CI, constat CI-1 : relancer la publication PC d'une ancienne version ne doit pas la remettre « latest » (l'updater lit
// releases/latest/download/latest.json). La liste est celle de `gh release list --json tagName` du dépôt public.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '..', '..');
const script = resolve(root, 'scripts', 'release', 'latest-flag.mjs');

function run(version: string, releases: unknown) {
  const file = join(mkdtempSync(join(tmpdir(), 'ci1-')), 'releases.json');
  writeFileSync(file, JSON.stringify(releases));
  return spawnSync(process.execPath, [script, version, file], { encoding: 'utf8' });
}
const tags = (...names: string[]) => names.map((tagName) => ({ tagName }));

describe('CI-1 : « latest » seulement si aucune version PC supérieure n’est publiée', () => {
  it.each([
    ['0.34.6', tags(), 'true'],
    ['0.34.6', tags('v0.34.5', 'ios-v0.34.5'), 'true'],
    ['0.34.6', tags('v0.34.6', 'v0.34.4'), 'true'],
    ['0.34.5', tags('v0.34.6', 'v0.34.4'), 'false'],
    // Comparaison numérique, jamais alphabétique.
    ['0.34.9', tags('v0.34.10'), 'false'],
    ['0.100.0', tags('v0.99.9'), 'true'],
    // Les publications iPhone ne portent pas latest.json : elles ne comptent pas.
    ['0.34.5', tags('ios-v0.34.6'), 'true'],
  ])('%s face à %j → %s', (version, releases, flag) => {
    const r = run(version, releases);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout.trim()).toBe(flag);
  });
  it('liste illisible ou version invalide : échec, jamais « latest » par défaut', () => {
    expect(run('0.34.6', { message: 'Bad credentials' }).status).toBe(1);
    expect(run('abc', tags()).status).toBe(1);
  });

  const workflow = readFileSync(resolve(root, '.github', 'workflows', 'build-windows.yml'), 'utf8');
  const publish = workflow.slice(workflow.indexOf('\n  publish:'));
  it('publish : drapeau calculé par le script, jamais --latest sans valeur', () => {
    expect(publish).toContain('gh release list --repo "$RELEASES_REPO"');
    expect(publish).toContain('node scripts/release/latest-flag.mjs "$VERSION"');
    expect(publish).toContain('gh release create');
    expect(publish.match(/--latest(?!="\$LATEST")(?![\w-])/g)).toBeNull();
    expect(publish.match(/--latest="\$LATEST"/g)).toHaveLength(2);
  });
  it('publish : un seul groupe de concurrence pour tous les tags PC, sans annulation', () => {
    expect(publish).toMatch(/\n {4}concurrency:\n {6}group: publish-pc\n {6}cancel-in-progress: false\n/);
  });
});
