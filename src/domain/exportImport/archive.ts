/**
 * Export / import de Spartiate (SPA-005, D-57) : format de l'archive, forme canonique de `data.json`, validation complète avant écriture.
 * Pur : aucune lecture de base, aucun fichier. L'export est une sauvegarde de contenu, distincte du filtre de publication de la synchro.
 *
 * Contenu : `profile`, `body_weight` (lignes non supprimées), la liste blanche de `settings` (`EXPORT_SETTING_KEYS`) et, depuis la 0.2.3,
 * les tables d'entraînement (`TRAINING_EXPORT_TABLES`, séances closes seulement). Exclus :
 * identité d'appareil, clés, bookmarks, tables `sync_*`, `conflict_log`, `epoch_carry_report`, journaux, `hlc`, `device_id`, `updated_at`.
 */

import { SETTINGS_DEFINITIONS } from '../model/settings';
import {
  PROFILE_ID,
  WEIGHT_MAX_KG,
  validateProfile,
  weightId,
  type BodyGoal,
  type Experience,
  type Sex,
  type Units,
  type WeightSource,
} from '../bodyProfile';
import type { ThemeChoice } from '../model/settings';
import { isPhotoFileName, isStoredMeasurementKind, isStoredMeasurementValue } from '../bodyProgress/measurements';
import { toFavorite } from '../nutrition/favorites';
import { waterEntryOk } from '../nutrition/water';
import { exclusionId, isExclusionExerciseId, videoLinkId } from '../../domain/sync/naturalIds';
import { normalizeVideoLink } from '../training/videoLink';
import { injuryFromColumns } from '../training/injuries';
import { toCardioKind, validateCardioSession, type CardioSessionInput } from '../cardio/session';
import { parseSupplementTimes, validateSupplementDraft } from '../nutrition/supplements';
import { isId, isIsoDateTime, isLocalDate, isLocalTime } from '../types';
import { SYNC_CATALOGUE, type SyncTable } from '../../domain/sync/syncTables';
import { sha256Hex } from './sha256';
import { RECIPE_COOKED_WEIGHT_MAX_G, RECIPE_INGREDIENT_GRAMS_MAX, RECIPE_INGREDIENT_NAME_MAX, RECIPE_NAME_MAX, RECIPE_SERVINGS_MAX } from '../nutrition/recipeTypes';
import { buildZip, readZip, ZipError, type ZipEntry } from './zip';
import { compactEngineConfigs, expandEngineConfigs, referencedConfigs } from './engineConfigs';
import { todayLocal } from '../clock';


export const EXPORT_APP = 'spartiate';
/** Version de schéma écrite au manifeste et maximale acceptée à l'import : celle de la dernière migration (vérifiée par un test). */
export const EXPORT_SV = 31;
/** Réglages exportés (D-57 : unités, jour de check-in, thème). Les unités sont dans `profile` ; le jour de check-in n'existe pas encore (nutrition). */
export const EXPORT_SETTING_KEYS = ['ui.theme'] as const;
export type ExportSettingKey = (typeof EXPORT_SETTING_KEYS)[number];
const THEMES: readonly ThemeChoice[] = ['system', 'light', 'dark'];
/** Thème par défaut : lu dans le registre des réglages (SPA-009 l'a fait passer de « system » à « dark »), jamais recopié ici. */
export const DEFAULT_THEME: ThemeChoice = SETTINGS_DEFINITIONS['ui.theme'].defaultValue;

export interface ExportProfile {
  readonly id: typeof PROFILE_ID;
  readonly sex: Sex | null;
  readonly birthYear: number | null;
  readonly heightCm: number | null;
  readonly goal: BodyGoal | null;
  readonly experience: Experience | null;
  readonly units: Units | null;
  /** RECUP-0311 (schéma 26) : rythme de l'objectif (kg par semaine) ; absent d'une archive plus ancienne (`undefined` : la valeur actuelle est gardée, jamais effacée). */
  readonly goalRateKg?: number | null;
}

export interface ExportWeight {
  readonly id: string;
  readonly date: string;
  readonly kg: number;
  readonly source: WeightSource;
  readonly timezone: string;
  readonly healthUuid: string | null;
  readonly measuredAt: string | null;
}

/**
 * Tables d'entraînement exportées (0.2.3, point 4) : exercices personnalisés, profils de matériel, routines, séances CLOSES et leurs
 * séries, dans l'ordre du catalogue (parents d'abord). Les colonnes sont celles publiées par la synchro, sans `created_at` ni
 * `deleted_at` ; la validation est celle du catalogue (type et longueur). Une séance ouverte n'est jamais exportée (D-27). I2-01 (0.3.1) :
 * profil de progression et décisions d'Ali, difficulté des séries. I3-02 (schéma 7) : cycles d'entraînement. I4-02 (schéma 8) : fiches alimentaires, portions, journal et cibles de nutrition (valeurs inconnues conservées nulles). I4-07 (schéma 9) : journée déclarée, recettes et ingrédients (une archive plus ancienne, sans ces clés, n'en supprime jamais, même en « remplacer »).
 * I5-01 (schéma 10) : RÉSUMÉS de récupération (`recovery_day`, `muscle_recovery`) ; les échantillons importés (`recovery_sample`) et l'état
 * d'import (`recovery_import_state`) ne sont jamais exportés : ils se relisent depuis les fichiers Raccourcis. FIX-0181 (schéma 15) : favoris de la
 * recherche d'aliments (`food_favorite`), écrits par les deux appareils ; l'ancien réglage local `nutrition.favorites` n'a jamais été exporté. I6-05 (schéma 17) : compléments et prises (`supplement`, `supplement_intake`), écrits par les deux appareils. SYNC-0291 (schéma 21) : exercices écartés (`exercise_exclusion`) et gênes (`injury`) ; les anciens réglages locaux `training.excludedExercises` et `training.injuries` n'ont jamais été exportés.
 */
