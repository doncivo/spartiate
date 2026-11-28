import { nowIso, systemClock, type Clock } from '../../domain/clock';
import { createHlcClock, createWriteStamper, type WriteStamper } from '../../domain/hlc';
import { newEntityId, uuidGenerator, type IdGenerator } from '../../domain/id';
import type { DeviceId } from '../../domain/types';
import type { SqlDriver } from '../../db/driver';
import { createBackupBeforeMigration, MigrationBackupError, type MigrationBackup } from '../../db/migrationBackup';
import { DbStepError, JournalModeError, describeError, errorName, type DbOpenStep } from '../../db/errorText';
import { latestVersion, migrate, SchemaNewerThanApp, type Migration, type MigrationPlan } from '../../db/migrator';
import { classifyLaunch, shouldRecordLaunch, type LaunchKind } from '../../domain/appUpdate';
import { publishedAppVersion, readAppVersion, type AppVersionRead } from '../../platform/appVersion';
import { migrationPlan } from '../../db/migrations/manifest';
import type { SyncCatalogue } from '../../domain/sync/syncTables';
import { createDataAccess, createStorage, reintegrateUnknownFields, unbaseOlderInventoryOnUpgrade, SYNC_STORAGE, type SyncStorage, type ReintegrationReport } from '../../db/repositories';
import { detectOs, detectRuntime, openDesktopPlatform, type DesktopPlatform } from '../../platform';
import { openBackupService, type BackupService } from '../../platform/backup';
import { openFileService, type FileService } from '../../platform/files';
import { createLedgerStore, openNotificationScheduler, systemNotificationClock, type NotificationClock, type NotificationScheduler } from '../../platform/notifications';
import { createSettingsLedger } from './settingsLedger';
import { createMigrationBackup, openDatabase } from '../../platform/database';
import { logFailure } from '../../platform/desktop/log';
import { openSyncPlatform } from '../../platform/sync';
import { openHaptics, type Haptics } from '../../platform/haptics';
import { openAuthenticator, type AppAuthenticator } from '../../platform/biometric';
import { openPrivacyShield, type PrivacyShield } from '../../platform/privacyShield';
import { openSigning, type SigningPlatform } from '../../platform/signing';
import { openSpeechRecognizer, setSpeechRecognizer, unavailableSpeech } from '../../platform/speech';
import { openSystemSettings, setSystemSettings } from '../../platform/systemSettings';
import type { SyncPlatform } from '../../platform/sync/types';
import { createSyncService } from '../../sync';
import { useAppStore, type DbFailure } from './appStore';
import { createAppContainer, type AppContainer } from './container';
import { startupTracker } from './startupSteps';

/**
 * Ouvre la base du runtime courant et applique les migrations. Appelé une fois au
 * démarrage ; l'état est publié dans le store (dbStatus).
 * Avant toute migration en attente sur une base existante, une sauvegarde est faite (D-03) ;
 * si elle échoue, rien n’est migré et dbStatus passe à « error » avec dbBackupFailed.
 */
export interface BootstrapDatabaseOptions {
  /** Catalogue de synchro (D-67) : I0 par défaut ; l'ancien catalogue seulement dans le banc de test. */
  readonly catalogue?: SyncCatalogue | undefined;
  readonly clock?: Clock | undefined;
  /** Port de sauvegarde avant migration ; celui de la plateforme par défaut (aucun en navigateur de dev). */
  readonly backup?: ((db: SqlDriver) => Promise<MigrationBackup | undefined>) | undefined;
  /** Migrations de l'app ; remplaçables en test seulement (version N+1 avec une migration de test, I-06). */
  readonly migrations?: readonly Migration[] | MigrationPlan | undefined;
  /** I-06 : version de l'app lue avant l'ouverture, jointe au diagnostic d'échec (null : illisible). */
  readonly appVersion?: string | null | undefined;
}

/** I-06 : nature de l'échec d'ouverture, pour l'écran d'échec (texte, actions). */
function failureKind(error: unknown, step: string): NonNullable<DbFailure['kind']> {
  if (error instanceof SchemaNewerThanApp) return 'schema-newer';
  if (error instanceof MigrationBackupError) return 'backup';
  return step === 'migration' ? 'migration' : 'other';
}

