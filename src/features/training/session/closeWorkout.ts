import type { DataAccess } from '../../../db/repositories/dataAccess';
import type { ClosedWorkout, CloseOptions } from '../../../db/repositories/workoutRepository';
import { logFailure } from '../../../platform/desktop/log';
import { announceLocalChanges } from '../../sync/remoteChanges';

/**
 * Clôture d'une séance, partagée par « Terminer la séance » (écran de séance) et « Terminer » du bandeau « restée ouverte » (FIX-0320a, D-1014) :
 * une transaction (clôture, question de routine en attente, recalibrage « Facile »), puis les cartes montées se relisent.
 */
export async function closeWorkout(access: DataAccess, workoutId: string, options?: CloseOptions): Promise<ClosedWorkout> {
  const closed = await access.transaction(async (repos) => {
    const result = await (await repos.workouts()).close(workoutId, options);
    // 0.2.4 point 6 : la question de routine attend sa réponse même si l'app est fermée pendant le résumé (même transaction que la clôture).
    if (!result.alreadyClosed) await repos.settings.set('training.routineUpdateAsk', result.routineDiff.hasChanges ? workoutId : null);
    // I2-01 (relecture de la #61, point B) : recalibrage « Facile » consigné à la clôture seulement, dans la même transaction.
    if (!result.alreadyClosed) await (await repos.progression()).applyClosedWorkout(workoutId, (event) => logFailure('training', event));
    // PROG-0341 (ADR 0021) : état de méthode des programmes connus (TM, palier, échecs, semaine du 5/3/1), dans la même transaction.
    if (!result.alreadyClosed) await (await repos.programMethods()).applyClosedWorkout(workoutId);
    return result;
  });
  // FIX-0243 : les cartes déjà montées (nutrition, « Séance du jour ») se relisent ; la séance close est lisible (transaction faite).
  if (!closed.alreadyClosed) announceLocalChanges(['workout', 'workout_set']);
  return closed;
}
