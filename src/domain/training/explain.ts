import type { ProgressionConfig } from './config';
import type { Prescription, PrescriptionHeadline, ProposalOption, ReasonCode } from './types';
import { inactivityPauseDays } from './constraints';

/**
 * Explication d'une prescription (PRD § 11.4 ; I2-01 PR 2/2, critères 10 et 11) : UNE phrase, choisie par la raison principale (`headline`)
 * et précisée par les raisons qui la qualifient (cran supposé, plafond, maximum du matériel). Module pur : il rend une clé et des nombres,
 * les textes sont dans `src/i18n/fr.progression.ts`.
 */

/** Aucun paramètre. */
type NoParams = Readonly<Record<never, never>>;
type Delta = Readonly<{ delta: number; sets: number; reps: number }>;
type Cut = Readonly<{ cut: number }>;
/** CYCLE-0316 (B2) : durée de pause (jours) à partir de laquelle la décote d'inactivité s'applique, tirée de la configuration active. */
type Pause = Readonly<{ pause: number }>;
type CutPause = Readonly<{ cut: number; pause: number }>;
type SetIndex = Readonly<{ set: number }>;

/**
 * SHELL-0311b (C-085) : chaque clé d'explication porte le type exact de ses paramètres ; le texte (`src/i18n/progressionText.ts`) ne reçoit
 * que ces paires, vérifiées par tsc (noms `{x}` du catalogue contenus dans les paramètres de la clé).
 */
export interface ExplanationParams {
  toEnter: NoParams;
  unsupported: NoParams;
  decision: Readonly<{ load: number }>;
  // MAX-0340 (D-1296) : charge recalée par la séance effort maximal.
  maxEffort: Readonly<{ kg: number }>;
  increase: Delta;
  increaseUnknownStep: Delta;
  repLadder: SetIndex;
  recalibration: Readonly<{ delta: number }>;
  holdHard: NoParams;
  extraRep: SetIndex;
  extraRepCapped: SetIndex;
  extraRepMax: SetIndex;
  fatigue: NoParams;
  inactivity: Readonly<{ delta: number; cut: number; pause: number }>;
  inactivityHeld: CutPause;
  deload: Readonly<{ sets: number; rir: number }>;
  recoveryLow: Cut;
  recoveryLowSet: Cut;
  redDay: Readonly<{ cut: number; delta: number }>;
  redDayHeld: NoParams;
  // ALLEGER-0330 (D-1105) : séance allégée (journée rouge acceptée et une série de moins).
  lightened: Readonly<{ cut: number; delta: number }>;
  lightenedHeld: NoParams;
  position: Readonly<{ delta: number; rank: number; cut: number }>;
  positionHeld: Readonly<{ rank: number }>;
  // FIX-ASSIST : exercice assisté (la charge saisie est l'assistance).
  assistDecrease: Delta;
  assistDecreaseUnknownStep: Delta;
  extraRepAssistMin: SetIndex;
  inactivityAssistHeld: CutPause;
  recoveryLowAssistHeld: NoParams;
  // MOTEUR-0281a : exercices sans charge (poids du corps, chronométrés).
  bodyweightRepLadder: SetIndex;
  ballastAdd: Readonly<{ load: number; reps: number; sets: number; top: number }>;
  ballastNone: SetIndex;
  timeIncrease: Readonly<{ delta: number; sets: number; sec: number }>;
  timeLadder: Readonly<{ delta: number; set: number }>;
  holdHardNoLoad: NoParams;
  deloadNoLoad: Readonly<{ sets: number; rir: number }>;
  inactivityNoLoad: Pause;
  recoveryLowNoLoad: NoParams;
  redDayNoLoad: NoParams;
  lightenedNoLoad: NoParams;
  decisionNoLoad: NoParams;
  // MOTEUR-0307 (BL-112) : exercices de distance (portés).
  distanceLadder: Readonly<{ delta: number; set: number }>;
  distanceIncrease: Readonly<{ delta: number; sets: number; m: number }>;
  distanceLoadIncrease: Readonly<{ delta: number; sets: number; m: number }>;
  // MOTEUR-0281b : retour à la prescription précédente, demandé depuis la fiche.
  revert: NoParams;
  // SESS-01d : fatigue déclarée, aucune hausse ce jour-là.
  declaredFatigue: Readonly<{ load: number }>;
  // MOTEUR-0281a × SESS-01d : poids du corps sans lest, le lest prévu n'est pas ajouté.
  declaredFatigueNoLoad: NoParams;
}

export type ExplanationKey = keyof ExplanationParams;