/** I6-06 : une ligne de séance cardio respecte-t-elle les bornes du domaine (le début n'est jamais refusé comme futur à l'import) ? */
function cardioRowOk(v: Readonly<Record<string, unknown>>): boolean {
  const kind = v['kind'];
  if (typeof kind !== 'string' || !/^[a-z]{1,32}$/.test(kind) || typeof v['notes'] !== 'string') return false;
  const distance = v['distance_m'];
  const avgHr = v['avg_hr'];
  const input: CardioSessionInput = {
    kind: toCardioKind(kind),
    startedAt: String(v['started_at']),
    durationSec: Number(v['duration_sec']),
    distanceM: distance === null ? null : Number(distance),
    avgHr: avgHr === null ? null : Number(avgHr),
    rpe: Number(v['rpe']),
    notes: v['notes'],
    source: v['source'] as CardioSessionInput['source'],
  };
  return validateCardioSession(input, '9999-12-31T23:59:59.999Z').length === 0;
}

export const TRAINING_EXPORT_TABLES = ['exercise', 'equipment_profile', 'routine', 'routine_day', 'routine_exercise', 'workout', 'workout_set', 'progression_profile', 'recommendation_decision', 'mesocycle', 'food', 'food_portion', 'meal_entry', 'nutrition_target', 'day_completeness', 'recipe', 'recipe_ingredient', 'recovery_day', 'muscle_recovery', 'recovery_factor', 'measurement', 'progress_photo', 'food_favorite', 'supplement', 'supplement_intake', 'cardio_session', 'exercise_exclusion', 'injury', 'water_intake', 'exercise_video_link'] as const;
/**
 * Colonnes ajoutées après la première version exportée de leur table : absentes d'une archive plus ancienne (0.3.0 : `workout_set` sans
 * `difficulty` ; schéma 12 : sans `circuit_id` ni `circuit_rest_sec` ; schéma 13 : `routine_exercise` sans ces deux colonnes, I6-03b), lues comme nulles et notées `absent` (FIX-0171 : la valeur locale d'une
 * ligne existante est gardée à l'import). Toute autre colonne manquante reste refusée.
 */
// PROG-01 (schéma 19) : `mesocycle` sans `next_weeks` ni `ramp_up`, `nutrition_target` sans cible de repos (archive sv 18).
const LATER_COLUMNS: Readonly<Partial<Record<string, readonly string[]>>> = {
  // DATA-0293 (schéma 23) : `workout_set` sans distance, série ajoutée ni valeur d'avant correction, `progression_profile` sans surcharges (archives sv 22 et avant).
  // MYO-0340 (schéma 30, D-1170) : `workout_set` sans technique ni côtés (archives sv 29 et avant) : lus nuls (séries normales, un seul chiffre).
  workout_set: ['difficulty', 'circuit_id', 'circuit_rest_sec', 'distance_m', 'added', 'corrected_from', 'technique', 'technique_parent_id', 'side_left', 'side_right'],
  // MAX-0340 (schéma 31, D-1245, D-1248, D-1250) : refus du cycle, séance marquée, repère du 1RM (archives sv 30 et avant) : lus nuls.
  progression_profile: ['config_overrides', 'max_effort_1rm_kg', 'max_effort_workout_id'],
  // SESS-0302 (schéma 24, D-658) : `workout` sans pause en cours ni cumul (archives sv 23 et avant) ; cumul nul, lu 0 par le domaine.
  workout: ['paused_at', 'paused_ms', 'max_effort', 'max_effort_exercises'],
  // EQUIP-0302 (schéma 25, D-674) : `equipment_profile` sans poids du gilet (archives sv 24 et avant) : lu nul (non renseigné).
  equipment_profile: ['vest_kg'],
  routine_exercise: ['circuit_id', 'circuit_rest_sec'],
  mesocycle: ['next_weeks', 'ramp_up', 'max_effort_ignored_block'],
  nutrition_target: ['rest_kcal', 'rest_carb_g', 'training_days'],
  // PROG-04 (schéma 20) : `routine_day` sans `weekday` (archives sv 18 et 19).
  routine_day: ['weekday'],
};
export type TrainingTable = (typeof TRAINING_EXPORT_TABLES)[number];
/**
 * Clés propres à l'archive, hors catalogue de synchro (REV-01 constat 3) : `decided_at` = instant de création de la décision de cible
 * (`created_at`), la seule trace de leur ordre sans migration (l'ordre causal est le HLC, réattribué à l'import). Facultative à la lecture
 * (archive plus ancienne : lue comme nulle) ; toujours écrite à l'export.
 */
export const ARCHIVE_EXTRA_COLUMNS: Readonly<Partial<Record<TrainingTable, readonly string[]>>> = { nutrition_target: ['decided_at'] };
/**
 * Version de schéma à partir de laquelle une table existe dans une archive (I4-07) : une archive plus ancienne, sans ses clés, n'a pas vu ces
 * tables ; l'importer en « remplacer » ne doit donc jamais en supprimer les lignes locales. Une archive récente sans ligne de la table, elle,
 * dit que la table est vide : « remplacer » la vide.
 */
export const TABLE_SINCE_SV: Readonly<Partial<Record<TrainingTable, number>>> = {
  progression_profile: 6,
  recommendation_decision: 6,
  mesocycle: 7,
  food: 8,
  food_portion: 8,
  meal_entry: 8,
  nutrition_target: 8,
  day_completeness: 9,
  recipe: 9,
  recipe_ingredient: 9,
  recovery_day: 10,
  muscle_recovery: 10,
  recovery_factor: 11,
  measurement: 12,
  progress_photo: 12,
  food_favorite: 15,
  supplement: 17,
  supplement_intake: 17,
  cardio_session: 18,
  // SYNC-0291 (D-467) : exercices écartés publiés au schéma 21 ; une archive 0.29.0 (sv 20) ne les a jamais vus.
  exercise_exclusion: 21,
  injury: 21,
  // EAU-0330 (D-1026) : verres d'eau publiés au schéma 28 ; une archive 0.32.x (sv 27) ne les a jamais vus.
  water_intake: 28,
  // VIDEO-0340 (D-1195) : liens vidéo choisis publiés au schéma 29 ; une archive 0.33.x (sv 28) ne les a jamais vus.
  exercise_video_link: 29,
};

/**
 * Tables écrites par l'iPhone seul (I5-01, § 9.1) : sur un appareil lecteur (PC), la lecture locale les marque `readOnlyTables` et l'import ne
 * les écrit ni ne les supprime (elles lui reviennent de l'iPhone par la synchro).
 */
