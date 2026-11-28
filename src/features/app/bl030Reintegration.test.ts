import { afterEach, describe, expect, it } from 'vitest';
import type { SqlDriver } from '../../db/driver';
import { sessionReintegrationFailure } from '../../db/repositories/sql/syncUnknown';
import { createSimDevice, selectSimSchema, setupFirst, type SimDevice } from '../../../tests/sim/syncDevice';
import { reintegrateAfterMigration } from './bootstrap';

/**
 * BL-030 (audit Codex 0.26.0 ; SHELL-0294f, D-628) : réintégration des champs inconnus en échec au démarrage (`reintegrateAfterMigration`).
 * Panne simple (la lecture de `sync_unknown` échoue, l'écriture marche) : l'échec est gardé dans `sync_meta` (lu par l'écran de synchro,
 * survit au redémarrage) et le démarrage continue. Double panne (l'écriture de l'échec échoue aussi) : le démarrage continue et l'échec est
 * gardé en mémoire pour la session, lu par la synchro à défaut de `sync_meta` (DATA-0305b, D-846) : visible dans l'écran de synchro
 * jusqu'au démarrage suivant. Pilote simulé, données synthétiques.
 */
function fakeDriver(writeFails: boolean) {
  const writes: { sql: string; params: readonly unknown[] }[] = [];
  const driver = {
    kind: 'memory',
    select: async (sql: string) => {
      if (sql.includes('COUNT(*)')) return [{ n: 3 }];
      throw Object.assign(new Error('lecture impossible'), { name: 'DbError' });
    },
    execute: async (sql: string, params: readonly unknown[] = []) => {
      if (writeFails) throw new Error('disque plein');
      writes.push({ sql, params });
      return { rowsAffected: 1 };
    },
    transaction: async () => {
      throw new Error('transaction refusée');
    },
    close: async () => undefined,
  } as unknown as SqlDriver;
  return { driver, writes };
}

/** Démarrage sans champ gardé : réintégration réussie (rien à faire). */
const ok = {
  kind: 'memory',
  select: async (sql: string) => (sql.includes('COUNT(*)') ? [{ n: 0 }] : []),
  execute: async () => ({ rowsAffected: 0 }),
  transaction: async () => undefined,
  close: async () => undefined,
} as unknown as SqlDriver;

// Banc Spartiate (CLEAN-03, D-655) : migration réelle et catalogue de production, jamais le banc legacy.
selectSimSchema('i0');

let devices: SimDevice[] = [];
afterEach(async () => {
  await Promise.all(devices.map((d) => d.close()));
  devices = [];
  // État de session remis à zéro entre les tests (variable du module, comme un nouveau démarrage réussi).
  await reintegrateAfterMigration(ok);
});

describe('BL-030 : réintégration en échec au démarrage', () => {
  it('panne simple : échec gardé dans sync_meta (nom d’erreur et compte seulement), démarrage poursuivi', async () => {
    const f = fakeDriver(false);
    await expect(reintegrateAfterMigration(f.driver)).resolves.toBeNull();
    expect(f.writes).toHaveLength(1);
    expect(f.writes[0]?.params[0]).toBe('reintegrationFailure');
    expect(JSON.parse(String(f.writes[0]?.params[1]))).toMatchObject({ fields: 3, tables: [], errors: ['DbError'] });
  });

  it('double panne : démarrage poursuivi, rien écrit en base, échec gardé en mémoire pour la session', async () => {
    const f = fakeDriver(true);
    await expect(reintegrateAfterMigration(f.driver)).resolves.toBeNull();
    expect(f.writes).toEqual([]);
    expect(sessionReintegrationFailure()).toMatchObject({ fields: 3, tables: [], errors: ['DbError'] });
  });

  it('double panne : l’état en mémoire est lu par la synchro et rendu dans son état (écran de synchro)', async () => {
    const b = await createSimDevice('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', { name: 'PC' });
    devices = [b];
    await setupFirst(b);
    expect((await b.cycle()).reintegrationFailure ?? null).toBeNull();
    await reintegrateAfterMigration(fakeDriver(true).driver);
    const status = await b.cycle();
    expect(status.reintegrationFailure).toMatchObject({ fields: 3, tables: [], errors: ['DbError'] });
    expect(await b.driver.select("SELECT value FROM sync_meta WHERE key = 'reintegrationFailure'")).toEqual([]);
  });

  it('un démarrage suivant réussi efface l’état en mémoire', async () => {
    await reintegrateAfterMigration(fakeDriver(true).driver);
    expect(sessionReintegrationFailure()).not.toBeNull();
    await expect(reintegrateAfterMigration(ok)).resolves.toEqual({ reintegrated: 0, superseded: 0, remaining: 0 });
    expect(sessionReintegrationFailure()).toBeNull();
  });
});
