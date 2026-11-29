# RECUP-0311 — rythme partagé et recalcul unique de la récupération (lot RECUP-NUTRI-B, 0.31.2)

Budget M + S (≈ 200 k ; nutrition, data-model, recovery ; relecture sync-icloud à faire par un autre agent). Décisions d'Ali du 29/11 : CP-7 B (D-951),
CP-16 B (D-960), plan D-965. Décisions lues : D-691 (rythme local), D-345 (valeurs de baseline écartées, proposition de relever la version), D-133
(recalcul de règle). Proposées : D-966 à D-969 (choix prudents). Chapitres : 15 (nutrition adaptative), 16.3 et 16.4 (baseline, « l'iPhone écrit, le PC
lit »), 9.1 (synchro). Migration 0026 (schéma 26). Branche RECUP-0311 depuis `origin/main` `0a00db7a`. Aucune ligne du registre pour CP-7 et CP-16.

## Passes

- **product-owner** — Périmètre : CP-7 (rythme de perte ou de prise partagé par la synchro : colonne publiée, migration, catalogue, republication,
  reprise du rythme local, Stratégie et accueil), CP-16 (recalcul unique des 30 derniers jours de récupération). Hors périmètre : `src/sync/**`
  (aucun fichier touché), écran de Stratégie (inchangé pour Ali), export des données (le rythme y est ajouté après la relecture : `ExportProfile.goalRateKg`, clé `goal_rate_kg` du schéma 26), formules du moteur. Critères :
  1. Given un profil « perte » et un rythme réglé à 0,4 sur le PC, When la synchro passe, Then l'iPhone reçoit 0,4 et les deux appareils calculent la
     même cible (`loadNutritionSnapshot().goal`), sans conflit ; un réglage de l'iPhone revient de la même façon.
  2. Given une base au schéma 25, When la migration 0026 passe, Then le profil est intact, `goal_rate_kg` est nul, rien n'est mis en file ; la colonne
     refuse 0, un négatif et plus de 1 ; aucune valeur par défaut SQL.
  3. Given le PC à 0,3 et l'iPhone à 0,5 (rythmes locaux, même sorte), When les deux appareils sont mis à jour avant toute synchro, Then ils
     convergent vers la dernière écriture par hlc (0,5). Given un appareil synchronisé d'abord, When l'autre est mis à jour, Then la valeur déjà
     synchronisée l'emporte et la locale est abandonnée. Given un rythme local d'une autre sorte que le profil, Then il n'est pas repris.
  4. Given un profil sans rythme, Then le calcul prend 0,25 ; Given l'objectif du profil qui change, Then le rythme de l'ancienne sorte est effacé.
  5. Given un appareil resté au schéma 25, Then il garde le rythme dans `sync_unknown` et le reprend à sa mise à jour.
  6. Given les 30 derniers jours calculés avec une ancienne règle (marqueur 3), When l'app est mise à jour, Then ils sont recalculés une fois avec la
     règle des valeurs écartées (marqueur 4) ; une coupure rejoue le recalcul ; un second passage n'écrit rien ; aucune autre date, aucune saisie
     n'est touchée ; le PC ne recalcule pas ce qu'il reçoit.
- **nutrition (agent du module), avec data-model** — Migration `0026_profile_goal_rate.ts` (colonne `goal_rate_kg REAL CHECK (NULL ou ]0, 1]`, déclencheur
  propre `sync_profile_goal_rate_au`, modèle de la 0025) ; domaine : `Profile.goalRateKg`, validation, `effectiveGoal(…, rythme du profil)` ; dépôt :
  le rythme suit l'objectif ; `src/features/nutrition/goalRate.ts` (`adoptLocalGoalRate`, appelée par `loadNutritionSnapshot`) ; Stratégie et accueil
  écrivent le rythme au profil ; clé locale `nutrition.goalRateShared` ; libellé de conflit « rythme de l'objectif » ; banc de synchro `v25` ;
  Rust : version de schéma 26, déclencheur de référence (120), fixture régénérée par son script ; `SLEEP_RULES_VERSION` 4. **Fichiers de synchro
  touchés (sync-icloud relira)** : `src/domain/sync/syncTables.ts` (colonne `goal_rate_kg` du profil), `src/domain/sync/schemaRepublish.ts` (ligne
  26 : `profile`) ; tests : `tests/sim/syncDevice.ts` (banc `v25`), `tests/unit/sync/recup0311/goalRateSync.test.ts`. Aucun fichier de `src/sync/**`.
  Fichiers hors périmètre habituel, mécaniques d'une migration : `src-tauri/src/backup.rs`, `src-tauri/src/backup_triggers.rs`,
  `src-tauri/tests/desktop/restore_hardening.rs`, `training_schema.rs`, `src-tauri/tests/fixtures/spartiate-migrations.json` (Rust non lancé : CI).
