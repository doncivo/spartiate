import { tPlural } from '../../../i18n/plural';
import { useMemo } from 'react';
import type { TdeeConfidence } from '../../../domain/nutrition';
import { adjustForSteps, type StepsAdjustmentReason } from '../../../domain/nutrition/stepsAdjustment';
import { formatDayShort, formatInt, formatKgDelta, formatSigned, formatTenth, orDash, tNutrition, type NutritionPlainKey } from '../../../i18n/nutritionText';
import { Button } from '../../../ui';
import { DisclosureRow } from '../../../ui/DisclosureRow';
import { EmptyLine } from '../../../ui/EmptyLine';
import { InfoTip } from '../../../ui/InfoTip';
import { useNavigationStore } from '../../app/navigation';
import { ProvenanceBadge } from '../shared';
import type { NutritionSnapshot } from '../useCases';
import { BarsChart, TrendChart } from './Charts';
import { dashboardModel } from './model';

const CONFIDENCE_KEY: Readonly<Record<TdeeConfidence, NutritionPlainKey>> = {
  none: 'confidenceNone',
  low: 'confidenceLow',
  medium: 'confidenceMedium',
  high: 'confidenceHigh',
};

const STEPS_REASON_KEY: Readonly<Record<StepsAdjustmentReason, NutritionPlainKey>> = {
  'no-steps': 'stepsAdjNoSteps',
  unreadable: 'stepsAdjUnreadable',
  'day-unknown': 'stepsAdjDayUnknown',
  'baseline-short': 'stepsAdjBaselineShort',
  'no-estimate': 'stepsAdjNoEstimate',
  'no-weight': 'stepsAdjNoWeight',
  'measured-only': 'stepsAdjMeasuredOnly',
};

const daysText = (n: number): string => (n === 0 ? tNutrition('daysCompleteNone') : tPlural(tNutrition, n, 'daysCompleteOne', 'daysComplete'));
const weighInsText = (n: number): string => (n === 0 ? tNutrition('weighInsNone') : tPlural(tNutrition, n, 'weighInsOne', 'weighInsCount'));

/**
 * Dashboard (I4-03, § 15.1–15.2, critère 5 ; maquettes iPhone-Dashboard / PC-Dashboard) : aujourd'hui, balance 7 jours, tendance de poids
 * sur 28 jours, dépense estimée avec sa confiance, couverture. Aucun jour absent n'est inventé : exclu des moyennes, vide dans les graphiques.
 * Toute valeur impossible à calculer s'écrit « — » avec sa cause, jamais 0.
 */
