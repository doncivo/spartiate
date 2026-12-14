import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tPlus } from '../../i18n/plusText';
import { createFakeDesktop } from '../../platform/desktop/testing';
import { MemorySyncFolder, createMemorySyncPlatform } from '../../platform/sync';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { createFakeSyncService } from '../sync/testKit';
import { SettingsScreenPc } from './SettingsScreenPc';

/** PLUS-0324 (lot D) : Plus sur PC (liste et panneau), profil vide (« — non renseigné ») et panneau « Appareils et synchro ». */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003dc');
const NOW = '2026-11-13T08:02:00.000Z';

describe('Plus PC : liste et panneau (lot D)', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openTestDb(DEVICE, NOW);
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('min-width: 1024px'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    useNavigationStore.setState(INITIAL_NAVIGATION);
    await db.close();
  });

  async function pc() {
    const platform = createMemorySyncPlatform({ folder: new MemorySyncFolder() });
    await platform.folder.choose();
    await platform.bindDevice(DEVICE);
    await platform.key.create();
    const sync = createFakeSyncService({ phase: 'idle', lastSyncAt: NOW as IsoDateTime, folderLabel: 'Spartiate', folderKind: 'icloud' });
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, sync, syncPlatform: platform, desktop: createFakeDesktop() });
    return render(
      <AppContainerProvider container={container}>
        <SettingsScreenPc />
      </AppContainerProvider>,
    );
  }

  it('plus.accueil-pc.liste.profil-non-renseigne : sans taille, pesée ni objectif, la ligne Profil et poids dit « — non renseigné »', async () => {
    await pc();
    expect(await screen.findByText(tPlus('valueMissing'))).toHaveClass('ct-settings__value');
    expect(screen.getByText('— non renseigné')).toBeInTheDocument();
  });

  it('plus.accueil-pc.liste.synchro : la ligne « Appareils et synchro » ouvre le panneau de droite, nommé comme elle', async () => {
    await pc();
    fireEvent.click(await screen.findByRole('button', { name: /^Sources et synchro/ }));
    fireEvent.click(await screen.findByRole('button', { name: /^Appareils et synchro/ }));
    expect(await screen.findByRole('region', { name: tPlus('navSync') })).toHaveAttribute('data-panel', 'sync');
    expect(screen.getByRole('region', { name: 'Appareils et synchro' })).toBeInTheDocument();
  });
});
