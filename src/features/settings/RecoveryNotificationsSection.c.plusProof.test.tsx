import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tRn } from '../../i18n/fr.recoveryNotifications';
import { createFakeNotificationScheduler, NotificationSchedulerError, type FakeNotificationScheduler } from '../../platform/notifications';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { RecoveryNotificationsSection } from './RecoveryNotificationsSection';

/**
 * PLUS-0324 (lot C) : section « Sommeil et rappels » montée seule. Les textes de notification n'existent que sur l'iPhone ; sur PC une seule phrase.
 * La plateforme est simulée comme dans les tests existants (conteneur `tauri/ios` ou `tauri/windows`, planificateur factice).
 */
vi.mock('../../platform/desktop/log', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), logFailure: vi.fn() }));
// Pour dire « lecture en échec », le service lève une erreur sur ce test seulement ; sinon le vrai service.
const failingService = vi.hoisted(() => ({ on: false }));
vi.mock('../notifications', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>() as { recoveryNotificationsFor: (container: AppContainer) => Record<string, unknown> } & Record<string, unknown>;
  return {
    ...original,
    recoveryNotificationsFor: (container: AppContainer) => {
      const real = original.recoveryNotificationsFor(container);
      return failingService.on ? { ...real, readPrefs: () => Promise.reject(new Error('lecture refusée (test)')) } : real;
    },
  };
});

const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003c8');

describe('PLUS-0324 lot C : RecoveryNotificationsSection', () => {
  let db: TestDb;
  let fake: FakeNotificationScheduler;
  const mount = (platform: AppContainer['platform'] = { runtime: 'tauri', os: 'ios' }) => {
    const container = createAppContainer({
      clock: db.clock,
      hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }),
      data: db.data,
      platform,
      notifications: fake,
      notificationClock: { nowMs: () => Date.parse('2026-11-10T06:00:00Z'), zone: () => 'Europe/Paris' },
    });
    return render(
      <AppContainerProvider container={container}>
        <RecoveryNotificationsSection />
      </AppContainerProvider>,
    );
  };

  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-11-10T06:00:00.000Z');
    fake = createFakeNotificationScheduler();
  });
  afterEach(async () => {
    failingService.on = false;
    cleanup();
    await db.close();
  });

  it('plus.apple-sante-notifications.section.pc-info, titre : sur PC, le titre et une seule phrase, aucun interrupteur', async () => {
    mount({ runtime: 'tauri', os: 'windows' });
    expect(await screen.findByRole('heading', { level: 2, name: 'Sommeil et rappels' })).toBeInTheDocument();
    expect(screen.getByText('Les notifications sont envoyées par l’iPhone uniquement : le PC n’en envoie aucune. Les réglages se font sur l’iPhone.')).toBeInTheDocument();
    expect(fake.calls).toEqual([]);
  });

  it('plus.apple-sante-notifications.section.titre, plus.apple-sante-notifications.section.intro, plus.apple-sante-notifications.section.proposition, plus.apple-sante-notifications.section.proposition-inconnue, plus.apple-sante-notifications.section.rappel-coucher-aide, plus.apple-sante-notifications.section.matin-aide : iPhone, aucune proposition stockée', async () => {
    mount();
    expect(await screen.findByRole('heading', { level: 2, name: 'Sommeil et rappels' })).toBeInTheDocument();
    expect(screen.getByText('Spartiate peut te prévenir sur cet iPhone, avec un texte neutre : jamais un chiffre de ta récupération sur l’écran verrouillé. Tout est désactivé tant que tu ne l’actives pas.')).toBeInTheDocument();
    expect(screen.getByText('Heure de coucher proposée')).toBeInTheDocument();
    expect(await screen.findByText('Pas encore de proposition : importe tes fichiers Raccourcis dans Apple Santé.')).toBeInTheDocument();
    expect(screen.getByText('Une notification 30 minutes avant l’heure proposée, chaque soir.')).toBeInTheDocument();
    expect(screen.getByText('Une notification au plus par jour, à 08:00, quand ta récupération du jour est calculée.')).toBeInTheDocument();
  });

  it('plus.apple-sante-notifications.section.proposition-aide : heure proposée connue', async () => {
    await db.data.repos.settings.set('recovery.bedtimeProposal', { v: 1, day: '2026-11-10', time: '23:00' });
    mount();
    expect(await screen.findByText('23:00')).toBeInTheDocument();
    expect(screen.getByText('Calculée avec ton besoin de sommeil de la nuit à venir et ton heure de lever habituelle (médiane des 14 derniers jours). Une proposition, pas une consigne.')).toBeInTheDocument();
  });

  it('plus.apple-sante-notifications.section.proposition-aucune : proposition calculée sans heure (moins de 7 nuits)', async () => {
    await db.data.repos.settings.set('recovery.bedtimeProposal', { v: 1, day: '2026-11-10', time: null });
    mount();
    expect(await screen.findByText('Pas encore de proposition : il faut au moins 7 nuits avec une heure de lever connue.')).toBeInTheDocument();
  });

  it('plus.apple-sante-notifications.section.refusees : autorisation refusée au moment d’activer le rappel du matin', async () => {
    fake.setPermission('denied');
    mount();
    fireEvent.click(await screen.findByRole('switch', { name: 'Notification du matin' }));
    expect(await screen.findByText('Les notifications sont refusées pour Spartiate. Autorise-les dans Réglages › Notifications › Spartiate sur l’iPhone, puis reviens ici.')).toBeInTheDocument();
  });

  it('plus.apple-sante-notifications.section.indisponibles : planificateur indisponible sur cet iPhone', async () => {
    fake.setAvailability('unavailable');
    mount();
    fireEvent.click(await screen.findByRole('switch', { name: 'Notification du matin' }));
    expect(await screen.findByText('Les notifications ne sont pas disponibles sur cet iPhone.')).toBeInTheDocument();
  });

  it('plus.apple-sante-notifications.section.echec : la planification échoue', async () => {
    await db.data.repos.settings.set('recovery.bedtimeProposal', { v: 1, day: '2026-11-10', time: '23:00' });
    fake.failNextReplace(new NotificationSchedulerError('invalid-request'));
    mount();
    fireEvent.click(await screen.findByRole('switch', { name: 'Rappel de coucher' }));
    expect(await screen.findByText(tRn('failed'))).toBeInTheDocument();
  });

  it('plus.apple-sante-notifications.section.lecture-echec : lecture des réglages en échec', async () => {
    failingService.on = true;
    mount();
    expect(await screen.findByText('Impossible de lire les réglages. Réessaie.')).toBeInTheDocument();
  });
});
