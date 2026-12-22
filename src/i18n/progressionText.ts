import type { AlertParams, ConstraintAlert, ExplainedOption, Explanation, ExplanationKey, ExplanationNote, ExplanationParams, NoteParams, OptionKey, OptionParams } from '../domain/training/explain';
import { catalogText, type CatalogTranslator } from './catalogText';
import { progressionFr } from './fr.progression';
import type { FormattedNumber, ParamNames } from './types';
import { formatLocaleNumber } from './units';
import { tPlural } from './plural';

/** Textes de la prescription (I2-01) ; importé seulement par le composant à la demande `ExerciseProgression`. */
export type ProgressionTextKey = keyof typeof progressionFr;

/**
 * SHELL-0311b (C-085) : traducteur typé par le catalogue (paramètres `{x}` contrôlés par tsc, comme `catalogText`), plus aucun paramètre
 * libre. Les phrases venues du moteur passent par `explanationText`, `progressionNoteText`, `alertText` et `optionText`, qui n'acceptent
 * que les paires clé / paramètres émises par le domaine (src/domain/training/explain.ts).
 */
export const tProgression: CatalogTranslator<typeof progressionFr> = catalogText(progressionFr);

/** SEANCE-0292b (BL-111) : jour d'une décision, « 12 novembre ». */
export const progressionDay = (iso: string): string => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

/** Nombre d'haltères tenus (ERGO-02) : `null` hors exercice à haltères. */
type Held = 1 | 2 | null;

/** Nombre à la française : 62.5 → « 62,5 », 1500 → « 1 500 » (SHELL-0311b, C-084 : espace fine insécable, comme `formatLocaleNumber`). */
export const progressionNumber = (n: number): FormattedNumber => formatLocaleNumber(n, { maximumFractionDigits: 20 }) as FormattedNumber;

/** Valeur d'un champ de saisie prérempli : virgule française, jamais de séparateur de milliers (`parse` de l'écran le refuserait : 1 000 kg). */
export const progressionInput = (n: number): string => String(n).replace('.', ',');

/** Nombres des alertes, choix et notes écrits à la française (7.5 % → « 7,5 % »). */
const formatCounts = (params: Readonly<Record<string, number>>): Record<string, string | number> => {
  const out: Record<string, string | number> = { ...params };
  for (const name of ['cut', 'ratio', 'rank'] as const) {
    const value = params[name];
    if (typeof value === 'number') out[name] = progressionNumber(value);
  }
  return out;
};

/** ERGO-02 (D-261) : charge affichée, « 2 × 26 kg » pour deux haltères (la valeur reste celle d'un haltère). */
export const progressionLoad = (n: number, held: Held): string => tProgression(held === 2 ? 'loadPair' : 'loadSingle', { load: progressionNumber(n) });

// -----------------------------------------------------------------------------------------------------------------------------------
// Clés du domaine → clés du catalogue.
// -----------------------------------------------------------------------------------------------------------------------------------

const EXPLAIN_TEXT = {
  toEnter: 'explainToEnter',
  unsupported: 'explainUnsupported',
  decision: 'explainDecision',
  increase: 'explainIncrease',
  increaseUnknownStep: 'explainIncreaseUnknownStep',
  repLadder: 'explainRepLadder',
  recalibration: 'explainRecalibration',
  holdHard: 'explainHoldHard',
  extraRep: 'explainExtraRep',
  extraRepCapped: 'explainExtraRepCapped',
  extraRepMax: 'explainExtraRepMax',
  fatigue: 'explainFatigue',
  inactivity: 'explainInactivity',
  inactivityHeld: 'explainInactivityHeld',
  deload: 'explainDeload',
  recoveryLow: 'explainRecoveryLow',
  recoveryLowSet: 'explainRecoveryLowSet',
  redDay: 'explainRedDay',
  redDayHeld: 'explainRedDayHeld',
  lightened: 'explainLightened',
  lightenedHeld: 'explainLightenedHeld',
  position: 'explainPosition',
  positionHeld: 'explainPositionHeld',
  assistDecrease: 'explainAssistDecrease',
  assistDecreaseUnknownStep: 'explainAssistDecreaseUnknownStep',
  extraRepAssistMin: 'explainExtraRepAssistMin',
  inactivityAssistHeld: 'explainInactivityAssistHeld',
  recoveryLowAssistHeld: 'explainRecoveryLowAssistHeld',
  bodyweightRepLadder: 'explainBodyweightRepLadder',
  ballastAdd: 'explainBallastAdd',
  ballastNone: 'explainBallastNone',
  timeIncrease: 'explainTimeIncrease',
  timeLadder: 'explainTimeLadder',
  distanceLadder: 'explainDistanceLadder',
  distanceIncrease: 'explainDistanceIncrease',
  distanceLoadIncrease: 'explainDistanceLoadIncrease',
  holdHardNoLoad: 'explainHoldHardNoLoad',
  deloadNoLoad: 'explainDeloadNoLoad',
  inactivityNoLoad: 'explainInactivityNoLoad',
  recoveryLowNoLoad: 'explainRecoveryLowNoLoad',
  redDayNoLoad: 'explainRedDayNoLoad',
  lightenedNoLoad: 'explainLightenedNoLoad',
  decisionNoLoad: 'explainDecisionNoLoad',
  maxEffort: 'explainMaxEffort',
  revert: 'explainRevert',
  declaredFatigue: 'explainDeclaredFatigue',
  declaredFatigueNoLoad: 'explainDeclaredFatigueNoLoad',
} as const satisfies Readonly<Record<ExplanationKey, ProgressionTextKey>>;

