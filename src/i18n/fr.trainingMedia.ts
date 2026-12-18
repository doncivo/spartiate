/**
 * Textes des médias d'exercice (I6-07, D-235) : texte alternatif, repli visible, attribution par source vérifiée (D-231). Catalogue chargé
 * avec le bloc à la demande `ExerciseMedia` (src/features/training/media), jamais dans le départ. L'adresse de la licence est écrite sans
 * schéma : texte affiché, jamais un lien ni un appel réseau.
 */
export const trainingMediaFr = {
  mediaAlt: 'Illustration : {name}',
  mediaUnavailable: 'Illustration indisponible',
  /** MEDIA-03 (D-413) : pictogramme dessiné pour le projet, mention discrète pour ne pas le confondre avec une photo. */
  pictogramAlt: 'Pictogramme : {name}, position de départ puis position d’arrivée',
  pictogramLabel: 'pictogramme',
  attributionEverkinetic: 'Illustration : Everkinetic (Greg Priday et contributeurs), CC BY-SA 4.0, creativecommons.org/licenses/by-sa/4.0',
  /** MEDIA-02 (D-302) : image adaptée (réduite, niveaux de gris), modification signalée comme l'exige CC BY-SA 4.0, 3(a)(1)(B). */
  attributionEverkineticWeb:
    'Illustration : Everkinetic (Greg Priday et contributeurs), CC BY-SA 4.0, creativecommons.org/licenses/by-sa/4.0 ; image réduite et passée en niveaux de gris',
  /** BL-010 (CONTENT-0293) : source à auteur par image (wger), CC BY-SA 4.0, image adaptée. */
  attributionWger: 'Illustration : {author} (wger.de), CC BY-SA 4.0, creativecommons.org/licenses/by-sa/4.0 ; image réduite et passée en niveaux de gris',
  /** VIDEO-0340 (D-1050, D-1074) : bouton vidéo sur la fiche et en séance ; libellés validés par Ali (D-1197). */
  videoOpen: 'Voir la vidéo',
  videoOpenLabel: 'Voir la vidéo : {name}',
  videoNetwork: 'S’ouvre dans le navigateur ; réseau requis.',
  videoFailed: 'Impossible d’ouvrir la vidéo. Vérifie le réseau puis réessaie.',
  /** VIDEO-0340 (D-1281, Q-125 A) : saisie du lien sur la fiche seulement ; « Retirer le lien » pour un exercice créé par Ali. */
  videoChange: 'Changer le lien',
  videoField: 'Lien vidéo (https)',
  videoSave: 'Enregistrer',
  videoRevert: 'Revenir au lien proposé',
  videoRemove: 'Retirer le lien',
  /** VIDEO-0340 : adresse refusée (texte de Q-VIDEO-6 A, D-1281) ; écriture en échec (même phrase que `saveError` de l'entraînement, D-1135). */
  videoInvalid: 'Le lien doit commencer par https://',
  videoSaveFailed: 'Enregistrement impossible. Réessaie.',
} as const;
