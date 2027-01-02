import { MAX_EFFORT_EXERCISES_UNREADABLE, type DecisionReadReporter } from '../../db/repositories/progressionRepository';
import { logFailure } from '../../platform/desktop/log';

/** Séances déjà dites depuis l'ouverture de l'app : l'historique est relu par chaque écran et chaque exercice. */
const told = new Set<string>();

/**
 * Lecture illisible de la progression, journalisée par son nom d'événement fixe (jamais son contenu ni son identifiant). Liste des exercices prévus d'une
 * séance effort maximal (D-1250) : une ligne par séance, pas une par lecture.
 */
export const reportRead: DecisionReadReporter = (event, workoutId) => {
  if (event === MAX_EFFORT_EXERCISES_UNREADABLE && workoutId !== undefined) {
    if (told.has(workoutId)) return;
    told.add(workoutId);
  }
  logFailure('training', event);
};
