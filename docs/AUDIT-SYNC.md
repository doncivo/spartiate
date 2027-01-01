# AUDIT-SYNC — constats d'audit SY-1, SY-2, SY-3, DA-5, UB-6 (D-1370)

Taille M. Branche `AUDIT-SYNC`, depuis `main` aaf880c1b. Source : audit 0.34 (PR #383). Références : ADR 0005 (écritures tamponnées,
annulation), 0010 (restauration), 0011 § 4.2 et § 4.3 (conflits), § 6.1 (`folder.json`), § 31 (« À jour » interdit sans preuve).

## Périmètre écrit (D-26), avant le code

| Constat | Fichiers | Ce qui change | Ce qui ne change pas |
| --- | --- | --- | --- |
| SY-1 | `src/domain/sync/conflictRestore.ts`, `src/features/sync/syncConflictUseCases.ts`, `src/db/repositories/syncConflictRepository.ts` et `sql/syncConflicts.ts`, `sql/trainingRoutineRepository.ts` | « Rétablir » une suppression remet l'élément, son parent et les lignes supprimés par le même geste ; sinon refus `parent-gone` | fusion par champ, inscription des conflits, format, catalogue |
| SY-2 | `src/sync/engine.ts`, `src/features/sync/syncText.ts` | un appareil dont l'état est refusé (`rollback`) rend la lecture incomplète | anti-rejeu, acceptation des états, curseurs |
| SY-3 | `src-tauri/src/sync/service.rs`, `folder.rs` | un `folder.json` présent mais illisible est une erreur visible, relue au cycle suivant | contenu de `folder.json`, `own.json`, dossier publié |
| DA-5 | `src/features/settings/ExportImportScreen.tsx` | l'export est relu avant d'être enregistré | format de l'archive, règles d'import |
| UB-6 | `src/i18n/fr.exportImport.ts` | les textes nomment toutes les familles | aucune règle |

Invariants intouchables : protocole chiffré, HLC par champ, tombstones, reprise, réinitialisation, oubli. Aucun changement de format ni de
schéma. Une restauration reste une écriture locale ordinaire : un appareil resté en version antérieure la reçoit et l'applique comme
n'importe quelle écriture de champ.

Complément au périmètre, constaté en écrivant le code : DA-5 touche aussi `src/domain/exportImport/archive.ts` (`ArchiveError.table` : le refus
porte la table lue, jamais la valeur ; règles d'import inchangées).

## Preuves rouge puis vert

| Constat | Rouge | Vert | Tests |
| --- | --- | --- | --- |
| SY-1 | 7c446c627, corrigé par 785ad9fff | 3f49d17b7 | `tests/unit/sync/conflicts/cascadeRestore.test.ts` |
| SY-2 | 5f18d090b | 97e9753bc (typage corrigé ensuite, deux identifiants dans `engine.ts`) | `tests/unit/sync/partialRead.test.ts`, `src/features/sync/partialRead.test.tsx` |
| SY-3 | 91b638a43, 4a9c3ffbc (codes typés) | 401715fb3 | `src-tauri/tests/desktop/sync_qa_folder.rs` (`sy_3_*`) |
| DA-5, UB-6 | 60fff5cb7 | 64b47ea9b | `src/features/settings/exportReread.test.tsx` |

Tests qui figeaient un défaut, réécrits : `y01_4_…_is_treated_as_not_configured` (SY-3, 91b638a43) ; deux textes de
`ExportImportScreen.surv.plusProof.test.tsx` (UB-6, 8a42c4d93). Ce dernier commit charge aussi les libellés avant le test DA-5 (import
à froid) : aucune assertion ni aucun délai modifié.

## Ce qui a été corrigé

- SY-1 : « Rétablir » remet l'élément, ses parents et les lignes supprimés par le même geste (même hlc sur `deleted_at`) ; un parent disparu
  autrement donne `parent-gone`. Supprimer une routine ou un jour n'utilise plus qu'un tampon.
- SY-2 : un autre appareil dont l'état est refusé rend la lecture partielle : « Synchro incomplète », jamais « À jour ».
- SY-3 : `folder.json` absent = « non configurée », comme avant. Contenu invalide = `unsafe-folder` (bandeau, « Choisir le dossier ») ; lecture
  refusée = `io` (nouvel essai). Le fichier est relu à chaque appel tant qu'il échoue. Choisir un dossier répare un contenu invalide ;
  pendant un échec `io`, le choix est refusé avant toute suppression (`own.json`, registre des oublis, réinitialisation gardés).
- DA-5 : les deux exports sont relus par `parseExportArchive` avant l'enregistrement ; en cas de refus, le type de donnée est nommé, rien
  n'est enregistré et l'échec est inscrit aux Journaux (`export-reread`).
- UB-6 : aides d'export, de fusion et de remplacement : gênes déclarées, verres d'eau, exercices écartés, liens vidéo et fiches des photos.

## Points ouverts

- SY-1 : une routine supprimée avant cette version porte un tampon par ligne : le geste n'y est pas reconnaissable, seul l'élément (ou un
  refus `parent-gone`) s'applique.
- SY-3 : après un contenu invalide, le dossier choisi est traité comme nouveau (`own.json`, registre des oublis et réinitialisation en cours
  supprimés), comme avant ce ticket : l'ancien chemin n'est plus lisible, donc pas comparable.
- DA-5 : coût de la relecture non mesuré sur iPhone (demandé par l'audit) ; à constater par Ali sur un export réel.
- `docs/refonte/inventaire/plus.json` garde les anciens textes dans ses descriptions (relevé daté, aucune identité changée).

## Relecture

À faire : sync-icloud indépendante (D-26), puis à froid.