export const IPHONE_WRITTEN_TABLES = ['recovery_day', 'muscle_recovery'] as const satisfies readonly TrainingTable[];
export type TrainingValue = string | number | null;

export interface TrainingRow {
  readonly id: string;
  /** Colonnes publiées hors `created_at` / `deleted_at`, nom SQL → valeur stockée. */
  readonly values: Readonly<Record<string, TrainingValue>>;
  /**
   * FIX-0171 (constat 1, D-120) : colonnes ABSENTES de la ligne d'une archive LUE (schéma plus ancien que la colonne, `LATER_COLUMNS`) ; leur valeur
   * dans `values` est nulle par défaut, mais ce n'est pas une donnée : le plan garde la valeur locale d'une ligne existante. Une valeur nulle
   * PRÉSENTE dans l'archive est un effacement explicite, appliqué. Hors de la forme canonique ; jamais rempli par une lecture de la base.
   */
  readonly absent?: readonly string[];
}

export type TrainingExport = Readonly<Partial<Record<TrainingTable, readonly TrainingRow[]>>>;

export interface ExportData {
  readonly profile: ExportProfile | null;
  readonly weights: readonly ExportWeight[];
  readonly settings: { readonly 'ui.theme'?: ThemeChoice };
  /** Absent ou vide : archive sans données d'entraînement (archives antérieures à la 0.2.3 comprises). */
  readonly training?: TrainingExport;
  /** Version de schéma du manifeste d'une archive LUE (absente d'une lecture de la base) : voir `TABLE_SINCE_SV`. Hors de la forme canonique. */
  readonly archiveSv?: number;
  /**
   * Lecture de la base d'un appareil LECTEUR seulement (I5-01) : tables que cet appareil n'écrit jamais (`IPHONE_WRITTEN_TABLES` sur le PC) ;
   * le plan d'import n'y écrit ni n'y supprime rien. Hors de la forme canonique, jamais lu d'une archive.
   */
  readonly readOnlyTables?: readonly TrainingTable[];
}

/** Table du catalogue d'une table exportée (toujours présente : vérifié par un test). */
export function trainingTable(name: TrainingTable): SyncTable {
  const t = SYNC_CATALOGUE.table(name);
  if (!t) throw new Error(`table d'export inconnue du catalogue : ${name}`);
  return t;
}

/** Colonnes exportées d'une table d'entraînement : colonnes publiées sans `created_at` ni `deleted_at`. */
export function trainingColumns(name: TrainingTable): string[] {
  return trainingTable(name)
    .columns.map((c) => c.name)
    .filter((n) => n !== 'created_at' && n !== 'deleted_at');
}

/** Lignes d'une table dans l'archive (vide si absente). */
export const trainingRows = (data: ExportData, name: TrainingTable): readonly TrainingRow[] => data.training?.[name] ?? [];

export interface Manifest {
  readonly app: string;
  readonly sv: number;
  readonly date: string;
  readonly sha256: string;
  /**
   * FIX-EXPORT C-109 : horizon de remise à zéro (hlc) déjà appliqué par l'appareil qui exporte, écrit seulement s'il en a un (clé `reset_horizon`).
   * Absent d'une archive des versions précédentes. Sert au refus d'une archive faite par un appareil pas encore effacé (`archiveResetVerdict`).
   */
  readonly resetHorizon?: string;
}

export type ArchiveErrorCode = 'not-zip' | 'corrupt' | 'missing-file' | 'bad-manifest' | 'wrong-app' | 'future-version' | 'hash-mismatch' | 'invalid-data';

export class ArchiveError extends Error {
  override readonly name = 'ArchiveError';
  readonly code: ArchiveErrorCode;
  /** DA-5 : table de la donnée refusée (`invalid-data`), jamais sa valeur ; null si le refus ne vient pas d'une ligne. */
  readonly table: string | null;
  constructor(code: ArchiveErrorCode, table: string | null = null) {
    super(`archive d'export : ${code}${table === null ? '' : ` (${table})`}`);
    this.code = code;
    this.table = table;
  }
}

/** DA-5 : un refus levé par `read` porte la table lue. */
function readingTable<T>(table: string, read: () => T): T {
  try {
    return read();
  } catch (e) {
    throw e instanceof ArchiveError && e.table === null ? new ArchiveError(e.code, table) : e;
  }
}

// --- forme canonique -------------------------------------------------------------------------------------------------------------

export const byId = (a: { readonly id: string }, b: { readonly id: string }): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** JSON canonique : clés triées, aucun espace, lignes triées par identifiant. Mêmes données → mêmes octets. */
export function canonicalDataJson(data: ExportData): string {
  const weights = [...data.weights].sort(byId).map((x) => ({
    date: x.date,
    health_uuid: x.healthUuid,
    id: x.id,
    kg: x.kg,
    measured_at: x.measuredAt,
    source: x.source,
    timezone: x.timezone,
  }));
  const p = data.profile;
  const profile = p
    ? { birth_year: p.birthYear, experience: p.experience, goal: p.goal, ...(p.goalRateKg === undefined ? {} : { goal_rate_kg: p.goalRateKg }), height_cm: p.heightCm, id: p.id, sex: p.sex, units: p.units }
    : null;
  const settings: Record<string, ThemeChoice> = {};
  for (const key of EXPORT_SETTING_KEYS) {
    const value = data.settings[key];
    // Le thème par défaut (`DEFAULT_THEME`) est absent de la forme canonique (un réglage jamais touché et un réglage remis au défaut exportent pareil).
    if (value !== undefined && value !== DEFAULT_THEME) settings[key] = value;
  }
  const training: Record<string, Record<string, TrainingValue>[]> = {};
  let engineConfigs: string[] = [];
  for (const name of TRAINING_EXPORT_TABLES) {
    const rows = [...trainingRows(data, name)].sort(byId);
    if (rows.length === 0) continue;
    const columns = [...trainingColumns(name), ...(ARCHIVE_EXTRA_COLUMNS[name] ?? []), 'id'].sort();
    const list = rows.map((r) => Object.fromEntries(columns.map((col) => [col, col === 'id' ? r.id : (r.values[col] ?? null)])));
    if (name === 'recommendation_decision') {
      // DATA-0311 (D-913) : la configuration du moteur, recopiée dans chaque prescription, n'est écrite qu'une fois (`engine_configs`).
      const compacted = compactEngineConfigs(list.map((r) => (typeof r['prescription'] === 'string' ? r['prescription'] : '')));
      engineConfigs = compacted.configs;
      if (engineConfigs.length > 0) list.forEach((r, i) => typeof r['prescription'] === 'string' && (r['prescription'] = compacted.values[i] ?? ''));
    }
    training[name] = list;
  }
  // Sans données d'entraînement, la clé est absente : mêmes octets qu'une archive 0.2.2 (équivalence et hash inchangés) ; `engine_configs` seulement s'il y a une configuration à partager.
  if (Object.keys(training).length === 0) return JSON.stringify({ body_weight: weights, profile, settings });
  return engineConfigs.length === 0 ? JSON.stringify({ body_weight: weights, profile, settings, training }) : JSON.stringify({ body_weight: weights, engine_configs: engineConfigs, profile, settings, training });
}

