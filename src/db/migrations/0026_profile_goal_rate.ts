import type { Migration } from '../migrator';

/**
 * RECUP-0311 (CP-7 B, D-951, D-691) : schéma 26, additif. Rythme de perte ou de prise PARTAGÉ par la synchro (il était un réglage local par appareil).
 *
 * - `profile.goal_rate_kg` : rythme choisi pour l'objectif du profil, en kg par semaine ; nul : aucun rythme choisi (le calcul prend 0,25, D-691).
 *   Bornes de la base : ]0, 1] (le moteur borne encore à 1 % du poids). Aucune valeur par défaut SQL (garde FIX-A009b, ADR 0011 avenant 39, D-785).
 * - Aucune donnée migrée en SQL : la reprise du rythme local (`nutrition.prefs`) se fait une fois par appareil, côté application
 *   (`adoptLocalGoalRate`), horodatée par l'horloge de synchro ; règle de conflit : un rythme déjà au profil l'emporte, sinon dernière écriture par hlc.
 *
 * Colonne PUBLIÉE avec le profil. Une ligne créée part en ligne entière (`_ai` de la 0001, colonnes lues depuis le catalogue) ; une écriture sur la
 * ligne existante est capturée par un déclencheur PROPRE (`AFTER UPDATE OF`, modèle de la 0025) : le corps du `_au` de la 0001 ne change pas. Un
 * appareil resté au schéma 25 garde ce champ dans `sync_unknown` (ADR 0011 § 7.2) ; son profil, sans ce champ, est republié entier après sa migration
 * (`SCHEMA_REPUBLISH[26]`).
 */
const fieldCapture = (table: string, column: string, changed: string): string[] => {
  const row = `table_name = '${table}' AND row_id = NEW.id`;
  const clock = (field: string): string => `(SELECT hlc FROM sync_field_clock WHERE ${row} AND field = '${field}')`;
  return [
    `INSERT INTO sync_field_clock (table_name, row_id, field, hlc, base_hlc)
       SELECT '${table}', NEW.id, '${column}', NEW.hlc,
         CASE WHEN EXISTS (SELECT 1 FROM sync_outbox WHERE ${row} AND field IN ('${column}', '*'))
           THEN (SELECT base_hlc FROM sync_field_clock WHERE ${row} AND field = '${column}')
           ELSE COALESCE(${clock(column)}, ${clock('*')}, OLD.hlc) END
       WHERE ${changed}
       ON CONFLICT (table_name, row_id, field) DO UPDATE SET hlc = excluded.hlc, base_hlc = excluded.base_hlc;`,
    `DELETE FROM sync_outbox WHERE ${row} AND field = '${column}' AND (${changed});`,
    `INSERT INTO sync_outbox (table_name, row_id, field) SELECT '${table}', NEW.id, '${column}' WHERE ${changed};`,
  ];
};

const ownTrigger = (name: string, table: string, columns: readonly string[], fires: readonly string[]): string => {
  const row = `table_name = '${table}' AND row_id = NEW.id`;
  return `CREATE TRIGGER ${name} AFTER UPDATE OF ${[...columns, ...fires].join(', ')} ON ${table}
     WHEN NOT EXISTS (SELECT 1 FROM sync_guard) BEGIN
       INSERT INTO sync_field_clock (table_name, row_id, field, hlc, base_hlc)
         SELECT '${table}', NEW.id, '*', OLD.hlc, NULL
         WHERE OLD.hlc IS NOT NEW.hlc AND NOT EXISTS (SELECT 1 FROM sync_field_clock WHERE ${row} AND field = '*');
       ${columns.flatMap((column) => fieldCapture(table, column, [column, ...fires].map((c) => `OLD.${c} IS NOT NEW.${c}`).join(' OR '))).join('\n')}
     END`;
};

export const migration0026ProfileGoalRate: Migration = {
  version: 26,
  name: 'profile_goal_rate',
  statements: [
    'ALTER TABLE profile ADD COLUMN goal_rate_kg REAL CHECK (goal_rate_kg IS NULL OR (goal_rate_kg > 0 AND goal_rate_kg <= 1))',
    // Capture `goal_rate_kg` aussi quand `goal` change (même sans changement de valeur du rythme) : un changement d'objectif sur un profil sans rythme publie
    // `goal_rate_kg = NULL` à l'hlc du changement, en UNE écriture (aucune valeur transitoire). Le `_au` général de la 0001 ne capture pas cette colonne.
    ownTrigger('sync_profile_goal_rate_au', 'profile', ['goal_rate_kg'], ['goal']),
  ],
};
