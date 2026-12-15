# PROG-0340 — Programmes connus : résumé pour relecture par Ali

Généré depuis `content/programs/*.json` (schéma 2). Rien n’est encore proposé dans l’app (Q-PROG-1). Les incréments, les tranches nSuns,
les charges de départ et la fin des paliers GZCLP sont des questions ouvertes (Q-PROG-2 à Q-PROG-5, docs/PROG-0340.md). Repos en secondes.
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

« + » : dernière série au maximum de reps (AMRAP). Après la semaine 4, la TM monte d’un incrément (montant : Q-PROG-2) et le cycle recommence.

### Développé militaire (lun.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé militaire à la barre (`overhead-press-barbell`) | 3 séries du cycle (5/3/1) | 180 | semaines du cycle, TM |
| 2 | Développé militaire à la barre (`overhead-press-barbell`) | 5 × 10 | 90 | 50 % de la TM (Boring But Big) |
| 3 | Traction supination (`chin-up`) | 5 × 6–10 | 90 | double progression |

### Soulevé de terre (mar.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Soulevé de terre à la barre (`deadlift-barbell`) | 3 séries du cycle (5/3/1) | 180 | semaines du cycle, TM |
| 2 | Soulevé de terre à la barre (`deadlift-barbell`) | 5 × 10 | 90 | 50 % de la TM (Boring But Big) |
| 3 | Relevé de jambes suspendu (`hanging-leg-raise`) | 5 × 10–15 | 60 | double progression |

### Développé couché (jeu.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé couché à la barre (`bench-press-barbell`) | 3 séries du cycle (5/3/1) | 180 | semaines du cycle, TM |
| 2 | Développé couché à la barre (`bench-press-barbell`) | 5 × 10 | 90 | 50 % de la TM (Boring But Big) |
| 3 | Rowing unilatéral à l’haltère (`row-dumbbell-one-arm`) | 5 × 10 | 90 | double progression |

### Squat (ven.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat à la barre (`squat-barbell`) | 3 séries du cycle (5/3/1) | 180 | semaines du cycle, TM |
| 2 | Squat à la barre (`squat-barbell`) | 5 × 10 | 90 | 50 % de la TM (Boring But Big) |
| 3 | Leg curl assis ou couché (`leg-curl-machine`) | 5 × 10 | 90 | double progression |

## GZCLP 4 j

Public : Débutant à intermédiaire, force. 4 séances par semaine. Fichier : `content/programs/gzclp-4j.json`.

Méthode : GZCLP, trois niveaux.
- T1 (lourd) : paliers 5 × 3 → 6 × 2 → 10 × 1, dernière série AMRAP ; réussite : + charge (Q-PROG-2) ; échec : palier suivant à la même charge ; échec au dernier palier : Q-PROG-5.
- T2 (volume) : paliers 3 × 10 → 3 × 8 → 3 × 6 ; mêmes règles.
- T3 (accessoire) : 3 × 15+, hausse quand la dernière série atteint 25 reps.

### Jour 1 (lun.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat à la barre (`squat-barbell`) | 5 × 3+ | 180 | T1 |
| 2 | Développé couché à la barre (`bench-press-barbell`) | 3 × 10 | 120 | T2 |
| 3 | Tirage vertical à la poulie (`lat-pulldown`) | 3 × 15+ | 60 | T3 |

### Jour 2 (mar.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé militaire à la barre (`overhead-press-barbell`) | 5 × 3+ | 180 | T1 |
| 2 | Soulevé de terre à la barre (`deadlift-barbell`) | 3 × 10 | 120 | T2 |
| 3 | Rowing unilatéral à l’haltère (`row-dumbbell-one-arm`) | 3 × 15+ | 60 | T3 |

### Jour 3 (jeu.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé couché à la barre (`bench-press-barbell`) | 5 × 3+ | 180 | T1 |
| 2 | Squat à la barre (`squat-barbell`) | 3 × 10 | 120 | T2 |
| 3 | Tirage vertical à la poulie (`lat-pulldown`) | 3 × 15+ | 60 | T3 |

### Jour 4 (ven.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Soulevé de terre à la barre (`deadlift-barbell`) | 5 × 3+ | 180 | T1 |
| 2 | Développé militaire à la barre (`overhead-press-barbell`) | 3 × 10 | 120 | T2 |
| 3 | Rowing unilatéral à l’haltère (`row-dumbbell-one-arm`) | 3 × 15+ | 60 | T3 |

## nSuns 5/3/1 LP 5 j

Public : Intermédiaire, force et volume. 5 séances par semaine. Fichier : `content/programs/nsuns-5j.json`.

