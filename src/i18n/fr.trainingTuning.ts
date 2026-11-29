/**
 * MOTEUR-0307 (§ 11, D-902) : réglages du moteur d'un exercice, dans sa fiche. Catalogue chargé avec le bloc à la demande (hors du départ).
 */
export const trainingTuningFr = {
  title: 'Réglages du moteur',
  hint: 'Pour cet exercice seulement. Laisse vide pour garder la valeur du moteur ; une valeur ne peut que rendre le moteur plus prudent ou l’adapter à ton matériel.',
  defaultRange: 'Par défaut : {value} · de {min} à {max}',
  save: 'Enregistrer les réglages',
  reset: 'Revenir aux valeurs par défaut',
  saved: 'Réglages enregistrés : la prochaine proposition en tient compte.',
  resetDone: 'Valeurs par défaut rétablies.',
  invalid: 'Valeur hors des bornes : {fields}.',
  invalidJoin: ', ',
  loadError: 'Réglages illisibles : les valeurs du moteur s’appliquent.',
  writeError: 'Enregistrement impossible : rien n’a changé.',
  deloadLoad: 'Charge en deload (%)',
  maxGainPerSession: 'Hausse maximale par séance (%)',
  snapTolerance: 'Tolérance d’arrondi au matériel (%)',
  easyRecalibrationGain: 'Recalibrage « Facile » (%)',
  unknownIncrementKg: 'Cran supposé sans grille (kg)',
  fatigueDrop: 'Baisse signalant la fatigue (%)',
  stallSessions: 'Séances sans progrès avant stagnation',
  detrainStartDays: 'Jours avant la décote d’inactivité',
  lowRecoveryLoad: 'Charge si récupération basse (%)',
  timeStepMaxSec: 'Pas maximal d’un chronométré (s)',
} as const;
