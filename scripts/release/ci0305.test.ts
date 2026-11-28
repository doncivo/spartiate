// CI-0305 (C-179, § 22 d, § 23.1 e, A-004, BL-163) : gardes statiques du workflow de publication, de la spec WebKit et des attentes sur signal.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '..', '..');
const read = (path: string): string => readFileSync(resolve(root, path), 'utf8');

describe('C-179 : publish revérifie la signature avant de publier', () => {
  const windows = read('.github/workflows/build-windows.yml');
  const publish = windows.slice(windows.indexOf('\n  publish:'));
  const steps = publish.split(/\n(?= {6}- )/);

  it('le job publish relance verify-signature.mjs sur l’installeur téléchargé, avec checkout sans identifiants', () => {
    expect(publish).toContain('actions/checkout@');
    expect(publish).toContain('persist-credentials: false');
    expect(publish).toContain('verify-signature.mjs');
  });

  it('la vérification précède la publication et ne reçoit pas RELEASES_TOKEN', () => {
    const verify = steps.findIndex((s) => s.includes('verify-signature.mjs'));
    const release = steps.findIndex((s) => s.includes('gh release create'));
    expect(verify).toBeGreaterThan(-1);
    expect(verify).toBeLessThan(release);
    expect(steps[verify]).not.toContain('RELEASES_TOKEN');
    expect(steps[verify]).not.toMatch(/secrets\./);
  });
});

describe('§ 23.1 e : e2e WebKit de la saisie décimale', () => {
  const spec = 'tests/e2e/CI-0305-saisie-decimale.spec.ts';
  it('le projet iphone-webkit exécute la spec, qui saisit 12,5 avec la virgule', () => {
    const config = read('playwright.config.ts');
    const match = /testMatch: \/\(\?:([^)]*)\)\\.spec\\.ts\$\//.exec(config);
    expect(match?.[1]?.split('|')).toContain('CI-0305-saisie-decimale');
    const text = read(spec);
    expect(text).toContain('12,5');
    expect(text).toContain('inputmode');
  });
});

describe('A-004 : plus de pause fixe pour attendre l’absence d’un redémarrage', () => {
  it.each(['tests/e2e/P-04.spec.ts', 'tests/e2e/lot-f-qa.spec.ts'])('%s n’appelle pas waitForTimeout', (file) => {
    expect(read(file)).not.toMatch(/waitForTimeout\(/);
  });
});
