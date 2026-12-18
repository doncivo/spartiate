/**
 * Liens vidéo choisis par Ali (VIDEO-0340, BL-222, D-1195, D-1198) : table PUBLIÉE `exercise_video_link` (migration 0029), écrite par les DEUX appareils,
 * pour un exercice du contenu comme pour un exercice personnel.
 *
 * - Un lien par exercice, identifiant naturel `video|<exercice>` (même ligne sur les deux appareils).
 * - Choisir = ligne vivante (insertion, nouvelle adresse ou rétablissement) ; revenir au lien proposé du contenu = suppression logique. Un geste écrit
 *   UNE ligne. Fusion champ par champ par HLC : dernière écriture gagne.
 * - Aucune règle métier ici (adresse : `normalizeVideoLink` du domaine ; forme de l'exercice : `isExclusionExerciseId`).
 */
export interface ExerciseVideoLinkRepository {
  /** Liens choisis vivants et lisibles, exercice → adresse, triés par exercice. Ligne illisible : ignorée, jamais effacée. */
  list(): Promise<ReadonlyMap<string, string>>;
  /** Choisit le lien d'un exercice (espaces de bord retirés) ; sans effet si c'est déjà lui. Adresse ou exercice invalide : `'invalid'`, rien n'est écrit. */
  set(exerciseId: string, url: string): Promise<void>;
  /** Revient au lien proposé du contenu (aucun pour un exercice personnel) ; sans effet sans lien choisi. */
  clear(exerciseId: string): Promise<void>;
}
