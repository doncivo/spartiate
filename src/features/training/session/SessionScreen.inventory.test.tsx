import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ELEMENTS, SC, coverage, layoutsOf, reset, runScenario, teardown, warm } from './SessionScreen.inventoryHarness';

/**
 * SEANCE-0323 : garde DOM « rien ne disparaît » de l'écran de séance plein, partie 1 (rattachement de chaque élément, scénarios hors séance
 * principale). Banc et sondes : SessionScreen.inventoryHarness.tsx ; partie 2 : SessionScreen.inventory2.test.tsx.
 */
beforeAll(warm, 60_000);
beforeEach(reset);
afterEach(teardown);

describe('Séance : chaque élément de l’inventaire se retrouve dans l’écran compact (SEANCE-0323)', () => {
  it('chaque élément des blocs de séance a une sonde sur chacune de ses plateformes', () => {
    const cov = coverage();
    const missing = ELEMENTS.flatMap((e) => layoutsOf(e).filter((l) => !(cov.get(e.id)?.has(l) ?? false)).map((l) => `${e.id} (${l})`));
    expect(missing).toEqual([]);
    expect(ELEMENTS).toHaveLength(242);
    const known = new Set(ELEMENTS.map((e) => e.id));
    expect([...cov.keys()].filter((id) => !known.has(id))).toEqual([]);
  });

  const cases = Object.keys(SC)
    .filter((name) => !['active', 'summary', 'summaryGapFails', 'noRoutine'].includes(name))
    .flatMap((name) => (['mobile', 'pc'] as const).map((layout) => [name, layout] as const));
  it.each(cases)('%s (%s)', async (name, layout) => {
    expect(await runScenario(name, layout), `${name} (${layout}) : absents de l’écran compact`).toEqual([]);
  }, 60_000);
});
