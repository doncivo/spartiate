// PLUS-0324 (lot B) : preuves des éléments d'inventaire du dossier de synchro (Plus › Sources et synchro), chacun dans l'état qui l'affiche.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceAck, EpochId } from '../../domain/sync/format';
import { asEntityId, type DeviceId, type Hlc, type IsoDateTime } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { MemorySyncFolder, SyncPlatformError, createMemorySyncPlatform, type MemorySyncPlatform, type SyncPlatform } from '../../platform/sync';
import { createFakeDesktop } from '../../platform/desktop/testing';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { writeMarkerFailed } from '../settings/restoreMemo';
import { clearMarkerFailedMemo } from '../settings/restoreMemoPeek';
import { RestoreMarkerResume } from './RestoreMarkerResume';
import { startSyncIntegration, type SyncIntegration } from './startSync';
import { t } from '../../i18n';
import { tBackupRestore } from '../../i18n/backupRestoreText';
import { JoinProgress } from './JoinProgress';
import { JOIN_META } from './pairingStatus';
import { SyncDetailsPairing } from './SyncDetailsPairing';
import { SyncSettingsSection } from './SyncSettingsSection';
import { createFakeSyncService, type FakeSyncService } from './testKit';
import { selectSimSchema } from '../../../tests/sim/syncDevice';

selectSimSchema('i0');

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003b1');
const PC = '70000000-0000-4000-8000-0000000003b2' as DeviceId;
const NOW = '2026-12-09T08:00:00.000Z';

let db: TestDb;
let sync: FakeSyncService;
let integration: SyncIntegration | null = null;

beforeEach(async () => {
  db = await openBaseDb(SELF, NOW);
  sync = createFakeSyncService({ phase: 'idle', folderLabel: 'Spartiate', folderKind: 'icloud', lastSyncAt: '2026-12-09T07:59:00.000Z' as IsoDateTime });
});

afterEach(async () => {
  cleanup();
  integration?.dispose();
  integration = null;
  clearMarkerFailedMemo();
  vi.restoreAllMocks();
  await db.close();
});

function containerFor(platform: SyncPlatform, os: 'ios' | 'windows'): AppContainer {
  return createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync, syncPlatform: platform, desktop: createFakeDesktop(), platform: { runtime: 'tauri', os } });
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

/** Appareil lié avec sa clé. */
async function boundWithKey(kind: 'ios' | 'windows'): Promise<MemorySyncPlatform> {
  const platform = createMemorySyncPlatform({ folder: new MemorySyncFolder('icloud'), platform: kind });
  await platform.folder.choose();
  await platform.key.create();
  await platform.bindDevice(SELF);
  return platform;
}

