import { useEffect, useState } from 'react';
import type { WorkoutWithSets } from '../../../domain/training';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import { tMaxEffort } from '../../../i18n/maxEffortText';
import { progressionNumber } from '../../../i18n/progressionText';
import { logFailure } from '../../../platform/desktop/log';
import { loadRecalibrations, type RecalibrationLine } from './maxEffortData';

/**
 * MAX-0340 (Q-115 A, D-1250) : au résumé d'une séance effort maximal, « 1RM recalé : {ancien} → {nouveau} kg » par mouvement, et « hausse limitée
 * à 10 % » quand la borne a joué vers le haut. Aucun recalage : rien. Lecture impossible : rien d'affiché, échec journalisé.
 */
export function SummaryRecalibrations({ access, workout }: { readonly access: DataAccess; readonly workout: WorkoutWithSets }) {
  const [lines, setLines] = useState<readonly RecalibrationLine[]>([]);
  useEffect(() => {
    let alive = true;
    loadRecalibrations(access, workout).then(
      (found) => {
        if (alive) setLines(found);
      },
      (error: unknown) => logFailure('training', error),
    );
    return () => {
      alive = false;
    };
  }, [access, workout]);
  if (lines.length === 0) return null;
  return (
    <div className="ct-summary__card">
      <h3 id="ct-summary-recalibrated" className="ct-training__eyebrow ct-section-title">
        {tMaxEffort('title')}
      </h3>
      <ul className="ct-summary__records" aria-labelledby="ct-summary-recalibrated">
        {lines.map((l) => (
          <li key={l.exerciseId} className="ct-summary__record ct-summary__gap">
            <span className="ct-summary__record-name">{l.exerciseName}</span>
            <span className="ct-session__num">{tMaxEffort('recalibrated', { from: progressionNumber(l.fromKg), to: progressionNumber(l.toKg) })}</span>
            {l.bounded === 'up' ? <span>{tMaxEffort('capped')}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