Méthode : nSuns 5/3/1 LP. TM = 90 % du 1RM. T1 : 9 séries en % de sa TM ; la série « 1+ » (marquée ★) fait monter la TM selon ses reps, chaque semaine (tranches : Q-PROG-3). T2 : 8 séries en % de la TM du mouvement associé. Accessoires : double progression. Pourcentages relevés de la feuille publiée, à vérifier par Ali.

### Développé couché (volume) (lun.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé couché à la barre (`bench-press-barbell`) | 65 %×8, 75 %×6, 85 %×4, 85 %×4, 85 %×4, 80 %×5, 75 %×6, 70 %×7, 65 %×8+ | 150 | T1, sa TM |
| 2 | Développé militaire à la barre (`overhead-press-barbell`) | 50 %×6, 60 %×5, 70 %×3, 70 %×5, 70 %×7, 70 %×4, 70 %×6, 70 %×8 | 90 | T1, sa TM |
| 3 | Tirage vertical à la poulie (`lat-pulldown`) | 3 × 8–12 | 90 | double progression |
| 4 | Élévation latérale aux haltères (`lateral-raise-dumbbell`) | 3 × 12–15 | 60 | double progression |

### Squat (mar.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat à la barre (`squat-barbell`) | 75 %×5, 85 %×3, 95 %×1+★, 90 %×3, 85 %×3, 80 %×3, 75 %×5, 70 %×5, 65 %×5+ | 180 | T1, sa TM |
| 2 | Soulevé de terre sumo (`sumo-deadlift`) | 50 %×5, 60 %×5, 70 %×3, 70 %×5, 70 %×7, 70 %×4, 70 %×6, 70 %×8 | 120 | T2, TM de Soulevé de terre à la barre |
| 3 | Leg curl assis ou couché (`leg-curl-machine`) | 3 × 10–15 | 90 | double progression |
| 4 | Relevé de jambes suspendu (`hanging-leg-raise`) | 3 × 10–15 | 60 | double progression |

### Développé militaire (mer.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé militaire à la barre (`overhead-press-barbell`) | 75 %×5, 85 %×3, 95 %×1+★, 90 %×3, 85 %×3, 80 %×3, 75 %×5, 70 %×5, 65 %×5+ | 150 | T1, sa TM |
| 2 | Développé incliné à la barre (`incline-press-barbell`) | 40 %×6, 50 %×5, 60 %×3, 60 %×5, 60 %×7, 60 %×4, 60 %×6, 60 %×8 | 90 | T2, TM de Développé couché à la barre |
| 3 | Traction supination (`chin-up`) | 3 × 6–10 | 90 | double progression |
| 4 | Tirage visage à la corde (`face-pull`) | 3 × 12–20 | 60 | double progression |

### Soulevé de terre (jeu.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Soulevé de terre à la barre (`deadlift-barbell`) | 75 %×5, 85 %×3, 95 %×1+★, 90 %×3, 85 %×3, 80 %×3, 75 %×3, 70 %×3, 65 %×3+ | 180 | T1, sa TM |
| 2 | Squat avant à la barre (`front-squat-barbell`) | 35 %×5, 45 %×5, 55 %×3, 55 %×5, 55 %×7, 55 %×4, 55 %×6, 55 %×8 | 120 | T2, TM de Squat à la barre |
| 3 | Rowing à la barre (`row-barbell`) | 3 × 8–12 | 90 | double progression |
| 4 | Relevé de jambes suspendu (`hanging-leg-raise`) | 3 × 10–15 | 60 | double progression |

### Développé couché (lourd) (ven.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé couché à la barre (`bench-press-barbell`) | 75 %×5, 85 %×3, 95 %×1+★, 90 %×3, 85 %×5, 80 %×3, 75 %×5, 70 %×3, 65 %×5+ | 150 | T1, sa TM |
| 2 | Développé couché prise serrée (`close-grip-bench-press`) | 40 %×6, 50 %×5, 60 %×3, 60 %×5, 60 %×7, 60 %×4, 60 %×6, 60 %×8 | 90 | T2, TM de Développé couché à la barre |
| 3 | Rowing unilatéral à l’haltère (`row-dumbbell-one-arm`) | 3 × 8–12 | 90 | double progression |
| 4 | Curl aux haltères (`curl-dumbbell`) | 3 × 10–12 | 60 | double progression |
| 5 | Extension triceps à la poulie (`triceps-pushdown-cable`) | 3 × 10–15 | 60 | double progression |

## StrongLifts 5×5

Public : Débutant, force. 2 séances par semaine (3 séances par semaine en alternant A et B : A-B-A puis B-A-B). Fichier : `content/programs/stronglifts-5x5.json`.