/** ERGO-02b : phrase d'un écart en kg pour deux haltères (« +2 kg par haltère »), l'écart du moteur étant celui d'un haltère (D-261). */
const PAIR_TEXT: Partial<Record<ProgressionTextKey, ProgressionTextKey>> = {
  explainIncrease: 'explainIncreasePair',
  explainDistanceLoadIncrease: 'explainDistanceLoadIncreasePair',
  explainIncreaseUnknownStep: 'explainIncreaseUnknownStepPair',
  explainRecalibration: 'explainRecalibrationPair',
  explainPosition: 'explainPositionPair',
  explainInactivity: 'explainInactivityPair',
  explainRedDay: 'explainRedDayPair',
  explainLightened: 'explainLightenedPair',
  explainAssistDecrease: 'explainAssistDecreasePair',
  explainAssistDecreaseUnknownStep: 'explainAssistDecreaseUnknownStepPair',
};

const NOTE_TEXT = {
  notePartialIgnored: 'notePartialIgnored',
  noteOutlierHeld: 'noteOutlierHeld',
  noteGridToVerify: 'noteGridToVerify',
  noteReferenceOffGrid: 'noteReferenceOffGrid',
  noteReferenceBelowGrid: 'noteReferenceBelowGrid',
  notePosition: 'notePosition',
  notePositionValues: 'notePositionValues',
  noteBodyweightUnknown: 'noteBodyweightUnknown',
  noteAssistanceHeld: 'noteAssistanceHeld',
  noteDecisionReference: 'noteDecisionReference',
  noteMaxEffortReference: 'noteMaxEffortReference',
} as const satisfies Readonly<Record<keyof NoteParams, ProgressionTextKey>>;

const ALERT_TEXT = {
  alertFatigue: 'alertFatigue',
  alertStall: 'alertStall',
  alertInactivity: 'alertInactivity',
  alertInactivityAssistHeld: 'alertInactivityAssistHeld',
  alertDeload: 'alertDeload',
  alertRecoveryLow: 'alertRecoveryLow',
  alertRecoveryLowSet: 'alertRecoveryLowSet',
  alertRecoveryAssistHeld: 'alertRecoveryAssistHeld',
  alertRecoveryAssistHeldSet: 'alertRecoveryAssistHeldSet',
  alertRedDayAssistHeld: 'alertRedDayAssistHeld',
  alertRedDay: 'alertRedDay',
  alertLightened: 'alertLightened',
  alertLightenedAssistHeld: 'alertLightenedAssistHeld',
} as const satisfies Readonly<Record<keyof AlertParams, ProgressionTextKey>>;

const OPTION_TEXT = {
  optionFatigueLoad: 'optionFatigueLoad',
  optionFatigueReps: 'optionFatigueReps',
  optionStallVariant: 'optionStallVariant',
  optionStallRange: 'optionStallRange',
  optionStallMiniDeload: 'optionStallMiniDeload',
} as const satisfies Readonly<Record<OptionKey, ProgressionTextKey>>;

/**
 * Contrôle de type : chaque `{x}` du texte d'une clé est un paramètre émis par le domaine pour cette clé (`value` est ajouté par l'écran).
 * Un nom manquant fait échouer `tsc` ici.
 */
