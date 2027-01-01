import { tPlural } from '../../../i18n/plural';
import { useMemo, useState } from 'react';
import {
  isProteinCeilingRaised,
  leanMassCeilingKg,
  resolveCheckIn,
  weeklyRateCapKg,
  type CheckInAlert,
  type CheckInWarning,
  type Clamp,
  type Goal,
  type Proposal,
  type Target,
} from '../../../domain/nutrition';
import { addDays } from '../../../domain/localDate';
import { formatDayLong, formatDayMonth, formatInt, formatKgDelta, formatSigned, formatTenth, tNutrition, type NutritionPlainKey } from '../../../i18n/nutritionText';
import { Button } from '../../../ui';
import { DisclosureRow } from '../../../ui/DisclosureRow';
import { InfoTip } from '../../../ui/InfoTip';
import { MissingValue } from '../../../ui/MissingValue';
import { useAppContainer } from '../../app/AppContainerContext';
import { useNavigationStore } from '../../app/navigation';
import { TargetForm, type TargetSaveResult } from '../strategy/TargetForm';
import { recordCheckInDecision, type NutritionSnapshot } from '../useCases';
import { useCheckIn } from './useCheckIn';
import { weekSummary } from './weekSummary';
import './CheckIn.css';

const CLAMP_KEY: Readonly<Record<Clamp, NutritionPlainKey>> = { 'max-weekly-delta': 'whyClampDelta', 'max-loss-rate': 'whyClampLoss', 'max-gain-rate': 'whyClampGain', floor: 'whyClampFloor' };
const WARNING_KEY: Readonly<Record<CheckInWarning, NutritionPlainKey>> = {
  'below-floor': 'warnBelowFloor',
  'protein-out-of-range': 'warnProtein',
  'fat-below-min': 'warnFat',
  'beyond-weekly-delta': 'warnDelta',
};

const daysText = (n: number): string => (n === 0 ? tNutrition('daysCompleteNone') : tPlural(tNutrition, n, 'daysCompleteOne', 'daysComplete'));
const weighInsText = (n: number): string => (n === 0 ? tNutrition('weighInsNone') : tPlural(tNutrition, n, 'weighInsOne', 'weighInsCount'));

function goalText(goal: Goal): string {
  if (goal.kind === 'maintain') return tNutrition('goalMaintainShort');
  return tNutrition(goal.kind === 'loss' ? 'goalLossShort' : 'goalGainShort', { n: String(goal.weeklyRateKg).replace('.', ',') });
}

/** Objectif en une ligne du héros : « objectif maintien », « objectif −0,40 » (kg par semaine) ; limité par le moteur : « objectif +1,00, limité à +0,40 » (D-1406). */
function heroGoalText(goal: Goal, proposal: Proposal): string {
  if (goal.kind === 'maintain') return tNutrition('checkInGoalMaintain');
  const signed = (kg: number): string => formatKgDelta(goal.kind === 'loss' ? -kg : kg);
  const limited = proposal.clampedBy.includes('max-loss-rate') || proposal.clampedBy.includes('max-gain-rate');
  return limited
    ? tNutrition('checkInGoalRateLimited', { n: signed(goal.weeklyRateKg), max: signed(weeklyRateCapKg(goal.kind, proposal.trace.weightKg)) })
    : tNutrition('checkInGoalRate', { n: signed(goal.weeklyRateKg) });
}

function alertText(alert: CheckInAlert): string {
  if (alert.kind === 'below-floor') return tNutrition('checkInAlertFloor', { kcal: formatInt(alert.currentKcal) });
  if (alert.kind === 'target-vs-tdee') return tNutrition('checkInAlertRatio', { pct: formatSigned(Math.round(alert.ratio * 100)) });
  return tNutrition('checkInAlertMacros', { min: formatInt(alert.minimumKcal), kcal: formatInt(alert.kcal) });
}

