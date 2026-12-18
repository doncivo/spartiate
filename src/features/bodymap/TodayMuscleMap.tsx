import { useEffect, useState } from 'react';
import { muscleRecoveryPercentAt } from '../../domain/recovery/muscleRecovery';
import { recoveryTier, recoveryZones, type BodyZone } from '../../domain/training/bodyMap';
import type { LocalDate } from '../../domain/types';
import { tBodyMap } from '../../i18n/bodyMapText';
import { formatTime } from '../../i18n/format';
import { tRecovery } from '../../i18n/recoveryText';
import { formatLocaleNumber, INTL_LOCALE } from '../../i18n/units';
import { Button } from '../../ui';
import { useAppContainer } from '../app/AppContainerContext';
import { useSyncedData } from '../sync/remoteChanges';
import { BodyMapFigure } from './BodyMapFigure';

/**
 * CARTE-0340 (D-1052, D-1238, D-1239, D-1243) : Aujourd'hui › Récupération › « Par muscle ». Bloc chargé à l'ouverture de la ligne (import
 * dynamique depuis RecoveryToday, hors du départ) avec son catalogue. Lecture seule des lignes `muscle_recovery` du jour du résumé affiché ;
 * pourcentage relu à l'heure (C-062). Une ligne de texte par muscle, ou par zone sans séance récente, sous la silhouette.
 */
interface Line {
  readonly muscleId: string;
  readonly name: string;
  readonly percent: number;
  readonly readyAt: string;
}
type Load = { readonly status: 'loading' } | { readonly status: 'failed' } | { readonly status: 'ready'; readonly lines: readonly Line[] };

const weekday = new Intl.DateTimeFormat(INTL_LOCALE, { weekday: 'long' });
const pad = (n: number): string => String(n).padStart(2, '0');

/** « mercredi 10:00 » : jour de la semaine et heure locales du 100 % (au plus 6 jours plus tard : le jour suffit). */
function readyText(iso: string): { readonly weekday: string; readonly time: string } {
  const at = new Date(iso);
  return { weekday: weekday.format(at), time: formatTime(`${pad(at.getHours())}:${pad(at.getMinutes())}`) };
}

export function TodayMuscleMap({ day }: { readonly day: LocalDate }) {
  const container = useAppContainer();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  // Lignes reçues de l'autre appareil (le PC lit celles de l'iPhone) : relues sans refermer la ligne.
  const synced = useSyncedData(['muscle_recovery']);

  useEffect(() => {
    let live = true;
    const nowIso = new Date(container.clock.nowMs()).toISOString();
    Promise.all([container.data.repos.recovery().then((repo) => repo.listMuscles(day)), import('../../../content/exercises/muscles.json')]).then(
      ([rows, catalog]) => {
        const names = new Map((catalog.default as { readonly muscles: readonly { readonly id: string; readonly nameFr: string }[] }).muscles.map((m) => [m.id, m.nameFr]));
        const lines = rows.map((r): Line => ({ muscleId: r.muscleId, name: names.get(r.muscleId) ?? r.muscleId, percent: muscleRecoveryPercentAt(r, nowIso), readyAt: r.readyAt }));
        if (live) setLoad({ status: 'ready', lines });
      },
      () => {
        if (live) setLoad({ status: 'failed' });
      },
    );
    return () => {
      live = false;
    };
  }, [container, day, attempt, synced]);

  if (load.status === 'loading') {
    return (
      <p role="status" className="ct-today__muted">
        {tRecovery('loading')}
      </p>
    );
  }
  if (load.status === 'failed') {
    return (
      <div role="alert">
        <p className="ct-today__text">{tRecovery('loadFailed')}</p>
        <Button
          variant="secondary"
          onClick={() => {
            setLoad({ status: 'loading' });
            setAttempt((n) => n + 1);
          }}
        >
          {tRecovery('retry')}
        </Button>
      </div>
    );
  }

  const zones = recoveryZones(load.lines);
  const tiers: Partial<Record<BodyZone, string>> = Object.fromEntries(zones.map((z) => [z.zone, z.tier ?? 'none']));
  return (
    <div className="ct-bodymap__panel">
      <BodyMapFigure tiers={tiers} />
      <ul className="ct-bodymap__list" aria-label={tRecovery('muscleMapRow')}>
        {zones.flatMap((z) => {
          if (z.muscles.length === 0) return [<li key={z.zone}>{tBodyMap('zoneNoSession', { zone: tBodyMap(`zone_${z.zone}`) })}</li>];
          return [...z.muscles]
            .sort((a, b) => a.name.localeCompare(b.name, INTL_LOCALE))
            .map((m) => {
              const level = recoveryTier(m.percent) ?? 'spare';
              const params = { muscle: m.name, percent: formatLocaleNumber(m.percent), tier: tBodyMap(`recovery_${level}`) };
              const text = level === 'recovered' ? tBodyMap('muscleLine', params) : tBodyMap('muscleLineReady', { ...params, ...readyText(m.readyAt) });
              return <li key={m.muscleId}>{text}</li>;
            });
        })}
      </ul>
    </div>
  );
}
