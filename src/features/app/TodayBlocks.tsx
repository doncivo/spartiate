import { Check } from 'lucide-react';
import type { BodyWeight, Profile } from '../../domain/bodyProfile';
import { isTrendLearning } from '../../domain/nutrition/trendLearning';
import { formatDetailDate, formatStamp } from '../../i18n/format';
import { formatKg } from '../../i18n/bodyText';
import { tPlural } from '../../i18n/plural';
import { SEP } from '../../i18n/units';
import { tToday, type TodayPlainKey } from '../../i18n/todayText';
import { Button, Icon } from '../../ui';
import { DisclosureRow } from '../../ui/DisclosureRow';
import { EmptyLine } from '../../ui/EmptyLine';
import { InfoTip } from '../../ui/InfoTip';
import { useNavigationStore, type Route } from './navigation';
import './TodayScreen.css';

/**
 * TODAY-0321 : blocs d'Aujourd'hui sortis du départ (premier usage « Bienvenue » et « Trois réglages » ; carte Poids), chargés à la demande avec
 * les composants ⓘ, › et état vide d'une ligne qu'ils emploient : aucun module de plus dans le bundle de départ. Valeurs lues seulement : « — »,
 * « jamais » ou « non configurée », jamais un faux zéro.
 */
const CHART_POINTS = 6;

/** Courbe des pesées récentes (du plus ancien au plus récent), tracée avec les jetons (bronze). */
function WeightChart({ weights }: { readonly weights: readonly BodyWeight[] }) {
  const series = weights
    .slice(0, CHART_POINTS)
    .map((w) => w.kg)
    .reverse();
  const width = 612;
  const height = 120;
  const pad = 20;
  const min = Math.min(...series);
  const span = Math.max(...series) - min;
  const x = (i: number): number => (series.length === 1 ? width / 2 : pad + (i * (width - 2 * pad)) / (series.length - 1));
  const y = (kg: number): number => (span === 0 ? height / 2 : height - pad - ((kg - min) * (height - 2 * pad)) / span);
  const points = series.map((kg, i) => `${String(x(i))},${String(y(kg))}`);
  return (
    <svg className="ct-today__chart" viewBox={`0 0 ${String(width)} ${String(height)}`} role="img" aria-label={tToday('chartLabel')}>
      <line className="ct-today__chart-base" x1={pad} x2={width - pad} y1={height - 4} y2={height - 4} />
      {series.length > 1 ? <polyline className="ct-today__chart-line" points={points.join(' ')} /> : null}
      {series.map((kg, i) => (
        <circle key={i} className="ct-today__chart-dot" cx={x(i)} cy={y(kg)} r={i === series.length - 1 ? 5 : 3} />
      ))}
    </svg>
  );
}

