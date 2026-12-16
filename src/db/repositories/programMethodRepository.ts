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
  applyClosedWorkout(workoutId: string, options?: ApplyMethodOptions): Promise<number>;
}

/** PROG-0341, relecture (point 4) : lectures écartées à la clôture, consignées par l'appelant (journal technique : `logFailure('training', event)`). */
export const METHOD_LINE_UNREADABLE = 'program-method-line-unreadable';
export const METHOD_STATE_UNREADABLE = 'program-method-state-unreadable';
export type MethodReadEvent = typeof METHOD_LINE_UNREADABLE | typeof METHOD_STATE_UNREADABLE;

export interface ApplyMethodOptions {
  /**
   * PROG-0341, relecture (point 3) : mouvements d'une séance allégée, calculés à la clôture par l'appelant depuis les contraintes actives
   * (`isReducedSession` : décharge du cycle, inactivité, récupération basse) ; absent : aucun.
   */
  readonly reduced?: ReadonlySet<string>;
  readonly report?: (event: MethodReadEvent) => void;
}