/** Union discriminée : `{ key: 'increase', params: {delta, sets, reps} } | …`. */
type Paired<M> = { readonly [K in keyof M]: { readonly key: K; readonly params: M[K] } }[keyof M];
export type Explanation = Paired<ExplanationParams>;

export type ConfidenceBand = 'low' | 'medium' | 'high';

/** Seuils du mot de confiance : « faible » sous 40 % (proposition provisoire, `provisionalBelow`), « moyenne » sous 70 %, « bonne » au-delà. */
const MEDIUM_FROM = 0.4;
const HIGH_FROM = 0.7;

export const confidencePercent = (confidence: number): number => Math.round(Math.min(1, Math.max(0, confidence)) * 100);

export function confidenceBand(confidence: number): ConfidenceBand {
  if (confidence < MEDIUM_FROM) return 'low';
  return confidence < HIGH_FROM ? 'medium' : 'high';
}

/** MOTEUR-0281a : exercice sans charge (poids du corps, chronométré). */
export const isUnloaded = (p: Prescription): boolean => p.metric === 'bodyweight-reps' || p.metric === 'time';

/** ALLEGER-0330 : séance allégée qui a retiré une série (journée rouge et série retirée ; la journée rouge seule n'en retire jamais, D-170). */
const lightenedSet = (p: Prescription): boolean => p.reasons.includes('recovery-red-day') && p.reasons.includes('recovery-set-removed');