const lowerFirst = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * Poids (D-1013, FIX-0320b) : dernière pesée et tendance sur une ligne, « + Pesée », la source et le compte de pesées derrière ⓘ, la courbe et
 * « Profil et poids » derrière ›. Sans pesée : une ligne (l'aide derrière ⓘ) et « + Pesée ».
 */
export function TodayWeight({ weights, nowMs }: { readonly weights: readonly BodyWeight[]; readonly nowMs: number }) {
  const navigate = useNavigationStore((s) => s.navigate);
  const goBody = (): void => navigate({ tab: 'more', screen: 'body' });
  const last = weights[0];
  const count = weights.length;
  const learning = isTrendLearning(count);
  const info = last
    ? [tToday(last.source === 'health' ? 'weightSourceHealth' : 'weightSourceManual'), learning ? tPlural(tToday, count, 'weightsCountOne', 'weightsCount') : null].filter((x): x is string => x !== null).join(' · ')
    : tToday('weightEmptyHint');
  return (
    <section className="ct-today__card ct-today__weight" aria-labelledby="ct-today-weight">
      <div className="ct-today__title-row">
        <h2 id="ct-today-weight" className="ct-today__eyebrow ct-section-title">
          {tToday('weightEyebrow')}
        </h2>
        <InfoTip subject={tToday('weightInfoSubject')} text={info} />
      </div>
      {last ? (
        <p className="ct-today__text">
          <span className="ct-today__weight-num">{formatKg(last.kg)}</span> <span className="ct-today__weight-unit">{tToday('weightUnit')}</span>
          {SEP}
          {tToday('weightLast', { when: last.measuredAt ? formatStamp(last.measuredAt, nowMs) : tToday('weightLastOnDate', { date: lowerFirst(formatDetailDate(last.date)) }) })}
          {SEP}
          {tToday('trendValue', { value: tToday(learning ? 'trendLearning' : 'trendNotComputed') })}
        </p>
      ) : (
        <EmptyLine>{tToday('weightEmpty')}</EmptyLine>
      )}
      <Button variant="secondary" fullWidth onClick={goBody}>
        {tToday('newWeight')}
      </Button>
      {last ? (
        <DisclosureRow title={tToday('weightCurveTitle')}>
          <WeightChart weights={weights} />
          <Button variant="secondary" fullWidth onClick={goBody}>
            {tToday('profileAndWeight')}
          </Button>
        </DisclosureRow>
      ) : null}
    </section>
  );
}

interface Step {
  readonly done: boolean;
  readonly title: TodayPlainKey;
  readonly hint: TodayPlainKey;
  readonly action: TodayPlainKey;
  readonly route: Route;
}

/** Premier usage (iPhone, D-1030) : bandeau « Bienvenue » et trois réglages, en tête tant qu'il en reste un à faire. */
export function TodayWelcome({ profile, weights, configured }: { readonly profile: Profile | null; readonly weights: readonly BodyWeight[]; readonly configured: boolean }) {
  const navigate = useNavigationStore((s) => s.navigate);
  const body: Route = { tab: 'more', screen: 'body' };
  const steps: readonly Step[] = [
    { done: profile !== null, title: 'stepProfile', hint: 'stepProfileHint', action: 'actionProfile', route: body },
    { done: weights.length > 0, title: 'stepWeight', hint: 'stepWeightHint', action: 'actionWeight', route: body },
    { done: configured, title: 'stepPc', hint: 'stepPcHint', action: 'actionPc', route: { tab: 'more', screen: 'sync' } },
  ];
  const next = steps.find((s) => !s.done);
  if (!next) return null;
  return (
    <>
      <section className="ct-today__card ct-today__hero" aria-label={tToday('welcomeEyebrow')}>
        <div className="ct-today__title-row">
          <p className="ct-today__eyebrow ct-today__eyebrow--bronze">{tToday('welcomeEyebrow')}</p>
          <InfoTip subject={tToday('welcomeEyebrow')} text={tToday('welcomeText')} />
        </div>
        <p className="ct-today__hero-title">{tToday('welcomeTitle')}</p>
      </section>
      <section className="ct-today__card ct-today__steps" aria-label={tToday('stepsLabel')}>
        <ol className="ct-today__step-list">
          {steps.map((step, index) => (
            <li key={step.title} className="ct-today__step">
              <button type="button" className="ct-today__step-button" onClick={() => navigate(step.route)}>
                <span className={step.done ? 'ct-today__step-mark ct-today__step-mark--done' : 'ct-today__step-mark'}>
                  {step.done ? <Icon icon={Check} size="sm" label={tToday('stepDone')} /> : index + 1}
                </span>
                <span className="ct-today__step-text">
                  <span className="ct-today__step-title">{tToday(step.title)}</span>
                </span>
              </button>
              <InfoTip subject={tToday(step.title)} text={tToday(step.hint)} />
            </li>
          ))}
        </ol>
        <div className="ct-today__step-action">
          <Button fullWidth onClick={() => navigate(next.route)}>
            {tToday(next.action)}
          </Button>
        </div>
      </section>
    </>
  );
}
