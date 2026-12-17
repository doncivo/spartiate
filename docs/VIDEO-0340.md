# VIDEO-0340 — Vidéos d'exercices par lien externe (lot 0.34, point 2 ; BL-222, D-1050, D-1074)

Statut : **code complet, en CI** (Q-VIDEO-6 = Q-125 A, D-1281 ; Q-126 A, D-1282). Réponses d'Ali du 15/12 : Q-VIDEO-1 A (D-1194),
Q-VIDEO-2 B (D-1195), Q-VIDEO-3 A (D-1196), Q-VIDEO-4 A (D-1197), Q-VIDEO-5 A (D-1198). Branche `VIDEO-0340` depuis `origin/main` `9ef14330a`,
schéma 28 → **29** (migration 0029). Budget L (périmètre étendu par les réponses). Chapitres PRD : 14 (bibliothèque), 13 (séance), 18 (écrans), 20
(schéma), 9 (synchro), 22 (sécurité). Décisions techniques : D-1130 à D-1135. Passes : product-owner, training (+ data-model, desktop-tauri, ios-mobile),
sync-icloud (D-26, périmètre écrit), security-privacy (capability), qa-test, code-reviewer.

## Passe product-owner : critères

| # | Étant donné / quand / alors | Tests | État |
| --- | --- | --- | --- |
| 1 | Liste des 196 exercices (compte exact) avec le lien proposé (règle R1) relue par Ali. | `docs/VIDEO-0340-liens.md` | fait, validée (D-1194) |
| 2 | Les 196 exercices du contenu portent leur lien R1 (`videoUrl`), écrit par script ; `validate-content` vert. | `scripts/content/validate.test.ts` | fait |
| 3 | Fiche et séance : « Voir la vidéo », « S'ouvre dans le navigateur ; réseau requis. » ; un appui ouvre le lien une fois. | `ExerciseVideoLink.test.tsx` | fait |
| 4 | Sans lien valide ou sans ouvreur : aucun bouton ; échec d'ouverture : « Impossible d'ouvrir la vidéo. Vérifie le réseau puis réessaie. », bouton gardé. | `ExerciseVideoLink.test.tsx`, `platform/videoLink/videoLink.test.ts` | fait |
| 5 | PC et iPhone ont un ouvreur (plugin officiel opener) ; permission limitée à `https://*` (capability `video-links.json`), aucune autre permission. | `platform/videoLink/capability.test.ts`, `tests/desktop/config.rs` | fait ; ouverture réelle : H-54 (UNVERIFIED) |
| 6 | Lien choisi par Ali publié en synchro (exercices du contenu et personnels) : choisi sur l'un, vu sur l'autre ; retour au lien proposé ; conflit : dernière écriture, même journal des deux côtés. | `videoLinkSync.test.ts` (a)(b), `exerciseVideoLinkRepository.test.ts` | fait (dépôt) |
| 7 | Instantané, « Repartir de zéro » (liens choisis effacés partout), appareil resté en 0.33.x (sv 28 : `sync_unknown` puis réintégration). | `videoLinkSync.test.ts` (c)(d)(e) | fait |
| 8 | Migration 0029 strictement additive ; catalogue = copie figée ; Rust : schéma 29, déclencheurs de référence, fixtures. | `0029_exercise_video_link.test.ts`, `videoLinkCatalogue.test.ts`, `training_schema.rs`, `restore_hardening.rs`, `h18_restore_backup.rs` | fait |
| 9 | Export / import : table dans l'archive (sv 29) et l'export complet ; archive 0.33.x lue sans perte ; ligne incohérente refusée. | `exportImportVideoLink.test.ts` | fait |
| 10 | Adresse validée https par le domaine avant toute écriture, à la lecture, à l'import et par le CHECK. | `videoLink.test.ts`, dépôt, export, migration | fait |
| 11 | Saisie du lien depuis la fiche seulement (D-1281) : « Changer le lien », champ « Lien vidéo (https) », « Enregistrer », « Revenir au lien proposé » ou « Retirer le lien » (exercice perso) ; en séance, lien choisi lu sans saisie. | `ExerciseVideoLink.test.tsx` (5 cas), inventaire `entrainement.json` | fait |
| 12 | Bundle de départ ≤ 358 400 octets gzip ; tout le nouveau code à la demande. | `npm run test:bundle` (CI) | à vérifier en CI |

