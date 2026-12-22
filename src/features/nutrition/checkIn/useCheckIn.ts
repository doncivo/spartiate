import { useMemo } from 'react';
import { checkInPeriod, checkInRestPlan, effectiveTarget, firstCheckIn, floorVerdict, proposeCheckIn, type CheckInResult } from '../../../domain/nutrition';
import { tdeeAt, type NutritionSnapshot } from '../useCases';

/**
 * NUTRI-0322 : calcul du check-in partagé par la carte du Bilan (`CheckInView`) et par le bandeau « Pourquoi rien ne se calcule »
 * (mêmes raisons, une seule source). Aucune règle nouvelle : tout vient de `proposeCheckIn` (§ 15.2).
 */
export function useCheckIn(snapshot: NutritionSnapshot) {
  const { prefs, targets, goal } = snapshot;
  const period = useMemo(() => checkInPeriod(snapshot.today, prefs.checkInWeekday), [snapshot.today, prefs.checkInWeekday]);
  const first = useMemo(() => firstCheckIn(snapshot.today, prefs.checkInWeekday, snapshot.days, snapshot.weighIns), [snapshot.today, prefs.checkInWeekday, snapshot.days, snapshot.weighIns]);
  const tdee = useMemo(() => tdeeAt(snapshot, period.weekEnd), [snapshot, period.weekEnd]);
  // Cible en vigueur pendant la semaine analysée : une décision prise pour la semaine suivante ne change pas la proposition relancée.
  const effective = effectiveTarget(targets, period.weekEnd, snapshot.today);
  const current = effective?.target ?? null;
  // FIX-0271 (U-12) : plan de repos actuel (une cible de repos enregistrée le matin du check-in compte), rapporté à la cible analysée.
  const restPlan = checkInRestPlan(targets, period.weekEnd, snapshot.today);
  // FIX-PLANCHER : une cible en vigueur sous 1 200 kcal n'a pu être écrite qu'avec la confirmation d'Ali ; le moteur la reprend.
  const confirmedInForce = current !== null && floorVerdict(current, restPlan) === 'confirm';
  const result: CheckInResult = useMemo(
    () =>
      proposeCheckIn({
        style: prefs.style,
        weekEnd: period.weekEnd,
        days: snapshot.days,
        weighIns: snapshot.weighIns,
        tdee: tdee.value,
        weightKg: tdee.weightKg,
        goal,
        currentTarget: current,
        lowFloorConfirmed: confirmedInForce,
        restPlan,
        leanMassKg: snapshot.leanMassKg ?? null,
      }),
    [prefs, goal, period.weekEnd, snapshot.days, snapshot.weighIns, snapshot.leanMassKg, tdee, current, restPlan, confirmedInForce],
  );
  return { period, first, tdee, current, restPlan, result };
}

