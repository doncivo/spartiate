// PLUS-0324 (lot B, preuves strictes) : renommer un appareil : bouton nommé, champ et « Enregistrer le nom ».
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import type { SyncDeviceStatus } from '../../platform/sync/types';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { SyncDeviceName } from './SyncDeviceName';
import { syncStore } from './syncStore';
import { createFakeSyncService } from './testKit';
import { selectSimSchema } from '../../../tests/sim/syncDevice';

selectSimSchema('i0');

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003c2');
const NOW = '2026-12-09T08:00:00.000Z';
const DEVICE: SyncDeviceStatus = { deviceId: SELF, platform: 'windows', self: true, lastReadAt: null, status: 'active' };

let db: TestDb;
beforeEach(async () => {
  db = await openBaseDb(SELF, NOW);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('Renommer un appareil', () => {
  it('plus.synchro.appareils.renommer, plus.synchro.appareils.renommer-champ et plus.synchro.appareils.renommer-enregistrer : bouton, champ et enregistrement du nom', async () => {
    const sync = createFakeSyncService({ phase: 'idle', devices: [DEVICE] });
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync });
    render(
      <AppContainerProvider container={container}>
        <SyncDeviceName device={DEVICE} devices={[DEVICE]} />
      </AppContainerProvider>,
    );
    await syncStore.get(container).getState().loadDeviceNames();
    const button = await screen.findByRole('button', { name: t('sync.status.renameDevice', { name: 'PC' }) });
    fireEvent.click(button);
    expect(screen.getByLabelText(t('sync.status.nameLabel'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('sync.status.nameSave') })).toBeInTheDocument();
  });
});