- **qa-test** — SHA : rouge CP-7 `813d1a62`, vert CP-7 `0c5e797e`, rouge CP-16 `ba39775b`, vert CP-16 `1938dc5a` (SHA d'après le rebase de la branche ; les anciens `40879c08`, `4e2d9ace`, `e84ea1ef`, `146aab13` ne servent plus). Corrections de la relecture : rouge `7ed3df8c`, vert `d179a3a3`.
  Rouge CP-7 : suites absentes (module `0026_profile_goal_rate` et `goalRate` introuvables ; colonne et champ inconnus). Rouge CP-16 : `service.test.ts` 3 tests rouges sur 59 (version attendue 4, « 30 jours recalculés une fois », « coupure rejouée »), les 4 autres tests du bloc (règle des valeurs écartées déjà appliquée, aucune autre date, idempotence, PC) verts d'emblée : ils gardent le comportement existant. Rouge CP-7 : jamais lancé tel quel (modules importés absents : échec de chargement par construction).
  Vert, sans couverture, `--maxWorkers=1` : `tsc --noEmit` 0 erreur ; `npm run lint` 0 ; migrations + `migrator` + `prudentReview` + `backupMigrationsFixture` + `identity` 34 fichiers, 294 tests (1 ignoré, 1 attente de version de `identity.test.ts` passée à 26) ; `tests/unit/sync/recup0311`, `equip0302`, `i0`, `src/domain/{nutrition,sync,exportImport}`, `src/features/{nutrition,onboarding}`, `src/platform/backup`, `src/i18n`, `BodyScreen` : 189 fichiers, 1 912 tests, 2 échecs corrigés (`effectiveGoal.test.ts`, test réécrit ; `NutritionScreen` PROG-01, délai sous charge, vert seul puis dans son fichier : 98 tests verts avec `service.test.ts`) ; `service.test.ts` 59 verts ; `npm run test:bundle` 212 verts sur 213, plafond inchangé, seul échec attendu « `pdf.min.mjs` absent du manifeste » (jonction, passe en CI). Rust non lancé (règle du poste) : version, déclencheurs de référence (120), fixture régénérée par son script, à confirmer par la CI. Aucun e2e.
  Tests réécrits dans le commit vert, dits : `Strategy0299.test.tsx` (le rythme est au profil, plus dans `nutrition.prefs`, D-691 remplacé par D-966),
  `service.test.ts` (version 3 → 4, annoncé par D-345), attentes de version 26 et de 72 déclencheurs (`0004`, `0009`, `0012`, `triggers.test`,
  `0025`, `equipmentVest.test`). Aucun test désactivé ni allongé.
- **code-reviewer** (passe à froid sur le diff, `git diff origin/main`) — approuvé, avec une réserve consignée : la relecture de `sync-icloud` reste à faire (périmètre ci-dessus). Points relus : (1) la reprise ne s'exécute qu'avec un objectif de perte ou de prise au profil et ne touche jamais `nutrition.prefs` ; (2) le dépôt efface le rythme au changement d'objectif, sauf rythme donné avec lui ; (3) un échec d'écriture en Stratégie rend la valeur gardée (C-104) ; (4) aucun texte en dur ajouté (le libellé de conflit est dans `fr.syncField.ts`) ; (5) CHANGELOG : ligne CP-16 présente.

## Choix et limites (D-966 à D-969)

- Stockage : `profile.goal_rate_kg` (D-966). Conflit à la reprise : valeur déjà au profil l'emporte, sinon dernière écriture par hlc (D-967).
- Limite : changement d'objectif sur un appareil pendant que l'autre règle l'ancien rythme avant synchro : rythme valide mais éventuellement de
  l'ancienne sorte ; visible dans Stratégie.
- Export (relecture) : le rythme est exporté (schéma 26, clé facultative `goal_rate_kg`) ; une archive plus ancienne, sans la clé, ne l'efface jamais (restauration et fusion gardent la valeur actuelle et ne publient rien pour ce champ). La limite « une restauration remet 0,25 » n'existe plus.
- Les deux appareils doivent être mis à jour le même jour : un appareil au schéma 25 suit 0,25 jusque-là (D-968).

## Constat d'Ali proposé (à ajouter par toi dans `docs/constats-ali.md`, section 0.31.2)

- Après la mise à jour du PC et de l'iPhone : « Stratégie › Rythme affiche la même valeur sur les deux appareils ; changer le rythme sur l'un le
  change sur l'autre après la synchro. » ; « Récupération : les scores des 30 derniers jours peuvent avoir changé une fois (valeurs de baseline
  écartées) ; ensuite plus rien ne bouge. »

