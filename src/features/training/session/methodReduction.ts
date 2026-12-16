import { isReducedMethodInput } from '../../../domain/training/methodEngine';
import { prescriptionInputOf, routineLineTarget } from '../../../domain/training/prescriptionInput';
import type { Exercise } from '../../../domain/training';
import type { IsoDateTime } from '../../../domain/types';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import { logFailure } from '../../../platform/desktop/log';
import { loadCurrentCycle, localDayOf } from '../cycle/currentCycle';
import { parseSessionLink, sessionRoutineId } from '../cycle/sessionLink';
import { loadTrainingContent } from '../content';
import { loadPrescriptionContext } from './prescriptionContext';
import { loadRedDay } from './redDayState';

/**
 * PROG-0341, relecture de la #362 (point 3) : mouvements à méthode d'une séance ALLÉGÉE, calculés à la clôture depuis les contraintes actives,
 * comme la séance les a lues à son début : décharge du cycle suivi (séance issue de sa routine), inactivité (historique clos), récupération basse
 * d'une journée rouge acceptée. Jamais depuis l'existence d'une décision enregistrée. Une lecture impossible est consignée (journal technique) et
 * le mouvement compte comme une séance ordinaire (la méthode avance ; jamais un échec silencieux).
 */
export async function reducedMethodExercises(
  access: DataAccess,
  workout: { readonly id: string; readonly startedAt: IsoDateTime; readonly routineId: string | null },
  exerciseIds: readonly string[],
): Promise<ReadonlySet<string>> {
  const reduced = new Set<string>();
  if (workout.routineId === null || exerciseIds.length === 0) return reduced;
  const [content, customs, cycle, rawLink, redDay] = await Promise.all([
    loadTrainingContent().catch((error: unknown) => (logFailure('training', error), null)),
    (async () => (await access.repos.exercises()).list({ includeDeleted: true }))().catch((error: unknown) => (logFailure('training', error), [])),
    loadCurrentCycle(access, localDayOf(Date.parse(workout.startedAt))).catch((error: unknown) => (logFailure('training', error), null)),
    access.repos.settings.get('training.cycleSession').catch(() => null),
    loadRedDay(access, { id: workout.id, startedAt: workout.startedAt }).catch((error: unknown) => (logFailure('training', error), null)),
  ]);
  const link = parseSessionLink(rawLink);
  const ofCycle = cycle !== null && sessionRoutineId({ id: workout.id, routineId: workout.routineId }, link) === cycle.record.routineId;
  const deload = ofCycle && cycle.state.phase === 'active' && cycle.state.kind === 'deload';
  const exerciseOf = (id: string): Exercise | undefined => content?.catalog.get(id) ?? customs.find((c) => c.id === id);
  for (const exerciseId of exerciseIds) {
    try {
      const exercise = exerciseOf(exerciseId);
      const context = await loadPrescriptionContext(access, exerciseId, exercise, (id) => exerciseOf(id)?.muscles ?? []);
      const input = prescriptionInputOf({
        exerciseId,
        exercise,
        context,
        equipment: null,
        target: routineLineTarget({ sets: 1, repMin: 5, repMax: 5 }, null),
        now: workout.startedAt,
        recovery: redDay?.snapshot ?? null,
        deload,
        positionRank: 1,
        utcOffsetMinutes: -new Date(Date.parse(workout.startedAt)).getTimezoneOffset(),
      });
      if (isReducedMethodInput(input)) reduced.add(exerciseId);
    } catch (error) {
      logFailure('training', error);
    }
  }
  return reduced;
}