Méthode : linéaire. Mouvements principaux : + charge à chaque séance réussie (toutes les séries au nombre de reps visé ; montant : Q-PROG-2) ; après 3 échecs consécutifs à la même charge, charge × 0,9 (−10 %). Accessoires : double progression (haut de plage atteint sur toutes les séries → un cran).

### Séance A (lun.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat à la barre (`squat-barbell`) | 5 × 5 | 180 | linéaire |
| 2 | Développé couché à la barre (`bench-press-barbell`) | 5 × 5 | 180 | linéaire |
| 3 | Rowing à la barre (`row-barbell`) | 5 × 5 | 180 | linéaire |

### Séance B (mer.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat à la barre (`squat-barbell`) | 5 × 5 | 180 | linéaire |
| 2 | Développé militaire à la barre (`overhead-press-barbell`) | 5 × 5 | 180 | linéaire |
| 3 | Soulevé de terre à la barre (`deadlift-barbell`) | 1 × 5 | 180 | linéaire |

## PPL de Reddit 6 j

Public : Intermédiaire, > 1 h disponible. 6 séances par semaine. Fichier : `content/programs/ppl-reddit-6j.json`.

Méthode : linéaire. Mouvements principaux : + charge à chaque séance réussie (toutes les séries au nombre de reps visé ; montant : Q-PROG-2) ; après 3 échecs consécutifs à la même charge, charge × 0,9 (−10 %). Accessoires : double progression (haut de plage atteint sur toutes les séries → un cran).

### Tirage A (lun.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Soulevé de terre à la barre (`deadlift-barbell`) | 1 × 5+ | 180 | linéaire |
| 2 | Tirage vertical à la poulie (`lat-pulldown`) | 3 × 8–12 | 90 | double progression |
| 3 | Tirage assis à la poulie (`seated-row-cable`) | 3 × 8–12 | 90 | double progression |
| 4 | Tirage visage à la corde (`face-pull`) | 5 × 15–20 | 60 | double progression |
| 5 | Curl marteau (`hammer-curl`) | 4 × 8–12 | 60 | double progression |
| 6 | Curl aux haltères (`curl-dumbbell`) | 4 × 8–12 | 60 | double progression |

### Poussée A (mar.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé couché à la barre (`bench-press-barbell`) | 4 × 5, 1 × 5+ | 180 | linéaire |
| 2 | Développé militaire à la barre (`overhead-press-barbell`) | 3 × 8–12 | 120 | double progression |
| 3 | Développé incliné aux haltères (`incline-press-dumbbell`) | 3 × 8–12 | 90 | double progression |
| 4 | Extension triceps à la poulie (`triceps-pushdown-cable`) | 3 × 8–12 | 60 | double progression |
| 5 | Élévation latérale aux haltères (`lateral-raise-dumbbell`) | 3 × 15–20 | 60 | double progression |
| 6 | Extension triceps au-dessus de la tête à la poulie (`overhead-triceps-extension-cable`) | 3 × 8–12 | 60 | double progression |

### Jambes A (mer.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat à la barre (`squat-barbell`) | 2 × 5, 1 × 5+ | 180 | linéaire |
| 2 | Soulevé de terre roumain à la barre (`romanian-deadlift-barbell`) | 3 × 8–12 | 120 | double progression |
| 3 | Presse à cuisses (`leg-press`) | 3 × 8–12 | 120 | double progression |
| 4 | Leg curl assis ou couché (`leg-curl-machine`) | 3 × 8–12 | 90 | double progression |
| 5 | Mollets debout (`calf-raise-standing`) | 5 × 8–12 | 60 | double progression |

### Tirage B (jeu.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Rowing à la barre (`row-barbell`) | 4 × 5, 1 × 5+ | 180 | linéaire |
| 2 | Tirage vertical à la poulie (`lat-pulldown`) | 3 × 8–12 | 90 | double progression |
| 3 | Tirage assis à la poulie (`seated-row-cable`) | 3 × 8–12 | 90 | double progression |
| 4 | Tirage visage à la corde (`face-pull`) | 5 × 15–20 | 60 | double progression |
| 5 | Curl marteau (`hammer-curl`) | 4 × 8–12 | 60 | double progression |
| 6 | Curl aux haltères (`curl-dumbbell`) | 4 × 8–12 | 60 | double progression |

