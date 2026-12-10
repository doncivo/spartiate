// PLUS-0324 (lot B, preuves strictes) : fenêtre de choix après une restauration : son titre.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tRestore } from '../../i18n/syncRestoreText';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { RestoreChoiceHost } from './RestoreChoiceHost';
import { createFakeSyncService } from './testKit';

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000000d3');
const NOW = '2026-10-05T08:02:00.000Z';

let db: TestDb;
beforeEach(async () => {
  db = await openTestDb(SELF, NOW);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('Restauration : fenêtre de choix', () => {
  it('plus.restauration-synchro.choix.fenetre : la fenêtre porte son titre quand la phase « restore-choice » apparaît', async () => {
    const sync = createFakeSyncService({ phase: 'idle', lastSyncAt: NOW as IsoDateTime, folderLabel: 'Spartiate', folderKind: 'icloud' });
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync });
    render(
      <AppContainerProvider container={container}>
        <RestoreChoiceHost />
      </AppContainerProvider>,
    );
    sync.restore = { marker: { backup: 'x', backupTakenAt: NOW as IsoDateTime, restoredAt: NOW as IsoDateTime, schemaVersion: 17 }, options: ['apply-everywhere', 'keep-synced'] };
    act(() => {
      sync.setStatus({ phase: 'restore-choice' });
    });
    expect(await screen.findByText(tRestore('title'))).toBeInTheDocument();
  });
});