const isObjectText = (text: string): boolean => {
  try {
    const v: unknown = JSON.parse(text);
    return typeof v === 'object' && v !== null && !Array.isArray(v);
  } catch {
    return false;
  }
};

/**
 * DATA-0311 : restaure les prescriptions d'une archive qui partage la configuration du moteur (`engine_configs`) ; sans cette clé (archive des versions
 * précédentes) rien ne change. Table mal formée, référence inconnue ou entrée jamais référencée : archive refusée.
 */
/**
 * Bornes de la restauration (relecture indépendante de DATA-0311) : une entrée de `engine_configs` et une prescription restaurée ne dépassent pas 64 Kio (borne
 * des colonnes `json` du catalogue, `JSON_TEXT` de syncTables.ts) ; le total restauré ne dépasse pas 128 Mio (environ trois fois le plafond de lecture de 48 Mio et vingt-cinq fois ce que
 * 24 mois d'usage restaurent (4 160 décisions, environ 5 Mio) ; une archive qui répète une grande entrée des milliers de fois est refusée avant toute allocation).
 */
const CONFIG_TEXT_MAX = 64 * 1024;
const RESTORED_TOTAL_MAX = 128 * 1024 * 1024;
const CONFIG_KEY_LENGTH = '"activeConfig":'.length;

function expandSharedConfigs(raw: Record<string, unknown>): void {
  const shared = raw['engine_configs'];
  const training = raw['training'] as Record<string, unknown> | undefined;
  const list = training?.['recommendation_decision'];
  if (shared === undefined) {
    // Référence sans table : archive tronquée, refusée (jamais une prescription sans sa configuration).
    if (Array.isArray(list) && list.some((item) => typeof item === 'object' && item !== null && referencedConfigs(String((item as Record<string, unknown>)['prescription'])) !== null)) throw new ArchiveError('invalid-data');
    return;
  }
  if (!Array.isArray(shared) || shared.length === 0 || !shared.every((c) => typeof c === 'string' && c.length <= CONFIG_TEXT_MAX && isObjectText(c)) || !Array.isArray(list)) throw new ArchiveError('invalid-data');
  const used = new Set<number>();
  let restoredTotal = 0;
  for (const item of list as unknown[]) {
    if (typeof item !== 'object' || item === null) continue;
    const entry = item as Record<string, unknown>;
    if (typeof entry['prescription'] !== 'string') continue;
    const ref = referencedConfigs(entry['prescription']);
    if (ref !== null) {
      used.add(ref);
      // Longueur restaurée calculée AVANT de construire la chaîne : jamais d'allocation au-delà des bornes.
      const config = (shared as string[])[ref];
      if (config === undefined) throw new ArchiveError('invalid-data');
      const restored = entry['prescription'].length - `"activeConfig":"$cfg:${String(ref)}"`.length + CONFIG_KEY_LENGTH + config.length;
      restoredTotal += restored;
      if (restored > CONFIG_TEXT_MAX || restoredTotal > RESTORED_TOTAL_MAX) throw new ArchiveError('invalid-data');
    }
    try {
      entry['prescription'] = expandEngineConfigs([entry['prescription']], shared as string[])[0];
    } catch {
      throw new ArchiveError('invalid-data');
    }
  }
  if (used.size !== shared.length) throw new ArchiveError('invalid-data');
}

/** Forme stricte d'un hlc (copie de `isStrictHlc`, `domain/sync` n'étant pas importable ici) : 15 chiffres, compteur hexadécimal, UUID v4 d'appareil. */
const isHlcText = (v: unknown): v is string => typeof v === 'string' && /^\d{15}-[0-9a-f]{4}-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

/** Hash de l'équivalence métier : SHA-256 du `data.json` canonique (sans hlc, device_id, updated_at). */
export function canonicalHash(data: ExportData): Promise<string> {
  return Promise.resolve(sha256Hex(encode(canonicalDataJson(data))));
}

export function weightCsv(weights: readonly ExportWeight[]): string {
  const lines = ['date;kg;source;fuseau;health_uuid;mesure_a'];
  for (const x of [...weights].sort(byId)) lines.push([x.date, String(x.kg), x.source, x.timezone, x.healthUuid ?? '', x.measuredAt ?? ''].join(';'));
  return `${lines.join('\n')}\n`;
}

/** Manifeste d'une archive : `reset_horizon` (clé de fichier) seulement si l'appareil a appliqué une remise à zéro. */
export function manifestJson(manifest: Manifest): string {
  const { resetHorizon, ...rest } = manifest;
  return JSON.stringify(resetHorizon === undefined ? rest : { ...rest, reset_horizon: resetHorizon });
}

/**
 * DATA-0305 (C-127, D-837) : nom du fichier d'export, daté du jour civil LOCAL (fuseau de l'appareil) de l'instant d'export, comme l'aperçu
 * de l'import ; le manifeste garde l'instant UTC exact. Instant illisible : ses dix premiers caractères (jamais d'exception à l'export).
 */
