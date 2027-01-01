/**
 * Textes de la séance effort maximal (MAX-0340, BL-225, D-1053 ; textes validés par Ali : D-1249, D-1250 = Q-115 A, D-1296 = Q-135 A ; raisons de
 * report D-1414 et D-1415, bouton du bilan D-1418).
 * Importé seulement par des blocs chargés à la demande (carte « Séance du jour », bilan de l'écran Cycle, séance active, journal).
 */
export const maxEffortFr = {
  title: 'Séance effort maximal',
  subtitle: 'Fin de cycle : séries progressives puis une série au maximum de répétitions par mouvement principal. Facultatif.',
  info: 'Recale le 1RM du cycle suivant à partir de ta meilleure série ; ton historique ne change pas.',
  ignore: 'Ignorer',
  launchFromReview: 'Lancer la séance effort maximal',
  postponed: 'Séance effort maximal reportée : {reasons}',
  reasonRecovery: 'récupération basse',
  reasonSleep: 'sommeil sous {hours} h',
  reasonRestingHr: 'FC de repos élevée',
  reasonJoin: ', ',
  postponedInfo: 'Recovery du jour : {score} ; seuil : {threshold}.',
  postponedInfoSleep: 'Sommeil de la nuit : {duration} ; seuil : {hours} h.',
  postponedInfoRestingHr: 'FC de repos : {bpm} bpm, {percent} % au-dessus de ta base ({base} bpm) ; seuil : {threshold} %.',
  tomorrow: 'Elle sera reproposée demain.',
  unreadable: 'Séance effort maximal non proposée : récupération illisible',
  unreadableInfo: 'Ta récupération n’a pas pu être lue : impossible de vérifier que tu es prêt pour un test.',
  unreadableLater: 'La séance reviendra quand elle sera lisible.',
  importFailed: 'Séance effort maximal non proposée : import Santé en échec',
  importFailedInfo: 'Le dernier import d’Apple Santé a échoué : ta nuit n’a pas pu être vérifiée. Relance-le dans Plus › Apple Santé.',
  importFailedLater: 'La séance reviendra dès que les données seront lues.',
  gone: 'La séance effort maximal n’est plus proposée : rien n’a été lancé.',
  changed: 'La séance effort maximal a changé depuis l’affichage : rien n’a été lancé. Tu peux la relancer.',
  openWorkout: 'Une séance est déjà ouverte : termine-la ou abandonne-la d’abord. Rien n’a été lancé.',
  ballast: 'lest {load}',
  bodyOnly: 'poids du corps',
  amrap: 'Max de répétitions : arrête-toi à la dernière répétition propre',
  recalibrated: '1RM recalé : {from} → {to} kg',
  recalibratedTotal: '1RM recalé : {from} → {to} kg au total, soit {ballast} kg de lest',
  capped: 'hausse limitée à 10 %',
  marker: 'Effort maximal',
  exercises: 'Mouvements testés',
  error: 'La séance effort maximal n’a pas pu être lancée ni ignorée. Réessaie.',
} as const;
