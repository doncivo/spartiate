# DATA-0305b — promesses de la synchro, écrivain noté au changement d'époque, double panne de réintégration (lot DATA-A, 0.30.5)

Budget S à M (sync-icloud, agent du module ; fin du lot DATA-A de `docs/plan-fait-en-partie.md`). Registre : C-129, BL-122, BL-030.
Décisions lues : D-405 (écrivain noté, ADR 0018 M2), D-613 (C-129, première partie), D-628 (BL-030, double panne figée). Proposées : D-846 à
D-848 (choix prudents). Chapitres : 9 (synchro), 18 (états dégradés). Aucune migration ; format sur disque, `sm`, `sv`, catalogue et déclencheurs
inchangés ; aucun texte d'interface ajouté (codes et libellés existants) ; rien de publié en plus.

## Passes

- **product-owner** — Périmètre : relecture des promesses de `src/sync/**`, `src/features/sync/**` et du bandeau de récupération
  (`src/features/app/RecoveryFailure.tsx`, écran « Restauration interrompue » ; cartes de `src/features/recovery/**` relues aussi) ;
  tests d'écrivain du changement d'époque ; état en mémoire de la double panne de réintégration. Hors périmètre : `src/domain/exportImport`,
  `src-tauri/src/sync/{store,crypto,service}.rs` (DATA-0305), Rust en général. Critères :
  1. (C-129) Given l'écran « Restauration interrompue » (conflit), When la mise de côté rejette au lieu de rendre un état, Then l'alerte
     « toujours impossible » s'affiche avec le code `unknown`, plus de bouton « en cours » bloqué, aucun rechargement, le rejet est journalisé
     (nom de l'erreur seulement).
  2. (C-129) Given la ligne « nettoyage en échec » des Détails de la synchro, When la lecture du compteur dans `sync_meta` rejette, Then rien
     n'est affiché à tort et le rejet est journalisé (`dedup-failures-unreadable`, nom de l'erreur seulement).
  3. (C-129) Given toute autre promesse sans `catch` des trois zones, Then elle est relue et soit munie d'un `catch` (1, 2), soit prouvée
     sans rejet possible (tableau ci-dessous).
  4. (BL-122) Given A resté au schéma 18 qui réinitialise la synchro avec un cycle créé sans les colonnes de la 0019, When B (à jour) fusionne
     l'instantané d'ouverture (`epochSwitch.ts`, mode `merge`), Then la partie gardée porte `{ sv: 18, w: A }`, B dit « appareil plus ancien »,
     jamais « reçu non appliqué ».
  5. (BL-122, M2 par un vrai report) Given B qui garde déjà la création de A `{ sv: 18, w: A }`, When C restaure une sauvegarde et applique
     partout (époque n+1, report d'époque chez B), Then la partie gardée de B note toujours `w: A` et B dit toujours « appareil plus ancien ».
  6. (BL-030) Given la réintégration des champs inconnus en échec au démarrage et l'écriture de l'échec dans `sync_meta` en échec aussi
     (double panne), When la synchro termine un cycle, Then son état porte l'échec (visible dans l'écran de synchro pour la session), rien
     n'est écrit en base ; un démarrage suivant réussi l'efface.