export function exportArchiveFileName(kind: 'simple' | 'full', iso: string): string {
  const ms = Date.parse(iso);
  const day = Number.isNaN(ms) ? iso.slice(0, 10) : todayLocal({ nowMs: () => ms });
  return `spartiate-export-${kind === 'full' ? 'complet-' : ''}${day}.zip`;
}

export function buildExportArchive(
  data: ExportData,
  options: { readonly date: string; readonly sv: number; readonly resetHorizon?: string | null },
): Promise<{ bytes: Uint8Array; fileName: string; dataSha256: string }> {
  const dataBytes = encode(canonicalDataJson(data));
  const dataSha256 = sha256Hex(dataBytes);
  const manifest: Manifest = { app: EXPORT_APP, sv: options.sv, date: options.date, sha256: dataSha256, ...(options.resetHorizon ? { resetHorizon: options.resetHorizon } : {}) };
  const entries: ZipEntry[] = [
    { name: 'data.json', data: dataBytes },
    { name: 'manifest.json', data: encode(manifestJson(manifest)) },
    { name: 'weight.csv', data: encode(weightCsv(data.weights)) },
  ];
  return Promise.resolve({ bytes: buildZip(entries), fileName: exportArchiveFileName('simple', options.date), dataSha256 });
}

// --- lecture et validation -------------------------------------------------------------------------------------------------------

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const exactKeys = (o: Record<string, unknown>, keys: readonly string[]): boolean => {
  const own = Object.keys(o);
  return own.length === keys.length && keys.every((k) => k in o);
};
const nullableString = (v: unknown): v is string | null => v === null || typeof v === 'string';
const nullableNumber = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isFinite(v));

function parseProfile(raw: unknown, currentYear: number): ExportProfile | null {
  if (raw === null) return null;
  const base = ['birth_year', 'experience', 'goal', 'height_cm', 'id', 'sex', 'units'];
  // RECUP-0311 : `goal_rate_kg` facultatif (archives du schéma 26 ; absent avant).
  if (!isObject(raw) || !(exactKeys(raw, base) || exactKeys(raw, [...base, 'goal_rate_kg']))) throw new ArchiveError('invalid-data');
  const goalRate = raw['goal_rate_kg'];
  if (goalRate !== undefined && !nullableNumber(goalRate)) throw new ArchiveError('invalid-data');
  const { birth_year, experience, goal, height_cm, id, sex, units } = raw;
  if (id !== PROFILE_ID || !nullableNumber(birth_year) || !nullableNumber(height_cm) || !nullableString(sex) || !nullableString(goal) || !nullableString(experience) || !nullableString(units)) {
    throw new ArchiveError('invalid-data');
  }
  const profile: ExportProfile = { id: PROFILE_ID, sex: sex as Sex | null, birthYear: birth_year, heightCm: height_cm, goal: goal as BodyGoal | null, experience: experience as Experience | null, units: units as Units | null, ...(goalRate === undefined ? {} : { goalRateKg: goalRate }) };
  const issues = validateProfile({ sex: profile.sex, birthYear: profile.birthYear, heightCm: profile.heightCm, goal: profile.goal, experience: profile.experience, units: profile.units, ...(profile.goalRateKg === undefined ? {} : { goalRateKg: profile.goalRateKg }) }, currentYear);
  if (issues.length > 0) throw new ArchiveError('invalid-data');
  return profile;
}

function parseWeights(raw: unknown): ExportWeight[] {
  if (!Array.isArray(raw)) throw new ArchiveError('invalid-data');
  const seen = new Set<string>();
  return raw.map((item): ExportWeight => {
    if (!isObject(item) || !exactKeys(item, ['date', 'health_uuid', 'id', 'kg', 'measured_at', 'source', 'timezone'])) throw new ArchiveError('invalid-data');
    const { date, health_uuid, id, kg, measured_at, source, timezone } = item;
    if (typeof date !== 'string' || !isLocalDate(date) || typeof id !== 'string' || (source !== 'manual' && source !== 'health')) throw new ArchiveError('invalid-data');
    if (id !== weightId(date, source) || seen.has(id)) throw new ArchiveError('invalid-data');
    if (typeof kg !== 'number' || !Number.isFinite(kg) || kg <= 0 || kg > WEIGHT_MAX_KG) throw new ArchiveError('invalid-data');
    if (typeof timezone !== 'string' || timezone.length === 0 || timezone.length > 64 || !nullableString(health_uuid) || (health_uuid !== null && health_uuid.length > 128) || !nullableString(measured_at)) throw new ArchiveError('invalid-data');
    if (measured_at !== null && !isIsoDateTime(measured_at)) throw new ArchiveError('invalid-data');
    if (source === 'manual' ? health_uuid !== null || measured_at !== null : health_uuid === null || measured_at === null || measured_at.length === 0) throw new ArchiveError('invalid-data');
    seen.add(id);
    return { id, date, kg, source, timezone, healthUuid: health_uuid, measuredAt: measured_at };
  });
}

function parseSettings(raw: unknown): ExportData['settings'] {
  if (!isObject(raw)) throw new ArchiveError('invalid-data');
  const out: { 'ui.theme'?: ThemeChoice } = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key !== 'ui.theme' || typeof value !== 'string' || !THEMES.includes(value as ThemeChoice)) throw new ArchiveError('invalid-data');
    if (value !== DEFAULT_THEME) out['ui.theme'] = value as ThemeChoice;
  }
  return out;
}

const numberIn = (v: TrainingValue | undefined, min: number, max: number, minOpen = false): boolean => typeof v === 'number' && Number.isFinite(v) && (minOpen ? v > min : v >= min) && v <= max;
const nullableIn = (v: TrainingValue | undefined, min: number, max: number): boolean => v === null || numberIn(v, min, max);
const textLength = (v: TrainingValue | undefined, min: number, max: number): boolean => typeof v === 'string' && v.length >= min && v.length <= max;

const nullableIntIn = (v: TrainingValue | undefined, min: number, max: number): boolean => v === null || (Number.isInteger(v) && numberIn(v, min, max));
const intIn = (v: TrainingValue | undefined, min: number, max: number): boolean => Number.isInteger(v) && numberIn(v, min, max);
const nullablePositive = (v: TrainingValue | undefined, max: number): boolean => v === null || numberIn(v, 0, max, true);
const jsonArray = (v: TrainingValue | undefined): boolean => {
  if (typeof v !== 'string') return false;
  try {
    return Array.isArray(JSON.parse(v));
  } catch {
    return false;
  }
};

