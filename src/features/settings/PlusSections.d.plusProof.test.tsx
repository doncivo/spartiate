import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId, type IsoDateTime } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { tPlus } from '../../i18n/plusText';
import { createFakeDesktop } from '../../platform/desktop/testing';
import { MemorySyncFolder, createMemorySyncPlatform } from '../../platform/sync';
import { AppContainerProvider } from '../app/AppContainerContext';
import { useAppStore } from '../app/appStore';
import { createAppContainer, type AppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { createFakeSyncService } from '../sync/testKit';
import { PlusScreenContent } from './PlusSections';

/**
 * PLUS-0324 (lot D) : sections de Plus (Sources et synchro, Réglages, À propos), états construits sur iPhone (HealthKit, entitlement, synchro) et PC
 * (fuseau, version illisible) puis cités en entier.
 */
const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003da');
const NOW = '2026-11-13T08:02:00.000Z';

describe('Plus : sections (lot D)', () => {
  let db: TestDb;
  const viewport = (width: number): void =>
    void vi.stubGlobal('matchMedia', (query: string) => ({ matches: width >= 1024 && query.includes('min-width: 1024px'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  async function iphone(): Promise<AppContainer> {
    const platform = createMemorySyncPlatform({ folder: new MemorySyncFolder() });
    await platform.folder.choose();
    await platform.bindDevice(DEVICE);
    await platform.key.create();
    const sync = createFakeSyncService({ phase: 'idle', lastSyncAt: NOW as IsoDateTime, folderLabel: 'Spartiate', folderKind: 'icloud' });
    return createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, sync, syncPlatform: platform, platform: { runtime: 'tauri', os: 'ios' } });
  }
  const show = (container: AppContainer, id: Parameters<typeof PlusScreenContent>[0]['id']) =>
    render(
      <AppContainerProvider container={container}>
        <PlusScreenContent id={id} />
      </AppContainerProvider>,
    );

  beforeEach(async () => {
    db = await openBaseDb(DEVICE, NOW);
    viewport(440);
    useAppStore.setState({ timeZone: null });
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

  it('plus.accueil-iphone.groupe-sources.apple-sante : sur iPhone installé, la ligne « Apple Santé » est dans Sources et synchro', async () => {
    show(await iphone(), 'sources');
    expect(await screen.findByText('Apple Santé')).toBeInTheDocument();
  });

  it('plus.accueil-iphone.groupe-sources.apple-sante-valeur : accès normal, la valeur de la ligne est « lecture seule »', async () => {
    show(await iphone(), 'sources');
    expect(await screen.findByText('lecture seule')).toHaveClass('ct-settings__value');
  });

  it('plus.accueil-iphone.groupe-sources.apple-sante-valeur-raccourcis : accès bloqué sans import, la valeur est « via Raccourcis »', async () => {
    const container = await iphone();
    await container.data.repos.settings.set('healthkit.entitlementMissing', true);
    show(container, 'sources');
    expect(await screen.findByText('via Raccourcis')).toHaveClass('ct-settings__value');
  });

  it('plus.accueil-iphone.groupe-sources.apple-sante-valeur-raccourcis-heure : accès bloqué après un import, la valeur donne l’heure du dernier import', async () => {
    const container = await iphone();
    useAppStore.setState({ timeZone: 'Europe/Paris' });
    await container.data.repos.settings.set('healthkit.entitlementMissing', true);
    const samples = await container.data.repos.recoverySamples();
    await samples.recordImport({ type: 'sommeil', importedAt: '2026-11-13T07:15:00.000Z', newestSampleAt: null, added: 0, duplicates: 0, rejected: 0 });
    show(container, 'sources');
    expect(await screen.findByText('via Raccourcis · dernier import 08:15')).toHaveClass('ct-settings__value');
  });

  it('SF-5 : dernier import d’un jour passé, la valeur donne le jour et l’heure ; aujourd’hui, l’heure seule', async () => {
    const container = await iphone();
    useAppStore.setState({ timeZone: 'Europe/Paris' });
    await container.data.repos.settings.set('healthkit.entitlementMissing', true);
    const samples = await container.data.repos.recoverySamples();
    await samples.recordImport({ type: 'sommeil', importedAt: '2026-11-08T07:15:00.000Z', newestSampleAt: null, added: 0, duplicates: 0, rejected: 0 });
    show(container, 'sources');
    expect(await screen.findByText(/^via Raccourcis · dernier import dim\. 8 nov\. à 08:15$/)).toHaveClass('ct-settings__value');
    await samples.recordImport({ type: 'sommeil', importedAt: '2026-11-13T07:15:00.000Z', newestSampleAt: null, added: 0, duplicates: 0, rejected: 0 });
    expect(await screen.findByText('via Raccourcis · dernier import 08:15')).toBeInTheDocument();
  });

  it('plus.accueil-iphone.groupe-sources.appareils-et-synchro : quand la plateforme synchronise, la ligne « Appareils et synchro » est présente', async () => {
    show(await iphone(), 'sources');
    expect(await screen.findByText(tPlus('navSync'))).toBeInTheDocument();
    expect(screen.getByText('Appareils et synchro')).toBeInTheDocument();
  });

  it('plus.accueil-iphone.groupe-app.fuseau-inconnu : sur iPhone, un fuseau pas encore connu s’affiche « Inconnu »', async () => {
    show(await iphone(), 'settings');
    expect(await screen.findByText(t('settings.timeZoneUnknown'))).toHaveClass('ct-settings__value');
    expect(screen.getByText('Inconnu')).toBeInTheDocument();
  });

  it('plus.accueil-pc.panneau.fuseau-valeur : sur PC, un fuseau pas encore connu s’affiche « Inconnu »', async () => {
    viewport(1440);
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, desktop: createFakeDesktop(), platform: { runtime: 'web', os: 'windows' } });
    show(container, 'settings');
    expect(await screen.findByText(t('settings.timeZoneUnknown'))).toHaveClass('ct-settings__value');
    expect(screen.getByText('Inconnu')).toBeInTheDocument();
  });

  it('plus.accueil-pc.liste.a-propos-version-inconnue : sur PC, une version illisible s’affiche « Version inconnue » dans À propos', async () => {
    viewport(1440);
    const container = createAppContainer({
      clock: db.clock,
      hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }),
      data: db.data,
      desktop: createFakeDesktop(),
      platform: { runtime: 'web', os: 'windows' },
      appVersion: { ok: false, version: null },
    });
    show(container, 'about');
    expect(await screen.findByText(t('app.versionUnknown'))).toBeInTheDocument();
    expect(screen.getByText('Version inconnue')).toBeInTheDocument();
  });
});