## Passe code-reviewer (relecture de code, PR #288)

Changements demandés, tous traités dans de nouveaux commits (la branche n'est jamais rebasée) :
1. **Restauration d'archive** : `upsert` écrivait toutes les colonnes du catalogue, donc une restauration mettait `goal_rate_kg` à nul et le publiait. Corrigé : `ExportProfile.goalRateKg` (facultatif), export, lecture (clé facultative, bornée ]0, 1] par la validation du profil) et upsert ; une archive sans la clé garde le rythme actuel. Tests : `exportImportGoalRate.recup0311.test.ts` (archive 26 avec rythme, archive 25 « Remplacer » et « Fusionner », nul, hors bornes). Rouge `7ed3df8c`.
2. **Accueil** : assertions sur `profile.goal_rate_kg` ajoutées à `onboardingData.test.ts` (prise 0,2 ; perte 0,4 ; maintien après une perte : nul). Ces assertions passaient déjà avec le code (le code existait, les tests manquaient).
3. **Fiche** : SHA corrigés après le rebase (ci-dessus).
4. **Maintien** : `adoptLocalGoalRate` ne pose plus le marqueur pour un profil en maintien ni sans objectif ; seule une perte ou une prise le pose (test rouge puis vert).
5. **Le rythme suit l'objectif à l'import** (relecture de confirmation) : l'upsert de l'import et la fusion (`plan.ts`) gardaient le rythme actuel même quand l'archive changeait l'objectif (perte à 0,6 puis archive en prise : prise à 0,6). Corrigé : le rythme local n'est gardé que si l'objectif final est le même et est une perte ou une prise ; sinon nul ; une archive du schéma 26 qui porte son rythme l'impose avec son objectif. Tests rouges `0b0cf076` (Remplacer et Fusionner, archives 25 et 26, maintien), vert dans le commit suivant.
6. **NULL publié au changement d'objectif** (limite notée par sync-icloud ; première version écartée par le coordinateur) : un changement d'objectif sur un profil sans rythme n'écrivait pas `goal_rate_kg` (le déclencheur ne capture que les changements de valeur). La première correction passait par une valeur transitoire (1 kg par semaine) puis NULL en deux écritures : un arrêt brutal entre les deux l'aurait publiée. **Nouvelle règle, à la source** : le déclencheur `sync_profile_goal_rate_au` de la migration 0026 (non publiée) est `AFTER UPDATE OF goal_rate_kg, goal` et capture `goal_rate_kg` (horloge de champ, base, entrée de file) quand `goal_rate_kg` OU `goal` change, même sans changement de valeur du rythme. Le dépôt du profil fait une seule écriture, sans valeur transitoire ni `try/catch`. Le déclencheur général du profil (0001) ne capture pas cette colonne : pas de double capture (testé : une modification de la taille ne met que `height_cm` en file). Référence Rust (`backup_triggers.rs`), fixture et manifeste régénérés. Tests : migration (capture sur changement de `goal`), dépôt (champs `goal` et `goal_rate_kg` en file, même hlc ; **aucune valeur non nulle jamais écrite** : trace par déclencheur temporaire sur `goal_rate_kg`, rouge `8b752af6`), deux bases (rythme de l'ancienne sorte réglé ailleurs avant la synchro n'y survit pas). Plus de risque résiduel.
