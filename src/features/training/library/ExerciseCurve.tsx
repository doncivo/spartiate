import type { Exercise } from '../../../domain/training/types';
import type { LocalDate } from '../../../domain/types';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import type { Held } from '../loadDisplay';

/** COURBE-0330 : stub des tests rouges. */
export interface ExerciseCurveProps {
  readonly access: DataAccess;
  readonly exercise: Exercise;
  readonly held: Held;
  readonly today: LocalDate;
}

export function ExerciseCurve(_props: ExerciseCurveProps) {
  return null;
}

export default ExerciseCurve;
