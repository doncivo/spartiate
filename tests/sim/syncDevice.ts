import { createManualClock, type ManualClock } from '../../src/domain/clock';
import { createHlcClock, createWriteStamper, type HlcClock } from '../../src/domain/hlc';
import type { Task } from '../../src/domain/model';
import type { DeviceId, IsoDateTime, LocalDate, SpaceId, TaskId } from '../../src/domain/types';
import type { SqlDriver } from '../../src/db/driver';
import { exportSqliteWasmImage, openSqliteWasmDriver } from '../../src/db/drivers/sqliteWasm';
import { legacyMigrations as legacyMigrationList } from '../fixtures/legacy-schema';
import { migrate } from '../../src/db/migrator';
import { createDataAccess, createSqlRepositoriesFor, createStorage, reintegrateUnknownFields, unbaseOlderInventoryOnUpgrade, type DataAccess } from '../../src/db/repositories';
import { migrations as i0Migrations } from '../../src/db/migrations';
import { SYNC_CATALOGUE, createCatalogue } from '../../src/domain/sync/syncTables';
import { SYNC_TABLE_ORDER } from '../../src/domain/sync/format';
import { LEGACY_SYNC_CATALOGUE, createLegacyRepositories } from '../fixtures/legacy-schema/catalogue';
import { createMemorySyncPlatform, type MemorySyncFolder, type MemorySyncPlatform } from '../../src/platform/sync/memory';
import type { RemoteChanges, SyncStatus } from '../../src/platform/sync/types';
import { createMemorySyncLogger, createSyncService, type SyncEngineService } from '../../src/sync';
import { createSimFolder, propagate, type PropagateOptions } from './syncCloudSim';
import { SIM_ENTRY_SELECT, SIM_ENTRY_TABLE, createSimEntries } from './syncEntries';

/**
 * Appareil simulé (ADR 0011, section 12) : sa base SQLite Wasm (migrations de l'app), son horloge contrôlée, son `HlcClock`, son coffre
 * et **son** dossier iCloud simulé, la plateforme mémoire `SyncPlatform` et le vrai service de synchro. Plusieurs appareils dans le même
 * processus échangent leurs dossiers par `syncCloudSim.propagate`.
 */

export const PRO = '00000000-0000-4000-8000-000000000001' as SpaceId;
export const SCHEMA_VERSION = legacyMigrationList.at(-1)?.version ?? 1;
/** CLEAN-03 : `sv` d'un appareil au schéma Spartiate courant (`i0` : dernière migration de `src/db/migrations`). */
export const I0_SCHEMA_VERSION = i0Migrations.at(-1)?.version ?? 1;

/**
 * CLEAN-03 (D-201) : schéma par défaut des appareils d'UN fichier de test (`legacy` tant que le fichier n'est pas migré). Un fichier migré
 * appelle `selectSimSchema('i0')` au chargement : `createSimDevice` (kits compris) et `warmSimDevices` prennent alors la migration réelle et le
 * catalogue de production. Vitest isole chaque fichier (module rechargé) : le choix ne fuit pas d'un fichier à l'autre.
 */
let fileSchema: SimSchema = 'legacy';
export function selectSimSchema(schema: SimSchema): void {
  fileSchema = schema;
}
export const simSchema = (): SimSchema => fileSchema;