describe('Dossier de synchro : ligne', () => {
  it('plus.dossier-synchro.ligne.echec-reintegration : échec de réintégration visible même sans dossier', async () => {
    sync.setStatus({ reintegrationFailure: { fields: 3, tables: ['meal_entry'], at: '2026-12-09T07:30:00.000Z' as IsoDateTime, errors: ['DbError'] } });
    renderIn(containerFor(createMemorySyncPlatform(), 'windows'), <SyncSettingsSection />);
    expect(await screen.findByTestId('sync-reintegration-failure')).toHaveTextContent('3 éléments reçus d’une version plus récente n’ont pas pu être intégrés');
    expect(screen.getByTestId('sync-folder-state')).toHaveTextContent('Non configurée');
  });

  it('plus.dossier-synchro.ligne.choisir-en-cours : « Choix du dossier… » pendant le choix', async () => {
    const platform = createMemorySyncPlatform();
    let release: () => void = () => undefined;
    const pending: SyncPlatform = { ...platform, folder: { ...platform.folder, choose: () => new Promise((resolve) => (release = () => resolve(platform.folder.choose()))) } };
    renderIn(containerFor(pending, 'windows'), <SyncSettingsSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'Choisir le dossier de synchronisation' }));
    expect(await screen.findByRole('button', { name: 'Choisir le dossier de synchronisation' })).toHaveTextContent('Choix du dossier…');
    await act(async () => {
      release();
      await Promise.resolve();
    });
  });

  it('plus.dossier-synchro.ligne.cle-absente-iphone : iPhone lié sans clé', async () => {
    renderIn(containerFor(await folderFromPc('ios'), 'ios'), <SyncSettingsSection />);
    expect(await screen.findByTestId('sync-folder-state')).toHaveTextContent('Cet iPhone n’a pas la clé de chiffrement : associe-le au PC');
  });

  it('plus.dossier-synchro.ligne.erreur-coffre : PC, coffre de Windows indisponible', async () => {
    const platform = await boundWithKey('windows');
    platform.testing.setVaultAvailable(false);
    renderIn(containerFor(platform, 'windows'), <SyncSettingsSection />);
    expect(await screen.findByTestId('sync-folder-state')).toHaveTextContent('Le coffre de Windows est indisponible');
  });

  it('plus.dossier-synchro.ligne.erreur-circletasks : dossier de l’autre app refusé', async () => { // ancien-ok: identifiant de l'inventaire Plus
    const platform = createMemorySyncPlatform();
    const foreign: SyncPlatform = { ...platform, folder: { ...platform.folder, choose: () => Promise.reject(new SyncPlatformError('foreign-folder')) } };
    renderIn(containerFor(foreign, 'windows'), <SyncSettingsSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'Choisir le dossier de synchronisation' }));
    expect(await screen.findByText('Ce dossier appartient à CircleTasks : Spartiate ne le lie jamais. Choisis un autre dossier (par exemple « Spartiate » dans iCloud Drive).')).toHaveAttribute('data-testid', 'sync-folder-state'); // ancien-ok: texte du refus
  });

  it('plus.dossier-synchro.ligne.oublier-texte : texte de la boîte « Oublier »', async () => {
    renderIn(containerFor(await boundWithKey('windows'), 'windows'), <SyncSettingsSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'Oublier le dossier de synchronisation' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Cet appareil ne se synchronisera plus ; ses données restent sur l’appareil. Pour retirer aussi la clé de synchronisation, choisis « Oublier le dossier et la clé ». Sans elle, les données d’iCloud Drive deviennent illisibles ici (garde ta clé de secours).');
  });
});

describe('Nouvelle synchronisation (iPhone sans clé)', () => {
  it('plus.dossier-synchro.nouvelle-synchro.aide, .confirmation-texte, .refus', async () => {
    renderIn(containerFor(await folderFromPc('ios'), 'ios'), <SyncSettingsSection />);
    expect(await screen.findByText('Seulement si aucun autre appareil ne synchronise encore dans ce dossier')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Commencer une nouvelle synchronisation sur cet iPhone' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Commencer une nouvelle synchronisation sur cet iPhone ?' });
    expect(dialog).toHaveTextContent('Cet iPhone créera sa propre clé de chiffrement. Si ton PC synchronise déjà dans ce dossier, iCloud ne l’a peut-être pas encore téléchargé : tes appareils ne se verraient plus. Dans ce cas, annule, attends qu’iCloud ait téléchargé le dossier et choisis « Associer au PC ».');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Commencer quand même' }));
    });
    // Refus visible (dossier avec données) : sync-start-notice.
    expect(await screen.findByTestId('sync-start-notice')).toHaveTextContent('Ce dossier contient déjà des données chiffrées : associe cet appareil');
  });
});

