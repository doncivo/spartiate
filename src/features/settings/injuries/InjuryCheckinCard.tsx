import { useCallback, useEffect, useState } from 'react';
import { todayLocal } from '../../../domain/clock';
import { CHECKIN_ANSWERS, dueCheckins, recordCheckin, type CheckinAnswer, type InjuriesValue } from '../../../domain/training/injuries';
import { tInjuries, type InjuriesTextKey } from '../../../i18n/injuriesText';
import { logFailure } from '../../../platform/desktop/log';
import { Button } from '../../../ui';
import { InfoTip } from '../../../ui/InfoTip';
import { useAppContainer } from '../../app/AppContainerContext';
import { useSyncedData } from '../../sync/remoteChanges';
import { loadInjuries, saveInjuries } from './injuriesStore';

/** Relecture 1 (point 1) : la carte se relit quand un lot appliqué touche les gênes. */
const SYNCED_TABLES = ['injury'] as const;
import { replanInjuryReminders } from './replan';
import './Injuries.css';

const ANSWER_KEY = { better: 'answerBetter', same: 'answerSame', worse: 'answerWorse', healed: 'answerHealed' } as const satisfies Record<CheckinAnswer, InjuriesTextKey>;

/**
 * Carte « Où en est ta gêne ? » d'Aujourd'hui (BLESSURES-b) : visible seulement quand une gêne active a 14 jours ou plus depuis son début ou sa
 * dernière réponse. Mieux / Pareil / Pire / Guérie : la réponse est tracée ; « Guérie » clôt la gêne ; aucune réponse = rien ne change. « Pire »
 * ne propose rien d'augmenter : une phrase prudente. Bloc chargé à la demande avec ses textes ; lecture impossible : la carte le dit avec « Réessayer » (SF-6).
 */
export function InjuryCheckinCard({ onChanged }: { readonly onChanged?: () => void } = {}) {
  const container = useAppContainer();
  const repos = container.data.repos;
  const today = todayLocal(container.clock);
  const [value, setValue] = useState<InjuriesValue | null>(null);
  const [worse, setWorse] = useState(false);
  const [failed, setFailed] = useState(false);
  const [unread, setUnread] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const synced = useSyncedData(SYNCED_TABLES);

  useEffect(() => {
    let live = true;
    void loadInjuries(repos).then(
      (read) => {
        if (!live) return;
        setValue(read);
        setUnread(false);
      },
      () => {
        if (!live) return;
        logFailure('injuries', 'checkin-read-failed');
        setUnread(true);
      },
    );
    return () => {
      live = false;
    };
  }, [repos, synced, attempt]);

  const answer = useCallback(
    async (id: string, choice: CheckinAnswer): Promise<void> => {
      if (value === null) return;
      try {
        const next = recordCheckin(value, id, choice, today);
        await saveInjuries(repos, value, next);
        setValue(next);
        setFailed(false);
        setWorse(choice === 'worse');
        replanInjuryReminders(container);
        onChanged?.();
      } catch {
        setFailed(true);
      }
    },
    [value, today, repos, container, onChanged],
  );

  const due = value === null ? [] : dueCheckins(value, today);
  const first = due[0];
  if (first === undefined && !worse && !unread) return null;
  return (
    <section className="ct-today__card ct-injuries" aria-label={tInjuries('checkinTitle')}>
      {first !== undefined && (
        <>
          <div className="ct-today__title-row">
            <h2 className="ct-today__eyebrow ct-section-title">{tInjuries('checkinTitle')}</h2>
            {/* TODAY-0321 (D-1013) : la phrase d'introduction derrière ⓘ. */}
            <InfoTip subject={tInjuries('checkinTitle')} text={tInjuries('checkinLead')} />
          </div>
          <div className="ct-injuries__answers">
            {CHECKIN_ANSWERS.map((choice) => (
              <Button key={choice} variant="secondary" onClick={() => void answer(first.id, choice)}>
                {tInjuries(ANSWER_KEY[choice])}
              </Button>
            ))}
          </div>
        </>
      )}
      {unread && (
        <>
          {first === undefined && <h2 className="ct-today__eyebrow ct-section-title">{tInjuries('checkinTitle')}</h2>}
          <p className="ct-today__muted" role="alert">
            {tInjuries('loadError')}
          </p>
          <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
            {tInjuries('retry')}
          </Button>
        </>
      )}
      {worse && <p className="ct-today__text" role="status">{tInjuries('worseAdvice')}</p>}
      {failed && <p className="ct-today__muted" role="alert">{tInjuries('checkinSaveError')}</p>}
    </section>
  );
}