export interface SimDevice {
  /** CLEAN-03 : schéma courant de l'appareil (change par `upgradeSchema`). */
  readonly schema: SimSchema;
  /** Identifiant d'appareil ; change seulement par `restartAs` (Y-10, « Associer de nouveau »). */
  id: DeviceId;
  readonly name: string;
  /** I-06 : plateforme simulée (`windows` par défaut) ; l'iPhone importe la clé depuis la fenêtre principale (ADR 0011 §23). */
  readonly devicePlatform: 'windows' | 'ios';
  readonly driver: SqlDriver;
  /** SYNC-01 : remplacé par `upgradeSchema` (dépôts du catalogue de la version suivante). */
  data: DataAccess;
  readonly clock: ManualClock;
  hlc: HlcClock;
  readonly folder: MemorySyncFolder;
  platform: MemorySyncPlatform;
  service: SyncEngineService;
  readonly logger: ReturnType<typeof createMemorySyncLogger>;
  readonly changes: RemoteChanges[];
  /** Un cycle complet ; renvoie l'état obtenu. */
  cycle(): Promise<SyncStatus>;
  /** Nouvelle instance de l'app sur la même base et le même dossier (redémarrage). */
  restart(): Promise<void>;
  /** Y-10 (« Associer de nouveau ») : redémarrage sous l'identité `device.id` posée par le moteur (même base, dossier, plateforme). */
  restartAs(id: DeviceId): Promise<void>;
  createTask(title: string, extra?: Partial<Task>): Promise<Task>;
  updateTask(id: TaskId, patch: Parameters<DataAccess['repos']['tasks']['update']>[1]): Promise<Task>;
  deleteTask(id: TaskId): Promise<void>;
  /** BL-133 : annule une suppression (`tasks.restore` sur le banc legacy, entrées simulées sinon). */
  restoreTask(id: TaskId): Promise<Task | null>;
  task(id: TaskId): Promise<Task | null>;
  close(): Promise<void>;
  /**
   * SYNC-01 (D-275) : mise à jour de l'app sur la même base et le même dossier : migrations rejouées jusqu'à `schema` (`i0` : toutes),
   * réintégration des champs gardés (crochet de fin de `migrate()`, comme `bootstrap.ts`), puis dépôts, catalogue et `sv` de cette version.
   */
  upgradeSchema(schema?: SimSchema): Promise<void>;
}

let counter = 0;

/**
 * Base migrée construite une seule fois par processus de test : chaque appareil en reçoit une copie au lieu de rejouer les
 * 17 migrations (la moitié du coût d'un test à deux appareils).
 */
/** `legacy` : ancien schéma et ancien catalogue (banc de test, D-67) ; `i0` : migration 0001 réelle et catalogue de production. */
export type SimSchema = 'legacy' | 'i0' | 'v3' | 'v5' | 'v6' | 'v7' | 'v8' | 'v9' | 'v10' | 'v11' | 'v12' | 'v13' | 'v14' | 'v15' | 'v16' | 'v17' | 'v18' | 'v19' | 'v20' | 'v21' | 'v22' | 'v23' | 'v24' | 'v25' | 'v26' | 'v27' | 'v28' | 'v30';

/**
 * I1-03 : `v3` : base et catalogue d'une app arrêtée à la migration 0003 (séance locale, ni `workout` ni `workout_set` publiées), `sv` = 3 :
 * appareil pas encore mis à jour qui reçoit des séances closes d'un appareil en schéma 4.
 */
