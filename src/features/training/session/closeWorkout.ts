import type { BodyLoad } from '../../../domain/training/estimate1rm';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import type { ClosedWorkout, CloseOptions } from '../../../db/repositories/workoutRepository';
import { logFailure } from '../../../platform/desktop/log';
import { reportRead } from '../historyReport';
import { announceLocalChanges } from '../../sync/remoteChanges';

/**
 * MAX-0340 (Q-175 A, D-1355) : poids de corps des exercices lestés d'une séance effort maximal, lus avant la transaction. Lecture impossible :
 * journalisée, la séance se clôture quand même (la semaine 1 relit le 1RM d'un lesté dans l'historique, jamais dans le repère enregistré).
 */
async function bodyLoadsOf(access: DataAccess, workoutId: string): Promise<ReadonlyMap<string, BodyLoad> | undefined> {
  try {
    const workout = await (await access.repos.workouts()).get(workoutId);
    if (workout?.maxEffort !== true) return undefined;
    return await (await import('../maxEffort/maxEffortData')).maxEffortBodyLoads(access, workout.sets.map((s) => s.exerciseId));
  } catch (error) {
    logFailure('training', error);
    return undefined;
  }
}

/**
 * Clôture d'une séance, partagée par « Terminer la séance » (écran de séance) et « Terminer » du bandeau « restée ouverte » (FIX-0320a, D-1014) :
 * une transaction (clôture, question de routine en attente, recalibrage « Facile »), puis les cartes montées se relisent.
 */
export async function closeWorkout(access: DataAccess, workoutId: string, options?: CloseOptions): Promise<ClosedWorkout> {
  const bodyLoads = await bodyLoadsOf(access, workoutId);
  const closed = await access.transaction(async (repos) => {
    const result = await (await repos.workouts()).close(workoutId, options);
    // 0.2.4 point 6 : la question de routine attend sa réponse même si l'app est fermée pendant le résumé (même transaction que la clôture).
    if (!result.alreadyClosed) await repos.settings.set('training.routineUpdateAsk', result.routineDiff.hasChanges ? workoutId : null);
    // I2-01 (relecture de la #61, point B) : recalibrage « Facile » consigné à la clôture seulement, dans la même transaction.
    if (!result.alreadyClosed) await (await repos.progression()).applyClosedWorkout(workoutId, reportRead, bodyLoads);
    return result;
  });
  // FIX-0243 : les cartes déjà montées (nutrition, « Séance du jour ») se relisent ; la séance close est lisible (transaction faite).
  if (!closed.alreadyClosed) announceLocalChanges(['workout', 'workout_set']);
  return closed;
}
