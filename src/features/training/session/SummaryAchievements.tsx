import { useEffect, useState } from 'react';
import { achievements, condense, newAchievements, withoutWorkout, type Achievement } from '../../../domain/training/achievements';
import type { IsoDateTime } from '../../../domain/types';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import { tAchievements } from '../../../i18n/achievementsText';
import { getFirstWeekday } from '../../../i18n/formatPrefs';
import { tPlural } from '../../../i18n/plural';
import { logFailure } from '../../../platform/desktop/log';
import { achievementText } from '../../progress/achievementLabels';
import { readAchievements } from '../../progress/achievementsData';
import { localDayOf } from '../../progress/constancyData';

/**
 * SUCCES-0340 (D-1255) : une ligne « Nouveau succès : … » dans le résumé de fin de séance, aucune notification. Succès nouveaux = présents
 * dans le calcul avec la séance close, absents du calcul sans elle (`withoutWorkout`). Les cycles terminés se ferment au bilan, jamais par une
 * séance : ils ne sont pas annoncés ici (Progrès les montre). Lecture impossible : rien n'est affiché, l'échec est journalisé et Progrès › Entraînement le dit.
 */
export function SummaryAchievements({ access, workoutId, startedAt, endedAt }: { readonly access: DataAccess; readonly workoutId: string; readonly startedAt: IsoDateTime; readonly endedAt: IsoDateTime }) {
  const [news, setNews] = useState<{ readonly list: readonly Achievement[]; readonly pairs: ReadonlySet<string> } | null>(null);
  useEffect(() => {
    let alive = true;
    readAchievements(access, localDayOf(Date.parse(endedAt)), getFirstWeekday()).then(
      (data) => {
        const after = achievements(data.input).list;
        const before = achievements(withoutWorkout(data.input, workoutId, localDayOf(Date.parse(startedAt)))).list;
        if (alive) setNews({ list: condense(newAchievements(after, before)), pairs: data.pairs });
      },
      (error: unknown) => logFailure('training', error),
    );
    return () => {
      alive = false;
    };
  }, [access, workoutId, startedAt, endedAt]);
  if (news === null || news.list.length === 0) return null;
  const list = news.list.map((a) => achievementText(a, news.pairs)).join(tAchievements('summaryJoin'));
  return (
    <p className="ct-session__block-title" role="status">
      {tPlural(tAchievements, news.list.length, 'summaryOne', 'summaryMany', { list })}
    </p>
  );
}
