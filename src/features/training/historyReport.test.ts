import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { logFailure } from '../../platform/desktop/log';
import { reportRead } from './historyReport';

vi.mock('../../platform/desktop/log', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), logFailure: vi.fn() }));
beforeEach(() => vi.mocked(logFailure).mockClear());

/** MAX-0340 (relecture de 16c62e0cc) : liste des exercices prévus illisible : dite au journal une fois par séance, depuis toute lecture de l'historique. */
describe('journal des lectures de l’historique', () => {
  it('une ligne par séance, jamais l’identifiant ; une décision illisible est toujours dite', () => {
    reportRead('max-effort-exercises-unreadable', 'w1');
    reportRead('max-effort-exercises-unreadable', 'w1');
    reportRead('max-effort-exercises-unreadable', 'w2');
    expect(vi.mocked(logFailure).mock.calls).toEqual([
      ['training', 'max-effort-exercises-unreadable'],
      ['training', 'max-effort-exercises-unreadable'],
    ]);
    reportRead('progression-decision-unreadable');
    reportRead('progression-decision-unreadable');
    expect(logFailure).toHaveBeenCalledTimes(4);
  });

  it('aucune lecture muette : chaque appel à history() des écrans passe reportRead', () => {
    const root = resolve(import.meta.dirname, '..');
    const files = (readdirSync(root, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !/\.(test|inventoryHarness)\./.test(f));
    const calls = files.flatMap((f) => [...readFileSync(join(root, f), 'utf8').matchAll(/(?:progression(?:\(\)\))?|repo)\.history\([^)]*\)/g)].map((m) => `${f} ${m[0]}`));
    expect(calls.length).toBeGreaterThan(8);
    expect(calls.filter((c) => !c.includes('reportRead'))).toEqual([]);
  });
});