/** I6-02 : bornes des CHECK de la migration 0012 et des bornes par genre (cm) du domaine ; genre inconnu refusé (une archive de schéma 12 n'en porte pas). */
function measurementBoundsOk(id: string, v: Readonly<Record<string, TrainingValue>>): boolean {
  const kind = v['kind'];
  const value = v['value'];
  return typeof kind === 'string' && isStoredMeasurementKind(kind) && typeof value === 'number' && isStoredMeasurementValue(kind, value) && id === `measurement|${String(v['date'])}|${kind}`;
}

/** I6-01 : bornes des CHECK de la migration 0011 (identifiant naturel, huit codes textuels au plus, « rien de particulier » = tableau vide). */
function recoveryFactorBoundsOk(id: string, v: Readonly<Record<string, TrainingValue>>): boolean {
  const none = v['none'];
  if (id !== `recovery_factor|${String(v['date'])}` || (none !== 0 && none !== 1) || typeof v['factors'] !== 'string') return false;
  let list: unknown;
  try {
    list = JSON.parse(v['factors']);
  } catch {
    return false;
  }
  return Array.isArray(list) && list.length <= 8 && list.every((code) => typeof code === 'string') && (none === 0 || list.length === 0);
}

/** I5-01 : bornes des CHECK de la migration 0010 pour un résumé du jour. */
function recoveryDayBoundsOk(id: string, v: Readonly<Record<string, TrainingValue>>): boolean {
  const zoneFrom = v['target_zone_from'];
  const zoneTo = v['target_zone_to'];
  return (
    id === `recovery|${String(v['date'])}` &&
    nullableIntIn(v['recovery'], 0, 100) &&
    (v['recovery'] === null) === (v['abstain_reason'] !== null) &&
    numberIn(v['exertion'], 0, 1000) &&
    numberIn(v['exertion_prev_day'], 0, 1000) &&
    nullableIn(v['sleep_minutes'], 0, 1440) &&
    numberIn(v['sleep_need_minutes'], 0, 1440, true) &&
    nullableIntIn(v['sleep_score'], 0, 100) &&
    nullableIn(v['bedtime_sigma_minutes'], 0, 1440) &&
    nullableIn(zoneFrom, 0, 1000) &&
    nullableIn(zoneTo, 0, 1000) &&
    (zoneFrom === null) === (zoneTo === null) &&
    (zoneFrom === null || (zoneFrom as number) <= (zoneTo as number)) &&
    nullablePositive(v['hrv_ms'], 1000) &&
    nullablePositive(v['resting_hr'], 300) &&
    intIn(v['learning_nights'], 0, 365) &&
    jsonArray(v['contributors']) &&
    jsonArray(v['explanation_keys']) &&
    intIn(v['engine_version'], 1, Number.MAX_SAFE_INTEGER)
  );
}

