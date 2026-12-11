import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId, IsoDateTime, LocalDate } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { tPlus } from '../../i18n/plusText';
import { createMemorySyncPlatform } from '../../platform/sync';
import { PC_MEDIA_QUERY } from '../../ui';
import { AppContainerProvider } from '../app/AppContainerContext';
import { useAppStore } from '../app/appStore';
import { createAppContainer, type AppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { createFakeSyncService } from '../sync/testKit';
import { formatSyncAge } from '../sync/syncText';
import { SettingsScreen } from './SettingsScreen';
import { settingsStore } from './settingsStore';

/** PLUS-0324 (lot s1) : accueil de Plus sur iPhone : erreur d'enregistrement, résumé du profil, valeur de « Sources et synchro ». */
const DEVICE = '60000000-0000-4000-8000-0000000003d2' as DeviceId;

describe('Plus : accueil iPhone (lot s1)', () => {
  let db: TestDb;
  const mount = (extra: Record<string, unknown> = {}, data = db.data): AppContainer => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === PC_MEDIA_QUERY && false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data, platform: { runtime: 'web', os: 'ios' }, ...extra } as Parameters<typeof createAppContainer>[0]);
    render(
      <AppContainerProvider container={container}>
        <SettingsScreen />
      </AppContainerProvider>,
    );
    return container;
  };

  beforeEach(async () => {
    db = await openBaseDb(DEVICE);
    useAppStore.setState({ timeZone: 'Europe/Paris' });
  });
  afterEach(async () => {
    cleanup();
    useNavigationStore.setState(INITIAL_NAVIGATION);
    useAppStore.setState({ timeZone: null });
    vi.unstubAllGlobals();
    await db.close();
  });

  it('plus.accueil-iphone.ecran.erreur-reglages-enregistrement : un réglage non enregistré est dit en tête', async () => {
    const failing = { ...db.data, repos: { ...db.data.repos, settings: { ...db.data.repos.settings, set: () => Promise.reject(new Error('boom')) } } } as typeof db.data;
    const container = mount({}, failing);
    await screen.findByRole('heading', { level: 1, name: 'Plus' });
    await waitFor(() => expect(settingsStore.get(container).getState().status).not.toBe('loading'));
    await act(async () => {
      await settingsStore.get(container).getState().setTheme('light');
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(t('settings.saveError'));
  });

  it('plus.accueil-iphone.groupe-moi.profil-resume-aujourdhui : pesée du jour, le résumé dit « aujourd’hui »', async () => {
    const today = new Date(db.clock.nowMs());
    const date = `${String(today.getFullYear())}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}` as LocalDate;
    await (await db.data.repos.bodyWeights()).saveManual({ date, kg: 83.1, timezone: 'Europe/Paris' }, date);
    mount();
    const row = await screen.findByRole('button', { name: /^Profil et poids : / });
    await waitFor(() => expect(row.textContent).toContain(tPlus('profileWeightToday')));
    expect(row).toHaveTextContent(tPlus('profileWeightToday'));
  });

  it('plus.accueil-iphone.groupe-moi.profil-resume-vide : sans taille, pesée ni objectif, le résumé est neutre', async () => {
    const repos = { ...db.data.repos, profile: () => Promise.resolve({ get: () => Promise.resolve(null) }), bodyWeights: () => Promise.resolve({ listRecent: () => Promise.resolve([]) }) };
    mount({}, { ...db.data, repos } as unknown as typeof db.data);
    expect(await screen.findByText(tPlus('profileSummaryEmpty'))).toBeInTheDocument();
  });

  const iso = (agoMs: number): IsoDateTime => new Date(db.clock.nowMs() - agoMs).toISOString() as IsoDateTime;
  const withSync = (status: Parameters<typeof createFakeSyncService>[0]) => {
    mount({ sync: createFakeSyncService(status), syncPlatform: createMemorySyncPlatform() });
    return screen.findByRole('button', { name: /^Sources et synchro/ });
  };

  it('plus.accueil-iphone.groupe-sources.appareils-et-synchro-valeur : « Sources et synchro » dit « À jour · âge »', async () => {
    const lastSyncAt = iso(2 * 60_000);
    const row = await withSync({ phase: 'idle', lastSyncAt });
    expect(await within(row).findByText(t('sync.status.upToDate', { age: formatSyncAge(lastSyncAt, db.clock.nowMs()) }))).toBeInTheDocument();
  });

  it('plus.accueil-iphone.groupe-sources.appareils-et-synchro-valeur-incomplete : attente iCloud de plus de 24 h, forme courte', async () => {
    const row = await withSync({ phase: 'waiting-icloud', lastSyncAt: iso(3 * 24 * 3_600_000) });
    expect(await within(row).findByText(t('sync.status.waitingIcloudLongShort'))).toBeInTheDocument();
  });

  it('plus.accueil-iphone.groupe-sources.appareils-et-synchro-valeur-icloud-arrete : iCloud arrêté, forme courte', async () => {
    const row = await withSync({ phase: 'waiting-icloud', cloudStopped: true, lastSyncAt: iso(60_000) });
    expect(await within(row).findByText(t('sync.status.icloudStoppedShort'))).toBeInTheDocument();
  });
});