/** I6-03 : un appareil resté avant la migration 0013 n'a pas les colonnes de groupe de `workout_set` (la lecture de ses lignes publiées les nommerait sinon). */
/** I6-03b : un appareil resté avant la migration 0014 n'a pas les colonnes de groupe de `routine_exercise` (même raison) ; `v3` à `v12` non plus. */
/** PROG-01 (schéma 19) : `mesocycle` sans `next_weeks` ni `ramp_up`, `nutrition_target` sans cible de repos, pour toute base avant la 0019. */
const PROG01_COLUMNS: Readonly<Record<string, readonly string[]>> = { mesocycle: ['next_weeks', 'ramp_up'], nutrition_target: ['rest_kcal', 'rest_carb_g', 'training_days'] };
/** DATA-0293 (schéma 23) : `workout_set` sans distance, série ajoutée ni valeur d'avant correction, `progression_profile` sans surcharges, pour toute base avant la 0023. */
const DATA0293_COLUMNS: Readonly<Record<string, readonly string[]>> = { workout_set: ['distance_m', 'added', 'corrected_from'], progression_profile: ['config_overrides'] };
/** SESS-0302 (schéma 24) : `workout` sans pause en cours ni cumul, pour toute base avant la 0024. */
/** EQUIP-0302 (schéma 25) : `equipment_profile` sans poids du gilet, pour toute base avant la 0025. */
/** RECUP-0311 (schéma 26) : `profile` sans rythme de perte ou de prise, pour toute base avant la 0026. */
/** MAX-0340 (schéma 31) : colonnes ajoutées par la migration 0031 ; toute base avant la 0031. */
const MAX0340_COLUMNS: Readonly<Record<string, readonly string[]>> = { mesocycle: ['max_effort_ignored_block'], workout: ['max_effort', 'max_effort_exercises'], progression_profile: ['max_effort_1rm_kg', 'max_effort_workout_id'] };
const beforeMax0340 = (tables: readonly (typeof SYNC_CATALOGUE.tables)[number][]) => tables.map((t) => (MAX0340_COLUMNS[t.name] ? { ...t, columns: t.columns.filter((c) => !(MAX0340_COLUMNS[t.name] ?? []).includes(c.name)) } : t));
/** MYO-0340 (schéma 30) : `workout_set` sans technique ni côtés, pour toute base avant la 0030. */
const MYO0340_COLUMNS: readonly string[] = ['technique', 'technique_parent_id', 'side_left', 'side_right'];
const beforeMyo0340 = (tables: readonly (typeof SYNC_CATALOGUE.tables)[number][]) => beforeMax0340(tables).map((t) => (t.name === 'workout_set' ? { ...t, columns: t.columns.filter((c) => !MYO0340_COLUMNS.includes(c.name)) } : t));
const beforeRecup0311 = (tables: readonly (typeof SYNC_CATALOGUE.tables)[number][]) => beforeMyo0340(tables).map((t) => (t.name === 'profile' ? { ...t, columns: t.columns.filter((c) => c.name !== 'goal_rate_kg') } : t));
const beforeEquip0302 = (tables: readonly (typeof SYNC_CATALOGUE.tables)[number][]) => beforeRecup0311(tables).map((t) => (t.name === 'equipment_profile' ? { ...t, columns: t.columns.filter((c) => c.name !== 'vest_kg') } : t));
const beforeSess0302 = (tables: readonly (typeof SYNC_CATALOGUE.tables)[number][]) => beforeEquip0302(tables).map((t) => (t.name === 'workout' ? { ...t, columns: t.columns.filter((c) => c.name !== 'paused_at' && c.name !== 'paused_ms') } : t));
const beforeData0293 = (tables: readonly (typeof SYNC_CATALOGUE.tables)[number][]) => beforeSess0302(tables).map((t) => (DATA0293_COLUMNS[t.name] ? { ...t, columns: t.columns.filter((c) => !(DATA0293_COLUMNS[t.name] ?? []).includes(c.name)) } : t));
/** PROG-04 (schéma 20) : `routine_day` sans `weekday`, pour toute base avant la 0020. */
const beforeProg04 = (tables: readonly (typeof SYNC_CATALOGUE.tables)[number][]) => beforeData0293(tables).map((t) => (t.name === 'routine_day' ? { ...t, columns: t.columns.filter((c) => c.name !== 'weekday') } : t));
const beforeProg01 = (tables: readonly (typeof SYNC_CATALOGUE.tables)[number][]) => beforeProg04(tables).map((t) => (PROG01_COLUMNS[t.name] ? { ...t, columns: t.columns.filter((c) => !(PROG01_COLUMNS[t.name] ?? []).includes(c.name)) } : t));
const beforeRoutineCircuit = (tables: readonly (typeof SYNC_CATALOGUE.tables)[number][]) => beforeProg01(tables).map((t) => (t.name === 'routine_exercise' ? { ...t, columns: t.columns.filter((c) => c.name !== 'circuit_id' && c.name !== 'circuit_rest_sec') } : t));
const beforeCircuit = (tables: readonly (typeof SYNC_CATALOGUE.tables)[number][]) => beforeRoutineCircuit(tables).map((t) => (t.name === 'workout_set' ? { ...t, columns: t.columns.filter((c) => c.name !== 'circuit_id' && c.name !== 'circuit_rest_sec') } : t));
export const V3_CATALOGUE = createCatalogue({ tables: beforeCircuit(SYNC_CATALOGUE.tables.slice(0, 7)), order: SYNC_TABLE_ORDER.slice(0, 7) });
/**
 * I2-01 (PR 2/2) : `v5` : base et catalogue de la 0.3.0 (migration 0005 : tables de progression LOCALES, absentes du catalogue ; séries sans
 * difficulté publiée), `sv` = 5 : appareil pas encore mis à jour qui reçoit profils, décisions et difficultés d'un appareil en 0.3.1.
 */
