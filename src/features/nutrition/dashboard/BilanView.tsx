import { useMemo } from 'react';
import { tNutrition, weekdayNames } from '../../../i18n/nutritionText';
import { Button } from '../../../ui';
import { DisclosureRow } from '../../../ui/DisclosureRow';
import { InfoTip } from '../../../ui/InfoTip';
import { useAppContainer } from '../../app/AppContainerContext';
import { useNavigationStore, type Route } from '../../app/navigation';
import { CheckInView } from '../checkIn/CheckInView';
import { useCheckIn } from '../checkIn/useCheckIn';
import type { NutritionSnapshot } from '../useCases';
import { WaterWeek } from '../water/WaterWeek';
import { DashboardView } from './DashboardView';
import { dashboardModel } from './model';
import { buildCauses, type Cause, type Fix } from './whyCauses';

/**
 * NUTRI-0322 : bandeau du Bilan. Il dit POURQUOI rien ne se calcule (profil incomplet, pas de cible, dépense inconnue, pesée absente,
 * couverture insuffisante, check-in suspendu) et, pour chaque cause, mène à l'écran qui règle le problème (Plus › Profil et poids, Plan,
 * Journal). Aucune cause : une ligne discrète « Couverture suffisante » à la place du bandeau. Les causes viennent des mêmes calculs que les cartes (aucune règle nouvelle, § 15.2).
 */
export function WhyBanner({ snapshot, healthImport = false }: { readonly snapshot: NutritionSnapshot; /** Plateforme iPhone (import Santé offert) ; jamais déduit de la mise en page. */ readonly healthImport?: boolean }) {
  const navigate = useNavigationStore((s) => s.navigate);
  const model = useMemo(() => dashboardModel(snapshot), [snapshot]);
  const { result, first } = useCheckIn(snapshot);
  const { tdee, profile } = snapshot;
  // Avant le premier check-in, rien n'est suspendu : la carte du check-in le dit, le bandeau ne répète pas ses raisons.
  const suspended = result.status === 'suspended' && !(first.first && snapshot.prefs.style !== 'manual');
  const reasons = suspended ? result.reasons : [];
  const causes = buildCauses({
    profileComplete: !(profile === null || profile.sex === null || profile.birthYear === null || profile.heightCm === null),
    hasTarget: snapshot.target !== null,
    tdeeValue: tdee.value,
    tdeeReasons: tdee.reasons,
    coverageSufficient: tdee.coverage.sufficient,
    lastWeighInDate: model.lastWeighIn ? model.lastWeighIn.date : null,
    healthImport,
    checkInReasons: reasons,
  });
  // Rien ne manque : une ligne discrète remplace le bandeau.
  if (causes.length === 0) return <p className="ct-nutrition__coverage-ok">{tNutrition('coverageSufficient')}</p>;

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
    <section className="ct-nutrition__card ct-nutrition__why-banner ct-flat" role="status" aria-label={tNutrition('whyBannerTitle')}>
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
  const healthImport = useAppContainer().platform.os === 'ios';
  return (
    <div className="ct-nutrition__dashboard">
      <WhyBanner snapshot={snapshot} healthImport={healthImport} />
      <DashboardView snapshot={snapshot} />
      {/* EAU-0330 (D-1026) : eau des 7 derniers jours, le jour en cours compris. */}
      <WaterWeek today={snapshot.today} />
      <DisclosureRow title={tNutrition('openCheckIn')} summary={tNutrition('checkInNext', { day: weekdayNames()[snapshot.prefs.checkInWeekday - 1] ?? '' })} defaultOpen>
        <CheckInView snapshot={snapshot} onChanged={onChanged} />
      </DisclosureRow>
    </div>
  );
}
