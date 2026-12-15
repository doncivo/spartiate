// PLUS-0324 (lot s3) : preuves strictes des éléments d'inventaire de Plus › Sources et synchro › Appareils et synchro (SyncDetailsScreen
// et ses blocs), chacun dans l'état qui l'affiche, cité par sa clé complète dans une assertion de présence.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { EpochCarryNamedItem, EpochCarryReport } from '../../domain/sync/epochCarryReport';
import { EMPTY_CARRY_REPORT_BODY } from '../../domain/sync/epochCarryReport';
import { EPOCH_CARRY_REPORT_FAILED_META } from '../../domain/sync/epochCarryReportView';
import type { EpochId } from '../../domain/sync/format';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import type { DataAccess } from '../../db/repositories';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { MemorySyncFolder, createMemorySyncPlatform, type MemorySyncPlatform } from '../../platform/sync';
import type { SyncDeviceStatus } from '../../platform/sync/types';
import { setDesktopLayout } from '../../ui/useLayout';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { t } from '../../i18n';
import { tCarry } from '../../i18n/syncCarryReportText';
import { tOwnDeletion } from '../../i18n/syncOwnDeletionText';
import { tSyncRefonte } from '../../i18n/syncRefonteText';
import { rescueText } from '../../i18n/syncRescue';
import { CarryReportSheet } from './CarryReportSheet';
import { SyncDetailsScreen } from './SyncDetailsScreen';
import { syncStore } from './syncStore';
import { deviceName, formatSyncTime } from './syncText';
import { createFakeSyncService, type FakeSyncService } from './testKit';

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003d3');
const IPHONE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbd3' as DeviceId;
const NOW = '2026-12-09T08:02:00.000Z';
const LAST = '2026-12-09T08:00:00.000Z' as IsoDateTime;

const self: SyncDeviceStatus = { deviceId: SELF, platform: 'windows', self: true, lastReadAt: LAST, status: 'active' };
const phone: SyncDeviceStatus = { deviceId: IPHONE, platform: 'ios', self: false, lastReadAt: '2026-12-09T07:30:00.000Z' as IsoDateTime, status: 'active' };

let db: TestDb;
let sync: FakeSyncService;
let platform: MemorySyncPlatform;

function mockViewport(width: number): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: width >= 1024 && query.includes('min-width: 1024px'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}

beforeEach(async () => {
  db = await openBaseDb(SELF, NOW);
  sync = createFakeSyncService({ phase: 'idle', lastSyncAt: LAST, folderLabel: 'Spartiate', folderKind: 'icloud', devices: [self, phone] });
  platform = createMemorySyncPlatform({ folder: new MemorySyncFolder('icloud') });
  await platform.folder.choose();
  await platform.key.create();
  await platform.bindDevice(SELF);
  setDesktopLayout(false);
  mockViewport(1280);
});

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  setDesktopLayout(false);
  useNavigationStore.setState(INITIAL_NAVIGATION);
  await db.close();
});

function make(data: DataAccess = db.data): AppContainer {
  return createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data, sync, syncPlatform: platform });
}
const renderIn = (container: AppContainer, node: React.ReactNode) => render(<AppContainerProvider container={container}>{node}</AppContainerProvider>);
/** Lecture de la clé attendue : l'écran a son état final, sans délai. */
const keyRead = (): Promise<void> =>
  act(async () => {
    await platform.key.status();
  });

describe('En-tête, carte d’état, dossier, suppression de ses fichiers', () => {
  it('plus.synchro.entete.retour-label, plus.synchro.etat.progression, plus.synchro.etat.identifiant-cle', async () => {
    sync.setStatus({ progress: { done: 3, total: 7 } });
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    expect(screen.getByRole('button', { name: t('sync.status.back') })).toBeInTheDocument();
    expect(screen.getByText(t('sync.status.progress', { done: 3, total: 7 }))).toHaveAttribute('role', 'status');
    expect(await screen.findByTestId('sync-key-id')).toHaveTextContent(t('sync.status.keyId'));
  });

  it('plus.synchro.dossier.ligne : dossier à choisir de nouveau', async () => {
    sync.setStatus({ phase: 'error', errorCode: 'unsafe-folder' });
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    expect(await screen.findByTestId('sync-details-folder')).toHaveTextContent(t('sync.folder.rowLabel'));
  });

  it('plus.synchro.suppression-propre.dossier : dossier à vérifier dans Fichiers', async () => {
    const epoch = `e0001-${SELF}` as EpochId;
    sync.setStatus({ ownDelete: [{ epoch, kind: 'epoch', orphan: false, code: 'io', at: LAST }] });
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    expect(await screen.findByText(tOwnDeletion('folder', { device: String(SELF).slice(0, 8), epoch }))).toBeInTheDocument();
  });
});

