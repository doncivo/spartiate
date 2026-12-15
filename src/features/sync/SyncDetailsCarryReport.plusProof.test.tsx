// PLUS-0324 (lot A) : preuves strictes de la ligne « Compte rendu du changement d'époque » des détails : titre, historique, vu / non vu, échec
// d'enregistrement, lecture impossible et « J'ai vu » en échec.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { EpochCarryReportBody, EpochCarryReportHead } from '../../domain/sync/epochCarryReport';
import { EPOCH_CARRY_REPORT_FAILED_META } from '../../domain/sync/epochCarryReportView';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { carryFailureCause, tCarry } from '../../i18n/syncCarryReportText';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { requestCarryReportOpen } from './carryReportOpen';
import { carryDateTime } from './carryReportText';
import { SyncDetailsCarryReport } from './SyncDetailsCarryReport';
import { createFakeSyncService, type FakeSyncService } from './testKit';

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003a5');
const OTHER = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003a6');
const NOW = '2026-12-09T08:02:00.000Z' as IsoDateTime;
const CREATED = '2026-12-09T07:00:00.000Z';
const SEEN = '2026-12-09T07:40:00.000Z' as IsoDateTime;
let db: TestDb;
let container: AppContainer;
let sync: FakeSyncService;

beforeEach(async () => {
  db = await openTestDb(SELF, NOW);
  sync = createFakeSyncService({ phase: 'idle', lastSyncAt: '2026-12-09T08:00:00.000Z' as IsoDateTime });
  container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync });
  requestCarryReportOpen(null);
});
afterEach(async () => {
  vi.restoreAllMocks();
  cleanup();
  await db.close();
});

const head = (epoch: string, createdAt: string): EpochCarryReportHead => ({ epoch, cause: 'restore', reporter: SELF, opener: OTHER, mode: 'replace', createdAt: createdAt as IsoDateTime });
const body: EpochCarryReportBody = {
  authors: [{ device: OTHER, fields: 1, rows: 1, tombs: 0, late: 0 }],
  restored: [{ table: 'task', rowId: 'a-0', label: 'A', by: OTHER, deletedAt: '2026-12-08T09:30:00.000Z' as IsoDateTime, deletedBy: SELF }],
  recreated: [],
  parentReplaced: [],
  overflow: 0,
  overflowBy: { restored: 0, recreated: 0, parentReplaced: 0 },
};
async function seed(epoch: string, createdAt: string): Promise<number> {
  const reports = await db.data.repos.carryReports();
  const id = await reports.create(head(epoch, createdAt));
  await reports.save(id, body, true);
  return id;
}
const renderIt = () => render(<AppContainerProvider container={container}><SyncDetailsCarryReport /></AppContainerProvider>);
const dt = (iso: string) => carryDateTime(iso);

describe('Compte rendu du changement d’époque dans Détails (lot A)', () => {
  it('plus.synchro.compte-rendu.titre, plus.synchro.compte-rendu.historique, plus.synchro.compte-rendu.non-vu : un compte rendu non acquitté', async () => {
    await seed('1-a', CREATED);
    renderIt();
    expect(await screen.findByRole('heading', { name: tCarry('title') })).toBeInTheDocument();
    expect(screen.getByText(tCarry('epochAt', { date: dt(CREATED).date, time: dt(CREATED).time }))).toBeInTheDocument();
    expect(screen.getByText(tCarry('unseen'))).toBeInTheDocument();
  });

  it('plus.synchro.compte-rendu.vu-le : un compte rendu acquitté dit quand il a été vu', async () => {
    const id = await seed('2-a', CREATED);
    await (await db.data.repos.carryReports()).acknowledge(id, SEEN);
    renderIt();
    expect(await screen.findByText(tCarry('seenOn', { date: dt(SEEN).date, time: dt(SEEN).time }))).toBeInTheDocument();
  });

  it('plus.synchro.compte-rendu.echec, plus.synchro.compte-rendu.vu : l’échec d’enregistrement, avec « J’ai vu »', async () => {
    await db.data.repos.sync.setMeta(EPOCH_CARRY_REPORT_FAILED_META, JSON.stringify({ epoch: '3-a', at: NOW, code: 'ReportRefused' }));
    renderIt();
    expect(await screen.findByText(tCarry('failed', { cause: carryFailureCause('ReportRefused') }))).toBeInTheDocument();
    const row = screen.getByTestId('carry-report-failed');
    expect(within(row).getByText(tCarry('seen'))).toBeInTheDocument();
  });

  it('plus.synchro.compte-rendu.vu-echec : « J’ai vu » refusé, le message le dit', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await seed('4-a', CREATED);
    renderIt();
    fireEvent.click(await screen.findByRole('button', { name: /^Époque du / }));
    const dialog = screen.getByRole('dialog');
    vi.spyOn(db.data, 'transaction').mockRejectedValue(new Error('ack-refused'));
    fireEvent.click(within(dialog).getByRole('button', { name: tCarry('seen') }));
    expect(await within(dialog).findByText(tCarry('seenFailed'))).toBeInTheDocument();
  });

  it('plus.synchro.compte-rendu.chargement-echec, plus.synchro.compte-rendu.reessayer : lecture impossible, avec « Réessayer »', async () => {
    vi.spyOn(db.data.repos, 'carryReports').mockRejectedValue(new Error('lecture impossible'));
    renderIt();
    expect(await screen.findByText(tCarry('loadFailed'))).toBeInTheDocument();
    expect(screen.getByText(tCarry('retry'))).toBeInTheDocument();
  });
});
