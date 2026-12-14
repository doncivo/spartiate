// PLUS-0324 (lot A) : preuves strictes de « Repartir de zéro » dans Appareils et synchro : bouton, échec avec « Réessayer », fermeture, appareils en attente,
// « Synchroniser d'abord ».
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { createMemorySyncPlatform } from '../../platform/sync/memory';
import type { SyncDeviceStatus, SyncResetStatus } from '../../platform/sync/types';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { SyncDetailsReset } from './SyncDetailsReset';
import { formatSyncTime } from './syncText';
import { createFakeSyncService, type FakeSyncService } from './testKit';

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003a8');
const IPHONE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb6' as DeviceId;
const NOW = '2026-12-09T08:02:00.000Z';
const PHONE_READ = '2026-12-09T07:30:00.000Z' as IsoDateTime;
const self: SyncDeviceStatus = { deviceId: SELF, platform: 'windows', self: true, lastReadAt: NOW as IsoDateTime, status: 'active' };
const iphone: SyncDeviceStatus = { deviceId: IPHONE, platform: 'ios', self: false, lastReadAt: PHONE_READ, status: 'active' };
const base: SyncResetStatus = { role: 'initiator', step: 'snapshot', by: SELF, superseded: false, waiting: [], reminder: false, startedAt: NOW as IsoDateTime, resumed: false, failure: null };

let db: TestDb;
let container: AppContainer;
let sync: FakeSyncService;
const platform = createMemorySyncPlatform();

beforeEach(async () => {
  db = await openTestDb(SELF, NOW);
  if (!(await platform.key.status()).present) {
    await platform.folder.choose();
    await platform.key.create();
  }
  sync = createFakeSyncService({ phase: 'idle', lastSyncAt: '2026-12-09T08:00:00.000Z' as IsoDateTime, folderLabel: 'Spartiate', folderKind: 'icloud', devices: [self, iphone] });
  container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync, syncPlatform: platform });
});
afterEach(async () => {
  cleanup();
  useNavigationStore.setState(INITIAL_NAVIGATION);
  await db.close();
});

const renderIt = () => render(<AppContainerProvider container={container}><SyncDetailsReset /></AppContainerProvider>);
const keyRead = (): Promise<void> =>
  act(async () => {
    await platform.key.status();
  });

describe('Repartir de zéro dans Appareils et synchro (lot A)', () => {
  it('plus.reinitialiser-synchro.section.bouton : le bouton « Réinitialiser la synchronisation »', async () => {
    renderIt();
    await keyRead();
    expect(screen.getByText(t('sync.reset.action'))).toBeInTheDocument();
  });

  it('plus.reinitialiser-synchro.section.fermer : réinitialisation terminée, « Fermer »', async () => {
    renderIt();
    sync.setStatus({ reset: { ...base, step: 'done' } });
    await keyRead();
    expect(screen.getByText(t('sync.reset.dismiss'))).toBeInTheDocument();
  });

  it('plus.reinitialiser-synchro.section.echec, plus.reinitialiser-synchro.section.reessayer : échec gardé avec l’heure du dernier essai et « Réessayer »', async () => {
    const failure = { code: 'io', at: '2026-12-09T07:45:00.000Z' as IsoDateTime, step: 'snapshot' } as const;
    renderIt();
    sync.setStatus({ reset: { ...base, failure } });
    await keyRead();
    expect(screen.getByText(t('sync.reset.failedAt', { time: formatSyncTime(failure.at, db.clock.nowMs()) }))).toBeInTheDocument();
    expect(screen.getByText(t('sync.reset.retry'))).toBeInTheDocument();
  });

  it('plus.reinitialiser-synchro.section.attente-derniere : appareil pas encore réassocié, sa dernière synchronisation', async () => {
    renderIt();
    sync.setStatus({ reset: { ...base, step: 'waiting-devices', waiting: [IPHONE] } });
    await keyRead();
    expect(screen.getByText(t('sync.reset.waitingLastSync', { time: formatSyncTime(PHONE_READ, db.clock.nowMs()) }))).toBeInTheDocument();
  });

  it('plus.reinitialiser-synchro.section.synchroniser-d-abord : un appareil en retard, « Synchroniser d’abord »', async () => {
    sync.resetSync = () => Promise.resolve({ kind: 'lagging', device: null });
    renderIt();
    await keyRead();
    fireEvent.click(screen.getByRole('button', { name: t('sync.reset.actionLabel') }));
    fireEvent.change(screen.getByPlaceholderText('RÉINITIALISER'), { target: { value: 'RÉINITIALISER' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    });
    expect(screen.getByText(t('sync.reset.syncFirst'))).toBeInTheDocument();
  });
});
