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

/** PLUS-0324 (lot s2) : les trois choix de la fenêtre qui suit une restauration. */
const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000000d2');
const NOW = '2026-10-05T08:02:00.000Z';

let db: TestDb;
beforeEach(async () => {
  db = await openTestDb(SELF, NOW);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('Restauration : fenêtre de choix (lot s2)', () => {
  it('plus.restauration-synchro.choix.appliquer-partout, .garder, .plus-tard : les trois boutons sont proposés', async () => {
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
    await screen.findByRole('alertdialog');
    expect(screen.getByRole('button', { name: tRestore('applyEverywhere') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: tRestore('keepSynced') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: tRestore('later') })).toBeInTheDocument();
  });
});
