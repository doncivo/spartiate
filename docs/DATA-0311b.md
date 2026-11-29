# DATA-0311b — sauvegardes, code mort et appairage de la synchro (lot DATA-B partie 2, lot 0.31.2)

Budget M (150 k ; dépassement consigné, D-333). Agent du module : sync-icloud (C-148, C-134, BL-189) et backup-restore (C-150). Registre :
C-150, C-148, C-134, BL-189 (trou 1). Décisions : D-976 à D-980 (choix prudents) ; avenant 41 de l'ADR 0011 (proposé). Chapitres : 9 (synchro),
18.4 (charte), 21.4 (sauvegardes), 22 (confidentialité). Aucune migration ; `sm`, `sv`, format, catalogue et déclencheurs inchangés.

## Périmètre de synchro (D-26, relecture par un autre agent sync-icloud)

`git diff --stat origin/main -- src/sync src/domain/sync src-tauri/src/sync` : `src-tauri/src/sync/cloud_windows.rs`, `commands_ios.rs`,
`files.rs` (suppressions seules, et deux `pub(crate)` → `pub`). Rien dans `src/sync/**` ni `src/domain/sync/**`. Hors des trois zones mais dans
`src/features/sync/**` (zone sync-icloud) : `IosPairingScreen.css`, `pairing-window/PairingView.tsx`, `pairing-window/pairing.css`.

