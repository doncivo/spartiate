import type { Migration } from '../migrator';
import { captureTriggers } from './0018_cardio';

/**
 * PROG-0341 (BL-221, ADR 0021, Q-88 A, D-1223) : programmes connus branchés sur le moteur. Schéma 32, STRICTEMENT ADDITIF (0029 à 0031 sont
 * réservées à d'autres tickets du lot 0.34 ; le migrateur n'exige que des versions croissantes).
 *
 * - `routine.progression_method` : méthode du programme chargé (`wendler-531`, `linear`, `gzclp`, `nsuns`, `double-progression`) ; nulle =
 *   routine ordinaire (double progression du § 11). Lignes existantes inchangées.
 * - `routine_exercise.method_prescription` : JSON versionné de la méthode de la ligne (`methodEngine.ts`, `readLineMethod`), lu strictement par le
 *   domaine (illisible = double progression et erreur dite, jamais silencieux) ; nul = ligne ordinaire.
 *   Deux colonnes PUBLIÉES : une ligne créée part en ligne entière (`_ai` de la 0002) ; une écriture sur une ligne existante est capturée par un
 *   déclencheur PROPRE (`AFTER UPDATE OF`, modèle de la 0020) : les corps publiés des `_au` de la 0002 ne changent pas. Un appareil resté à un
 *   schéma antérieur garde ces champs dans `sync_unknown` (ADR 0011 § 7.2). Aucune contrainte d'énumération (une méthode future reste lisible).
 * - `program_method_state` : état de méthode par routine, mouvement et emplacement. Identifiant NATUREL `routine|emplacement|mouvement` : deux
 *   appareils qui créent le même état écrivent la même ligne. L'état (TM, charge, palier, échecs, semaines du 5/3/1 faites, test du 5RM attendu,
 *   +1 cran attendu, dernière règle, dernière séance appliquée) est UN SEUL champ JSON versionné `state` (relecture de la #362, point 5) : une
 *   clôture l'écrit d'un bloc, un HLC ; la fusion garde l'état entier d'un appareil, jamais un mélange. Publiée, suppression logique.
 * - Republication (SYNC-01) : `routine` et `routine_exercise` gagnent une colonne publiée ; elles figurent dans `SCHEMA_REPUBLISH[32]`.
 *
 * Copie figée `CAPTURE_TABLES_V32` ; déclencheurs de la table neuve sur le gabarit de la 0018 (importé, aucune instruction de la 0018 ne change).
 */

/** Copie figée (version 32) des colonnes capturées : colonnes métier, `created_at` et `deleted_at`. */
export const CAPTURE_TABLES_V32 = [
  ['program_method_state', ['routine_id', 'exercise_id', 'slot', 'state', 'created_at', 'deleted_at']],
] as const;

const [[STATE, STATE_COLUMNS]] = CAPTURE_TABLES_V32;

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

export const migration0032ProgramMethod: Migration = {
  version: 32,
  name: 'program_method',
  statements: [
    'ALTER TABLE routine ADD COLUMN progression_method TEXT CHECK (progression_method IS NULL OR length(progression_method) BETWEEN 1 AND 40)',
    ownTrigger('sync_routine_method_au', 'routine', ['progression_method']),
    'ALTER TABLE routine_exercise ADD COLUMN method_prescription TEXT CHECK (method_prescription IS NULL OR length(method_prescription) BETWEEN 2 AND 4000)',
    ownTrigger('sync_routine_exercise_method_au', 'routine_exercise', ['method_prescription']),
    `CREATE TABLE ${STATE} (
      id TEXT PRIMARY KEY NOT NULL CHECK (length(id) BETWEEN 5 AND 400),
      routine_id TEXT NOT NULL,
      exercise_id TEXT NOT NULL CHECK (length(exercise_id) BETWEEN 1 AND 200),
      slot TEXT NOT NULL CHECK (length(slot) BETWEEN 1 AND 16),
      state TEXT NOT NULL CHECK (length(state) BETWEEN 2 AND 2000),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      device_id TEXT NOT NULL,
      hlc TEXT NOT NULL
    )`,
    `CREATE INDEX ${STATE}_routine ON ${STATE} (routine_id)`,
    ...captureTriggers(STATE, STATE_COLUMNS),
  ],
};
