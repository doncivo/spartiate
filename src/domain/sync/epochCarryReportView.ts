/**
 * Y-TECH-05 : parties du compte rendu du report d'époque lues par l'écran, le bandeau et « J'ai vu » (blocs à la demande de l'interface) :
 * constantes, correspondance table → libellé et type, compteurs, copie de la notice. Module pur **sans import d'exécution** (types seulement) :
 * les règles de constitution (`epochCarryReport.ts`, qui importe l'analyse des horloges) restent hors de ces blocs, pour ne pas ajouter de
 * dépendance partagée au JavaScript de départ (plafond du bundle, règle d'Ali du 2026-10-18). `epochCarryReport.ts` les réexporte.
 */

import type { EpochCarryNotice } from './epochCarryNotice';
import type { EpochCarryReportBody } from './epochCarryReport';
import type { SyncTableName } from './syncTables';

/** Comptes rendus gardés : au-delà, les plus anciens **acquittés** sont supprimés ; un non acquitté ne l'est jamais. */
export const EPOCH_CARRY_REPORT_KEEP = 20;
/** Clé de `sync_meta` (locale) : le compte rendu d'un report n'a pas pu être enregistré (persistant : levé tant que « J'ai vu » ne l'a pas effacée, jamais effacé par le moteur ni par un compte rendu suivant). */
export const EPOCH_CARRY_REPORT_FAILED_META = 'epochCarryReportFailed';
/** Journal technique (code d'erreur seulement) : lecture du compte rendu (avertissement `carry-report`) impossible dans un cycle ; le cycle continue, l'avertissement est levé. */
export const EPOCH_CARRY_REPORT_READ_FAILED_EVENT = 'epoch-carry-report-read-failed';
/**
 * Correspondance unique table publiée → colonne de libellé (null : aucune, repli) et clé du type d'élément en français (`kind`, clé de
 * texte du catalogue i18n de l'écran : « Tâche », « Projet »… ; aucun texte ici, CLAUDE.md « textes dans src/i18n »). Un test échoue si
 * une table du catalogue de synchro manque.
 */
export const CARRY_REPORT_TABLES: { readonly [K in SyncTableName]: { readonly label: string | null; readonly kind: string } } = {
  space: { label: 'name', kind: 'space' },
  project: { label: 'name', kind: 'project' },
  recurrence: { label: null, kind: 'recurrence' },
  goal: { label: 'title', kind: 'goal' },
  task: { label: 'title', kind: 'task' },
  routine: { label: 'title', kind: 'routine' },
  routine_log: { label: null, kind: 'routineLog' },
  routine_pause: { label: null, kind: 'routinePause' },
  reminder: { label: null, kind: 'reminder' },
  event: { label: 'title', kind: 'event' },
  checklist: { label: 'title', kind: 'checklist' },
  checklist_item: { label: 'text', kind: 'checklistItem' },
  focus_session: { label: null, kind: 'focusSession' },
  calendar_account: { label: 'label', kind: 'calendarAccount' },
  holiday: { label: 'name', kind: 'holiday' },
  settings: { label: null, kind: 'settings' },
  profile: { label: null, kind: 'profile' },
  body_weight: { label: 'date', kind: 'bodyWeight' },
  // I1-01 : `routine` (ancien et nouveau schéma) partage son entrée ci-dessus (`title` de l'ancien schéma ; la routine d'entraînement a `name`,
  // son libellé retombe sur l'identifiant abrégé tant que cette table n'a pas deux entrées).
  exercise: { label: 'name_fr', kind: 'exercise' },
  equipment_profile: { label: 'name', kind: 'equipmentProfile' },
  routine_day: { label: 'name', kind: 'routineDay' },
  routine_exercise: { label: 'exercise_name', kind: 'routineExercise' },
  // I1-03 : séances closes et leurs séries.
  workout: { label: 'name', kind: 'workout' },
  workout_set: { label: 'exercise_name', kind: 'workoutSet' },
  // I2-01 : profil de progression et décisions (libellé : l'exercice, identifiant embarqué ou personnalisé).
  progression_profile: { label: 'exercise_id', kind: 'progressionProfile' },
  recommendation_decision: { label: 'exercise_id', kind: 'recommendationDecision' },
  // I3-02 : cycle d'entraînement (libellé : date de début).
  mesocycle: { label: 'start_date', kind: 'mesocycle' },
  // I4-02 : nutrition (libellés : nom de la fiche, de la portion ou de l'entrée ; la cible porte sa semaine).
  food: { label: 'name', kind: 'food' },
  food_portion: { label: 'label', kind: 'foodPortion' },
  meal_entry: { label: 'food_name', kind: 'mealEntry' },
  nutrition_target: { label: 'week_start', kind: 'nutritionTarget' },
  // I4-07 : journée déclarée (libellé : la date), recettes et ingrédients (libellé : le nom).
  day_completeness: { label: 'date', kind: 'dayCompleteness' },
  recipe: { label: 'name', kind: 'recipe' },
  recipe_ingredient: { label: 'name', kind: 'recipeIngredient' },
  // I5-01 : résumés de récupération (libellé : la date ; le muscle pour une ligne de muscle).
  recovery_day: { label: 'date', kind: 'recoveryDay' },
  muscle_recovery: { label: 'muscle_id', kind: 'muscleRecovery' },
  // I6-01 : journal de facteurs (libellé : la date).
  recovery_factor: { label: 'date', kind: 'recoveryFactor' },
  // I6-02 : mensurations et fiches de photos (libellé : la date).
  measurement: { label: 'date', kind: 'measurement' },
  progress_photo: { label: 'date', kind: 'progressPhoto' },
  // FIX-0181 : favori de la recherche d'aliments (libellé : la référence de l'aliment).
  food_favorite: { label: 'ref', kind: 'foodFavorite' },
  // RESET-01 : remise à zéro des données (aucun libellé : la ligne ne porte que son instant).
  data_reset: { label: null, kind: 'dataReset' },
  // I6-05 : complément (libellé : le nom) et prise (libellé : la date).
  supplement: { label: 'name', kind: 'supplement' },
  supplement_intake: { label: 'date', kind: 'supplementIntake' },
  // I6-06 : séance cardio (libellé : le début).
  cardio_session: { label: 'started_at', kind: 'cardioSession' },
  // SYNC-0291 : exercice écarté (libellé : l'identifiant de l'exercice).
  exercise_exclusion: { label: 'exercise_id', kind: 'exerciseExclusion' },
  // SYNC-0291 : gêne déclarée (aucun libellé : donnée de santé, ni muscle ni note au compte rendu).
  injury: { label: null, kind: 'injury' },
  // EAU-0330 : verre d'eau (libellé : le jour local).
  water_intake: { label: 'date', kind: 'waterIntake' },
  // VIDEO-0340 : lien vidéo choisi (libellé : l'identifiant de l'exercice).
  exercise_video_link: { label: 'exercise_id', kind: 'exerciseVideoLink' },
};