### Poussée B (ven.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé militaire à la barre (`overhead-press-barbell`) | 4 × 5, 1 × 5+ | 180 | linéaire |
| 2 | Développé couché à la barre (`bench-press-barbell`) | 3 × 8–12 | 120 | double progression |
| 3 | Développé incliné aux haltères (`incline-press-dumbbell`) | 3 × 8–12 | 90 | double progression |
| 4 | Extension triceps à la poulie (`triceps-pushdown-cable`) | 3 × 8–12 | 60 | double progression |
| 5 | Élévation latérale aux haltères (`lateral-raise-dumbbell`) | 3 × 15–20 | 60 | double progression |
| 6 | Extension triceps au-dessus de la tête à la poulie (`overhead-triceps-extension-cable`) | 3 × 8–12 | 60 | double progression |

### Jambes B (sam.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat à la barre (`squat-barbell`) | 2 × 5, 1 × 5+ | 180 | linéaire |
| 2 | Soulevé de terre roumain à la barre (`romanian-deadlift-barbell`) | 3 × 8–12 | 120 | double progression |
| 3 | Presse à cuisses (`leg-press`) | 3 × 8–12 | 120 | double progression |
| 4 | Leg curl assis ou couché (`leg-curl-machine`) | 3 × 8–12 | 90 | double progression |
| 5 | Mollets debout (`calf-raise-standing`) | 5 × 8–12 | 60 | double progression |

## PHUL 4 j (Haut / Bas puissance et hypertrophie)

Public : Intermédiaire, salle. 4 séances par semaine. Fichier : `content/programs/phul-4j.json`.

Méthode : double progression du moteur (§ 11) et périodisation commune de 5 semaines (D-20) : séries 2-3-3-4-2, RIR 3-2-1-0/1-5+, semaine 5 de décharge × 0,8. Séries ci-dessous : valeurs de la semaine 2.

### Haut puissance (lun.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé couché à la barre (`bench-press-barbell`) | 4 × 3–5 | 180 | double progression |
| 2 | Développé incliné aux haltères (`incline-press-dumbbell`) | 3 × 6–10 | 120 | double progression |
| 3 | Rowing à la barre (`row-barbell`) | 4 × 3–5 | 180 | double progression |
| 4 | Tirage vertical à la poulie (`lat-pulldown`) | 3 × 6–10 | 120 | double progression |
| 5 | Développé militaire à la barre (`overhead-press-barbell`) | 3 × 5–8 | 150 | double progression |
| 6 | Curl à la barre (`curl-barbell`) | 3 × 6–10 | 60 | double progression |
| 7 | Barre au front (`skull-crusher`) | 3 × 6–10 | 60 | double progression |

### Bas puissance (mar.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat à la barre (`squat-barbell`) | 4 × 3–5 | 180 | double progression |
| 2 | Soulevé de terre à la barre (`deadlift-barbell`) | 4 × 3–5 | 180 | double progression |
| 3 | Presse à cuisses (`leg-press`) | 4 × 10–15 | 120 | double progression |
| 4 | Leg curl assis ou couché (`leg-curl-machine`) | 3 × 6–10 | 90 | double progression |
| 5 | Mollets debout (`calf-raise-standing`) | 4 × 6–10 | 60 | double progression |

### Haut hypertrophie (jeu.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Développé incliné à la barre (`incline-press-barbell`) | 3 × 8–12 | 120 | double progression |
| 2 | Écarté à la poulie (`cable-fly`) | 3 × 8–12 | 60 | double progression |
| 3 | Tirage assis à la poulie (`seated-row-cable`) | 3 × 8–12 | 90 | double progression |
| 4 | Rowing unilatéral à l’haltère (`row-dumbbell-one-arm`) | 3 × 8–12 | 90 | double progression |
| 5 | Élévation latérale aux haltères (`lateral-raise-dumbbell`) | 3 × 8–12 | 60 | double progression |
| 6 | Curl incliné aux haltères (`curl-incline-dumbbell`) | 3 × 8–12 | 60 | double progression |
| 7 | Extension triceps à la poulie (`triceps-pushdown-cable`) | 3 × 8–12 | 60 | double progression |

### Bas hypertrophie (ven.)

| # | Exercice | Séries × reps | Repos | Progression |
|---|---|---|---|---|
| 1 | Squat avant à la barre (`front-squat-barbell`) | 3 × 8–12 | 150 | double progression |
| 2 | Fente marchée (`walking-lunge`) | 3 × 8–12 | 90 | double progression |
| 3 | Extension des jambes (`leg-extension-machine`) | 3 × 10–15 | 90 | double progression |
| 4 | Leg curl assis ou couché (`leg-curl-machine`) | 3 × 10–15 | 90 | double progression |
| 5 | Mollets assis (`calf-raise-seated`) | 3 × 8–12 | 60 | double progression |
| 6 | Mollets à la presse (`calf-raise-leg-press`) | 3 × 8–12 | 60 | double progression |
