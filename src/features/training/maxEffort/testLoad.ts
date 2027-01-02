import { tMaxEffort } from '../../../i18n/maxEffortText';
import { formatExerciseLoad } from '../../../i18n/trainingText';
import type { MaxEffortMovement } from './maxEffortData';

/** Charge du test : « 80 kg », « 2 × 26 kg », « lest 33 kg », « poids du corps ». */
export function testLoad(m: Pick<MaxEffortMovement, 'loadKg' | 'held' | 'ballast'>): string {
  if (!m.ballast) return formatExerciseLoad(m.loadKg, m.held);
  return m.loadKg === 0 ? tMaxEffort('bodyOnly') : tMaxEffort('ballast', { load: formatExerciseLoad(m.loadKg, m.held) });
}
