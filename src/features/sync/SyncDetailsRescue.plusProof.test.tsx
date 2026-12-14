// PLUS-0324 (lot A) : preuves strictes des deux actions de secours de la synchro et de leurs boîtes de confirmation.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { rescueText } from '../../i18n/syncRescue';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { SyncDetailsRescue } from './SyncDetailsRescue';
import { createFakeSyncService, type FakeSyncService } from './testKit';

const SELF = '60000000-0000-4000-8000-0000000003a4' as DeviceId;
let db: TestDb;
let sync: FakeSyncService;
let container: AppContainer;

beforeEach(async () => {
  db = await openTestDb(SELF, '2026-12-09T08:00:00.000Z');
  sync = createFakeSyncService({ phase: 'idle' });
  container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync });
});
afterEach(async () => {
  cleanup();
  await db.close();
});

const renderIt = () => render(<AppContainerProvider container={container}><SyncDetailsRescue /></AppContainerProvider>);

describe('Actions de secours de la synchro (lot A)', () => {
  it('plus.synchro.avertissements.demarrer-ici, plus.synchro.avertissements.demarrer-ici-confirmation, plus.synchro.avertissements.demarrer-ici-texte', () => {
    sync.setStatus({ warnings: ['awaiting-other-devices'] });
    renderIt();
    expect(screen.getByText(rescueText('startHere'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: rescueText('startHere') }));
    expect(screen.getByText(rescueText('startHereTitle'))).toBeInTheDocument();
    expect(screen.getByText(rescueText('startHereBody'))).toBeInTheDocument();
  });

  it('plus.synchro.avertissements.reprise-complete, plus.synchro.avertissements.reprise-complete-confirmation, plus.synchro.avertissements.reprise-complete-texte', () => {
    sync.setStatus({ warnings: ['received-unapplied'] });
    renderIt();
    expect(screen.getByText(rescueText('fullResume'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: rescueText('fullResume') }));
    expect(screen.getByText(rescueText('fullResumeTitle'))).toBeInTheDocument();
    expect(screen.getByText(rescueText('fullResumeBody'))).toBeInTheDocument();
  });
});
