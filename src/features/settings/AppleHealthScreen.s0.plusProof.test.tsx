import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tHealth } from '../../i18n/healthText';
import type { HealthKit, HealthKitBodyMass, HealthKitRead, HealthKitStepCount } from '../../platform/healthkit';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { AppleHealthScreen } from './AppleHealthScreen';

/**
 * PLUS-0324, lot s0 : Plus › Apple Santé, états d'en-tête (retour, introduction, non pris en charge, indisponible, erreur, refusé), aide du raccourci
 * poids et période des pas. Chaque état est construit ici et cité par le texte du catalogue dans une assertion de présence. Échantillons synthétiques.
 */
vi.mock('../../platform/desktop/log', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), logFailure: vi.fn() }));

const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003b0');
const MASS: HealthKitBodyMass = { kg: 82.4, measuredAt: '2026-10-01T05:48:00Z', timezone: 'Europe/Paris', uuid: 'SYNTH-S0', source: { name: 'Balance de test', bundleIdentifier: 'test.balance' } };
const STEPS: HealthKitStepCount = { count: 8432, unit: 'count', start: '2026-09-30T22:00:00Z', end: '2026-10-01T06:00:00Z', timezone: 'Europe/Paris', sources: [{ name: 'iPhone de test', bundleIdentifier: 'test.iphone' }] };
const NO_ENTITLEMENT = { domain: 'com.apple.healthkit', code: 4, description: 'Missing com.apple.developer.healthkit entitlement.' };

interface Plan {
  readonly availability: Awaited<ReturnType<HealthKit['availability']>>;
  readonly permission?: Awaited<ReturnType<HealthKit['requestAuthorization']>>;
  readonly mass?: HealthKitRead<HealthKitBodyMass>;
  readonly steps?: HealthKitRead<HealthKitStepCount>;
}
const fakeHealthKit = (plan: Plan): HealthKit => ({
  availability: vi.fn(async () => plan.availability),
  requestAuthorization: vi.fn(async () => plan.permission ?? 'unknown'),
  bodyMassToday: vi.fn(async () => plan.mass ?? { state: 'granted' as const, value: MASS }),
  stepCountToday: vi.fn(async () => plan.steps ?? { state: 'granted' as const, value: STEPS }),
  diagnostic: vi.fn(async () => ({ available: true, usageDescription: true, error: NO_ENTITLEMENT })),
});

describe('PLUS-0324 lot s0 : Plus › Apple Santé, états d’en-tête', () => {
  let db: TestDb;
  let container: AppContainer;
  const mount = (healthKit: HealthKit) =>
    render(
      <AppContainerProvider container={container}>
        <AppleHealthScreen healthKit={healthKit} />
      </AppContainerProvider>,
    );
  const authorize = async () => fireEvent.click(await screen.findByRole('button', { name: tHealth('authorize') }));

  beforeAll(async () => {
    await import('../training/content').then((m) => m.loadTrainingContent());
    await import('../notifications');
    await import('../../domain/health/bodyShortcutFiles');
  });
  beforeEach(async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    db = await openBaseDb(DEVICE, '2026-10-01T10:00:00.000Z');
    container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'tauri', os: 'ios' } });
  });
  afterEach(async () => {
    cleanup();
    vi.unstubAllGlobals();
    useNavigationStore.setState(INITIAL_NAVIGATION);
    await db.close();
  });

  it('plus.apple-sante.entete.retour et .intro : le bouton « Retour » et l’introduction (Santé disponible)', async () => {
    mount(fakeHealthKit({ availability: 'available' }));
    const region = within(await screen.findByRole('region', { name: 'Apple Santé' }));
    expect(region.getByText(tHealth('intro'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: tHealth('back') })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: tHealth('authorize') })).toBeInTheDocument();
  });

  it('plus.apple-sante.entete.non-pris-en-charge : Santé non pris en charge', async () => {
    mount(fakeHealthKit({ availability: 'unsupported' }));
    expect(await screen.findByText(tHealth('unsupported'))).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Apple Santé' })).toBeInTheDocument();
  });

  it('plus.apple-sante.entete.indisponible : Santé indisponible sur cet iPhone', async () => {
    mount(fakeHealthKit({ availability: 'unavailable' }));
    expect(await screen.findByText(tHealth('unavailable'))).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Apple Santé' })).toBeInTheDocument();
  });

  it('plus.apple-sante.entete.erreur-disponibilite : disponibilité en erreur', async () => {
    mount(fakeHealthKit({ availability: 'error' }));
    expect(await screen.findByText(tHealth('availabilityError'))).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('plus.apple-sante.entete.refuse : accès refusé après la demande', async () => {
    mount(fakeHealthKit({ availability: 'available', permission: 'denied' }));
    await authorize();
    expect(await screen.findByText(tHealth('denied'))).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('plus.apple-sante.raccourci-poids.aide : Santé bloqué (entitlement absent), l’aide du raccourci « Spartiate — poids » est affichée', async () => {
    mount(fakeHealthKit({ availability: 'available', permission: 'error' }));
    await authorize();
    const section = within(await screen.findByRole('region', { name: tHealth('shortcutTitle') }));
    expect(section.getByText(tHealth('shortcutHint'))).toBeInTheDocument();
    expect(section.getByRole('button', { name: tHealth('shortcutImport') })).toBeInTheDocument();
  });

  it('plus.apple-sante.lectures.pas-meta : lecture accordée, sources et période des pas', async () => {
    mount(fakeHealthKit({ availability: 'available' }));
    await authorize();
    const steps = within(await screen.findByRole('region', { name: 'PAS DU JOUR' }));
    expect(steps.getByText(tHealth('stepsMeta', { sources: 'iPhone de test', start: '00:00', end: '08:00' }))).toBeInTheDocument();
    expect(steps.getByRole('heading', { level: 2, name: 'PAS DU JOUR' })).toBeInTheDocument();
  });

  it('plus.apple-sante-recuperation.import.aide : sur iPhone, la section « Raccourcis » donne l’aide du raccourci « Spartiate — récupération »', async () => {
    mount(fakeHealthKit({ availability: 'available' }));
    const section = within(await screen.findByRole('region', { name: tHealth('recTitle') }));
    expect(section.getByText(tHealth('recHint'))).toBeInTheDocument();
    expect(section.getByRole('button', { name: tHealth('recImportNow') })).toBeInTheDocument();
  });

  it('plus.apple-sante-recuperation.import.pc-seulement : sur PC, la section dit que les fichiers Raccourcis sont lus sur l’iPhone', async () => {
    container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'tauri', os: 'windows' } });
    mount(fakeHealthKit({ availability: 'unsupported' }));
    const section = within(await screen.findByRole('region', { name: tHealth('recTitle') }));
    expect(section.getByText(tHealth('recPcOnly'))).toBeInTheDocument();
    expect(section.getByRole('heading', { level: 2, name: tHealth('recTitle') })).toBeInTheDocument();
  });
});