export function explainPrescription(p: Prescription): Explanation {
  if (p.reasons.includes('declared-fatigue') && p.loadKg !== null) return isUnloaded(p) && p.loadKg === 0 ? { key: 'declaredFatigueNoLoad', params: {} } : { key: 'declaredFatigue', params: { load: p.loadKg } };
  const set = (p.ladderSetIndex ?? 0) + 1;
  const unloaded = isUnloaded(p);
  // MOTEUR-0307 : distance, les phrases « mêmes valeurs » (maintien, pause, récupération, deload sans baisse de charge) valent aussi.
  const sameValues = unloaded || p.metric === 'distance';
  const refValues = p.reference?.reps ?? [];
  switch (p.headline) {
    case 'distance-ladder': {
      const i = p.ladderSetIndex ?? 0;
      return { key: 'distanceLadder', params: { delta: (p.sets[i]?.reps ?? 0) - (refValues[i] ?? 0), set } };
    }
    case 'distance-increase':
      return { key: 'distanceIncrease', params: { delta: (p.sets[0]?.reps ?? 0) - (refValues[0] ?? 0), sets: refValues.length, m: refValues.length > 0 ? Math.min(...refValues) : 0 } };
    case 'ballast-add':
      return { key: 'ballastAdd', params: { load: p.loadKg ?? 0, reps: p.sets.length > 0 ? Math.min(...p.sets.map((s) => s.reps)) : 0, sets: refValues.length, top: refValues.length > 0 ? Math.min(...refValues) : 0 } };
    case 'time-increase':
      return { key: 'timeIncrease', params: { delta: (p.sets[0]?.reps ?? 0) - (refValues[0] ?? 0), sets: refValues.length, sec: refValues.length > 0 ? Math.min(...refValues) : 0 } };
    case 'time-ladder': {
      const i = p.ladderSetIndex ?? 0;
      return { key: 'timeLadder', params: { delta: (p.sets[i]?.reps ?? 0) - (refValues[i] ?? 0), set } };
    }
    case 'to-enter':
      return { key: 'toEnter', params: {} };
    case 'unsupported':
      return { key: 'unsupported', params: {} };
    case 'decision':
      // Une décision sans charge retenue ne fixe rien : « à saisir » (relecture de la #61, point C).
      if (p.loadKg === null) return { key: 'toEnter', params: {} };
      if (p.reasons.includes('revert-previous')) return { key: 'revert', params: {} };
      return unloaded ? { key: 'decisionNoLoad', params: {} } : { key: 'decision', params: { load: p.loadKg } };
    case 'max-effort':
      return { key: 'maxEffort', params: { kg: p.reference?.e1rmKg ?? 0 } };
    case 'increase': {
      const reps = p.reference?.reps ?? [];
      const delta = p.deltaKg ?? 0;
      const params = { delta: Math.abs(delta), sets: reps.length, reps: reps.length > 0 ? Math.min(...reps) : 0 };
      if (p.metric === 'distance') return { key: 'distanceLoadIncrease', params: { delta, sets: reps.length, m: reps.length > 0 ? Math.min(...reps) : 0 } };
      const unknown = p.reasons.includes('increment-unknown');
      // FIX-ASSIST : un cran négatif est une assistance plus faible (exercice assisté) : « Assistance −x kg », jamais « +x kg ».
      if (delta < 0) return { key: unknown ? 'assistDecreaseUnknownStep' : 'assistDecrease', params };
      return { key: unknown ? 'increaseUnknownStep' : 'increase', params: { ...params, delta } };
    }
    case 'rep-ladder':
      return { key: unloaded && p.loadKg === 0 ? 'bodyweightRepLadder' : 'repLadder', params: { set } };
    case 'recalibration':
      return { key: 'recalibration', params: { delta: p.deltaKg ?? 0 } };
    case 'hold-hard':
      return { key: sameValues ? 'holdHardNoLoad' : 'holdHard', params: {} };
    case 'extra-rep':
      if (p.reasons.includes('ballast-unavailable')) return { key: 'ballastNone', params: { set } };
      if (p.reasons.includes('gain-capped')) return { key: 'extraRepCapped', params: { set } };
      if (p.reasons.includes('equipment-max')) return { key: 'extraRepMax', params: { set } };
      if (p.reasons.includes('assistance-min')) return { key: 'extraRepAssistMin', params: { set } };
      return { key: 'extraRep', params: { set } };
    case 'fatigue':
      return { key: 'fatigue', params: {} };
    case 'inactivity': {
      // CYCLE-0316 (B2) : durée de pause tirée de la configuration active, jamais écrite en dur dans le texte.
      const pause = inactivityPauseDays(p.activeConfig);
      if (sameValues) return { key: 'inactivityNoLoad', params: { pause } };
      if (p.reasons.includes('assistance-held')) return { key: 'inactivityAssistHeld', params: { cut: percent(p.inactivityCut ?? 0), pause } };
      // I4-08 : l'écart dit est celui de la charge appliquée (arrondie au matériel), jamais la décote théorique ; aucun écart : charge maintenue.
      const ref = p.reference?.loadKg ?? 0;
      const delta = -(p.deltaKg ?? 0);
      if (!(delta > 0) || !(ref > 0)) return { key: 'inactivityHeld', params: { cut: percent(p.inactivityCut ?? 0), pause } };
      return { key: 'inactivity', params: { delta: Math.round(delta * 100) / 100, cut: Math.round((delta / ref) * 1000) / 10, pause } };
    }
    case 'deload':
      if (sameValues && !((p.loadKg ?? 0) < (p.reference?.loadKg ?? 0))) return { key: 'deloadNoLoad', params: { sets: p.sets.length, rir: p.rirTarget ?? 0 } };
      return { key: 'deload', params: { sets: p.sets.length, rir: p.rirTarget ?? 0 } };
    case 'position':
    {
      // L'écart dit est celui de la charge appliquée (arrondie au matériel), jamais la décote théorique (comme l'inactivité, I4-08).
      const ref = p.positionBasisKg ?? p.reference?.loadKg ?? 0;
      const delta = Math.abs(p.deltaKg ?? 0);
      const rank = p.positionRank ?? 1;
      if (!(delta > 0) || !(ref > 0)) return { key: 'positionHeld', params: { rank } };
      return { key: 'position', params: { delta: Math.round(delta * 100) / 100, rank, cut: Math.round((delta / ref) * 1000) / 10 } };
    }
    case 'recovery-low':
      if (sameValues) return { key: !p.reasons.includes('recovery-red-day') ? 'recoveryLowNoLoad' : lightenedSet(p) ? 'lightenedNoLoad' : 'redDayNoLoad', params: {} };
      if (p.reasons.includes('recovery-red-day')) {
        // Journée rouge acceptée (D-170) : charges × 0,95 arrondies au matériel vers le bas ; l'écart dit est celui de la charge appliquée.
        // Aucun écart (charge minimale du matériel, exercice assisté) : maintien dit.
        const ref = p.reference?.loadKg ?? 0;
        const delta = -(p.deltaKg ?? 0);
        if (!(delta > 0) || !(ref > 0)) return { key: lightenedSet(p) ? 'lightenedHeld' : 'redDayHeld', params: {} };
        return { key: lightenedSet(p) ? 'lightened' : 'redDay', params: { cut: recoveryCut(p), delta: Math.round(delta * 100) / 100 } };
      }
      if (p.reasons.includes('assistance-held')) return { key: 'recoveryLowAssistHeld', params: {} };
      return { key: p.reasons.includes('recovery-set-removed') ? 'recoveryLowSet' : 'recoveryLow', params: { cut: recoveryCut(p) } };
  }
}

