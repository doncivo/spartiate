// PLUS-0324 (survivants des mutants) : ligne d'état de la synchro quand le dossier n'a pas de nom connu.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { SyncStatusLine } from './SyncStatusLine';
import { createFakeSyncService } from './testKit';
import { selectSimSchema } from '../../../tests/sim/syncDevice';

selectSimSchema('i0');

const SELF = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003e9');
const NOW = '2026-12-09T08:00:00.000Z';

let db: TestDb;
beforeEach(async () => {
  db = await openBaseDb(SELF, NOW);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('Ligne d’état de la synchro (survivants)', () => {
  it('plus.synchro.etat.dossier-repli : sans nom de dossier connu, la ligne dit « iCloud Drive / Spartiate »', async () => {
    const sync = createFakeSyncService({ phase: 'idle', lastSyncAt: '2026-12-09T07:58:00.000Z' as IsoDateTime });
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: SELF }), data: db.data, sync });
    render(
      <AppContainerProvider container={container}>
        <SyncStatusLine />
      </AppContainerProvider>,
    );
    expect(await screen.findByText('iCloud Drive / Spartiate')).toHaveClass('ct-sync__folder');
  });
});