/** Bornes propres aux tables de recettes, de journée déclarée (CHECK de la migration 0009) et de récupération (0010) ; les autres tables : catalogue seul. */
function rowBoundsOk(table: TrainingTable, id: string, v: Readonly<Record<string, TrainingValue>>): boolean {
  switch (table) {
    case 'equipment_profile':
      // EQUIP-0302 : CHECK de la migration 0025 (poids du gilet nul ou ]0, 60] kg).
      return nullablePositive(v['vest_kg'], 60);
    case 'workout':
      // SESS-0302 : CHECK de la migration 0024 (cumul des pauses nul ou entier >= 0).
      // MAX-0340 : CHECK de la migration 0031 (séance marquée : nulle, 0 ou 1 ; exercices prévus : nuls ou 1 à 4 096 caractères, D-1435).
      return nullableIntIn(v['paused_ms'], 0, Number.MAX_SAFE_INTEGER) && nullableIntIn(v['max_effort'], 0, 1) && (v['max_effort_exercises'] === null || v['max_effort_exercises'] === undefined || textLength(v['max_effort_exercises'], 1, 4096));
    case 'mesocycle':
      // MAX-0340 : CHECK de la migration 0031 (bloc refusé : nul ou entier de 0 à 10 000).
      return nullableIntIn(v['max_effort_ignored_block'], 0, 10000);
    case 'progression_profile':
      // MAX-0340 : CHECK de la migration 0031 (repère nul ou ]0, 1000] kg ; séance de 1 à 128 caractères).
      return nullablePositive(v['max_effort_1rm_kg'], 1000) && (v['max_effort_workout_id'] === null || v['max_effort_workout_id'] === undefined || textLength(v['max_effort_workout_id'], 1, 128));
    case 'day_completeness':
      return id === `day|${String(v['date'])}`;
    case 'recipe':
      return textLength(v['name'], 1, RECIPE_NAME_MAX) && Number.isInteger(v['servings']) && numberIn(v['servings'], 1, RECIPE_SERVINGS_MAX) && (v['cooked_weight_g'] === null || numberIn(v['cooked_weight_g'], 0, RECIPE_COOKED_WEIGHT_MAX_G, true));
    case 'recipe_ingredient':
      return (
        Number.isInteger(v['position']) &&
        numberIn(v['position'], 0, Number.MAX_SAFE_INTEGER) &&
        textLength(v['name'], 1, RECIPE_INGREDIENT_NAME_MAX) &&
        (v['food_ref'] === null || textLength(v['food_ref'], 1, 128)) &&
        numberIn(v['grams'], 0, RECIPE_INGREDIENT_GRAMS_MAX, true) &&
        nullableIn(v['kcal_100g'], 0, 900) &&
        ['protein_100g', 'fat_100g', 'carb_100g', 'fiber_100g'].every((c) => nullableIn(v[c], 0, 100))
      );
    case 'recovery_day':
      return recoveryDayBoundsOk(id, v);
    case 'recovery_factor':
      return recoveryFactorBoundsOk(id, v);
    case 'measurement':
      return measurementBoundsOk(id, v);
    case 'workout_set': {
      // MYO-0340 : CHECK de la migration 0030 (mini-série seulement avec une technique ; côtés entiers >= 1, les deux ou aucun).
      const left = v['side_left'] ?? null;
      const right = v['side_right'] ?? null;
      const sidesOk = (left === null) === (right === null) && (left === null || (Number.isInteger(left) && Number.isInteger(right) && (left as number) >= 1 && (right as number) >= 1));
      if (!sidesOk || ((v['technique_parent_id'] ?? null) !== null && (v['technique'] ?? null) === null)) return false;
      return (v['circuit_id'] === null || textLength(v['circuit_id'], 1, 64)) && (v['circuit_rest_sec'] === null || (Number.isInteger(v['circuit_rest_sec']) && numberIn(v['circuit_rest_sec'], 0, 3600)));
    }
    case 'routine_exercise':
      // CHECK des migrations 0013 (séries) et 0014 (lignes de routine, I6-03b) : identifiant de groupe de 1 à 64 caractères, repos de 0 à 3 600 s.
      return (v['circuit_id'] === null || textLength(v['circuit_id'], 1, 64)) && (v['circuit_rest_sec'] === null || (Number.isInteger(v['circuit_rest_sec']) && numberIn(v['circuit_rest_sec'], 0, 3600)));
    case 'supplement': {
      // I6-05 (D-210) : mêmes règles que la saisie (`validateSupplementDraft`), heures lues comme la colonne `times`.
      const times = typeof v['times'] === 'string' ? parseSupplementTimes(v['times']) : null;
      const dose = v['dose'];
      return (
        times !== null &&
        typeof v['name'] === 'string' &&
        (dose === null || typeof dose === 'number') &&
        (v['unit'] === null || typeof v['unit'] === 'string') &&
        typeof v['days'] === 'number' &&
        (v['active'] === 0 || v['active'] === 1) &&
        validateSupplementDraft({ name: v['name'], dose, unit: v['unit'] as string | null, times, days: v['days'], active: v['active'] === 1 }).ok &&
        v['name'] === v['name'].trim() &&
        JSON.stringify(times) === v['times']
      );
    }
    case 'supplement_intake':
      // Même forme que l'identifiant naturel de la synchro (`intake|<UUID>|<date>|<HH:mm>`), vérifiée ici avec les types du domaine.
      return typeof v['supplement_id'] === 'string' && isId(v['supplement_id']) && typeof v['date'] === 'string' && isLocalDate(v['date']) && typeof v['moment'] === 'string' && isLocalTime(v['moment']) && id === `intake|${v['supplement_id']}|${v['date']}|${v['moment']}`;
    case 'injury':
      // SYNC-0291 (D-464) : identifiant UUID et lecture STRICTE du domaine (aucun motif ni réponse écarté, aucune cible vide).
      return isId(id) && injuryFromColumns(id, v, true) !== null;
    case 'water_intake':
      // EAU-0330 : identifiant UUID, CHECK de la migration 0028 (jour, heure HH:mm, 1 à 5 000 ml entiers ; bornes du domaine).
      return isId(id) && typeof v['date'] === 'string' && isLocalDate(v['date']) && typeof v['time'] === 'string' && isLocalTime(v['time']) && typeof v['ml'] === 'number' && waterEntryOk(v['ml']);
    case 'exercise_video_link':
      // VIDEO-0340 (D-1195, D-1196) : identifiant naturel video|<exercice> (CHECK de la 0029) et adresse https telle que le domaine la retient.
      return typeof v['exercise_id'] === 'string' && isExclusionExerciseId(v['exercise_id']) && id === videoLinkId(v['exercise_id']) && typeof v['url'] === 'string' && normalizeVideoLink(v['url']) === v['url'];
    case 'exercise_exclusion':
      // SYNC-0291 (D-463) : CHECK de la migration 0021 (identifiant naturel exclusion|<exercice>, sans « | »).
      return typeof v['exercise_id'] === 'string' && isExclusionExerciseId(v['exercise_id']) && id === exclusionId(v['exercise_id']);
    case 'food_favorite':
      // FIX-0181 (D-171) : CHECK de la migration 0015 (identifiant naturel) et cohérence provenance / référence du domaine (`toFavorite`).
      return id === `favorite|${String(v['ref'])}` && toFavorite(v['source'], v['ref']) !== null;
    case 'cardio_session':
      // I6-06 (D-221) : bornes du domaine (= CHECK de la migration 0018) ; l'instant courant n'est pas connu ici : seul « futur » n'est pas contrôlé.
      return cardioRowOk(v);
    case 'progress_photo':
      return typeof v['file_name'] === 'string' && isPhotoFileName(v['file_name']);
    case 'muscle_recovery':
      return (
        id === `muscle|${String(v['date'])}|${String(v['muscle_id'])}` &&
        textLength(v['muscle_id'], 1, 64) &&
        textLength(v['muscle_group'], 1, 64) &&
        intIn(v['percent'], 0, 100) &&
        numberIn(v['hours'], 0, 1000, true)
      );
    default:
      return true;
  }
}

/**
 * Données d'entraînement de l'archive : tables connues seulement, lignes uniques, colonnes exactes, valeurs conformes au catalogue,
 * et chaque ligne enfant rattachée à un parent présent dans l'archive (une archive est toujours produite entière).
 */
