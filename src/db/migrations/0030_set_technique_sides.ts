import type { Migration } from '../migrator';

/**
 * MYO-0340 (BL-223, D-1051, D-1170) : schéma 30, additif. Myo-reps, rest-pause et gauche/droite sur `workout_set`.
 *
 * - `technique` : `myo` ou `rest_pause` ; nulle : série ordinaire. `set_kind` reste inchangé (aucune valeur nouvelle, aucune table reconstruite).
 * - `technique_parent_id` : identifiant de la série d'activation (ou initiale) d'une mini-série ; nulle sur l'activation. Jamais sans technique.
 * - `side_left`, `side_right` : répétitions (ou secondes) de chaque côté, entiers >= 1 ; `reps` (ou `duration_sec`) porte le plus faible (D-1222).
 *
 * Colonnes PUBLIÉES avec la séance close, sans valeur par défaut (garde FIX-A009b). `technique` et `technique_parent_id` ne s'écrivent que sur une
 * séance ouverte (aucun déclencheur, modèle de la 0013) ; les côtés se corrigent sur une séance CLOSE (`correctSet`) : déclencheur propre, gardé
 * par la séance close comme `sync_workout_set_distance_au` (0027). Un appareil resté au schéma 29 ou moins lit une série normale et garde ces
 * champs dans `sync_unknown` (ADR 0011 § 7.2). D-1173 : `workout_set` republiée entière, une fois, par un appareil qui passe au schéma 30 (`SCHEMA_REPUBLISH[30]`).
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

const ownTrigger = (name: string, table: string, columns: readonly string[], also: string): string => {
  const row = `table_name = '${table}' AND row_id = NEW.id`;
  return `CREATE TRIGGER ${name} AFTER UPDATE OF ${columns.join(', ')} ON ${table}
     WHEN NOT EXISTS (SELECT 1 FROM sync_guard)${also} BEGIN
       INSERT INTO sync_field_clock (table_name, row_id, field, hlc, base_hlc)
         SELECT '${table}', NEW.id, '*', OLD.hlc, NULL
         WHERE OLD.hlc IS NOT NEW.hlc AND NOT EXISTS (SELECT 1 FROM sync_field_clock WHERE ${row} AND field = '*');
       ${columns.flatMap((column) => fieldCapture(table, column)).join('\n')}
     END`;
};

const side = (column: string): string => `ALTER TABLE workout_set ADD COLUMN ${column} INTEGER CHECK (${column} IS NULL OR (typeof(${column}) = 'integer' AND ${column} >= 1))`;

export const migration0030SetTechniqueSides: Migration = {
  version: 30,
  name: 'set_technique_sides',
  statements: [
    "ALTER TABLE workout_set ADD COLUMN technique TEXT CHECK (technique IS NULL OR technique IN ('myo', 'rest_pause'))",
    'ALTER TABLE workout_set ADD COLUMN technique_parent_id TEXT CHECK (technique_parent_id IS NULL OR technique IS NOT NULL)',
    side('side_left'),
    side('side_right'),
    ownTrigger('sync_workout_set_sides_au', 'workout_set', ['side_left', 'side_right'], ' AND (SELECT ended_at FROM workout WHERE id = NEW.workout_id) IS NOT NULL'),
  ],
};