export const V5_CATALOGUE = createCatalogue({
  tables: beforeCircuit(SYNC_CATALOGUE.tables.slice(0, 9)).map((t) => (t.name === 'workout_set' ? { ...t, columns: t.columns.filter((c) => c.name !== 'difficulty') } : t)),
  order: SYNC_TABLE_ORDER.slice(0, 9),
});
/** I3-02 : `v6` : base et catalogue sans mésocycle (migration 0006), `sv` = 6 : appareil pas encore mis à jour qui reçoit des cycles. */
export const V6_CATALOGUE = createCatalogue({ tables: beforeCircuit(SYNC_CATALOGUE.tables.slice(0, 11)), order: SYNC_TABLE_ORDER.slice(0, 11) });
/** I4-02 : `v7` : base et catalogue sans nutrition (migration 0007), `sv` = 7 : appareil pas encore mis à jour qui reçoit fiches, portions, entrées et cibles. */
export const V7_CATALOGUE = createCatalogue({ tables: beforeCircuit(SYNC_CATALOGUE.tables.slice(0, 12)), order: SYNC_TABLE_ORDER.slice(0, 12) });
/** I4-07 : `v8` : base et catalogue sans recettes ni journée complète (migration 0008), `sv` = 8 : appareil pas encore mis à jour qui reçoit `recipe`, `recipe_ingredient` et `day_completeness`. */
export const V8_CATALOGUE = createCatalogue({ tables: beforeCircuit(SYNC_CATALOGUE.tables.slice(0, 16)), order: SYNC_TABLE_ORDER.slice(0, 16) });
/** I5-01 : `v9` : base et catalogue sans résumés de récupération (migration 0009), `sv` = 9 : PC pas encore mis à jour qui reçoit `recovery_day` et `muscle_recovery`. */
export const V9_CATALOGUE = createCatalogue({ tables: beforeCircuit(SYNC_CATALOGUE.tables.slice(0, 19)), order: SYNC_TABLE_ORDER.slice(0, 19) });
/** I6-01 : `v10` : base et catalogue sans journal de facteurs (migration 0010), `sv` = 10 : appareil pas encore mis à jour qui reçoit `recovery_factor`. */
export const V10_CATALOGUE = createCatalogue({ tables: beforeCircuit(SYNC_CATALOGUE.tables.slice(0, 21)), order: SYNC_TABLE_ORDER.slice(0, 21) });
/** I6-02 : `v11` : base et catalogue sans mensurations ni photos (migration 0011), `sv` = 11 : appareil pas encore mis à jour qui reçoit `measurement` et `progress_photo`. */
export const V11_CATALOGUE = createCatalogue({ tables: beforeCircuit(SYNC_CATALOGUE.tables.slice(0, 22)), order: SYNC_TABLE_ORDER.slice(0, 22) });
/** I6-03 : `v12` : base et catalogue sans groupe de circuit (migration 0012 : `workout_set` sans `circuit_id` ni `circuit_rest_sec`), `sv` = 12 : appareil pas encore mis à jour qui reçoit des séries groupées. */
export const V12_CATALOGUE = createCatalogue({
  tables: beforeCircuit(SYNC_CATALOGUE.tables.slice(0, 24)),
  order: SYNC_TABLE_ORDER.slice(0, 24),
});
/** I6-03b : `v13` : base et catalogue sans groupe de routine (migration 0013 : `routine_exercise` sans `circuit_id` ni `circuit_rest_sec`), `sv` = 13 : appareil pas encore mis à jour qui reçoit des lignes de routine groupées. */
export const V13_CATALOGUE = createCatalogue({ tables: beforeRoutineCircuit(SYNC_CATALOGUE.tables.slice(0, 24)), order: SYNC_TABLE_ORDER.slice(0, 24) });
/** FIX-0181 : `v14` : base et catalogue sans favoris publiés (migration 0014, D-79 : favoris locaux), `sv` = 14 : appareil pas encore mis à jour qui reçoit `food_favorite`. */
export const V14_CATALOGUE = createCatalogue({ tables: beforeProg01(SYNC_CATALOGUE.tables.slice(0, 24)), order: SYNC_TABLE_ORDER.slice(0, 24) });
/** RESET-01 : `v15` : base et catalogue sans remise à zéro publiée (migration 0015), `sv` = 15 : appareil pas encore mis à jour qui reçoit `data_reset`. */
export const V15_CATALOGUE = createCatalogue({ tables: beforeProg01(SYNC_CATALOGUE.tables.slice(0, 25)), order: SYNC_TABLE_ORDER.slice(0, 25) });
/** I6-05 : `v16` : base et catalogue sans compléments (migration 0016), `sv` = 16 : appareil pas encore mis à jour qui reçoit `supplement` et `supplement_intake`. */
export const V16_CATALOGUE = createCatalogue({ tables: beforeProg01(SYNC_CATALOGUE.tables.slice(0, 26)), order: SYNC_TABLE_ORDER.slice(0, 26) });
/** I6-05 : schéma de l'appareil resté avant la migration des compléments (à renuméroter avec elle). */
export const PRE_SUPPLEMENT_SCHEMA: SimSchema = 'v16';
/** I6-06 : `v17` : base et catalogue sans séances cardio publiées (migration 0017), `sv` = 17 : appareil pas encore mis à jour qui reçoit `cardio_session`. */
export const V17_CATALOGUE = createCatalogue({ tables: beforeProg01(SYNC_CATALOGUE.tables.slice(0, 28)), order: SYNC_TABLE_ORDER.slice(0, 28) });
/** SYNC-01 (D-275) : `v18` : base et catalogue d'avant la migration 0019 (PROG-01), `sv` = 18 : appareil pas encore mis à jour qui CRÉE des cycles et des cibles sans leurs colonnes de la 0019. */
export const V18_CATALOGUE = createCatalogue({ tables: beforeProg01(SYNC_CATALOGUE.tables.slice(0, 29)), order: SYNC_TABLE_ORDER.slice(0, 29) });
export const V19_CATALOGUE = createCatalogue({ tables: beforeProg04(SYNC_CATALOGUE.tables.slice(0, 29)), order: SYNC_TABLE_ORDER.slice(0, 29) });
/** SYNC-0291 (schéma 21) : `v20` : base et catalogue de la 0.29.0 (migration 0020), `sv` = 20 : appareil pas encore mis à jour qui reçoit `exercise_exclusion` et `injury`. */
export const V20_CATALOGUE = createCatalogue({ tables: beforeData0293(SYNC_CATALOGUE.tables.slice(0, 29)), order: SYNC_TABLE_ORDER.slice(0, 29) });
/** EAU-0330 : nombre de tables publiées avant `water_intake` (migration 0028) ; les catalogues des appareils plus anciens s'arrêtent là. */
const PRE_EAU = 31;
/** DATA-0292 (schéma 22) : `v21` : base et catalogue de la 0.29.1 (migration 0021), `sv` = 21 : même catalogue que le courant (la 0022 ne publie rien) ; appareil pas encore mis à jour qui reçoit des écritures en `sv` 22. */
export const V21_CATALOGUE = createCatalogue({ tables: beforeData0293(SYNC_CATALOGUE.tables.slice(0, PRE_EAU)), order: SYNC_TABLE_ORDER.slice(0, PRE_EAU) });
/** DATA-0293 (schéma 23) : `v22` : base et catalogue de la 0.29.2 (migration 0022), `sv` = 22 : appareil pas encore mis à jour qui reçoit des séries et des profils avec les colonnes de la 0023. */
export const V22_CATALOGUE = V21_CATALOGUE;
/** SESS-0302 (schéma 24) : `v23` : base et catalogue de la 0.30.x (migration 0023), `sv` = 23 : appareil pas encore mis à jour qui reçoit des séances closes avec pause. */
export const V23_CATALOGUE = createCatalogue({ tables: beforeSess0302(SYNC_CATALOGUE.tables.slice(0, PRE_EAU)), order: SYNC_TABLE_ORDER.slice(0, PRE_EAU) });
/** RECUP-0311 (schéma 26) : `v25` : base et catalogue de la 0.31.1 (migration 0025), `sv` = 25 : appareil pas encore mis à jour qui reçoit un profil avec rythme. */
export const V25_CATALOGUE = createCatalogue({ tables: beforeRecup0311(SYNC_CATALOGUE.tables.slice(0, PRE_EAU)), order: SYNC_TABLE_ORDER.slice(0, PRE_EAU) });
/** EQUIP-0302 (schéma 25) : `v24` : base et catalogue de la 0.30.2 (migration 0024), `sv` = 24 : appareil pas encore mis à jour qui reçoit des profils avec poids du gilet. */
export const V24_CATALOGUE = createCatalogue({ tables: beforeEquip0302(SYNC_CATALOGUE.tables.slice(0, PRE_EAU)), order: SYNC_TABLE_ORDER.slice(0, PRE_EAU) });
/** MOTEUR-0311 (schéma 27) : `v26` : base et catalogue de la 0.31.1 (migration 0026), `sv` = 26 : même catalogue que le courant (la 0027 ne publie aucune colonne nouvelle, seulement un déclencheur) ; appareil pas encore mis à jour qui reçoit une distance corrigée. */
export const V26_CATALOGUE = createCatalogue({ tables: beforeMyo0340(SYNC_CATALOGUE.tables.slice(0, PRE_EAU)), order: SYNC_TABLE_ORDER.slice(0, PRE_EAU) });
/** EAU-0330 (schéma 28) : `v27` : base et catalogue de la 0.32.x (migration 0027), `sv` = 27 : appareil pas encore mis à jour qui reçoit `water_intake`. */
export const V27_CATALOGUE = V26_CATALOGUE;
/** VIDEO-0340 (schéma 29) et MYO-0340 (schéma 30) : `v28` : base et catalogue de la 0.33.x (migration 0028), `sv` = 28 : appareil pas encore mis à jour qui reçoit `exercise_video_link`, ou des séries avec technique et côtés. */
export const V28_CATALOGUE = createCatalogue({ tables: beforeMyo0340(SYNC_CATALOGUE.tables.slice(0, PRE_EAU + 1)), order: SYNC_TABLE_ORDER.slice(0, PRE_EAU + 1) });
/** MAX-0340 (schéma 31) : `v30` : base et catalogue de la 0.34.4 (migration 0030), `sv` = 30 : appareil pas encore mis à jour qui reçoit le refus du cycle, le repère du 1RM ou une séance marquée. */
export const V30_CATALOGUE = createCatalogue({ tables: beforeMax0340(SYNC_CATALOGUE.tables), order: SYNC_TABLE_ORDER });
const SCHEMA_CATALOGUES = { v30: V30_CATALOGUE, v28: V28_CATALOGUE, v27: V27_CATALOGUE, v26: V26_CATALOGUE, v25: V25_CATALOGUE, v24: V24_CATALOGUE, v23: V23_CATALOGUE, v22: V22_CATALOGUE, v21: V21_CATALOGUE, v20: V20_CATALOGUE, v19: V19_CATALOGUE, v18: V18_CATALOGUE, v3: V3_CATALOGUE, v5: V5_CATALOGUE, v6: V6_CATALOGUE, v7: V7_CATALOGUE, v8: V8_CATALOGUE, v9: V9_CATALOGUE, v10: V10_CATALOGUE, v11: V11_CATALOGUE, v12: V12_CATALOGUE, v13: V13_CATALOGUE, v14: V14_CATALOGUE, v15: V15_CATALOGUE, v16: V16_CATALOGUE, v17: V17_CATALOGUE } as const;
const schemaMigrations = (schema: SimSchema) => (schema === 'i0' ? i0Migrations : schema === 'v3' ? i0Migrations.slice(0, 3) : schema === 'v5' ? i0Migrations.slice(0, 5) : schema === 'v6' ? i0Migrations.slice(0, 6) : schema === 'v7' ? i0Migrations.slice(0, 7) : schema === 'v8' ? i0Migrations.slice(0, 8) : schema === 'v9' ? i0Migrations.slice(0, 9) : schema === 'v10' ? i0Migrations.slice(0, 10) : schema === 'v11' ? i0Migrations.slice(0, 11) : schema === 'v12' ? i0Migrations.slice(0, 12) : schema === 'v13' ? i0Migrations.slice(0, 13) : schema === 'v14' ? i0Migrations.slice(0, 14) : schema === 'v15' ? i0Migrations.slice(0, 15) : schema === 'v16' ? i0Migrations.slice(0, 16) : schema === 'v17' ? i0Migrations.slice(0, 17) : schema === 'v18' ? i0Migrations.slice(0, 18) : schema === 'v19' ? i0Migrations.slice(0, 19) : schema === 'v28' ? i0Migrations.slice(0, 28) : schema === 'v30' ? i0Migrations.slice(0, 30) : schema === 'v27' ? i0Migrations.slice(0, 27) : schema === 'v26' ? i0Migrations.slice(0, 26) : schema === 'v25' ? i0Migrations.slice(0, 25) : schema === 'v24' ? i0Migrations.slice(0, 24) : schema === 'v23' ? i0Migrations.slice(0, 23) : schema === 'v22' ? i0Migrations.slice(0, 22) : schema === 'v21' ? i0Migrations.slice(0, 21) : schema === 'v20' ? i0Migrations.slice(0, 20) : legacyMigrationList);
const migratedImages: Partial<Record<SimSchema, Promise<Uint8Array>>> = {};
function migratedDatabaseImage(schema: SimSchema = fileSchema): Promise<Uint8Array> {
  const migrations = schemaMigrations(schema);
  migratedImages[schema] ??= (async () => {
    const template = await openSqliteWasmDriver();
    try {
      await migrate(template, migrations);
      return await exportSqliteWasmImage(template);
    } finally {
      await template.close();
    }
  })();
  return migratedImages[schema] as Promise<Uint8Array>;
}