export async function bootstrapDatabase(
  open: () => Promise<SqlDriver> = openDatabase,
  options: BootstrapDatabaseOptions = {},
): Promise<SqlDriver | undefined> {
  const { setDbStatus } = useAppStore.getState();
  setDbStatus('loading');
  let db: SqlDriver | undefined;
  const list = options.migrations ?? migrationPlan;
  // 0.2.1 : étape en cours, mise à jour avant chaque appel (diagnostic affiché sous app.dbError).
  let step: DbOpenStep = 'load';
  let migration: number | undefined;
  // I-06 : dernière migration appliquée (lue, puis suivie migration par migration) et sauvegarde « Avant mise à jour » de ce démarrage.
  let schemaVersion: number | null = null;
  let updateBackup: { readonly name: string } | null = null;
  const { setDbProgress } = useAppStore.getState();
  setDbProgress({ step });
  startupTracker.begin('db.' + step);
  try {
    db = await open();
    step = 'backup';
    setDbProgress({ step });
    startupTracker.begin('db.' + step);
    const port = await (options.backup ?? createMigrationBackup)(db);
    await migrate(db, list, {
      beforeApply: createBackupBeforeMigration(
        port,
        options.clock,
        (backup) => {
          updateBackup = { name: backup.name };
        },
        () => logFailure('db', 'pre-migration-list-unreadable'),
      ),
      afterApply: (db) => unbaseAfterUpgrade(db).then(() => reintegrateAfterMigration(db, options.clock, options.catalogue)).then(() => undefined),
      onSchemaRead: ({ current }) => {
        schemaVersion = current;
      },
      onStep: (current) => {
        // L'étape suivante commence : la migration précédente est validée (chacune dans sa transaction).
        if (step === 'migration' && migration !== undefined) schemaVersion = migration;
        step = current.kind;
        migration = current.kind === 'migration' ? current.version : undefined;
        setDbProgress({ step, migration });
        startupTracker.begin('db.' + step + (migration === undefined ? '' : '.' + String(migration)));
      },
    });
    setDbProgress(null);
    // Prise de test des e2e (développement seulement, retirée d'un build) : SQL de départ posé AVANT le chargement (`globalThis.__ctSeedSql`),
    // appliqué sur la base neuve une fois migrée. Exemple : jours fériés désactivés par `openApp`, pour que la suite ne dépende pas du
    // calendrier réel (le 15 octobre 2026, fête de l'Évacuation en Tunisie, dix-huit tests d'état vide étaient rouges).
    if (import.meta.env.DEV) {
      const seed = (globalThis as { __ctSeedSql?: readonly string[] }).__ctSeedSql;
      if (seed) for (const sql of seed) await db.execute(sql, []);
    }
    // A-008 : échec fermé du pilote (annulation impossible à établir) : état durable visible, seule sortie sûre = redémarrer l'app.
    const opened = db;
    opened.onPoisoned?.((poisonError) => {
      const message = describeError(poisonError);
      logFailure('db', `connexion invalidée (${errorName(poisonError)})`);
      useAppStore.getState().setDbStatus('error', {
        detail: message,
        failure: { phase: 'start', step: 'connection-poisoned', errorName: errorName(poisonError), message, kind: 'connection-poisoned', ...(options.appVersion === undefined ? {} : { appVersion: options.appVersion }), schemaVersion, appSchemaVersion: latestVersion(list) },
      });
    });
    setDbStatus('ready');
    return db;
  } catch (error) {
    setDbProgress(null);
    const cause = error instanceof DbStepError ? error.cause : error;
    const journalMode = cause instanceof JournalModeError ? cause.mode : db ? await readJournalMode(db) : undefined;
    if (db) await db.close().catch(() => undefined);
    const failedStep = error instanceof DbStepError ? error.step : error instanceof MigrationBackupError ? 'backup' : step;
    const message = describeError(error);
    const kind = failureKind(error, failedStep);
    logFailure('db', `ouverture impossible (${failedStep}${migration === undefined ? '' : ` ${String(migration)}`}) : ${errorName(error)}: ${message}`);
    // I-04 / I-06 : ligne sans contenu (numéro et nom de l'erreur seulement).
    if (kind === 'migration') logFailure('db', `migration ${String(migration ?? '?')} impossible (${errorName(error)})`);
    if (kind === 'schema-newer') logFailure('db', `schema-newer ${String(schemaVersion ?? '?')} ${String(latestVersion(list))}`);
    setDbStatus('error', {
      detail: message,
      backupFailed: error instanceof MigrationBackupError,
      failure: {
        phase: 'open',
        step: failedStep,
        migration: failedStep === 'migration' ? migration : undefined,
        errorName: errorName(error),
        message,
        ...(journalMode === undefined ? {} : { journalMode }),
        kind,
        ...(options.appVersion === undefined ? {} : { appVersion: options.appVersion }),
        schemaVersion,
        appSchemaVersion: latestVersion(list),
        updateBackup: kind === 'schema-newer' ? null : updateBackup,
      },
    });
    return undefined;
  }
}

