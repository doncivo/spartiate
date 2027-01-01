import { useCallback, useEffect, useState } from 'react';
import { todayLocal } from '../../domain/clock';
import { RATING_KINDS } from '../../domain/bodyProgress/measurements';
import { dueCheckins } from '../../domain/training/injuries';
import type { LocalDate } from '../../domain/types';
import type { RecoveryFactorRecord } from '../../db/repositories';
import { tToday } from '../../i18n/todayText';
import { tTracking } from '../../i18n/trackingText';
import { SEP } from '../../i18n/units';
import { DisclosureRow } from '../../ui/DisclosureRow';
import { logFailure } from '../../platform/desktop/log';
import { factorStatus } from '../recovery/FactorJournalCard';
import { loadInjuries } from '../settings/injuries/injuriesStore';
import { useSyncedData } from '../sync/remoteChanges';
import { useAppContainer } from './AppContainerContext';
import { lazyScreen } from './lazyScreens';
import './TodayScreen.css';

/** Corps du check-in (pas, notes, 9 cases, gêne), chargé à l'ouverture de la ligne seulement. */
const TodayCheckinBody = lazyScreen<{ readonly onChanged: () => void }>(() => import('./TodayCheckinBody').then((m) => ({ default: m.TodayCheckinBody })), undefined, { onDemand: true });

/**
 * TODAY-0321 (D-1012, D-1030) : « Check-in du matin », replié en une ligne de résumé (fatigue, sommeil, facteurs d'hier, gêne à préciser) ; il
 * s'ouvre au toucher. Ouvert : les pas, les notes du matin, les 9 cases « ce qui a compté hier » et la gêne. Bloc à la demande ; le corps l'est
 * encore une fois (jamais chargé avant l'ouverture). Une lecture impossible du résumé est dite (SF-6) : gêne « illisible », ou une phrase
 * si le reste manque ; le corps dit ses propres échecs.
 */
const DAY_MS = 86_400_000;
const yesterday = (day: string): LocalDate => new Date(Date.parse(`${day}T00:00:00.000Z`) - DAY_MS).toISOString().slice(0, 10) as LocalDate;

interface Summary {
  readonly ratings: readonly (number | null)[];
  readonly factors: RecoveryFactorRecord | null;
  /** `null` : gênes illisibles. */
  readonly injuryDue: boolean | null;
}

export function TodayCheckin() {
  const container = useAppContainer();
  const { repos } = container.data;
  const today = todayLocal(container.clock);
  const [summary, setSummary] = useState<Summary | 'failed' | null>(null);
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const synced = useSyncedData(['measurement', 'recovery_factor', 'injury']);
  const reread = useCallback(() => setVersion((n) => n + 1), []);

  // SF-6 : au repli, le résumé est relu (une lecture réussie entre-temps lève « illisible »).
  const toggle = useCallback(
    (next: boolean) => {
      setOpen(next);
      if (!next) reread();
    },
    [reread],
  );

  useEffect(() => {
    let live = true;
    void (async () => {
      const measurements = await repos.measurements();
      const ratings = await Promise.all(
        RATING_KINDS.map(async (kind) => {
          const record = await measurements.find(today, kind);
          return record === null || record === undefined || record.deletedAt !== null ? null : record.value;
        }),
      );
      const factors = await (await repos.recoveryFactors()).get(yesterday(today));
      const injuryDue = await loadInjuries(repos).then(
        (injuries) => dueCheckins(injuries, today).length > 0,
        (error: unknown) => {
          logFailure('today-checkin', error);
          return null;
        },
      );
      return { ratings, factors, injuryDue } as Summary;
    })().then(
      (read) => {
        if (live) setSummary(read);
      },
      (error: unknown) => {
        logFailure('today-checkin', error);
        if (live) setSummary('failed');
      },
    );
    return () => {
      live = false;
    };
  }, [repos, today, synced, version]);

  return (
    <section className="ct-today__card ct-checkin" aria-label={tToday('checkinTitle')}>
      <DisclosureRow title={tToday('checkinTitle')} onToggle={toggle}>
        <TodayCheckinBody onChanged={reread} />
      </DisclosureRow>
      {open || summary === null ? null : summary === 'failed' ? (
        <p className="ct-today__muted ct-checkin__summary" role="alert">
          {tToday('checkinUnread')}
        </p>
      ) : (
        <p className="ct-today__muted ct-checkin__summary">
          {[
            ...RATING_KINDS.map((kind, index) => {
              const value = summary.ratings[index] ?? null;
              return `${tToday(kind === 'note_fatigue' ? 'checkinFatigue' : 'checkinSleep')} ${value === null ? tTracking('ratingUnset') : tTracking('ratingCurrent', { n: value })}`;
            }),
            `${tToday('checkinFactors')} ${factorStatus(summary.factors)}`,
            ...(summary.injuryDue === false ? [] : [`${tToday('checkinInjury')} ${tToday(summary.injuryDue === null ? 'checkinInjuryUnread' : 'checkinInjuryDue')}`]),
          ].join(SEP)}
        </p>
      )}
    </section>
  );
}

