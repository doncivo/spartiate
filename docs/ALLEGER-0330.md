# ALLEGER-0330 — « Alléger la séance » sur la carte Séance du jour

Sources : BL-207, D-1027, D-1032 (Q-60 : seuil 33), D-93 (journée rouge, choix local), D-170 (journée rouge acceptée = charges × 0,95),
docs/LOT-0.33.0.md section 4. Chapitres : 11 (§ 11.3 contraintes, « −1 série sur les secondaires »), 13 (séance active), 16 (§ 16.7
récupération en séance). Règle nouvelle : D-1105. Hors périmètre : synchro, migrations, table publiée, Live Activity, notifications.
Taille M, budget 150 k.

## Passe product-owner : critères

1. Given la Recovery du jour finie et ≤ 33 (`lowRecovery`, D-1032) et une séance du jour prévue (cycle actif), When la carte « Séance du
   jour » s'affiche, Then elle montre un bouton secondaire « Alléger la séance » et un ⓘ qui dit le score, le seuil et l'effet ; « Lancer
   la séance » (iPhone) ou « Saisir la séance ici » (PC) reste le bouton principal.
2. Given une Recovery absente (aucune ligne), nulle (abstention), illisible (lecture en échec) ou non finie, ou supérieure à 33, Then
   aucune proposition, aucun ⓘ de récupération ; la carte est celle d'avant.
3. Given la proposition, When Ali touche « Lancer la séance », Then la séance démarre sans allègement (refus) et la journée rouge de la
   séance garde son bandeau habituel (Accepter / Ignorer, × 0,95 seul, D-170) : rien ne change sans geste.
4. Given la proposition, When Ali touche « Alléger la séance », Then la séance démarre et son choix est enregistré en local pour CETTE
   séance (réglage `training.redDay`, non publié, D-93) dans la même transaction que le démarrage : journée rouge acceptée + séance allégée.
5. Given une séance allégée, Then chaque proposition du moteur a une série de travail de moins par exercice, jamais moins d'une (D-1105),
   et les charges × 0,95 arrondies au matériel vers le bas, jamais sous la charge minimale (D-170) ; aucune hausse ; exercice assisté :
   assistance maintenue, une série de moins ; exercice sans charge (poids du corps, chrono, distance) : mêmes valeurs, une série de moins.
6. Given une séance allégée, Then le bandeau de journée rouge ne re-propose pas × 0,95 (pas de double baisse) : il dit l'état « séance
   allégée » sans boutons ; à la reprise (fermeture, redémarrage) l'état est relu du réglage.
7. Given une séance allégée, Then la phrase de chaque proposition le dit (« Séance allégée : une série de moins, charges −5 % … ») ;
   un exercice à une seule série n'en perd aucune et garde la phrase de journée rouge.
8. Aujourd'hui reste l'écran de départ : la carte est déjà à la demande ; aucun module ajouté au départ (start-modules.json inchangé), le
   texte d'explication n'est rendu qu'à l'ouverture de ⓘ.
9. Fr seul, textes dans src/i18n, aucune couleur en dur, cible ≥ 44 pt (composant `Button`, `InfoTip`).

## D-1105 (règle de réduction des séries)

Une série de travail de moins par exercice, jamais sous une (`lightenedSetCount(n) = n ≤ 1 ? n : n − 1`), appliquée après la décharge
(décharge puis allègement : 4 → 2 → 1), sur toutes les prescriptions avec référence (historique ou décision) ; un exercice sans historique
(« À saisir ») n'est pas touché (le moteur ne propose rien). Choix prudent de l'agent, révisable par Ali : le PRD (§ 11.3) dit « −1 série
sur les secondaires » pour la récupération basse générale ; ici toutes les séries de la séance, sinon une séance de composés seuls ne
serait pas allégée en séries. Vecteurs : `src/domain/training/lighten.test.ts`.

## Passe agent (training)