describe('Association de cet appareil', () => {
  it('plus.dossier-synchro.association.associer-iphone : iPhone non configuré, ligne « Associer au PC »', async () => {
    renderIn(containerFor(createMemorySyncPlatform({ platform: 'ios' }), 'ios'), <SyncSettingsSection />);
    expect(await screen.findByRole('button', { name: 'Associer cet iPhone au PC : scanner le code d’association' })).toBeInTheDocument();
  });

  it('plus.dossier-synchro.association.associer-ouverture : PC sans clé, « Ouverture… » pendant l’ouverture de la fenêtre', async () => {
    const platform = await folderFromPc('windows');
    const pending: SyncPlatform = { ...platform, key: { ...platform.key, openPairing: () => new Promise<never>(() => undefined) } };
    renderIn(containerFor(pending, 'windows'), <SyncSettingsSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'Associer cet appareil avec la clé de secours' }));
    expect(await screen.findByRole('button', { name: 'Associer cet appareil avec la clé de secours' })).toHaveTextContent('Ouverture…');
  });

  it('plus.dossier-synchro.association.associer-echec : échec d’ouverture dit (sync-pairing-notice)', async () => {
    const platform = await folderFromPc('windows');
    const failing: SyncPlatform = { ...platform, key: { ...platform.key, openPairing: () => Promise.reject(new SyncPlatformError('io')) } };
    renderIn(containerFor(failing, 'windows'), <SyncSettingsSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'Associer cet appareil avec la clé de secours' }));
    expect(await screen.findByTestId('sync-pairing-notice')).toHaveTextContent('Installation incomplète : mets l’app à jour (sans la supprimer) puis réessaie');
  });

  it('plus.dossier-synchro.association.afficher-code : PC avec clé, « Associer l’iPhone » sous le dossier', async () => {
    renderIn(containerFor(await boundWithKey('windows'), 'windows'), <SyncSettingsSection />);
    expect(await screen.findByRole('button', { name: 'Associer l’iPhone : afficher le code d’association' })).toBeInTheDocument();
  });

  it('plus.dossier-synchro.association.progression : iPhone avec clé, progression de la jonction', async () => {
    sync.setStatus({ progress: { done: 1200, total: 5000 } });
    renderIn(containerFor(await boundWithKey('ios'), 'ios'), <SyncSettingsSection />);
    expect(await screen.findByTestId('sync-join-count')).toHaveTextContent(/Réception de tes données… 1\s200 \/ 5\s000/);
    expect(screen.getByRole('progressbar', { name: 'Réception des données de la synchronisation' })).toBeInTheDocument();
  });
});

describe('Marqueur de restauration en échec', () => {
  it('plus.marqueur-restauration.reprise.reprendre-confirmation : « Reprendre la synchronisation ? »', async () => {
    writeMarkerFailed({ backup: 'spartiate-backup.db', code: 'io', at: NOW });
    const container = containerFor(await boundWithKey('windows'), 'windows');
    integration = startSyncIntegration(container, { document: { visibilityState: 'visible', addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as Document, setInterval: () => 0, clearInterval: () => undefined, setTimeout: () => 0, clearTimeout: () => undefined });
    renderIn(container, <RestoreMarkerResume />);
    fireEvent.click(await screen.findByRole('button', { name: 'Reprendre la synchronisation' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Reprendre la synchronisation ?' });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent(tBackupRestore('resumeSyncText'));
  });

});

describe('Erreurs du dossier, arrivée et clé illisible', () => {
  async function chooseFailing(code: 'rate-limited' | 'folder-too-large'): Promise<void> {
    const platform = createMemorySyncPlatform();
    const failing: SyncPlatform = { ...platform, folder: { ...platform.folder, choose: () => Promise.reject(new SyncPlatformError(code)) } };
    renderIn(containerFor(failing, 'windows'), <SyncSettingsSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'Choisir le dossier de synchronisation' }));
  }

  it('plus.dossier-synchro.ligne.erreur-trop-de-tentatives : le choix du dossier est refusé (trop de tentatives), la cause est dite', async () => {
    await chooseFailing('rate-limited');
    expect(await screen.findByText(t('sync.folder.errorRateLimited'))).toBeInTheDocument();
  });

  it('plus.dossier-synchro.ligne.erreur-trop-gros : le dossier est trop volumineux, la cause est dite', async () => {
    await chooseFailing('folder-too-large');
    expect(await screen.findByText(t('sync.folder.errorTooLarge'))).toBeInTheDocument();
  });

  it('plus.jonction.progression.echec-horloge : arrivée bloquée par une horloge en retard', async () => {
    await db.data.repos.sync.setMeta(JOIN_META, JSON.stringify({ epoch: 'e0001-x', from: SELF, seq: 1, done: 0, total: 20, failure: 'clock-ahead' }));
    renderIn(containerFor(await boundWithKey('ios'), 'ios'), <JoinProgress />);
    expect(await screen.findByText(t('sync.pairing.joinFailedClock'))).toBeInTheDocument();
  });

  it('plus.association.ligne.cle-illisible : coffre illisible alors que la synchro est à jour', async () => {
    const platform = await boundWithKey('windows');
    const unreadable: SyncPlatform = { ...platform, key: { ...platform.key, status: () => Promise.reject(new SyncPlatformError('vault-unavailable')) } };
    renderIn(containerFor(unreadable, 'windows'), <SyncDetailsPairing />);
    expect(await screen.findByText(t('sync.pairing.keyUnreadable'))).toBeInTheDocument();
  });
});
