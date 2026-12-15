# PROG-0340 — Programmes connus : résumé pour relecture par Ali

Généré depuis `content/programs/*.json` (schéma 2). **Validé par Ali le 15/12 (D-1295)**, avec ses corrections D-1291 à D-1294. Rien n’est encore proposé dans l’app (D-1122).
Règles de hausse : valeurs publiées par chaque programme (Q-PROG-2, D-1224), vérifiées sur les sources citées sous chaque programme ; une source
inaccessible est dite, jamais devinée. Charges de départ : saisies par Ali au chargement, préremplies par le calcul (Q-PROG-4 B). Repos en secondes.
Profil compatible : salle complète. À relire : choix des exercices, séries, plages, repos, jours, pourcentages.

## 5/3/1 Boring But Big 4 j

Public : Intermédiaire, force. 4 séances par semaine. Fichier : `content/programs/wendler-531-bbb-4j.json`.

Méthode : 5/3/1 (Wendler), cycle de 4 semaines. TM (training max) = 90 % du 1RM. Charges du mouvement principal en % de la TM :

| Semaine | Série 1 | Série 2 | Série 3 |
|---|---|---|---|
| 1 | 65 % × 5 | 75 % × 5 | 85 % × 5+ |
| 2 | 70 % × 3 | 80 % × 3 | 90 % × 3+ |
| 3 | 75 % × 5 | 85 % × 3 | 95 % × 1+ |
| 4 (décharge) | 40 % × 5 | 50 % × 5 | 60 % × 5 |

« + » : dernière série au maximum de reps (AMRAP). **Hausse** : après la semaine 4, TM +2,5 kg (développé militaire, couché) ou +5 kg (squat, soulevé de terre), puis le cycle recommence. Assistance : double progression.

Sources et écarts :

- Pourcentages des semaines 1 à 3, TM à 90 %, hausse de la TM par cycle (+5 lb développés, +10 lb squat et soulevé de terre, soit +2,5 kg et +5 kg) : https://thefitness.wiki/5-3-1-primer/ (lu le 15/12).
- Semaine 4 de décharge (36–54 % du 1RM = 40–60 % de la TM, sans AMRAP) et Boring But Big 5 × 10 à 50 % : https://www.liftosaur.com/programs/the531bbb (lu le 15/12).
- Page de l’auteur (jimwendler.com, « Boring But Big ») : **inaccessible** (404). Assistances du document (tractions, relevés de jambes, rowing haltère, leg curl) gardées : tranché par Ali le 15/12 (Q-129 A, D-1285).

### Développé militaire (lun.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé militaire à la barre (`overhead-press-barbell`) | 3 séries du cycle (5/3/1) | 180 | semaines du cycle, TM +2,5 kg par cycle |
| 2 | Développé militaire à la barre (`overhead-press-barbell`) | 5 × 10 | 90 | 50 % de la TM (Boring But Big) |
| 3 | Traction supination (`chin-up`) | 5 × 6–10 | 90 | double progression, cran du matériel |

### Soulevé de terre (mar.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Soulevé de terre à la barre (`deadlift-barbell`) | 3 séries du cycle (5/3/1) | 180 | semaines du cycle, TM +5 kg par cycle |
| 2 | Soulevé de terre à la barre (`deadlift-barbell`) | 5 × 10 | 90 | 50 % de la TM (Boring But Big) |
| 3 | Relevé de jambes suspendu (`hanging-leg-raise`) | 5 × 10–15 | 60 | double progression, cran du matériel |

### Développé couché (jeu.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé couché à la barre (`bench-press-barbell`) | 3 séries du cycle (5/3/1) | 180 | semaines du cycle, TM +2,5 kg par cycle |
| 2 | Développé couché à la barre (`bench-press-barbell`) | 5 × 10 | 90 | 50 % de la TM (Boring But Big) |
| 3 | Rowing unilatéral à l’haltère (`row-dumbbell-one-arm`) | 5 × 10 | 90 | double progression, cran du matériel |

