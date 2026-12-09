import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { reset, runScenario, teardown, warm } from './SessionScreen.inventoryHarness';
import type * as SummaryShare from './summaryShare';

/**
 * SEANCE-0323 : garde DOM « rien ne disparaît » de l'écran de séance plein, partie 2 (séance ouverte complète, résumé de fin, proposition
 * sans routine). Le partage du résumé est simulé (image et feuille de partage) : l'état « partagée » est lu à l'écran.
 */
vi.mock('./summaryShare', async (original) => ({
  ...(await original<typeof SummaryShare>()),
  renderSummaryImage: async () => new Blob(['png'], { type: 'image/png' }),
  shareSummaryImage: async () => 'shared' as const,
}));

/** Plafonds sur signal passés au banc : sonde d'un élément (waitFor, eventually) et écran attendu au montage (waitFor, 1,1 s au plus mesuré en local avec warm, d'où 4 s au lieu de 8) ; budget du préchargement et d'un scénario entier (plusieurs phases sur un écran). Jamais allongés. */
const CEILINGS = { timeout: 4000, ready: 4000 } as const;
const BUDGET = { timeout: 60_000 } as const;

beforeAll(warm, BUDGET.timeout);
beforeEach(reset);
afterEach(teardown);

describe('Séance : chaque élément de l’inventaire se retrouve dans l’écran compact, partie 2 (SEANCE-0323)', () => {
  const cases = ['active', 'summary', 'summaryGapFails', 'noRoutine'].flatMap((name) => (['mobile', 'pc'] as const).map((layout) => [name, layout] as const));
  it.each(cases)('%s (%s)', async (name, layout) => {
    expect(await runScenario(name, layout, CEILINGS), `${name} (${layout}) : absents de l’écran compact`).toEqual([]);
  }, BUDGET.timeout);
});
