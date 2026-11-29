# Les 20 choix prudents à trancher

Réponse Q-46 A d'Ali du 28/11 (D-808) : seuls ces 20 choix prudents de l'agent te sont présentés ; les choix prudents non listés ici sont acceptés. Réponse attendue : « CP-n : X » (ex. « CP-1 : A »). Tailles : S petit, M moyen, L gros chantier.

**Réponses d'Ali du 29/11 (D-945 à D-964, BL-149 close) :** CP-1 A, CP-2 A, CP-3 A, CP-4 A, CP-5 A, CP-6 A, **CP-7 B** (rythme partagé par synchro : lot RECUP-NUTRI-B, 0.31.2), **CP-8 B** (PRD § 16.3 amendé, DEC-0311), CP-9 A, CP-10 A, CP-11 A, CP-12 A, CP-13 A, CP-14 A, CP-15 A, **CP-16 B** (recalcul unique des 30 derniers jours : lot RECUP-NUTRI-B, 0.31.2, annoncé au CHANGELOG), CP-17 A, CP-18 A, CP-19 A, CP-20 A. Les réponses A gardent le comportement actuel.

## CP-1 : coupure de courant du PC (D-584)
Aujourd'hui : la base est réglée pour aller vite ; une coupure brutale peut faire perdre les dernières validations, que l'app retrouve ensuite par son journal de synchro.
- A. Garder : rapide, perte possible de quelques secondes de saisie (S, rien à faire).
- B. Écriture la plus sûre : plus rien ne se perd, un peu plus lent à chaque validation de série (M).
Recommandé : A, car le journal rattrape et la saisie en séance reste fluide.

## CP-2 : « Repartir de zéro » et séance ouverte ailleurs (D-184)
Aujourd'hui : sur l'appareil qui efface, une séance ouverte bloque l'effacement ; sur l'autre appareil, une séance ouverte commencée avant l'effacement est effacée avec le reste.
- A. Garder : tout est vraiment remis à zéro partout (S).
- B. Garder la séance ouverte de l'autre appareil, mais le reste est effacé (M).
Recommandé : A, car tu veux un vrai zéro et l'effacement est déjà confirmé en tapant EFFACER.

## CP-3 : anciennes sauvegardes après « Repartir de zéro » (D-185)
Aujourd'hui : une sauvegarde locale faite avant l'effacement est refusée à la restauration (message dédié), pour qu'un zéro ne revienne pas par la porte de derrière.
- A. Garder : refus (S).
- B. Autoriser la restauration avec une confirmation claire (M).
Recommandé : A, car c'est la protection contre un retour accidentel de données effacées.

## CP-4 : sauvegarde iCloud de l'iPhone (D-329)
Aujourd'hui : la base, les sauvegardes locales et le journal sont exclus de la sauvegarde iCloud de l'iPhone (confidentialité). Si l'iPhone est perdu, tes données reviennent par la synchro iCloud Drive et le PC, pas par la sauvegarde de l'iPhone. Cette exclusion n'est pas encore vérifiée sur ton appareil.
- A. Garder : rien de tes données corporelles dans la sauvegarde iPhone (S).
- B. Inclure la base dans la sauvegarde iPhone : filet de plus, mais photos et mesures y partent aussi (S).
Recommandé : A, car la synchro et le PC suffisent comme filet.

## CP-5 : bilans des semaines passées (D-417)
Aujourd'hui : le bilan d'une semaine passée est recalculé à chaque ouverture ; si tu corriges une donnée, son texte change, et le repère de cycle vient de l'état actuel.
- A. Garder : toujours cohérent avec les données (S).
- B. Figer chaque bilan à la fin de semaine : une table de plus, texte stable (L).
Recommandé : A, car figer demande une migration pour un gain d'archive seulement.

## CP-6 : rythme des mesures sur chaque appareil (D-713)
Aujourd'hui : le rythme (7, 14 ou 28 jours) et le rappel se règlent sur chaque appareil ; ils ne passent pas du PC à l'iPhone. La date de la dernière séance de mesures, elle, est commune.
- A. Garder : un réglage par appareil, à faire deux fois (S).
- B. Un seul rythme partagé par synchro (migration, relecture synchro) (M).
Recommandé : A, car le rappel ne sonne que sur l'iPhone ; le réglage du PC est secondaire.

## CP-7 : rythme de perte ou de prise (D-691)
Aujourd'hui : l'objectif vient du profil et converge, mais le rythme (kg par semaine) reste un réglage local : il peut différer entre PC et iPhone. Un profil « prise » sans rythme suit 0,25 kg par semaine.
- A. Garder : à régler sur chaque appareil, défaut 0,25 (S).
- B. Rythme partagé par synchro, un seul calcul de cible (M).
Recommandé : B si tu utilises les deux appareils pour Stratégie, sinon A ; je recommande B, car deux cibles différentes seraient une surprise.

## CP-8 : cardio et récupération par muscle (D-364)
Aujourd'hui : le PRD dit qu'un cardio importé retire 10, 25 ou 40 % de récupération à certains muscles ; l'app ne le fait pas (le cardio ne compte que dans l'Exertion). Rien n'est testé tant que tu n'as pas tranché.
- A. Implémenter la règle du PRD : récupération des jambes plus juste après un cardio (M, nouveau calcul et tests).
- B. Amender le PRD : le cardio ne touche que l'Exertion, comme aujourd'hui (S, texte du PRD par ta révision).
- C. Laisser en attente (rien ne change, ligne du registre reste ouverte).
Recommandé : B, car la règle de départ demande des pourcentages que rien n'a prouvés et ton cardio compte déjà dans l'Exertion.

