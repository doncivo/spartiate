import { useEffect, useState } from 'react';
import { waterWeek, type WaterWeek as Week } from '../../../domain/nutrition/water';
import { addDays } from '../../../domain/localDate';
import type { LocalDate } from '../../../domain/types';
import { formatDayShort, formatInt } from '../../../i18n/nutritionText';
import { tWater } from '../../../i18n/nutritionWaterText';
import { SEP } from '../../../i18n/units';
import { useAppContainer } from '../../app/AppContainerContext';
import { useSyncedData } from '../../sync/remoteChanges';
import { loadWaterSettings } from './waterUseCases';

type Load = { readonly status: 'loading' } | { readonly status: 'failed' } | { readonly status: 'ready'; readonly week: Week; readonly targetMl: number };

/**
 * Eau des 7 derniers jours dans Nutrition › Bilan (EAU-0330, BL-208, D-1026) : du plus ancien au jour en cours, un total par jour, « cible atteinte »,
 * moyenne des SEULS jours saisis. Un jour sans verre dit « aucun verre », jamais 0 ml. Calculs dans `src/domain/nutrition/water`.
 */
export function WaterWeek({ today }: { readonly today: LocalDate }) {
  const { data } = useAppContainer();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const synced = useSyncedData(['water_intake']);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const [settings, glasses] = await Promise.all([loadWaterSettings(data), data.repos.waterIntakes().then((repo) => repo.listBetween(addDays(today, -6), today))]);
        if (live) setLoad({ status: 'ready', week: waterWeek(glasses, today, settings.targetMl), targetMl: settings.targetMl });
      } catch {
        if (live) setLoad({ status: 'failed' });
      }
    })();
    return () => {
      live = false;
    };
  }, [data, today, synced]);

  if (load.status === 'loading') return null;
  return (
    <section className="ct-nutrition__card ct-flat" aria-labelledby="ct-nutrition-water-week">
      <h2 id="ct-nutrition-water-week" className="ct-nutrition__eyebrow ct-section-title">
        {tWater('weekTitle')}
      </h2>
      {load.status === 'failed' ? (
        <p className="ct-nutrition__muted">{tWater('readFailed')}</p>
      ) : (
        <>
          <p className="ct-nutrition__muted">{tWater('weekTarget', { target: formatInt(load.targetMl) })}</p>
          <ul className="ct-nutrition__list" aria-label={tWater('weekLabel')}>
            {load.week.days.map((day) => (
              <li key={day.date} className="ct-nutrition__num">
                <span>{formatDayShort(day.date)}</span>
                {SEP}
                <span>{day.ml === null ? tWater('weekNone') : tWater('weekMl', { ml: formatInt(day.ml) })}</span>
                {day.reached ? `${SEP}${tWater('weekReached')}` : ''}
              </li>
            ))}
          </ul>
          <p className="ct-nutrition__muted">{load.week.averageMl === null ? tWater('weekNoAverage') : tWater('weekAverage', { avg: formatInt(load.week.averageMl) })}</p>
        </>
      )}
    </section>
  );
}