- Domaine : `src/domain/training/lighten.ts` (offre `canLighten`, `lightenedSetCount`, `LIGHTEN_SET_CUT = 1`, `lightenSnapshot`) ;
  `RecoverySnapshot.lightened` (optionnel, sans effet sans `redDay`) ; `constraints.ts` : `ActiveConstraints.lightened`, une série de moins
  dans `reducedTarget` après la décharge ; `prescribe.ts` : même règle pour les exercices sans charge (poids du corps, chrono, distance) ;
  `explain.ts` : phrases `lightened`, `lightenedHeld`, `lightenedNoLoad`, alertes `alertLightened`, `alertLightenedAssistHeld`.
  Assisté en décharge : la Recovery est écartée (FIX-0243), l'allègement aussi. `ENGINE_VERSION` inchangé.
- Séance : `redDayState.ts` lit `lightened` dans le réglage local `training.redDay` (seulement avec `accepted`) et rend le snapshot
  allégé ; `RecoverySession.tsx` : état « Séance allégée … » sans boutons (aucune seconde baisse).
- Carte : `TodaySessionCard.tsx`, insertion isolée : lecture de la Recovery du jour (échec = aucune offre), `recovery_day` relue à la
  synchro, bouton secondaire et ⓘ sous le bouton principal, démarrage + choix dans une transaction. Textes : `fr.training.ts`,
  `fr.progression.ts`, `fr.trainingRecovery.ts`. Style : `Session.css` (tokens d'espacement seuls).
- Stockage : réglage local existant, aucune table, aucune migration, rien de publié (la séance en cours n'est jamais publiée, D-27).

## Passe recovery

- Seuil et sources inchangés : `lowRecovery` 33 (D-1032), même lecture que la journée rouge (`recovery_day` du jour local ; le PC lit ce
  que la synchro lui donne, sans recalcul). Recovery nulle (abstention, niveau A), absente, illisible ou non finie : aucune offre (testé).
- Aucun diagnostic : phrases « estimation, pas un avis médical » ; aucune donnée corporelle sortie de l'appareil.

## Passe qa-test

- Tests rouges seuls : commit caa5f1cef « ALLEGER-0330 : tests rouges » ; `src/domain/training/lighten.test.ts` (15, module absent : rouge
  entier), `TodaySessionCard.alleger.test.tsx` (5 rouges : offre à 0, 20 et 33, accord, échec d'écriture ; 6 gardes vertes avant comme
  après : 34, nulle, absente, illisible, refus, séance ouverte), `RedDay.test.tsx` (1 rouge : séance allégée, bandeau sans boutons,
  95 kg × 10 · 10, reprise).
- Code : commit 0dd3ba3ad ; fusion de origin/main (#340, #341, #342) : 9b7a4a254. Verts après : les 6 fichiers ciblés (74 tests) ;
  src/domain/training, src/i18n et moteur0281a : 1 519 sur 1 522 avant l'ajout des rendus de référence, puis progressionText vert après
  l'ajout des 12 rendus de `tests/fixtures/i18n/progression-rendus.json` (nouvelles clés seulement, aucun rendu existant changé) ;
  noDeadCatalogs vert seul (dépassement de 5 s en charge) ; programImport.qa : lenteur locale connue (CONSTATS-0330).
  src/features/training et TodayScreen : 979 sur 981 ; les 2 échecs (FixAberr, SessionLive : premier `findBy` à froid) échouent à
  l'identique sur origin/main 9dd563844 dans un worktree propre : défaut local préexistant, hors périmètre.
- Critères couverts : 1 (offre et ⓘ), 2 (34, nulle, absente, illisible, NaN et infini en domaine), 3 (refus), 4 (transaction, échec =
  rien démarré), 5 et 7 (vecteurs : barre, haltères, une série, charge minimale, assisté, décharge 4 → 2 → 1, décision, poids du corps,
  chrono, « À saisir », déterminisme, monotonie, ordre normatif), 6 (pas de double baisse : mêmes charges que la journée rouge seule,
  bandeau sans boutons, reprise). Bundle : `npm run test:bundle` 212 sur 213, seul échec IMPORT-0303 (pdfjs-dist, artefact connu de la
  jonction) ; liste blanche du départ inchangée. Lint et typecheck verts. Release : inventory, selfComputedTests, backlogCount verts.

## Passe code-reviewer

- Couches : règle dans src/domain (pur), carte et état de séance dans features, accès par repositories, textes dans src/i18n. Aucune
  table, aucune migration, aucun fichier de synchro : le réglage `training.redDay` est local (scope `local`, effacé par la remise à zéro).
- Pas de double baisse : `lightened` n'a d'effet qu'avec `redDay` (testé) ; le × 0,95 reste unique (`reducedTarget`).
- Assisté en décharge : `redDay: false` (FIX-0243) neutralise aussi l'allègement (cohérent avec « Recovery écartée »).
- Limite consignée (point ouvert) : les séries prévues de la séance restent celles de la routine ; « Accepter » remplit les séries
  proposées (une de moins), la dernière reste vide, comme pour la décharge (« les autres restent vides, à Ali de décider »).
- Verdict : approuvé, sous réserve de la CI.

## ALLEGER-0330b — D-1105 (3) révisé par Ali le 15/12

Décision d'Ali : la série en moins s'applique aux exercices SECONDAIRES seulement (§ 11.3) ; les principaux gardent leurs séries et
prennent les charges × 0,95. Taille S, budget 50 k. Aucun autre choix nouveau : textes alignés sur la règle, rien d'autre.

### Passe product-owner

1. Given une séance allégée, When le moteur propose un exercice principal (`kind` composé ou absent), Then mêmes séries que la
   référence (4 → 4) et charges × 0,95 (vers le bas, D-170), phrase de la journée rouge.
2. Given un exercice secondaire (`kind === 'isolation'`), Then une série de moins, jamais sous une (4 → 3, 3 → 2, 1 → 1), après la
   décharge (4 → 2 → 1), phrase « Séance allégée : une série de moins … ».
3. Given une séance de composés seuls, Then aucune série en moins. Critère du secondaire : un seul prédicat partagé avec la récupération
   basse générale (`isSecondaryExercise`), jamais une copie.
4. Le ⓘ de la carte et le bandeau de la séance disent « une série de moins sur les exercices secondaires ».

### Passe training

- `constraints.ts` : `isSecondaryExercise(kind)` (isolation) utilisé par la récupération basse et par l'allègement dans `reducedTarget` ;
  `prescribe.ts` (exercices sans charge) : allègement seulement si `isSecondaryExercise(input.exercise.kind)`. Textes : `sessionLightenInfo`
  (fr.training), `lightenedAccepted` (fr.trainingRecovery). D-1105 (3) réécrit, source « (3) : Ali (15/12) ».

### Passe qa-test

- Tests rouges seuls : e0d22b916 (lighten.test.ts : 8 rouges, principaux, composés seuls, décharge d'un principal, prédicat ; carte : 3
  rouges, texte de l'ⓘ ; RedDay.test.tsx : 1 rouge, bench principal 95 kg × 10 · 10 · 10 et bandeau). Code : af0702752. Verts après :
  lighten, redDay, carte, RedDay, progressionText, moteur0281a (95 tests) ; release : prudentReview, testMarkers, waitCeilings,
  backlogCount, selfComputedTests, inventory (41) ; lint et typecheck verts. Aucun délai allongé.

### Passe code-reviewer

- Un seul critère du secondaire (`isSecondaryExercise`), la récupération basse générale garde le même comportement (vecteurs redDay.test
  verts). Journée rouge seule inchangée ; un principal allégé est identique à la journée rouge acceptée (testé par égalité). Approuvé,
  sous réserve de la CI.