export const carryReportTableEntry = (table: string): { readonly label: string | null; readonly kind: string } | undefined =>
  Object.prototype.hasOwnProperty.call(CARRY_REPORT_TABLES, table) ? CARRY_REPORT_TABLES[table as SyncTableName] : undefined;

/** Identifiant abrégé du repli « (sans titre) » : 8 premiers caractères. */
export function shortRowId(rowId: string): string {
  return rowId.slice(0, 8);
}

/** Clé du type d'élément (« Tâche »…) ; table inconnue : `other`. */
export function carryReportKind(table: string): string {
  return carryReportTableEntry(table)?.kind ?? 'other';
}

/** Nombre total d'écritures reportées (champs, traces, tardives) : zéro, aucun bandeau (critère 8). */
export function carriedWrites(body: Pick<EpochCarryReportBody, 'authors'>): number {
  return body.authors.reduce((sum, a) => sum + a.fields + a.tombs + a.late, 0);
}

/** Lignes nommées (listes et débordement). */
export function namedCount(body: Omit<EpochCarryReportBody, 'authors'>): number {
  return body.restored.length + body.recreated.length + body.parentReplaced.length + body.overflow;
}

/** Lignes **rétablies** (supprimées chez soi, rendues vivantes), débordement compris : le seul nombre de « Éléments rétablis : {n} » (ADR 0011 §29 point 5). */
export function restoredCount(body: Pick<EpochCarryReportBody, 'restored' | 'overflowBy'>): number {
  return body.restored.length + body.overflowBy.restored;
}

/** Lignes recréées, débordement compris. */
export function recreatedCount(body: Pick<EpochCarryReportBody, 'recreated' | 'overflowBy'>): number {
  return body.recreated.length + body.overflowBy.recreated;
}

/** Lignes rattachées ou mises de côté (parent remplacé), débordement compris. */
export function parentReplacedCount(body: Pick<EpochCarryReportBody, 'parentReplaced' | 'overflowBy'>): number {
  return body.parentReplaced.length + body.overflowBy.parentReplaced;
}

/**
 * « J'ai vu » d'un compte rendu (phase 2) : quand plus aucun compte rendu non acquitté ne nomme de ligne rattachée, la notice perd ses
 * lignes **rattachées** (`carry-reattached` disparaît) ; les lignes mises de côté restent (`carry-held` dure tant qu'elles attendent :
 * Y-FIX-04 critère 13 b). Null si elle ne nomme plus rien.
 */
export function noticeAfterAcknowledge(notice: EpochCarryNotice | null, unacknowledged: readonly Pick<EpochCarryReportBody, 'parentReplaced'>[]): EpochCarryNotice | null {
  if (!notice) return null;
  if (unacknowledged.some((r) => r.parentReplaced.some((item) => item.kind === 'reattached'))) return notice;
  return notice.held.length === 0 ? null : { ...notice, reattached: [], overflow: 0 };
}
