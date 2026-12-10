// PLUS-0324 (lot A) : preuves strictes de la ligne d'association de l'écran Appareils et synchro : « Nouvel appareil », afficher le code (clé présente),
// importer la clé (clé absente), relire une clé illisible.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { MemorySyncFolder, createMemorySyncPlatform, type MemorySyncPlatform } from '../../platform/sync';
import { createFakeDesktop } from '../../platform/desktop/testing';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { SyncDetailsPairing } from './SyncDetailsPairing';
import { createFakeSyncService, type FakeSyncService } from './testKit';

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003aa');
const NOW = '2026-12-09T08:02:00.000Z';
let db: TestDb;
let sync: FakeSyncService;
let platform: MemorySyncPlatform;
let container: AppContainer;

beforeEach(async () => {
  db = await openTestDb(SELF, NOW);
  sync = createFakeSyncService({ phase: 'idle', lastSyncAt: '2026-12-09T08:00:00.000Z' as IsoDateTime, folderLabel: 'Spartiate', folderKind: 'icloud' });
  platform = createMemorySyncPlatform({ folder: new MemorySyncFolder() });
  await platform.folder.choose();
  await platform.bindDevice(SELF);
  container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync, syncPlatform: platform, desktop: createFakeDesktop() });
});
afterEach(async () => {
  cleanup();
  await db.close();
});

const renderIt = () => render(<AppContainerProvider container={container}><SyncDetailsPairing /></AppContainerProvider>);

describe('Ligne d’association (lot A)', () => {
  it('plus.association.ligne.libelle, plus.association.ligne.afficher : clé présente, « Nouvel appareil » et le bouton qui affiche le code', async () => {
    await platform.key.create();
    renderIt();
    expect(await screen.findByText(t('sync.pairing.show'))).toBeInTheDocument();
    expect(screen.getByText(t('sync.pairing.rowLabel'))).toBeInTheDocument();
  });

  it('plus.association.ligne.importer : clé absente, le bouton qui importe la clé de secours', async () => {
    renderIt();
    expect(await screen.findByText(t('sync.pairing.importAction'))).toBeInTheDocument();
  });

  it('plus.association.ligne.relire : clé illisible, « Réessayer » relit la clé', async () => {
    await platform.key.create();
    platform.key.status = () => Promise.reject(new Error('coffre verrouillé'));
    renderIt();
    expect(await screen.findByText(t('sync.pairing.keyReread'))).toBeInTheDocument();
  });
});
