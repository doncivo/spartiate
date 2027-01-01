import { compareHlc } from './hlc';
import type { SettingKey } from './model/settings';
import type { Hlc } from './types';

/**
 * RESET-01 (D-180 à D-186, décision d'Ali du 12/11) : « Repartir de zéro ». Règles pures : mot de confirmation, sort de chaque table et de
 * chaque réglage, horizon de remise à zéro. Aucune requête ici (dépôt `dataResetRepository`, moteur `src/sync/dataReset.ts`).
 *
 * Mécanisme (ADR 0011, avenant 36) : une remise à zéro est UNE ligne publiée de la table `data_reset`, dont le hlc est l'HORIZON `H`. Tout ce
 * qui a été écrit avant `H` (hlc du champ, ou base du champ, inférieur ou égal à `H`) est effacé sur chaque appareil qui apprend `H`, et n'est
 * plus jamais accepté ensuite (journal ancien, instantané ancien, appareil en retard, report d'époque). Ce qui est écrit après `H` circule
 * normalement.
 */

/** Table publiée qui porte les remises à zéro (migration 0016, `syncTables.ts`). Jamais effacée : elle EST l'horizon. */
export { DATA_RESET_TABLE } from './sync/syncTables';
/** Filtre d'application (`merge.ts`, module du départ lu par `apply.ts`). */
export { isBeforeReset } from './sync/merge';

/** Mot à taper pour confirmer (D-182) : un seul geste ne suffit jamais. */
export const RESET_CONFIRMATION_WORD = 'EFFACER';

/** Confirmation exacte : le mot en capitales, espaces autour tolérés ; « effacer », « EFFACE » ou vide sont refusés. */
export function isResetConfirmed(input: string): boolean {
  return input.trim() === RESET_CONFIRMATION_WORD;
}

export type ResetFate = 'wiped' | 'kept';

/**
 * Sort de CHAQUE table du schéma (D-181). Un test énumère les tables d'une base migrée et échoue si une table n'est pas classée ici : toute
 * table nouvelle doit être déclarée « effacée » ou « gardée » par le ticket qui la crée.
 * - effacées : toutes les données de l'utilisateur (publiées ou locales), conflits et comptes rendus de report (ils contiennent des valeurs) ;
 * - gardées : réglages (table `settings`, tri clé par clé ci-dessous), technique de synchro (appairage, curseurs, état ; leurs entrées sur les
 *   lignes effacées sont retirées avec elles), registre des migrations, et `data_reset` elle-même.
 */
export const RESET_TABLES: Readonly<Record<string, ResetFate>> = {
  // Publiées (catalogue de synchro).
  profile: 'wiped',
  body_weight: 'wiped',
  exercise: 'wiped',
  equipment_profile: 'wiped',
  routine: 'wiped',
  routine_day: 'wiped',
  routine_exercise: 'wiped',
  workout: 'wiped',
  workout_set: 'wiped',
  progression_profile: 'wiped',
  recommendation_decision: 'wiped',
  mesocycle: 'wiped',
  food: 'wiped',
  food_portion: 'wiped',
  meal_entry: 'wiped',
  nutrition_target: 'wiped',
  day_completeness: 'wiped',
  recipe: 'wiped',
  recipe_ingredient: 'wiped',
  recovery_day: 'wiped',
  muscle_recovery: 'wiped',
  recovery_factor: 'wiped',
  measurement: 'wiped',
  progress_photo: 'wiped',
  food_favorite: 'wiped',
  supplement: 'wiped', // I6-05 : compléments et prises de l'utilisateur.
  supplement_intake: 'wiped',
  cardio_session: 'wiped',
  // SYNC-0291 (D-466) : GARDÉE pour l'utilisateur (esprit de D-377). Mécanisme : effacée par l'horizon comme toute table publiée, puis les écartés
  // vivants de l'appareil qui efface sont réinsérés APRÈS l'horizon (`resetAllData`, src/sync/dataReset.ts) : protocole inchangé.
  exercise_exclusion: 'kept',
  injury: 'wiped', // SYNC-0291 (D-466) : donnée de santé, effacée partout.
  water_intake: 'wiped', // EAU-0330 (D-1026) : verres d'eau de l'utilisateur, effacés partout comme le journal alimentaire.
  exercise_video_link: 'wiped', // VIDEO-0340 (D-1195) : liens choisis par Ali, donnée de l'utilisateur (D-181) ; les liens proposés du contenu restent.
  // Locales.
  progress_photo_file: 'wiped',
  cardio_track: 'wiped',
  recovery_sample: 'wiped',
  recovery_import_state: 'wiped',
  conflict_log: 'wiped',
  epoch_carry_report: 'wiped',
  settings: 'kept',
  schema_migrations: 'kept',
  sync_guard: 'kept',
  sync_meta: 'kept',
  sync_state: 'kept',
  sync_outbox: 'kept',
  sync_field_clock: 'kept',
  sync_tombstone: 'kept',
  sync_unknown: 'kept',
  sync_parked: 'kept',
  data_reset: 'kept',
};

