import { tNutrition } from '../../i18n/nutritionText';
import { Button, SegmentedControl, useLayout } from '../../ui';
import { useAppContainer } from '../app/AppContainerContext';
import { useNavigationStore, type NutritionScreenId } from '../app/navigation';
import { BilanView } from './dashboard/BilanView';
import { JournalView } from './journal/JournalView';
import { StrategyView } from './strategy/StrategyView';
import { useNutritionData } from './useNutritionData';
import { useCurrentDay } from './useCurrentDay';
import './NutritionScreen.css';

/**
 * Onglet Nutrition (I4-03, § 15.2–15.5, § 18.1–18.6) : Journal (par défaut), Bilan et Plan (NUTRI-0322, D-1020 : trois onglets au lieu de six ; le check-in rejoint le Bilan,
 * Recettes et Compléments rejoignent le Plan). Bloc à la demande, avec son catalogue de textes.
 *
 * Périmètre : recherche locale (fiches personnelles, Ciqual, cache), Quick Add, corrections ; Open Food Facts (« Chercher en ligne », code-barres saisi ou scanné sur iPhone, I4-05) sur geste d'Ali seulement ; la photo
 * IA reste hors périmètre. Le moteur d'I4-01 propose, Ali décide : aucune cible ne change sans son geste.
 */
export function NutritionScreen() {
  const container = useAppContainer();
  const layout = useLayout();
  const route = useNavigationStore((s) => s.route);
  const navigate = useNavigationStore((s) => s.navigate);
  const routed: NutritionScreenId = route.tab === 'nutrition' ? (route.screen ?? 'journal') : 'journal';
  // Les anciens identifiants (check-in, recettes, compléments) restent des routes valides : ils ouvrent l'onglet qui les porte.
  const current: 'journal' | 'dashboard' | 'strategy' = routed === 'checkin' ? 'dashboard' : routed === 'recipes' || routed === 'supplements' ? 'strategy' : routed;
  const today = useCurrentDay(container.clock);
  const { state, reload } = useNutritionData(container.data, today);

  return (
    <div className="ct-nutrition-shell" data-layout={layout}>
      <section className="ct-nutrition" aria-labelledby="ct-nutrition-title">
        {/* FIX-0323 (BL-231) : sur PC, la barre supérieure porte déjà « Nutrition » ; le titre reste pour les lecteurs d'écran seulement. */}
        <h1 id="ct-nutrition-title" className={layout === 'pc' ? 'ct-visually-hidden' : 'ct-nutrition__title'}>
          {tNutrition('title')}
        </h1>
        <SegmentedControl
          label={tNutrition('sectionsLabel')}
          value={current}
          onChange={(screen) => navigate({ tab: 'nutrition', screen })}
          options={[
            { value: 'journal', label: tNutrition('sectionJournal') },
            { value: 'dashboard', label: tNutrition('sectionDashboard') },
            { value: 'strategy', label: tNutrition('sectionStrategy') },
          ]}
        />
        {state.status === 'ready' && state.stale ? (
          <div role="alert" className="ct-nutrition__error">
            <p>{tNutrition('staleError')}</p>
            <Button variant="secondary" onClick={() => void reload()}>
              {tNutrition('retry')}
            </Button>
          </div>
        ) : null}
        {state.status === 'loading' ? (
          <p className="ct-nutrition__muted" role="status">
            {tNutrition('loading')}
          </p>
        ) : state.status === 'error' ? (
          <div role="alert" className="ct-nutrition__error">
            <p>{tNutrition('loadError')}</p>
            <Button variant="secondary" onClick={() => void reload()}>
              {tNutrition('retry')}
            </Button>
          </div>
        ) : current === 'dashboard' ? (
          <BilanView snapshot={state.snapshot} onChanged={reload} />
        ) : current === 'strategy' ? (
          <StrategyView snapshot={state.snapshot} onChanged={reload} open={routed === 'recipes' || routed === 'supplements' ? routed : undefined} />
        ) : (
          <JournalView snapshot={state.snapshot} onChanged={reload} openSearch={route.tab === 'nutrition' && route.search === true} openMeals={route.tab === 'nutrition' && route.meals === true} openQuick={route.tab === 'nutrition' && route.quick === true} />
        )}
      </section>
    </div>
  );
}