export interface NoteParams {
  // MAX-0340 (D-1296) : repère de la séance effort maximal réduit par une contrainte (décharge, inactivité, récupération basse).
  noteMaxEffortReference: Readonly<{ kg: number }>;
  notePartialIgnored: NoParams;
  noteOutlierHeld: Readonly<{ ratio: number }>;
  noteGridToVerify: NoParams;
  noteReferenceOffGrid: Readonly<{ load: number; kept: number }>;
  noteReferenceBelowGrid: Readonly<{ load: number }>;
  notePosition: Readonly<{ rank: number; cut: number }>;
  notePositionValues: Readonly<{ rank: number; cut: number }>;
  noteBodyweightUnknown: NoParams;
  noteAssistanceHeld: NoParams;
  noteDecisionReference: NoParams;
}
export type ExplanationNoteKey = keyof NoteParams;
export type ExplanationNote = Paired<NoteParams>;

/**
 * I2-04 : précisions ajoutées à la phrase, dans cet ordre : dernière séance ignorée (moins de 50 % des séries faites), puis grille de charges
 * tirée d'un matériel « à vérifier ». Information seulement. Aucune note pour une décision d'Ali (reprise telle quelle) ni hors moteur.
 */
export function explanationNotes(p: Prescription): ExplanationNote[] {
  if (p.headline === 'decision' || p.headline === 'unsupported') return [];
  const notes: ExplanationNote[] = [];
  // BL-171 (D-657) : décision d'Ali réduite par une contrainte : la référence est la décision, pas la dernière séance.
  if (p.reasons.includes('decision-reference')) notes.push({ key: 'noteDecisionReference', params: {} });
  if (p.reasons.includes('max-effort-reference') && p.headline !== 'max-effort') notes.push({ key: 'noteMaxEffortReference', params: { kg: p.reference?.e1rmKg ?? 0 } });
  if (p.reasons.includes('partial-session-ignored')) notes.push({ key: 'notePartialIgnored', params: {} });
  // FIX-ABERR (C-005) : séance aberrante non confirmée, référence plafonnée à la séance d'avant.
  if (p.reasons.includes('outlier-excluded')) notes.push({ key: 'noteOutlierHeld', params: { ratio: percent(p.activeConfig.outlierRatio) } });
  if (p.reasons.includes('grid-to-verify')) notes.push({ key: 'noteGridToVerify', params: {} });
  // D-496 : charge ramenée sur la grille du profil (« kept ») ; sous la charge minimale du profil (D-536) : rien n’est proposé.
  if (p.reasons.includes('reference-off-grid') && p.reference !== null)
    notes.push(p.loadKg === null ? { key: 'noteReferenceBelowGrid', params: { load: p.reference.loadKg } } : { key: 'noteReferenceOffGrid', params: { load: p.reference.loadKg, kept: p.loadKg } });
  // Poids du corps inconnu (REV-01) : le 1RM et les écarts sont calculés sur le seul lest, ce que la phrase dit.
  if (p.reasons.includes('bodyweight-unknown')) notes.push({ key: 'noteBodyweightUnknown', params: {} });
  // Position (REV-01 constat 6) : dite en note quand la raison principale est autre (la charge reste au-dessus de la référence).
  // FIX-ASSIST : assistance maintenue malgré une réduction ; dite en note quand la phrase principale ne le dit pas déjà.
  if (p.reasons.includes('assistance-held') && p.headline !== 'inactivity' && p.headline !== 'recovery-low') notes.push({ key: 'noteAssistanceHeld', params: {} });
  // BL-112 : exercice sans charge, la décote porte sur les répétitions ou les secondes (le lest est inchangé).
  if (p.reasons.includes('position-discount') && p.headline !== 'position') notes.push({ key: isUnloaded(p) ? 'notePositionValues' : 'notePosition', params: { rank: p.positionRank ?? 1, cut: percent(p.positionCut ?? 0) } });
  return notes;
}

const percent = (fraction: number): number => Math.round(fraction * 100);
/** Baisse de charge Recovery en %, tirée de la configuration active (`lowRecoveryLoad`). */
const recoveryCut = (p: Prescription): number => percent(1 - p.activeConfig.lowRecoveryLoad);

// -----------------------------------------------------------------------------------------------------------------------------------
// Contraintes (I2-02) : une alerte par contrainte active hors raison principale, une phrase par choix facultatif.
// -----------------------------------------------------------------------------------------------------------------------------------

