// PLUS-0324 (lot B, preuves strictes) : arrivée du nouvel appareil arrêtée par un échec : texte de l'échec et « Réessayer ».
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { MemorySyncFolder, createMemorySyncPlatform } from '../../platform/sync';
import { createFakeDesktop } from '../../platform/desktop/testing';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { JoinProgress } from './JoinProgress';
import { JOIN_META } from './pairingStatus';
import { createFakeSyncService } from './testKit';
import { selectSimSchema } from '../../../tests/sim/syncDevice';

selectSimSchema('i0');

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003c1');
const NOW = '2026-12-09T08:00:00.000Z';

let db: TestDb;
beforeEach(async () => {
  db = await openBaseDb(SELF, NOW);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('Arrivée arrêtée par un échec', () => {
  it('plus.jonction.progression.echec et plus.jonction.progression.reessayer : texte d’arrêt avec le compte et bouton « Réessayer »', async () => {
    await db.data.repos.sync.setMeta(JOIN_META, JSON.stringify({ epoch: 'e0001-x', from: SELF, seq: 1, done: 0, total: 20, failure: 'io' }));
    const platform = createMemorySyncPlatform({ folder: new MemorySyncFolder('icloud'), platform: 'ios' });
    await platform.folder.choose();
    await platform.key.create();
    await platform.bindDevice(SELF);
    const sync = createFakeSyncService({ phase: 'idle', folderLabel: 'Spartiate', folderKind: 'icloud', lastSyncAt: '2026-12-09T07:59:00.000Z' as IsoDateTime });
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync, syncPlatform: platform, desktop: createFakeDesktop(), platform: { runtime: 'tauri', os: 'ios' } });
    render(
      <AppContainerProvider container={container}>
        <JoinProgress />
      </AppContainerProvider>,
    );
    expect(await screen.findByTestId('sync-join-failure-text')).toHaveTextContent(t('sync.pairing.joinFailed', { done: '0', total: '20' }));
    expect(screen.getByText(t('sync.pairing.retry'))).toBeInTheDocument();
  });
});