/**
 * Coût unique par processus de test (initialisation de SQLite Wasm et les 17 migrations de la base modèle, ~200 ms, bien plus quand la
 * machine est chargée) : à payer dans un `beforeAll`, hors du budget du premier test du fichier.
 */
export async function warmSimDevices(): Promise<void> {
  await migratedDatabaseImage(fileSchema);
}

/** I-06 : `appVersion` (numéro publié, `0.4.0` par défaut) et `devicePlatform` (`windows` par défaut) de l'appareil simulé. */
export async function createSimDevice(id: string, options: { readonly name?: string; readonly start?: string; readonly clock?: ManualClock; readonly appVersion?: string; readonly devicePlatform?: 'windows' | 'ios'; readonly schema?: SimSchema } = {}): Promise<SimDevice> {
  let schema = options.schema ?? fileSchema;
  const catalogueOf = (target: SimSchema) => (target === 'i0' ? SYNC_CATALOGUE : target === 'legacy' ? LEGACY_SYNC_CATALOGUE : SCHEMA_CATALOGUES[target]);
  const driver = await openSqliteWasmDriver({}, await migratedDatabaseImage(schema));
  const clock = options.clock ?? createManualClock(options.start ?? '2026-10-05T08:00:00.000Z');
  let deviceId = id as DeviceId;
  const folder = createSimFolder();
  const logger = createMemorySyncLogger();
  const changes: RemoteChanges[] = [];
  let hlc = createHlcClock({ clock, deviceId });
  const stamper = { next: () => createWriteStamper(clock, hlc).next() };
  // I5-01 : l'iPhone simulé écrit les résumés de récupération, le PC simulé les lit seulement (comme `bootstrapApp`).
  const repositoryOptions = { recoveryWriter: options.devicePlatform === 'ios' };
  const dataFor = (target: SimSchema): DataAccess =>
    createDataAccess(driver, stamper, target === 'i0' ? createSqlRepositoriesFor(SYNC_CATALOGUE, repositoryOptions) : target === 'legacy' ? createLegacyRepositories : createStorage(SCHEMA_CATALOGUES[target], repositoryOptions).repositories);
  let data = dataFor(schema);
  await data.repos.settings.set('device.id', deviceId);

  const makePlatform = (): MemorySyncPlatform => createMemorySyncPlatform({ folder, nowMs: () => clock.nowMs(), ...(options.devicePlatform ? { platform: options.devicePlatform } : {}) });
  const makeService = (platform: MemorySyncPlatform): SyncEngineService => {
    const service = createSyncService({ data, catalogue: catalogueOf(schema), platform, hlc, clock, deviceId, ...(options.devicePlatform ? { devicePlatform: options.devicePlatform } : {}), sv: schema === 'legacy' ? SCHEMA_VERSION : (schemaMigrations(schema).at(-1)?.version ?? 1), appVersion: options.appVersion ?? '0.4.0', logger, setTimeout: () => 0, clearTimeout: () => undefined });
    service.onRemoteChanges((c) => changes.push(c));
    return service;
  };
  const platform = makePlatform();
  const entries = createSimEntries(driver, () => schema, () => createWriteStamper(clock, hlc).next());
  const device: SimDevice = {
    get schema() {
      return schema;
    },
    id: deviceId,
    name: options.name ?? id.slice(0, 4),
    devicePlatform: options.devicePlatform ?? 'windows',
    driver,
    data,
    clock,
    hlc,
    folder,
    platform,
    service: makeService(platform),
    logger,
    changes,
    async cycle() {
      await device.service.syncNow('manual');
      return device.service.status();
    },
    async restart() {
      // Le dossier, le coffre et own.json survivent (Rust) ; l'horloge locale repart de la base (graine, ADR 0005).
      hlc = createHlcClock({ clock, deviceId, seed: await data.repos.syncMeta.maxHlc() });
      device.hlc = hlc;
      device.service = makeService(device.platform);
    },
    async restartAs(next) {
      deviceId = next;
      device.id = next;
      await device.restart();
    },
    async createTask(title, extra = {}) {
      counter += 1;
      const taskId = (extra.id ?? `${String(counter).padStart(8, '0')}-0000-4000-8000-${String(deviceId).slice(24)}`) as TaskId;
      if (schema !== 'legacy') return entries.create(taskId, title, extra);
      return data.repos.tasks.create({
        id: taskId,
        spaceId: PRO,
        projectId: null,
        title,
        note: '',
        date: '2026-10-05' as LocalDate,
        time: null,
        status: 'todo',
        doneAt: null,
        sortOrder: counter,
        carriedOver: false,
        recurrenceId: null,
        seriesIndex: null,
        seriesTemplate: null,
        goalId: null,
        icon: null,
        someday: false,
        source: 'local',
        externalId: null,
        appleListId: null,
        appleRecurring: false,
        externalEventId: null,
        ...extra,
      });
    },
    updateTask: (taskId, patch) => (schema === 'legacy' ? data.repos.tasks.update(taskId, patch) : entries.update(taskId, patch)),
    async deleteTask(taskId) {
      if (schema !== 'legacy') return entries.remove(taskId);
      await data.repos.tasks.softDelete([taskId]);
    },
    async restoreTask(taskId) {
      if (schema !== 'legacy') return entries.restore(taskId);
      return (await data.repos.tasks.restore([taskId]))[0] ?? null;
    },
    async task(taskId) {
      if (schema !== 'legacy') return entries.get(taskId);
      return (await data.repos.tasks.getById(taskId, { includeDeleted: true })) ?? null;
    },
    close: () => driver.close(),
    async upgradeSchema(target = 'i0') {
      await migrate(driver, schemaMigrations(target), {
        clock,
        afterApply: async (db) => {
          // Même crochet que `bootstrapDatabase` (SYNC-0305, B1).
          const rows = await unbaseOlderInventoryOnUpgrade(db);
          if (rows > 0) logger.log('older-inventory-unbased', { rows, at: 'startup' });
          await reintegrateUnknownFields(db, { now: new Date(clock.nowMs()).toISOString() as IsoDateTime, catalogue: catalogueOf(target) });
        },
      });
      schema = target;
      data = dataFor(target);
      device.data = data;
      await device.restart();
    },
  };
  return device;
}

