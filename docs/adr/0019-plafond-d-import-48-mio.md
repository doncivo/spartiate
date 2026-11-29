# ADR 0019 — Plafond d'import des archives d'export relevé à 48 Mio

- Statut : **accepté** (décision d'Ali du 2026-11-29, Q-50 C, D-913 : « compacter d'abord, relever à 48 Mio par un ADR seulement si 24 mois ne tiennent pas, mesure à l'appui »). Auteur : agent settings-export, DATA-0311.
- Date : 2026-11-29
- Ticket : DATA-0311 (lot DATA-B, 0.31.2), registre C-136 et § 21.3 a.
- Complète : D-335 (plafond d'import aligné sur la limite de lecture, export refusé au-delà), D-836 (mesure de 12 mois), D-935 (export compact).

## Contexte

Une archive d'export n'est pas compressée (`zip.ts`, entrées stockées). Son plafond de lecture valait 24 Mio (D-335) : `IMPORT_ZIP_LIMITS.maxBytes` (TypeScript), `MAX_IMPORT_BYTES` (`src-tauri/src/import.rs`), `DEFAULT_PICK_ARCHIVE_MAX_BYTES` (sélecteur de fichiers), gardés alignés par des tests. Au-delà, l'export refuse d'écrire une archive que l'app ne saurait pas réimporter.

Mesures sur la base synthétique de `twelveMonths.perf.test.ts` (valeurs inventées, usage soutenu ; CI, job « Performance et bundle »).

| Export | Avant DATA-0311, 12 mois (DATA-0305) | Après DATA-0311, 12 mois | Après DATA-0311, 24 mois |
|---|---|---|---|
| habituel | 13,49 Mio | 11,64 Mio | 23,29 Mio |
| complet | 22,74 Mio | 19,06 Mio | 38,09 Mio |

La compaction sans perte (configuration du moteur écrite une fois, D-935) a retiré environ 3,7 Mio par an à l'export complet. Il reste, par an d'usage, environ 19 Mio : le complet dépasse 24 Mio vers 15 mois. Un format en colonnes retirerait les clés répétées (estimées à 4,3 Mio par an) mais ne suffirait pas non plus à tenir 24 mois (D-936).

## Décision

1. Le plafond de lecture d'une archive passe de 24 Mio à **48 Mio**, partout où il vit : `IMPORT_ZIP_LIMITS.maxBytes`, `MAX_IMPORT_BYTES` (Rust), `DEFAULT_PICK_ARCHIVE_MAX_BYTES`, message `exportNotReimportable`. Les tests d'alignement TypeScript / Rust restent la garde.
2. L'export complet de 24 mois (38,09 Mio) tient avec 21 % de marge. Garde de format dans `twelveMonths.perf.test.ts` : le test de performance rougit si l'export complet de 24 mois dépasse 42 Mio (87,5 % du plafond).
3. Restent inchangés : plafond d'export de 64 Mio (`MAX_EXPORT_BYTES`), limite de 64 fichiers par archive, refus d'une archive au-delà du plafond (export comme import, rien n'est écrit).
4. La restauration de `engine_configs` à l'import est bornée à part (64 Kio par entrée et par prescription restaurée, 128 Mio de texte restauré au total, D-939) : le plafond de l'archive ne borne pas ce que des références répétées peuvent produire.

## Alternatives écartées

- Zip compressé (deflate) : réduirait l'archive d'un facteur 5 à 8 et repousserait le problème de plusieurs années, mais ajoute un décompresseur synchrone ou asynchrone au chemin d'import (`readZip` est synchrone, `DecompressionStream` ne l'est pas), des bornes contre les bombes de décompression et casse l'ouverture de `data.json` par tout lecteur de zip naïf. Reste la voie suivante quand 48 Mio ne suffira plus (voir conséquences).
- Plafond à 32 Mio : tient 24 mois (38 > 32 : non) ; écarté.
- Format en colonnes : gain insuffisant, lisibilité perdue (D-936).

## Conséquences

- À 1,59 Mio par mois d'usage soutenu, l'export complet atteint 42 Mio (garde de format) vers 26 mois et 48 Mio vers 30 mois ; l'export habituel, vers 49 mois. Passé ce délai, l'export complet est de nouveau refusé (sans perte, D-335) : le prochain ADR sera le zip compressé.
- **Non mesuré sur l'appareil** : durée et mémoire de l'import d'une archive de plus de 24 Mio sur l'iPhone 16 Pro Max (lecture base64 par Rust, `Uint8Array` et validation dans la WebView, trois copies transitoires de l'ordre de 150 Mio au plus à 48 Mio). Hypothèse H-46 (UNVERIFIED, docs/capability-matrix.md), essai d'Ali avec une sauvegarde de test synthétique (docs/constats-ali.md, « 0.31.2 (données) »), jamais des données réelles. Tant que H-46 n'est pas constatée, aucun CONFIRMED (D-36).
- Aucune migration, aucun changement du format de l'archive ni du hash.
