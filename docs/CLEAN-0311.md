# CLEAN-0311 — CLEAN-03 (lot CLEAN-B, 0.31.1, budget L) : dépôts hérités, catalogues de textes, modules sans importeur

Suite de CLEAN-0310 (docs/CLEAN-0310.md), TECH-0291 (docs/TECH-0291-BL133.md) et TECH-0298 (docs/TECH-0298.md). Décision d'Ali D-915 (Q-52 A, 29/11) : supprimer les dépôts hérités de CircleTasks et leurs tests comme code mort, preuve par fichier (aucun importeur de production, typage propre), après avoir retiré du catalogue de synchro ce qui les cite, avec relecture sync-icloud ; plafond du banc legacy abaissé à chaque suppression, jamais relevé. Sources : docs/backlog.md (CLEAN-03, BL-133, BL-003, BL-004, C-132, C-133, BL-042). Chapitre : 9. Décisions : D-917 à D-921. Aucune migration de schéma (aucune table SQL supprimée), valeurs synthétiques.

## Statut

**Livré en partie (rouge puis vert).** Plafond du banc legacy **117 fichiers (96 tests) à 116 (95)**. Retirés : dépôts `goals` et `spaces` de `Repositories` ; modules `taskTrash` et `notificationStatus` ; catalogues de textes `fr.notifications`, `fr.events`, `fr.importCsv` et leurs groupes de `fr`. **Gardés avec raison** : huit dépôts hérités (`tasks`, `projects`, `recurrences`, `routines`, `routineLogs`, `reminders`, `checklists`, `checklistItems`), sur lesquels reposent encore une soixantaine de fichiers qui testent du code vivant (moteur de synchro, purge, report d'époque, reprise, mise à jour). La preuve par fichier « aucun importeur de production » est vraie pour les dépôts (aucun appelant hors construction) mais fausse pour ces fichiers de test, qui ne sont pas du code mort. BL-003 laissé (voir ci-dessous).

## Passe product-owner

1. Étant donné `Repositories`, quand un test lit les clés d'un `DataAccess`, alors `goals` et `spaces` n'y sont plus et la liste des dépôts hérités restants est exactement la liste gardée (`tests/unit/arch/legacyRepositories.test.ts`) ; un dépôt hérité nouveau ou revenu est refusé.
2. Étant donné un journal distant écrit par un appareil plus ancien avec des opérations sur `task`, `reminder`, `goal`, `space`, `project`, `routine_log`, `checklist`, `checklist_item`, `recurrence`, quand le moteur l'applique avec le catalogue de production, alors chaque opération est refusée et journalisée (`apply-rejected`, `unknown-table`) à version égale, ou rangée dans `sync_unknown` quand l'émetteur est plus récent ; jamais d'exception, aucune écriture métier, aucune ligne dans `sync_outbox` (`tests/unit/sync/i0/legacyTablesRemote.test.ts`).
3. Étant donné le plafond de `tests/unit/cleanup/legacySyncInventory.test.ts`, quand un dépôt est retiré avec son test, alors le plafond baisse au nombre réel (116 fichiers, 95 tests) dans le même lot.
4. Étant donné `fr`, quand l'arbre est chargé, alors il ne porte plus `reminders`, `notifications`, `events` ni `importCsv`, et les fichiers `fr.notifications.ts`, `fr.events.ts`, `fr.importCsv.ts` n'existent plus (`src/i18n/legacyCatalogues.test.ts`) ; `tsc --noEmit` reste propre.
5. Étant donné un module sans importeur de production, quand il n'est lu que par ses tests ou par un kit de test remplaçable, alors il est supprimé avec ses tests ; un module importé par du code de production reste.
6. Hors périmètre : migration de schéma, `src/sync/**` et `src/domain/sync/**` (aucun fichier touché), `muscleGroupLabel.ts` (à brancher, non supprimé).

## Passe agent du module (données et synchro)

Outils : `scripts/cleanup/legacySyncInventory.mjs`, `i18nKeys.mjs`, `i18nDrop.mjs` (un groupe à la fois), recherche des importeurs par `grep` sur `src`, `tests`, `scripts`, puis `tsc --noEmit` comme juge.

**Catalogue de synchro.** `SYNC_CATALOGUE` (`src/domain/sync/syncTables.ts`) ne cite déjà aucune table héritée ; `CatalogueRules.companion` et `dropExternalEventsOn` sont vides en production et ne sont remplis que par le catalogue du banc (`tests/fixtures/legacy-schema/catalogue.ts`). `targetReminders` et `deleteExternalEventsOf` ne s'exécutent donc que sur le banc (`src/sync/purge.ts:61` et `:72`, `snapshot.ts:463`) ; les retirer demande de migrer les scénarios de purge et de reprise du banc, qui testent du code vivant. **Gardés** (BL-003). Aucun fichier de `src/sync/**` ni de `src/domain/sync/**` n'est modifié.

Dépôts hérités, utilisation hors de leurs propres tests (recherche de `<entité>` sur les dépôts, dans `src` et `tests`) :

| Entité | Fichiers hors tests propres | Décision |
| --- | --- | --- |
| `goals` | aucun (seulement `taskRepository.test`, clé étrangère) | retiré |
| `spaces` | aucun | retiré |
| `checklists`, `checklistItems` | `tests/unit/sync/epochCarryReplacedParent.test.ts` (parent remplacé) | gardés |
| `routines`, `routineLogs` | `offline`, `purgeNaturalIds` (clé naturelle `routine_log`), `firstLaunch` | gardés |
| `recurrences` | `tests/sim/syncStartup.ts` | gardé |
| `reminders` | 7 fichiers (`concurrentWrites`, `list`, `wholeRowDuringPublish`, `publisherRules`, `purgeKit`, `purgeRules`, `syncStartup`) | gardé |
| `projects` | 9 fichiers (report d'époque, instantané, `firstLaunch`) | gardé |
| `tasks` | 33 fichiers (simulateur, conflits, purge, reprise, mise à jour) | gardé |

Fichiers supprimés ou modifiés :

| Fichier | Décision | Preuve |
| --- | --- | --- |
| `src/db/repositories/goalRepository.ts`, `sql/goalRepository.ts`, `sql/goalRepository.test.ts` | supprimés | aucun importeur de production (`repos.goals` : 0 résultat) ; `tsc` propre |
| `src/db/repositories/spaceRepository.ts`, `sql/spaceRepository.ts`, `sql/spaceRepository.test.ts` | `SpaceRepository` retiré, `ProjectRepository` gardé | `repos.spaces` : 0 résultat hors son test |
| `src/db/repositories/sql/taskRepository.test.ts` | objectif inséré par SQL | mêmes assertions, aucun dépôt `goals` |
| `src/domain/taskTrash.ts`, `taskTrash.test.ts` | supprimés | seul importeur `tests/unit/sync/purgeKit.ts`, qui calcule sa coupure de 30 jours lui-même (même valeur) |
| `src/domain/notificationStatus.ts` | supprimé | seul importeur `notificationLedger.test` ; sa section retirée (`parseNotificationLedger` garde ses tests) |
| `src/i18n/fr.notifications.ts`, `fr.events.ts`, `fr.importCsv.ts`, `fr.ts` | retirés | groupes sans lecteur ; `undo.ts` (`import`) et `conflictText.ts` (4 énumérations de tables non publiées) corrigés |
| `tests/unit/sync/conflicts/texts.test.ts` | assertion `event.kind` retirée | libellé d'une table non publiée ; le mécanisme des libellés d'énumération reste couvert par `task.status` (même fichier) |
| `permissionTexts.test.ts` | cas `allowExplain` (notifications) retiré | texte du catalogue hérité retiré, aucun écran ne le lisait ; `cameraExplain` gardé |
| `unusedKeys.test.ts`, `plural.test.ts`, `noUnusualValuesNotification.test.ts`, `tests/bundle/start-modules.json` | listes mises à jour | fichiers retirés |

Gardés (C-133, BL-042) : `notificationPlan`, `quietHours`, `eventReminders`, `todayList`, `goalRules`, `spaceRules`, `focusSession`, `donePeriod` (importés par du code de production), `sampleData` et `testSetup` (lus par les tests des dépôts gardés), kits de test, `muscleGroupLabel.ts` (à brancher), `src/db/index.ts` (cité par des documents).

## Passe qa-test

Rouge `81d4ccbc`, vert `7a69c795` (puis `48aea5c7`, `af6c34fe`) : `legacyRepositories.test` (3 échecs), plafond 116/95, `legacyCatalogues.test` (échec) ; `legacyTablesRemote.test` est vert dès son premier passage (comportement existant, documenté ici et en D-919).

## Reste

- Huit dépôts hérités et le banc de scénarios qui s'en sert (116 fichiers) : retrait après migration scénario par scénario (parent remplacé, clés naturelles, textes longs, délai de `capsRules`) ; décisions de TECH-0291 toujours à trancher par architect avec Ali.
- BL-003 : `targetReminders` et `deleteExternalEventsOf`, avec le banc ; relecture sync-icloud.
- BL-004 / C-132 : clés mortes restantes de `fr.ts` (`appearance.row`, `appearance.saveError`, `sync.status.thisDevice`, `backup.recoveryFailed`), à vérifier une à une ; `fr.routines` reste lu par `formatRoutine`.
- BL-042 : `muscleGroupLabel.ts` à brancher ; kits de test.

## Constats d'Ali à faire

Aucun (rien de visible dans l'app).

## Relecture

Fichiers de `src/sync/**` et `src/domain/sync/**` touchés : aucun. Fichiers voisins de la synchro touchés : `src/features/sync/conflictText.ts` (quatre énumérations héritées retirées), `tests/unit/sync/purgeKit.ts`, `tests/unit/sync/i0/legacyTablesRemote.test.ts` (nouveau). Relecture sync-icloud : faite (voir plus bas) sur ces trois fichiers.

## Passe code-reviewer et relecture sync-icloud (D-26)

- code-reviewer : CHANGEMENTS DEMANDÉS (SHA de la fiche d'avant le rebase, en-tête de `legacySyncInventory.test.ts` écrasé), corrigés en a5624e83 avec trois suggestions (commentaires de `taskRepository.ts` et `settings.ts`, constante `PURGE_AFTER_MS` du kit de purge) ; fond vérifié : aucun importeur de production des fichiers supprimés, `allowExplain` lu par aucun écran, listes d'exclusion et `start-modules.json` en retrait seulement, plafond 117 → 116.
- sync-icloud : APPROUVÉ. `SYNC_CATALOGUE` ne cite aucune table héritée ; purge, instantané et report d'époque ne dépendent pas des dépôts retirés ; `legacyTablesRemote.test.ts` prouve les deux branches de `src/sync/apply.ts:243-249` (même version : `rejected` et `apply-rejected`/`unknown-table` journalisé ; émetteur plus récent : champs dans `sync_unknown`) ; textes de conflit intacts pour les tables publiées ; 2 995 tests sur 2 996 (un dépassement de délai sous charge, vert seul). Remarques laissées pour le retrait des tables héritées : compléter la liste du test (`event`, `holiday`, `routine_pause`, `focus_session`) et ses assertions du cas récent, retirer `task.status` de `conflictText.ts` avec la table `task`.
- CI verte sur la branche à jour : run du commit 2c42f1a9 (suite complète, bundle compris).