### Squat (ven.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat à la barre (`squat-barbell`) | 3 séries du cycle (5/3/1) | 180 | semaines du cycle, TM +5 kg par cycle |
| 2 | Squat à la barre (`squat-barbell`) | 5 × 10 | 90 | 50 % de la TM (Boring But Big) |
| 3 | Leg curl assis ou couché (`leg-curl-machine`) | 5 × 10 | 90 | double progression, cran du matériel |

## GZCLP 4 j

Public : Débutant à intermédiaire, force. 4 séances par semaine. Fichier : `content/programs/gzclp-4j.json`.

Méthode : GZCLP, trois niveaux.
- T1 (lourd) : paliers 5 × 3 → 6 × 2 → 10 × 1, dernière série AMRAP. **Hausse** : réussite → + incrément (2,5 kg haut du corps, 5 kg squat et soulevé de terre) ; échec → palier suivant à la même charge ; échec en 10 × 1 → test d’un nouveau 5RM, reprise en 5 × 3 à 85 % de ce 5RM.
- T2 (volume) : paliers 3 × 10 → 3 × 8 → 3 × 6 ; mêmes incréments ; échec en 3 × 6 → retour en 3 × 10 à la dernière charge faite en 3 × 10 + 10 kg.
- T3 (accessoire) : 3 × 15+ ; quand la dernière série atteint 25 reps, + le plus petit cran du matériel.

Sources et écarts :

- Règles relevées mot pour mot sur https://www.boostcamp.app/coaches/cody-lefever/gzcl-program-gzclp (lu le 15/12) : T1 5×3 → 6×2 → 10×1 à la même charge à chaque échec, « once you fail 10x1, rest for 2-3 days and test for a new 5 Rep Max. Use 85% of this number to start a new cycle at 5x3 » ; T2 3×10 → 3×8 → 3×6, « once you fail 3x6, restart cycle at a slightly heavier weight (~20 lb/10kg) than the last time you did 3x10 » ; T1 et T2 : +5 lb (2,5 kg) développés, +10 lb (5 kg) squat et soulevé de terre, à chaque séance ; T3 3×15+, « once you can do 25 reps on the last set, add the smallest weight increment ».
- Jours : T1 squat, T2 couché, T3 tirage vertical ; T1 militaire, T2 soulevé de terre, T3 rowing ; puis l’inverse (même source, qui donne le rowing barre ; contenu : rowing unilatéral à l’haltère 3 × 15+, choix d’Ali, D-1293).
- Source d’origine (r/gzcl, wiki GZCLP) : **inaccessible** (reddit refusé, miroir hors délai).

### Jour 1 (lun.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat à la barre (`squat-barbell`) | 5 × 3+ | 180 | T1, +5 kg |
| 2 | Développé couché à la barre (`bench-press-barbell`) | 3 × 10 | 120 | T2, +2,5 kg |
| 3 | Tirage vertical à la poulie (`lat-pulldown`) | 3 × 15+ | 60 | T3, cran du matériel |

### Jour 2 (mar.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé militaire à la barre (`overhead-press-barbell`) | 5 × 3+ | 180 | T1, +2,5 kg |
| 2 | Soulevé de terre à la barre (`deadlift-barbell`) | 3 × 10 | 120 | T2, +5 kg |
| 3 | Rowing unilatéral à l’haltère (`row-dumbbell-one-arm`) | 3 × 15+ | 60 | T3, cran du matériel |

### Jour 3 (jeu.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé couché à la barre (`bench-press-barbell`) | 5 × 3+ | 180 | T1, +2,5 kg |
| 2 | Squat à la barre (`squat-barbell`) | 3 × 10 | 120 | T2, +5 kg |
| 3 | Tirage vertical à la poulie (`lat-pulldown`) | 3 × 15+ | 60 | T3, cran du matériel |

