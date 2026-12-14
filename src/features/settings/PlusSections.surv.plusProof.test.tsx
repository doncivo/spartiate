import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createFakeDesktop } from '../../platform/desktop/testing';
import { MemorySyncFolder, createMemorySyncPlatform } from '../../platform/sync';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { createFakeSyncService } from '../sync/testKit';
import { SettingsScreenPc } from './SettingsScreenPc';

/** PLUS-0324 (survivants des mutants) : chaque panneau de Plus sur PC montre son écran réel quand sa ligne est choisie. Données synthétiques. */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003e1');
const NOW = '2026-11-13T08:02:00.000Z';

describe('Plus PC : panneaux (survivants)', () => {
  let db: TestDb;
  // L'écran de synchro est chargé à la demande : son module est chargé une fois avant les tests (le panneau s'affiche alors sans attente).
  beforeAll(async () => {
    await import('../sync/SyncDetailsScreen');
  });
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

  it('plus.accueil-pc.panneau.panneau-profil : le panneau ouvert au départ montre « Profil et poids » avec « Revoir mes réglages »', async () => {
    await pc();
    const panel = await screen.findByRole('region', { name: 'Profil et poids' });
    expect(await within(panel).findByText('Revoir mes réglages')).toBeInTheDocument();
  });

  it('plus.accueil-pc.panneau.panneau-synchro-details : la ligne « Appareils et synchro » montre l’écran « Synchronisation »', async () => {
    await pc();
    fireEvent.click(await screen.findByRole('button', { name: /^Sources et synchro/ }));
    fireEvent.click(await screen.findByRole('button', { name: /^Appareils et synchro/ }));
    const panel = await screen.findByRole('region', { name: 'Appareils et synchro' });
    expect(await within(panel).findByRole('heading', { name: 'Synchronisation' })).toBeInTheDocument();
  });

  it('plus.accueil-pc.panneau.panneau-export : la ligne « Export et import » montre le bouton « Exporter mes données »', async () => {
    await pc();
    fireEvent.click(await screen.findByRole('button', { name: /^Données/ }));
    fireEvent.click(await screen.findByRole('button', { name: /^Export et import/ }));
    const panel = await screen.findByRole('region', { name: 'Export et import' });
    expect(await within(panel).findByRole('button', { name: 'Exporter mes données' })).toBeInTheDocument();
  });

  it('plus.accueil-pc.panneau.panneau-journaux : la ligne « Journaux » montre l’écran « Journaux »', async () => {
    await pc();
    fireEvent.click(await screen.findByRole('button', { name: /^À propos/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir l’écran des journaux' }));
    const panel = await screen.findByRole('region', { name: 'Journaux' });
    expect(await within(panel).findByRole('heading', { name: 'Journaux' })).toBeInTheDocument();
  });

  it('plus.accueil-pc.panneau.panneau-reset : la ligne « Repartir de zéro » montre l’écran « Repartir de zéro »', async () => {
    await pc();
    fireEvent.click(await screen.findByRole('button', { name: /^Repartir de zéro/ }));
    const panel = await screen.findByRole('region', { name: 'Repartir de zéro' });
    expect(await within(panel).findByText('Efface toutes tes données pour commencer l’usage réel avec une app comme neuve.')).toBeInTheDocument();
  });

  it('plus.accueil-pc.panneau.panneau-licences : la ligne « Licences » montre l’écran des licences', async () => {
    await pc();
    fireEvent.click(await screen.findByRole('button', { name: /^À propos/ }));
    fireEvent.click(await screen.findByRole('button', { name: /^Licences/ }));
    const panel = await screen.findByRole('region', { name: 'Licences' });
    expect(await within(panel).findByText('Polices, icônes, données et bibliothèques embarquées dans Spartiate. Rien n’est chargé depuis Internet pour les polices et les icônes.')).toBeInTheDocument();
  });

  it('plus.accueil-pc.liste.raccourcis-clavier : le panneau Réglages porte le titre « Raccourcis clavier »', async () => {
    await pc();
    fireEvent.click(await screen.findByRole('button', { name: /^Réglages/ }));
    expect(await screen.findByRole('heading', { name: 'Raccourcis clavier' })).toBeInTheDocument();
  });
});
