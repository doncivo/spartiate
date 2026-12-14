# Constats d'Ali sur la 0.32.2, PC (10/12/2026) — correctifs et examens

Décisions : D-1059 à D-1062 ; registre : BL-231 à BL-242 (docs/backlog.md, section 11) ; questions Q-64 et Q-65
tranchées par Ali le 11/12 : A et A (D-1064, D-1065 ; seuils du roumain à valider, Q-67) ; BL-239 et BL-240 au lot 0.33. Aucune valeur personnelle recopiée ici.

## Correctifs d'affichage, livrés avec la 0.32.3 (D-1059)

| # | Écran | Constat | Correctif demandé | Registre |
|---|-------|---------|-------------------|----------|
| 1 | Nutrition, Entraînement | Titre de l'en-tête répété en grand dans la page | Un seul titre, comme les autres écrans | BL-231 |
| 2 | Nutrition › Plan (sous « Niveau d'activité ») ; Nutrition › Journal (sous « Non déclarée / Complète / Incomplète ») | ⓘ isolés, rattachés à rien | Rattacher chacun à son libellé ou le retirer | BL-232 |
| 3 | Nutrition › Journal | « N / N g » quand rien n'est saisi : le chiffre de gauche est le restant | « X g restants sur N » ou consommé « X / N g », même règle pour les trois macros | BL-233 |
| 4 | Nutrition › Bilan | « Couverture : Couverture insuffisante », puis la règle des 4 jours et 2 pesées dite deux fois | Une seule phrase | BL-234 |
| 5 | Progrès › Séances | « Cette semaine » montre la semaine précédente | « Semaine dernière (jj/mm – jj/mm) » ou la semaine en cours | BL-235 |
| 6 | Aujourd'hui | Un jeudi, « Mardi — Bas du corps » (séance non faite de l'ancien cycle) | « Prochaine séance : Bas du corps (prévue mardi) » quand le jour prévu est passé | BL-236 |

## Examens : cause d'abord, réponse en 3 lignes, correction après la réponse d'Ali (D-1060)

**7. Aucune charge proposée (« à saisir ») sur les 6 exercices de la séance de décharge (BL-237).**
Ni la décharge ni la pause ne vident la charge : la décharge baisse séries et charge (`prescribe.ts`, `deloadLoad`), la pause abaisse la
charge jusqu'à un plancher (`inactivityCut`), et l'historique est lu par exercice, sans lien au cycle. « À saisir » ne sort que si
l'exercice n'a aucune séance close utilisable sous CE même identifiant (12 dernières séances, hors décharge, hors séances partielles) :
cause la plus probable, des séances faites avec d'autres exercices (remplacement en séance sans « aussi dans la routine », ou autre
routine depuis le 16/11). Fait qui tranche, sans lecture de données par un agent : Entraînement › Bibliothèque › fiche d'un des 6
exercices : historique vide → effet voulu ; historique présent → défaut. Manque relevé : aucun test ne couvre la charge de l'aperçu en
semaine de décharge : test ajouté dans tous les cas.

**8. Un complément sans dose affichée sur Aujourd'hui (BL-238).**
Très probablement une dose jamais saisie : le champ Dose est facultatif (vide → aucune dose), synchronisé, et Aujourd'hui comme
Nutrition › Compléments passent par la même mise en forme (`formatSupplementDose`, rien n'est affiché sans dose). Fait qui tranche :
Nutrition › Compléments › modifier ce complément : champ Dose vide → saisie manquante, rien à corriger ; Dose remplie → défaut
d'affichage, corrigé avec test rouge puis vert.

**9. Progrès › Force : 6 groupes sur 8 « inconnus » (BL-239, Q-65).**
Seuls 12 exercices sur 196 comptent (`strengthStandardKey`, content/strength/standards.json) : pectoraux = développé couché et incliné
à la barre ; dos = rowing barre, tractions pronation et lestée, traction supination ; épaules = développé militaire à la barre seul ;
biceps = traction supination seule ; triceps = dips seuls ; quadriceps = squat et squat avant à la barre ; ischios = soulevé de terre
à la barre seul ; fessiers = soulevé de terre et soulevé de terre sumo. Des séances jambes, épaules et bras faites aux machines, aux
haltères ou à la presse ne touchent aucun de ces 12 : groupe « inconnu » (cause noSession), comportement du code, pas un défaut de
calcul. Le soulevé de terre roumain à la barre pourrait compter pour les ischios (seuil dérivé du soulevé de terre, environ 1,2 fois le
poids du corps au niveau intermédiaire, hypothèse à valider) ; la presse à cuisses est peu fiable (charge dépendante de la machine :
hypothèse H-n à ouvrir) ; variantes aux haltères et unilatérales exclues. Décision d'Ali : Q-65.

**10. Nutrition › Bilan : une saisie du jour n'apparaît nulle part (BL-240, Q-64).**
Comportement voulu : Bilan ne compte que les jours marqués « Complète » (`usableForTdee`, `coverageOfWindow`) ; un jour en cours non
marqué n'entre dans aucun calcul, jamais compté à zéro. Q-64 : A jour en cours affiché à part, sans être compté ; B inchangé. Le constat
du CHANGELOG 0.32.2 est réécrit : « marque un jour “Complète” dans le Journal : le nombre de jours complets sur 7 de Bilan augmente
d'un ».

## Décisions d'Ali rangées dans les lots suivants

- **Pas synchronisés vers le PC (D-1061, BL-241, lot fiabilité)** : total du jour et moyenne sur 7 jours visibles dans Aujourd'hui et
  Progrès › Récup sur le PC ; relecture sync-icloud.
- **Progrès › Corps › Mesures refait (D-1062, BL-242, lot Mensurations)** : sans mesure, une carte « Aucune mesure » avec « Saisie
  guidée des 11 zones » ; avec des mesures, une ligne par zone (nom, dernière valeur, pastille, variation sur 4 semaines), un clic
  ouvre courbe et saisie, ratios et symétrie repliés sous « Analyses » ; « Rythme des mesures » passe dans Plus, Corps dit seulement
  « prochaine séance de mesures le … » ; le poids devient un bloc séparé en tête de Corps, avec sa courbe.

## Validé sur le PC (10/12)

Aujourd'hui refait avec « Semaine, records et état » ; Progrès ouvert sur Séances et ses 4 onglets ; Nutrition et ses 3 onglets ;
Entraînement et ses 4 onglets. Restent : constats iPhone (soir du 10/12) ; séance compacte (lundi 14/12, première séance réelle).