### Jour 4 (ven.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Soulevé de terre à la barre (`deadlift-barbell`) | 5 × 3+ | 180 | T1, +5 kg |
| 2 | Développé militaire à la barre (`overhead-press-barbell`) | 3 × 10 | 120 | T2, +2,5 kg |
| 3 | Rowing unilatéral à l’haltère (`row-dumbbell-one-arm`) | 3 × 15+ | 60 | T3, cran du matériel |

## nSuns 5/3/1 LP 5 j

Public : Intermédiaire, force et volume. 5 séances par semaine. Fichier : `content/programs/nsuns-5j.json`.

Méthode : nSuns 5/3/1 LP. TM = 90 % du 1RM. T1 : 9 séries en % de sa TM ; la série « 1+ » (★) fait monter la TM chaque semaine. **Hausse** (Q-PROG-3 A) : 0–1 rep +0 ; 2–3 reps +2,5 kg ; 4–5 reps +2,5 kg (couché, militaire) ou +5 kg (squat, soulevé de terre) ; 6 reps et plus +5 kg ou +7,5 kg. T2 : 8 séries en % de la TM du mouvement associé (monte avec elle). Accessoires : double progression au cran du matériel.

Sources et écarts :

- Séries en % de la TM, jour par jour : https://www.strongrfastr.com/en/api/v1/workout_routines/73093/preview_pdf.html et https://www.liftosaur.com/programs/nsuns (pourcentages du 1RM = TM × 0,9 ; lus le 15/12).
- Série de progression : la série « 1+ » à 95 % des jours 2 à 5 (liftosaur) ; le couché monte sur le jour 5 seulement et le squat avant reste à 35/45/55 % : version du document tranchée par Ali le 15/12 (Q-128 A, D-1284).
- Tranches publiées : 0–1 rep +0 ; 2–3 +5 lb ; 4–5 +5 à 10 lb ; 6+ +10 à 15 lb (https://liftvault.com/programs/powerlifting/n-suns-lifting-spreadsheets/, lu le 15/12 ; liftosaur prend le haut : +5, +10, +15 lb). Contenu : bornes basses en kg (Q-PROG-3 A).
- Feuille d’origine (reddit, Google Sheets) : **inaccessible**.

### Développé couché (volume) (lun.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé couché à la barre (`bench-press-barbell`) | 65 %×8, 75 %×6, 85 %×4, 85 %×4, 85 %×4, 80 %×5, 75 %×6, 70 %×7, 65 %×8+ | 150 | T1, sa TM |
| 2 | Développé militaire à la barre (`overhead-press-barbell`) | 50 %×6, 60 %×5, 70 %×3, 70 %×5, 70 %×7, 70 %×4, 70 %×6, 70 %×8 | 90 | T1, sa TM |
| 3 | Tirage vertical à la poulie (`lat-pulldown`) | 3 × 8–12 | 90 | double progression, cran du matériel |
| 4 | Élévation latérale aux haltères (`lateral-raise-dumbbell`) | 3 × 12–15 | 60 | double progression, cran du matériel |

### Squat (mar.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat à la barre (`squat-barbell`) | 75 %×5, 85 %×3, 95 %×1+★, 90 %×3, 85 %×3, 80 %×3, 75 %×5, 70 %×5, 65 %×5+ | 180 | T1, sa TM |
| 2 | Soulevé de terre sumo (`sumo-deadlift`) | 50 %×5, 60 %×5, 70 %×3, 70 %×5, 70 %×7, 70 %×4, 70 %×6, 70 %×8 | 120 | T2, TM de Soulevé de terre à la barre |
| 3 | Leg curl assis ou couché (`leg-curl-machine`) | 3 × 10–15 | 90 | double progression, cran du matériel |
| 4 | Relevé de jambes suspendu (`hanging-leg-raise`) | 3 × 10–15 | 60 | double progression, cran du matériel |

### Développé militaire (mer.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé militaire à la barre (`overhead-press-barbell`) | 75 %×5, 85 %×3, 95 %×1+★, 90 %×3, 85 %×3, 80 %×3, 75 %×5, 70 %×5, 65 %×5+ | 150 | T1, sa TM |
| 2 | Développé incliné à la barre (`incline-press-barbell`) | 40 %×6, 50 %×5, 60 %×3, 60 %×5, 60 %×7, 60 %×4, 60 %×6, 60 %×8 | 90 | T2, TM de Développé couché à la barre |
| 3 | Traction supination (`chin-up`) | 3 × 6–10 | 90 | double progression, cran du matériel |
| 4 | Tirage visage à la corde (`face-pull`) | 3 × 12–20 | 60 | double progression, cran du matériel |

### Soulevé de terre (jeu.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Soulevé de terre à la barre (`deadlift-barbell`) | 75 %×5, 85 %×3, 95 %×1+★, 90 %×3, 85 %×3, 80 %×3, 75 %×3, 70 %×3, 65 %×3+ | 180 | T1, sa TM |
| 2 | Squat avant à la barre (`front-squat-barbell`) | 35 %×5, 45 %×5, 55 %×3, 55 %×5, 55 %×7, 55 %×4, 55 %×6, 55 %×8 | 120 | T2, TM de Squat à la barre |
| 3 | Rowing à la barre (`row-barbell`) | 3 × 8–12 | 90 | double progression, cran du matériel |
| 4 | Relevé de jambes suspendu (`hanging-leg-raise`) | 3 × 10–15 | 60 | double progression, cran du matériel |

### Développé couché (lourd) (ven.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé couché à la barre (`bench-press-barbell`) | 75 %×5, 85 %×3, 95 %×1+★, 90 %×3, 85 %×5, 80 %×3, 75 %×5, 70 %×3, 65 %×5+ | 150 | T1, sa TM |
| 2 | Développé couché prise serrée (`close-grip-bench-press`) | 40 %×6, 50 %×5, 60 %×3, 60 %×5, 60 %×7, 60 %×4, 60 %×6, 60 %×8 | 90 | T2, TM de Développé couché à la barre |
| 3 | Rowing unilatéral à l’haltère (`row-dumbbell-one-arm`) | 3 × 8–12 | 90 | double progression, cran du matériel |
| 4 | Curl aux haltères (`curl-dumbbell`) | 3 × 10–12 | 60 | double progression, cran du matériel |
| 5 | Extension triceps à la poulie (`triceps-pushdown-cable`) | 3 × 10–15 | 60 | double progression, cran du matériel |

## StrongLifts 5×5

Public : Débutant, force. 3 séances par semaine en alternant A et B (A-B-A puis B-A-B). Fichier : `content/programs/stronglifts-5x5.json`.

Méthode : linéaire. **Hausse** : à chaque séance réussie (toutes les séries au nombre de reps visé), + l’incrément de la colonne « Progression » ; après 3 échecs consécutifs à la même charge, charge × 0,9 (−10 %). Accessoires : double progression avec l’incrément indiqué.

Sources et écarts :

- « On Stronglifts 5×5 you add weight if you completed all sets last time. The default increment is 5lb (2.5/side). In kilograms, that's 2.5kg » ; « Deadlift can progress by 10lb » (5 kg) : https://stronglifts.com/stronglifts-5x5/progress/ (lu le 15/12).
- « By default, if you fail to complete all sets on an exercise for three sessions in a row, the weight will decrease by 10% next time » : https://support.stronglifts.com/article/71-increments (lu le 15/12).

### Séance A (lun.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat à la barre (`squat-barbell`) | 5 × 5 | 180 | linéaire, +2,5 kg |
| 2 | Développé couché à la barre (`bench-press-barbell`) | 5 × 5 | 180 | linéaire, +2,5 kg |
| 3 | Rowing à la barre (`row-barbell`) | 5 × 5 | 180 | linéaire, +2,5 kg |

### Séance B (mer.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat à la barre (`squat-barbell`) | 5 × 5 | 180 | linéaire, +2,5 kg |
| 2 | Développé militaire à la barre (`overhead-press-barbell`) | 5 × 5 | 180 | linéaire, +2,5 kg |
| 3 | Soulevé de terre à la barre (`deadlift-barbell`) | 1 × 5 | 180 | linéaire, +5 kg |

## PPL de Reddit 6 j

Public : Intermédiaire, > 1 h disponible. 6 séances par semaine. Fichier : `content/programs/ppl-reddit-6j.json`.

Méthode : linéaire. **Hausse** : à chaque séance réussie (toutes les séries au nombre de reps visé), + l’incrément de la colonne « Progression » ; après 3 échecs consécutifs à la même charge, charge × 0,9 (−10 %). Accessoires : double progression avec l’incrément indiqué.

Sources et écarts :

- Source principale : message d’origine (Metallicadpa, r/Fitness, 2015) archivé sur https://thefitness.wiki/reddit-archive/a-linear-progression-based-ppl-program-for-beginners/ (lu le 15/12). Il confirme toute la structure du contenu : tirage (soulevé de terre 1×5+ en alternance avec rowing 4×5, 1×5+ ; tirage vertical 3×8–12 ; tirage assis 3×8–12 ; face pull 5×15–20 ; curl marteau et curl haltères 4×8–12), poussée (couché ou militaire 4×5, 1×5+ en alternance ; l’autre développé 3×8–12 ; incliné haltères 3×8–12 ; extension à la poulie et extension au-dessus de la tête 3×8–12, chacune en superset avec 3×15–20 élévations latérales, soit 6 séries), jambes (squat 2×5, 1×5+ ; roumain, presse, leg curl 3×8–12 ; mollets 5×8–12) ; repos 3 à 5 min sur le premier exercice, 1 à 3 min ensuite.
- Hausse (même source) : « 2.5kg/5lbs » par séance pour le haut du corps ET pour le squat, « 5kg/10lbs » pour le soulevé de terre ; 3 séances échouées de suite : poids réduit de 10 %. Liftvault (+5 kg au squat) est contredit par l’original ; +2,5 kg au squat tranché par Ali le 15/12 (Q-127 A, D-1283).
- Accessoires : l’original dit « add weight » à 3 × 12 sans montant ; contenu : +2,5 kg à la barre, +5 kg à la presse (https://www.liftosaur.com/programs/metallicadpappl, source secondaire), le plus petit cran du matériel pour les haltères, la poulie et les machines (Ali, D-1291).

### Tirage A (lun.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Soulevé de terre à la barre (`deadlift-barbell`) | 1 × 5+ | 180 | linéaire, +5 kg |
| 2 | Tirage vertical à la poulie (`lat-pulldown`) | 3 × 8–12 | 90 | double progression, cran du matériel |
| 3 | Tirage assis à la poulie (`seated-row-cable`) | 3 × 8–12 | 90 | double progression, cran du matériel |
| 4 | Tirage visage à la corde (`face-pull`) | 5 × 15–20 | 60 | double progression, cran du matériel |
| 5 | Curl marteau (`hammer-curl`) | 4 × 8–12 | 60 | double progression, cran du matériel |
| 6 | Curl aux haltères (`curl-dumbbell`) | 4 × 8–12 | 60 | double progression, cran du matériel |

### Poussée A (mar.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé couché à la barre (`bench-press-barbell`) | 4 × 5, 1 × 5+ | 180 | linéaire, +2,5 kg |
| 2 | Développé militaire à la barre (`overhead-press-barbell`) | 3 × 8–12 | 120 | double progression, +2,5 kg |
| 3 | Développé incliné aux haltères (`incline-press-dumbbell`) | 3 × 8–12 | 90 | double progression, cran du matériel |
| 4 | Extension triceps à la poulie (`triceps-pushdown-cable`) | 3 × 8–12 | 60 | double progression, cran du matériel |
| 5 | Élévation latérale aux haltères (`lateral-raise-dumbbell`) | 6 × 15–20 | 60 | double progression, cran du matériel |
| 6 | Extension triceps au-dessus de la tête à la poulie (`overhead-triceps-extension-cable`) | 3 × 8–12 | 60 | double progression, cran du matériel |

### Jambes A (mer.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat à la barre (`squat-barbell`) | 2 × 5, 1 × 5+ | 180 | linéaire, +2,5 kg |
| 2 | Soulevé de terre roumain à la barre (`romanian-deadlift-barbell`) | 3 × 8–12 | 120 | double progression, +2,5 kg |
| 3 | Presse à cuisses (`leg-press`) | 3 × 8–12 | 120 | double progression, +5 kg |
| 4 | Leg curl assis ou couché (`leg-curl-machine`) | 3 × 8–12 | 90 | double progression, cran du matériel |
| 5 | Mollets debout (`calf-raise-standing`) | 5 × 8–12 | 60 | double progression, cran du matériel |

### Tirage B (jeu.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Rowing à la barre (`row-barbell`) | 4 × 5, 1 × 5+ | 180 | linéaire, +2,5 kg |
| 2 | Tirage vertical à la poulie (`lat-pulldown`) | 3 × 8–12 | 90 | double progression, cran du matériel |
| 3 | Tirage assis à la poulie (`seated-row-cable`) | 3 × 8–12 | 90 | double progression, cran du matériel |
| 4 | Tirage visage à la corde (`face-pull`) | 5 × 15–20 | 60 | double progression, cran du matériel |
| 5 | Curl marteau (`hammer-curl`) | 4 × 8–12 | 60 | double progression, cran du matériel |
| 6 | Curl aux haltères (`curl-dumbbell`) | 4 × 8–12 | 60 | double progression, cran du matériel |

### Poussée B (ven.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé militaire à la barre (`overhead-press-barbell`) | 4 × 5, 1 × 5+ | 180 | linéaire, +2,5 kg |
| 2 | Développé couché à la barre (`bench-press-barbell`) | 3 × 8–12 | 120 | double progression, +2,5 kg |
| 3 | Développé incliné aux haltères (`incline-press-dumbbell`) | 3 × 8–12 | 90 | double progression, cran du matériel |
| 4 | Extension triceps à la poulie (`triceps-pushdown-cable`) | 3 × 8–12 | 60 | double progression, cran du matériel |
| 5 | Élévation latérale aux haltères (`lateral-raise-dumbbell`) | 6 × 15–20 | 60 | double progression, cran du matériel |
| 6 | Extension triceps au-dessus de la tête à la poulie (`overhead-triceps-extension-cable`) | 3 × 8–12 | 60 | double progression, cran du matériel |

### Jambes B (sam.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat à la barre (`squat-barbell`) | 2 × 5, 1 × 5+ | 180 | linéaire, +2,5 kg |
| 2 | Soulevé de terre roumain à la barre (`romanian-deadlift-barbell`) | 3 × 8–12 | 120 | double progression, +2,5 kg |
| 3 | Presse à cuisses (`leg-press`) | 3 × 8–12 | 120 | double progression, +5 kg |
| 4 | Leg curl assis ou couché (`leg-curl-machine`) | 3 × 8–12 | 90 | double progression, cran du matériel |
| 5 | Mollets debout (`calf-raise-standing`) | 5 × 8–12 | 60 | double progression, cran du matériel |

## PHUL 4 j (Haut / Bas puissance et hypertrophie)

Public : Intermédiaire, salle. 4 séances par semaine. Fichier : `content/programs/phul-4j.json`.

Méthode : double progression, séries fixes comme le PHUL publié (D-1292 ; décharges par les règles générales de l’app). **Hausse** : haut de plage atteint sur toutes les séries → +2,5 kg à la barre, +5 kg à la presse, le plus petit cran du matériel pour les haltères, la poulie et les machines (D-1291), retour en bas de plage.

Sources et écarts :

- Article d’origine (Brandon Campbell, https://www.muscleandstrength.com/workouts/phul-workout) : **inaccessible** (403). Structure, séries × reps et hausse relevées sur https://www.liftosaur.com/programs/phul (lu le 15/12) : double progression sur chaque exercice, +5 lb (2,5 kg) quand le haut de plage est atteint sur toutes les séries ; stagnation 2 à 3 séances : −10 % (dans l’app : règle de stagnation du § 11.3).
- Écart : fente à la barre remplacée par la fente marchée (aucune fente à la barre dans la bibliothèque). Montant de hausse des haltères, de la poulie et des machines : le plus petit cran du matériel (Ali, D-1291). Autre version publiée, différente (fente bulgare, sans presse) : https://www.strengthlog.com/phul-workout-routine/ ; non retenue.

### Haut puissance (lun.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé couché à la barre (`bench-press-barbell`) | 3 × 3–5 | 120 | double progression, +2,5 kg |
| 2 | Développé incliné aux haltères (`incline-press-dumbbell`) | 3 × 6–10 | 90 | double progression, cran du matériel |
| 3 | Rowing à la barre (`row-barbell`) | 3 × 3–5 | 120 | double progression, +2,5 kg |
| 4 | Tirage vertical à la poulie (`lat-pulldown`) | 3 × 6–10 | 90 | double progression, cran du matériel |
| 5 | Développé militaire à la barre (`overhead-press-barbell`) | 3 × 5–8 | 120 | double progression, +2,5 kg |
| 6 | Curl à la barre (`curl-barbell`) | 2 × 6–10 | 60 | double progression, +2,5 kg |
| 7 | Barre au front (`skull-crusher`) | 2 × 6–10 | 60 | double progression, +2,5 kg |

### Bas puissance (mar.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat à la barre (`squat-barbell`) | 3 × 3–5 | 120 | double progression, +2,5 kg |
| 2 | Soulevé de terre à la barre (`deadlift-barbell`) | 3 × 3–5 | 120 | double progression, +2,5 kg |
| 3 | Presse à cuisses (`leg-press`) | 4 × 10–15 | 90 | double progression, +5 kg |
| 4 | Leg curl couché (`leg-curl-lying`) | 3 × 6–10 | 90 | double progression, cran du matériel |
| 5 | Mollets debout (`calf-raise-standing`) | 4 × 6–10 | 90 | double progression, cran du matériel |

### Haut hypertrophie (jeu.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé incliné à la barre (`incline-press-barbell`) | 3 × 8–12 | 90 | double progression, +2,5 kg |
| 2 | Écarté couché aux haltères (`fly-flat-dumbbell`) | 3 × 8–12 | 60 | double progression, cran du matériel |
| 3 | Tirage assis à la poulie (`seated-row-cable`) | 3 × 8–12 | 90 | double progression, cran du matériel |
| 4 | Rowing unilatéral à l’haltère (`row-dumbbell-one-arm`) | 3 × 8–12 | 90 | double progression, cran du matériel |
| 5 | Élévation latérale aux haltères (`lateral-raise-dumbbell`) | 3 × 8–12 | 60 | double progression, cran du matériel |
| 6 | Curl incliné aux haltères (`curl-incline-dumbbell`) | 3 × 8–12 | 60 | double progression, cran du matériel |
| 7 | Extension triceps à la poulie (`triceps-pushdown-cable`) | 3 × 8–12 | 60 | double progression, cran du matériel |

### Bas hypertrophie (ven.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat avant à la barre (`front-squat-barbell`) | 3 × 8–12 | 90 | double progression, +2,5 kg |
| 2 | Fente marchée (`walking-lunge`) | 3 × 8–12 | 90 | double progression, cran du matériel |
| 3 | Extension des jambes (`leg-extension-machine`) | 3 × 10–15 | 60 | double progression, cran du matériel |
| 4 | Leg curl assis (`leg-curl-seated`) | 3 × 10–15 | 60 | double progression, cran du matériel |
| 5 | Mollets assis (`calf-raise-seated`) | 3 × 8–12 | 60 | double progression, cran du matériel |
| 6 | Mollets à la presse (`calf-raise-leg-press`) | 3 × 8–12 | 60 | double progression, cran du matériel |
