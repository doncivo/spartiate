import { lazy, Suspense } from 'react';
import { tTraining } from '../../i18n/trainingText';
import { Button, SegmentedControl, useLayout } from '../../ui';
import { DisclosureRow } from '../../ui/DisclosureRow';
import { useAppContainer } from '../app/AppContainerContext';
import { useNavigationStore, type TrainingScreenId } from '../app/navigation';
import { EquipmentView } from './EquipmentView';
import { LibraryView } from './LibraryView';
import { RoutinesView } from './RoutinesView';
import { SessionScreen, type SessionPlatform } from './session/SessionScreen';
import { TodaySessionCard } from './session/TodaySessionCard';
import { useTrainingData } from './trainingState';
import './TrainingScreen.css';

/** SHELL-0294b (§ 13.3 b, D-604) : contrôleur du repos pour les actions de la notification de fin de repos, chargé avec ce bloc. */
export { restControllerFor } from './session/restController';

/** Journal des séances (I1-03) : bloc à la demande, chargé à l'ouverture de la section. */
const HistoryView = lazy(() => import('./history/HistoryView').then((m) => ({ default: m.HistoryView })));
/** Cycle d'entraînement (I3-02) : bloc à la demande, chargé à l'ouverture de la section, avec son catalogue de textes. */
const CycleView = lazy(() => import('./cycle/CycleView').then((m) => ({ default: m.CycleView })));
/** Cardio (I6-06) : bloc à la demande, chargé à l'ouverture de la section, avec son catalogue de textes (et le GPS sur l'iPhone). */
const CardioView = lazy(() => import('../cardio/CardioView').then((m) => ({ default: m.CardioView })));

/** TRAIN-0323 (D-1012) : quatre onglets ; les anciennes routes `routines`, `cycle` et `equipment` ouvrent Programme. */
type TrainingTab = 'program' | 'history' | 'cardio' | 'library';
const tabOf = (screen: TrainingScreenId): TrainingTab => (screen === 'history' || screen === 'cardio' || screen === 'library' ? screen : 'program');
const ROUTE_OF: Record<TrainingTab, TrainingScreenId> = { program: 'routines', history: 'history', cardio: 'cardio', library: 'library' };

/**
 * Onglet Entraînement (I1-01) : accueil à trois sections, Routines (par défaut), Bibliothèque et Matériel, comme la barre de sections des
 * maquettes iPhone-Routine et PC-Materiel. Chargé à la demande avec ses textes et le contenu embarqué. I1-02 : carte « Séance » en tête
 * (commencer, ou reprendre la séance ouverte) et écran de séance active (`screen: 'session'`). I1-03 : section « Journal » (séances closes,
 * détail, correction, suppression), chargée à la demande. I3-02 : section « Cycle » (mésocycle, pause, bilan), chargée à la demande.
 * TRAIN-0323 (lot 0.32, D-1012) : quatre onglets tenant dans la largeur de l'iPhone (Programme, Journal, Cardio, Bibliothèque) ; Programme
 * réunit le cycle et les routines ; Matériel y reste en ligne « › » jusqu'à son déplacement dans Plus (PLUS-0324), rien ne disparaît.
 */
export function TrainingScreen({ session }: { readonly session?: SessionPlatform } = {}) {
  const container = useAppContainer();
  const layout = useLayout();
  const route = useNavigationStore((s) => s.route);
  const navigate = useNavigationStore((s) => s.navigate);
  const current: TrainingScreenId = route.tab === 'training' ? (route.screen ?? 'routines') : 'routines';
  const active = tabOf(current);
  const { state, reload } = useTrainingData(container.data);

  if (current === 'session') {
    return (
      <div className="ct-training-shell" data-layout={layout}>
        <section className="ct-training ct-training--session" aria-labelledby="ct-training-title">
          <h1 id="ct-training-title" className="ct-training__eyebrow">
            {tTraining('sessionEyebrow')}
          </h1>
          {state.status === 'ready' ? (
            <SessionScreen data={state.data} {...(session ? { platform: session } : {})} onExit={() => navigate({ tab: 'training' })} />
          ) : state.status === 'error' ? (
            <div role="alert" className="ct-training__error-block">
              <p>{tTraining('loadError')}</p>
              <Button variant="secondary" onClick={() => void reload()}>
                {tTraining('retry')}
              </Button>
            </div>
          ) : (
            <p className="ct-training__muted" role="status">
              {tTraining('loading')}
            </p>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="ct-training-shell" data-layout={layout}>
      <section className="ct-training" aria-labelledby="ct-training-title">
        {/* FIX-0323 (BL-231) : sur PC, la barre supérieure porte déjà « Entraînement » ; le titre reste pour les lecteurs d'écran seulement. */}
        <h1 id="ct-training-title" className={layout === 'pc' ? 'ct-visually-hidden' : 'ct-training__title'}>
          {tTraining('title')}
        </h1>
        <TodaySessionCard />
        {/* Hôte de style : les quatre onglets tiennent sur une ligne en 440 px (TrainingScreen.css, e2e V0-7-1). */}
        <div className="ct-training__sections">
          <SegmentedControl<TrainingTab>
            label={tTraining('sectionsLabel')}
            value={active}
            onChange={(tab) => navigate({ tab: 'training', screen: ROUTE_OF[tab] })}
            options={[
              { value: 'program', label: tTraining('sectionProgram') },
              { value: 'history', label: tTraining('sectionHistory') },
              { value: 'cardio', label: tTraining('sectionCardio') },
              { value: 'library', label: tTraining('sectionLibrary') },
            ]}
          />
        </div>
        {state.status === 'loading' ? (
          <p className="ct-training__muted" role="status">
            {tTraining('loading')}
          </p>
        ) : state.status === 'error' ? (
          <div role="alert" className="ct-training__error-block">
            <p>{tTraining('loadError')}</p>
            <Button variant="secondary" onClick={() => void reload()}>
              {tTraining('retry')}
            </Button>
          </div>
        ) : active === 'library' ? (
          <LibraryView data={state.data} access={container.data} ids={container.ids} reload={reload} />
        ) : active === 'history' ? (
          <Suspense
            fallback={
              <p className="ct-training__muted" role="status">
                {tTraining('loading')}
              </p>
            }
          >
            <HistoryView data={state.data} access={container.data} />
          </Suspense>
        ) : active === 'cardio' ? (
          <Suspense
            fallback={
              <p className="ct-training__muted" role="status">
                {tTraining('loading')}
              </p>
            }
          >
            <CardioView />
          </Suspense>
        ) : (
          <div className="ct-training__program">
            <section aria-label={tTraining('sectionCycle')}>
              <Suspense
                fallback={
                  <p className="ct-training__muted" role="status">
                    {tTraining('loading')}
                  </p>
                }
              >
                <CycleView access={container.data} />
              </Suspense>
            </section>
            <section aria-label={tTraining('sectionRoutines')}>
              <RoutinesView data={state.data} access={container.data} ids={container.ids} reload={reload} />
            </section>
            {/* Jusqu'à PLUS-0324 : Matériel reste ici (la route `equipment` ouvre la ligne). */}
            <DisclosureRow key={current === 'equipment' ? 'open' : 'closed'} title={tTraining('sectionEquipment')} defaultOpen={current === 'equipment'}>
              <EquipmentView data={state.data} access={container.data} ids={container.ids} reload={reload} />
            </DisclosureRow>
          </div>
        )}
      </section>
    </div>
  );
}
