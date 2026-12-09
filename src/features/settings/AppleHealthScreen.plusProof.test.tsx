import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tHealth } from '../../i18n/healthText';
import { tRn } from '../../i18n/fr.recoveryNotifications';
import type { HealthKit, HealthKitBodyMass, HealthKitRead, HealthKitStepCount } from '../../platform/healthkit';
import { createMemoryFiles, type MemoryFiles } from '../../platform/files';
import { createFakeNotificationScheduler } from '../../platform/notifications';
import type { ShortcutFileRead, ShortcutFilesReader } from '../../platform/shortcutFiles';
import type { RecoverySampleRepository } from '../../db/repositories/recoverySampleRepository';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { AppleHealthScreen } from './AppleHealthScreen';
import { SLEEP_RULES_VERSION } from './recoveryImport/service';

/**
 * PLUS-0324, lot A de l'inventaire (docs/refonte/inventaire/plus.json) : Plus › Apple Santé et ses sections (récupération, corps et nutrition,
 * sommeil et rappels). Chaque élément est affiché par un état construit ici et cité en entier (texte du catalogue) dans une assertion.
 * Échantillons synthétiques seulement ; aucune donnée réelle.
 */
vi.mock('../../platform/desktop/log', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), logFailure: vi.fn() }));
// Le service des rappels attrape lui-même ses lectures : pour dire « lecture en échec », le test lui fait lever une erreur (spécifique à un test, sinon le vrai service).
const failingRecoveryService = vi.hoisted(() => ({ on: false }));
vi.mock('../notifications', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>() as { recoveryNotificationsFor: (container: AppContainer) => Record<string, unknown> } & Record<string, unknown>;
  return {
    ...original,
    recoveryNotificationsFor: (container: AppContainer) => {
      const real = original.recoveryNotificationsFor(container);
      return failingRecoveryService.on ? { ...real, readPrefs: () => Promise.reject(new Error('lecture refusée (test)')) } : real;
    },
  };
});

const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003a1');
const MASS: HealthKitBodyMass = { kg: 82.4, measuredAt: '2026-10-01T05:48:00Z', timezone: 'Europe/Paris', uuid: 'SYNTH-1', source: { name: 'Balance de test', bundleIdentifier: 'test.balance' } };
const STEPS: HealthKitStepCount = {
  count: 8432,
  unit: 'count',
  start: '2026-09-30T22:00:00Z',
  end: '2026-10-01T06:00:00Z',
  timezone: 'Europe/Paris',
  sources: [{ name: 'iPhone de test', bundleIdentifier: 'test.iphone' }],
};
const NO_ENTITLEMENT = { domain: 'com.apple.healthkit', code: 4, description: 'Missing com.apple.developer.healthkit entitlement.' };

interface Plan {
  readonly availability: () => ReturnType<HealthKit['availability']>;
  readonly permission?: Awaited<ReturnType<HealthKit['requestAuthorization']>>;
  readonly mass?: HealthKitRead<HealthKitBodyMass>;
  readonly steps?: HealthKitRead<HealthKitStepCount>;
}
const fakeHealthKit = (plan: Plan): HealthKit => ({
  availability: vi.fn(plan.availability),
  requestAuthorization: vi.fn(async () => plan.permission ?? 'unknown'),
  bodyMassToday: vi.fn(async () => plan.mass ?? { state: 'granted' as const, value: MASS }),
  stepCountToday: vi.fn(async () => plan.steps ?? { state: 'granted' as const, value: STEPS }),
  diagnostic: vi.fn(async () => ({ available: true, usageDescription: true, error: NO_ENTITLEMENT })),
});
const available = (): Promise<'available'> => Promise.resolve('available');
const folder = (plan: () => ShortcutFileRead[] | null): ShortcutFilesReader => ({ kind: 'folder', automatic: true, read: async () => plan() });
const picker = (): ShortcutFilesReader => ({ kind: 'picker', automatic: false, read: async () => null });

