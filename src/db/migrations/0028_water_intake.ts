import type { Migration } from '../migrator';
import { captureTriggers } from './0018_cardio';

/**
 * EAU-0330 (BL-208, D-1026, D-1095) : suivi de l'eau. UNE TABLE NEUVE, publiée, écrite par les deux appareils ; AUCUNE table existante n'est modifiée
 * (schéma strictement additif, schéma 28).
 *
 * - `water_intake` : un verre bu = une ligne, identifiant UUID (deux verres au même instant sur deux appareils restent deux lignes). Colonnes : `date`
 *   (jour LOCAL de l'appareil au moment du geste), `time` (HH:mm), `ml` (entier de 1 à 5 000 : bornes du domaine, `waterEntryOk`). Annuler un verre =
 *   suppression logique (`deleted_at`, publiée) ; le rétablir remet `deleted_at` à nul (« + » à la publication). Aucune contrainte croisée entre colonnes
 *   (fusion champ par champ, leçon d'I6-01). Le total du jour et l'historique sont calculés par le domaine, jamais stockés.
 * - Aucune donnée migrée en SQL. Cible quotidienne et taille du verre : réglage LOCAL `nutrition.water`, jamais publié (D-55).
 *
 * Copie figée `CAPTURE_TABLES_V28` (jamais lue depuis le catalogue vivant), deux déclencheurs sur le gabarit de la 0018 (importé : aucune instruction de
 * la 0018 ne change). Aucune migration publiée n'est modifiée. Aucun index : quelques lignes par jour, lues par plage de dates.
 */

/** Copie figée (version 28) des colonnes capturées : colonnes métier, `created_at` et `deleted_at` (ni `id`, ni `updated_at`, `device_id`, `hlc`). */
export const CAPTURE_TABLES_V28 = [['water_intake', ['date', 'time', 'ml', 'created_at', 'deleted_at']]] as const;

const [[WATER, WATER_COLUMNS]] = CAPTURE_TABLES_V28;

export const migration0028WaterIntake: Migration = {
  version: 28,
  name: 'water_intake',
  statements: [
    `CREATE TABLE water_intake (
      id TEXT PRIMARY KEY NOT NULL,
      date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
      time TEXT NOT NULL CHECK (time GLOB '[0-2][0-9]:[0-5][0-9]' AND time < '24:00'),
      ml INTEGER NOT NULL CHECK (typeof(ml) = 'integer' AND ml BETWEEN 1 AND 5000),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      device_id TEXT NOT NULL,
      hlc TEXT NOT NULL
    )`,
    ...captureTriggers(WATER, WATER_COLUMNS),
  ],
};
