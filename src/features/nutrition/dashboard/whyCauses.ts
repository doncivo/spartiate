import type { CheckInReason } from '../../../domain/nutrition';
import { formatDayShort, tNutrition, type NutritionPlainKey } from '../../../i18n/nutritionText';

export type Fix = 'profile' | 'objective' | 'journal' | 'plan';
export interface Cause {
  readonly key: string;
  readonly text: string;
  readonly extra?: string;
  readonly fixes: readonly Fix[];
}

/** Données minimales (aucune règle nouvelle, § 15.2) : les mêmes calculs que les cartes du Bilan. */
export interface CauseInput {
  readonly profileComplete: boolean;
  readonly hasTarget: boolean;
  readonly tdeeValue: number | null;
  readonly tdeeReasons: readonly string[];
  readonly coverageSufficient: boolean;
  readonly lastWeighInDate: string | null;
  /** iPhone seulement : la mention de l'import Santé n'a pas de sens sur PC. */
  readonly healthImport: boolean;
  /** Raisons de suspension du check-in (vides quand il n'est pas suspendu). */
  readonly checkInReasons: readonly CheckInReason[];
}

const REASON_KEY: Readonly<Record<CheckInReason, NutritionPlainKey | null>> = {
  'manual-style': null,
  'no-weight': 'reasonNoWeight',
  'no-tdee': 'reasonNoTdee',
  'insufficient-coverage': 'reasonCoverage',
  'no-goal-rate': 'reasonNoGoalRate',
};
const REASON_FIX: Readonly<Record<CheckInReason, Fix>> = { 'manual-style': 'plan', 'no-weight': 'profile', 'no-tdee': 'objective', 'insufficient-coverage': 'journal', 'no-goal-rate': 'objective' };
/** Cause du Bilan que la raison du check-in recouvre : une même cause n'est dite qu'une fois. */
const REASON_CAUSE: Readonly<Partial<Record<CheckInReason, string>>> = { 'no-weight': 'weigh', 'no-tdee': 'tdee', 'insufficient-coverage': 'coverage' };

/**
 * Causes du bandeau, dédoublonnées par CAUSE (clé), jamais par texte rendu : si le Bilan et le check-in signalent la même cause, la
 * ligne du Bilan est gardée et les liens (écrans qui règlent le problème) des deux sources sont réunis. Une cause distincte reste.
 */
export function buildCauses(input: CauseInput): Cause[] {
  const causes: Cause[] = [];
  const add = (cause: Cause): void => {
    const at = causes.findIndex((c) => c.key === cause.key);
    if (at < 0) {
      causes.push(cause);
      return;
    }
    const known = causes[at] as Cause;
    // FIX-0323 (BL-234, D-1059) : la phrase de couverture du Bilan dit déjà la règle du check-in ; elle reste seule, sans redite.
    if (cause.key === 'coverage') {
      causes[at] = { ...known, fixes: [...known.fixes, ...cause.fixes.filter((f) => !known.fixes.includes(f))] };
      return;
    }
    // Même cause : la raison du check-in se range dans `extra` quand son texte apporte autre chose (rien ne disparaît).
    const extra = cause.text !== known.text && !(known.extra ?? '').includes(cause.text) ? [known.extra, cause.text].filter(Boolean).join(' ') : known.extra;
    causes[at] = { ...known, ...(extra ? { extra } : {}), fixes: [...known.fixes, ...cause.fixes.filter((f) => !known.fixes.includes(f))] };
  };
  if (!input.profileComplete) add({ key: 'profile', text: tNutrition('profileIncomplete'), fixes: ['profile'] });
  if (!input.hasTarget) add({ key: 'target', text: tNutrition('noTarget'), fixes: ['plan'] });
  if (input.tdeeValue === null) add({ key: 'tdee', text: tNutrition('tdeeNone'), fixes: ['profile', 'objective'] });
  if (input.tdeeReasons.includes('no-recent-weigh-in-at-start') || input.tdeeReasons.includes('no-recent-weigh-in-at-end')) {
    add({ key: 'weigh', text: tNutrition('tdeeWeighInNeeded'), ...(input.lastWeighInDate ? { extra: tNutrition(input.healthImport ? 'weighInStale' : 'weighInStalePc', { date: formatDayShort(input.lastWeighInDate) }) } : {}), fixes: ['profile'] });
  }
  if (!input.coverageSufficient) add({ key: 'coverage', text: tNutrition('coverageInsufficient'), fixes: ['journal'] });
  for (const reason of input.checkInReasons) {
    const key = REASON_KEY[reason];
    if (key !== null) add({ key: REASON_CAUSE[reason] ?? reason, text: tNutrition(key), fixes: [REASON_FIX[reason]] });
  }
  return causes;
}
