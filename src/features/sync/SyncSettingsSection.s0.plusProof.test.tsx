// PLUS-0324 (lot s0) : preuves du dossier de synchro (états d'erreur, lecture, « Nouvelle synchronisation ») et de l'association (notice « associé »,
// caméra refusée, réglages iOS), chacune dans l'état qui l'affiche. Échantillons synthétiques.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceAck, EpochId } from '../../domain/sync/format';
import { asEntityId, type DeviceId, type Hlc, type IsoDateTime } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { MemorySyncFolder, SyncPlatformError, createMemorySyncPlatform, type MemorySyncPlatform, type SyncPlatform } from '../../platform/sync';
import { createFakeDesktop, type FakeDesktop } from '../../platform/desktop/testing';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { startDesktopIntegration } from '../app/desktop';
import { JoinProgress } from './JoinProgress';
import { JOIN_META, onPairingChange } from './pairingStatus';
import { SyncDetailsPairing } from './SyncDetailsPairing';
import { SyncSettingsSection } from './SyncSettingsSection';
import { createFakeSyncService, type FakeSyncService } from './testKit';
import { selectSimSchema } from '../../../tests/sim/syncDevice';

selectSimSchema('i0');

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003c1');
const PC = '70000000-0000-4000-8000-0000000003c2' as DeviceId;
const NOW = '2026-12-09T08:00:00.000Z';

let db: TestDb;
let sync: FakeSyncService;
let desktop: FakeDesktop;

beforeEach(async () => {
  db = await openBaseDb(SELF, NOW);
  desktop = createFakeDesktop();
  sync = createFakeSyncService({ phase: 'idle', folderLabel: 'Spartiate', folderKind: 'icloud', lastSyncAt: '2026-12-09T07:59:00.000Z' as IsoDateTime });
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await db.close();
});

function containerFor(platform: SyncPlatform, os: 'ios' | 'windows'): AppContainer {
  return createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync, syncPlatform: platform, desktop, platform: { runtime: 'tauri', os } });
}
const renderIn = (container: AppContainer, node: React.ReactNode) => render(<AppContainerProvider container={container}>{node}</AppContainerProvider>);

/** Dossier où le PC a déjà publié sous sa clé ; l'appareil rendu (`kind`) l'a choisi sans clé. */
async function folderFromPc(kind: 'ios' | 'windows'): Promise<MemorySyncPlatform> {
  const folder = new MemorySyncFolder('icloud');
  const pc = createMemorySyncPlatform({ folder, nowMs: () => db.clock.nowMs() });
  await pc.folder.choose();
  await pc.key.create();
  await pc.bindDevice(PC);
  const epoch = `e0001-${PC}` as EpochId;
  const hlc = `000001759651200-0000-${PC}` as Hlc;
  await pc.appendJournal({ epoch, segment: 1, expectRecords: 0, sv: 14, maxHlc: hlc, records: ['{}'] });
  await pc.writeState({
    sv: 14,
    state: { deviceId: PC, platform: 'windows', appVersion: '0.2.1', sm: 1, sv: 14, epoch, stateSeq: 1, head: { epoch, segment: 1, record: 1, hlc, stateSeq: 1 }, acks: new Map<DeviceId, DeviceAck>(), snapshot: null, purgeHorizon: null, lastSyncHlc: hlc, forgotten: [], reset: null },
  });
  const other = createMemorySyncPlatform({ folder, platform: kind, nowMs: () => db.clock.nowMs() });
  await other.folder.choose();
  await other.bindDevice(SELF);
  return other;
}

/** Plateforme dont la lecture du dossier lié échoue avec ce code. */
function infoFailing(code: 'io' | 'folder-unreachable' | 'vault-unavailable' | 'key-mismatch', os: 'ios' | 'windows'): SyncPlatform {
  const platform = createMemorySyncPlatform({ platform: os });
  return { ...platform, folder: { ...platform.folder, info: () => Promise.reject(new SyncPlatformError(code)) } };
}

