import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createFakeDesktop } from '../../platform/desktop/testing';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { SettingsScreenPc } from './SettingsScreenPc';

/** PLUS-0324 (survivants des mutants) : nom du panneau « Journaux » de Plus sur PC. Données synthétiques. */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003e2');

describe('Plus PC : nom des panneaux (survivants)', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await openTestDb(DEVICE, '2026-11-13T08:02:00.000Z');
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

  it('plus.accueil-pc.liste.journaux : la ligne « Journaux » ouvre le panneau nommé « Journaux »', async () => {
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, desktop: createFakeDesktop() });
    render(
      <AppContainerProvider container={container}>
        <SettingsScreenPc />
      </AppContainerProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: /^À propos/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir l’écran des journaux' }));
    expect(await screen.findByRole('region', { name: 'Journaux' })).toHaveAttribute('data-panel', 'logs');
  });
});