/** Tables locales effacées entièrement (aucune horloge : rien d'écrit « après » ne peut y être distingué sur un appareil qui reçoit `H`). */
export const RESET_LOCAL_TABLES = ['recovery_sample', 'recovery_import_state', 'conflict_log', 'epoch_carry_report'] as const;

/**
 * Sort de CHAQUE réglage (D-181) : gardés = réglages de l'appareil (apparence, notifications, raccourcis, identité, verrou, mises à jour) ;
 * effacés = état de l'onboarding, préférences et objectifs de nutrition, état de séance, profil de matériel actif (le profil embarqué par défaut
 * reprend sa place, comme au premier lancement), dernier import Santé et Renpho, photos masquées, favoris locaux hérités, recherches récentes.
 */
export const RESET_SETTINGS: Readonly<Record<SettingKey, ResetFate>> = {
  'tasks.carryOverUndone': 'kept',
  'today.hideRoutines': 'kept',
  'view.compact': 'kept',
  'search.recent': 'wiped',
  'spaces.filter': 'kept',
  'events.hideHolidays': 'kept',
  'spaces.defaultSpaceId': 'kept',
  'reminders.defaultOffsets': 'kept',
  'reminders.morningRecap': 'kept',
  'reminders.eveningRecap': 'kept',
  'general.firstWeekday': 'kept',
  'general.timeFormat': 'kept',
  'ui.theme': 'kept',
  'general.theme': 'kept',
  'holidays.countries': 'kept',
  'general.timeZone': 'kept',
  'onboarding.completed': 'wiped',
  'onboarding.draft': 'wiped',
  'onboarding.answers': 'wiped',
  'training.cycleWeeks': 'wiped',
  'sample.ids': 'wiped',
  'desktop.closeToTray': 'kept',
  'desktop.launchAtStartup': 'kept',
  'desktop.updater': 'kept',
  'shortcut.quickCapture': 'kept',
  'focus.lastDuration': 'kept',
  'device.id': 'kept',
  'notifications.ledger': 'kept',
  'notifications.status': 'kept',
  'notifications.actionQueue': 'wiped',
  'notifications.actionTrouble': 'wiped',
  'appleReminders.lists': 'kept',
  'appleReminders.create': 'kept',
  'appleReminders.lastPassAt': 'kept',
  'appleReminders.pending': 'kept',
  'security.appLock': 'kept',
  'notifications.signing': 'kept',
  'app.lastLaunchedVersion': 'kept',
  'calendars.orphanSecrets': 'kept',
  'timer.synthetic': 'wiped',
  'healthkit.entitlementMissing': 'kept',
  'training.activeEquipmentProfile': 'wiped',
  'training.restSeconds': 'kept',
  'training.routineUpdateAsk': 'wiped',
  'training.cycleSession': 'wiped',
  'training.redDay': 'wiped',
  'training.declaredFatigue': 'wiped',
  'training.excludedExercises': 'kept', // SESS-01b : reliquat de la reprise dans `exercise_exclusion` (SYNC-0291, D-465), gardé comme les écartés.
  'training.injuries': 'wiped', // BLESSURES : donnée de santé ; reliquat de la reprise dans `injury` (SYNC-0291, D-465).
  'nutrition.prefs': 'wiped',
  'nutrition.water': 'wiped', // EAU-0330 : cible et taille du verre, comme les préférences de nutrition.
  'nutrition.favorites': 'wiped',
  'nutrition.goalRateShared': 'wiped', // RECUP-0311 : marqueur de la reprise du rythme ; le profil effacé, la reprise n'a plus d'objet.
  'recovery.notificationPrefs': 'kept',
  'supplements.notificationPrefs': 'kept', // I6-05 : préférence de l'appareil (rappels), comme celles de la récupération.
  'recovery.bedtimeProposal': 'wiped',
  'recovery.sleepRulesVersion': 'wiped',
  'recovery.importTrouble': 'wiped', // AUDIT-0.34 (SF-4) : échec gardé du dernier import Raccourcis.
  'healthBody.lastImport': 'wiped',
  'bodyProgress.hiddenPhotos': 'wiped',
  // CORPS-0301d (D-760) : préférences de l'appareil (rythme et rappel des mesures), gardées comme celles des rappels de compléments.
  'bodyProgress.measurementRhythm': 'kept',
  'bodyProgress.measurementReminder': 'kept',
  // SUIVIS-029 : objectifs de suivi (pas, zone 2, FC max saisie) : effacés, comme les objectifs de nutrition.
  'today.prefs': 'wiped',
};