## Questions pour Ali

Q-VIDEO-1 à Q-VIDEO-5 : tranchées le 15/12 (D-1194 à D-1198). Q-VIDEO-6 (Q-125) : **A** (D-1281) ; Q-126 : **A** (D-1282, « liens vidéo choisis » dans « Ce qui est effacé »).

- **Q-VIDEO-6 : saisie du lien depuis la fiche** (comportement et textes d'un écran, D-1110 ; le stockage est prêt).
  A — sur la fiche seulement (pas en séance), sous « Voir la vidéo » : lien « Changer le lien » qui ouvre un champ « Lien vidéo (https) » prérempli,
  boutons « Enregistrer » et « Revenir au lien proposé » (exercice personnel : « Retirer le lien ») ; adresse refusée : « Le lien doit commencer par https:// » (Q-142 B, D-1316) ;
  un exercice du contenu garde toujours un lien (choisi ou proposé) ;
  B — même saisie, mais aussi une option « Aucune vidéo » qui masque le bouton pour un exercice du contenu ;
  C — autres libellés ou autre place (à dicter).
  Recommandation : **A** (le plus court ; B ajoute une colonne ou un état à la table publiée).

## Passe training (+ data-model, desktop-tauri, ios-mobile) : conception retenue

- **Contenu** (D-1194, D-1130) : `scripts/content/video-links.mjs --write` pose `videoUrl` (règle R1) après `media` dans les 196 exercices ; diff de
  196 lignes ajoutées, rien d'autre ; `validate-content` contrôle la forme https.
- **Domaine** : `normalizeVideoLink`, `exerciseVideoLink`, `effectiveVideoLink` (lien choisi valide, sinon proposé) ; `videoLinkId`, `isVideoLinkId`,
  `expectedVideoLinkId` (`naturalIds.ts`).
- **Ouverture** (D-1196, D-1132) : `src/platform/videoLink` : PC et iPhone par `@tauri-apps/plugin-opener` (import à la demande). Rust : opener en
  dépendance commune, enregistré dans le bloc iOS ; capability `video-links.json` (`opener:allow-open-url`, `https://*`, Windows et iOS) ; `build-ios.yml`
  exige l'opener dans la cible iOS ; ADR 0007 amendé. **Permission Tauri changée** : oui (nouvelle capability). Aucune clé Info.plist ni plugin Swift
  local : le Swift relu est celui du plugin officiel (`OpenerPlugin.open` → `UIApplication.open`).
- **Stockage** (D-1195, D-1198, D-1133) : migration 0029 `exercise_video_link`, dépôt `exerciseVideoLinks()` (`list`, `set`, `clear`, signal de
  synchro), catalogue, ordre, export (`EXPORT_SV` 29), remise à zéro (effacée, libellé « liens vidéo choisis »), libellés de synchro, simulateur `v28`.
- **Écran** : bouton dans le bloc à la demande `ExerciseMedia` (fiche et séance) ; il lit le lien proposé du contenu. Il lit le lien en vigueur
  (choisi, sinon proposé) ; la saisie (D-1281, D-1135) n'existe que sur la fiche (`editable`), jamais en séance.

## Passe sync-icloud (D-26) : périmètre écrit et non-régression

Périmètre : une table publiée NEUVE `exercise_video_link` (aucune table existante, aucun protocole, aucun invariant touché : chiffrement, HLC par champ,
tombstones, reprise, reset, oubli d'appareil). Fichiers de synchro touchés : `src/domain/sync/syncTables.ts`, `format.ts` (ordre, en fin), `naturalIds.ts`,
`epochCarryReportView.ts` ; aucun fichier de `src/sync/**` ni de `src-tauri/src/sync/**`.

- Identité : naturelle `video|<exercice>` (même forme que `exclusion|`, ≤ 128 caractères) : un exercice changé des deux côtés donne UNE ligne.
- Fusion champ par champ, dernière écriture gagne ; journal des conflits : `url` (« lien ») et `deleted_at` (« retour au lien proposé ») ; `exercise_id`
  caché (identité).
- Non-régression : `tests/unit/sync/video0340/videoLinkSync.test.ts` (a) deux appareils, (b) conflits hors ligne et journal identique, (c) instantané,
  (d) « Repartir de zéro », (e) appareil sv 28 (`sync_unknown` puis réintégration après 0029) ; `videoLinkCatalogue.test.ts` (ordre, copie figée,
  bornes, conflits, libellés). Tests figés de comptes (tables, déclencheurs, sv) réécrits dans le commit de code, qui le dit.
- Verdict sync-icloud : **approuvé** sous réserve de la CI verte (tests Rust de la restauration et des déclencheurs non lancés en local).

## Passe security-privacy (capability)

- Ajout : `opener:allow-open-url` limité à `https://*`, fenêtre `main`, Windows et iOS ; aucune ouverture de fichier, `http:`, `mailto:` ni `tel:`.
- Double contrôle côté app : `normalizeVideoLink` (https, sans identifiant, ≤ 2 048) avant l'appel ; CHECK SQL ; validation d'import.
- Aucune donnée corporelle ni réseau émis par l'app : le navigateur du système ouvre l'adresse. Verdict : **approuvé**.

## Passe qa-test

- Rouge 1 : `4600e13e1` (socle) ; vert 1 : `9e41e44c2`. Rouge 2 : `5441d9b2f` (20 tests en échec sur 10 fichiers : contenu, ouvreur iPhone,
  capability, migration 0029, dépôt, export, catalogue, deux appareils, remise à zéro) ; vert 2 : commit de code suivant.
- Local : fichiers du module et suites liées (src/db, src/domain/sync, exportImport, platform, tests/unit, scripts/release, scripts/content,
  settings, sync) ; typecheck, lint, `cargo fmt --check`, `validate-content`. Rust (`cargo test`), bundle, e2e : CI.
- Lenteur locale : les tests d'export (eau et vidéo) dépassent 5 s quand la machine est chargée ; le test de refus réutilise une seule base cible
  (rien n'y est écrit) au lieu d'en ouvrir une par cas. Aucun délai allongé.

- Rouge 3 (saisie D-1281) : 5 tests en échec dans `ExerciseVideoLink.test.tsx` ; vert 3 : commit suivant. CI #353 (run 49578578075) corrigée :
  déclencheurs de la version 29 déclarés dans `SPARTIATE_TRIGGERS_BY_VERSION` (cause des refus « ancien projet » de h18, i5_01, c143),
  enregistrement iOS de l'opener dans son propre bloc (garde sync_8), gel des capabilities étendu à `video-links.json` (D-1134).

## Passe code-reviewer

Relecture du diff à froid (couches, sécurité, synchro, tests) : **approuvé**, critère 11 compris (second tour, saisie D-1281).

- Couches : domaine pur (`videoLink.ts`, `naturalIds.ts`) ; accès base par le seul dépôt `exerciseVideoLinks()` ; ouverture par la seule façade
  `src/platform/videoLink` ; l'écran ne connaît ni Tauri ni la base.
- Sécurité : https vérifié à quatre endroits (domaine à l'affichage et à l'écriture, CHECK SQL, import) ; permission opener bornée à `https://*` ;
  `desktop.json` inchangée ; aucune autre capability iOS n'accorde `opener:` ; aucune clé plist.
- Synchro : table neuve en fin d'ordre, copie figée = catalogue, identité naturelle, aucune modification de `src/sync/**` ni de Rust `sync/` ;
  cinq scénarios de non-régression (D-26).
- Données : migration additive (aucun objet existant modifié, test) ; archive 0.33.x lue sans perte ; « Repartir de zéro » efface, comme la règle D-181.
- Tests figés réécrits, dans le commit de code, parce que le schéma passe à 29 : comptes de déclencheurs (75 → 77), de tables publiées (32 → 33),
  `EXPORT_SV` (28 → 29), positions relatives d'`injury` et `water_intake`, sv du manifeste ; aucune assertion retirée.
- Second tour (saisie) : le lien choisi est rattaché à son exercice (jamais celui du précédent) ; lecture en échec = lien proposé ; aucune couleur
  en dur ; textes dans `fr.trainingMedia` (catalogue à la demande).
- Défaut corrigé à la revue (premier tour) : échec d'ouverture rattaché au lien (`failedUrl`). Reste à vérifier par la CI : `cargo test` (config.rs,
  training_schema.rs, restore_hardening.rs, h18), bundle, e2e.
