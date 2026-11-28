import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { DEDUP_FAILURES_META } from '../../domain/occurrenceDedup';
import { asEntityId, type DeviceId } from '../../domain/types';
import { tCarry } from '../../i18n/syncCarryReportText';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { logFailure } from '../../platform/desktop/log';
import { settle } from '../../../tests/setup/settle';
import { SyncDetailsDedup } from './SyncDetailsDedup';

vi.mock('../../platform/desktop/log', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), logFailure: vi.fn() }));

/** T-TECH-01 I4 : la ligne des Détails de la synchro apparaît au troisième échec de suite du nettoyage, pas avant. */

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000000d8');
let db: TestDb;
beforeEach(async () => {
  db = await openTestDb(SELF, '2026-10-18T08:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  await db.close();
});

const show = async () => {
  const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data });
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(<AppContainerProvider container={container}><SyncDetailsDedup /></AppContainerProvider>);
    await db.data.repos.sync.getMeta(DEDUP_FAILURES_META);
  });
  return view;
};

describe('ligne « nettoyage en échec » des Détails de la synchro (T-TECH-01 I4)', () => {
  it('deux échecs : rien ; trois échecs : la ligne est visible', async () => {
    await db.data.repos.sync.setMeta(DEDUP_FAILURES_META, '2');
    const two = await show();
    expect(screen.queryByText(tCarry('dedupFailed'))).toBeNull();
    two.unmount();
    await db.data.repos.sync.setMeta(DEDUP_FAILURES_META, '3');
    await show();
    expect(screen.getByRole('status').textContent).toBe(tCarry('dedupFailed'));
  });
});

/** DATA-0305b (C-129) : compteur illisible (lecture de sync_meta rejetée) : rien d'affiché à tort, mais le rejet est journalisé (jamais muet). */
describe('ligne « nettoyage en échec » : lecture du compteur en échec', () => {
  it('rejet de getMeta : journalisé (nom de l’erreur seulement), aucune ligne affichée', async () => {
    const data = { ...db.data, repos: { ...db.data.repos, sync: { ...db.data.repos.sync, getMeta: () => Promise.reject(Object.assign(new Error('secret'), { name: 'DbError' })) } } };
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: data as typeof db.data });
    await act(async () => {
      render(<AppContainerProvider container={container}><SyncDetailsDedup /></AppContainerProvider>);
    });
    await settle(db.driver);
    expect(vi.mocked(logFailure)).toHaveBeenCalledWith('sync', 'dedup-failures-unreadable {"name":"DbError"}');
    expect(screen.queryByText(tCarry('dedupFailed'))).toBeNull();
  });
});
