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

beforeAll(warm, 60_000);
beforeEach(reset);
afterEach(teardown);

describe('Séance : chaque élément de l’inventaire se retrouve dans l’écran compact, partie 2 (SEANCE-0323)', () => {
  const cases = ['active', 'summary', 'summaryGapFails', 'noRoutine'].flatMap((name) => (['mobile', 'pc'] as const).map((layout) => [name, layout] as const));
  it.each(cases)('%s (%s)', async (name, layout) => {
    expect(await runScenario(name, layout), `${name} (${layout}) : absents de l’écran compact`).toEqual([]);
  }, 60_000);
});