describe('PLUS-0324 lot s0 : dossier de synchro', () => {
  it('plus.dossier-synchro.ligne.chargement : tant que le dossier est lu, la ligne « Dossier de synchro » est occupée (aria-busy)', async () => {
    const platform = createMemorySyncPlatform();
    const pending: SyncPlatform = { ...platform, folder: { ...platform.folder, info: () => new Promise<never>(() => undefined) } };
    renderIn(containerFor(pending, 'windows'), <SyncSettingsSection />);
    const label = await screen.findByText(t('sync.folder.rowLabel'));
    expect(label.parentElement).toHaveAttribute('aria-busy', 'true');
  });

  it('plus.dossier-synchro.ligne.erreur : erreur du dossier lié, texte générique (jamais le message technique)', async () => {
    renderIn(containerFor(infoFailing('io', 'windows'), 'windows'), <SyncSettingsSection />);
    expect(await screen.findByTestId('sync-folder-state')).toHaveTextContent(t('sync.folder.errorGeneric'));
    expect(screen.getByTestId('sync-folder-state')).toHaveAttribute('role', 'status');
  });

  it('plus.dossier-synchro.ligne.erreur-inaccessible-iphone : iPhone, dossier iCloud Drive inaccessible', async () => {
    renderIn(containerFor(infoFailing('folder-unreachable', 'ios'), 'ios'), <SyncSettingsSection />);
    expect(await screen.findByTestId('sync-folder-state')).toHaveTextContent(t('sync.folder.errorUnreachableIos'));
    expect(screen.getByTestId('sync-folder-state')).toHaveAttribute('role', 'status');
  });

  it('plus.dossier-synchro.ligne.erreur-trousseau : iPhone, Trousseau indisponible', async () => {
    renderIn(containerFor(infoFailing('vault-unavailable', 'ios'), 'ios'), <SyncSettingsSection />);
    expect(await screen.findByTestId('sync-folder-state')).toHaveTextContent(t('sync.folder.errorVaultIos'));
    expect(screen.getByTestId('sync-folder-state')).toHaveAttribute('role', 'status');
  });

  it('plus.dossier-synchro.ligne.erreur-cle-differente : dossier chiffré avec une autre clé', async () => {
    renderIn(containerFor(infoFailing('key-mismatch', 'windows'), 'windows'), <SyncSettingsSection />);
    expect(await screen.findByTestId('sync-folder-state')).toHaveTextContent(t('sync.key.mismatch'));
    expect(screen.getByTestId('sync-folder-state')).toHaveAttribute('role', 'status');
  });

  it('plus.dossier-synchro.nouvelle-synchro.ligne : iPhone lié sans clé, la ligne « Nouvelle synchronisation »', async () => {
    renderIn(containerFor(await folderFromPc('ios'), 'ios'), <SyncSettingsSection />);
    expect(await screen.findByText(t('sync.key.startNew'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('sync.key.startNewLabel') })).toBeInTheDocument();
  });
});

describe('PLUS-0324 lot s0 : association', () => {
  it('plus.association.ligne.camera-refusee et .ouvrir-reglages : iPhone à associer, caméra refusée, lien vers les réglages d’iOS', async () => {
    const phone = createMemorySyncPlatform({ platform: 'ios' });
    phone.testing.setCameraPermission('denied');
    renderIn(containerFor(phone, 'ios'), <SyncSettingsSection platform={phone} />);
    expect(await screen.findByTestId('sync-camera-denied')).toHaveTextContent(t('sync.pairing.ios.cameraDenied'));
    expect(screen.getByRole('button', { name: t('sync.pairing.ios.openSettingsLabel') })).toHaveTextContent(t('sync.pairing.ios.openSettings'));
  });

  it('plus.association.ligne.associe-ici : PC sans clé, après l’import de la clé, « Cet appareil est associé »', async () => {
    const joiner = await folderFromPc('windows');
    const container = containerFor(joiner, 'windows');
    startDesktopIntegration(container);
    renderIn(container, <SyncDetailsPairing />);
    const settled = new Promise<void>((resolve) => {
      const stop = onPairingChange(container, () => {
        stop();
        resolve();
      });
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Associer cet appareil avec la clé de secours' }));
    await act(async () => {
      await settled;
    });
    vi.spyOn(joiner.key, 'status').mockResolvedValue({ present: true, kid: '0123456789abcdef' });
    await act(async () => {
      desktop.emitSyncPaired();
      await Promise.resolve();
    });
    expect(await screen.findByTestId('sync-pairing-notice')).toHaveTextContent(t('sync.pairing.thisDevicePaired'));
    expect(screen.getByTestId('sync-pairing-notice')).toHaveAttribute('role', 'status');
  });

  it('plus.jonction.progression.attente : jonction en attente de données, « Réception de tes données en attente : {done} / {total} »', async () => {
    const platform = createMemorySyncPlatform({ folder: new MemorySyncFolder('icloud'), platform: 'ios' });
    await platform.folder.choose();
    await platform.key.create();
    await platform.bindDevice(SELF);
    await db.data.repos.sync.setMeta(JOIN_META, JSON.stringify({ epoch: 'e0001-x', from: SELF, seq: 1, done: 4, total: 20 }));
    renderIn(containerFor(platform, 'ios'), <JoinProgress />);
    expect(await screen.findByTestId('sync-join-waiting')).toHaveTextContent(t('sync.pairing.joinWaiting', { done: '4', total: '20' }));
    expect(screen.getByRole('status')).toBeInTheDocument();
  });
});
