import { DEFAULT_PROGRESSION_CONFIG } from '../../../domain/training/config';
import { loadGrid } from '../../../domain/training/loadGrid';
import { gridStepUp, methodPlanFor, readLineMethod, wendlerRoutineWeek, emptyMethodState, type MethodLineInput, type MethodPlan } from '../../../domain/training/methodEngine';
import type { Exercise, ProgressionEquipment } from '../../../domain/training/types';
import type { DataAccess } from '../../../db/repositories/dataAccess';

/**
 * PROG-0341 (ADR 0021) : contexte de méthode d'un exercice dans une séance démarrée depuis une routine issue d'un programme connu. Module chargé
 * avec la séance (jamais au départ). Lit le jour de routine de la séance, les lignes de l'exercice et l'état de méthode de la routine.
 *
 * - `plan` : séries de la méthode (null : aucune ligne à méthode d'état, le moteur du § 11 garde la main) ;
 * - `minIncrementKg` : hausse minimale publiée d'une ligne en double progression (D-1291) ;
 * - `unreadable` : une ligne ou un état de la routine est illisible (dit à l'écran, la ligne passe en double progression).
 */
export interface MethodContext {
  readonly plan: MethodPlan | null;
  readonly minIncrementKg: number | null;
  readonly unreadable: boolean;
}

export const NO_METHOD: MethodContext = { plan: null, minIncrementKg: null, unreadable: false };

export async function loadMethodContext(
  access: DataAccess,
  workout: { readonly routineId: string | null; readonly routineDayId: string | null },
  exerciseId: string,
  exercise: Exercise | undefined,
  equipment: ProgressionEquipment | null,
): Promise<MethodContext> {
  if (workout.routineId === null || workout.routineDayId === null) return NO_METHOD;
  const tree = await (await access.repos.trainingRoutines()).get(workout.routineId);
  const day = tree?.days.find((d) => d.id === workout.routineDayId);
  if (!tree || !day) return NO_METHOD;
  let unreadable = false;
  const read = (raw: string | null | undefined) => {
    const r = readLineMethod(raw);
    if (r.unreadable) unreadable = true;
    return r.method;
  };
  const lines: MethodLineInput[] = [];
  for (const l of [...day.exercises].sort((a, b) => a.position - b.position)) {
    if (l.exerciseId !== exerciseId) continue;
    const method = read(l.methodPrescription);
    if (method !== null) lines.push({ method, sets: l.sets, repMin: l.repMin, repMax: l.repMax });
  }
  if (lines.length === 0) return { ...NO_METHOD, unreadable };
  const increment = lines.find((l) => l.method.kind === 'double-progression');
  const minIncrementKg = increment?.method.kind === 'double-progression' ? increment.method.incrementKg : null;
  if (lines.every((l) => l.method.kind === 'double-progression')) return { plan: null, minIncrementKg, unreadable };
  const { states, unreadable: badStates } = await (await access.repos.programMethods()).states(tree.id);
  const mainIds = new Set(tree.days.flatMap((d) => d.exercises.filter((l) => readLineMethod(l.methodPrescription).method?.kind === 'wendler-main').map((l) => l.exerciseId)));
  const mainStates = [...mainIds].map((id) => states.find((s) => s.slot === 'tm' && s.exerciseId === id) ?? emptyMethodState(id, 'tm'));
  const loads = exercise === undefined ? null : (loadGrid(exercise.equipment, equipment)?.loads ?? null);
  const plan = methodPlanFor(exerciseId, lines, (id, slot) => states.find((s) => s.exerciseId === id && s.slot === slot) ?? null, {
    routineWeek: wendlerRoutineWeek(mainStates),
    stepUp: gridStepUp(loads, DEFAULT_PROGRESSION_CONFIG),
  });
  return { plan, minIncrementKg, unreadable: unreadable || badStates > 0 };
}
