// PLUS-0324 (lot A) : preuves strictes du détail d'un échec de réintégration (nombre et types, dernier essai, réessai à chaque démarrage).
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { failureKinds } from './failureKinds';
import { SyncDetailsVersion } from './SyncDetailsVersion';
import { formatSyncTime } from './syncText';
import { createFakeSyncService, type FakeSyncService } from './testKit';

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003a3');
const NOW = '2026-12-09T08:02:00.000Z';
const failure = { fields: 3, tables: ['task', 'event'], at: '2026-12-09T07:30:00.000Z' as IsoDateTime, errors: ['DbError'] };
let db: TestDb;
let container: AppContainer;
let sync: FakeSyncService;

beforeEach(async () => {
  db = await openTestDb(SELF, NOW);
  sync = createFakeSyncService({ phase: 'idle', lastSyncAt: '2026-12-09T08:00:00.000Z' as IsoDateTime, reintegrationFailure: failure });
  container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync });
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('Échec de réintégration au dernier démarrage (lot A)', () => {
  it('plus.synchro.version.echec-detail, plus.synchro.version.echec-dernier-essai, plus.synchro.version.echec-reessai', () => {
    render(<AppContainerProvider container={container}><SyncDetailsVersion /></AppContainerProvider>);
    expect(screen.getByText(t('sync.version.failedDetail', { count: 3, kinds: failureKinds(failure.tables) }))).toBeInTheDocument();
    expect(screen.getByText(t('sync.version.failedLastTry', { time: formatSyncTime(failure.at, db.clock.nowMs()) }))).toBeInTheDocument();
    expect(screen.getByText(t('sync.version.failedRetry'))).toBeInTheDocument();
  });
});
