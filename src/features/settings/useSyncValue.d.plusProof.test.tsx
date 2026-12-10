import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { MemorySyncFolder, createMemorySyncPlatform } from '../../platform/sync';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { createFakeSyncService } from '../sync/testKit';
import { useSyncValue } from './useSyncValue';

/** PLUS-0324 (lot D) : valeur de la ligne « Appareils et synchro » (useSyncValue), phrase d'état courte d'une synchro à jour. */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003db');
const NOW = '2026-11-13T08:02:00.000Z';

function Value() {
  return <p data-testid="sync-value">{useSyncValue()}</p>;
}

describe('Plus › Appareils et synchro : valeur (lot D)', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openTestDb(DEVICE, NOW);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    await db.close();
  });

  it('plus.accueil-iphone.groupe-sources.appareils-et-synchro-valeur : une synchro faite à l’instant dit « À jour · à l’instant »', async () => {
    const platform = createMemorySyncPlatform({ folder: new MemorySyncFolder() });
    await platform.folder.choose();
    await platform.bindDevice(DEVICE);
    await platform.key.create();
    const sync = createFakeSyncService({ phase: 'idle', lastSyncAt: NOW as IsoDateTime, folderLabel: 'Spartiate', folderKind: 'icloud' });
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, sync, syncPlatform: platform });
    render(
      <AppContainerProvider container={container}>
        <Value />
      </AppContainerProvider>,
    );
    expect(await screen.findByText(t('sync.status.upToDate', { age: t('sync.status.ageNow') }))).toBeInTheDocument();
    expect(screen.getByText('À jour · à l’instant')).toBeInTheDocument();
  });
});
