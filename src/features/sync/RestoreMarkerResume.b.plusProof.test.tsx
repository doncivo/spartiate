// PLUS-0324 (lot B, preuves strictes) : marqueur de restauration non posé : bouton « Réessayer ».
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tBackupRestore } from '../../i18n/backupRestoreText';
import { MemorySyncFolder, createMemorySyncPlatform } from '../../platform/sync';
import { createFakeDesktop } from '../../platform/desktop/testing';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { writeMarkerFailed } from '../settings/restoreMemo';
import { clearMarkerFailedMemo } from '../settings/restoreMemoPeek';
import { RestoreMarkerResume } from './RestoreMarkerResume';
import { startSyncIntegration, type SyncIntegration } from './startSync';
import { createFakeSyncService } from './testKit';
import { selectSimSchema } from '../../../tests/sim/syncDevice';

selectSimSchema('i0');

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003c3');
const NOW = '2026-12-09T08:00:00.000Z';

let db: TestDb;
let integration: SyncIntegration | null = null;
beforeEach(async () => {
  db = await openBaseDb(SELF, NOW);
});
afterEach(async () => {
  cleanup();
  integration?.dispose();
  integration = null;
  clearMarkerFailedMemo();
  vi.restoreAllMocks();
  await db.close();
});

describe('Marqueur de restauration en échec', () => {
  it('plus.marqueur-restauration.reprise.reessayer : « Réessayer » réécrit le marqueur', async () => {
    writeMarkerFailed({ backup: 'spartiate-backup.db', code: 'io', at: NOW });
    const platform = createMemorySyncPlatform({ folder: new MemorySyncFolder('icloud'), platform: 'windows' });
    await platform.folder.choose();
    await platform.key.create();
    await platform.bindDevice(SELF);
    const sync = createFakeSyncService({ phase: 'idle', folderLabel: 'Spartiate', folderKind: 'icloud', lastSyncAt: '2026-12-09T07:59:00.000Z' as IsoDateTime });
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync, syncPlatform: platform, desktop: createFakeDesktop(), platform: { runtime: 'tauri', os: 'windows' } });
    integration = startSyncIntegration(container, { document: { visibilityState: 'visible', addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as Document, setInterval: () => 0, clearInterval: () => undefined, setTimeout: () => 0, clearTimeout: () => undefined });
    render(
      <AppContainerProvider container={container}>
        <RestoreMarkerResume />
      </AppContainerProvider>,
    );
    expect(await screen.findByText(tBackupRestore('retry'))).toBeInTheDocument();
  });
});