export function DashboardView({ snapshot }: { readonly snapshot: NutritionSnapshot }) {
  const navigate = useNavigationStore((s) => s.navigate);
  const model = useMemo(() => dashboardModel(snapshot), [snapshot]);
  const { tdee } = snapshot;
  // NUTRI-b (§ 15.1) : jours estimés dits en texte, avec l'incertitude ; jamais une mesure.
  const imputed = model.imputedKcal.days;
  const imputedMean = imputed.length === 0 ? 0 : Math.round(imputed.reduce((sum, i) => sum + i.kcal, 0) / imputed.length);
  const imputedText: string | null =
    imputed.length > 0
      ? tNutrition('imputedKcalLine', { n: imputed.length, kcal: formatInt(imputedMean), spread: formatInt(imputed[0]?.spread ?? 0) })
      : model.imputedKcal.reason !== null && model.bars.some((b) => b.state !== 'complete')
        ? tNutrition('imputedKcalNone')
        : null;
  const measuredTerms = (tdee.basis === 'blend' || tdee.basis === 'measured') && tdee.measuredRaw !== null && tdee.meanKcal !== null && tdee.deltaKg !== null;

  // REPAS-029b : dépense du jour de référence ajustée aux pas, affichage seul (jamais utilisée par le check-in ni la dépense mesurée).
  const steps = adjustForSteps({ date: snapshot.reference, steps: snapshot.stepsDays === undefined ? [] : snapshot.stepsDays, estimate: { value: tdee.value, weightMeasured: tdee.weightMeasured }, weightKg: model.trendNow });
  const stepsText = steps.status === 'adjusted'
    ? [
        tNutrition('stepsAdjLine', { day: formatDayShort(steps.date), steps: formatInt(steps.steps), base: formatInt(steps.baseline), days: steps.baselineDays, sign: steps.appliedKcal < 0 ? '−' : '+', kcal: formatInt(Math.abs(steps.appliedKcal)), share: formatInt(steps.formulaShare * 100), value: formatInt(steps.adjusted) }),
        steps.capped ? tNutrition('stepsAdjCapped') : null,
      ]
    : [tNutrition(STEPS_REASON_KEY[steps.reason])];

  const balanceTip = [tNutrition('barsLegend') + (imputed.length > 0 ? ` ${tNutrition('barsLegendImputed')}` : ''), tNutrition('balanceExcluded'), imputedText].filter((x): x is string => x !== null).join(' ');
  const trendTip = [
    model.imputedWeightToday === null || model.learning ? null : tNutrition('imputedWeightLine', { kg: formatTenth(model.imputedWeightToday.kg), spread: formatTenth(model.imputedWeightToday.spread) }),
    model.trendPoints.some((p) => p.outlier) ? tNutrition('trendOutlier') : null,
  ].filter((x): x is string => x !== null);
  const basis =
    tdee.basis === 'formula' ? tNutrition('tdeeBasisFormula') : tdee.basis === 'blend' ? tNutrition('tdeeBasisBlend', { pct: formatInt(tdee.weightMeasured * 100) }) : tNutrition('tdeeBasisMeasured');
  const tdeeTip = [
    basis,
    measuredTerms ? tNutrition('tdeeMeasuredTerms', { kcal: orDash(tdee.meanKcal, formatInt), days: tdee.completeDaysInWindow, delta: orDash(tdee.deltaKg, formatKgDelta) }) : null,
    tdee.formula !== null && tdee.basis !== 'formula' ? tNutrition('tdeeFormula', { n: formatInt(tdee.formula) }) : null,
    tNutrition('stepsAdjTitle') + ' :',
    ...stepsText,
    tNutrition('stepsAdjSource'),
  ]
    .filter((x): x is string => x !== null)
    .join(' ');

  const current = model.currentDay;
  return (
    <>
      {current === null ? null : (
        <section className="ct-nutrition__card ct-flat" aria-labelledby="ct-nutrition-current">
          <h2 id="ct-nutrition-current" className="ct-nutrition__eyebrow ct-section-title">
            {tNutrition('currentDayTitle')}
          </h2>
          {current.entryCount === 0 ? (
            <EmptyLine>{tNutrition('currentDayEmpty')}</EmptyLine>
          ) : (
            <>
              {current.kcal === null ? null : (
                <p className="ct-nutrition__num">
                  {tNutrition('currentDayTotals', { kcal: formatInt(current.kcal), p: orDash(current.proteinG, formatInt), f: orDash(current.fatG, formatInt), c: orDash(current.carbG, formatInt) })}
                </p>
              )}
              <ul className="ct-nutrition__list">
                {current.entries.map((e, i) => (
                  <li key={`${e.time}-${i}`} className="ct-nutrition__num">
                    {e.kcal === null ? tNutrition('currentDayEntryNoKcal', { time: e.time, name: e.name }) : tNutrition('currentDayEntry', { time: e.time, name: e.name, kcal: formatInt(e.kcal) })} <ProvenanceBadge source={e.source} />
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="ct-nutrition__muted">{tNutrition('currentDayNote')}</p>
        </section>
      )}
      <section className="ct-nutrition__card ct-flat" aria-labelledby="ct-nutrition-balance">
        <h2 id="ct-nutrition-balance" className="ct-nutrition__eyebrow ct-section-title">
          {tNutrition('balanceTitle')}
          <InfoTip subject={tNutrition('balanceTitle')} text={balanceTip} />
        </h2>
        {model.balance.averageKcal === null ? (
          <EmptyLine>{tNutrition('balanceEmpty')}</EmptyLine>
        ) : (
          <>
            <p className="ct-nutrition__big ct-nutrition__num" data-testid="balance-value">
              {model.balance.deltaKcal === null ? tNutrition('balanceAverage', { n: formatInt(model.balance.averageKcal) }) : tNutrition('balanceValue', { n: formatSigned(model.balance.deltaKcal) })}
            </p>
            <p className="ct-nutrition__muted ct-nutrition__num">{model.compareKcal === null ? tNutrition('balanceNoTarget') : tNutrition('balanceVsTarget', { n: formatInt(model.compareKcal) })}</p>
          </>
        )}
        <p className="ct-nutrition__num">{tNutrition('coverageLine', { days: daysText(model.balance.completeDays), weighIns: weighInsText(model.balance.weighInDays) })}</p>
        <BarsChart bars={model.bars} imputed={model.imputedKcal.days} />
      </section>

      <section className="ct-nutrition__card ct-flat" aria-labelledby="ct-nutrition-trend">
        <h2 id="ct-nutrition-trend" className="ct-nutrition__eyebrow ct-section-title">
          {tNutrition('trendTitle')}
          {trendTip.length > 0 ? <InfoTip subject={tNutrition('trendTitle')} text={trendTip.join(' ')} /> : null}
        </h2>
        {model.trendNow === null ? (
          <EmptyLine>{tNutrition('trendEmpty')}</EmptyLine>
        ) : (
          <>
            {model.learning && model.lastWeighIn ? (
              <>
                <p className="ct-nutrition__big ct-nutrition__num">{tNutrition('trendValueLast', { n: formatTenth(model.lastWeighIn.kg), date: formatDayShort(model.lastWeighIn.date) })}</p>
                <p className="ct-nutrition__muted ct-nutrition__num">{tNutrition('trendLearning', { count: tPlural(tNutrition, model.weighInCount, 'trendLearningCountOne', 'trendLearningCount') })}</p>
              </>
            ) : (
              <>
                <p className="ct-nutrition__big ct-nutrition__num">{tNutrition('trendValue', { n: formatTenth(model.trendNow) })}</p>
                <p className="ct-nutrition__muted ct-nutrition__num">{model.slope === null ? tNutrition('trendNoSlope') : tNutrition('trendSlope', { n: formatKgDelta(model.slope) })}</p>
              </>
            )}
            {model.lastWeighIn && !model.learning ? <p className="ct-nutrition__muted ct-nutrition__num">{tNutrition('trendLast', { kg: formatTenth(model.lastWeighIn.kg), date: formatDayShort(model.lastWeighIn.date) })}</p> : null}
            <DisclosureRow title={tNutrition('trendChartLabel')}>
              <TrendChart points={model.trendPoints} endDate={snapshot.today} />
            </DisclosureRow>
          </>
        )}
        <Button variant="secondary" onClick={() => navigate({ tab: 'more', screen: 'body' })}>
          {tNutrition('addWeight')}
        </Button>
      </section>

      <section className="ct-nutrition__card ct-flat" aria-labelledby="ct-nutrition-tdee">
        <h2 id="ct-nutrition-tdee" className="ct-nutrition__eyebrow ct-section-title">
          {tNutrition('tdeeTitle')}
          <InfoTip subject={tNutrition('tdeeTitle')} text={tdeeTip} />
        </h2>
        {tdee.value === null ? null : <p className="ct-nutrition__big ct-nutrition__num">{tNutrition('tdeeValue', { n: formatInt(tdee.value) })}</p>}
        <p className="ct-nutrition__confidence">{tNutrition(CONFIDENCE_KEY[model.confidence])}</p>
      </section>


    </>
  );
}
