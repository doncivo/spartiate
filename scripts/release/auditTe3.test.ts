// AUDIT-CI, constat TE-3 : la garde voit les délais passés en dernier argument et fige la VALEUR de chaque plafond, pas seulement leur
// nombre : passer un délai de 3 000 à 60 000 ms dans un fichier inscrit doit échouer.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- module JavaScript sans déclaration de types (script de relevé)
import { collectMarkers, compareBaseline, countByFile } from './test-markers.mjs';

/** Relevé d'un dépôt jetable ne portant qu'un fichier de test. */
function measure(source: string): Record<string, Record<string, unknown>> {
  const root = mkdtempSync(join(tmpdir(), 'te3-'));
  mkdirSync(join(root, 'src'));
  mkdirSync(join(root, 'tests'));
  mkdirSync(join(root, 'scripts'));
  writeFileSync(join(root, 'src', 'a.test.ts'), source);
  execFileSync('git', ['init', '-q'], { cwd: root });
  execFileSync('git', ['add', 'src/a.test.ts'], { cwd: root });
  return countByFile(collectMarkers(root)) as Record<string, Record<string, unknown>>;
}
const diff = (before: string, after: string): string[] => compareBaseline(measure(after), { fichiers: measure(before) }) as string[];

describe('TE-3 : valeur de chaque plafond figée', () => {
  it.each([
    ['option', (ms: string) => `it('x', async () => {}, { timeout: ${ms} });`],
    ['dernier argument sur la même ligne', (ms: string) => `it('x', async () => { run(); }, ${ms});`],
    ['dernier argument après le bloc', (ms: string) => `beforeAll(async () => {\n  await load();\n}, ${ms});`],
    ['dernier argument sur sa propre ligne', (ms: string) => `it(\n  'x',\n  async () => {},\n  ${ms},\n);`],
    ['it.each', (ms: string) => `it.each([1, 2])('x %s', async (n) => {\n  use(n);\n}, ${ms});`],
    ['fonction nommée', (ms: string) => `beforeAll(setup, ${ms});`],
    ['constante du fichier', (ms: string) => `const BUDGET = ${ms};\nit('x', async () => {}, BUDGET);`],
    ['constante en option', (ms: string) => `const BUDGET = ${ms};\nawait waitFor(check, { timeout: BUDGET });`],
    ['test.setTimeout', (ms: string) => `test.setTimeout(${ms});`],
    ['vi.waitFor', (ms: string) => `await vi.waitFor(() => check(), ${ms});`],
    ['produit en dernier argument', (ms: string) => `it('x', async () => {\n  run();\n}, 2 * ${ms});`],
    ['produit en option', (ms: string) => `await waitFor(check, { timeout: 2 * ${ms} });`],
    ['produit dans test.setTimeout', (ms: string) => `test.setTimeout(2 * ${ms});`],
    ['hookTimeout seul', (ms: string) => `vi.setConfig({ hookTimeout: ${ms} });`],
    ['valeur à la ligne après timeout', (ms: string) => `await waitFor(check, {\n  timeout:\n    ${ms},\n});`],
    ['constante en minuscules', (ms: string) => `const delai = ${ms};\nit('x', async () => {\n  run();\n}, delai);`],
    ['constante en minuscules, fonction nommée', (ms: string) => `const delai = ${ms};\nit('x', scenario, delai);`],
  ])('%s : 3 000 → 60 000 est vu', (_label, source) => {
    expect(diff(source('3_000'), source('60_000'))).not.toEqual([]);
    expect(diff(source('3_000'), source('3_000'))).toEqual([]);
  });

  it('un nombre qui n’est pas un délai de test n’est pas relevé', () => {
    const source = `it('x', () => { expect(add(1, 2)).toBe(3); });\nsetTimeout(() => {\n  tick();\n}, 100);\nconst total = sum(list, 0);\nit.each([[1, 2]])('%s %s', (a, b) => { use(a, b); });`;
    expect(measure(source)).toEqual({});
  });
});