/** Mode de journal effectif pour le diagnostic (0.2.2) ; null si la lecture échoue (elle ne masque jamais l'erreur d'origine). */
async function readJournalMode(db: SqlDriver): Promise<string | null> {
  try {
    const rows = await db.select('PRAGMA journal_mode');
    const mode = rows[0]?.journal_mode;
    return typeof mode === 'string' ? mode : null;
  } catch {
    return null;
  }
}

/**
 * Y-07 critère 6 (décision D3) : à la fin de `migrate()`, à chaque démarrage, les champs de synchro gardés dans `sync_unknown` et devenus
 * connus (mise à jour de l'app) sont réintégrés sous garde. Un échec n'empêche jamais le démarrage : la page en cours est annulée (garde
 * comprise), les champs restent et sont retentés au démarrage suivant ; le journal ne porte que le nom de l'erreur, jamais une valeur.
 */
export async function reintegrateAfterMigration(db: SqlDriver, clock: Clock = systemClock, catalogue?: SyncCatalogue): Promise<ReintegrationReport | null> {
  try {
    return await reintegrateUnknownFields(db, {
      now: nowIso(clock),
      ...(catalogue ? { catalogue } : {}),
      onRowError: (name) => logFailure('sync', `réintégration d'une ligne impossible, elle reste pour le démarrage suivant (${name})`),
    });
  } catch (error) {
    logFailure('sync', `réintégration des champs inconnus impossible (${error instanceof Error ? error.name : 'erreur'})`);
    return null;
  }
}

/**
 * SYNC-0305 (D-816, B1 et B2) : base des écritures d'inventaire encore en file effacée à chaque démarrage tant que la republication du 25 n'est pas faite, avant
 * toute écriture de l'interface (`unbaseOlderInventoryOnUpgrade`). Un échec n'empêche jamais le démarrage : journalisé (nom de l'erreur
 * seulement) ; la republication du cycle (`republishAfterUpgrade`) refait la même chose pour les écritures datées d'avant la migration.
 */
async function unbaseAfterUpgrade(db: SqlDriver): Promise<void> {
  try {
    const rows = await unbaseOlderInventoryOnUpgrade(db);
    // Même forme que `defaultSyncLogger` : événement et nombre seulement.
    if (rows > 0) logFailure('sync', `older-inventory-unbased ${JSON.stringify({ rows, at: 'startup' })}`);
  } catch (error) {
    logFailure('sync', `base des écritures d'inventaire anciennes non effacée (${error instanceof Error ? error.name : 'erreur'})`);
  }
}