/** Premier appareil : choisit son dossier et crée la clé. */
export async function setupFirst(device: SimDevice): Promise<void> {
  await device.platform.folder.choose();
  await device.platform.key.create();
}

/**
 * Associe `joiner` au dossier de `owner` (clé de secours saisie dans la fenêtre `pairing`) ; le dossier de `owner` est d'abord recopié.
 */
export async function pair(owner: SimDevice, joiner: SimDevice): Promise<void> {
  propagate(owner.folder, joiner.folder, owner.id);
  await joiner.platform.folder.choose();
  await owner.platform.key.openPairing('show');
  const payload = await owner.platform.key.pairingPayload();
  await owner.platform.key.closePairing();
  // iPhone : saisie de la clé de secours dans la fenêtre principale (pas de fenêtre `pairing`).
  if (joiner.devicePlatform === 'windows') await joiner.platform.key.openPairing('import');
  await joiner.platform.key.import({ recoveryKey: payload.recoveryKey });
}

/** Recopie mutuelle des dossiers de tous les appareils (iCloud à jour partout). */
export function syncFolders(devices: readonly SimDevice[], options: PropagateOptions = {}): void {
  for (const from of devices) for (const to of devices) if (from !== to) propagate(from.folder, to.folder, from.id, options);
}

/** Valeurs des tâches (titre, note, état, suppression) d'un appareil, triées : comparaison de convergence (schéma Spartiate : entrées simulées). */
export async function taskSnapshot(device: SimDevice): Promise<unknown[]> {
  if (device.schema !== 'legacy') return device.driver.select(`SELECT ${SIM_ENTRY_SELECT}, deleted_at IS NOT NULL AS deleted FROM ${SIM_ENTRY_TABLE} ORDER BY id`);
  return device.driver.select('SELECT id, title, note, status, date, deleted_at IS NOT NULL AS deleted FROM task ORDER BY id');
}

/** CLEAN-03 : titres vivants triés (tâches du banc legacy, entrées simulées sinon). */
export async function liveTitles(device: SimDevice): Promise<string[]> {
  const sql = device.schema === 'legacy' ? 'SELECT title FROM task WHERE deleted_at IS NULL ORDER BY title' : `SELECT food_name AS title FROM ${SIM_ENTRY_TABLE} WHERE deleted_at IS NULL ORDER BY food_name`;
  return (await device.driver.select<{ title: string }>(sql)).map((r) => r.title);
}
