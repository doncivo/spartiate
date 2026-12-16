// PERF-1512 (D-1261, D-1262) : couverture seulement en CI ou par `npm run test:coverage` ; cache disque des modules hors CI, sous .codex-tmp/.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const root = resolve(__dirname, '..', '..');

type TestOptions = {
  coverage?: { enabled?: boolean; thresholds?: Record<string, Record<string, number>> };
  fsModuleCache?: boolean;
  fsModuleCachePath?: string;
};

async function loadTestConfig(env: Record<string, string | undefined>): Promise<TestOptions> {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value as string);
  vi.resetModules();
  const mod = (await import('../../vitest.config.ts')) as { default: { test?: TestOptions } };
  return mod.default.test ?? {};
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('PERF-1512 : couverture et cache de Vitest selon le lancement', () => {
  it('D-1261 : hors CI, la couverture est coupée (lancement d’un agent)', async () => {
    const test = await loadTestConfig({ CI: undefined, CT_COVERAGE_SHARD: undefined });
    expect(test.coverage?.enabled).toBe(false);
  });

  it('D-1261 : en CI (CI=true), la couverture est active, avec les mêmes seuils qu’avant', async () => {
    const test = await loadTestConfig({ CI: 'true', CT_COVERAGE_SHARD: undefined });
    expect(test.coverage?.enabled).toBe(true);
    expect(test.coverage?.thresholds).toEqual({
      'src/domain/**': { lines: 80, functions: 80, branches: 80, statements: 80 },
      'src/domain/training/**': { lines: 90, functions: 90, branches: 90, statements: 90 },
    });
  });

  it('D-1261 : les tranches de la CI (CT_COVERAGE_SHARD=1) gardent la couverture, sans seuil (seuils sur la fusion)', async () => {
    const test = await loadTestConfig({ CI: 'true', CT_COVERAGE_SHARD: '1' });
    expect(test.coverage?.enabled).toBe(true);
    expect(test.coverage?.thresholds).toBeUndefined();
  });

  it('D-1261 : `npm run test:coverage` force la couverture sur la suite complète', () => {
    const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts['test:coverage']).toBe('vitest run --coverage.enabled=true');
  });

  it('D-1262 : cache disque des modules actif hors CI, rangé sous .codex-tmp/ (ignoré par git, dans le dépôt)', async () => {
    const test = await loadTestConfig({ CI: undefined });
    expect(test.fsModuleCache).toBe(true);
    expect(test.fsModuleCachePath).toBe(resolve(root, '.codex-tmp', 'vitest-cache'));
    expect(readFileSync(resolve(root, '.gitignore'), 'utf8')).toMatch(/^\.codex-tmp\/$/m);
  });

  it('D-1262 : en CI, aucun cache disque (runners neufs, comportement de la CI inchangé)', async () => {
    const test = await loadTestConfig({ CI: 'true' });
    expect(test.fsModuleCache).toBe(false);
  });
});
