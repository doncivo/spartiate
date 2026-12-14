import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openTestDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { tLogs } from '../../i18n/logsText';
import { installLogJournal } from '../../platform/desktop/log';
import { createFakeDesktop, type FakeDesktop } from '../../platform/desktop/testing';
import { createLogJournal, createMemoryLogTransport } from '../../platform/logs';
import { AppContainerProvider } from '../app/AppContainerContext';
import { useAppStore } from '../app/appStore';
import { createAppContainer, type AppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { AboutSection } from './AboutSection';
import { SettingsScreen } from './SettingsScreen';

/**
 * PLUS-0324, lot s0 : À propos (titre de section, mise à jour PC, journal) et valeur « Version inconnue » de la carte « État de l’app » sur PC.
 * Chaque état est construit ici ; le texte du catalogue est cité en entier dans une assertion de présence.
 */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003b1');

describe('PLUS-0324 lot s0 : À propos', () => {
  let db: TestDb;
  let desktop: FakeDesktop;
  const transport = createMemoryLogTransport();
  const journal = createLogJournal(transport, { document: null, window: null });

  const build = (parts: { readonly desktop?: FakeDesktop | null; readonly appVersion?: AppContainer['appVersion'] } = {}): AppContainer =>
    createAppContainer({
      clock: db.clock,
      hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }),
      data: db.data,
      desktop: parts.desktop === undefined ? null : parts.desktop,
      platform: { runtime: 'web', os: parts.desktop ? 'windows' : 'ios' },
      ...(parts.appVersion ? { appVersion: parts.appVersion } : {}),
    });
  const mountAbout = (container: AppContainer, heading = true) =>
    render(
      <AppContainerProvider container={container}>
        <AboutSection heading={heading} />
      </AppContainerProvider>,
    );

  beforeEach(async () => {
    db = await openTestDb(DEVICE, '2026-10-08T08:00:00.000Z');
    desktop = createFakeDesktop();
    installLogJournal(journal);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    transport.failRead(null);
    transport.setBackupExclusion(null);
    useNavigationStore.setState(INITIAL_NAVIGATION);
    useAppStore.setState({ timeZone: null });
    await db.close();
  });

  it('plus.a-propos.version.titre-section : le titre « À PROPOS » est un titre de section quand `heading` est vrai', async () => {
    mountAbout(build());
    expect(await screen.findByRole('heading', { name: t('settings.sectionAbout') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: tLogs('rowOpenLabel') })).toBeInTheDocument();
  });

  it('plus.a-propos.mise-a-jour.non-configure : sur PC, l’updater non configuré est dit', async () => {
    desktop.updaterConfigured = false;
    mountAbout(build({ desktop }), false);
    expect(await screen.findByText(t('updater.notConfigured'))).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('plus.a-propos.mise-a-jour.derniere-version : sur PC, la ligne « Dernière version » et son lien', async () => {
    mountAbout(build({ desktop }), false);
    expect(await screen.findByText(t('settings.latestRelease'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('settings.latestReleaseOpenLabel') })).toBeInTheDocument();
  });

  it('plus.a-propos.version.exclusion-sauvegarde : l’échec d’exclusion de la sauvegarde iCloud est dit, avec son code', async () => {
    transport.setBackupExclusion('timeout');
    mountAbout(build(), false);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(`${tLogs('backupExclusionFailed')} ${tLogs('errorCode', { code: 'timeout' })}`);
    expect(alert).toHaveAttribute('data-kind', 'backup-exclusion');
  });

  it('plus.a-propos.version.journal-lecture : l’échec de lecture du journal est dit, avec son code', async () => {
    transport.failRead('unreadable');
    mountAbout(build(), false);
    await act(async () => {
      await journal.read(1);
    });
    const alert = await screen.findByText(`${tLogs('readError')} ${tLogs('errorCode', { code: 'unreadable' })}`);
    expect(alert).toHaveAttribute('role', 'alert');
  });

  it('plus.accueil-pc.liste.a-propos-version-inconnue : sur PC, version illisible, la ligne Version de la carte « État de l’app » dit « Version inconnue »', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('min-width: 1024px'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    useAppStore.setState({ timeZone: 'Europe/Paris' });
    const container = build({ desktop, appVersion: { ok: false, version: null } });
    render(
      <AppContainerProvider container={container}>
        <SettingsScreen />
      </AppContainerProvider>,
    );
    const card = within(await screen.findByRole('region', { name: 'État de l’app' }));
    expect(card.getByText(t('app.versionUnknown'))).toBeInTheDocument();
    expect(card.getByRole('button', { name: /^Version/ })).toBeInTheDocument();
  });
});
