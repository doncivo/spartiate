// PLUS-0324 (survivants des mutants) : renommer un appareil : bouton « Annuler ».
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import type { SyncDeviceStatus } from '../../platform/sync/types';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { SyncDeviceName } from './SyncDeviceName';
import { syncStore } from './syncStore';
import { createFakeSyncService } from './testKit';
import { selectSimSchema } from '../../../tests/sim/syncDevice';

selectSimSchema('i0');

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003e8');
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

describe('Renommer un appareil (survivants)', () => {
  it('plus.synchro.appareils.renommer-annuler : le formulaire de renommage propose « Annuler »', async () => {
    const sync = createFakeSyncService({ phase: 'idle', devices: [DEVICE] });
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync });
    render(
      <AppContainerProvider container={container}>
        <SyncDeviceName device={DEVICE} devices={[DEVICE]} />
      </AppContainerProvider>,
    );
    await syncStore.get(container).getState().loadDeviceNames();
    fireEvent.click(await screen.findByRole('button', { name: 'Renommer PC' }));
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveTextContent('Annuler');
  });
});
