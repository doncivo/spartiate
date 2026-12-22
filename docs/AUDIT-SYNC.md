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
