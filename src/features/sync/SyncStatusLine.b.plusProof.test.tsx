// PLUS-0324 (lot B, preuves strictes) : ligne d'état de la synchro, phase « à jour ».
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { SyncStatusLine } from './SyncStatusLine';
import { createFakeSyncService } from './testKit';
import { selectSimSchema } from '../../../tests/sim/syncDevice';

selectSimSchema('i0');

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003c4');
const NOW = '2026-12-09T08:00:00.000Z';

let db: TestDb;
beforeEach(async () => {
  db = await openBaseDb(SELF, NOW);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('Ligne d’état de la synchro', () => {
  it('plus.synchro.etat.a-jour : « À jour · il y a 2 min » une fois la synchro faite', async () => {
    const sync = createFakeSyncService({ phase: 'idle', folderLabel: 'Spartiate', folderKind: 'icloud', lastSyncAt: '2026-12-09T07:58:00.000Z' as IsoDateTime });
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync });
    render(
      <AppContainerProvider container={container}>
        <SyncStatusLine />
      </AppContainerProvider>,
    );
    expect(await screen.findByTestId('sync-status-text')).toHaveTextContent(t('sync.status.upToDate', { age: t('sync.status.ageMinutes', { n: 2 }) }));
  });
});
