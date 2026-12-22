import { useState } from 'react';
import { DEFAULT_PROGRESSION_CONFIG } from '../../../domain/training/config';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import { tMaxEffort } from '../../../i18n/maxEffortText';
import { tTraining } from '../../../i18n/trainingText';
import { logFailure } from '../../../platform/desktop/log';
import { Button } from '../../../ui';
import { InfoTip } from '../../../ui/InfoTip';
import { ignoreMaxEffort, startMaxEffort, type MaxEffortProposal } from './maxEffortData';

/**
 * MAX-0340 (D-1245, D-1249, D-1250) : carte « Séance effort maximal » d'Aujourd'hui, à la place de « Séance du jour » pendant la fenêtre. Proposée,
 * jamais imposée : « Lancer la séance » (ou « Saisir la séance ici » sur PC) et « Ignorer » (refus publié sur le cycle, la carte d'avant revient).
 * Récupération basse : reportée, sans bouton de séance effort maximal ni « Alléger » ; « Commencer une séance » reste.
 */
export function MaxEffortCard({
  access,
  proposal,
  pc,
  onStarted,
  onIgnored,
  onOther,
}: {
  readonly access: DataAccess;
  readonly proposal: MaxEffortProposal;
  readonly pc: boolean;
  readonly onStarted: () => void;
  readonly onIgnored: () => void;
  readonly onOther: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = async (action: () => Promise<void>, done: () => void): Promise<void> => {
    setBusy(true);
    setFailed(false);
    try {
      await action();
      done();
    } catch (error) {
      logFailure('training', error);
      setFailed(true);
      setBusy(false);
    }
  };
  const launchLabel = pc ? tTraining('sessionEnterHere') : tTraining('sessionLaunch');
  return (
    <section className="ct-today__card ct-session-card" aria-labelledby="ct-max-effort-title">
      <h2 id="ct-max-effort-title" className="ct-today__eyebrow ct-section-title">
        {tMaxEffort('title')}
      </h2>
      {proposal.kind === 'postponed' ? (
        <div className="ct-session-card__body">
          <p className="ct-today__muted">
            {tMaxEffort('postponed')}{' '}
            <InfoTip
              subject={tMaxEffort('postponed')}
              text={proposal.recovery === null ? tMaxEffort('info') : tMaxEffort('postponedInfo', { score: Math.round(proposal.recovery), threshold: DEFAULT_PROGRESSION_CONFIG.lowRecovery })}
            />
          </p>
          <Button fullWidth variant="secondary" onClick={onOther}>
            {tTraining('sessionStart')}
          </Button>
        </div>
      ) : (
        <>
          <div className="ct-session-card__body">
            <p className="ct-today__muted">
              {tMaxEffort('subtitle')} <InfoTip subject={tMaxEffort('title')} text={tMaxEffort('info')} />
            </p>
            <p className="ct-session-card__name">{proposal.dayName}</p>
            <ul className="ct-session-card__list" aria-label={tMaxEffort('exercises')}>
              {proposal.names.map((name) => (
                <li key={name} className="ct-session-card__row">
                  <span className="ct-session-card__exercise">{name}</span>
                </li>
              ))}
            </ul>
          </div>
          {failed ? (
            <p className="ct-training__error" role="alert">
              {tMaxEffort('error')}
            </p>
          ) : null}
          <Button fullWidth disabled={busy} onClick={() => void run(() => startMaxEffort(access, proposal), onStarted)}>
            {launchLabel}
          </Button>
          <Button fullWidth variant="secondary" disabled={busy} onClick={() => void run(() => ignoreMaxEffort(access, proposal), onIgnored)}>
            {tMaxEffort('ignore')}
          </Button>
          {/* Rien ne disparaît : une autre séance reste à un geste, comme sur la carte d'avant. */}
          <Button fullWidth variant="secondary" disabled={busy} onClick={onOther}>
            {tTraining('sessionStart')}
          </Button>
        </>
      )}
    </section>
  );
}

export { loadMaxEffortProposal } from './maxEffortData';
