import type { MethodState } from '../../domain/training/methodEngine';

/**
 * PROG-0341 (ADR 0021, migration 0032) : état de méthode des routines issues d'un programme connu (TM, charge, palier, échecs, semaines du 5/3/1
 * faites, test du 5RM attendu). Table publiée `program_method_state`, identifiant naturel `routine|emplacement|mouvement`.
 */
export interface ProgramMethodRepository {
  /** États vivants d'une routine ; une ligne illisible (valeur hors bornes) est écartée et comptée dans `unreadable`. */
  states(routineId: string): Promise<{ readonly states: readonly MethodState[]; readonly unreadable: number }>;
  /** Écrit l'état (création, mise à jour ou rétablissement d'un état supprimé). */
  save(routineId: string, state: MethodState): Promise<void>;
  /**
   * Clôture d'une séance issue d'une routine à méthode : états suivants depuis les séries faites (`closeExerciseMethods`), dans la transaction de la
   * clôture. Rend le nombre d'états écrits (0 : séance libre, routine ordinaire, séance partielle ou déjà appliquée).
   */
  applyClosedWorkout(workoutId: string): Promise<number>;
}
