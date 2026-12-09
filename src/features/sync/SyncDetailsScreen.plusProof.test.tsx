// PLUS-0324 (lot B) : preuves des éléments d'inventaire de Plus › Sources et synchro › Appareils et synchro (SyncDetailsScreen et ses blocs),
// chacun dans l'état qui l'affiche.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LEGACY_SYNC_CATALOGUE } from '../../../tests/fixtures/legacy-schema/catalogue';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { EpochCarryReport } from '../../domain/sync/epochCarryReport';
import { EMPTY_CARRY_REPORT_BODY } from '../../domain/sync/epochCarryReport';
import type { EpochId } from '../../domain/sync/format';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import type { DataAccess } from '../../db/repositories';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { MemorySyncFolder, createMemorySyncPlatform, type MemorySyncPlatform } from '../../platform/sync';
import type { SyncDeviceStatus, SyncResetStatus } from '../../platform/sync/types';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { t } from '../../i18n';
import { rescueText } from '../../i18n/syncRescue';
import { SyncDetailsReset } from './SyncDetailsReset';
import { SyncDetailsScreen } from './SyncDetailsScreen';
import { syncStore } from './syncStore';
import { createFakeSyncService, type FakeSyncService } from './testKit';

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003c1');
const IPHONE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3' as DeviceId;
const NOW = '2026-12-09T08:02:00.000Z';

const self: SyncDeviceStatus = { deviceId: SELF, platform: 'windows', self: true, lastReadAt: NOW as IsoDateTime, status: 'active' };
const phone: SyncDeviceStatus = { deviceId: IPHONE, platform: 'ios', self: false, lastReadAt: '2026-12-09T07:30:00.000Z' as IsoDateTime, status: 'active' };

let db: TestDb;
let sync: FakeSyncService;
let platform: MemorySyncPlatform;

beforeEach(async () => {
  db = await openTestDb(SELF, NOW);
  sync = createFakeSyncService({ phase: 'idle', lastSyncAt: '2026-12-09T08:00:00.000Z' as IsoDateTime, folderLabel: 'Spartiate', folderKind: 'icloud', devices: [self, phone] });
  platform = createMemorySyncPlatform({ folder: new MemorySyncFolder('icloud') });
  await platform.folder.choose();
  await platform.key.create();
  await platform.bindDevice(SELF);
});

afterEach(async () => {
  cleanup();
  useNavigationStore.setState(INITIAL_NAVIGATION);
  await db.close();
});

function make(data: DataAccess = db.data): AppContainer {
  return createAppContainer({ catalogue: LEGACY_SYNC_CATALOGUE, clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data, sync, syncPlatform: platform });
}
const renderIn = (container: AppContainer, node: React.ReactNode) => render(<AppContainerProvider container={container}>{node}</AppContainerProvider>);
/** Lecture de la clé (« Réinitialiser », identifiant court) attendue : l'écran a son état final, sans délai. */
const keyRead = (): Promise<void> =>
  act(async () => {
    await platform.key.status();
  });

