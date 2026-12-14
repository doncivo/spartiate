// PLUS-0324 (survivants des mutants) : « J'ai vu » refusé sur l'échec d'enregistrement du compte rendu : le message est dit sur la page, sans fenêtre.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { EPOCH_CARRY_REPORT_FAILED_META } from '../../domain/sync/epochCarryReportView';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { requestCarryReportOpen } from './carryReportOpen';
import { SyncDetailsCarryReport } from './SyncDetailsCarryReport';
import { createFakeSyncService } from './testKit';

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003e7');
const NOW = '2026-12-09T08:02:00.000Z' as IsoDateTime;
let db: TestDb;

beforeEach(async () => {
  db = await openTestDb(SELF, NOW);
  requestCarryReportOpen(null);
});
afterEach(async () => {
  vi.restoreAllMocks();
  cleanup();
  await db.close();
});

describe('Compte rendu du changement d’époque : « J’ai vu » refusé (survivants)', () => {
  it('plus.synchro.compte-rendu.vu-echec : l’échec d’enregistrement ne peut pas être marqué vu, la page dit « Le compte rendu n’a pas pu être marqué comme vu : réessaie »', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await db.data.repos.sync.setMeta(EPOCH_CARRY_REPORT_FAILED_META, JSON.stringify({ epoch: '5-a', at: NOW, code: 'ReportRefused' }));
    const sync = createFakeSyncService({ phase: 'idle', lastSyncAt: '2026-12-09T08:00:00.000Z' as IsoDateTime });
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync });
    render(
      <AppContainerProvider container={container}>
        <SyncDetailsCarryReport />
      </AppContainerProvider>,
    );
    const row = await screen.findByTestId('carry-report-failed');
    vi.spyOn(db.data, 'transaction').mockRejectedValue(new Error('ack-refused'));
    fireEvent.click(within(row).getByRole('button', { name: 'J’ai vu' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Le compte rendu n’a pas pu être marqué comme vu : réessaie');
  });
});
