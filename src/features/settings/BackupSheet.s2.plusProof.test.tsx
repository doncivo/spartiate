import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createManualClock } from '../../domain/clock';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createMemoryBackup, type BackupVersion } from '../../platform/backup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { createFakeSyncService } from '../sync/testKit';
import { tRestore } from '../../i18n/syncRestoreText';
import { BackupRow } from './BackupRow';

/** PLUS-0324 (lot s2) : avertissement de la feuille « Restaurer » quand l'appareil est associé à un dossier de synchro. */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003e2');
const VERSION: BackupVersion = { name: 'spartiate-daily-20261207.db', kind: 'daily', stamp: '20261207', size: 40_960, modifiedMs: new Date('2026-12-07T03:12:00').getTime(), schemaVersion: 14 };

beforeAll(async () => {
  await import('./restoreFlow');
});

let db: TestDb;
beforeEach(async () => {
  db = await openTestDb(DEVICE);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
  await db.close();
});

describe('Plus › Restaurer : appareil associé (lot s2)', () => {
  it('plus.restaurer.feuille.avertissement-synchro : la feuille prévient que le choix sera demandé à la prochaine synchro', async () => {
    const clock = createManualClock(new Date('2026-12-09T10:00:00').getTime());
    const backups = createMemoryBackup({ versions: [VERSION], nowMs: () => clock.nowMs() });
    const sync = createFakeSyncService({ phase: 'idle', lastSyncAt: '2026-12-09T09:00:00.000Z' as IsoDateTime, folderLabel: 'Spartiate', folderKind: 'icloud' });
    const container = createAppContainer({ clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, backups, sync });
    render(
      <AppContainerProvider container={container}>
        <BackupRow />
      </AppContainerProvider>,
    );
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Restaurer une sauvegarde' }));
    });
    const dialog = await screen.findByRole('dialog', { name: 'Restaurer une sauvegarde' });
    expect(await within(dialog).findByText(tRestore('backupWarning'))).toBeInTheDocument();
  });
});