function parseTraining(raw: unknown): TrainingExport {
  if (!isObject(raw)) throw new ArchiveError('invalid-data');
  const out: Partial<Record<TrainingTable, TrainingRow[]>> = {};
  const idsByTable = new Map<string, Set<string>>();
  for (const key of Object.keys(raw)) if (!(TRAINING_EXPORT_TABLES as readonly string[]).includes(key)) throw new ArchiveError('invalid-data');
  for (const name of TRAINING_EXPORT_TABLES) {
    const list = raw[name];
    if (list === undefined) continue;
    if (!Array.isArray(list)) throw new ArchiveError('invalid-data');
    const t = trainingTable(name);
    const columns = trainingColumns(name);
    const seen = new Set<string>();
    const rows = readingTable(name, () => list.map((item): TrainingRow => {
      if (!isObject(item)) throw new ArchiveError('invalid-data');
      const later = (LATER_COLUMNS[name] ?? []).filter((col) => !Object.prototype.hasOwnProperty.call(item, col));
      const extras = ARCHIVE_EXTRA_COLUMNS[name] ?? [];
      const presentExtras = extras.filter((col) => Object.prototype.hasOwnProperty.call(item, col));
      if (!exactKeys(item, [...columns.filter((col) => !later.includes(col)), ...presentExtras, 'id'])) throw new ArchiveError('invalid-data');
      const id = item['id'];
      if (!SYNC_CATALOGUE.isValidRowId(t, id) || seen.has(id)) throw new ArchiveError('invalid-data');
      const values: Record<string, TrainingValue> = {};
      for (const col of t.columns) {
        if (!columns.includes(col.name)) continue;
        const value = later.includes(col.name) ? null : item[col.name];
        if (!SYNC_CATALOGUE.isValidValue(col, value)) throw new ArchiveError('invalid-data');
        values[col.name] = value as TrainingValue;
      }
      for (const col of extras) {
        const value = presentExtras.includes(col) ? item[col] : null;
        if (value !== null && !(typeof value === 'string' && isIsoDateTime(value))) throw new ArchiveError('invalid-data');
        values[col] = value;
      }
      // Bornes des CHECK des migrations 0009 et 0010 : une valeur hors bornes est refusée à l'aperçu, jamais par un échec SQL à l'application (I4-07).
      if (!rowBoundsOk(name, id, values)) throw new ArchiveError('invalid-data');
      for (const parent of t.parents) {
        const parentId = values[parent.column];
        if (parentId !== null && !idsByTable.get(parent.table)?.has(String(parentId))) throw new ArchiveError('invalid-data');
      }
      seen.add(id);
      return later.length > 0 ? { id, values, absent: later } : { id, values };
    }));
    // REV-01 constat 1 (D-57) : une séance ouverte (ended_at nul) est une donnée de la sauvegarde ; elle n'est jamais publiée avant sa clôture (D-27).
    idsByTable.set(name, seen);
    out[name] = rows;
  }
  return out;
}

export interface ParsedArchive {
  readonly manifest: Manifest;
  readonly data: ExportData;
  /** SHA-256 des octets archivés de `data.json` (celui du manifeste). */
  readonly dataSha256: string;
}

/**
 * Valide toute l'archive (zip, présence des fichiers, manifeste, application, version de schéma, hash, valeurs, identités) et rend les
 * données. Aucune écriture : un refus laisse la base intacte. `currentSv` : version de schéma de cette app (un `sv` supérieur est refusé).
 */
/**
 * Limites de lecture d'une archive (D-104) : l'export complet (I6-03) ajoute `contenu.json` et un CSV par table (28 fichiers) à `data.json` et au
 * manifeste ; seuls ces deux-là sont lus à l'import, les autres sont ignorés. Plafonds relevés d'autant (64 fichiers, 24 Mio puis 48 Mio en DATA-0311, ADR 0019 annoncés).
 */
export const IMPORT_ZIP_LIMITS = { maxEntries: 64, maxBytes: 48 * 1024 * 1024 } as const;

/**
 * FIX-EXPORT C-136 : une archive (non compressée) de plus que la limite de lecture serait refusée à l'import ; l'export ne la produit pas.
 * La taille du fichier est au moins la somme de ses entrées : ce test ne laisse passer que des archives réimportables.
 */
export function exportFitsImportLimit(archiveBytes: number): boolean {
  return archiveBytes <= IMPORT_ZIP_LIMITS.maxBytes;
}

export function parseExportArchive(bytes: Uint8Array, options: { readonly currentSv: number; readonly currentYear: number }): Promise<ParsedArchive> {
  return Promise.resolve().then(() => {
    let entries: ZipEntry[];
    try {
      entries = readZip(bytes, IMPORT_ZIP_LIMITS);
    } catch (e) {
      throw new ArchiveError(e instanceof ZipError && e.code === 'not-zip' ? 'not-zip' : 'corrupt');
    }
    const files = new Map(entries.map((e) => [e.name, e.data] as const));
    const dataBytes = files.get('data.json');
    const manifestBytes = files.get('manifest.json');
    if (!dataBytes || !manifestBytes) throw new ArchiveError('missing-file');
    let manifest: Manifest;
    try {
      const raw: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(manifestBytes));
      if (!isObject(raw) || typeof raw['app'] !== 'string' || typeof raw['sv'] !== 'number' || !Number.isInteger(raw['sv']) || typeof raw['date'] !== 'string' || typeof raw['sha256'] !== 'string') {
        throw new ArchiveError('bad-manifest');
      }
      const horizon = raw['reset_horizon'];
      if (horizon !== undefined && !isHlcText(horizon)) throw new ArchiveError('bad-manifest');
      manifest = { app: raw['app'], sv: raw['sv'], date: raw['date'], sha256: raw['sha256'], ...(horizon === undefined ? {} : { resetHorizon: horizon }) };
    } catch (e) {
      throw e instanceof ArchiveError ? e : new ArchiveError('bad-manifest');
    }
    if (manifest.app !== EXPORT_APP) throw new ArchiveError('wrong-app');
    if (manifest.sv > options.currentSv) throw new ArchiveError('future-version');
    const dataSha256 = sha256Hex(dataBytes);
    if (dataSha256 !== manifest.sha256) throw new ArchiveError('hash-mismatch');
    let raw: unknown;
    try {
      raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(dataBytes));
    } catch {
      throw new ArchiveError('invalid-data');
    }
    if (!isObject(raw) || !(exactKeys(raw, ['body_weight', 'profile', 'settings']) || exactKeys(raw, ['body_weight', 'profile', 'settings', 'training']) || exactKeys(raw, ['body_weight', 'engine_configs', 'profile', 'settings', 'training']))) throw new ArchiveError('invalid-data');
    expandSharedConfigs(raw);
    const base = { profile: readingTable('profile', () => parseProfile(raw['profile'], options.currentYear)), weights: readingTable('body_weight', () => parseWeights(raw['body_weight'])), settings: readingTable('settings', () => parseSettings(raw['settings'])) };
    const read: ExportData = 'training' in raw ? { ...base, training: parseTraining(raw['training']) } : base;
    const data: ExportData = { ...read, archiveSv: manifest.sv };
    return { manifest, data, dataSha256 };
  });
}