export interface BootstrapAppOptions {
  /** Catalogue de synchro et repositories, ensemble (D-67) : I0 par défaut ; l'ancien schéma seulement dans le banc de test. */
  readonly storage?: SyncStorage;
  readonly open?: () => Promise<SqlDriver>;
  readonly clock?: Clock;
  readonly ids?: IdGenerator;
  /** Intégration PC ; `openDesktopPlatform` par défaut (null hors Windows installé). */
  readonly desktop?: DesktopPlatform | null;
  /** Notifications locales (avis d'expiration de la signature) ; `openNotificationScheduler` par défaut (adaptateur réel sur l'iPhone installé, vide ailleurs). */
  readonly notifications?: NotificationScheduler;
  /** Instant et fuseau de la planification des rappels ; l'horloge du système par défaut. */
  readonly notificationClock?: NotificationClock;
  /** Enregistrement de fichiers (H-03) ; `openFileService` par défaut. */
  readonly files?: FileService;
  /** Sauvegardes locales (P-04) ; `openBackupService` par défaut. */
  readonly backups?: BackupService;
  /** Voir BootstrapDatabaseOptions.backup. */
  readonly backup?: BootstrapDatabaseOptions['backup'];
  /**
   * Plateforme de synchro (ADR 0011) ; `openSyncPlatform` par défaut (commandes Rust `sync_*` du lot Y1 dans l'app, mémoire dans le
   * navigateur de développement) ; null, ou une plateforme indisponible (iPhone jusqu'à l'ordre 5) : pas de synchro, aucun coût.
   */
  readonly syncPlatform?: SyncPlatform | null;
  /** Retour haptique (A-07) ; `openHaptics` par défaut. */
  readonly haptics?: Haptics;
  /** Face ID (I-03) ; `openAuthenticator` par défaut. */
  readonly authenticator?: AppAuthenticator;
  /** Cache de confidentialité natif (I-03) ; `openPrivacyShield` par défaut. */
  readonly privacyShield?: PrivacyShield;
  /** Expiration de la signature (I-02) ; `openSigning` par défaut. */
  readonly signing?: SigningPlatform;
  /** Version de l'app (I-06) ; `readAppVersion` par défaut (PC et iPhone). */
  readonly appVersion?: () => Promise<AppVersionRead>;
  /** Voir BootstrapDatabaseOptions.migrations (tests seulement). */
  readonly migrations?: readonly Migration[] | MigrationPlan;
}

/**
 * I-06 (ADR 0007 avenant I-06 point 6) : premier lancement d'une nouvelle version ? Lecture du réglage local `app.lastLaunchedVersion` ;
 * une lecture impossible compte comme une mise à jour (une replanification complète de plus, sans effet néfaste). Journal : numéros seuls.
 */
async function readLaunch(settings: { get(key: 'app.lastLaunchedVersion'): Promise<string | null> }, version: AppVersionRead, hadPreviousRun: boolean): Promise<{ kind: LaunchKind; previous: string | null }> {
  let previous: unknown;
  try {
    previous = await settings.get('app.lastLaunchedVersion');
  } catch {
    logFailure('app', 'launch-version-unreadable');
    previous = '';
  }
  const kind = classifyLaunch(previous, version.version, hadPreviousRun);
  const shown = typeof previous === 'string' && previous !== '' ? previous : '?';
  if (kind === 'updated') logFailure('app', `app-updated ${shown} ${version.version ?? '?'}`);
  if (kind === 'downgraded') logFailure('app', `app-downgraded ${shown} ${version.version ?? '?'}`);
  return { kind, previous: typeof previous === 'string' ? previous : null };
}

/** Tampon des lectures de démarrage : toute écriture à ce stade est une erreur de programmation. */
const readOnlyStamper: WriteStamper = {
  next: () => {
    throw new Error('Écriture impossible avant l’initialisation du générateur HLC');
  },
};

/**
 * Démarrage complet (ADR 0004, 0005) : base + migrations, identité de l'appareil,
 * graine HLC, accès aux données, conteneur. Renvoie undefined en cas d'échec
 * (dbStatus = 'error'). Appelé par App.tsx ; le conteneur est fourni par AppContainerProvider.
 */
/** Développement et e2e seulement : migrations de test ajoutées à la suite des vraies (I-06, mise à jour N vers N+1 simulée). */
const devExtraMigrations = (): readonly Migration[] | undefined => (import.meta.env.DEV ? (globalThis as { __ctExtraMigrations?: readonly Migration[] }).__ctExtraMigrations : undefined);

const withDevExtras = async (): Promise<readonly Migration[] | undefined> => {
  const extra = devExtraMigrations();
  return extra ? [...(await migrationPlan.load()), ...extra] : undefined;
};

