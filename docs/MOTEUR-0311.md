# MOTEUR-0311 — distance d'une séance close corrigeable dans l'historique (lot MOTEUR-B, 0.31.2)

Origine : BL-112 (reste de MOTEUR-0307), réponse d'Ali Q-56 A (D-989, 29/11). Chapitres : 11 (moteur de progression), 13 (séance active,
§ 13.8 historique éditable), 9 et 20 (synchro, D-27). Budget M.

## Constat établi par le code

- Le `_au` général de `workout_set` (migration 0004) capture une liste figée (`CAPTURE_TABLES_V4`) sans `distance_m` ; la 0023 a ajouté la
  colonne sans déclencheur (seul `corrected_from` a le sien). Une distance changée sur une séance close n'aurait jamais été publiée ;
  `correctSet` l'ignorait d'ailleurs (la colonne n'était pas dans son `UPDATE`). Migration nécessaire : 0027.

## Critères

- Given une séance close « 24 kg · 20 m » (marche du fermier), When Ali touche « Corriger » dans l'historique, Then le champ « Distance (m) »
  remplace les répétitions, pré-rempli « 1200 » pour 1 200 m (format de saisie, sans séparateur de milliers) ; « 1250,5 » est lu à la
  virgule ; vide : « Indique la distance en mètres avant de valider. » ; enregistrée : « corrigée : 20 → 25 m ».
- Given `correctSet(id, { distanceM })` sur une séance close, Then la distance est écrite, `corrected_at` daté, la valeur d'avant gardée
  (`corrected_from.distanceM`), une entrée de file `distance_m` ; hors bornes ou effacée sans répétitions : `'invalid'`, rien d'écrit ;
  même valeur : rien d'écrit. Le moteur (`progression.history`) relit la valeur corrigée. Records : aucun record de distance (sans objet).
- Given deux bases, When la distance est corrigée sur l'une, Then l'autre la reçoit (et son moteur la relit), puis dans l'autre sens ;
  aucun conflit ; un appareil resté au schéma 26 l'applique (colonne connue) ; une séance ouverte n'est toujours pas publiée.

## Passes

- product-owner : critères ci-dessus ; D-996 (migration 0027), D-997 (même chemin que la charge), D-998 (`corrected_from.distanceM`).
- training (agent du module) : migration `0027_workout_set_distance` (déclencheur `sync_workout_set_distance_au`, garde de la séance close),
  registre, manifeste, référence Rust (`backup_triggers.rs`, 121 déclencheurs, version 27), `APP_SCHEMA_VERSION` 27, `EXPORT_SV` 27, fixture
  `spartiate-migrations.json` et sauvegarde H-18 régénérées par leurs scripts ; `correctSet`, `correctedFromJson`, `HistorySetRow`,
  `fr.training.ts` (`historyCorrectedDistance`) ; banc `v26` (`tests/sim/syncDevice.ts`).
- Fichiers de synchro touchés (relecture sync-icloud) : `src/domain/sync/syncTables.ts` (commentaire seul : la distance a désormais un
  déclencheur ; aucune colonne ni attribut changé). Rien dans `src/sync/**` ni `src-tauri/src/sync/**`.
- qa-test : rouge 509c8520 (9 échecs) ; vert 0719e4bc (SHA après mise à jour avec main ; avant : 7ecc382b, 779368a9). Locaux : typecheck, lint, migrations (31 fichiers, 262 tests), historique, dépôt des séances, parse, synchro (moteur0311, data0292, data0293), triggers, export / import (72 fichiers), contrôles documentaires ; Rust desktop 904 tests, fmt, clippy. `exportImportBodyProgress.test.ts` (« ligne hors bornes ») dépasse 5 s sur ce poste, aussi sur 504561a4 sans ce ticket (vérifié : même échec, délai) ; `workoutDifficulty` et `privacy` : délai sous charge (cargo en parallèle), verts relancés seuls. Attentes de version
  26 → 27 cherchées par script (EXPORT_SV, sv du manifeste, nombre de déclencheurs, Rust, identity).
- code-reviewer : relecture de la PR #293, changements demandés puis appliqués (commit « MOTEUR-0311 : relecture de code … ») : fiche aux SHA
  rebasés ; test « charge seule corrigée, la distance reste 20 » (`workout.moteur0311.test.ts` : ni `distanceM` ni `correctedFrom.distanceM` changés,
  `distance_m` absente de la file), vert d'emblée (garde contre une régression de `mergedEntry` / de l'`UPDATE` de `correctSet`, pas une preuve
  rouge) ; suggestions : cas `metric="load-reps"` sans « Distance (m) » au journal, tests directs de `correctedFromJson` (aller-retour avec
  `distanceM`, ancien texte sans la clé, valeur hors bornes), verts d'emblée eux aussi. Relecture sync-icloud : en cours.

## Passe code-reviewer

- Changements demandés (PR #293) : 1. SHA de la fiche ; 2. test de non-régression de la distance sur une correction de charge seule ; 3. cas
  `metric="load-reps"` et tests directs du texte `corrected_from`. Tous appliqués ; tests ajoutés verts d'emblée (le code était déjà correct).

## Reste

- Constats d'Ali : docs/constats-ali.md, 0.31.2 (distance corrigée) › iPhone ; PC.
- Hors ticket (déjà au registre, BL-112) : contrôle de charge aberrante sans objet pour la distance ; ancienne valeur de répétitions lue comme
  des mètres (`valued()`).

## Relecture sync-icloud (D-26)

APPROUVÉ : capture de `distance_m` au modèle exact de la 0023, sans double capture ; séance ouverte jamais publiée par ce déclencheur ; republication 26 → 27 inutile (aucune distance n'a pu changer sur une séance close avant la 0027 : `requireOpen` partout, `correctSet` n'écrivait pas `distance_m`) ; un appareil plus ancien applique la distance reçue. Réserves non bloquantes : (A) `corrected_from` est un seul champ : si un appareil resté à l'ancien schéma gagne une correction concurrente, son texte à 4 clés retire `distanceM` ; les mesures convergent, seule la trace « 20 → 1 200 m » se perd (couvert par « mets à jour le même jour ») ; (B) le commentaire de `tests/sim/syncDevice.ts:164` présente `v26` comme la 0.31.1, qui est au schéma 25 : à corriger au prochain passage dans ce banc.
