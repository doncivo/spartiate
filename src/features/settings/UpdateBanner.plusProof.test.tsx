import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { UpdateInstallError } from '../../platform';
import { createFakeDesktop, fakePendingUpdate, type FakeDesktop } from '../../platform/desktop/testing';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { UpdateBanner } from '../updater/UpdateBanner';
import { updaterStore } from '../updater';
import { SettingsScreen } from './SettingsScreen';

/** PLUS-0324 (lot C) : bandeau de mise à jour (coquille PC) et état « Recherche en cours… » de Plus › À propos › Version (PC). */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003c9');

describe('Plus › Mise à jour (PC) : états (lot C)', () => {
  let db: TestDb;
  let desktop: FakeDesktop;
  let container: AppContainer;
  const check = () => act(async () => void (await updaterStore.get(container).getState().check()));
  const renderBanner = () =>
    render(
      <AppContainerProvider container={container}>
        <UpdateBanner />
      </AppContainerProvider>,
    );

  beforeEach(async () => {
    db = await openTestDb(DEVICE);
    desktop = createFakeDesktop();
    container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, desktop });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    await db.close();
  });

  it('plus.mise-a-jour.bandeau.notes et .installer : une version annoncée propose « Voir les notes » et « Installer et redémarrer »', async () => {
    desktop.nextCheck = fakePendingUpdate('1.2.0');
    renderBanner();
    await check();
    expect(screen.getByRole('button', { name: 'Voir les notes' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Installer et redémarrer' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Voir les notes' }));
    expect(await screen.findByRole('button', { name: 'Masquer les notes' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('plus.mise-a-jour.bandeau.signature-refusee : signature invalide', async () => {
    desktop.nextCheck = fakePendingUpdate('1.2.0', { install: () => Promise.reject(new UpdateInstallError('signature', 'x')) });
    renderBanner();
    await check();
    fireEvent.click(screen.getByRole('button', { name: 'Installer et redémarrer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Mise à jour refusée : signature invalide');
  });

  it('plus.mise-a-jour.bandeau.echec-installation : autre échec d’installation, l’app actuelle reste utilisable', async () => {
    desktop.nextCheck = fakePendingUpdate('1.2.0', { install: () => Promise.reject(new Error('disque plein')) });
    renderBanner();
    await check();
    fireEvent.click(screen.getByRole('button', { name: 'Installer et redémarrer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('La mise à jour a échoué. L’app actuelle reste utilisable.');
  });

  it('plus.mise-a-jour.bandeau.echec-verification : vérification impossible, avis fermable', async () => {
    desktop.nextCheck = new Error('réseau absent');
    renderBanner();
    await check();
    expect(screen.getByRole('alert')).toHaveTextContent('Vérification des mises à jour impossible. Nouvelle tentative automatique.');
    expect(screen.getByRole('button', { name: 'Fermer' })).toBeInTheDocument();
  });

  it('plus.a-propos.mise-a-jour.recherche-en-cours : pendant la vérification, À propos dit « Recherche en cours… »', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('min-width: 1024px'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    desktop.checkForUpdate = () => new Promise(() => undefined);
    render(
      <AppContainerProvider container={container}>
        <SettingsScreen />
      </AppContainerProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: /^À propos/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Rechercher une mise à jour' }));
    expect(await screen.findByText('Recherche en cours…')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