describe('Appareils et synchro : écran, carte d’état, appareils', () => {
  it('plus.synchro.entete.ecran, plus.synchro.etat.carte, plus.synchro.appareils.appareil, plus.association.ligne.libelle', async () => {
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    // Écran de détails : section APPAREILS et carte d'état.
    expect(screen.getByRole('heading', { name: 'Appareils' })).toBeInTheDocument();
    expect(screen.getByTestId('sync-status-text')).toHaveTextContent(/À jour/);
    // Ligne d'appareil : nom, dernière lecture, pastille de statut ; « Cet appareil » pour soi.
    const rows = document.querySelectorAll<HTMLElement>('.ct-sync__device[data-device-id]');
    expect(rows).toHaveLength(2);
    const own = document.querySelector<HTMLElement>(`[data-device-id="${SELF}"]`) as HTMLElement;
    expect(own).toHaveTextContent('Cet appareil');
    expect(own).toHaveTextContent(/Dernière synchronisation : /);
    const other = document.querySelector<HTMLElement>(`[data-device-id="${IPHONE}"]`) as HTMLElement;
    expect(other).toHaveTextContent(/Dernière modification lue : /);
    expect(within(other).getByText('Actif')).toBeInTheDocument();
    // Ligne d'association : « Nouvel appareil ».
    expect(screen.getByText('Nouvel appareil')).toBeInTheDocument();
  });

  it('plus.synchro.appareils.aucun : « Aucun appareil lu pour l’instant »', async () => {
    sync.setStatus({ devices: [] });
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    expect(screen.getByTestId('sync-devices-empty')).toHaveTextContent('Aucun appareil lu pour l’instant');
  });

  it('plus.synchro.suppression-propre.bloc : échec de suppression de ses propres fichiers', async () => {
    sync.setStatus({ ownDelete: [{ epoch: `e0001-${SELF}` as EpochId, kind: 'epoch', orphan: false, code: 'io', at: '2026-12-09T08:00:00.000Z' as IsoDateTime }] });
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    expect(await screen.findByText(/Des fichiers anciens de cet appareil n'ont pas pu être supprimés : /)).toBeInTheDocument();
  });
});

describe('Oubli d’appareil : cet appareil oublié', () => {
  it('plus.synchro.oubli.cet-appareil-oublie-detail et plus.synchro.oubli.rejoindre-texte', async () => {
    sync.setStatus({ phase: 'forgotten' });
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    expect(screen.getByText('Un autre appareil l’a oublié. Tes données restent sur cet appareil : elles seront fusionnées et publiées sous un nouvel identifiant.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Associer de nouveau cet appareil' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Associer de nouveau cet appareil ?' });
    expect(dialog).toHaveTextContent('Le dossier est délié (la clé est gardée), cet appareil reçoit un nouvel identifiant, puis l’app redémarre ; choisis alors de nouveau le dossier Spartiate. Rien n’est effacé : tes données sont fusionnées puis publiées.');
  });
});

describe('Avertissements : actions de secours', () => {
  it('plus.synchro.avertissements.secours, .reprise-complete-confirmation, .reprise-complete-texte', async () => {
    const container = make();
    syncStore.get(container).setState({ status: { ...sync.status(), warnings: ['received-unapplied'] } });
    renderIn(container, <SyncDetailsScreen slots={{ pairing: null, conflicts: null, version: null, forget: null, reset: null }} />);
    // Actions de secours selon l'avertissement : « Lancer une reprise complète ».
    fireEvent.click(screen.getByRole('button', { name: 'Lancer une reprise complète' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Lancer une reprise complète ?' });
    expect(dialog).toHaveTextContent('Les données reçues sont relues depuis le dernier instantané et fusionnées avec celles de cet appareil ; rien n’est effacé. Une ligne supprimée sur cet appareil n’est pas recréée.');
    expect(sync.fullResumeCalls).toBe(0);
  });
});

describe('Compte rendu de report et conflits', () => {
  it('plus.synchro.compte-rendu.non-vu : compte rendu non acquitté « Non vu »', async () => {
    const report: EpochCarryReport = { id: 1, epoch: `e0002-${IPHONE}`, cause: 'restore', reporter: SELF, opener: IPHONE, mode: 'replace', createdAt: '2026-12-09T07:00:00.000Z' as IsoDateTime, banner: true, acknowledgedAt: null, damaged: false, ...EMPTY_CARRY_REPORT_BODY };
    const repo = { unacknowledged: () => Promise.resolve([report]), list: () => Promise.resolve([report]) };
    const data = { ...db.data, repos: { ...db.data.repos, carryReports: () => Promise.resolve(repo) } } as unknown as DataAccess;
    renderIn(make(data), <SyncDetailsScreen />);
    await keyRead();
    expect(await screen.findByText('Non vu')).toHaveAttribute('data-unseen', 'true');
  });

  it('plus.synchro.conflits.illisibles : plusieurs lignes du journal illisibles, dites', async () => {
    for (const at of ['2026-12-08T10:00:00.000Z', '2026-12-08T11:00:00.000Z']) {
      await db.driver.execute("INSERT INTO conflict_log (table_name, row_id, field, kept_value, discarded_value, detected_at) VALUES ('task', ?, 'title', '{altéré', '\"x\"', ?)", [`10000000-0000-4000-8000-00000000000${at.slice(12, 13)}`, at]);
    }
    sync.setStatus({ conflictsThisWeek: 2 });
    renderIn(make(), <SyncDetailsScreen />);
    expect(await screen.findByText('2 conflits du journal sont illisibles et ne sont pas affichés')).toHaveAttribute('role', 'status');
  });
});

describe('Réinitialiser la synchronisation : initiateur en attente des appareils', () => {
  const reset: SyncResetStatus = { role: 'initiator', step: 'waiting-devices', by: SELF, superseded: false, waiting: [IPHONE], reminder: false, startedAt: NOW as IsoDateTime, resumed: false, failure: null };

  it('plus.reinitialiser-synchro.section.attente-titre, .attente-aide, .cle-titre', async () => {
    sync.setStatus({ reset });
    renderIn(make(), <SyncDetailsReset />);
    await keyRead();
    expect(screen.getByRole('heading', { name: 'Appareils à associer de nouveau' })).toBeInTheDocument();
    expect(screen.getByText('Associe chaque appareil avec la nouvelle clé (QR ou clé de secours), ou oublie-le. Aucun appareil n’est oublié sans ton choix.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nouvelle clé de secours' })).toBeInTheDocument();
  });
});

describe('Appareils : noms, clé absente, secours, fichiers orphelins', () => {
  it('plus.synchro.appareils.noms-locaux : l’aide dit que les noms sont propres à cet appareil', async () => {
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    expect(screen.getByText(t('sync.status.namesLocal'))).toBeInTheDocument();
  });

  it('plus.synchro.appareils.erreur-noms : les noms enregistrés sont illisibles', async () => {
    await db.data.repos.sync.setMeta('ui.deviceNames', '[]');
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    expect(await screen.findByRole('alert')).toHaveTextContent(t('sync.status.nameReadFailed'));
  });

  it('plus.synchro.appareils.sans-cle-pc : sans clé sur le PC, les autres appareils sont illisibles', async () => {
    sync.setStatus({ phase: 'needs-pairing', devices: [self] });
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    expect(screen.getByTestId('sync-devices-empty')).toHaveTextContent(t('sync.status.devicesNeedPairing'));
  });

  it('plus.synchro.avertissements.demarrer-ici-confirmation : « Démarrer la synchro depuis cet appareil » demande confirmation', async () => {
    const container = make();
    syncStore.get(container).setState({ status: { ...sync.status(), warnings: ['awaiting-other-devices'] } });
    renderIn(container, <SyncDetailsScreen slots={{ pairing: null, conflicts: null, version: null, forget: null, reset: null }} />);
    fireEvent.click(screen.getByRole('button', { name: rescueText('startHere') }));
    expect(screen.getByRole('alertdialog', { name: rescueText('startHereTitle') })).toBeInTheDocument();
    expect(sync.startHereCalls).toBe(0);
  });

  it('plus.synchro.suppression-propre.orphelin : échec de suppression des fichiers de l’ancienne époque', async () => {
    sync.setStatus({ ownDelete: [{ epoch: `e0001-${SELF}` as EpochId, kind: 'epoch', orphan: true, code: 'io', at: '2026-12-09T08:00:00.000Z' as IsoDateTime }] });
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    expect(await screen.findByText(/Les fichiers de l'ancienne époque de cet appareil n'ont pas pu être supprimés : /)).toBeInTheDocument();
  });
});
