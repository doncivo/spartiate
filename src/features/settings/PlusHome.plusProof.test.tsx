import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { createFakeAuthenticator, guardAuthenticator } from '../../platform/biometric';
import { createMemoryBackup } from '../../platform/backup/memory';
import { createMemorySyncPlatform } from '../../platform/sync';
import { PC_MEDIA_QUERY } from '../../ui';
import { openPath } from '../../ui/testing/openPath';
import { createUser } from '../../ui/testing/user';
import { AppContainerProvider } from '../app/AppContainerContext';
import { useAppStore } from '../app/appStore';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { createFakeSyncService } from '../sync/testKit';
import { t } from '../../i18n';
import { useAppLockStore } from '../security/appLockStore';
import { SettingsScreen } from './SettingsScreen';

/** PLUS-0324 (lot C) : états de l'accueil de Plus et de ses écrans de lignes (iPhone et PC) : Face ID, fuseau, sauvegarde, dossier de synchro, profil vide. */
const DEVICE = '60000000-0000-4000-8000-0000000003ca' as DeviceId;
type Layout = 'mobile' | 'pc';

describe('Plus : états de l’accueil (lot C)', () => {
  let db: TestDb;
  const viewport = (layout: Layout): void => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === PC_MEDIA_QUERY && layout === 'pc', media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  };
  const mount = (layout: Layout, extra: Record<string, unknown> = {}, data = db.data) =>
    render(
      <AppContainerProvider
        container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data, platform: { runtime: 'web', os: layout === 'mobile' ? 'ios' : 'other' }, ...extra } as Parameters<typeof createAppContainer>[0])}
      >
        <SettingsScreen />
      </AppContainerProvider>,
    );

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

  it('plus.accueil-iphone.groupe-app.face-id et plus.verrouillage.ligne.note-reverrouillage : Réglages montre « Verrouillage Face ID » et sa note de reverrouillage', async () => {
    viewport('mobile');
    mount('mobile', { authenticator: guardAuthenticator(createFakeAuthenticator()) });
    await openPath(createUser(), screen, ['› Réglages']);
    expect(await screen.findByRole('switch', { name: 'Verrouillage Face ID' })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Explication : Verrouillage Face ID' }));
    expect(await screen.findByText(/Verrouillée au lancement et après 30 s en arrière-plan\./)).toBeInTheDocument();
  });

  it('plus.accueil-iphone.groupe-app.fuseau-inconnu : fuseau non lu, Réglages dit « Inconnu » (iPhone)', async () => {
    useAppStore.setState({ timeZone: null });
    viewport('mobile');
    mount('mobile');
    await openPath(createUser(), screen, ['› Réglages']);
    const row = (await screen.findByText('Fuseau horaire')).closest('.ct-settings__row') as HTMLElement;
    expect(within(row).getByText('Inconnu')).toBeInTheDocument();
  });

  it('plus.accueil-pc.panneau.fuseau-valeur : fuseau non lu, le panneau de droite dit « Inconnu » (PC)', async () => {
    useAppStore.setState({ timeZone: null });
    viewport('pc');
    mount('pc');
    await openPath(createUser(), screen, ['› Réglages']);
    const row = (await screen.findByText('Fuseau horaire')).closest('.ct-settings__row') as HTMLElement;
    expect(within(row).getByText('Inconnu')).toBeInTheDocument();
  });

  it('plus.accueil-iphone.groupe-donnees.sauvegarde : Données montre « Sauvegarde automatique » et « Restaurer » quand les sauvegardes existent', async () => {
    viewport('mobile');
    mount('mobile', { backups: createMemoryBackup() });
    await openPath(createUser(), screen, ['› Données']);
    expect(await screen.findByText('Sauvegarde automatique')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restaurer une sauvegarde' })).toBeInTheDocument();
  });

  it('plus.accueil-iphone.groupe-sources.section-dossier : Sources et synchro montre le dossier de synchro quand la synchro est disponible', async () => {
    viewport('mobile');
    const syncPlatform = createMemorySyncPlatform();
    mount('mobile', { sync: createFakeSyncService({ phase: 'idle', lastSyncAt: null }), syncPlatform });
    await openPath(createUser(), screen, ['› Sources et synchro']);
    expect(await screen.findByRole('button', { name: 'Choisir le dossier de synchronisation' })).toBeInTheDocument();
  });

  it('plus.accueil-pc.liste.profil-non-renseigne : sur PC, sans taille, pesée ni objectif, la ligne Profil et poids dit « — non renseigné »', async () => {
    viewport('pc');
    const repos = {
      ...db.data.repos,
      profile: () => Promise.resolve({ get: () => Promise.resolve(null) }),
      bodyWeights: () => Promise.resolve({ listRecent: () => Promise.resolve([]) }),
    };
    mount('pc', {}, { ...db.data, repos } as unknown as typeof db.data);
    expect(await screen.findByRole('button', { name: 'Profil et poids : — non renseigné' })).toBeInTheDocument();
  });

  it('plus.verrouillage.ligne.note-notifications : la note de Face ID dit que le texte des notifications n’est pas protégé', async () => {
    viewport('mobile');
    mount('mobile', { authenticator: guardAuthenticator(createFakeAuthenticator()) });
    await openPath(createUser(), screen, ['› Réglages']);
    fireEvent.click(await screen.findByRole('button', { name: 'Explication : Verrouillage Face ID' }));
    expect(await screen.findByText(`${t('security.settings.relockNote')} ${t('security.settings.notificationsNote')}`)).toBeInTheDocument();
  });

  it('plus.verrouillage.ligne.cache-echec : le cache de confidentialité n’a pas pu être activé, le code est dit', async () => {
    useAppLockStore.setState({ enabled: true, shieldFailure: 'io' });
    try {
      viewport('mobile');
      mount('mobile', { authenticator: guardAuthenticator(createFakeAuthenticator()) });
      await openPath(createUser(), screen, ['› Réglages']);
      expect(await screen.findByText(t('security.settings.shieldFailed', { code: 'io' }))).toBeInTheDocument();
    } finally {
      useAppLockStore.setState({ enabled: false, shieldFailure: null });
    }
  });
});