export async function bootstrapApp(options: BootstrapAppOptions = {}): Promise<AppContainer | undefined> {
  // Prise de test des e2e (développement seulement, retirée d'un build) : simule une ouverture qui ne répond pas ou qui échoue.
  const devOpen = import.meta.env.DEV ? (globalThis as { __ctDbOpen?: () => Promise<SqlDriver> }).__ctDbOpen : undefined;
  // Démarrage en cours, posé SANS attendre : App.tsx ne lance `bootstrapApp` que si dbStatus vaut « idle », et le double appel de l'effet
  // (StrictMode, remontage) ne doit jamais créer deux apps (deux conteneurs, deux sauvegardes du jour, deux reports à minuit). La lecture
  // de la version ci-dessous est asynchrone : sans cette ligne, le second appel trouvait encore « idle » (régression I-06 vue en CI).
  useAppStore.getState().setDbStatus('loading');
  // I-06 : version lue AVANT l'ouverture (diagnostic d'échec, synchro, « À propos ») ; ne rejette jamais.
  startupTracker.begin('appVersion');
  const appVersion = await (options.appVersion ?? readAppVersion)();
  const driver = await bootstrapDatabase(options.open ?? devOpen, { clock: options.clock, backup: options.backup, migrations: options.migrations ?? (await withDevExtras()), catalogue: (options.storage ?? SYNC_STORAGE).catalogue, appVersion: appVersion.version });
  if (!driver) return undefined;
  const list = options.migrations ?? migrationPlan;
  // I5-01 (§ 9.1) : l'iPhone seul écrit les résumés de récupération ; le PC les lit (écriture locale écartée, événement fixe sans valeur).
  const storage = options.storage ?? createStorage(SYNC_STORAGE.catalogue, { recoveryWriter: detectOs() === 'ios', onIgnoredWrite: (event) => logFailure('recovery', event) });
  const factory = storage.repositories;
  const clock = options.clock ?? systemClock;
  const ids = options.ids ?? uuidGenerator;
  // 0.2.1 : étape en cours (module ou appel), posée avant chaque appel : diagnostic sous app.startError.
  let step = 'testHooks';
  const at = <T>(name: string, run: () => T): T => {
    step = name;
    startupTracker.begin(name);
    return run();
  };
  try {
    // Prises de test des e2e : chargées dynamiquement et seulement en développement (Vite retire la branche d'un build).
    if (import.meta.env.DEV) (await import('../../db/testHooks')).installDevTestHooks(driver);
    const boot = at('repositories', () => factory(driver, readOnlyStamper));
    const storedDeviceId = await at('settings.get(device.id)', () => boot.settings.get('device.id'));
    const deviceId = storedDeviceId ?? newEntityId<DeviceId>(ids);
    const seed = await at('syncMeta.maxHlc', () => boot.syncMeta.maxHlc());
    const hlc = at('createHlcClock', () => createHlcClock({ clock, deviceId, seed }));
    const data = at('createDataAccess', () => createDataAccess(driver, createWriteStamper(clock, hlc), factory));
    if (!storedDeviceId) await at('settings.set(device.id)', () => data.repos.settings.set('device.id', deviceId));
    const launch = await at('readLaunch', () => readLaunch(boot.settings, appVersion, storedDeviceId !== null));
    // ADR 0011 section 3.2 (audit M10) : la garde de la synchro est vide au démarrage, y compris après une restauration P-04 (qui relance
    // l'app). Une ligne trouvée (base copiée à chaud) est supprimée et journalisée.
    // DATA-0293 (BL-094, BL-031, BL-030) : échec FERMÉ. Une garde illisible n'est plus lue comme « zéro » : une garde orpheline rendrait muettes toutes les captures
    // (écritures jamais publiées) ; le démarrage échoue avec son étape, la base reste intacte et l'app propose les recours habituels.
    const strayGuards = await at('sync.assertGuardEmpty', () => data.repos.sync.assertGuardEmpty());
    if (strayGuards > 0) logFailure('sync', `garde trouvée au démarrage : ${String(strayGuards)}`);
    const notificationClock = options.notificationClock ?? systemNotificationClock;
    const runtime = at('detectRuntime', () => detectRuntime());
    const os = detectOs();
    const desktop = options.desktop === undefined ? await at('openDesktopPlatform', () => openDesktopPlatform()) : options.desktop;
    const opened = options.syncPlatform === undefined ? at('openSyncPlatform', () => openSyncPlatform(detectRuntime(), detectOs())) : options.syncPlatform;
    const syncPlatform = at('syncPlatform.available', () => opened?.available()) ? opened : null;
    // I-06 : même version sur PC et iPhone (fin du '0.0.0' de l'iPhone) ; illisible : 'unknown', jamais 0.0.0.
    const sync = syncPlatform
      ? at('createSyncService', () =>
          createSyncService({
            data,
            catalogue: storage.catalogue,
            platform: syncPlatform,
            hlc,
            clock,
            deviceId,
            devicePlatform: detectOs() === 'ios' ? 'ios' : 'windows',
            appVersion: publishedAppVersion(appVersion),
            sv: latestVersion(list) || 1,
          }),
        )
      : null;
    // CAP-IOS-01 : dictée de l'iPhone (plugin Speech), branchée SANS lire d'état ni demander d'autorisation (I-05 critère 6) ; PC et navigateur
    // gardent « indisponible » (Win + H).
    const speech = openSpeechRecognizer(runtime, os, { log: (code) => logFailure('capture', code) });
    if (speech !== unavailableSpeech) setSpeechRecognizer(speech);
    // Réglages iOS : module commun (dictée, caméra du scan), aucun appel au démarrage.
    const settings = openSystemSettings(runtime, os);
    if (settings) setSystemSettings(settings);
    const deps: Parameters<typeof createAppContainer>[0] = {
      clock,
      ids,
      hlc,
      data,
      catalogue: storage.catalogue,
      platform: { runtime: detectRuntime(), os: detectOs() },
      desktop,
      sync,
      syncPlatform,
      notificationClock,
      notifications: options.notifications ?? at('openNotificationScheduler', () => openNotificationScheduler(runtime, os, { ledger: createLedgerStore(createSettingsLedger(data.repos.settings)), clock: notificationClock, log: (code, counts) => logFailure('notifications', `${code} ${JSON.stringify(counts ?? {})}`) })),
      files: options.files ?? at('openFileService', () => openFileService(detectRuntime(), detectOs())),
      backups: options.backups ?? at('openBackupService', () => openBackupService(detectRuntime(), detectOs(), { db: driver })),
      haptics: options.haptics ?? at('openHaptics', () => openHaptics(runtime, os, { log: (code) => logFailure('haptics', code) })),
      authenticator: options.authenticator ?? at('openAuthenticator', () => openAuthenticator(runtime, os, { log: (code) => logFailure('security', code) })),
      privacyShield: options.privacyShield ?? at('openPrivacyShield', () => openPrivacyShield(runtime, os)),
      signing: options.signing ?? at('openSigning', () => openSigning(runtime, os)),
      appVersion,
      launch: launch.kind,
    };
    const container = at('createAppContainer', () => createAppContainer(deps));
    // I-06 : version mémorisée à la fin d'un démarrage réussi seulement (jamais si elle est illisible) ; un échec d'écriture ne bloque rien
    // (le lancement suivant compte encore comme une mise à jour : une replanification de plus).
    startupTracker.begin('settings.set(lastLaunchedVersion)');
    if (appVersion.ok && shouldRecordLaunch(launch.kind)) {
      await data.repos.settings.set('app.lastLaunchedVersion', appVersion.version).catch((error: unknown) => logFailure('app', `launch-version-unwritable (${errorName(error)})`));
    }
    return container;
  } catch (error) {
    publishStartFailure(step, error);
    return undefined;
  }
}

/**
 * 0.2.1 : échec du démarrage APRÈS l'ouverture de la base (message app.startError, plus « base de données ») ; l'étape est le module ou
 * l'appel en cours. Aussi appelé par App.tsx pour les étapes qui suivent `bootstrapApp` (espaces, apparence, verrou, report).
 */
export function publishStartFailure(step: string, error: unknown): void {
  const message = describeError(error);
  logFailure('startup', `démarrage impossible (${step}) : ${errorName(error)}: ${message}`);
  useAppStore.getState().setDbStatus('error', { detail: message, failure: { phase: 'start', step, errorName: errorName(error), message } });
}