/** Tableau Actuel / Proposé / écart (CheckIn-apres) : mêmes valeurs que la proposition du moteur ; sans cible en vigueur, « — » et sa raison. */
function ProposalTable({ proposal, restFrom }: { readonly proposal: Proposal; readonly restFrom?: number | undefined }) {
  const previous = proposal.previousTarget;
  const perKg = (g: number): string => tNutrition('checkInProteinPerKg', { n: formatTenth(g / proposal.trace.weightKg) });
  const rows: readonly { readonly label: string; readonly note?: string; readonly to: number; readonly from: number | undefined; readonly unit: string }[] = [
    { label: tNutrition('calories'), to: proposal.target.kcal, from: previous?.kcal, unit: '' },
    { label: tNutrition('protein'), note: perKg(proposal.target.proteinG), to: proposal.target.proteinG, from: previous?.proteinG, unit: ' g' },
    { label: tNutrition('carbs'), to: proposal.target.carbG, from: previous?.carbG, unit: ' g' },
    { label: tNutrition('fat'), note: tNutrition('checkInFatMin'), to: proposal.target.fatG, from: previous?.fatG, unit: ' g' },
    // PROG-01 (D-272) : avec une cible de repos, la ligne « Calories » est celle des jours d'entraînement ; même écart sur les jours de repos.
    ...(proposal.restTarget !== undefined ? [{ label: tNutrition('restDayCalories'), to: proposal.restTarget.kcal, from: restFrom, unit: '' }] : []),
  ];
  return (
    <table className="ct-checkin__table" aria-label={tNutrition('proposalTitle')}>
      <thead>
        <tr>
          <td />
          <th scope="col">{tNutrition('checkInTableCurrent')}</th>
          <th scope="col">{tNutrition('checkInTableProposed')}</th>
          <th scope="col">{tNutrition('checkInTableDelta')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={row.label}>
            <th scope="row">
              {row.label}
              {row.note ? <span className="ct-checkin__note">{row.note}</span> : null}
            </th>
            <td className="ct-checkin__current">
              {row.from === undefined ? (
                index === 0 ? (
                  <MissingValue reason={tNutrition('checkInNoCurrent')} />
                ) : (
                  <>
                    <span aria-hidden="true">—</span>
                    <span className="ct-visually-hidden">{tNutrition('checkInNoCurrent')}</span>
                  </>
                )
              ) : (
                `${formatInt(row.from)}${row.unit}`
              )}
            </td>
            <td className={index === 0 ? 'ct-checkin__proposed ct-checkin__proposed--main' : 'ct-checkin__proposed'}>{`${formatInt(row.to)}${row.unit}`}</td>
            <td className="ct-checkin__delta">{row.from === undefined ? <MissingValue reason={tNutrition('checkInNoDelta')} /> : row.from === row.to ? tNutrition('checkInDeltaSame') : formatSigned(row.to - row.from)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type Done = { readonly kind: 'saved' } | { readonly kind: 'refused' } | null;

export interface CheckInViewProps {
  readonly snapshot: NutritionSnapshot;
  readonly onChanged: () => Promise<void>;
}

/** Explications du check-in regroupées derrière un seul ⓘ (D-1013) : un texte par paragraphe, jamais affichées en permanence. */
const joinTips = (parts: readonly (string | null)[]): string => parts.filter((p): p is string => p !== null).join(' ');

/**
 * Check-in hebdomadaire dans le Bilan (I4-03, § 15.2, critère 6 ; NUTRI-0322). Le moteur d'I4-01 (`proposeCheckIn`) décide s'il peut proposer :
 * sans couverture suffisante (4 jours complets et 2 pesées par semaine, sur 2 semaines), le check-in est SUSPENDU : le bandeau du Bilan en dit
 * les raisons, la carte reste une ligne. Une proposition n'est jamais appliquée seule : Accepter, Personnaliser ou Refuser sont des gestes
 * explicites d'Ali, chacun tracé (`nutrition_target`), et le check-in reste relançable. Le plancher (1 200 kcal, 800 sur confirmation) est
 * appliqué par `resolveCheckIn`. Les explications sont derrière ⓘ, le détail des semaines derrière « › ».
 */
export function CheckInView({ snapshot, onChanged }: CheckInViewProps) {
  const { data } = useAppContainer();
  const navigate = useNavigationStore((s) => s.navigate);
  const { prefs, goal } = snapshot;
  const { period, first, tdee, current, restPlan, result } = useCheckIn(snapshot);
  const [customizing, setCustomizing] = useState(false);
  const [preview, setPreview] = useState<Target | null>(null);
  const [done, setDone] = useState<Done>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [acceptConfirmed, setAcceptConfirmed] = useState(false);
  const proposal = result.proposal;
  const existing = snapshot.targets.find((t) => t.weekStart === period.checkInDate);

  async function decide(decision: Parameters<typeof recordCheckInDecision>[1]['decision'], lowFloorConfirmed = false): Promise<TargetSaveResult> {
    if (proposal === null || tdee.weightKg === null) return 'error';
    setBusy(true);
    setMessage(null);
    try {
      const { outcome, record } = await recordCheckInDecision(data, { proposal, weekStart: period.checkInDate, weightKg: tdee.weightKg, currentTarget: current, decision, lowFloorConfirmed, restPlan, goalKind: goal.kind, leanMassKg: snapshot.leanMassKg ?? null });
      if (record === null) {
        if (outcome.action === 'confirmation-required') {
          setMessage(tNutrition('decisionNeedsConfirm'));
          return 'confirmation-required';
        }
        setMessage(tNutrition('decisionRejected'));
        return 'rejected';
      }
      setCustomizing(false);
      setDone({ kind: record.accepted ? 'saved' : 'refused' });
      await onChanged();
      return 'saved';
    } catch {
      setMessage(tNutrition('writeError'));
      return 'error';
    } finally {
      setBusy(false);
    }
  }

  const customWarnings: readonly CheckInWarning[] =
    proposal !== null && preview !== null && tdee.weightKg !== null
      ? resolveCheckIn({ proposal, currentTarget: current, weightKg: tdee.weightKg, lowFloorConfirmed: true, goalKind: goal.kind, leanMassKg: snapshot.leanMassKg ?? null, decision: { action: 'customize', target: preview } }).warnings
      : [];

  const summary = useMemo(() => weekSummary({ trend: snapshot.trend, days: snapshot.days, weekEnd: period.weekEnd }), [snapshot.trend, snapshot.days, period.weekEnd]);
  const styleName = tNutrition(prefs.style === 'guided' ? 'styleGuided' : prefs.style === 'collaborative' ? 'styleCollaborative' : 'styleManual').toLocaleLowerCase('fr');
  const header = (
    <header className="ct-checkin__header">
      <p className="ct-nutrition__eyebrow">{tNutrition('checkInEyebrow', { date: formatDayMonth(period.checkInDate), style: styleName })}</p>
      <h2 className="ct-checkin__title">{tNutrition('checkInWeekOf', { from: formatDayMonth(addDays(period.weekEnd, -6)) })}</h2>
    </header>
  );

  const tipSubject = tNutrition('sectionCheckIn');
  const weeks = result.coverage?.weeks ?? [];
  const weeksList =
    weeks.length > 0 ? (
      <ul className="ct-nutrition__list ct-nutrition__num">
        {weeks.map((week, index) => (
          <li key={week.endDate}>{tNutrition('weekCoverage', { n: index + 1, days: daysText(week.completeDays), weighIns: weighInsText(week.weighInDays) })}</li>
        ))}
      </ul>
    ) : null;
  const details = <DisclosureRow title={tNutrition('checkInDetails')}>{weeksList}</DisclosureRow>;

  if (first.first && prefs.style !== 'manual') {
    return (
      <section className="ct-nutrition__card ct-nutrition__checkin ct-flat" aria-label={tNutrition('checkInTitle')}>
        <h2 className="ct-nutrition__subtitle ct-section-title">
          {tNutrition('checkInTitle')}
          <InfoTip subject={tipSubject} text={joinTips([tNutrition('checkInFirstLead', { from: formatDayMonth(first.weekStart), to: formatDayMonth(first.weekEnd) }), tNutrition('checkInFirstNeed', { days: first.needDays, weighIns: first.needWeighIns })])} />
        </h2>
        <p className="ct-nutrition__big">{tNutrition('checkInFirstTitle', { date: formatDayLong(first.date) })}</p>
        <p className="ct-nutrition__muted ct-nutrition__num">{tNutrition('checkInFirstSoFar', { days: daysText(first.coverage.completeDays), weighIns: weighInsText(first.coverage.weighInDays) })}</p>
      </section>
    );
  }

  if (result.status === 'manual') {
    return (
      <section className="ct-nutrition__card ct-nutrition__checkin ct-flat" aria-label={tNutrition('checkInTitle')}>
        {header}
        <p>
          {tNutrition('checkInManual')}
          <InfoTip subject={tipSubject} text={tNutrition('checkInManualHint')} />
        </p>
        <Button variant="secondary" onClick={() => navigate({ tab: 'nutrition', screen: 'strategy' })}>
          {tNutrition('openStrategy')}
        </Button>
      </section>
    );
  }

  // Suspendu : le bandeau du Bilan dit pourquoi (raisons et liens) ; la carte tient sur une ligne et garde le détail des semaines.
  if (result.status === 'suspended') {
    return (
      <section className="ct-nutrition__card ct-nutrition__checkin ct-flat" aria-label={tNutrition('checkInTitle')}>
        {header}
        <p>{tNutrition('checkInNoTarget')}</p>
        {details}
      </section>
    );
  }

  if (result.status === 'alert' && result.alert) {
    return (
      <section className="ct-nutrition__card ct-nutrition__checkin ct-flat" aria-label={tNutrition('checkInTitle')}>
        {header}
        <p role="alert" className="ct-nutrition__warning">
          {alertText(result.alert)}
        </p>
        <p>{tNutrition('checkInNoTarget')}</p>
        <Button variant="secondary" onClick={() => navigate({ tab: 'nutrition', screen: 'strategy' })}>
          {tNutrition('openStrategy')}
        </Button>
        {details}
      </section>
    );
  }

  if (proposal === null) return null;
  // D-1340 : quand le plafond vient de la masse maigre, les textes le disent.
  const lean = leanMassCeilingKg(goal.kind, snapshot.leanMassKg);
  // D-1431 : plafond relevé au minimum (D-1404), dit à la place de « jusqu'à 3,1 g/kg de masse maigre ».
  const raised = lean !== null && isProteinCeilingRaised(proposal.trace.weightKg, goal.kind, lean) ? tNutrition('proteinCeilingRaised', { n: formatTenth(lean) }) : null;
  const whyItems = [
    tNutrition('whyTdee', { n: formatInt(proposal.trace.tdee) }),
    tNutrition('whyGoal', { goal: goalText(goal) }),
    tNutrition('whyDesired', { n: formatInt(proposal.trace.desiredKcal) }),
    ...proposal.clampedBy.map((clamp) => tNutrition(CLAMP_KEY[clamp])),
    raised !== null ? `${tNutrition('whyMacrosLossRaised')} ${raised}` : lean !== null ? tNutrition('whyMacrosLossLean', { n: formatTenth(lean) }) : tNutrition(goal.kind === 'loss' ? 'whyMacrosLoss' : 'whyMacros'),
    ...(goal.kind === 'loss' && snapshot.leanMassUnreadable === true ? [tNutrition('whyLeanMassUnreadable')] : []),
    ...(goal.kind === 'loss' && snapshot.leanMassOutdated === true ? [tNutrition('whyLeanMassOutdated')] : []),
  ];
  return (
    <section className="ct-nutrition__card ct-nutrition__checkin ct-flat" aria-label={tNutrition('checkInTitle')}>
      {header}
      <div className="ct-checkin__hero">
        {summary.weeklyRateKg === null ? (
          <p className="ct-today__text">
            <MissingValue reason={tNutrition('checkInRateMissing')} />
          </p>
        ) : (
          <p className="ct-hero">
            <span className="ct-hero__num">{formatKgDelta(summary.weeklyRateKg)}</span>
            <span className="ct-hero__unit">{tNutrition('checkInRateUnit')}</span>
          </p>
        )}
        <p className="ct-nutrition__muted">
          {tNutrition('checkInHeroSub', {
            goal: heroGoalText(goal, proposal),
            coverage: tNutrition(result.coverage?.sufficient ? 'checkInCoverageEnough' : 'checkInCoverageNot'),
          })}
        </p>
      </div>
      {existing && done === null ? (
        <p className="ct-nutrition__muted">
          {tNutrition('previousDecision', { what: tNutrition(existing.source === 'manual' ? 'previousManual' : existing.accepted ? 'previousAccepted' : 'previousRefused') })}
        </p>
      ) : null}
      <div className="ct-checkin__proposalhead">
        <h3 className="ct-nutrition__subtitle ct-section-title">{tNutrition('proposalTitle')}</h3>
        <InfoTip
          subject={tNutrition('proposalTitle')}
          text={joinTips([tNutrition('checkInBound'), proposal.initial ? tNutrition('proposalInitial') : null, tNutrition('checkInCurrentNote', { from: formatDayMonth(addDays(period.weekEnd, -6)), to: formatDayMonth(period.weekEnd) })])}
        />
      </div>
      <ProposalTable proposal={proposal} restFrom={restPlan?.rest.kcal} />
      <div className="ct-checkin__why">
        <h3 className="ct-nutrition__subtitle ct-section-title">
          <span>{tNutrition('why')}</span>
          <InfoTip subject={tNutrition('why')} text={joinTips(whyItems)} />
        </h3>
      </div>

      {done ? (
        <div className="ct-nutrition__done">
          <p role="status">{tNutrition(done.kind === 'saved' ? 'decisionSaved' : 'decisionRefused')}</p>
          <Button
            variant="secondary"
            onClick={() => {
              setDone(null);
              setMessage(null);
            }}
          >
            {tNutrition('relaunch')}
          </Button>
        </div>
      ) : customizing ? (
        <TargetForm
          title={tNutrition('customizeTitle')}
          initial={proposal.target}
          submitLabel={tNutrition('saveMyTarget')}
          onChange={setPreview}
          onCancel={() => setCustomizing(false)}
          restGapKcal={restPlan !== null && current !== null ? restPlan.rest.kcal - current.kcal : null}
          onSave={(target, lowFloorConfirmed) => decide({ action: 'customize', target }, lowFloorConfirmed)}
        >
          {customWarnings.length > 0 ? (
            <ul className="ct-nutrition__list ct-nutrition__warning" role="status">
              {customWarnings.map((warning) => (
                <li key={warning}>
                  {warning === 'protein-out-of-range' && raised !== null ? `${tNutrition('warnProteinLossRaised')} ${raised}` : warning === 'protein-out-of-range' && lean !== null ? tNutrition('warnProteinLossLean', { n: formatTenth(lean) }) : tNutrition(warning === 'protein-out-of-range' && goal.kind === 'loss' ? 'warnProteinLoss' : WARNING_KEY[warning])}
                </li>
              ))}
            </ul>
          ) : null}
        </TargetForm>
      ) : (
        <>
          {message ? (
            <p role="alert" className="ct-nutrition__warning">
              {message}
            </p>
          ) : null}
          <div className="ct-checkin__actions">
            {proposal.belowStandardFloor ? (
              <label className="ct-nutrition__check">
                <input type="checkbox" checked={acceptConfirmed} onChange={(event) => setAcceptConfirmed(event.target.checked)} />
                <span>{tNutrition('floorConfirm')}</span>
              </label>
            ) : null}
            <Button fullWidth disabled={busy} onClick={() => void decide({ action: 'accept' }, acceptConfirmed)}>
              {tNutrition('accept', { kcal: formatInt(proposal.target.kcal) })}
            </Button>
            <div className="ct-checkin__secondary">
              <Button variant="secondary" fullWidth disabled={busy} onClick={() => setCustomizing(true)}>
                {tNutrition('customize')}
              </Button>
              <Button variant="secondary" fullWidth disabled={busy} onClick={() => void decide({ action: 'refuse' })}>
                {tNutrition('refuse')}
              </Button>
            </div>
          </div>
          {proposal.alternatives.map((alternative) => (
            <Button key={alternative.kind} variant="secondary" disabled={busy} onClick={() => void decide({ action: 'refuse' })}>
              {tNutrition('holdOption', { kcal: formatInt(alternative.target.kcal) })}
            </Button>
          ))}
        </>
      )}
      <DisclosureRow title={tNutrition('checkInDetails')}>
        <div className="ct-checkin__stats" role="group" aria-label={tNutrition('checkInSummary')}>
          <div className="ct-checkin__stat">
            <p className="ct-checkin__statvalue">{summary.trendKg === null ? <MissingValue reason={tNutrition('checkInStatTrendMissing')} /> : formatTenth(summary.trendKg)}</p>
            <p className="ct-checkin__statlabel">{tNutrition('checkInStatTrend')}</p>
          </div>
          <div className="ct-checkin__stat">
            <p className="ct-checkin__statvalue">{tNutrition('checkInStatDaysValue', { n: result.coverage?.weeks.at(-1)?.completeDays ?? 0 })}</p>
            <p className="ct-checkin__statlabel">{tNutrition('checkInStatDays')}</p>
          </div>
          <div className="ct-checkin__stat">
            <p className="ct-checkin__statvalue">{summary.keptKcal === null ? <MissingValue reason={tNutrition('checkInStatKeptMissing')} /> : formatInt(summary.keptKcal)}</p>
            <p className="ct-checkin__statlabel">{tNutrition('checkInStatKept')}</p>
          </div>
          <div className="ct-checkin__stat">
            <p className="ct-checkin__statvalue">{formatInt(proposal.trace.tdee)}</p>
            <p className="ct-checkin__statlabel">{tNutrition('checkInStatTdee')}</p>
          </div>
        </div>
        {weeksList}
      </DisclosureRow>
      <p className="ct-nutrition__muted">
        <InfoTip subject={tipSubject} text={tNutrition('checkInFooter')} />
      </p>
    </section>
  );
}