describe('Ajouter un appareil et versions', () => {
  it('plus.synchro.ajouter.titre-iphone : section « Ajouter un appareil » sur iPhone', async () => {
    mockViewport(390);
    renderIn(make(), <SyncDetailsScreen slots={{ pairing: null }} />);
    await keyRead();
    expect(screen.getByRole('region', { name: tSyncRefonte('addDevice') })).toBeInTheDocument();
  });

  it('plus.synchro.ajouter.titre-pc : colonne « Ajouter un iPhone » sur PC', async () => {
    setDesktopLayout(true);
    renderIn(make(), <SyncDetailsScreen slots={{ pairing: null }} />);
    await keyRead();
    expect(screen.getByRole('region', { name: tSyncRefonte('addIphone') })).toBeInTheDocument();
  });

  it('plus.synchro.version.echec-reessai : échec de réintégration, réessai à chaque démarrage', async () => {
    sync.setStatus({ reintegrationFailure: { fields: 3, tables: ['profile'], at: LAST } as never });
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    expect(screen.getByText(t('sync.version.failedRetry'))).toBeInTheDocument();
  });
});

describe('APPAREILS : nom, lecture, pastille, oubli', () => {
  it('plus.synchro.appareils.renommer, .renommer-champ, .renommer-enregistrer', async () => {
    const container = make();
    renderIn(container, <SyncDetailsScreen />);
    await keyRead();
    await act(async () => {
      await syncStore.get(container).getState().loadDeviceNames();
    });
    const name = deviceName(phone, [self, phone]);
    const rename = screen.getByRole('button', { name: t('sync.status.renameDevice', { name }) });
    expect(rename).toBeEnabled();
    fireEvent.click(rename);
    expect(screen.getByLabelText(t('sync.status.nameLabel'))).toHaveValue(name);
    expect(screen.getByRole('button', { name: t('sync.status.nameSave') })).toBeInTheDocument();
  });

  it('plus.synchro.appareils.derniere-synchro-partielle, .jamais-lu, .pastille', async () => {
    const unseen: SyncDeviceStatus = { deviceId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccd3' as DeviceId, platform: 'ios', self: false, lastReadAt: null, status: 'active', seen: false };
    sync.setStatus({ partialRead: true, devices: [self, unseen] });
    const container = make();
    renderIn(container, <SyncDetailsScreen />);
    await keyRead();
    const own = document.querySelector<HTMLElement>(`[data-device-id="${SELF}"]`) as HTMLElement;
    expect(within(own).getByText(t('sync.status.lastSyncPartial', { time: formatSyncTime(LAST, container.clock.nowMs()) }))).toBeInTheDocument();
    const other = document.querySelector<HTMLElement>(`[data-device-id="${unseen.deviceId}"]`) as HTMLElement;
    expect(within(other).getByText(t('sync.status.neverRead'))).toBeInTheDocument();
    expect(within(other).getByText(t('sync.forget.unseenState'))).toHaveAttribute('data-tone', 'muted');
  });

  it('plus.synchro.appareils.oublier-appareil-texte, .oublier-appareil-continuer, .oubli-en-cours, .oubli-fait', async () => {
    let finish: () => void = () => undefined;
    sync.forgetDevice = (deviceId) => {
      sync.forgets.push(deviceId);
      return new Promise((resolve) => (finish = () => resolve({ kind: 'done' })));
    };
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    const device = deviceName(phone, [self, phone]);
    fireEvent.click(screen.getByRole('button', { name: t('sync.forget.actionLabel', { device }) }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent(t('sync.forget.dialogBody', { device }));
    fireEvent.click(screen.getByRole('button', { name: t('sync.forget.continue') }));
    expect(await screen.findByText(t('sync.forget.pending', { device }))).toHaveAttribute('role', 'status');
    await act(async () => {
      finish();
      await Promise.resolve();
    });
    expect(await screen.findByText(t('sync.forget.done', { device }))).toHaveAttribute('role', 'status');
  });

  it('plus.synchro.appareils.sans-cle-iphone : iPhone sans clé', async () => {
    sync.setStatus({ phase: 'needs-pairing', devices: [{ ...self, platform: 'ios' }] });
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    expect(screen.getByTestId('sync-devices-empty')).toHaveTextContent(t('sync.status.devicesNeedPairingIos'));
  });

  it('plus.synchro.oubli.titre, plus.synchro.oubli.echec-heure : oubli en échec', async () => {
    sync.setStatus({ forget: { failure: { deviceId: IPHONE, code: 'io', at: LAST, step: 'declare' }, deletions: [] } });
    const container = make();
    renderIn(container, <SyncDetailsScreen />);
    await keyRead();
    expect(screen.getByRole('heading', { name: t('sync.forget.section') })).toBeInTheDocument();
    expect(screen.getByText(t('sync.forget.failedAt', { time: formatSyncTime(LAST, container.clock.nowMs()) }))).toBeInTheDocument();
  });
});

describe('Avertissements', () => {
  it('plus.synchro.avertissements.titre, .etat-illisible, .lecture-partielle, .liste', async () => {
    sync.setStatus({ stateUnreadable: true, partialRead: true, warnings: ['nonce-budget'] });
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    expect(screen.getByRole('heading', { name: t('sync.status.sectionWarnings') })).toBeInTheDocument();
    expect(screen.getByText(t('status.syncStateUnreadable'))).toHaveAttribute('data-warning', 'state-unreadable');
    expect(screen.getByText(t('sync.status.warnPartialRead'))).toHaveAttribute('data-warning', 'partial-read');
    expect(screen.getByText(t('sync.status.warnNonceBudget'))).toHaveAttribute('data-warning', 'nonce-budget');
  });

  it('plus.synchro.avertissements.demarrer-ici-texte : confirmation de « Démarrer la synchro depuis cet appareil »', async () => {
    sync.setStatus({ warnings: ['awaiting-other-devices'] });
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    fireEvent.click(screen.getByRole('button', { name: rescueText('startHere') }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent(rescueText('startHereBody'));
    expect(sync.startHereCalls).toBe(0);
  });
});

describe('Compte rendu du changement d’époque', () => {
  const report = (patch: Partial<EpochCarryReport> = {}): EpochCarryReport => ({ id: 1, epoch: `e0002-${IPHONE}`, cause: 'restore', reporter: SELF, opener: IPHONE, mode: 'replace', createdAt: '2026-12-09T07:00:00.000Z' as IsoDateTime, banner: true, acknowledgedAt: null, damaged: false, ...EMPTY_CARRY_REPORT_BODY, ...patch });
  const withReports = (repo: unknown): DataAccess => ({ ...db.data, repos: { ...db.data.repos, carryReports: () => Promise.resolve(repo) } }) as unknown as DataAccess;

  it('plus.synchro.compte-rendu.chargement-echec : lecture des comptes rendus en échec', async () => {
    const data = { ...db.data, repos: { ...db.data.repos, carryReports: () => Promise.reject(new Error('illisible')) } } as unknown as DataAccess;
    renderIn(make(data), <SyncDetailsScreen />);
    await keyRead();
    expect(await screen.findByText(tCarry('loadFailed'))).toBeInTheDocument();
  });

  it('plus.synchro.compte-rendu.echec, .vu : échec d’enregistrement, avec « J’ai vu »', async () => {
    await db.data.repos.sync.setMeta(EPOCH_CARRY_REPORT_FAILED_META, JSON.stringify({ epoch: `e0002-${IPHONE}`, at: LAST, code: 'SQLITE_FULL' }));
    renderIn(make(withReports({ unacknowledged: () => Promise.resolve([]), list: () => Promise.resolve([]) })), <SyncDetailsScreen />);
    await keyRead();
    const failed = await screen.findByTestId('carry-report-failed');
    expect(failed).toHaveTextContent(tCarry('failed', { cause: '' }).trim());
    expect(within(failed).getByRole('button', { name: tCarry('seen') })).toBeInTheDocument();
  });

  it('plus.synchro.compte-rendu.historique, .vu-le : historique, compte rendu acquitté', async () => {
    const seen = report({ acknowledgedAt: '2026-12-09T07:30:00.000Z' as IsoDateTime });
    renderIn(make(withReports({ unacknowledged: () => Promise.resolve([]), list: () => Promise.resolve([seen]) })), <SyncDetailsScreen />);
    await keyRead();
    const epoch = new Date(seen.createdAt);
    const at = new Date(seen.acknowledgedAt as string);
    const hhmm = (d: Date): string => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    expect(await screen.findByText(new RegExp(`^${tCarry('epochAt', { date: '.+', time: hhmm(epoch) })}$`))).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`^${tCarry('seenOn', { date: '.+', time: hhmm(at) })}$`))).toHaveAttribute('data-unseen', 'false');
  });

  it('plus.synchro.compte-rendu.feuille, .feuille-endommage, .feuille-voir-plus, .vu-echec : feuille du compte rendu', () => {
    const item = (n: number): EpochCarryNamedItem => ({ table: 'task', rowId: `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`, label: `Tâche ${String(n)}`, by: IPHONE, deletedAt: LAST, deletedBy: SELF });
    const restored = Array.from({ length: 60 }, (_, i) => item(i + 1));
    render(<CarryReportSheet report={report({ damaged: true, restored, authors: [{ device: IPHONE, fields: 60, rows: 60, tombs: 0, late: 0 }] })} devices={[self, phone]} onClose={() => undefined} onSeen={() => Promise.resolve()} seenFailed />);
    expect(screen.getByText(tCarry('summary', { count: 60 }))).toBeInTheDocument();
    expect(screen.getByText(tCarry('damaged'))).toHaveAttribute('role', 'status');
    expect(screen.getByRole('button', { name: tCarry('showMore') })).toBeInTheDocument();
    expect(screen.getByText(tCarry('seenFailed'))).toHaveAttribute('role', 'alert');
  });
});

describe('Fichiers en attente et conflits', () => {
  it('plus.synchro.en-attente.titre, .compte : fichiers en attente d’iCloud', async () => {
    sync.setStatus({ pendingFiles: ['aaaaaaaa/e0001/j-00000001.ctj', 'bbbbbbbb/e0001/j-00000002.ctj'] });
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    expect(screen.getByRole('heading', { name: t('sync.status.sectionPending') })).toBeInTheDocument();
    expect(screen.getByText(t('sync.status.pendingMany', { count: 2 }))).toBeInTheDocument();
  });

  it('plus.synchro.conflits.titre, .aide, .aucun : aucun conflit cette semaine', async () => {
    sync.setStatus({ conflictsThisWeek: 0 });
    renderIn(make(), <SyncDetailsScreen />);
    await keyRead();
    expect(screen.getByRole('heading', { name: t('sync.status.sectionConflicts') })).toBeInTheDocument();
    expect(screen.getByText(tSyncRefonte('conflictsHelp'))).toBeInTheDocument();
    expect(screen.getByText(t('sync.status.noConflicts'))).toBeInTheDocument();
  });

  it('plus.synchro.conflits.chargement-echec : journal des conflits illisible', async () => {
    (db.data.repos.syncConflicts as { listLog: unknown }).listLog = () => Promise.reject(new Error('lecture impossible'));
    sync.setStatus({ conflictsThisWeek: 1 });
    renderIn(make(), <SyncDetailsScreen />);
    expect(await screen.findByText(t('sync.conflicts.loadFailed'))).toHaveAttribute('role', 'status');
  });

  it('plus.synchro.conflits.restauration-en-cours : « Rétablissement… » pendant la restauration', async () => {
    await db.driver.execute("INSERT INTO routine (id, name, mode, created_at, updated_at, deleted_at, device_id, hlc) VALUES ('10000000-0000-4000-8000-0000000000d3', 'a', 'libre', '2026-12-08T07:00:00.000Z', '2026-12-08T07:00:00.000Z', NULL, ?, ?)", [SELF, `${String(Date.parse('2026-12-08T07:00:00.000Z')).padStart(15, '0')}-0000-${SELF}`]);
    await db.driver.execute(
      "INSERT INTO conflict_log (table_name, row_id, field, kept_value, discarded_value, kept_device, discarded_device, kept_hlc, discarded_hlc, detected_at) VALUES ('routine', '10000000-0000-4000-8000-0000000000d3', 'name', '\"a\"', '\"b\"', ?, ?, ?, ?, '2026-12-08T10:00:00.000Z')",
      [IPHONE, SELF, `${String(Date.parse('2026-12-08T09:00:00.000Z')).padStart(15, '0')}-0000-${IPHONE}`, `${String(Date.parse('2026-12-08T08:00:00.000Z')).padStart(15, '0')}-0000-${SELF}`],
    );
    sync.setStatus({ conflictsThisWeek: 1 });
    renderIn(make(), <SyncDetailsScreen />);
    const list = await screen.findByRole('list', { name: t('sync.conflicts.listLabel') });
    // Restauration suspendue : la transaction ne se termine pas pendant l'assertion.
    db.driver.transaction = (() => new Promise<never>(() => undefined)) as typeof db.driver.transaction;
    fireEvent.click(within(list).getByRole('button', { name: /Rétablir/ }));
    expect(await within(list).findByText(t('sync.conflicts.restoring'))).toBeInTheDocument();
  });
});
