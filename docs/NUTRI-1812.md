# NUTRI-1812 — Nutrition selon les sources (D-1338 à D-1341, Q-160 à Q-163)

Chapitre : 15 (nutrition). Aucune migration, aucune table publiée, rien dans src/sync. PR #377.

## Règles changées

- D-1338 (Q-160 B) : demi-vie de la tendance de poids 6,6 jours (14 avant). Valeurs figées de eightWeeks.test.ts relevées.
- D-1339 (Q-161 B) : prise plafonnée à 0,5 % du poids par semaine, repère `max-gain-rate` (texte `whyClampGain`).
- D-1340 (Q-162 B) : en perte, protéines jusqu'à 2,6 g/kg, ou 3,1 g/kg de masse maigre. La dernière masse maigre importée
  (`health_lean_mass_kg`, masse-maigre.csv) est lue par `loadNutritionSnapshot` (`leanMassKg`, null si absente) et passée à `proposeCheckIn`,
  à l'aperçu de personnalisation et à `recordCheckInDecision`.
- D-1341 (Q-163 B) : énergie par pas = 0,5 kcal/kg/km x poids de tendance x longueur de pas ; affichage seul.
- `NUTRITION_ENGINE_VERSION` passe à 2 (traçabilité des propositions calculées avec ces règles).

## Points à connaître

- Pas : `DashboardView` passe `model.trendNow`, c'est-à-dire la tendance de poids au jour `today`, au calcul des pas de la veille
  (`reference`). L'écart d'un jour est négligeable pour une tendance lissée ; sans tendance, raison `no-weight` dite, jamais un poids inventé.
- Longueur de pas : 0,75 m pour tous (`STEPS_ADJUSTMENT.stepLengthM` ; D-1356, Q-177 A).
- **H-25 (format de `pas.csv`) reste UNVERIFIED**, malgré le texte de D-1341 qui parle de la fermer : le D- et le test prouvent le coefficient
  d'énergie, pas le format du fichier ; seul un constat d'Ali sur l'iPhone le confirme (D-36, docs/constats-ali.md). Signalé à Ali.
- Test préexistant en échec sur main, sans lien : WeeklyReview.test.tsx « base vide ».

## Corrections après la relecture à froid (22/12)

La relecture à froid a refusé la PR (calculs D-1338 à D-1341 exacts) ; relecteur-nutrition : « écarts non bloquants, aucune erreur de calcul » sur
606fe32c6. Corrigé :

- Masse maigre connue : « Pourquoi » et l'avertissement de personnalisation disent « jusqu'à 3,1 g/kg de masse maigre ({n} kg) » (D-1340).
- Assistant, écran « Prêt » : en perte, repère de protéines à 2,6 g/kg, ou 3,1 g/kg de masse maigre ; masse illisible dite. Autres objectifs
  inchangés.
- Repère « Prise / Perte limitée » : comparé au plafond arrondi au centième, comme l'accueil enregistre le rythme. Aucune kcal changée.
- Longueur de pas : 0,75 m confirmé (D-1356) ; en-tête de `checkIn.ts` à jour.

Laissé en l'état, questions à poser à Ali avant tout code (D-1110) : masse maigre donnant un plafond sous le minimum ; âge maximal de la
mesure ; objectif limité non dit dans le haut du check-in ; maximum de 1 kg/semaine accepté dans Stratégie.
Ce sont Q-218 à Q-221 (docs/decisions-a-prendre.md, #382). Relectures du 22/12 sur 37116eb49 : relecteur-nutrition « écarts non bloquants, aucune erreur de
calcul » ; code-reviewer « refusée » pour la seule erreur de typage du test StepsPlan.nutri1812, corrigée ensuite.

## Preuves

| Étape | Rouge | Vert |
|---|---|---|
| D-1338 (demi-vie) | 5659d33d5 | 1951b1edf |
| D-1339, D-1340 (plafonds) | 8d1eb3d4a | 218eb18f8 |
| D-1341 (pas) | 87c488e2e | edc866be6 |
| D-1340 (masse maigre jusqu'au plafond, version 2) | 202858086 | 2d669a0a4 |
| D-1340 (masse maigre illisible) | 65375399c | 606fe32c6 |
| Corrections du 22/12 | cd22793bd | 35e6b3b7e |

- CI avant les corrections : run 50420983075 (606fe32c6), « suite verte » verte. La CI des corrections est celle du dernier commit de la PR #377.
- Bundle de départ : non mesuré en local (PC chargé) ; la CI de la PR tranche (« Performance et bundle »).
- Relectures : relecture à froid (refus, points ci-dessus), relecteur-nutrition (606fe32c6). Les corrections du 22/12 restent à relire.
