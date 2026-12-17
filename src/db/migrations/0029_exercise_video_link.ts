import type { Migration } from '../migrator';
import { captureTriggers } from './0018_cardio';

/**
 * VIDEO-0340 (BL-222, D-1195, D-1198) : lien vidéo choisi par Ali. UNE TABLE NEUVE, publiée, écrite par les deux appareils ; AUCUNE table existante n'est
 * modifiée (schéma strictement additif, schéma 29).
 *
 * - `exercise_video_link` : un lien par exercice, identifiant naturel `video|<exercice>` (CHECK, comme `exercise_exclusion`) : le même exercice changé sur
 *   les deux appareils donne UNE ligne. `exercise_id` = identifiant embarqué ou UUID d'un exercice personnalisé (référence logique, P-09), 1 à 118
 *   caractères sans `|`. `url` : adresse `https://` de 2 048 caractères au plus (forme complète relue par le domaine, `normalizeVideoLink`). Choisir =
 *   ligne vivante ; revenir au lien proposé du contenu = suppression logique (`deleted_at`, publiée).
 * - Le lien proposé des 196 exercices du contenu (D-1194) reste dans `content/exercises`, jamais copié en base. Aucune donnée migrée.
 *
 * Copie figée `CAPTURE_TABLES_V29` (jamais lue depuis le catalogue vivant), deux déclencheurs sur le gabarit de la 0018 (importé : aucune instruction de
 * la 0018 ne change). Aucune migration publiée n'est modifiée. Aucun index : une ligne par exercice changé, lue en entier.
 */

/** Copie figée (version 29) des colonnes capturées : colonnes métier, `created_at` et `deleted_at` (ni `id`, ni `updated_at`, `device_id`, `hlc`). */
export const CAPTURE_TABLES_V29 = [['exercise_video_link', ['exercise_id', 'url', 'created_at', 'deleted_at']]] as const;

const [[VIDEO_LINK, VIDEO_LINK_COLUMNS]] = CAPTURE_TABLES_V29;

export const migration0029ExerciseVideoLink: Migration = {
  version: 29,
  name: 'exercise_video_link',
  statements: [
    `CREATE TABLE exercise_video_link (
      id TEXT PRIMARY KEY NOT NULL,
      exercise_id TEXT NOT NULL CHECK (length(exercise_id) BETWEEN 1 AND 118 AND instr(exercise_id, '|') = 0),
      url TEXT NOT NULL CHECK (length(url) BETWEEN 9 AND 2048 AND substr(url, 1, 8) = 'https://'),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      device_id TEXT NOT NULL,
      hlc TEXT NOT NULL,
      CHECK (id = 'video|' || exercise_id)
    )`,
    ...captureTriggers(VIDEO_LINK, VIDEO_LINK_COLUMNS),
  ],
};
