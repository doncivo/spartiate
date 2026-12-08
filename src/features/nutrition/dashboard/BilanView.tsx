import { useMemo } from 'react';
import type { CheckInReason } from '../../../domain/nutrition';
import { formatDayShort, tNutrition, weekdayNames, type NutritionPlainKey } from '../../../i18n/nutritionText';
import { Button } from '../../../ui';
import { DisclosureRow } from '../../../ui/DisclosureRow';
import { InfoTip } from '../../../ui/InfoTip';
import { useNavigationStore, type Route } from '../../app/navigation';
import { CheckInView } from '../checkIn/CheckInView';
import { useCheckIn } from '../checkIn/useCheckIn';
import type { NutritionSnapshot } from '../useCases';
import { DashboardView } from './DashboardView';
import { dashboardModel } from './model';

type Fix = 'profile' | 'objective' | 'journal' | 'plan';
interface Cause {
  readonly key: string;
  readonly text: string;
  readonly extra?: string;
  readonly fixes: readonly Fix[];
}

const REASON_KEY: Readonly<Record<CheckInReason, NutritionPlainKey | null>> = {
  'manual-style': null,
  'no-weight': 'reasonNoWeight',
  'no-tdee': 'reasonNoTdee',
  'insufficient-coverage': 'reasonCoverage',
  'no-goal-rate': 'reasonNoGoalRate',
};
const REASON_FIX: Readonly<Record<CheckInReason, Fix>> = { 'manual-style': 'plan', 'no-weight': 'profile', 'no-tdee': 'objective', 'insufficient-coverage': 'journal', 'no-goal-rate': 'objective' };

/**
 * NUTRI-0322 : bandeau du Bilan. Il dit POURQUOI rien ne se calcule (profil incomplet, pas de cible, dépense inconnue, pesée absente,
 * couverture insuffisante, check-in suspendu) et, pour chaque cause, mène à l'écran qui règle le problème (Plus › Profil et poids, Plan,
 * Journal). Aucune cause : aucun bandeau. Les causes viennent des mêmes calculs que les cartes (aucune règle nouvelle, § 15.2).
 */
function WhyBanner({ snapshot }: { readonly snapshot: NutritionSnapshot }) {
  const navigate = useNavigationStore((s) => s.navigate);
  const model = useMemo(() => dashboardModel(snapshot), [snapshot]);
  const { result, first } = useCheckIn(snapshot);
  const { tdee, profile } = snapshot;
  // Avant le premier check-in, rien n'est suspendu : la carte du check-in le dit, le bandeau ne répète pas ses raisons.
  const suspended = result.status === 'suspended' && !(first.first && snapshot.prefs.style !== 'manual');
  const reasons = suspended ? result.reasons : [];
  const causes: Cause[] = [];
  if (profile === null || profile.sex === null || profile.birthYear === null || profile.heightCm === null) causes.push({ key: 'profile', text: tNutrition('profileIncomplete'), fixes: ['profile'] });
  if (snapshot.target === null) causes.push({ key: 'target', text: tNutrition('noTarget'), fixes: ['plan'] });
  if (tdee.value === null && !reasons.includes('no-tdee')) causes.push({ key: 'tdee', text: tNutrition('tdeeNone'), fixes: ['profile', 'objective'] });
  if (tdee.reasons.includes('no-recent-weigh-in-at-start') || tdee.reasons.includes('no-recent-weigh-in-at-end')) {
    causes.push({ key: 'weigh', text: tNutrition('tdeeWeighInNeeded'), ...(model.lastWeighIn ? { extra: tNutrition('weighInStale', { date: formatDayShort(model.lastWeighIn.date) }) } : {}), fixes: ['profile'] });
  }
  if (!tdee.coverage.sufficient && !reasons.includes('insufficient-coverage')) causes.push({ key: 'coverage', text: tNutrition('coverageInsufficient'), fixes: ['journal'] });
  for (const reason of reasons) {
    const key = REASON_KEY[reason];
    if (key !== null) causes.push({ key: reason, text: tNutrition(key), fixes: [REASON_FIX[reason]] });
  }
  if (causes.length === 0) return null;

  const go = (fix: Fix): void => {
    const route: Route = fix === 'profile' ? { tab: 'more', screen: 'body' } : fix === 'journal' ? { tab: 'nutrition', screen: 'journal' } : { tab: 'nutrition', screen: 'strategy' };
    navigate(route);
  };
  const label = (cause: Cause, fix: Fix): string => {
    if (fix === 'objective') return tNutrition('openObjective');
    if (fix === 'journal') return tNutrition('openJournal');
    if (fix === 'plan') return tNutrition(cause.key === 'target' ? 'setTarget' : 'openStrategy');
    return tNutrition(cause.key === 'tdee' ? 'goalProfileOpen' : 'profileOpen');
  };
  return (
    <section className="ct-nutrition__card ct-nutrition__why-banner" role="status" aria-label={tNutrition('whyBannerTitle')}>
      <h2 className="ct-nutrition__eyebrow ct-section-title">
        {tNutrition('whyBannerTitle')}
        <InfoTip subject={tNutrition('whyBannerTitle')} text={tNutrition('checkInResume')} />
      </h2>
      {suspended ? (
        <p>
          <strong>{tNutrition('checkInSuspended')}</strong> {tNutrition('checkInLead')}
        </p>
      ) : null}
      <ul className="ct-nutrition__list">
        {causes.map((cause) => (
          <li key={cause.key}>
            {cause.key === 'coverage' ? <span className="ct-nutrition__muted">{tNutrition('coverageTitle')} : </span> : null}
            <span>{cause.text}</span>
            {cause.extra ? <span> {cause.extra}</span> : null}
            <span className="ct-nutrition__fixes">
              {cause.fixes.map((fix) => (
                <Button key={fix} variant="secondary" onClick={() => go(fix)}>
                  {label(cause, fix)}
                </Button>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Bilan (NUTRI-0322, D-1020) : le bandeau « Pourquoi rien ne se calcule », puis Balance 7 jours, Poids 28 jours, Dépense estimée et le
 * résultat du check-in (ancien Dashboard et ancien Check-in réunis). Rien n'est retiré : les explications sont derrière ⓘ, le détail des
 * semaines et la courbe derrière « › ».
 */
export function BilanView({ snapshot, onChanged }: { readonly snapshot: NutritionSnapshot; readonly onChanged: () => Promise<void> }) {
  return (
    <div className="ct-nutrition__dashboard">
      <WhyBanner snapshot={snapshot} />
      <DashboardView snapshot={snapshot} />
      <DisclosureRow title={tNutrition('openCheckIn')} summary={tNutrition('checkInNext', { day: weekdayNames()[snapshot.prefs.checkInWeekday - 1] ?? '' })} defaultOpen>
        <CheckInView snapshot={snapshot} onChanged={onChanged} />
      </DisclosureRow>
    </div>
  );
}
