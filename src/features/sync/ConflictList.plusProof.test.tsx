// PLUS-0324 (lot A) : preuves strictes du journal des conflits : valeur appliquée, restauration en cours, lecture impossible, lignes illisibles.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LEGACY_SYNC_CATALOGUE } from '../../../tests/fixtures/legacy-schema/catalogue';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId, Hlc, IsoDateTime, LocalDate, SpaceId, TaskId } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { tSyncRefonte } from '../../i18n/syncRefonteText';
import type { SyncDeviceStatus } from '../../platform/sync/types';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { ConflictList } from './ConflictList';
import { conflictSideMeta } from './conflictText';
import { createFakeSyncService, type FakeSyncService } from './testKit';

const SELF = '60000000-0000-4000-8000-0000000003a7' as DeviceId;
const IPHONE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5' as DeviceId;
const PRO = '00000000-0000-4000-8000-000000000001' as SpaceId;
const NOW = '2026-12-09T16:00:00.000Z';
const hlcAt = (iso: string, device: string): Hlc => `${String(Date.parse(iso)).padStart(15, '0')}-0000-${device}` as Hlc;
const devices: SyncDeviceStatus[] = [
  { deviceId: SELF, platform: 'windows', self: true, lastReadAt: NOW as IsoDateTime, status: 'active' },
  { deviceId: IPHONE, platform: 'ios', self: false, lastReadAt: NOW as IsoDateTime, status: 'active' },
];
let db: TestDb;
let container: AppContainer;
let sync: FakeSyncService;
let n = 0;

beforeEach(async () => {
  db = await openTestDb(SELF, NOW);
  sync = createFakeSyncService({ phase: 'idle', lastSyncAt: NOW as IsoDateTime, devices, conflictsThisWeek: 1 });
  container = createAppContainer({ catalogue: LEGACY_SYNC_CATALOGUE, clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync });
});
afterEach(async () => {
  cleanup();
  await db.close();
});

const renderIt = () => render(<AppContainerProvider container={container}><ConflictList /></AppContainerProvider>);

async function task(title: string): Promise<TaskId> {
  n += 1;
  const created = await db.data.repos.tasks.create({
    id: `${String(n).padStart(8, '0')}-0000-4000-8000-0000000003a7` as TaskId,
    spaceId: PRO, projectId: null, title, note: '', date: '2026-12-09' as LocalDate, time: '09:00' as never, status: 'todo', doneAt: null, sortOrder: n,
    carriedOver: false, recurrenceId: null, seriesIndex: null, seriesTemplate: null, goalId: null, icon: null, someday: false, source: 'local',
    externalId: null, appleListId: null, appleRecurring: false, externalEventId: null,
  });
  return created.id;
}
const KEPT_AT = new Date(2026, 11, 9, 18, 4).toISOString();
async function conflict(rowId: string, field: string, kept: unknown, discarded: unknown): Promise<void> {
  await db.driver.execute(
    `INSERT INTO conflict_log (table_name, row_id, field, kept_value, discarded_value, kept_device, discarded_device, kept_hlc, discarded_hlc, detected_at)
     VALUES ('task', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [rowId, field, JSON.stringify(kept), JSON.stringify(discarded), IPHONE, SELF, hlcAt(KEPT_AT, IPHONE), hlcAt(new Date(2026, 11, 9, 17, 58).toISOString(), SELF), '2026-12-09T10:00:00.000Z'],
  );
}

describe('Journal des conflits (lot A)', () => {
  it('plus.synchro.conflits.appliquee : la valeur gardée dit « Appliquée · appareil · heure »', async () => {
    const id = await task('Envoyer la facture');
    await conflict(id, 'time', '09:00', '10:00');
    renderIt();
    const side = conflictSideMeta({ device: IPHONE, at: KEPT_AT as IsoDateTime }, devices, db.clock.nowMs());
    expect(await screen.findByText(tSyncRefonte('applied', { side }))).toBeInTheDocument();
  });

  it('plus.synchro.conflits.restauration-en-cours : pendant « Rétablir », le bouton dit « Restauration… »', async () => {
    const id = await task('Envoyer la facture');
    await conflict(id, 'time', '09:00', '10:00');
    renderIt();
    const realTransaction = db.driver.transaction.bind(db.driver);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    db.driver.transaction = ((fn: Parameters<typeof realTransaction>[0]) => gate.then(() => realTransaction(fn))) as typeof db.driver.transaction;
    fireEvent.click(await screen.findByRole('button', { name: /Rétablir la valeur écartée/ }));
    expect(await screen.findByText(t('sync.conflicts.restoring'))).toBeInTheDocument();
    db.driver.transaction = realTransaction as typeof db.driver.transaction;
    await act(async () => {
      release();
      await gate;
    });
  });

  it('plus.synchro.conflits.chargement-echec : un journal illisible est dit à l’écran', async () => {
    (db.data.repos.syncConflicts as { listLog: unknown }).listLog = () => Promise.reject(new Error('lecture impossible'));
    renderIt();
    expect(await screen.findByText(t('sync.conflicts.loadFailed'))).toBeInTheDocument();
  });

  it('plus.synchro.conflits.illisibles : plusieurs lignes illisibles sont signalées', async () => {
    const id = await task('Envoyer la facture');
    await conflict(id, 'time', '09:00', '10:00');
    for (const at of ['2026-12-01T10:00:00.000Z', '2026-12-02T10:00:00.000Z']) {
      await db.driver.execute("INSERT INTO conflict_log (table_name, row_id, field, kept_value, discarded_value, detected_at) VALUES ('task', ?, 'title', '{altéré', '\"x\"', ?)", [id, at]);
    }
    renderIt();
    expect(await screen.findByText(t('sync.conflicts.unreadableMany', { count: 2 }))).toBeInTheDocument();
    expect(within(await screen.findByRole('list', { name: t('sync.conflicts.listLabel') })).getAllByRole('listitem')).toHaveLength(1);
  });
});
