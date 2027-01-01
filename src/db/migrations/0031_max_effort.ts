import type { Migration } from '../migrator';

/**
 * MAX-0340 (BL-225, D-1053 ; D-1245, D-1248, D-1250) : séance effort maximal en fin de cycle. Schéma 31, additif (0029 et 0030 : VIDEO-0340 et
 * MYO-0340, numéros réservés ; le migrateur n'exige qu'un ordre strictement croissant).
 *
 * - `mesocycle.max_effort_ignored_block` : bloc dont la séance effort maximal a été ignorée (cycle fini : 0 ; illimité : index du bloc) ; nul :
 *   aucun refus. PUBLIÉE (le refus vaut sur les deux appareils, D-1245), capturée par un déclencheur PROPRE (modèle de la 0019).
 * - `workout.max_effort` : 1 = séance effort maximal (marquée dans le journal, jamais référence de la double progression, D-1250) ; nul ou 0 :
 *   séance ordinaire. PUBLIÉE avec la séance close, AUCUN déclencheur (modèle de la 0024 : écrite à la création d'une séance ouverte, la clôture
 *   met la ligne entière en file).
 * - `workout.max_effort_exercises` (D-1435) : exercices prévus par le test (tableau JSON d'identifiants, écrit au lancement, `src/db/parse/maxEffortExercisesJson.ts`) ;
 *   eux seuls recalent leur 1RM. Nul sur une séance ordinaire. PUBLIÉE avec la séance close, AUCUN déclencheur, comme `max_effort`.
 * - `progression_profile.max_effort_1rm_kg` et `max_effort_workout_id` : repère du 1RM recalé par l'AMRAP et séance qui l'a établi (référence
 *   LOGIQUE) ; nuls : aucun repère. PUBLIÉES, déclencheur PROPRE (modèle de la 0023). Aucune série n'est réécrite (D-1248).
 *
 * Toutes nulles pour les lignes d'avant ; aucune valeur par défaut SQL (garde FIX-A009b) ; aucune contrainte croisée entre colonnes. Un appareil
 * resté à un schéma antérieur garde ces champs dans `sync_unknown` (ADR 0011 § 7.2) et les réintègre après sa migration.
 */
const fieldCapture = (table: string, column: string): string[] => {
  const row = `table_name = '${table}' AND row_id = NEW.id`;
  const clock = (field: string): string => `(SELECT hlc FROM sync_field_clock WHERE ${row} AND field = '${field}')`;
  return [
    `INSERT INTO sync_field_clock (table_name, row_id, field, hlc, base_hlc)
       SELECT '${table}', NEW.id, '${column}', NEW.hlc,
         CASE WHEN EXISTS (SELECT 1 FROM sync_outbox WHERE ${row} AND field IN ('${column}', '*'))
           THEN (SELECT base_hlc FROM sync_field_clock WHERE ${row} AND field = '${column}')
           ELSE COALESCE(${clock(column)}, ${clock('*')}, OLD.hlc) END
       WHERE OLD.${column} IS NOT NEW.${column}
       ON CONFLICT (table_name, row_id, field) DO UPDATE SET hlc = excluded.hlc, base_hlc = excluded.base_hlc;`,
    `DELETE FROM sync_outbox WHERE ${row} AND field = '${column}' AND OLD.${column} IS NOT NEW.${column};`,
    `INSERT INTO sync_outbox (table_name, row_id, field) SELECT '${table}', NEW.id, '${column}' WHERE OLD.${column} IS NOT NEW.${column};`,
  ];
};

const ownTrigger = (name: string, table: string, columns: readonly string[]): string => {
  const row = `table_name = '${table}' AND row_id = NEW.id`;
  return `CREATE TRIGGER ${name} AFTER UPDATE OF ${columns.join(', ')} ON ${table}
     WHEN NOT EXISTS (SELECT 1 FROM sync_guard) BEGIN
       INSERT INTO sync_field_clock (table_name, row_id, field, hlc, base_hlc)
         SELECT '${table}', NEW.id, '*', OLD.hlc, NULL
         WHERE OLD.hlc IS NOT NEW.hlc AND NOT EXISTS (SELECT 1 FROM sync_field_clock WHERE ${row} AND field = '*');
       ${columns.flatMap((column) => fieldCapture(table, column)).join('\n')}
     END`;
};

export const migration0031MaxEffort: Migration = {
  version: 31,
  name: 'max_effort',
  statements: [
    "ALTER TABLE mesocycle ADD COLUMN max_effort_ignored_block INTEGER CHECK (max_effort_ignored_block IS NULL OR (typeof(max_effort_ignored_block) = 'integer' AND max_effort_ignored_block BETWEEN 0 AND 10000))",
    'ALTER TABLE workout ADD COLUMN max_effort INTEGER CHECK (max_effort IS NULL OR max_effort IN (0, 1))',
    'ALTER TABLE workout ADD COLUMN max_effort_exercises TEXT CHECK (max_effort_exercises IS NULL OR length(max_effort_exercises) BETWEEN 1 AND 4096)',
    'ALTER TABLE progression_profile ADD COLUMN max_effort_1rm_kg REAL CHECK (max_effort_1rm_kg IS NULL OR (max_effort_1rm_kg > 0 AND max_effort_1rm_kg <= 1000))',
    'ALTER TABLE progression_profile ADD COLUMN max_effort_workout_id TEXT CHECK (max_effort_workout_id IS NULL OR length(max_effort_workout_id) BETWEEN 1 AND 128)',
    ownTrigger('sync_mesocycle_max_effort_au', 'mesocycle', ['max_effort_ignored_block']),
    ownTrigger('sync_progression_profile_max_effort_au', 'progression_profile', ['max_effort_1rm_kg', 'max_effort_workout_id']),
  ],
};