describe('PLUS-0324 lot A : Plus › Apple Santé (iPhone)', () => {
  let db: TestDb;
  let container: AppContainer;
  let files: MemoryFiles;

  const build = (platform: AppContainer['platform'] = { runtime: 'tauri', os: 'ios' }, notifications = createFakeNotificationScheduler()): AppContainer =>
    createAppContainer({
      clock: db.clock,
      hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }),
      data: db.data,
      platform,
      files,
      notifications,
      notificationClock: { nowMs: () => db.clock.nowMs(), zone: () => 'Europe/Paris' },
    });
  const mount = (healthKit: HealthKit, reader: ShortcutFilesReader = folder(() => null)) =>
    render(
      <AppContainerProvider container={container}>
        <AppleHealthScreen healthKit={healthKit} shortcutReader={reader} shortcutFallback={picker()} />
      </AppContainerProvider>,
    );
  const authorize = async () => fireEvent.click(await screen.findByRole('button', { name: tHealth('authorize') }));

  // Modules chargés à la demande par l'import de récupération (catalogue d'entraînement, notifications) : préchargés, hors du temps des assertions.
  beforeAll(async () => {
    await import('../training/content').then((m) => m.loadTrainingContent());
    await import('../notifications');
    await import('../../domain/health/bodyShortcutFiles');
  });

  beforeEach(async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    db = await openBaseDb(DEVICE, '2026-10-01T10:00:00.000Z');
    files = createMemoryFiles();
    container = build();
  });
  afterEach(async () => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    useNavigationStore.setState(INITIAL_NAVIGATION);
    await db.close();
  });

  describe('en-tête et autorisation', () => {
    it('plus.apple-sante.entete.ecran + verification : écran « Apple Santé », « Vérification de Santé… » tant que la disponibilité est inconnue', async () => {
      mount(fakeHealthKit({ availability: () => new Promise(() => undefined) }));
      expect(await screen.findByRole('heading', { level: 1, name: 'Apple Santé' })).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Apple Santé' })).toBeInTheDocument();
      expect(screen.getByText('Vérification de Santé…')).toBeInTheDocument();
    });

    it('plus.apple-sante.entete.erreur-disponibilite : disponibilité en erreur', async () => {
      mount(fakeHealthKit({ availability: () => Promise.resolve('error') }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        /^Impossible de joindre Santé\. Réessaie ; en attendant, saisis ton poids à la main dans Profil et poids\.$/,
      );
      expect(screen.queryByText(tHealth('checking'))).toBeNull();
    });

    it('plus.apple-sante.entete.bloque-sidestore : entitlement absent (compte Apple gratuit)', async () => {
      mount(fakeHealthKit({ availability: available, permission: 'error' }));
      await authorize();
      expect(
        await screen.findByText('Apple Santé n’est pas accessible avec une app installée par SideStore (compte Apple gratuit). Tes pesées passent par l’app Raccourcis : importe son fichier ci-dessous.'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: tHealth('authorize') })).toBeNull();
    });

    it('plus.apple-sante.entete.demande-note : demande terminée, lecture faite', async () => {
      mount(fakeHealthKit({ availability: available }));
      await authorize();
      expect(await screen.findByText('Demande terminée. iOS ne dit pas si la lecture est accordée : ce qui s’affiche ci-dessous vient de Santé, rien de plus.')).toBeInTheDocument();
    });
  });

  describe('lectures du jour', () => {
    it('plus.apple-sante.lectures.poids-titre, poids-valeur, poids-meta, pas-titre, pas-meta : lectures accordées', async () => {
      mount(fakeHealthKit({ availability: available }));
      await authorize();
      const weight = within(await screen.findByRole('region', { name: 'POIDS DU JOUR' }));
      expect(weight.getByRole('heading', { level: 2, name: 'POIDS DU JOUR' })).toBeInTheDocument();
      expect(weight.getByText(tHealth('weightValue', { kg: '82,4' }))).toHaveTextContent(/^82,4 kg$/);
      expect(weight.getByText(tHealth('weightMeta', { source: 'Balance de test', time: '07:48' }))).toHaveTextContent(/^Source : Balance de test · mesuré à 07:48$/);
      const steps = within(screen.getByRole('region', { name: 'PAS DU JOUR' }));
      expect(steps.getByRole('heading', { level: 2, name: 'PAS DU JOUR' })).toBeInTheDocument();
      expect(steps.getByText(tHealth('stepsMeta', { sources: 'iPhone de test', start: '00:00', end: '08:00' }))).toHaveTextContent(/^Source : iPhone de test · de 00:00 à 08:00$/);
      expect(screen.queryByText(tHealth('emptyNote'))).toBeNull();
    });

    it('plus.apple-sante.lectures.vide-note : résultat vide', async () => {
      mount(fakeHealthKit({ availability: available, mass: { state: 'empty' }, steps: { state: 'empty' } }));
      await authorize();
      expect(await screen.findByText('Santé n’a rien rendu. iOS ne dit pas si l’accès est refusé ou s’il n’y a simplement aucune donnée.')).toBeInTheDocument();
    });

    it('plus.apple-sante.lectures.lecture-refusee + lecture-indisponible : poids refusé, pas indisponibles', async () => {
      mount(fakeHealthKit({ availability: available, mass: { state: 'denied' }, steps: { state: 'unavailable' } }));
      await authorize();
      const weight = within(await screen.findByRole('region', { name: tHealth('sectionWeight') }));
      expect(weight.getByText('Santé a refusé cette lecture.')).toBeInTheDocument();
      const steps = within(screen.getByRole('region', { name: tHealth('sectionSteps') }));
      expect(steps.getByText('Cette lecture n’est pas disponible pour le moment.')).toBeInTheDocument();
    });
  });

  describe('import du raccourci « Spartiate — poids » (Santé bloqué)', () => {
    const blocked = async () => {
      await db.data.repos.settings.set('healthkit.entitlementMissing', true);
      mount(fakeHealthKit({ availability: available, permission: 'error' }));
      return within(await screen.findByRole('region', { name: 'Pesées depuis Raccourcis' }));
    };

    it('plus.apple-sante.raccourci-poids.titre + aide', async () => {
      const section = await blocked();
      expect(section.getByRole('heading', { level: 2, name: 'Pesées depuis Raccourcis' })).toBeInTheDocument();
      expect(
        section.getByText(
          'Le raccourci « Spartiate — poids » enregistre tes pesées de Santé dans un fichier (iCloud Drive › Spartiate › sante › poids.csv). Importe-le ici quand tu veux : une pesée par jour, la plus récente, sans toucher à tes saisies manuelles.',
        ),
      ).toBeInTheDocument();
    });

    it('plus.apple-sante.raccourci-poids.import-en-cours : sélection en attente', async () => {
      vi.spyOn(files, 'pickText').mockImplementation(() => new Promise(() => undefined));
      const section = await blocked();
      fireEvent.click(section.getByRole('button', { name: tHealth('shortcutImport') }));
      expect(await section.findByRole('button', { name: 'Import en cours…' })).toBeDisabled();
    });

    it('plus.apple-sante.raccourci-poids.echec : fichier illisible', async () => {
      files.failNextPick('unreadable');
      const section = await blocked();
      fireEvent.click(section.getByRole('button', { name: tHealth('shortcutImport') }));
      expect(await section.findByRole('alert')).toHaveTextContent(/^Le fichier n’a pas pu être lu\. Réessaie\.$/);
    });

    it('plus.apple-sante.raccourci-poids.resultat : deux pesées importées (shortcutDoneMany)', async () => {
      const today = new Date(db.clock.nowMs()).toISOString().slice(0, 10);
      const yesterday = new Date(db.clock.nowMs() - 86_400_000).toISOString().slice(0, 10);
      files.setPick({ name: 'poids.csv', text: `date;kg\n${yesterday}T06:10:00Z;81,9\n${today}T06:10:00Z;81,4\n` });
      const section = await blocked();
      fireEvent.click(section.getByRole('button', { name: tHealth('shortcutImport') }));
      expect(await section.findByRole('status')).toHaveTextContent(tHealth('shortcutDoneMany', { count: 2, rejected: '' }));
      expect(section.getByRole('status')).toHaveTextContent(/^2 pesées importées\.$/);
    });
  });

  describe('section « Récupération depuis Raccourcis »', () => {
    // Règle du sommeil déjà à jour : un lancement sans fichier importé ne recalcule rien (état courant d'une app installée).
    beforeEach(async () => {
      await db.data.repos.settings.set('recovery.sleepRulesVersion', SLEEP_RULES_VERSION);
    });
    const recSection = async () => within(await screen.findByRole('region', { name: tHealth('recTitle') }));
    const reads = (hrv: ShortcutFileRead): ShortcutFileRead[] => [hrv, { name: 'fc-repos.csv', state: 'absent' }, { name: 'sommeil.csv', state: 'absent' }, { name: 'pas.csv', state: 'absent' }];

    it('plus.apple-sante-recuperation.import.aide, type-hrv, type-fc, type-sommeil, type-pas, guide : iPhone installé', async () => {
      mount(fakeHealthKit({ availability: available }));
      const s = await recSection();
      expect(
        s.getByText(
          'Le raccourci « Spartiate — récupération » écrit hrv.csv, fc-repos.csv, sommeil.csv et pas.csv dans iCloud Drive › Spartiate › sante. Spartiate les lit seul à l’ouverture (au plus toutes les 30 minutes) et quand tu touches « Importer maintenant ». Aucune donnée n’est envoyée à un service tiers ; les résumés passent par ta synchro chiffrée.',
        ),
      ).toBeInTheDocument();
      expect(s.getByText('Variabilité cardiaque (hrv.csv)')).toBeInTheDocument();
      expect(s.getByText('FC au repos (fc-repos.csv)')).toBeInTheDocument();
      expect(s.getByText('Sommeil (sommeil.csv)')).toBeInTheDocument();
      expect(s.getByText('Pas (pas.csv)')).toBeInTheDocument();
      expect(s.getByText('Pas de raccourci ? Le guide « Santé par Raccourcis » est dans le dépôt de Spartiate : docs/guide-raccourcis-sante.md.')).toBeInTheDocument();
    });

    it('plus.apple-sante-recuperation.import.illisible : hrv.csv illisible', async () => {
      mount(fakeHealthKit({ availability: available }), folder(() => reads({ name: 'hrv.csv', state: 'unreadable' })));
      const s = await recSection();
      fireEvent.click(s.getByRole('button', { name: tHealth('recImportNow') }));
      expect(await s.findByText('Fichier illisible : rien n’a été lu pour ce type.')).toBeInTheDocument();
    });

    it('plus.apple-sante-recuperation.import.echec : écriture du type en échec', async () => {
      const real = await db.data.repos.recoverySamples();
      const failing = new Proxy(real, {
        get: (target, key, receiver) => {
          if (key === 'insertMany') return async () => Promise.reject(new Error('écriture refusée (test)'));
          const value: unknown = Reflect.get(target, key, receiver);
          return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
        },
      }) as RecoverySampleRepository;
      vi.spyOn(db.data.repos, 'recoverySamples').mockImplementation(async () => failing);
      mount(fakeHealthKit({ availability: available }), folder(() => reads({ name: 'hrv.csv', state: 'ok', text: '2026-10-01T03:12:00+01:00;48,5;ms\n' })));
      const s = await recSection();
      fireEvent.click(s.getByRole('button', { name: tHealth('recImportNow') }));
      await waitFor(() =>
        expect(s.getByText('Import impossible pour ce type. Réessaie ; le détail est dans le journal technique (Plus › Journaux sur le PC, Plus › APP › Journaux sur l’iPhone).')).toHaveAttribute('role', 'alert'),
      );
    });
  });

  describe('section « Corps et nutrition depuis Raccourcis »', () => {
    const bodySection = async () => within(await screen.findByRole('region', { name: tHealth('bodyTitle') }));

    it('plus.apple-sante-corps.import.aide, regle, guide : iPhone installé', async () => {
      mount(fakeHealthKit({ availability: available }));
      const s = await bodySection();
      expect(
        s.getByText(
          'Ta balance Renpho écrit dans Santé ; le raccourci « Spartiate — corps et nutrition » dépose dix fichiers dans iCloud Drive › Spartiate › sante : poids, masse grasse, masse maigre, tour de taille, taille, puis énergie, protéines, glucides, lipides et fibres du jour. Spartiate les lit seul à l’ouverture (au plus toutes les 30 minutes) et quand tu touches « Importer maintenant ». Aucune donnée n’est envoyée à un service tiers ; elles passent par ta synchro chiffrée.',
        ),
      ).toBeInTheDocument();
      expect(
        s.getByText(
          'Nutrition : si tu as saisi des repas dans le journal pour un jour, le journal fait foi et rien n’est importé pour ce jour. Sinon, une seule ligne « Renpho — total du jour » porte les totaux, mise à jour à chaque import ; elle est remplacée dès que tu saisis un repas ce jour-là. Une valeur ou une ligne supprimée par toi ne revient pas.',
        ),
      ).toBeInTheDocument();
      expect(s.getByText('Guide et réglages de chaque bloc : docs/guide-raccourcis-sante.md (partie C).')).toBeInTheDocument();
      expect(s.queryByText(tHealth('bodyNutritionTitle'))).toBeNull();
    });

    it('plus.apple-sante-corps.import.nutrition : après un import, ligne « Nutrition du jour »', async () => {
      const { BODY_FILE_NAMES } = await import('../../domain/health/bodyShortcutFiles');
      const bodyReads = (): ShortcutFileRead[] =>
        BODY_FILE_NAMES.map((name) => (name === 'energie.csv' ? { name, state: 'ok', text: '2026-10-01T08:00:00+02:00;2300;kcal\n' } : { name, state: 'absent' }) as ShortcutFileRead);
      mount(fakeHealthKit({ availability: available }), folder(bodyReads));
      const s = await bodySection();
      fireEvent.click(s.getByRole('button', { name: tHealth('bodyImportNow') }));
      expect(await s.findByText('Nutrition du jour')).toBeInTheDocument();
    });
  });

  describe('section « Sommeil et rappels »', () => {
    it('plus.apple-sante-notifications.section.intro, proposition, proposition-aide : heure proposée connue', async () => {
      await db.data.repos.settings.set('recovery.bedtimeProposal', { v: 1, day: '2026-10-01', time: '23:00' });
      mount(fakeHealthKit({ availability: available }));
      const s = within(await screen.findByRole('region', { name: tRn('title') }));
      expect(
        s.getByText('Spartiate peut te prévenir sur cet iPhone, avec un texte neutre : jamais un chiffre de ta récupération sur l’écran verrouillé. Tout est désactivé tant que tu ne l’actives pas.'),
      ).toBeInTheDocument();
      expect(s.getByText('Heure de coucher proposée')).toBeInTheDocument();
      expect(await s.findByText('23:00')).toBeInTheDocument();
      expect(
        s.getByText('Calculée avec ton besoin de sommeil de la nuit à venir et ton heure de lever habituelle (médiane des 14 derniers jours). Une proposition, pas une consigne.'),
      ).toBeInTheDocument();
    });

    const notifSection = async () => within(await screen.findByRole('region', { name: tRn('title') }));

    it('plus.apple-sante-notifications.section.proposition-inconnue, matin-aide, rappel-coucher-aide : aucune proposition stockée, aides des deux interrupteurs', async () => {
      mount(fakeHealthKit({ availability: available }));
      const s = await notifSection();
      expect(await s.findByText(tRn('proposalUnknown'))).toBeInTheDocument();
      expect(s.getByText(tRn('morningHint'))).toBeInTheDocument();
      expect(s.getByText(tRn('bedtimeHint'))).toBeInTheDocument();
    });

    it('plus.apple-sante-notifications.section.proposition-aucune : proposition calculée sans heure (moins de 7 nuits)', async () => {
      await db.data.repos.settings.set('recovery.bedtimeProposal', { v: 1, day: '2026-10-01', time: null });
      mount(fakeHealthKit({ availability: available }));
      const s = await notifSection();
      expect(await s.findByText(tRn('proposalNone'))).toBeInTheDocument();
    });

    it('plus.apple-sante-notifications.section.refusees : permission refusée au moment d’activer le rappel du matin', async () => {
      const scheduler = createFakeNotificationScheduler();
      scheduler.setPermission('denied');
      scheduler.setPermissionAnswer('denied');
      container = build({ runtime: 'tauri', os: 'ios' }, scheduler);
      mount(fakeHealthKit({ availability: available }));
      const s = await notifSection();
      fireEvent.click(await s.findByRole('switch', { name: tRn('morningLabel') }));
      expect(await s.findByText(tRn('permissionDenied'))).toBeInTheDocument();
    });

    it('plus.apple-sante-notifications.section.lecture-echec : lecture des préférences en échec', async () => {
      failingRecoveryService.on = true;
      try {
        mount(fakeHealthKit({ availability: available }));
        const s = await notifSection();
        expect(await s.findByText(tRn('loadError'))).toBeInTheDocument();
      } finally {
        failingRecoveryService.on = false;
      }
    });
  });

  describe('PC : sections de Raccourcis', () => {
    it('plus.apple-sante-notifications.section.pc-info, plus.apple-sante-corps.import.pc-seulement : sur PC, une phrase par section', async () => {
      container = build({ runtime: 'web', os: 'other' });
      mount(fakeHealthKit({ availability: available }));
      expect(await screen.findByText(tHealth('bodyPcOnly'))).toBeInTheDocument();
      expect(screen.getByText(tRn('pcInfo'))).toBeInTheDocument();
    });
  });

  describe('états ajoutés : import, pesée', () => {
    it('plus.apple-sante-recuperation.import.aide-choix : consigne du sélecteur de fichiers', async () => {
      mount(fakeHealthKit({ availability: available }));
      expect(await screen.findByText(tHealth('recPickHint'))).toBeInTheDocument();
    });

    it('plus.apple-sante-recuperation.import.inacheve : fichier sans saut de ligne final refusé', async () => {
      await db.data.repos.settings.set('recovery.sleepRulesVersion', SLEEP_RULES_VERSION);
      const unterminated: ShortcutFileRead[] = [{ name: 'hrv.csv', state: 'ok', text: '2026-10-01T03:12:00+01:00;48,5;ms' }, { name: 'fc-repos.csv', state: 'absent' }, { name: 'sommeil.csv', state: 'absent' }, { name: 'pas.csv', state: 'absent' }];
      mount(fakeHealthKit({ availability: available }), folder(() => unterminated));
      const s = within(await screen.findByRole('region', { name: tHealth('recTitle') }));
      fireEvent.click(s.getByRole('button', { name: tHealth('recImportNow') }));
      expect((await s.findAllByText(tHealth('recUnterminated')))[0]).toBeInTheDocument();
    });

    it('plus.apple-sante-corps.import.echec : import corps en échec, rien n’est écrit', async () => {
      const { BODY_FILE_NAMES } = await import('../../domain/health/bodyShortcutFiles');
      vi.spyOn(db.data, 'transaction').mockRejectedValue(new Error('écriture refusée (test)'));
      const reads = (): ShortcutFileRead[] => BODY_FILE_NAMES.map((name) => (name === 'energie.csv' ? { name, state: 'ok', text: '2026-10-01T08:00:00+02:00;2300;kcal\n' } : { name, state: 'absent' }) as ShortcutFileRead);
      mount(fakeHealthKit({ availability: available }), folder(reads));
      const s = within(await screen.findByRole('region', { name: tHealth('bodyTitle') }));
      fireEvent.click(s.getByRole('button', { name: tHealth('bodyImportNow') }));
      expect(await s.findByText(tHealth('bodyFailed'))).toBeInTheDocument();
    });

    it('plus.apple-sante-corps.import.dernier-echec : le dernier import (stocké) avait échoué', async () => {
      await db.data.repos.settings.set('healthBody.lastImport', { at: '2026-10-01T08:00:00.000Z', failed: true, files: [], nutrition: { created: 0, updated: 0, unchanged: 0, superseded: 0, skippedJournal: 0, skippedDeleted: 0, skippedNoEnergy: 0, skippedOld: 0, refused: 0 } });
      mount(fakeHealthKit({ availability: available }));
      const s = within(await screen.findByRole('region', { name: tHealth('bodyTitle') }));
      expect(await s.findByText(tHealth('bodyFailedLast'))).toHaveAttribute('role', 'alert');
    });

    it('plus.apple-sante.lectures.pesee-utilisee : « Utiliser cette pesée » enregistre la pesée', async () => {
      mount(fakeHealthKit({ availability: available }));
      await authorize();
      fireEvent.click(await screen.findByRole('button', { name: tHealth('useWeight') }));
      expect(await screen.findByText(tHealth('weightUsed'))).toHaveAttribute('role', 'status');
    });

    it('plus.apple-sante.lectures.pesee-echec : l’enregistrement de la pesée échoue', async () => {
      vi.spyOn(db.data.repos, 'bodyWeights').mockRejectedValue(new Error('écriture refusée (test)'));
      mount(fakeHealthKit({ availability: available }));
      await authorize();
      fireEvent.click(await screen.findByRole('button', { name: tHealth('useWeight') }));
      expect(await screen.findByText(tHealth('weightUsedFailed'))).toHaveAttribute('role', 'alert');
    });
  });
});
