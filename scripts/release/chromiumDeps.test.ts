import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * AUDIT-CI : le 22/12, « Dépendances système de Chromium » est restée bloquée deux fois (jobs 157707085022, 20 min, et e2e iphone 3/4 de #378,
 * 18 min) sur le miroir de paquets. Chaque étape a une limite de 4 min, puis un second essai après avoir libéré apt ; le second échec est rouge.
 */
describe('AUDIT-CI : dépendances système de Chromium bornées', () => {
  const lines = readFileSync(resolve('.github/workflows/tests.yml'), 'utf8').split(/\r?\n/);
  const steps = lines.flatMap((line, i) => {
    if (line.trim() !== '- name: Dépendances système de Chromium') return [];
    const rest = lines.slice(i + 1);
    const end = rest.findIndex((l) => /^ {6}- /.test(l));
    return [rest.slice(0, end === -1 ? undefined : end).join('\n')];
  });

  it('les deux étapes (e2e et perf) sont trouvées', () => {
    expect(steps).toHaveLength(2);
  });

  it('chaque étape : deux essais de 4 min au plus, apt libéré entre les deux, aucun échec avalé', () => {
    for (const step of steps) {
      expect(step.match(/timeout -k 10 240 npx playwright install-deps chromium/g)).toHaveLength(2);
      expect(step).toContain('sudo dpkg --configure -a');
      expect(step.trimEnd().split('\n').at(-1)?.trim()).toBe('fi');
      expect(step).not.toMatch(/install-deps chromium\s*\|\|\s*true|continue-on-error/);
    }
  });
});
