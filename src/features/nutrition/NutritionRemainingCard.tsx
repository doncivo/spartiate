import { useEffect, useState } from 'react';
import { aggregateDay, remainingForDay, toMealEntryInput, type DayTotals, type DayType, type Remaining, type Target } from '../../domain/nutrition';
import { formatInt, tNutrition } from '../../i18n/nutritionText';
import { tTodayPc } from '../../i18n/todayPcText';
import { SEP } from '../../i18n/units';
import { Button } from '../../ui';
import { DisclosureRow } from '../../ui/DisclosureRow';
import { allEmpty, EmptyLine } from '../../ui/EmptyLine';
import { InfoTip } from '../../ui/InfoTip';
import { useAppContainer } from '../app/AppContainerContext';
import { lazyScreen } from '../app/lazyScreens';
import { useNavigationStore } from '../app/navigation';
import { useSyncedData } from '../sync/remoteChanges';
import { loadDayTarget } from './dayType';
import { KcalHero } from './shared';
import { WaterToday } from './water/WaterToday';
import { useCurrentDay } from './useCurrentDay';

type Load = { readonly status: 'loading' | 'failed' } | { readonly status: 'ready'; readonly day: DayTotals; readonly target: Target | null; readonly remaining: Remaining | null; readonly dayType: DayType | null };

/** TODAY-0321 : détail « Macros et dépense », chargé à l'ouverture de la ligne seulement. */
const NutritionTodayDetails = lazyScreen<object>(() => import('./NutritionTodayDetails').then((m) => ({ default: m.NutritionTodayDetails })), undefined, { onDemand: true });

/**
 * Carte « Nutrition » d'Aujourd'hui (TODAY-0321, D-1012, D-1013) : kcal restantes, une barre, une ligne P / G / L (masquée quand les trois sont
 * vides) ; « + Repas » ouvre Rechercher, Ajout rapide, Recettes (et Repas récents, Ouvrir le journal) ; le type de jour et l'état de la
 * journée derrière ⓘ ; macros et dépense derrière ›. Sans cible, elle le dit et mène à Stratégie ; journée sans entrée : « rien de saisi »,
 * jamais un zéro. Bloc chargé à la demande (jamais dans le départ) ; lecture impossible : une ligne le dit.
 */