/** Clés de réglage effacées, dans l'ordre de déclaration. */
export function wipedSettingKeys(): readonly SettingKey[] {
  return (Object.keys(RESET_SETTINGS) as SettingKey[]).filter((key) => RESET_SETTINGS[key] === 'wiped');
}

/** Plus grand des deux horizons (null : aucun). Les hlc de largeur fixe se comparent comme des chaînes (ADR 0005). */
export function laterHorizon(a: Hlc | null, b: Hlc | null): Hlc | null {
  if (a === null) return b;
  if (b === null) return a;
  return b > a ? b : a;
}

/**
 * D-187 : une archive d'export datée (manifeste) avant ou à l'instant du dernier effacement fait sur cet appareil est refusée à l'import : elle
 * ramènerait, réhorodatées, des données d'avant la remise à zéro. Date illisible : refus (échec fermé). Aucun effacement : admise.
 */
export function isArchiveBeforeReset(manifestDate: string, resetAtMs: number | null): boolean {
  if (resetAtMs === null) return false;
  const at = Date.parse(manifestDate);
  return !Number.isFinite(at) || at <= resetAtMs;
}

export type ArchiveResetVerdict = 'ok' | 'before-reset' | 'unproven';

/**
 * FIX-EXPORT C-109 (complète D-187) : verdict d'une archive face à la remise à zéro de CET appareil. La date du manifeste ne suffit pas : un appareil
 * pas encore effacé exporte après l'effacement avec des données d'avant. L'archive ne porte ni hlc ni `created_at` par ligne (équivalence par hash,
 * D-57) : elle porte, dans son manifeste, l'horizon que l'appareil exportant avait appliqué.
 * - aucun effacement ici : `ok` ; date antérieure ou égale à l'effacement, ou illisible : `before-reset` ;
 * - effacement avec horizon ici : archive sans horizon (ancienne version, ou appareil jamais effacé) : `unproven` (refus prudent) ; horizon
 *   strictement antérieur au nôtre : `before-reset` ; égal ou plus récent : `ok`.
 */
export function archiveResetVerdict(input: {
  readonly manifestDate: string;
  readonly manifestHorizon: string | null;
  readonly localResetAtMs: number | null;
  readonly localHorizon: string | null;
}): ArchiveResetVerdict {
  if (isArchiveBeforeReset(input.manifestDate, input.localResetAtMs)) return 'before-reset';
  if (input.localHorizon === null) return 'ok';
  if (input.manifestHorizon === null) return 'unproven';
  return compareHlc(input.manifestHorizon as Hlc, input.localHorizon as Hlc) < 0 ? 'before-reset' : 'ok';
}

/** Comptes du journal `data-reset` : nombres seulement, jamais une valeur, un identifiant ni une date (D-186). */
export interface DataResetCounts {
  /** Lignes effacées (toutes tables). */
  readonly rows: number;
  /** Tables dont au moins une ligne a été effacée. */
  readonly tables: number;
  /** Réglages remis à leur valeur par défaut. */
  readonly settings: number;
}
