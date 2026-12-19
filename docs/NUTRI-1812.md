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
- Longueur de pas : 0,75 m (`STEPS_ADJUSTMENT.stepLengthM`), **en attente de Q-177** (question posée à Ali).
- **H-25 (format de `pas.csv`) reste UNVERIFIED**, malgré le texte de D-1341 qui parle de la fermer : le D- et le test prouvent le coefficient
  d'énergie, pas le format du fichier ; seul un constat d'Ali sur l'iPhone le confirme (D-36, docs/constats-ali.md). Signalé à Ali.
- Test préexistant en échec sur main, sans lien : WeeklyReview.test.tsx « base vide ».
