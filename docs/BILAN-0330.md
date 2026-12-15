# BILAN-0330 — Nutrition › Bilan : le jour en cours à part (BL-240, D-1064, taille S)

Chapitres : 15 (nutrition, § 15.2 couverture), 18 (écrans). Aucune migration, aucune table publiée, rien dans src/sync. Le constat du CHANGELOG 0.32.2 (DOC-1010b) n'est pas touché.

## Passe 1 — product-owner
Given Ali ouvre Bilan et a déjà saisi ce matin, When l'écran s'affiche, Then un bloc « Aujourd'hui, en cours » liste ses saisies (heure, nom, kcal, provenance) et les totaux du jour.
Given ce jour est marqué « Complète », When la couverture et la balance se calculent, Then il n'y entre pas (seuls les jours clos comptent ; règle inchangée pour eux).
Given aucune saisie, Then « Rien de saisi pour l'instant. », jamais 0 kcal. Décision : D-1064 (Q-64 A, Ali, 11/12) ; pas de nouvelle D-.

## Passe 2 — nutrition
- Domaine pur : `src/domain/nutrition/currentDay.ts` (`splitCurrentDay` : jour en cours / jours clos strictement antérieurs).
- `dashboardModel` calcule balance, barres et imputation sur les jours clos seulement ; expose `currentDay`.
- `NutritionSnapshot.todayEntries` (affichage seul, issu de la lecture déjà faite) ; bloc dans `DashboardView` ; textes `fr.nutrition.ts` (`currentDay*`), aucune couleur en dur, provenance par `ProvenanceBadge`. Chargement à la demande déjà en place (Bilan) : rien dans le bundle de départ.

## Passe 3 — qa-test
Preuve rouge : `a1f8fceb7` (tests seuls : currentDay.test.ts, model.test.ts, CurrentDay.test.tsx ; 4 échecs sur 16, module absent). Preuve verte : voir le commit suivant (code) ; `src/domain/nutrition` + `src/features/nutrition` : 104 fichiers, 1066 tests verts (dont garde d'inventaire DOM). Valeurs inventées. e2e et visual : CI seulement.

## Passe 4 — code-reviewer
Revue : règle dans le domaine (ADR 0001), pas de 0 par défaut, jour futur ni clos ni en cours, aucune donnée alimentaire dans applog, textes en i18n. Point ouvert : la maquette PC/iPhone-Dashboard n'a pas ce bloc, capture `visual` à relire par Ali en CI.
