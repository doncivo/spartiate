import { todayLocal } from '../../domain/clock';
import { FactorJournalSection } from '../recovery/FactorJournalSection';
import { RecoverySteps } from '../recovery/RecoverySteps';
import { MorningRatings } from '../tracking/MorningRatings';
import '../tracking/Tracking.css';
import { useAppContainer } from './AppContainerContext';
import { lazyScreen } from './lazyScreens';
import './TodayScreen.css';

// Chacun dans son bloc à la demande (gardes I6-05 / SUIVIS-029 : un module de ces écrans n'entre jamais dans le départ ni dans un bloc voisin).
const InjuryCheckinCard = lazyScreen<{ readonly onChanged: () => void }>(() => import('../settings/injuries/InjuryCheckinCard').then((m) => ({ default: m.InjuryCheckinCard })), undefined, { onDemand: true });
const StepsGoalBlock = lazyScreen<Record<string, never>>(() => import('../tracking/TrackingTodayCard').then((m) => ({ default: m.StepsGoalBlock })), undefined, { onDemand: true });

/**
 * TODAY-0321 : contenu du check-in du matin ouvert, chargé à l'ouverture de la ligne. Les pas (venus de Récupération, D-1020), l'objectif de
 * pas, les notes du matin, les 9 cases « ce qui a compté hier » et la carte de gêne (venue de Compléments, D-1030) : mêmes composants et mêmes
 * enregistrements qu'avant, un seul endroit.
 */
export function TodayCheckinBody({ onChanged }: { readonly onChanged: () => void }) {
  const container = useAppContainer();
  return (
    <div className="ct-checkin__body">
      <RecoverySteps />
      <StepsGoalBlock />
      <MorningRatings today={todayLocal(container.clock)} onSaved={onChanged} />
      <FactorJournalSection onChanged={onChanged} />
      <InjuryCheckinCard onChanged={onChanged} />
    </div>
  );
}
