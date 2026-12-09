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
