import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- module JavaScript sans déclaration de types (script de relevé)
import { BASELINE, collect, countByFile } from '../../scripts/release/self-computed-tests.mjs';

/**
 * SHELL-0311 (C-176) : les assertions dont l'attendu est calculé par le code testé sont relevées par script (D-51) et figées dans
 * tests/self-computed-tests.json, exactes dans les deux sens : un test qui se recalcule de plus se justifie dans le commit qui réécrit la liste
 * (`node scripts/release/self-computed-tests.mjs --write`), un attendu écrit en dur la réduit. Les trois cas les plus nets (attendu = résultat de la
 * fonction testée, sans relation à vérifier) sont corrigés ; le reste est listé dans docs/SHELL-0311.md.
 */
const root = resolve(import.meta.dirname, '..', '..');

describe('C-176 : tests qui se recalculent avec le code', () => {
  const current = countByFile(collect(root)) as Record<string, Record<string, number>>;
  const baseline = JSON.parse(readFileSync(resolve(root, BASELINE as string), 'utf8')) as { fichiers: Record<string, Record<string, number>> };

  it('le relevé est exactement celui de tests/self-computed-tests.json', () => {
    expect(current).toEqual(baseline.fichiers);
  });

  it('les trois attendus devenus des valeurs écrites en dur ne se recalculent plus', () => {
    for (const file of ['src/domain/donePeriod.test.ts', 'src/domain/hlc.test.ts', 'src/domain/injuryNotificationPlan.test.ts']) {
      expect(Object.keys(current), file).not.toContain(file);
    }
  });
});
