import type { MethodPlan, MethodStep } from '../domain/training/methodEngine';
import type { PrescribedSet } from '../domain/training/types';
import { formatLocaleNumber } from './units';
import { progressionLoad, tProgression } from './progressionText';


/**
 * PROG-0341 (Q-131 A, D-1287) : textes d'une proposition à méthode (programme connu). Chargé avec la séance (bloc à la demande), jamais au départ.
 * Nombres à la française ; la série « + » est dite « au maximum ».
 */

const pct = (share: number): string => formatLocaleNumber(Math.round(share * 1000) / 10, { maximumFractionDigits: 1 });
const num = (n: number): string => formatLocaleNumber(n, { maximumFractionDigits: 2 });

/** Séries proposées : « 60 kg × 5 · 67,5 kg × 5 · 77,5 kg × 5+ au maximum » ; charge inconnue : répétitions seules. */
export function methodSetsText(sets: readonly PrescribedSet[], held: 1 | 2 | null): string {
  return sets
    .map((s) =>
      s.loadKg === null
        ? tProgression(s.reps === 1 ? 'methodSetToEnterOne' : 'methodSetToEnter', { reps: num(s.reps) })
        : tProgression(s.amrap === true ? 'methodSetMax' : 'methodSet', { load: progressionLoad(s.loadKg, held), reps: num(s.reps) }),
    )
    .join(tProgression('repsJoin'));
}

const percentList = (sets: readonly { readonly percent: number; readonly reps: number; readonly amrap: boolean }[]): string =>
  sets.map((s) => tProgression(s.amrap ? 'methodPercentMax' : 'methodPercent', { percent: pct(s.percent), reps: num(s.reps) })).join(', ');

/** Étape nommée (méthode et étape) d'une ligne. */
export function methodStepText(step: MethodStep): string {
  switch (step.kind) {
    case 'wendler-main':
      return step.tmKg === null
        ? tProgression('methodWendlerMainNoTm', { week: num(step.week), sets: percentList(step.sets) })
        : tProgression('methodWendlerMain', { week: num(step.week), sets: percentList(step.sets), tm: progressionLoad(step.tmKg, null) });
    case 'wendler-supplemental':
      return tProgression('methodWendlerSupplemental', { sets: num(step.sets), reps: num(step.reps), percent: pct(step.percent) });
    case 'gzclp':
      if (step.retest) return tProgression('methodGzclpRetest', { tier: step.tier });
      return tProgression(step.amrap ? 'methodGzclpMax' : 'methodGzclp', { tier: step.tier, sets: num(step.sets), reps: num(step.reps) });
    case 'linear': {
      const base = { sets: num(step.sets), reps: `${num(step.reps)}${step.amrap ? '+' : ''}` };
      if (step.action === 'increase') return tProgression('methodLinearIncrease', { ...base, increment: progressionLoad(step.incrementKg, null) });
      if (step.action === 'hold') return tProgression('methodLinearHold', base);
      if (step.action === 'deload') return tProgression('methodLinearDeload', base);
      return tProgression('methodLinearStart', base);
    }
    case 'percent-sets':
      return step.tmKg === null ? tProgression('methodNsunsNoTm', { sets: percentList(step.sets) }) : tProgression('methodNsuns', { sets: percentList(step.sets), tm: progressionLoad(step.tmKg, null) });
    case 'double-progression':
      return '';
  }
}

/** Phrase de la méthode : les étapes des lignes de l'exercice, dans l'ordre. */
export const methodPlanText = (plan: MethodPlan): string => plan.steps.map(methodStepText).filter((t) => t !== '').join(' ');
