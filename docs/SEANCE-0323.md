# SEANCE-0323 — Séance active compacte, repli de l'exercice terminé, ouverture automatique du suivant (lot 0.32 « LOT 5 »)

Sources : docs/LOT-0.32.0.md (LOT 5, « Écran de séance compact »), D-1012, D-1013, D-1020, D-1030, inventaire
docs/refonte/inventaire/entrainement.json (blocs seance, depart, proposee, remplacer, resume : 242 éléments). Chapitres : 13 (séance), 18
(écrans). Bâti sur TRAIN-0323 (PR #325). Aucune migration, aucun repository touché, rien dans src/sync, src/domain/sync, src-tauri/src/sync.
Taille L, budget 400 k.

## Passe product-owner : critères (Given / When / Then)

1. **Repli de l'exercice terminé.** Given une séance ouverte dont l'exercice en cours a une dernière série à faire, When cette série est
   validée, Then l'exercice se replie en une ligne « {n} séries · {charge} · fait ✓ » (bouton du nom, `aria-expanded=false`, séries hors de
   l'arbre d'accessibilité mais gardées montées : aucune saisie perdue).
2. **Ouverture automatique du suivant.** Given le même geste, Then l'exercice suivant s'ouvre (`aria-expanded=true`) avec ses séries, sa
   proposition et ses valeurs de la dernière fois, et l'écran défile jusqu'à lui (`scrollIntoView` sur son bloc).
3. **Repos jamais perdu.** Given un repos lancé par la dernière série, When l'exercice se replie, Then le minuteur « Repos restant » reste
   affiché, sa date de fin persistée inchangée.
4. **Saisie jamais perdue.** Given une charge tapée dans une série à faire, When l'exercice est replié puis rouvert, Then la valeur est
   toujours là (et gardée en base par le brouillon C-078).
5. **Rouvrir pour corriger.** Given un exercice terminé replié, When on touche son nom, Then il se rouvre (séries faites, « Annuler la
   validation » disponible) ; un second toucher le replie.
6. **Pas encore commencés repliés.** Given une séance de routine de plusieurs exercices, When elle s'ouvre, Then seul l'exercice en cours
   est ouvert, les autres sont repliés (nom, séries et repos visibles).
7. **Menu ⋯ de l'exercice.** + Série, Remplacer, Sauter, Monter, Descendre, Retirer, Retirer et ne plus proposer, Disques, Réglages du
   moteur : dans « Plus d'actions : {exercice} », visible même replié.
8. **Explications derrière ⓘ.** Pause, repos par défaut, forme, ordre des vignettes (iPhone : sans « Alt + flèche »), type de série
   (une fois par exercice), lest, raison de la proposition (RIR cible, confiance, accord), échauffement, retour arrière, choix facultatifs,
   ressenti, récupération par muscle (ligne repliable), notification du repos (iPhone), aide du sélecteur d'exercices.
9. **Rien ne disparaît.** Garde DOM `src/features/training/session/SessionScreen.inventory.test.tsx` : une sonde par élément des 5 blocs,
   iPhone et PC, un rendu par état partagé entre les sondes, sous 120 s.
10. Plateforme lue sur `container.platform.os` ; textes dans src/i18n ; tokens ; cibles 44 pt ; haptique et notifications inchangées ;
    blocs à la demande ; liste blanche du bundle inchangée.

## Passe agent (training)

- `ActiveSession.tsx` : exercice ouvert = en cours (unité de `resumeState().nextSetId`) ou ouvert au toucher ; repli par `hidden` (blocs
  montés : saisies et repos conservés) ; défilement `scrollIntoView` vers l'exercice qui s'ouvre ; menu `OverflowMenu` par exercice.
- Explications en `InfoTip` dans `ExerciseProgression`, `SetRow`, `SessionStrip`, `DeclaredFatigueBar`, `RecoverySession` (ligne repliable).
- Clés mortes `moveUpLabel` / `moveDownLabel` et règles `.ct-session__move` retirées (Monter / Descendre sont dans le menu).

## Passe qa-test

- Garde : `SessionScreen.inventory.test.tsx` + `SessionScreen.inventory2.test.tsx` (banc `SessionScreen.inventoryHarness.tsx`), 242
  éléments rattachés, 21 scénarios × 2 dispositions, un rendu par état ; base migrée une fois puis recopiée (image SQLite) :
  43 verts en 62,5 s (passage unique, `--maxWorkers=2`).
