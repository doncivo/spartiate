// PLUS-0324 (lot A) : preuves strictes de l'oubli d'un appareil : zone d'échec (titre, heure, « Réessayer », « Annuler la demande »), appareil local oublié,
// oubli en cours et oubli fait sur la ligne d'un autre appareil.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { createMemorySyncPlatform } from '../../platform/sync/memory';
import type { SyncDeviceStatus } from '../../platform/sync/types';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { SyncDetailsForget, SyncDeviceForgetAction } from './SyncDetailsForget';
import { formatSyncTime } from './syncText';
import { createFakeSyncService, type FakeSyncService } from './testKit';

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003a9');
const IPHONE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb7' as DeviceId;
const NOW = '2026-12-09T08:02:00.000Z';
const FAILED_AT = '2026-12-09T07:45:00.000Z' as IsoDateTime;
const self: SyncDeviceStatus = { deviceId: SELF, platform: 'windows', self: true, lastReadAt: NOW as IsoDateTime, status: 'active' };
const iphone: SyncDeviceStatus = { deviceId: IPHONE, platform: 'ios', self: false, lastReadAt: null, status: 'active' };

let db: TestDb;
let container: AppContainer;
let sync: FakeSyncService;
const platform = createMemorySyncPlatform();

beforeEach(async () => {
  db = await openTestDb(SELF, NOW);
  sync = createFakeSyncService({ phase: 'idle', lastSyncAt: '2026-12-09T08:00:00.000Z' as IsoDateTime, folderLabel: 'Spartiate', folderKind: 'icloud', devices: [self, iphone] });
  container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync, syncPlatform: platform });
});
afterEach(async () => {
  cleanup();
  useNavigationStore.setState(INITIAL_NAVIGATION);
  await db.close();
});

const renderIt = (node: React.ReactNode) => render(<AppContainerProvider container={container}>{node}</AppContainerProvider>);
const confirmForget = async (): Promise<void> => {
  fireEvent.click(screen.getByRole('button', { name: 'Oublier iPhone' }));
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
  });
};

describe('Oubli d’un appareil (lot A)', () => {
  it('plus.synchro.oubli.titre, plus.synchro.oubli.echec-heure, plus.synchro.oubli.reessayer, plus.synchro.oubli.annuler-demande : échec de la demande d’oubli', () => {
    sync.setStatus({ forget: { failure: { deviceId: IPHONE, code: 'not-foreground', at: FAILED_AT, step: 'declare' }, deletions: [] } });
    renderIt(<SyncDetailsForget />);
    expect(screen.getByRole('heading', { name: t('sync.forget.section') })).toBeInTheDocument();
    expect(screen.getByText(t('sync.forget.failedAt', { time: formatSyncTime(FAILED_AT, db.clock.nowMs()) }))).toBeInTheDocument();
    expect(screen.getByText(t('sync.forget.retry'))).toBeInTheDocument();
    expect(screen.getByText(t('sync.forget.cancelRequest'))).toBeInTheDocument();
  });

  it('plus.synchro.oubli.cet-appareil-oublie, plus.synchro.oubli.cet-appareil-oublie-detail, plus.synchro.oubli.rejoindre-texte : cet appareil a été oublié', () => {
    sync.setStatus({ phase: 'forgotten' });
    renderIt(<SyncDetailsForget />);
    expect(screen.getByText(t('sync.forget.selfForgotten'))).toBeInTheDocument();
    expect(screen.getByText(t('sync.forget.selfForgottenDetail'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('sync.forget.rejoinLabel') }));
    expect(screen.getByText(t('sync.forget.rejoinBody'))).toBeInTheDocument();
  });

  it('plus.synchro.appareils.oubli-en-cours : l’oubli d’un autre appareil est demandé, la ligne dit « en cours »', async () => {
    sync.forgetDevice = () => new Promise(() => undefined);
    renderIt(<SyncDeviceForgetAction device={iphone} />);
    await confirmForget();
    expect(screen.getByText(t('sync.forget.pending', { device: 'iPhone' }))).toBeInTheDocument();
  });

  it('plus.synchro.appareils.oubli-fait : l’oubli d’un autre appareil a abouti', async () => {
    renderIt(<SyncDeviceForgetAction device={iphone} />);
    await confirmForget();
    expect(screen.getByText(t('sync.forget.done', { device: 'iPhone' }))).toBeInTheDocument();
  });
});
