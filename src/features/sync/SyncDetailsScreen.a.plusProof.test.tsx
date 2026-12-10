// PLUS-0324 (lot A) : preuves strictes de l'en-tête (« Réglages ») et des lignes d'appareil (dernière synchronisation, dernière modification lue)
// de l'écran Appareils et synchro, chacune dans l'état qui l'affiche.
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { tSyncRefonte } from '../../i18n/syncRefonteText';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { SyncDetailsScreen } from './SyncDetailsScreen';
import { formatSyncTime } from './syncText';
import { createFakeSyncService, type FakeSyncService } from './testKit';

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003a1');
const IPHONE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4' as DeviceId;
const NOW = '2026-12-09T08:02:00.000Z';
const OWN_READ = '2026-12-09T08:00:00.000Z' as IsoDateTime;
const PHONE_READ = '2026-12-09T07:30:00.000Z' as IsoDateTime;

let db: TestDb;
let container: AppContainer;
let sync: FakeSyncService;

beforeEach(async () => {
  db = await openTestDb(SELF, NOW);
  sync = createFakeSyncService({
    phase: 'idle',
    lastSyncAt: OWN_READ,
    folderLabel: 'Spartiate',
    folderKind: 'icloud',
    devices: [
      { deviceId: SELF, platform: 'windows', self: true, lastReadAt: OWN_READ, status: 'active' },
      { deviceId: IPHONE, platform: 'ios', self: false, lastReadAt: PHONE_READ, status: 'active' },
    ],
  });
  container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync });
});
afterEach(async () => {
  cleanup();
  useNavigationStore.setState(INITIAL_NAVIGATION);
  await db.close();
});

const renderScreen = () => render(<AppContainerProvider container={container}><SyncDetailsScreen /></AppContainerProvider>);

describe('Appareils et synchro : en-tête et lignes d’appareil (lot A)', () => {
  it('plus.synchro.entete.retour : le bouton de retour dit « Réglages »', () => {
    renderScreen();
    const back = screen.getByRole('button', { name: t('sync.status.back') });
    expect(within(back).getByText(tSyncRefonte('back'))).toBeInTheDocument();
  });

  it('plus.synchro.appareils.derniere-synchro : la ligne de cet appareil dit sa dernière synchronisation', () => {
    renderScreen();
    expect(screen.getByText(t('sync.status.lastSync', { time: formatSyncTime(OWN_READ, db.clock.nowMs()) }))).toBeInTheDocument();
  });

  it('plus.synchro.appareils.derniere-lecture : la ligne d’un autre appareil dit sa dernière modification lue', () => {
    renderScreen();
    expect(screen.getByText(t('sync.status.lastRead', { time: formatSyncTime(PHONE_READ, db.clock.nowMs()) }))).toBeInTheDocument();
  });
});
