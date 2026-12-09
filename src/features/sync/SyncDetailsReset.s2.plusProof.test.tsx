import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { tSyncRefonte } from '../../i18n/syncRefonteText';
import { createMemorySyncPlatform } from '../../platform/sync/memory';
import type { SyncDeviceStatus, SyncResetStatus } from '../../platform/sync/types';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { SyncDetailsReset } from './SyncDetailsReset';
import { createFakeSyncService, type FakeSyncService } from './testKit';

/** PLUS-0324 (lot s2) : « Repartir de zéro » dans Plus › Avancé : titre, appareil à réassocier, corps de la carte, opération en cours. */
const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000000e7');
const IPHONE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' as DeviceId;
const NOW = '2026-10-06T08:02:00.000Z';
const self: SyncDeviceStatus = { deviceId: SELF, platform: 'windows', self: true, lastReadAt: NOW as IsoDateTime, status: 'active' };
const iphone: SyncDeviceStatus = { deviceId: IPHONE, platform: 'ios', self: false, lastReadAt: null, status: 'active' };
const required: SyncResetStatus = { role: 'required', step: 'required', by: IPHONE, superseded: false, waiting: [], reminder: false, startedAt: NOW as IsoDateTime, resumed: false, failure: null };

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
  sync = createFakeSyncService({ phase: 'idle', lastSyncAt: '2026-10-06T08:00:00.000Z' as IsoDateTime, folderLabel: 'Spartiate', folderKind: 'icloud', devices: [self, iphone] });
  container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync, syncPlatform: platform });
});
afterEach(async () => {
  cleanup();
  useNavigationStore.setState(INITIAL_NAVIGATION);
  await db.close();
});

const renderIn = () => render(<AppContainerProvider container={container}><SyncDetailsReset /></AppContainerProvider>);
const keyRead = (): Promise<void> =>
  act(async () => {
    await platform.key.status();
  });

describe('Plus › Avancé › Repartir de zéro (lot s2)', () => {
  it('plus.reinitialiser-synchro.section.titre, .corps, .corps-gras : titre rouge et carte d’action avec son avertissement', async () => {
    renderIn();
    await keyRead();
    expect(screen.getByRole('heading', { name: t('sync.reset.section') })).toBeInTheDocument();
    const card = screen.getByTestId('sync-reset').querySelector('.ct-sync__resetBody') as HTMLElement;
    expect(card).toHaveTextContent(tSyncRefonte('resetBodyBefore'));
    expect(within(card).getByText(tSyncRefonte('resetBodyStrong'))).toBeInTheDocument();
  });

  it('plus.reinitialiser-synchro.section.requise : un autre appareil a réinitialisé, le détail le nomme', async () => {
    renderIn();
    sync.setStatus({ phase: 'reset-required', reset: required });
    await keyRead();
    expect(within(screen.getByTestId('sync-reset')).getByText(t('sync.reset.requiredDetail', { device: 'iPhone' }))).toBeInTheDocument();
  });

  it('plus.reinitialiser-synchro.section.en-cours : « Continuer » lancé, l’état dit « Réinitialisation en cours… »', async () => {
    sync.resetSync = () => new Promise(() => undefined);
    renderIn();
    await keyRead();
    fireEvent.click(screen.getByRole('button', { name: 'Réinitialiser la synchronisation avec une nouvelle clé' }));
    fireEvent.change(screen.getByPlaceholderText('RÉINITIALISER'), { target: { value: 'RÉINITIALISER' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    });
    expect(screen.getByTestId('sync-reset-notice')).toHaveTextContent(t('sync.reset.running'));
  });
});