export function NutritionRemainingCard() {
  const container = useAppContainer();
  const { data } = container;
  const navigate = useNavigationStore((s) => s.navigate);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const today = useCurrentDay(container.clock);
  const synced = useSyncedData(['meal_entry', 'nutrition_target', 'day_completeness', 'workout', 'workout_set']);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const [entries, completeness] = await Promise.all([data.repos.mealEntries(), data.repos.dayCompleteness()]);
        // PROG-01 (D-270) : cible du type de jour (entraînement ou repos) ; sans cible de repos, la cible unique.
        const [list, effective, declared] = await Promise.all([entries.listByDate(today), loadDayTarget(data, today), completeness.get(today)]);
        // La déclaration d'Ali prime sur la déduction (D-81) : même état que le Journal.
        const day = aggregateDay(today, list.map(toMealEntryInput), declared?.state);
        const target = effective?.target ?? null;
        if (live) setLoad({ status: 'ready', day, target, remaining: remainingForDay(target, day), dayType: effective?.type ?? null });
      } catch {
        if (live) setLoad({ status: 'failed' });
      }
    })();
    return () => {
      live = false;
    };
  }, [data, today, synced]);

  const title = (info: string | null) => (
    <div className="ct-today__title-row">
      <h2 id="ct-nutrition-card-title" className="ct-today__eyebrow ct-section-title">
        {tNutrition('cardTitle')}
      </h2>
      {info === null ? null : <InfoTip subject={tNutrition('cardTitle')} text={info} />}
    </div>
  );
  if (load.status === 'loading') return null;
  if (load.status !== 'ready') {
    return (
      <section className="ct-today__card ct-today__card--flat ct-nutrition-card" aria-labelledby="ct-nutrition-card-title">
        {title(null)}
        <EmptyLine>{tNutrition('cardLoadFailed')}</EmptyLine>
      </section>
    );
  }
  const { day, target, remaining, dayType } = load;
  const known = target !== null && remaining !== null && remaining.kcal !== null;
  const info = [dayType === null ? null : tNutrition(dayType === 'rest' ? 'dayTypeRest' : 'dayTypeTraining'), day.entryCount === 0 ? tNutrition('emptyToday') : tNutrition(day.state === 'complete' ? (day.origin === 'declared' ? 'dayCompleteDeclared' : 'dayCompleteInferred') : 'dayPartial')]
    .filter((x): x is string => x !== null)
    .join(' ');
  const pct = target === null || target.kcal <= 0 || day.kcal === null ? 0 : Math.max(0, Math.min(100, (day.kcal / target.kcal) * 100));
  const macros = target === null ? [] : ([['macroProteinShort', day.proteinG, target.proteinG], ['macroCarbShort', day.carbG, target.carbG], ['macroFatShort', day.fatG, target.fatG]] as const);
  return (
    // ERGO-01 : bloc à plat (Aujourdhui-apres.dc.html), le chiffre héros suffit à le détacher ; marge de carte conservée.
    <section className="ct-today__card ct-today__card--flat ct-nutrition-card" aria-labelledby="ct-nutrition-card-title">
      {title(known ? info : null)}
      {!known ? (
        <>
          <EmptyLine>{target === null ? tNutrition('noTarget') : tNutrition('unknown')}</EmptyLine>
          {day.entryCount === 0 ? <EmptyLine>{tNutrition('emptyToday')}</EmptyLine> : null}
        </>
      ) : (
        <>
          <KcalHero kcal={remaining.kcal} />
          <div className="ct-today__kcal-bar" role="img" aria-label={tNutrition('cardBarLabel', { pct: formatInt(pct) })}>
            <div className="ct-today__kcal-fill" style={{ width: `${String(pct)}%` }} />
          </div>
          {day.entryCount === 0 ? (
            <EmptyLine>{tNutrition('emptyToday')}</EmptyLine>
          ) : allEmpty(macros.map(([, done]) => done)) ? null : (
            <p className="ct-today__pgl">
              {macros.map(([key, done, goal], index) => (
                <span key={key}>
                  {index === 0 ? '' : SEP}
                  {tTodayPc(key)} {done === null ? tNutrition('unknown') : tTodayPc('macroOf', { done: formatInt(done), target: formatInt(goal) })}
                </span>
              ))}
            </p>
          )}
        </>
      )}
      {target === null ? (
        <Button variant="secondary" fullWidth onClick={() => navigate({ tab: 'nutrition', screen: 'strategy' })}>
          {tNutrition('setTarget')}
        </Button>
      ) : null}
      {/* EAU-0330 (D-1026) : « + Verre » d'un geste, total du jour sur la cible ; annulation d'un verre ajouté par erreur. */}
      <WaterToday today={today} />
      {/* « + Repas » : Rechercher, Ajout rapide, Recettes ; puis Repas récents (les repas rapides, même écran) et le Journal (ERGO-01b P2, REPAS-029a). */}
      <DisclosureRow title={tNutrition('cardPlusMeal')}>
        <div className="ct-today__menu">
          <p className="ct-today__muted">{tNutrition('cardAddMeal')}</p>
          <Button variant="secondary" fullWidth onClick={() => navigate({ tab: 'nutrition', screen: 'journal', search: true })}>
            {tNutrition('cardMenuSearch')}
          </Button>
          <Button variant="secondary" fullWidth onClick={() => navigate({ tab: 'nutrition', screen: 'journal', quick: true })}>
            {tNutrition('addQuick')}
          </Button>
          <Button variant="secondary" fullWidth onClick={() => navigate({ tab: 'nutrition', screen: 'recipes' })}>
            {tNutrition('sectionRecipes')}
          </Button>
          <Button variant="secondary" fullWidth onClick={() => navigate({ tab: 'nutrition', screen: 'journal', meals: true })}>
            {tNutrition('cardRecentMeals')}
          </Button>
          <Button variant="secondary" fullWidth onClick={() => navigate({ tab: 'nutrition', screen: 'journal' })}>
            {tNutrition('cardOpen')}
          </Button>
        </div>
      </DisclosureRow>
      <DisclosureRow title={tNutrition('cardDetails')}>
        <NutritionTodayDetails />
      </DisclosureRow>
    </section>
  );
}