type Missing<Texts extends Readonly<Record<string, ProgressionTextKey>>, Params> = {
  [K in keyof Texts & keyof Params]: Exclude<ParamNames<(typeof progressionFr)[Texts[K]]>, keyof Params[K] | 'value'>;
}[keyof Texts & keyof Params];
type Assert<T extends never> = T;
export type ProgressionParamsCovered = [
  Assert<Missing<typeof EXPLAIN_TEXT, ExplanationParams>>,
  Assert<Missing<typeof NOTE_TEXT, NoteParams>>,
  Assert<Missing<typeof ALERT_TEXT, AlertParams>>,
  Assert<Missing<typeof OPTION_TEXT, OptionParams>>,
];

/**
 * Seul point où une clé calculée rejoint le catalogue : les paires sont celles du domaine, contrôlées ci-dessus. Limite (I18N-0314, D-1007) : la clé
 * étant une union calculée à l'exécution, `TextParams` ne peut pas la suivre ; les paramètres en mètres (`delta`, `m`) passent ici par
 * `progressionNumber` (FormattedNumber) dans `explanationText`, vérifiés par tests/unit/thousandsSeparator.test.ts, pas par le compilateur.
 */
const render = tProgression as unknown as (key: ProgressionTextKey, params: Readonly<Record<string, string | number>>) => string;

/**
 * CYCLE-0316 (B2) : durée de pause des textes d'inactivité (paramètre `pause`, en jours, tiré de la configuration par le domaine) ; en
 * semaines quand elle tombe juste (21 → « 3 semaines »), sinon en jours (17 → « 17 jours »).
 */
export const inactivityPauseText = (days: number): string =>
  days > 0 && days % 7 === 0 ? tPlural(tProgression, days / 7, 'pauseWeeksOne', 'pauseWeeksMany') : tPlural(tProgression, days, 'pauseDaysOne', 'pauseDaysMany');

/** Paramètre `pause` (jours) écrit en durée. */
const withPause = (params: Record<string, string | number>, source: Readonly<Record<string, number>>): Record<string, string | number> =>
  typeof source['pause'] === 'number' ? { ...params, pause: inactivityPauseText(source['pause']) } : params;

const numbersOf = (params: object): Readonly<Record<string, number>> => params as Readonly<Record<string, number>>;

/** Phrase de la raison principale ; un écart en kg (`delta`) pour deux haltères prend la variante « par haltère » (D-261). */
export function explanationText(explanation: Explanation, held: Held): string {
  const textKey: ProgressionTextKey = EXPLAIN_TEXT[explanation.key];
  const source = numbersOf(explanation.params);
  const params: Record<string, string | number> = { ...source };
  if (typeof source['load'] === 'number') params['load'] = progressionLoad(source['load'], held);
  for (const name of ['delta', 'cut', 'm', 'sec', 'kg'] as const) {
    const value = source[name];
    if (typeof value === 'number') params[name] = progressionNumber(value);
  }
  const pair = held === 2 && typeof source['delta'] === 'number' ? PAIR_TEXT[textKey] : undefined;
  return render(pair ?? textKey, withPause(params, source));
}

/**
 * SEANCE-0291 revue (BL-106) : texte d'une note du moteur (`explanationNotes`), paramètre de charge `load` écrit à la française et en paire
 * d'haltères (« 2 × 22,5 kg ») quand l'exercice se fait avec deux haltères (`held` = 2) ; les autres paramètres tels quels.
 */
export function progressionNoteText(note: ExplanationNote, held: Held): string {
  const source = numbersOf(note.params);
  const params = formatCounts(source);
  // MAX-0340 : 1RM recalé, jamais une charge tenue.
  if (typeof source['kg'] === 'number') params['kg'] = progressionNumber(source['kg']);
  // SEANCE-0292b (D-496) : la charge retenue « kept » s'écrit comme « load ».
  for (const name of ['load', 'kept'] as const) {
    const kg = source[name];
    if (typeof kg === 'number') params[name] = progressionLoad(kg, held);
  }
  return render(NOTE_TEXT[note.key], params);
}

/** Alerte d'une contrainte active (I2-02). */
export const alertText = (alert: ConstraintAlert): string => render(ALERT_TEXT[alert.key], withPause(formatCounts(numbersOf(alert.params)), numbersOf(alert.params)));

/** Choix facultatif ; `value` est la valeur proposée, déjà écrite par l'écran (vide si le choix n'en porte pas). */
export const optionText = (option: ExplainedOption, value: string): string => render(OPTION_TEXT[option.key], { ...formatCounts(numbersOf(option.params)), value });
