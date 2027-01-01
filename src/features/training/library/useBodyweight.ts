import { useEffect, useState } from 'react';
import { isAssistedEquipment } from '../../../domain/training/assisted';
import { currentBodyweightKg } from '../../../domain/training/bodyweight';
import type { Exercise } from '../../../domain/training/types';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import { logFailure } from '../../../platform/desktop/log';

/** Poids de corps (kg) pour le 1RM d'un exercice lesté ; null : aucune pesée, ou exercice ordinaire ; lecture en cours ou en échec. */
export type SheetBodyweight = number | null | 'loading' | 'error';

/** Q-222 B (D-1408) : poids de la tendance des pesées, lu seulement pour un exercice lesté ; échec journalisé et dit à l'écran. */
export function useBodyweight(access: DataAccess, exercise: Exercise): SheetBodyweight {
  const weighted = exercise.metric === 'load-reps' && (exercise.bodyweightFraction ?? 0) > 0 && !isAssistedEquipment(exercise.equipment);
  const [value, setValue] = useState<SheetBodyweight>('loading');
  useEffect(() => {
    if (!weighted) return undefined;
    let live = true;
    void (async () => {
      try {
        const recent = await (await access.repos.bodyWeights()).listRecent(400);
        if (live) setValue(currentBodyweightKg(recent.map((w) => ({ date: w.date, kg: w.kg }))));
      } catch (error) {
        logFailure('training', error);
        if (live) setValue('error');
      }
    })();
    return () => {
      live = false;
    };
  }, [access, weighted]);
  return weighted ? value : null;
}
