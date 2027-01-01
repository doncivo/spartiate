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
| SY-1 et SY-3, relecture de 8aba1ea7c | b0281c5c0 | 04d64c671 (SY-1), e813f99b9 (SY-3) | `tests/unit/sync/conflicts/gestureRestore.test.ts`, `src/features/sync/folderRecordInvalid.test.tsx`, `sync_qa_folder.rs`, `sync_fixes.rs` |
| DA-5, UB-6 | 60fff5cb7 | 64b47ea9b | `src/features/settings/exportReread.test.tsx` |

Tests qui figeaient un défaut, réécrits : `y01_4_…_is_treated_as_not_configured` (SY-3, 91b638a43) ; deux textes de
`ExportImportScreen.surv.plusProof.test.tsx` (UB-6, 8a42c4d93). Ce dernier commit charge aussi les libellés avant le test DA-5 (import
à froid) : aucune assertion ni aucun délai modifié.

## Ce qui a été corrigé

- SY-1 : « Rétablir » remet l'élément, ses parents et les lignes supprimés par le même geste (même hlc sur `deleted_at`) ; un parent disparu
  autrement donne `parent-gone`. Supprimer une routine ou un jour n'utilise plus qu'un tampon, un import « Remplacer » un tampon par élément
  (jamais un seul pour tout l'import : accusés et couvertures se comparent par hlc). Entier ou refus : `incomplete` s'il reste une ligne
  supprimée qu'on ne peut rattacher avec certitude (`childDeletion`, `src/domain/sync/conflictRestore.ts`).
- SY-2 : un autre appareil dont l'état est refusé rend la lecture partielle : « Synchro incomplète », jamais « À jour ».
- SY-3 : `folder.json` absent = « non configurée », comme avant. Contenu invalide = `folder-record-invalid` (bandeau « choisis de nouveau le
  même dossier », « Choisir le dossier ») ; `unsafe-folder` garde « choisis-en un autre » ; lecture refusée = `io` (nouvel essai). Le fichier est relu à chaque appel tant qu'il échoue. Choisir un dossier répare un contenu invalide ;
  pendant un échec `io`, le choix est refusé avant toute suppression (`own.json`, registre des oublis, réinitialisation gardés).
- DA-5 : les deux exports sont relus par `parseExportArchive` avant l'enregistrement ; en cas de refus, le type de donnée est nommé, rien
  n'est enregistré et l'échec est inscrit aux Journaux (`export-reread`).
- UB-6 : aides d'export, de fusion et de remplacement : gênes déclarées, verres d'eau, exercices écartés, liens vidéo et fiches des photos.

## Points ouverts

- SY-1 : un élément supprimé par une version antérieure (un tampon par ligne) n'est pas rétabli : refus `incomplete`, dit sur la ligne. Seuil
  d'une heure : une ligne retirée à part moins d'une heure avant son parent, sans autre ligne au même tampon (ou depuis l'autre appareil),
  provoque aussi ce refus, par prudence.
- SY-1, reporté (BL-367) : une ligne retirée à part sur un appareil revient si l'autre appareil, qui ne le savait pas, supprime ensuite son
  parent : ce geste remplace son horloge. Le journal garde les deux suppressions, mais s'en servir demande de distinguer « retirée à part »
  de « tout supprimé des deux côtés ». Cas voisin : élément supprimé entier sur les deux appareils à plus d'une heure d'écart, avec une
  ligne ajoutée sur un seul et jamais synchronisée : cette ligne reste supprimée.
- SY-3 : la liste des codes d'erreur des commandes (ADR 0011 § 11.1) passe de 39 à 40 avec `folder-record-invalid` : code local, jamais
  publié. Ligne de l'ADR à mettre à jour par architect.
- SY-3 : après un contenu invalide, le dossier choisi est traité comme nouveau (`own.json`, registre des oublis et réinitialisation en cours
  supprimés), comme avant ce ticket : l'ancien chemin n'est plus lisible, donc pas comparable.
- DA-5 : coût de la relecture non mesuré sur iPhone (demandé par l'audit) ; à constater par Ali sur un export réel.
- `docs/refonte/inventaire/plus.json` garde les anciens textes dans ses descriptions (relevé daté, aucune identité changée).

## Relecture

- sync-icloud indépendante (D-26) de 8aba1ea7c : **refusée**, deux bloquants SY-1 et le texte de SY-3, corrigés ci-dessus ; points mineurs :
  BL-367 et la question ci-dessous. Nouvelle relecture à faire, puis relecture à froid.
- Périmètre ajouté : `src/db/repositories/sql/exportImportRepository.ts` (tampons de suppression), code et textes de SY-3.

Relectures de a3f7af35c (01/01) : sync-icloud, code approuvé (10 scénarios, import « Remplacer », seuil d'une heure, SY-3) ; relecture à froid,
aucun autre bloquant. Seul bloquant commun : `tests/unit/syncSeparation.test.ts` attendait 39 codes au lieu de 40, corrigé à la fusion de
`main`. Installer PC et iPhone ensemble : un appareil resté en 0.34.6 peut rétablir le parent seul. Suites : BL-367, BL-370.

## Question à Ali (Q-242)

**DA-5 — Une seule ligne refusée bloque-t-elle aussi l'export complet (CSV et JSON) ?** L'export est relu avant d'être enregistré. Si une
ligne ne respecte pas les règles de l'import, les deux boutons refusent aujourd'hui.

- **A (codé)** : les deux exports sont refusés ; le message nomme le type de donnée en cause, rien n'est enregistré.
- **B** : « Exporter mes données » reste refusé ; « Export complet » est enregistré, avec un avertissement : ce fichier ne pourra pas être
  réimporté à cause de ce type de donnée.

Recommandation : **B**. L'export complet sert à lire tes données sans l'app ; le bloquer t'en prive au moment où une donnée pose problème.

Ce que ça change pour toi : avec A, aucun fichier tant que la donnée n'est pas corrigée ; avec B, tu gardes toujours une copie lisible.

Exemple inventé : un lien vidéo contient une espace. A : « type : Lien vidéo », aucun fichier. B : le fichier complet est enregistré avec ses
500 séances, et l'écran dit que le lien vidéo empêche de le réimporter.
