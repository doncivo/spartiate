/**
 * Textes du suivi de l'eau (EAU-0330, BL-208, D-1026) : « + verre » d'Aujourd'hui, réglage du Plan, historique de 7 jours du Bilan. Importé seulement
 * par des blocs chargés à la demande. Aucune formulation de santé : un total, une cible, rien d'autre ; un jour sans verre n'est jamais « 0 ml ».
 */
export const nutritionWaterFr = {
  title: 'Eau',
  none: 'Aucun verre saisi aujourd’hui',
  target: 'Cible : {target} ml',
  total: '{total} ml sur {target} ml',
  add: '+ Verre de {ml} ml',
  undoLast: 'Annuler le dernier verre',
  undone: 'Verre de {ml} ml annulé.',
  restore: 'Rétablir',
  writeFailed: 'Verre non enregistré.',
  undoFailed: 'Le verre n’a pas pu être annulé. Rien n’a changé.',
  readFailed: 'L’eau n’a pas pu être lue.',
  planTitle: 'Eau',
  planHint: 'La cible et la taille du verre se règlent ici, sur cet appareil. Les verres bus, eux, se retrouvent sur le PC et l’iPhone.',
  targetLabel: 'Cible quotidienne (ml)',
  glassLabel: 'Taille du verre (ml)',
  save: 'Enregistrer l’eau',
  saved: 'Réglage de l’eau enregistré.',
  targetInvalid: 'La cible doit être comprise entre {min} et {max} ml.',
  glassInvalid: 'Le verre doit être compris entre {min} et {max} ml.',
  saveFailed: 'Le réglage de l’eau n’a pas été enregistré. Rien n’a changé.',
  weekTitle: 'Eau sur 7 jours',
  weekLabel: 'Eau sur 7 jours',
  weekNone: 'aucun verre',
  weekMl: '{ml} ml',
  weekReached: 'cible atteinte',
  weekAverage: 'Moyenne des jours saisis : {avg} ml',
  weekNoAverage: 'Aucune moyenne : aucun verre saisi',
  weekTarget: 'Cible : {target} ml par jour',
} as const;
