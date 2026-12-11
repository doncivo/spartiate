# CONSTATS-0330 — Constats du lot 0.33

## BL-239 — Soulevé de terre roumain à la barre aux ischios (D-1065, D-1068)

Sources : D-1060 (constat 9), D-1065 (Q-65 : A), D-1068 (Q-67 : A), docs/STR-0300-seuils.md section « Soulevé de terre roumain à la
barre », D-744 (règle de la version du score). Chapitre : 17 (progrès, § 17.1 Strength Score). Hors périmètre : BL-240, synchro,
migrations, repositories, écran. Taille S, budget 50 k. PR en brouillon, fusionnée après la publication de la 0.32.3.

### Passe product-owner : critères

1. Given le catalogue, Then `romanian-deadlift-barbell` porte la clé `romanian-deadlift` ; le mouvement de référence compte pour les
   ischios seulement (`groups: [hamstrings]`), à la barre (`totalLoad: false`, exposant 2/3).
2. Seuils exacts (D-1068) : homme 48 · 72 · 96 · 125 · 158,5 ; femme 36 · 54 · 72 · 93,5 · 119 ; tirés de la méthode (ancre 1,20, bas du
   corps, coefficient femme 0,75, échelle « barre ») et copie exacte de `deriveStrengthThresholds`.
3. Exemple (valeurs inventées) : homme de 80 kg, roumain 90 × 8 → e1RM 114 → Ischios 72, Intermédiaire.
4. Ischios garde le meilleur score entre soulevé de terre et roumain.
5. Haltères (`romanian-deadlift-dumbbell`), unilatéral (`single-leg-romanian-deadlift`), jambes tendues (`stiff-leg-deadlift`) et presse
   à cuisses (`leg-press`, `leg-press-one-leg`) restent sans clé.
6. Version du score : la règle de config.ts (« toute modification de formule ou de seuil relève `STRENGTH_SCORE_VERSION` ») s'applique ;
   le score est publié depuis la 0.32.x (D-744 gardait 1 parce que rien n'était publié) et un nouveau seuil peut changer le score Ischios
   pour un même historique : version 1 → 2, citée à l'écran (« Méthode maison, version 2. »). Aucun schéma de contenu ne change
   (standards.json reste au schéma 2, exercises.json inchangé hors clé).

### Passe agent (training, progrès)

- content/strength/standards.json : lift `romanian-deadlift` (après `sumo-deadlift`), groupes `[hamstrings]`, `totalLoad: false`.
- scripts/content/set-strength-keys.mjs : `romanian-deadlift-barbell` → `romanian-deadlift`, puis exécution du script (D-51) sur
  content/exercises/exercises.json (une seule clé ajoutée).
- src/domain/training/config.ts : `STRENGTH_THRESHOLD_METHOD.lifts['romanian-deadlift'] = { intermediate: 1.2, body: 'lower' }`,
  ligne de `STRENGTH_LIFT_THRESHOLDS`, `STRENGTH_SCORE_VERSION = 2`. Aucune modification de `strengthScore.ts` : le meilleur
  mouvement du groupe est déjà la règle.
- docs/STR-0300-seuils.md : statut « codé ».

### Passe qa-test

- Tests rouges : commit 821c2ae4d « CONSTATS-0330 : tests rouges (BL-239) » ; src/domain/training/strengthScore.romanian.test.ts
  (7 tests, seuils exacts, méthode, contenu, exclusion des variantes, exemple 72, meilleur des deux, version 2) et les attentes de version
  2 dans strengthScore.test.ts et src/features/strength/StrengthScore.test.tsx :
  9 rouges sur 48 (7 du nouveau fichier, la version dans les deux autres).
- Code : commit f47963f72. Verts après le code : src/domain/training, src/features/strength et scripts/content, 1 305 sur 1 306 ;
  les décomptes du contenu réel de scripts/content/validate.test.ts (12 → 13 clés, 11 → 12 mouvements) suivent le contenu, dans le
  commit de code. Seule exception locale : `programImport.qa.test.ts` (« chaque exercice de la bibliothèque… ») dépasse 5 s sur ce PC,
  à l'identique avec le catalogue d'avant (c8c61a6fa) : délai préexistant, sans lien avec la clé, laissé à la CI.
- Mutant : lift `romanian-deadlift` retiré de standards.json → 8 rouges (3 du nouveau
  fichier : contenu, exemple 72, meilleur des deux ; 5 du validateur de contenu réel) ; fichier restauré (`git checkout`), `git status` propre.
- Contenu : `node scripts/content/validate-content.mjs` → OK (196 exercices, 4 programmes, 34 muscles, 77 matériels, 3 profils).
- Lint et typecheck : `npm run lint` 0, `npm run typecheck` 0.

### Passe code-reviewer

Diff relu à froid (821c2ae4d..f47963f72) : approuvé.

- Seuils : la méthode (1,20 × 80 = 96 ; échelle 0,5 · 0,75 · 1 · 1,3 · 1,65 ; femme × 0,75) redonne exactement la ligne du tableau,
  contrôlée par le test de copie exacte existant et par le nouveau test.
- Une seule clé ajoutée dans exercises.json, par le script ; les variantes exclues restent à null (test). Groupes du mouvement égaux à
  ceux des muscles principaux de l'exercice (validateur).
- `strengthScore.ts` inchangé : le meilleur mouvement d'un groupe était déjà la règle ; `STRENGTH_GROUP_REFERENCE` garde `deadlift`
  pour les ischios (tableau de référence d'Ali inchangé).
- Version 2 : seul effet visible, « Méthode maison, version 2. » ; rien n'est persisté ni synchronisé avec la version. Aucun
  fichier de synchro, migration, repository ni écran touché ; bundle de départ inchangé (standards.json déjà à la demande).