- Comportement : `SessionCompact.test.tsx` (6 tests : repli « 2 séries · 60 kg · fait ✓ », ouverture et défilement, repos gardé, saisie
  gardée, réouverture au toucher, non commencés repliés).
- Mutants (code remis après chacun) :
  1. bloc retiré (`<ExerciseProgression>` remplacé par `null`) : garde rouge (active mobile et pc, 59 sondes) ;
  2. état retiré (résumé « fait ✓ » jamais affiché) : `SessionCompact` rouge (repli en résumé) ;
  3. ouverture automatique désactivée (`isOpen` sans exercice en cours) : garde rouge (active ×2) et 5 tests de `SessionCompact` rouges.
- Migration sans affaiblissement : actions par le menu ⋯ (`sessionTestUtils.exerciseAction`), exercice replié rouvert au toucher
  (`openExercise`), phrases lues EN ENTIER dans l'ⓘ (`infoText`), assertions négatives reportées sur le texte de l'ⓘ (jamais vacantes) ;
  blocs à la demande préchargés par `warmTraining` en `beforeAll`, aucun délai allongé (le 8 s de `SessionCompact` retiré).
- e2e `C193-seance-clavier` et `tests/visual/capture.spec.ts` relus : exercice unique (en cours, donc ouvert), aucune action du menu,
  aucun changement nécessaire.

## Écarts consignés

- Deload et Notes ne sont pas dans le menu ⋯ : Deload reste un choix de la proposition, Notes un `<details>` du bloc.
- Type de série : liste déroulante conservée (pas d'appui long).
- Le banc de la garde attend l'écran initial 4 s au plus (`ready`, 1,1 s mesuré en local avec `warm`) : un seul rendu froid par état.

## Passe code-reviewer

- Aucun changement de schéma ni de repository ; aucune couleur en dur (CSS en jetons, `--ct-hit-target-min` pour les cibles) ;
  textes ajoutés dans `fr.trainingSession.ts` / `fr.progression.ts`, clés mortes retirées (unusedKeys vert).
- Contrôles locaux verts : garde (62,5 s), 14 lots de tests de l'écran de séance, `scripts/release/inventory.test.ts`, hardcodedUnits,
  waitCeilings, testMarkers (relevé `--write`), noDeadCatalogs, unusedKeys, typecheck, eslint des fichiers touchés.
- Restent à la CI : e2e (pc, iphone), visual (`iPhone-Seance`, `PC-Seance`, `iPhone-Resume`), bundle (aucun module ajouté au départ :
  `InfoTip` et `OverflowMenu` viennent de src/ui, l'écran de séance reste à la demande).

## Reprise après relecture refusée (PR #326, run 48302926564)

- Bloquant : seul échec du run, Vitest node 2/5 (`progressionText.test.ts`) ; rendu `key:revertSubject` ajouté à
  `tests/fixtures/i18n/progression-rendus.json` (texte nouveau, aucun rendu existant changé). dom 1 à 3, node 5/5, cargo, smoke, Captures verts.
- Plafonds : chaque fichier de garde passe `{ timeout: 4000, ready: 4000 }` à `runScenario` et son budget `{ timeout: 60_000 }` ;
  les deux fichiers entrent dans `CEILINGS` (waitCeilings) avec leur motif ; `ready` 8 s → 4 s (au plus 1,1 s mesuré sur 40 rendus) ;
  l'étape `wait` suit le plafond des sondes (délai implicite de 1 s : « active (mobile) » a échoué une fois sur quatre en local).
- Sondes : `seance.serie.glisser` glisse la série d'un doigt (translation suivie, puis annulation) ; mutant « gestionnaire non
  attaché » tué. `seance.ordre.aide-iphone` lit la feuille à l'écran (texte tactile présent, « Alt + flèche » absent). `info()` et
  `infoText()` lisent la bulle liée au bouton (`aria-controls`) ou la feuille nommée. SessionCompact : même `input` après repli.
- Contrôles : progressionText, gardes (43 tests, 51 s), SessionCompact, waitCeilings, testMarkers (`--write`), inventory.test.ts,
  typecheck, eslint des fichiers touchés : verts.