- **sync-icloud (agent du module)** — voir « Conception » et « Relecture des promesses ».
- **qa-test** — Rouge : `dbbf2165` (5 tests en échec : alerte absente et rejet non géré « TypeError: pont » ; journal du compteur absent ;
  `sessionReintegrationFailure` absente, état de la synchro sans l'échec). Les 2 tests BL-122 (`olderWriterEpoch.data0305b.test.ts`) passent
  dès le rouge : **tests de non-régression** (le comportement était correct, ils le figent) ; mutation vérifiée à la main (écrivain de
  `epochSwitch.ts:639` remplacé par un autre appareil : le test du critère 4 échoue ; remis aussitôt). Vert : `e3d0516f`. Suites locales (sans couverture, 28/11) : `src/features/app`, `src/features/sync`, `tests/unit/sync/versions`, `reintegrationIos` : 123 fichiers, 977 tests verts sur 979 ; les 2 autres (`ErgoToday02`, `TodayScreen`, hors périmètre) passent relancés seuls (charge du poste) ; `tsc --noEmit` sans erreur, eslint des 9 fichiers touchés sans avertissement ; `npm run test:bundle` : 211 verts sur 212, plafond et liste blanche verts, le seul échec (`IMPORT-0303`, clé de pdf.js absente du manifeste) vient du chemin de `node_modules` par jonction du worktree, sans lien avec ce diff. Rust non concerné.
- **Corrections après la CI de la PR #271 (run 46199411392) et les relectures** : `bl030Reintegration.test.ts` passe sur le banc Spartiate
  (`selectSimSchema('i0')`, D-655 : plafond du banc legacy de 131 fichiers inchangé) et remet l'état de session à zéro dans son `afterEach`
  (`reintegrateAfterMigration(ok)`, réintégration réussie : variable du module remise à nul), au lieu de l'appel ajouté dans le second test
  après le premier passage vert (la variable du module survivait d'un test à l'autre du même fichier) ; `SyncDetailsDedup.test.tsx` attend
  sur la file du pilote (`settle` de `tests/setup/settle.ts`) au lieu de `vi.waitFor` (interdit par `forgetHygiene.test.ts`) ; ligne vide
  double retirée de `syncUnknown.ts`.
- **Relecture indépendante** : sync-icloud et code approuvées (PR #271).

## Conception

- **BL-030 (D-846)** : `src/db/repositories/sql/syncUnknown.ts` garde l'échec global de `reintegrateUnknownFields` dans une variable de module
  quand son écriture dans `sync_meta` échoue aussi (`sessionReintegrationFailure()`, remise à null au début de chaque réintégration) ;
  `src/sync/service.ts` la lit à défaut de `sync_meta` à la fin de chaque cycle (`parseReintegrationFailure(...) ?? sessionReintegrationFailure()`).
  Aucun module nouveau au départ (`syncUnknown.ts`, `sql/index.ts` et `service.ts` y étaient), liste blanche inchangée  ; bundle de départ 182 896 octets normalisés contre 182 876 sans le correctif (+20, plafond 358 400).
  Limite : l'état ne survit pas au redémarrage (la réintégration est retentée au démarrage suivant, qui le réécrit s'il échoue encore).
  Autres limites (relecture) : si la lecture de `sync_meta` rejette, l'état en mémoire n'est pas lu (le cycle tombe sur `state-unreadable`,
  visible) ; un ancien échec gardé dans `sync_meta` (démarrage précédent) prime sur l'état en mémoire et reste affiché avec son ancien `at`.
- **C-129 (D-847)** : deux `catch` ajoutés (critères 1, 2), journal par `logFailure` (nom d'erreur seulement, jamais une valeur).
- **BL-122 (D-848)** : tests seuls, aucun code de synchro modifié.

## Relecture des promesses (C-129)

| Lieu | Verdict |
|---|---|
| `src/features/app/RecoveryFailure.tsx` (mise de côté) | **corrigé** (critère 1) |
| `src/features/sync/SyncDetailsDedup.tsx` (compteur) | **corrigé** (critère 2) |
| `src/sync/scheduler.ts` (`run`, `waitFor`) | sûr : `syncNow(...).catch(...)`, `waitFor` absorbe ; `syncNow` du service ne rejette jamais (`schedule`, `pump` journalise `action-failed`) |
| `src/sync/service.ts:548` (état durable au démarrage) | sûr : `.catch` journalise et pose `state-unreadable` |
| `src/sync/engine.ts` (bloc du compte rendu) | sûr : rejet journalisé (`epoch-carry-report-read-failed`) |
| `startSync.ts` (`refreshPersisted`, `retryReload`, `enqueue`, textes à la demande, `restoreContext`) | sûr : lectures sous `try`, `reload` journalise, imports munis d'un rejet |
| `syncStore.ts` (`syncNow`, `openRestore`, `chooseRestore`, noms) | sûr : `try`/`catch` ou service sans rejet |
| `CarryReportSheet`, `SyncDetailsCarryReport`, `JoinProgress`, `SyncDetailsPairing`, `SyncSettingsSection`, `SyncDeviceName`, `SyncDetailsScreen`, `RestoreChoiceDialog`, `RestoreMarkerResume`, `SyncDetailsOwnDeletion`, `pairingStatus` | sûr : fonctions appelées munies de leur `catch` (`readMetaResult`, `readView`, `seen`, `renameDevice`, `loadDeviceNames`, `writeRestoreMarker`) ou service sans rejet |
| `IosPairingRow`, `IosPairingScreen` (autorisation caméra, annulation du scan) | sûr : la façade `tauriSync.ts` (`cameraPermission`, `cancelScan`) absorbe ses erreurs |
| `ConflictList`, `keyPresence`, `pairing-window/PairingView`, `SyncDetailsDedup` (avant), `SyncDetailsCarryReport` | sûr : rejet rendu à l'écran (état « échec ») |
| `src/features/recovery/RecoveryToday.tsx`, `RecoveryProgress.tsx` | sûr : rejet rendu (« échec », bouton Réessayer) ; la file des facteurs a son `catch` |
| `src/features/recovery/RecoveryTrends.tsx`, `src/features/settings/RecoveryImportSection.tsx` (états d'import) | hors bandeau : rejet sans journal (carte masquée, état « jamais importé ») ; signalé, non modifié (voir risques) |

## Périmètre du diff (`src/sync`, `src/db/repositories/sql`)

- `src/sync/service.ts` : une lecture de plus à la fin du cycle, sans effet quand `sync_meta` porte l'échec ou qu'il n'y a pas de double
  panne. Preuve : `bl030Reintegration.test.ts`, `failureVisible.test.ts`, `startupHook.test.ts`, `reintegrationIos.test.ts`.
- `src/db/repositories/sql/syncUnknown.ts` : réintégration inchangée ; état en mémoire seulement sur l'échec de l'écriture de l'échec.
- `src/sync/epochSwitch.ts`, format et protocole : non modifiés (tests de non-régression BL-122).

## Risques restants

- `RecoveryTrends` et l'état d'import de `RecoveryImportSection` taisent un rejet de lecture (hors du bandeau, hors des trois zones) : à
  prendre avec la ligne de l'écran concerné si Ali le souhaite.
- Ali : confirmer ou réviser D-846 à D-848 (choix prudents).
