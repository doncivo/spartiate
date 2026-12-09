import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type LocalDate } from '../../domain/types';
import type { DataAccess } from '../../db/repositories';
import { openBaseDb, openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { useAppStore } from '../app/appStore';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { createFakeAuthenticator, guardAuthenticator } from '../../platform/biometric';
import { t } from '../../i18n';
import { resetAppLockStore, useAppLockStore } from '../security/appLockStore';
import { SettingsScreen } from './SettingsScreen';

const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-000000000007');

// UI-REFONTE-09 : l'écran de Reglages.html est celui de l'iPhone ; le PC a son sommaire et ses titres en minuscules (SettingsPc.test).
function mockViewport(width: number): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: width >= 1024 && query.includes('min-width: 1024px'),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

describe('SettingsScreen (T-06)', () => {
  let db: TestDb;
  let container: AppContainer;

  const containerWith = (data: DataAccess): AppContainer =>
    createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data });
  const failing = (method: 'get' | 'set'): DataAccess =>
    ({
      ...db.data,
      repos: { ...db.data.repos, settings: { ...db.data.repos.settings, [method]: () => Promise.reject(new Error('boom')) } },
    }) as DataAccess;
  const renderScreen = (c: AppContainer = container) =>
    render(
      <AppContainerProvider container={c}>
        <SettingsScreen />
      </AppContainerProvider>,
    );

  /** iPhone : chaque ligne de Plus est une route `more` (PLUS-0324). */
  const goto = (id: 'settings' | 'data' | 'about'): void => useNavigationStore.getState().navigate({ tab: 'more', screen: id });
  const iosContainer = (): AppContainer =>
    createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os: 'ios' } });

  /** Base neuve (profil et pesées) : le résumé de la carte profil lit ces deux tables. */
  async function renderOnBaseDb(seed: (base: TestDb) => Promise<void>): Promise<TestDb> {
    const base = await openBaseDb(DEVICE);
    await seed(base);
    renderScreen(createAppContainer({ clock: base.clock, hlc: createHlcClock({ clock: base.clock, deviceId: DEVICE }), data: base.data }));
    return base;
  }

  beforeEach(async () => {
    mockViewport(440);
    db = await openTestDb(DEVICE);
    container = containerWith(db.data);
  });

  afterEach(async () => {
    cleanup();
    useNavigationStore.setState(INITIAL_NAVIGATION);
    useAppStore.setState({ timeZone: null });
    vi.unstubAllGlobals();
    await db.close();
  });

  it('T-11 : la ligne « Fuseau horaire » (Plus › Réglages) affiche le fuseau courant suivi de « (automatique) » (critère 5)', () => {
    useAppStore.setState({ timeZone: 'Europe/Paris' });
    goto('settings');
    renderScreen(iosContainer());
    expect(screen.getByRole('heading', { level: 1, name: 'Réglages' })).toBeInTheDocument();
    expect(screen.getByText('Fuseau horaire')).toBeInTheDocument();
    expect(screen.getByText('Europe/Paris (automatique)')).toBeInTheDocument();
  });

  it('T-11 : le fuseau suit le store quand il change (critère 6)', async () => {
    useAppStore.setState({ timeZone: 'Europe/Paris' });
    goto('settings');
    renderScreen(iosContainer());
    useAppStore.getState().setTimeZone('Africa/Tunis');
    expect(await screen.findByText('Africa/Tunis (automatique)')).toBeInTheDocument();
  });

  it('échec de lecture : message, pas de rejet', async () => {
    renderScreen(containerWith(failing('get')));
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de lire les réglages.');
  });
  it('Plus iPhone (PLUS-0324) : titre, carte « État de l’app », six lignes dans l’ordre, zone Avancé ; plus de groupes', async () => {
    renderScreen();
    expect(screen.getByRole('heading', { level: 1, name: 'Plus' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['État de l’app', 'Avancé']);
    for (const old of ['MOI', 'SOURCES', 'APP', 'DONNÉES', 'GÉNÉRAL', 'DONNÉES ET SÉCURITÉ', 'SYNCHRONISATION', 'IPHONE', 'PRÉFÉRENCES', 'À PROPOS']) expect(screen.queryByText(old)).toBeNull();
    const rows = ['Profil et poids', 'Matériel', 'Sources et synchro', 'Réglages', 'Données', 'À propos'];
    let before: Element = screen.getByRole('region', { name: 'État de l’app' });
    for (const name of rows) {
      const button = screen.getByRole('button', { name: new RegExp(`^${name}`) });
      expect(before.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING, name).not.toBe(0);
      before = button;
    }
    expect(screen.queryByRole('group', { name: 'Sections des réglages' })).toBeNull();
    expect(document.querySelector('.ct-settings__rule')).toBeNull();
  });

  it('IOS-029a C-a1 — verrou activable sur l’iPhone (décision d’Ali du 20/11, levée de D-37) : ligne visible, désactivée par défaut', async () => {
    const withAuth = createAppContainer({
      clock: db.clock,
      hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }),
      data: db.data,
      authenticator: guardAuthenticator(createFakeAuthenticator()),
    });
    expect(withAuth.authenticator.supported).toBe(true);
    expect((globalThis as { __ctShowAppLockRow?: boolean }).__ctShowAppLockRow).toBeUndefined();
    goto('settings');
    renderScreen(withAuth);
    const lockSwitch = await screen.findByRole('switch', { name: t('security.settings.rowFaceId') });
    expect(lockSwitch.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Explication : ' + t('security.settings.rowFaceId'), exact: true }));
    expect(await screen.findByText(t('security.settings.fallback'))).toBeTruthy();
  });

  it('IOS-029a C-a4 — sans authentification prise en charge (PC, navigateur), aucune ligne de verrou', async () => {
    goto('settings');
    renderScreen(container);
    await screen.findByRole('heading', { level: 1 });
    expect(container.authenticator.supported).toBe(false);
    expect(screen.queryByText(t('security.settings.rowFaceId'))).toBeNull();
    expect(screen.queryByText(t('security.settings.fallback'))).toBeNull();
  });

  it('IOS-029a C-a2 — activer : l’authentification est demandée ; refus → interrupteur inchangé, « Le verrouillage n’a pas été activé »', async () => {
    const enable = vi.fn(() => {
      useAppLockStore.setState({ enabled: false, settingsMessage: { main: 'notEnabled', detail: 'unsupported', code: 'user-cancel' } });
      return Promise.resolve();
    });
    const noop = (): Promise<void> => Promise.resolve();
    useAppLockStore.setState({ actions: { unlock: noop, enable, disable: noop, disableWithoutPasscode: noop, requestAutoUnlock: () => undefined } });
    const withAuth = createAppContainer({
      clock: db.clock,
      hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }),
      data: db.data,
      authenticator: guardAuthenticator(createFakeAuthenticator()),
    });
    try {
      goto('settings');
    renderScreen(withAuth);
      const lockSwitch = await screen.findByRole('switch', { name: t('security.settings.rowFaceId') });
      fireEvent.click(lockSwitch);
      expect(enable).toHaveBeenCalledTimes(1);
      expect((await screen.findByRole('alert')).textContent).toContain(t('security.settings.notEnabled'));
      expect(lockSwitch.getAttribute('aria-checked')).toBe('false');
    } finally {
      resetAppLockStore();
    }
  });

  it('carte profil sans valeur saisie : texte neutre, jamais de valeur inventée ; un appui ouvre Profil et poids', async () => {
    renderScreen();
    const card = screen.getByRole('button', { name: /Profil et poids/ });
    expect(await within(card).findByText('Taille, poids et objectif')).toBeInTheDocument();
    expect(card).not.toHaveTextContent(/kg|cm/);
    fireEvent.click(card);
    expect(useNavigationStore.getState().route).toEqual({ tab: 'more', screen: 'body' });
  });

  it('carte profil : résumé construit avec la taille, le dernier poids et l’objectif réellement saisis', async () => {
    const base = await renderOnBaseDb(async (b) => {
      await (await b.data.repos.profile()).save({ heightCm: 178, goal: 'gain' }, 2026);
      await (await b.data.repos.bodyWeights()).saveManual({ date: '2026-01-10' as LocalDate, kg: 81.4, timezone: 'Europe/Paris' }, '2026-11-04' as LocalDate);
    });
    const card = screen.getByRole('button', { name: /Profil et poids/ });
    expect(await within(card).findByText('178 cm · 81,4 kg · dernière pesée le 10 janv. · prise de masse')).toBeInTheDocument();
    cleanup();
    await base.close();
  });

  it('carte profil : un profil sans taille ni objectif ne montre que le poids saisi', async () => {
    const base = await renderOnBaseDb(async (b) => {
      await (await b.data.repos.bodyWeights()).saveManual({ date: '2026-01-10' as LocalDate, kg: 80, timezone: 'Europe/Paris' }, '2026-11-04' as LocalDate);
    });
    const card = screen.getByRole('button', { name: /Profil et poids/ });
    expect(await within(card).findByText('80 kg · dernière pesée le 10 janv.')).toBeInTheDocument();
    cleanup();
    await base.close();
  });

  it('Données : « Export et import » mène à son écran ; Réglages : thème, premier jour et heure sont réglables sur place (PLUS-0324)', async () => {
    goto('data');
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: 'Export et import' }));
    expect(useNavigationStore.getState().route).toEqual({ tab: 'more', screen: 'exportimport' });
    cleanup();
    useNavigationStore.setState(INITIAL_NAVIGATION);
    goto('settings');
    renderScreen();
    for (const label of ['Thème', 'Premier jour', 'Format']) expect(await screen.findByText(label)).toBeInTheDocument();
  });

  it('À propos : Version et « Journaux » (diagnostic et journal) restent accessibles', async () => {
    goto('about');
    renderScreen();
    expect(await screen.findByText(/^Version/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ouvrir l’écran des journaux' })).toBeInTheDocument();
  });

  it('C-119 : « Licences » (Plus › À propos) ouvre l’écran des licences', async () => {
    goto('about');
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: 'Licences' }));
    expect(useNavigationStore.getState().route).toEqual({ tab: 'more', screen: 'licenses' });
  });
});
