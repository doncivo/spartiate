import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tHealth } from '../../i18n/healthText';
import type { FormattedNumber } from '../../i18n/types';
import type { HealthKit, HealthKitStepCount } from '../../platform/healthkit';
import { createMemoryFiles, type MemoryFiles } from '../../platform/files';
import type { ShortcutFilesReader } from '../../platform/shortcutFiles';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { AppleHealthScreen } from './AppleHealthScreen';

/** PLUS-0324 (lot C) : Apple Santé, pas du jour et échec de l'import de pesées. Échantillons synthétiques. */
vi.mock('../../platform/desktop/log', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), logFailure: vi.fn() }));

const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003c4');
const STEPS: HealthKitStepCount = {
  count: 8432,
  unit: 'count',
  start: '2026-09-30T22:00:00Z',
  end: '2026-10-01T06:00:00Z',
  timezone: 'Europe/Paris',
  sources: [{ name: 'iPhone de test', bundleIdentifier: 'test.iphone' }],
};
const NO_ENTITLEMENT = { domain: 'com.apple.healthkit', code: 4, description: 'Missing com.apple.developer.healthkit entitlement.' };
const healthKit = (permission: 'unknown' | 'error'): HealthKit => ({
  availability: vi.fn(async () => 'available' as const),
  requestAuthorization: vi.fn(async () => permission),
  bodyMassToday: vi.fn(async () => ({ state: 'empty' as const })),
  stepCountToday: vi.fn(async () => ({ state: 'granted' as const, value: STEPS })),
  diagnostic: vi.fn(async () => ({ available: true, usageDescription: true, error: NO_ENTITLEMENT })),
});
const idle: ShortcutFilesReader = { kind: 'picker', automatic: false, read: async () => null };

describe('PLUS-0324 lot C : AppleHealthScreen', () => {
  let db: TestDb;
  let container: AppContainer;
  let files: MemoryFiles;
  const mount = (kit: HealthKit) =>
    render(
      <AppContainerProvider container={container}>
        <AppleHealthScreen healthKit={kit} shortcutReader={idle} shortcutFallback={idle} />
      </AppContainerProvider>,
    );

  beforeEach(async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    db = await openBaseDb(DEVICE, '2026-10-01T10:00:00.000Z');
    files = createMemoryFiles();
    container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'tauri', os: 'ios' }, files });
  });
  afterEach(async () => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    useNavigationStore.setState(INITIAL_NAVIGATION);
    await db.close();
  });

  it('plus.apple-sante.lectures.pas-valeur : les pas du jour accordés s’affichent avec leur total', async () => {
    mount(healthKit('unknown'));
    fireEvent.click(await screen.findByRole('button', { name: tHealth('authorize') }));
    const steps = within(await screen.findByRole('region', { name: 'PAS DU JOUR' }));
    expect(await steps.findByText(tHealth('stepsValue', { count: '8 432' as FormattedNumber }))).toBeInTheDocument();
  });

  it('plus.apple-sante.raccourci-poids.echec : un fichier de pesées illisible dit « Le fichier n’a pas pu être lu. Réessaie. »', async () => {
    await db.data.repos.settings.set('healthkit.entitlementMissing', true);
    files.failNextPick('unreadable');
    mount(healthKit('error'));
    const section = within(await screen.findByRole('region', { name: 'Pesées depuis Raccourcis' }));
    fireEvent.click(section.getByRole('button', { name: tHealth('shortcutImport') }));
    expect(await section.findByRole('alert')).toHaveTextContent('Le fichier n’a pas pu être lu. Réessaie.');
  });
});
