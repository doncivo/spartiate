import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { createFakeDesktop, type FakeDesktop } from '../../platform/desktop/testing';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { SettingsScreen } from './SettingsScreen';

/** PLUS-0324 (lot D) : sur PC, l'échec de « Démarrer avec Windows » (settingsStore.errorKey) est dit en entier dans le panneau Réglages. */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003d9');

describe('Plus PC › Réglages › Démarrer avec Windows (lot D)', () => {
  let db: TestDb;
  let desktop: FakeDesktop;
  beforeAll(async () => {
    await import('./PlusSections');
  });
  beforeEach(async () => {
    db = await openTestDb(DEVICE);
    desktop = createFakeDesktop();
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

  it('plus.accueil-pc.panneau.demarrage-erreur : le registre de démarrage refuse, le message d’échec est dit en entier', async () => {
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, desktop });
    render(
      <AppContainerProvider container={container}>
        <SettingsScreen />
      </AppContainerProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: /^Réglages/ }));
    const startup = await screen.findByRole('switch', { name: 'Démarrer avec Windows' });
    desktop.failAutostart = true;
    fireEvent.click(startup);
    const alert = await screen.findByText(t('settings.autostartError'));
    expect(alert).toHaveAttribute('role', 'alert');
    expect(screen.getByText('Impossible de modifier le démarrage avec Windows.')).toBeInTheDocument();
  });
});
