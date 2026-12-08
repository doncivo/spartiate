import { useEffect, useState } from 'react';
import { todayLocal } from '../../domain/clock';
import type { LocalDate } from '../../domain/types';
import { tPlural } from '../../i18n/plural';
import { tRecovery } from '../../i18n/recoveryText';
import { formatLocaleNumber } from '../../i18n/units';
import { useAppContainer } from '../app/AppContainerContext';
import { stepsSummary, type StepsSummary } from './display';
import './RecoveryToday.css';

/**
 * TODAY-0321 (D-1020) : « Pas » quitte la carte Récupération d'Aujourd'hui et passe dans le check-in du matin. Mêmes données et mêmes textes
 * qu'avant (`stepsToday`, `stepsAverage`, `stepsNone`, `stepsOnPhone`) : les pas viennent de `recovery_sample`, local à l'iPhone ; le PC le dit.
 * Bloc à la demande (ouvert avec le check-in), jamais dans le départ.
 */
const DAY_MS = 86_400_000;
const shift = (day: string, delta: number): LocalDate => new Date(Date.parse(`${day}T00:00:00.000Z`) + delta * DAY_MS).toISOString().slice(0, 10) as LocalDate;

type Load = { readonly status: 'loading' | 'failed' } | { readonly status: 'ready'; readonly steps: StepsSummary | null };

export function RecoverySteps() {
  const container = useAppContainer();
  const phone = container.platform.os === 'ios';
  const today = todayLocal(container.clock);
  const [load, setLoad] = useState<Load>({ status: 'loading' });

  useEffect(() => {
    if (!phone) return undefined;
    let live = true;
    void (async () => {
      const samples = await container.data.repos.recoverySamples();
      const window = await samples.listWindow('pas', `${shift(today, -6)}T00:00:00.000Z`, `${today}T23:59:59.999Z`);
      return stepsSummary(window, today);
    })().then(
      (steps) => {
        if (live) setLoad({ status: 'ready', steps });
      },
      () => {
        if (live) setLoad({ status: 'failed' });
      },
    );
    return () => {
      live = false;
    };
  }, [container, phone, today]);

  const steps = load.status === 'ready' ? load.steps : null;
  return (
    <section className="ct-recovery__steps" aria-label={tRecovery('stepsTitle')}>
      <h3 className="ct-today__eyebrow ct-section-title">{tRecovery('stepsTitle')}</h3>
      {!phone ? (
        <p className="ct-today__muted">{tRecovery('stepsOnPhone')}</p>
      ) : load.status === 'failed' ? (
        <p className="ct-today__muted" role="alert">
          {tRecovery('loadFailed')}
        </p>
      ) : load.status === 'loading' ? null : steps === null || steps.average === null ? (
        <p className="ct-today__muted">{tRecovery('stepsNone')}</p>
      ) : (
        <dl className="ct-today__rows">
          <div className="ct-today__row ct-today__row--kv">
            <dt>{tRecovery('stepsToday')}</dt>
            <dd>{steps.today === null ? tRecovery('stepsTodayUnknown') : `${formatLocaleNumber(steps.today)} ${tRecovery('stepsUnit')}`}</dd>
          </div>
          <div className="ct-today__row ct-today__row--kv">
            <dt>{steps.knownDays < 7 ? tPlural(tRecovery, steps.knownDays, 'stepsAveragePartialOne', 'stepsAveragePartial') : tRecovery('stepsAverage')}</dt>
            <dd>{`${formatLocaleNumber(steps.average)} ${tRecovery('stepsUnit')}`}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}
