import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createManualClock } from '../../domain/clock';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import type { DataAccess } from '../../db/repositories';
import { createMemorySyncPlatform } from '../../platform/sync';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { PlusAdvanced } from '../settings/PlusAdvanced';
import { SyncDetailsFolder } from './SyncDetailsFolder';
import { createFakeSyncService } from './testKit';

/** PLUS-0324 (relecture sync) : le dossier choisi depuis Détails annonce la liaison, comme depuis Sources. */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003c6');
const clock = createManualClock('2026-12-09T08:00:00.000Z');
const RESET = 'Réinitialiser la synchronisation avec une nouvelle clé';
const settle = (): Promise<void> => act(async () => { for (let i = 0; i < 50; i += 1) await Promise.resolve(); });

describe('SyncDetailsFolder : dossier choisi depuis les détails', () => {
  afterEach(() => cleanup());

  it('fait réapparaître « Réinitialiser » dans la zone Avancé après « Oublier »', async () => {
    const platform = createMemorySyncPlatform();
    await platform.folder.choose();
    await platform.bindDevice(DEVICE);
    await platform.key.create();
    const sync = createFakeSyncService({ phase: 'idle', lastSyncAt: '2026-12-09T07:00:00.000Z' as IsoDateTime, folderLabel: 'Spartiate', folderKind: 'icloud' });
    const container = createAppContainer({ clock, hlc: createHlcClock({ clock, deviceId: DEVICE }), data: {} as DataAccess, sync, syncPlatform: platform });
    render(
      <AppContainerProvider container={container}>
        <PlusAdvanced />
        <SyncDetailsFolder />
      </AppContainerProvider>,
    );
    expect(await screen.findByRole('button', { name: RESET })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Oublier le dossier iCloud Drive' }));
    fireEvent.change(await screen.findByPlaceholderText('OUBLIER'), { target: { value: 'OUBLIER' } });
    fireEvent.click(screen.getByRole('button', { name: 'Oublier' }));
    await settle();
    expect(screen.queryByRole('button', { name: RESET })).toBeNull();
    act(() => sync.setStatus({ phase: 'error', errorCode: 'unsafe-folder' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Choisir le dossier de synchronisation' }));
    // Le cycle qui suit le choix efface l'erreur de dossier : « Réinitialiser » n'est plus masqué que par « Oublier ».
    await settle();
    act(() => sync.setStatus({ phase: 'idle', errorCode: null }));
    expect(await screen.findByRole('button', { name: RESET })).toBeInTheDocument();
  });
});