| Fichier | Changement | Invariant conservé | Test qui le prouve |
|---|---|---|---|
| `cloud_windows.rs` | `is_cloud_attributes` retiré (aucun appelant), import `FILE_ATTRIBUTE_*` devenu inutile ; module `#[cfg(test)]` jamais compilé déplacé | conversion `io_error` / `win_io` (catégorie cloud, événement d'E/S) inchangée | `src-tauri/tests/desktop/sync_io_events.rs` (`cloud_windows_signale_la_cause_des_erreurs_d_e_s`) ; `sync_fs_conformance`, `sync_folder` |
| `commands_ios.rs` | `IOS_SYNC_COMMANDS` retiré (aucun appelant ; iOS seulement) | liste des 22 commandes iPhone tenue par `capabilities/sync-ios.json` | `src-tauri/tests/desktop/config.rs` (commandes de l'iPhone) |
| `files.rs` | deux `#[allow(dead_code)]` levés (`io_event_for_status`, `io_event_for_error` publics) ; module `#[cfg(test)]` déplacé | noms d'événements fixes, jamais un chemin | `sync_io_events.rs` (`statuts_nt_connus`, `erreurs_std_par_genre`, `codes_windows_bruts`) |

Non-régression (deux bases, conflit, instantané, reset, oubli, reprise) : aucune ligne de TypeScript de la synchro ne change ; suites Rust
`sync_*` de `tests/desktop` vertes (chiffres ci-dessous).

## Passes

- **product-owner** — Critères :
  1. (C-150) Given une sauvegarde qui contient une table `task` (ancien projet), When la liste des sauvegardes est lue, Then l'entrée n'a pas de champ `tasks` (JSON compris) et la version de schéma reste lue ; Given les services de sauvegarde TypeScript (mémoire, Tauri), Then une version n'a plus de `tasks` et la feuille affiche la taille seule.
  2. (C-150) Given le dossier des sauvegardes, When une copie est renommée, Then le dossier est synchronisé (Windows compris : `sync_dir` réussit sur un vrai dossier, échoue sur un chemin absent) ; un échec est journalisé sans faire échouer la copie (D-976).
  3. (C-150) Given une sauvegarde dont l'en-tête annonce le mode WAL, sans `-wal` ni `-shm`, When elle est vérifiée avant restauration, Then aucun journal n'apparaît à côté et ses octets sont inchangés (D-977).
  4. (C-148) Given `src-tauri/src/sync/**`, When le relevé `scripts/release/sync-dead-code.mjs` tourne, Then aucune définition sans appelant, aucun `#[allow(dead_code)]` ni `#[allow(unused…)]`, aucun module `#[cfg(test)]` jamais compilé ; les tests déplacés passent dans `tests/desktop`.
  5. (C-134) Given `src/features/sync/**` et `pairing-window/`, Then aucune couleur hexadécimale hors commentaire ; les couleurs fixes de l'appairage sont des jetons déclarés une fois dans `tokens.css` ; `noHardCodedColors.test.ts` n'exempte plus `pairing.css` ; le SVG du QR n'a pas de couleur en attribut.
  6. (C-134) Given le dessin du QR qui échoue, Then le texte du QR et la clé de secours sont effacés de la case secrète, ni QR ni clé n'est affiché, le message d'échec l'est ; Given le QR pas encore dessiné, Then sa case porte le texte « Dessin du code… ».
  7. (BL-189 trou 1) Given la limite D-819, Then l'avenant 41 de l'ADR 0011 décrit la solution (`sv` de l'enregistrement = schéma de l'écriture), sans migration ; codé seulement s'il tient dans le budget : non (D-979), la ligne reste « fait en partie ».
- **agent du module** — Fait par script (D-51) : `.codex-tmp/c150.cjs`, `c150tests.cjs`, `c150ts.cjs` (17 retraits de `tasks` dans 10 fichiers TypeScript, 4 retouches de types et de textes), `c134.cjs`, `c148.cjs`, `backlog.cjs`. Écran comparé à `docs/maquettes/PC-Appairage.html` : QR noir sur fond blanc fixe, inchangé à l'œil ; l'écran de scan iPhone (`Appairage.html`) garde ses valeurs, désormais en jetons.
  Code mort, preuve par fichier (relevé avant correction, `node scripts/release/sync-dead-code.mjs`) : `cloud_windows.rs:56 fn is_cloud_attributes` (0 occurrence ailleurs), `cloud_windows.rs:187 cfg-test mod io_event_tests` (3 tests jamais compilés), `commands_ios.rs:36 const IOS_SYNC_COMMANDS` (0), `files.rs:339` et `files.rs:350 #[allow(dead_code)]`, `files.rs:1264 cfg-test mod io_event_tests` (3 tests). Gardés, appelés par les seuls tests de bureau (outils de test exposés) : `bookmark.rs wait_abandoned`, `consent.rs dialog_spec`, `crypto.rs algorithm_shape`, `forget.rs forget_gaps`, `health.rs HEALTH_RECOVERY_FILES` et `HEALTH_BODY_FILES`, `marker.rs is_provisional`. `cargo clippy --locked -- -D warnings` : aucun `dead_code` ni `unused` (les éléments `pub` d'un module `pub` échappent au compilateur, d'où le relevé par script).
- **qa-test** — Rouges : C-150 `3a8985d3` (3 tests Rust rouges : `tasks` présent dans le JSON ; `sync_dir` « accès refusé » sous Windows ; vérification qui crée `-wal`/`-shm`) corrigé en `3209c60c` (la fixture de vérification portait une table `task`, refusée « ancien projet » : rouge pour une autre raison ; rouge confirmé ensuite à la bonne assertion) ; test TypeScript rouge (`backup.test.ts`, 1 sur 13). C-134 `b2eb1a58` (6 rouges sur 6). C-148 `836efed5` (12 éléments relevés). Verts : C-150 `dd357b2e` et `d98edb51` ; C-134 `f3f187a7` ; C-148 `d4373560`.
  Chiffres : `cargo test --locked --features test-hooks --test desktop` 911 réussis, 0 échec, 2 ignorés (dont `backup_c150` 3, `sync_io_events` 4) ; `cargo clippy --locked -- -D warnings` et `cargo fmt --check` propres ; Vitest ciblé 22 fichiers, 330 tests verts (appairage, thème, sauvegardes) ; node : `syncDeadCode`, `backlogCount`, `prudentReview`, `docs-paths` verts ; `npm run typecheck` et `npm run lint` propres ; `npm run test:bundle` 212 sur 213, seul échec « pdf.min.mjs absent du manifeste » (jonction `node_modules`, passe en CI).
- **code-reviewer** — à faire par la relecture sync-icloud (autre agent, D-26) puis la revue de la PR.

## Reste

- BL-189 trou 1 : avenant 41 proposé (D-979), non codé ; tests à écrire d'abord listés dans l'avenant.

## Passe code-reviewer

CHANGEMENTS DEMANDÉS puis corrigés : trois exceptions devenues inutiles retirées de `scripts/release/hardcodedColors.test.ts` (CI rouge, run 46287810560) ; SHA de cette fiche remplacés par ceux de la branche après rebase. Vérifié sans défaut : anciennes sauvegardes listées sans `tasks` (`backup_c150`), textes retirés sans lecteur, `immutable=1` seulement sans `-wal`, `-shm`, `-journal`, jetons `--ct-pair-*` fixes dans les deux thèmes (contraste du QR 21:1), bundle inchangé. Suggestion laissée à Ali (D-976) : un échec de fsync du dossier n'est écrit qu'au journal technique ; la copie reste complète.

## Relecture sync-icloud (D-26)

APPROUVÉ : `IOS_SYNC_COMMANDS` et `is_cloud_attributes` sans usage (la liste qui fait foi reste `capabilities/sync-ios.json`) ; fonctions passées `pub` pures, hors commandes Tauri ; 4 tests déplacés dans `tests/desktop/sync_io_events.rs`, enfin exécutés ; effacement de l'emplacement secret de l'appairage sans copie restante ; `immutable=1` sûr (sauvegarde écrite par `VACUUM INTO` puis renommée, jamais modifiée sur place). Remarques laissées : `sync-dead-code.mjs` compte aussi les mots des commentaires ; une exception de `qrPath` (useMemo) n'efface pas l'emplacement ; commentaire de `IosPairingScreen.css:1` à reprendre.

Avenant 41 (BL-189 trou 1), avis de principe favorable, trois réserves à lever avant le code : (1) marquer les entrées en file au crochet `unbaseOlderInventoryOnUpgrade` (dans `sync_meta`) plutôt que comparer le hlc à `applied_at` (un hlc peut avancer d'une heure) ; garder D-816 en filet ; (2) prouver que la migration 25 ne réécrit pas `inventory` (la valeur est lue à la publication) ; (3) changement de sens de `sv` (schéma de l'écriture) : décision de l'architecte, avec les tests rouges listés dans l'avenant.
