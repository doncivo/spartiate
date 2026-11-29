import type { Migration } from '../migrator';

/**
 * MOTEUR-0311 (BL-112, Q-56 A, D-989) : schéma 27, aucune colonne, aucune donnée. Déclencheur PROPRE de `workout_set.distance_m`.
 *
 * - `distance_m` (migration 0023) est PUBLIÉE avec la séance close, mais n'avait aucun déclencheur : elle ne s'écrivait que sur une séance
 *   ouverte (la clôture met la ligne entière en file, 0004). La distance d'une série d'une séance CLOSE devient corrigeable dans l'historique
 *   (`correctSet`), comme la charge et les répétitions : la correction part champ par champ (`AFTER UPDATE OF distance_m`), avec la garde de la
 *   séance close de `sync_workout_set_corrected_from_au` (0023). Sur une séance ouverte : rien (inchangé).
 * - Le corps publié du `_au` de la 0004 n'est pas modifié. Aucune republication : la colonne existe depuis le schéma 23, un appareil resté au
 *   schéma 26 applique le champ reçu par la règle ordinaire (il ne peut simplement pas en produire).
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

export const migration0027WorkoutSetDistance: Migration = {
  version: 27,
  name: 'workout_set_distance',
  statements: [ownTrigger('sync_workout_set_distance_au', 'workout_set', ['distance_m'], ' AND (SELECT ended_at FROM workout WHERE id = NEW.workout_id) IS NOT NULL')],
};
