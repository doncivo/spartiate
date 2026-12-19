/**
 * Textes de la séance effort maximal (MAX-0340, BL-225, D-1053 ; textes validés par Ali : D-1249, D-1250 = Q-115 A, D-1296 = Q-135 A).
 * Importé seulement par des blocs chargés à la demande (carte « Séance du jour », bilan de l'écran Cycle, séance active, journal).
 */
export const maxEffortFr = {
  title: 'Séance effort maximal',
  subtitle: 'Fin de cycle : séries progressives puis une série au maximum de répétitions par mouvement principal. Facultatif.',
  info: 'Recale le 1RM du cycle suivant à partir de ta meilleure série ; ton historique ne change pas.',
  ignore: 'Ignorer',
  postponed: 'Séance effort maximal reportée : récupération basse',
  postponedInfo: 'Recovery du jour : {score} ; seuil : {threshold}. Elle sera reproposée demain.',
  amrap: 'Max de répétitions : arrête-toi à la dernière répétition propre',
  recalibrated: '1RM recalé : {from} → {to} kg',
  capped: 'hausse limitée à 10 %',
  marker: 'Effort maximal',
  exercises: 'Mouvements testés',
  error: 'La séance effort maximal n’a pas pu être lancée ni ignorée. Réessaie.',
} as const;