## CP-9 : charge aberrante à la validation (D-323)
Aujourd'hui : si tu valides une charge à plus de 150 % de ta charge habituelle, l'app demande « Confirmer » avant d'écrire ; non confirmée, elle ne compte ni comme référence ni comme record.
- A. Garder : protège d'une faute de frappe (S).
- B. Écrire sans question, avec un simple avertissement (M).
Recommandé : A, car une faute de frappe fausserait tes propositions suivantes.

## CP-10 : jours d'entraînement et de repos (D-270)
Aujourd'hui : par défaut lundi, mardi, jeudi, vendredi, samedi. Une séance de musculation faite un jour prévu en repos le fait passer en jour d'entraînement (cible plus haute) ; le cardio seul ne change rien.
- A. Garder (S).
- B. Le jour reste « repos » quoi qu'il arrive, seul Stratégie le change (S).
Recommandé : A, car la cible suit ce que tu as réellement fait.

## CP-11 : cible des jours de repos (D-271)
Aujourd'hui : une seule cible tant que tu n'en règles pas une pour le repos ; sinon écart par défaut de 200 kcal en moins, pris sur les glucides, protéines et lipides inchangés.
- A. Garder (S).
- B. Écart pris proportionnellement sur glucides et lipides (M).
Recommandé : A, car garder les lipides stables protège hormones et satiété.

## CP-12 : plancher de calories (D-337)
Aujourd'hui : l'app refuse de descendre sous 1 200 kcal (800 sur confirmation), contrôlé sur la plus basse de tes deux cibles.
- A. Garder (S).
- B. Contrôler seulement la moyenne hebdomadaire : un jour de repos peut passer sous 1 200 (S).
Recommandé : A, car le plancher doit valoir pour chaque jour.

## CP-13 : exercice assisté (tractions assistées) (D-322)
Aujourd'hui : en haut de plage, l'assistance baisse d'un cran ; la journée rouge, la récupération basse et l'inactivité ne baissent jamais l'assistance (elle est maintenue). Hors tonnage et records.
- A. Garder (S).
- B. Compter l'assisté dans le tonnage avec le poids du corps (M).
Recommandé : A, car le tonnage d'un assisté serait trompeur.

## CP-14 : semaine de décharge (D-285)
Aujourd'hui : en décharge d'un cycle de 4 ou 6 semaines, chaque exercice reçoit au plus le nombre de séries de décharge du cycle (une ligne à 1 série reste à 1).
- A. Garder (S).
- B. Toujours la moitié des séries, arrondie (S).
Recommandé : A, car c'est la règle du cycle que tu as choisi.

## CP-15 : retour à la prescription d'avant la dernière hausse (D-386)
Aujourd'hui : depuis la fiche d'un exercice, après confirmation, l'app reprend la valeur d'avant ta dernière hausse ; une décision datée est ajoutée, rien n'est effacé.
- A. Garder (S).
- B. Retirer ce bouton : la progression ne recule que par les règles automatiques (S).
Recommandé : A, car tu gardes la main après une charge trop ambitieuse.

## CP-16 : baseline de récupération et historique (D-345)
Aujourd'hui : une valeur trop éloignée des autres nuits est écartée de la baseline ; les 30 jours déjà calculés ne sont pas recalculés avec cette règle.
- A. Garder : l'historique passé reste tel quel (S).
- B. Recalculer une fois les 30 derniers jours (S, une fois après la mise à jour, les scores passés peuvent changer).
Recommandé : B, car l'historique affiché doit suivre la règle actuelle.

## CP-17 : dépense ajustée aux pas (D-426)
Aujourd'hui : l'écran montre la dépense de la veille ajustée de 0,04 kcal par pas d'écart à la moyenne des pas (limite de la règle : 300 kcal) ; jamais utilisée dans le check-in ni les cibles.
- A. Garder : affichage seul (S).
- B. Retirer l'ajustement, dépense par la formule seule (S).
Recommandé : A, car aucun risque pour tes cibles.

## CP-18 : autorisation des notifications (D-526)
Aujourd'hui : l'iPhone demande l'autorisation à la fin de ta première séance, jamais au repos, jamais sur le PC. Sans autorisation, aucun rappel ne sonne.
- A. Garder (S).
- B. La demander dès l'onboarding (S).
Recommandé : A, car la demande tombe au moment où elle a du sens.

## CP-19 : verrou de l'app (D-433, D-432)
Aujourd'hui : sur iPhone, verrou Face ID optionnel (désactivé par défaut, reverrouillage après 30 s en arrière-plan). Sur PC : aucun verrou.
- A. Garder (S).
- B. Verrou Windows Hello sur PC (L).
- C. Verrou iPhone activé par défaut (S).
Recommandé : A, car l'appli est personnelle et le PC a déjà sa session Windows.

## CP-20 : charge proposée à un exercice remplacé (D-376)
Aujourd'hui : un exercice remplacé sans historique reçoit une charge estimée (barre vers haltères 0,75 ; machine 0,6), arrondie vers le bas, dite à l'écran ; sans estimation fiable, tu saisis.
- A. Garder (S).
- B. Jamais d'estimation : toujours saisie libre (S).
Recommandé : A, car l'arrondi vers le bas est prudent et la règle est affichée.
