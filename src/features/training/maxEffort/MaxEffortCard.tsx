import { useState } from 'react';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import type { LocalDate } from '../../../domain/types';
import { tMaxEffort } from '../../../i18n/maxEffortText';
import { formatExerciseLoad, tTraining } from '../../../i18n/trainingText';
import { logFailure } from '../../../platform/desktop/log';
import { Button } from '../../../ui';
import { InfoTip } from '../../../ui/InfoTip';
import { OverflowMenu } from '../../../ui/OverflowMenu';
import { ignoreMaxEffort, startMaxEffort, type MaxEffortMovement, type MaxEffortProposal } from './maxEffortData';
import { postponementText } from './postponement';

/** Charge du test : « 80 kg », « 2 × 26 kg », « lest 33 kg », « poids du corps ». */
function testLoad(m: MaxEffortMovement): string {
  if (!m.ballast) return formatExerciseLoad(m.loadKg, m.held);
  return m.loadKg === 0 ? tMaxEffort('bodyOnly') : tMaxEffort('ballast', { load: formatExerciseLoad(m.loadKg, m.held) });
}

/**
 * MAX-0340 (D-1245, D-1249, D-1250) : carte « Séance effort maximal » d'Aujourd'hui, à la place de « Séance du jour » pendant la fenêtre. Proposée,
 * jamais imposée : charge du test par mouvement, « Lancer la séance » (ou « Saisir la séance ici » sur PC) ; menu ⋯ : « Commencer une séance » et
 * « Ignorer » (refus publié sur le cycle, la carte d'avant revient) (Q-229 B, D-1416). Reportée (D-1249, D-1414) ou récupération illisible (D-1415) :
 * raison dite, sans bouton de séance effort maximal ni « Alléger » ; « Commencer une séance » reste.
 */
export function MaxEffortCard({
  access,
  proposal,
  pc,
  today,
  onStarted,
  onChanged,
  onOther,
}: {
  readonly access: DataAccess;
  readonly proposal: MaxEffortProposal;
  readonly pc: boolean;
  /** Jour local au moment du geste. */
  readonly today: () => LocalDate;
  readonly onStarted: () => void;
  /** Refusée ici, ou plus proposée au moment du geste : la carte se relit. */
  readonly onChanged: () => void;
  readonly onOther: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  /** Plan changé au moment du geste : rien n'est lancé, c'est dit sous la séance relue. */
  const [changed, setChanged] = useState(false);
  const run = async (action: () => Promise<() => void>): Promise<void> => {
    setBusy(true);
    setFailed(false);
    setChanged(false);
    try {
      (await action())();
      setBusy(false);
    } catch (error) {
      logFailure('training', error);
      setFailed(true);
      setBusy(false);
    }
  };
  // Séance déjà ouverte ou plus proposée : la carte relue le montre (« Reprendre la séance », raison du report).
  const launch = () =>
    run(async () => {
      const result = await startMaxEffort(access, proposal, today());
      if (result === 'changed') setChanged(true);
      return result === 'started' ? onStarted : onChanged;
    });
  const ignore = () =>
    run(async () => {
      await ignoreMaxEffort(access, proposal);
      return onChanged;
    });
  const postponed = postponementText(proposal);
  const launchLabel = pc ? tTraining('sessionEnterHere') : tTraining('sessionLaunch');
  return (
    <section className="ct-today__card ct-session-card" aria-labelledby="ct-max-effort-title">
      <div className="ct-today__title-row">
        <h2 id="ct-max-effort-title" className="ct-today__eyebrow ct-section-title">
          {tMaxEffort('title')}
        </h2>
        {postponed !== null ? null : (
          <OverflowMenu
            subject={tMaxEffort('title')}
            items={[
              { id: 'other', label: tTraining('sessionStart'), onSelect: onOther, disabled: busy },
              { id: 'ignore', label: tMaxEffort('ignore'), onSelect: () => void ignore(), disabled: busy },
            ]}
          />
        )}
      </div>
      {postponed !== null ? (
        <div className="ct-session-card__body">
          <p className="ct-today__muted">
            {postponed.title} <InfoTip subject={postponed.title} text={postponed.info} />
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
              {proposal.movements.map((m) => (
                <li key={m.exerciseId} className="ct-session-card__row">
                  <span className="ct-session-card__exercise">{m.name}</span>
                  <b className="ct-session-card__load">{testLoad(m)}</b>
                </li>
              ))}
            </ul>
          </div>
          {changed ? (
            <p className="ct-today__muted" role="status">
              {tMaxEffort('changed')}
            </p>
          ) : null}
          {failed ? (
            <p className="ct-training__error" role="alert">
              {tMaxEffort('error')}
            </p>
          ) : null}
          <Button fullWidth disabled={busy} onClick={() => void launch()}>
            {launchLabel}
          </Button>
        </>
      )}
    </section>
  );
}

export { loadMaxEffortProposal } from './maxEffortData';
