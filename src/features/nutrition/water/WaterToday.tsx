import { useEffect, useState } from 'react';
import { nowLocalTime } from '../../../domain/clock';
import type { LocalDate } from '../../../domain/types';
import { formatInt } from '../../../i18n/nutritionText';
import { tWater } from '../../../i18n/nutritionWaterText';
import { Button } from '../../../ui';
import { EmptyLine } from '../../../ui/EmptyLine';
import { useAppContainer } from '../../app/AppContainerContext';
import { useSyncedData } from '../../sync/remoteChanges';
import { loadWaterDay, type WaterDayView } from './waterUseCases';

type Load = { readonly status: 'loading' } | { readonly status: 'failed' } | ({ readonly status: 'ready' } & WaterDayView);

/**
 * « Eau » du bloc Nutrition d'Aujourd'hui (EAU-0330, BL-208, D-1026) : « + Verre de 250 ml » d'un geste, total du jour sur la cible ; jour sans verre :
 * « aucun verre saisi » (jamais 0). Un verre ajouté par erreur : « Annuler le dernier verre » le retire du total et le dit, « Rétablir » le remet (la
 * ligne n'est jamais effacée). Chargé avec la carte, à la demande (jamais dans le départ). Écriture refusée : dite, rien n'est affiché comme saisi.
 */
export function WaterToday({ today }: { readonly today: LocalDate }) {
  const container = useAppContainer();
  const { data, clock } = container;
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [undone, setUndone] = useState<{ readonly id: string; readonly ml: number } | null>(null);
  const [error, setError] = useState<'writeFailed' | 'undoFailed' | null>(null);
  const [version, setVersion] = useState(0);
  const synced = useSyncedData(['water_intake']);

  useEffect(() => {
    let live = true;
    void loadWaterDay(data, today).then(
      (view) => {
        if (live) setLoad({ status: 'ready', ...view });
      },
      () => {
        if (live) setLoad({ status: 'failed' });
      },
    );
    return () => {
      live = false;
    };
  }, [data, today, synced, version]);

  if (load.status === 'loading') return null;
  if (load.status === 'failed') return <EmptyLine>{tWater('readFailed')}</EmptyLine>;
  const { settings, totalMl, last } = load;

  const add = async (): Promise<void> => {
    setError(null);
    try {
      await (await data.repos.waterIntakes()).add({ date: today, time: nowLocalTime(clock), ml: settings.glassMl });
      setUndone(null);
      setVersion((v) => v + 1);
    } catch {
      setError('writeFailed');
    }
  };
  const undo = async (): Promise<void> => {
    if (last === null) return;
    setError(null);
    try {
      if (await (await data.repos.waterIntakes()).remove(last.id)) setUndone({ id: last.id, ml: last.ml });
      setVersion((v) => v + 1);
    } catch {
      setError('undoFailed');
    }
  };
  const restore = async (): Promise<void> => {
    if (undone === null) return;
    setError(null);
    try {
      await (await data.repos.waterIntakes()).restore(undone.id);
      setUndone(null);
      setVersion((v) => v + 1);
    } catch {
      setError('undoFailed');
    }
  };

  return (
    <div role="group" aria-label={tWater('title')} className="ct-today__menu">
      {totalMl === null ? (
        <>
          <EmptyLine>{tWater('none')}</EmptyLine>
          <p className="ct-today__muted">{tWater('target', { target: formatInt(settings.targetMl) })}</p>
        </>
      ) : (
        <p className="ct-today__muted">{tWater('total', { total: formatInt(totalMl), target: formatInt(settings.targetMl) })}</p>
      )}
      <Button variant="secondary" fullWidth onClick={() => void add()}>
        {tWater('add', { ml: formatInt(settings.glassMl) })}
      </Button>
      {last === null ? null : (
        <Button variant="secondary" fullWidth onClick={() => void undo()}>
          {tWater('undoLast')}
        </Button>
      )}
      {undone === null ? null : (
        <p role="status" className="ct-today__muted">
          {tWater('undone', { ml: formatInt(undone.ml) })}{' '}
          <Button variant="secondary" onClick={() => void restore()}>
            {tWater('restore')}
          </Button>
        </p>
      )}
      {error === null ? null : <p role="alert">{tWater(error)}</p>}
    </div>
  );
}
