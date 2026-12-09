import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createFakeDesktop, type FakeDesktop } from '../../platform/desktop/testing';
import { AppContainerProvider } from '../app/AppContainerContext';
import { useAppStore } from '../app/appStore';
import { createAppContainer, type AppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { t } from '../../i18n';
import { tPlus } from '../../i18n/plusText';
import { createFakeAuthenticator, guardAuthenticator } from '../../platform/biometric';
import { SettingsScreen } from './SettingsScreen';

const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000000d9');

function mockViewport(width: number): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: width >= 1024 && query.includes('min-width: 1024px'),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

/**
 * UI-REFONTE-09 — Réglages sur PC (docs/archive/circletasks/maquettes-refonte/PC-Reglages.html) : sommaire à gauche, colonne bornée, titres en minuscules,
 * « Préférences » en cinq lignes (Thème, Début de semaine, Format de l’heure, Fuseau horaire, Démarrer avec Windows),
 * « Clavier » avec « Tous les raccourcis » et le conflit expliqué en une phrase. L'iPhone ne change pas.
 */
describe('UI-REFONTE-09 — Réglages sur PC (PC-Reglages.html)', () => {
  let db: TestDb;
  let desktop: FakeDesktop;
  let container: AppContainer;
  let scrolled: Element[];

  const containerWith = (d: FakeDesktop | null): AppContainer =>
    createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, desktop: d });
  const renderScreen = (c: AppContainer = container) =>
    render(
      <AppContainerProvider container={c}>
        <SettingsScreen />
      </AppContainerProvider>,
    );
  const list = () => screen.getByRole('group', { name: 'Réglages' });
  const ready = () => screen.findByRole('group', { name: 'Réglages' });
  const open = async (name: RegExp) => {
    await ready();
    fireEvent.click(within(list()).getByRole('button', { name }));
    return screen.findByRole('region', { name: name.source.replace(/[\^]/g, '') });
  };

  beforeEach(async () => {
    db = await openTestDb(DEVICE);
    desktop = createFakeDesktop();
    container = containerWith(desktop);
    mockViewport(1440);
    useAppStore.setState({ timeZone: 'Europe/Paris' });
    scrolled = [];
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      scrolled.push(this);
    });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    useNavigationStore.setState(INITIAL_NAVIGATION);
    useAppStore.setState({ timeZone: null });
    await db.close();
  });

  it('liste : titre, carte « État de l’app », six lignes dans l’ordre, plus de groupes (PLUS-0324) ; la ligne courante est marquée', async () => {
    renderScreen();
    await ready();
    expect(screen.getByRole('heading', { level: 1, name: 'Plus' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['État de l’app', 'Avancé']);
    expect(within(list()).getAllByRole('button').map((b) => (b.firstChild as HTMLElement).textContent)).toEqual([
      'Profil et poids',
      'Matériel',
      'Sources et synchro',
      'Réglages',
      'Données',
      'À propos',
    ]);
    for (const old of ['MOI', 'SOURCES', 'APP', 'DONNÉES', 'Synchro et données', 'Préférences', 'GÉNÉRAL', 'CLAVIER']) expect(screen.queryByText(old)).toBeNull();
    expect(screen.getByRole('region', { name: 'Profil et poids' })).toBeInTheDocument();
    expect(within(list()).getByRole('button', { name: /^Profil et poids/ })).toHaveAttribute('aria-current', 'true');
  });

  it('Réglages : fuseau expliqué (ⓘ), démarrage expliqué (ⓘ) avec son interrupteur (critère 3)', async () => {
    renderScreen();
    const general = await open(/^Réglages/);
    expect(within(general).getByText('Fuseau horaire')).toBeInTheDocument();
    fireEvent.click(within(general).getByRole('button', { name: 'Explication : Fuseau horaire', exact: true }));
    expect(await screen.findByText('Suit celui de Windows')).toBeInTheDocument();
    expect(within(general).getByText('Europe/Paris')).toBeInTheDocument();
    expect(screen.queryByText(/(automatique)/)).toBeNull();
    expect(await within(general).findByRole('switch', { name: 'Démarrer avec Windows' })).toBeInTheDocument();
    fireEvent.click(within(general).getByRole('button', { name: 'Explication : Démarrer avec Windows', exact: true }));
    expect(await screen.findByText('Spartiate s’ouvre réduit dans la zone de notification')).toBeInTheDocument();
  });

  it('À propos : mise à jour dans le panneau (critère 4)', async () => {
    renderScreen();
    const about = await open(/^À propos/);
    expect(await within(about).findByRole('button', { name: 'Rechercher une mise à jour' })).toBeInTheDocument();
  });

  it('Export et import s’ouvre dans le panneau (sous Données), sans changer de route', async () => {
    renderScreen();
    const data = await open(/^Données/);
    fireEvent.click(within(data).getByRole('button', { name: /^Export et import/ }));
    expect(await screen.findByRole('region', { name: 'Export et import' })).toBeInTheDocument();
    expect(useNavigationStore.getState().route).toEqual(INITIAL_NAVIGATION.route);
  });

  it('Clavier : « Tous les raccourcis » avec « Ctrl / » ouvre la liste ; aucune ligne de capture rapide (supprimée en 001b-front)', async () => {
    renderScreen();
    const keyboard = await open(/^Réglages/);
    const all = within(keyboard).getByRole('button', { name: 'Afficher les raccourcis clavier' });
    expect(all).toHaveTextContent('Tous les raccourcis');
    expect(all).toHaveTextContent('Ctrl /');
    expect(all).toHaveClass('ct-settings__rowButton');
    fireEvent.click(all);
    expect(useNavigationStore.getState().overlays).toEqual([{ kind: 'shortcutsHelp' }]);
  });

  it('iPhone : pas de panneau, la même liste ; Réglages ouvre un écran par route (PLUS-0324)', async () => {
    mockViewport(440);
    renderScreen(containerWith(null));
    await screen.findByRole('region', { name: 'État de l’app' });
    expect(screen.queryByRole('region', { name: 'Profil et poids' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'APP' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: /^Réglages : Sombre/ }));
    expect(useNavigationStore.getState().route).toEqual({ tab: 'more', screen: 'settings' });
    expect(await screen.findByText('Europe/Paris')).toBeInTheDocument();
    expect(screen.queryByText('Suit celui de Windows')).toBeNull();
  });

  it('IOS-029a C-a4 — jamais de verrou sur le PC : aucune ligne dans À propos ni Réglages, même si une authentification répondait', async () => {
    const withAuth = createAppContainer({
      clock: db.clock,
      hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }),
      data: db.data,
      desktop,
      authenticator: guardAuthenticator(createFakeAuthenticator()),
    });
    renderScreen(withAuth);
    const about = await open(new RegExp(`^${tPlus('navAbout')}`));
    await within(about).findAllByRole('button');
    expect(within(about).queryByText(t('security.settings.rowFaceId'))).toBeNull();
    expect(within(about).queryByText(t('security.settings.fallback'))).toBeNull();
    expect(screen.queryByRole('switch', { name: t('security.settings.rowFaceId') })).toBeNull();
    const settings = await open(/^Réglages/);
    await within(settings).findByRole('switch', { name: 'Démarrer avec Windows' });
    expect(within(settings).queryByText(t('security.settings.rowFaceId'))).toBeNull();
  });
});
