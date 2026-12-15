// PLUS-0324 (survivants des mutants) : ligne du dossier de synchro, bouton « Oublier ».
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { MemorySyncFolder, createMemorySyncPlatform } from '../../platform/sync';
import { createFakeDesktop } from '../../platform/desktop/testing';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { SyncSettingsSection } from './SyncSettingsSection';
import { createFakeSyncService } from './testKit';
import { selectSimSchema } from '../../../tests/sim/syncDevice';

selectSimSchema('i0');

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003ea');
const NOW = '2026-12-09T08:00:00.000Z';

let db: TestDb;
beforeEach(async () => {
  db = await openBaseDb(SELF, NOW);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('Dossier de synchro (survivants)', () => {
  it('plus.dossier-synchro.ligne.oublier : un dossier lié propose le bouton « Oublier »', async () => {
    const platform = createMemorySyncPlatform({ folder: new MemorySyncFolder('icloud') });
    await platform.folder.choose();
    await platform.bindDevice(SELF);
    await platform.key.create();
    const sync = createFakeSyncService({ phase: 'idle', folderLabel: 'Spartiate', folderKind: 'icloud', lastSyncAt: '2026-12-09T07:59:00.000Z' as IsoDateTime });
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync, syncPlatform: platform, desktop: createFakeDesktop(), platform: { runtime: 'tauri', os: 'windows' } });
    render(
      <AppContainerProvider container={container}>
        <SyncSettingsSection />
      </AppContainerProvider>,
    );
    const button = await screen.findByRole('button', { name: 'Oublier le dossier de synchronisation' });
    expect(button.textContent).toBe('Oublier');
  });
});
