// PLUS-0324 (lot A) : preuves strictes de l'échec de suppression propre (cause, dernier essai, dossier à vérifier), pour une époque orpheline puis pour
// des fichiers anciens.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { formatTime, toLocalTime } from '../../domain/timeFormat';
import type { DeviceId, IsoDateTime } from '../../domain/types';
import type { EpochId } from '../../domain/sync/format';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { SyncDetailsOwnDeletion } from './SyncDetailsOwnDeletion';
import { errorText, ownPlatform } from './syncText';
import { createFakeSyncService, type FakeSyncService } from './testKit';

const SELF = 'ef50b6f7-bbbb-4bbb-8bbb-bbbbbbbbbbbc' as DeviceId;
const EPOCH = `e0001-${SELF}` as EpochId;
const AT = '2026-12-09T08:00:00.000Z' as IsoDateTime;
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

const renderIt = () => render(<AppContainerProvider container={container}><SyncDetailsOwnDeletion /></AppContainerProvider>);
const cause = (): string => errorText('io', ownPlatform(sync.status()));
const lastTry = (): string => formatTime(toLocalTime(new Date(AT).getHours(), new Date(AT).getMinutes()) ?? '', '24h');

describe('Suppression de fichiers anciens en échec (lot A)', () => {
  it('plus.synchro.suppression-propre.orphelin, plus.synchro.suppression-propre.dernier-essai, plus.synchro.suppression-propre.dossier : époque orpheline', () => {
    sync.setStatus({ ownDelete: [{ epoch: EPOCH, kind: 'epoch', orphan: true, code: 'io', at: AT }] });
    renderIt();
    expect(screen.getByText(`Les fichiers de l'ancienne époque de cet appareil n'ont pas pu être supprimés : ${cause()}`)).toBeInTheDocument();
    expect(screen.getByText(`Dernier essai à ${lastTry()}`)).toBeInTheDocument();
    expect(screen.getByText(`Dossier à vérifier dans Fichiers : Spartiate › devices › ${String(SELF).slice(0, 8)} › ${EPOCH}`)).toBeInTheDocument();
  });

  it('plus.synchro.suppression-propre.message : fichiers anciens de cet appareil non supprimés', () => {
    sync.setStatus({ ownDelete: [{ epoch: EPOCH, kind: 'epoch', orphan: false, code: 'io', at: AT }] });
    renderIt();
    expect(screen.getByText(`Des fichiers anciens de cet appareil n'ont pas pu être supprimés : ${cause()}`)).toBeInTheDocument();
  });
});