export interface AlertParams {
  alertFatigue: NoParams;
  alertStall: Readonly<{ sessions: number }>;
  alertInactivity: CutPause;
  alertInactivityAssistHeld: Pause;
  alertDeload: NoParams;
  alertRecoveryLow: Cut;
  alertRecoveryLowSet: Cut;
  alertRecoveryAssistHeld: NoParams;
  alertRecoveryAssistHeldSet: NoParams;
  alertRedDayAssistHeld: NoParams;
  alertRedDay: Cut;
  alertLightened: Cut;
  alertLightenedAssistHeld: NoParams;
}
export type ConstraintAlertKey = keyof AlertParams;
export type ConstraintAlert = Paired<AlertParams>;
/** Paramètres des choix facultatifs ; `{value}` est ajouté par l'écran (valeur proposée). */
export interface OptionParams {
  optionFatigueLoad: Cut;
  optionFatigueReps: Readonly<{ reps: number }>;
  optionStallVariant: NoParams;
  optionStallRange: NoParams;
  optionStallMiniDeload: Cut;
}
export type OptionKey = keyof OptionParams;
export type ExplainedOption = Paired<OptionParams>;

/** Contraintes dans l'ordre de `REASON_ORDER`, avec la raison principale qu'elles portent quand elles réduisent. */
const ALERTS: readonly { readonly reason: ReasonCode; readonly headline: PrescriptionHeadline | null; readonly key: ConstraintAlertKey }[] = [
  { reason: 'fatigue-drop', headline: 'fatigue', key: 'alertFatigue' },
  { reason: 'stall', headline: null, key: 'alertStall' },
  { reason: 'inactivity-discount', headline: 'inactivity', key: 'alertInactivity' },
  { reason: 'deload', headline: 'deload', key: 'alertDeload' },
  { reason: 'recovery-low', headline: 'recovery-low', key: 'alertRecoveryLow' },
];

/** Alertes des contraintes actives autres que la raison principale (déjà dite par la phrase), dans l'ordre normatif. */
export function constraintAlerts(p: Prescription): ConstraintAlert[] {
  // MOTEUR-0281a : exercice sans charge, aucune réduction de charge à dire ; la phrase principale dit la contrainte.
  if (isUnloaded(p)) return [];
  return ALERTS.filter((a) => p.reasons.includes(a.reason) && a.headline !== p.headline).map((a): ConstraintAlert => {
    if (a.key === 'alertStall') return { key: a.key, params: { sessions: p.activeConfig.stallSessions } };
    // BL-091 (FIX-ASSIST) : assistance maintenue, aucune « charge réduite de x % » : la contrainte est dite sans pourcentage.
    const held = p.reasons.includes('assistance-held');
    if (a.key === 'alertInactivity' && held) return { key: 'alertInactivityAssistHeld', params: { pause: inactivityPauseDays(p.activeConfig) } };
    if (a.key === 'alertRecoveryLow' && held && p.reasons.includes('recovery-red-day')) return { key: lightenedSet(p) ? 'alertLightenedAssistHeld' : 'alertRedDayAssistHeld', params: {} };
    if (a.key === 'alertRecoveryLow' && held && p.reasons.includes('recovery-set-removed')) return { key: 'alertRecoveryAssistHeldSet', params: {} };
    if (a.key === 'alertRecoveryLow' && held) return { key: 'alertRecoveryAssistHeld', params: {} };
    if (a.key === 'alertInactivity') return { key: a.key, params: { cut: percent(p.inactivityCut ?? 0), pause: inactivityPauseDays(p.activeConfig) } };
    if (a.key === 'alertRecoveryLow' && p.reasons.includes('recovery-red-day')) return { key: lightenedSet(p) ? 'alertLightened' : 'alertRedDay', params: { cut: recoveryCut(p) } };
    if (a.key === 'alertRecoveryLow') return { key: p.reasons.includes('recovery-set-removed') ? 'alertRecoveryLowSet' : a.key, params: { cut: recoveryCut(p) } };
    return a.key === 'alertDeload' ? { key: 'alertDeload', params: {} } : { key: 'alertFatigue', params: {} };
  });
}

export function explainOption(o: ProposalOption, config: ProgressionConfig): ExplainedOption {
  switch (o.kind) {
    case 'fatigue-load':
      return { key: 'optionFatigueLoad', params: { cut: percent(config.fatigueLoadCut) } };
    case 'fatigue-reps':
      return { key: 'optionFatigueReps', params: { reps: config.fatigueRepsCut } };
    case 'stall-variant':
      return { key: 'optionStallVariant', params: {} };
    case 'stall-range':
      return { key: 'optionStallRange', params: {} };
    case 'stall-mini-deload':
      return { key: 'optionStallMiniDeload', params: { cut: percent(config.miniDeloadCut) } };
  }
}
