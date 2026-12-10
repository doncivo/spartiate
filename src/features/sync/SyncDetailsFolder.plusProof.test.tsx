// PLUS-0324 (lot A) : preuve stricte de la ligne « Dossier de synchro » des détails de la synchro, dans l'état qui l'affiche (erreur de dossier).
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createManualClock } from '../../domain/clock';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import type { DataAccess } from '../../db/repositories';
import { t } from '../../i18n';
import { createMemorySyncPlatform } from '../../platform/sync';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { SyncDetailsFolder } from './SyncDetailsFolder';
import { createFakeSyncService } from './testKit';

const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003a2');
const clock = createManualClock('2026-12-09T08:00:00.000Z');

describe('Dossier de synchro à choisir de nouveau (lot A)', () => {
  afterEach(() => cleanup());

  it('plus.synchro.dossier.ligne : une erreur de dossier montre la ligne « Dossier de synchro »', async () => {
    const platform = createMemorySyncPlatform();
    await platform.folder.choose();
    await platform.bindDevice(DEVICE);
    await platform.key.create();
    const sync = createFakeSyncService({ phase: 'idle', lastSyncAt: '2026-12-09T07:00:00.000Z' as IsoDateTime, folderLabel: 'Spartiate', folderKind: 'icloud' });
    const container = createAppContainer({ clock, hlc: createHlcClock({ clock, deviceId: DEVICE }), data: {} as DataAccess, sync, syncPlatform: platform });
    render(<AppContainerProvider container={container}><SyncDetailsFolder /></AppContainerProvider>);
    act(() => sync.setStatus({ phase: 'error', errorCode: 'unsafe-folder' }));
    expect(await screen.findByText(t('sync.folder.rowLabel'))).toBeInTheDocument();
  });
});
