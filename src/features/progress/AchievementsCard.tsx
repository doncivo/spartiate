import { useEffect, useState } from 'react';
import { todayLocal } from '../../domain/clock';
import { achievements, type Achievement, type AchievementsResult, type StrengthScope } from '../../domain/training/achievements';
import { achievementDay, achievementText, scopeText, strengthRowText } from './achievementLabels';
import { STRENGTH_GROUPS } from '../../domain/training/config';
import type { FirstWeekday } from '../../domain/week';
import { formatAchievementDay, formatAchievementLoad, tAchievements } from '../../i18n/achievementsText';
import { tPlural } from '../../i18n/plural';
import { SEP } from '../../i18n/units';
import { Button } from '../../ui';
import { DisclosureRow } from '../../ui/DisclosureRow';
import { InfoTip } from '../../ui/InfoTip';
import { useAppContainer } from '../app/AppContainerContext';
import { useSyncedData } from '../sync/remoteChanges';
import { ACHIEVEMENT_TABLES, readAchievements } from './achievementsData';
import './progressBlocks.css';

/**
 * SUCCES-0340 (D-1056, D-1251 à D-1257, D-1332) : bloc « Succès » de Progrès › Entraînement, sous la constance. Recalculé depuis l'historique à chaque
 * lecture (aucune table) ; par famille, l'acquis le plus haut avec sa date et le prochain palier ; la liste complète derrière « › » ; règle
 * derrière ⓘ. Aucun partage ni classement (D-1058). Bloc à la demande à part (placé par l'hôte sous la constance), avec son catalogue de textes.
 */

type Load = { readonly status: 'loading' } | { readonly status: 'failed' } | { readonly status: 'ready'; readonly result: AchievementsResult; readonly pairs: ReadonlySet<string> };

const dateOf = (a: Achievement | undefined): string => (a === undefined ? '' : formatAchievementDay(achievementDay(a)));

function Families({ result, pairs }: { readonly result: AchievementsResult; readonly pairs: ReadonlySet<string> }) {
  const streakReached = result.list.find((a) => a.kind === 'streak');
  const cycleReached = result.list.find((a) => a.kind === 'cycles');
  const strengthScopes: readonly StrengthScope[] = ['global', ...STRENGTH_GROUPS];
  const strengthRows = strengthScopes.flatMap((scope) => {
    const level = result.strength.best.get(scope);
    const reached = result.list.find((a) => a.kind === 'strength' && a.scope === scope && a.level === level);
    return level === undefined || reached === undefined ? [] : [{ scope, level, reached }];
  });
  return (
    <>
      <ul className="ct-tprogress__list">
        <li className="ct-tprogress__row">
          <span className="ct-tprogress__name">{result.streak.best === 0 ? tAchievements('streakNone') : tPlural(tAchievements, result.streak.current, 'streakLineOne', 'streakLine', { best: result.streak.best })}</span>
          <span className="ct-tprogress__value">
            {[...(streakReached === undefined ? [] : [dateOf(streakReached)]), tPlural(tAchievements, result.streak.next, 'streakNextOne', 'streakNext')].join(SEP)}
          </span>
        </li>
        <li className="ct-tprogress__row">
          <span className="ct-tprogress__name">{result.cycles.count === 0 ? tAchievements('cyclesNone') : tPlural(tAchievements, result.cycles.count, 'cyclesLineOne', 'cyclesLine')}</span>
          <span className="ct-tprogress__value">
            {[...(cycleReached === undefined ? [] : [dateOf(cycleReached)]), tPlural(tAchievements, result.cycles.next, 'cyclesNextOne', 'cyclesNext')].join(SEP)}
          </span>
        </li>
      </ul>
      <h3 className="ct-today__eyebrow ct-section-title">{tAchievements('oneRmTitle')}</h3>
      {result.oneRm.length === 0 ? (
        <p className="ct-today__muted">{tAchievements('oneRmNone')}</p>
      ) : (
        <ul className="ct-tprogress__list">
          {result.oneRm.map((p) => {
            const pair = pairs.has(p.exerciseId);
            const top = p.reached.at(-1);
            return (
              <li key={p.exerciseId} className="ct-tprogress__row">
                <span className="ct-tprogress__name">{p.nameFr}</span>
                <span className="ct-tprogress__value">
                  {tAchievements('oneRmLine', { load: formatAchievementLoad(p.best ?? 0, pair), date: dateOf(top), next: formatAchievementLoad(p.next, pair) })}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <h3 className="ct-today__eyebrow ct-section-title">{tAchievements('strengthTitle')}</h3>
      {strengthRows.length === 0 ? (
        <p className="ct-today__muted">{tAchievements('strengthNone')}</p>
      ) : (
        <ul className="ct-tprogress__list">
          {strengthRows.map((row) => (
            <li key={row.scope} className="ct-tprogress__row">
              <span className="ct-tprogress__name">{scopeText(row.scope)}</span>
              <span className="ct-tprogress__value">{strengthRowText(row.level, dateOf(row.reached))}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** `firstWeekday` : réglage « Début de semaine », lu par l'hôte comme pour Progrès › Entraînement. */
export function AchievementsCard({ firstWeekday = 'monday' }: { readonly firstWeekday?: FirstWeekday }) {
  const container = useAppContainer();
  const today = todayLocal(container.clock);
  const synced = useSyncedData(ACHIEVEMENT_TABLES);
  const [state, setState] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    readAchievements(container.data, today, firstWeekday).then(
      (data) => {
        if (live) setState({ status: 'ready', result: achievements(data.input), pairs: data.pairs });
      },
      () => {
        if (live) setState({ status: 'failed' });
      },
    );
    return () => {
      live = false;
    };
  }, [container, today, synced, attempt, firstWeekday]);

  const title = tAchievements('title');
  return (
    <section className="ct-today__card ct-tprogress ct-flat" aria-labelledby="ct-tprogress-achievements">
      <div className="ct-pblock__head">
        <h2 id="ct-tprogress-achievements" className="ct-today__eyebrow ct-section-title">
          {title}
        </h2>
        <InfoTip subject={title} text={tAchievements('info')} />
      </div>
      {state.status === 'loading' ? (
        <p className="ct-today__muted" role="status">
          {tAchievements('loading')}
        </p>
      ) : state.status === 'failed' ? (
        <div role="alert">
          <p className="ct-today__text">{tAchievements('loadFailed')}</p>
          <Button
            variant="secondary"
            onClick={() => {
              setState({ status: 'loading' });
              setAttempt((n) => n + 1);
            }}
          >
            {tAchievements('retry')}
          </Button>
        </div>
      ) : (
        <>
          <Families result={state.result} pairs={state.pairs} />
          {state.result.list.length > 0 ? (
            <DisclosureRow title={tAchievements('allTitle', { n: state.result.list.length })}>
              <ul className="ct-tprogress__list">
                {state.result.list.map((a) => (
                  <li key={a.key} className="ct-tprogress__row">
                    {tAchievements('itemDate', { item: achievementText(a, state.pairs), date: dateOf(a) })}
                  </li>
                ))}
              </ul>
            </DisclosureRow>
          ) : null}
        </>
      )}
    </section>
  );
}
