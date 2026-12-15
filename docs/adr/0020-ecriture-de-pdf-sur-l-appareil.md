# ADR 0020 — Écriture de PDF sur l'appareil : écrivain maison minimal

- Statut : **accepté** (D-1100, rôle architect tenu par l'agent du ticket, PDF-0330 ; D-1028 confie ce choix à architect).
- Date : 2026-12-15
- Ticket : PDF-0330 (BL-211 puis BL-210, lot 0.33.0 ; « PDF-0332 » dans docs/LOT-0.33.0.md, renommé : le lot sort en une seule 0.33.0).
- Complète : ADR 0001 (couches), ADR 0009 (statistiques, export de fichiers : chemins d'enregistrement), D-676 (lecture seule de PDF par
  `pdfjs-dist`, import de programme), D-1028 (bilan mensuel PDF).

## Contexte

Le bilan mensuel (D-1028, BL-210) est un PDF généré sur l'appareil, sans réseau, enregistré là où Ali le choisit (Fichiers sur l'iPhone,
« Enregistrer sous » sur le PC). L'app sait déjà LIRE un PDF (`src/platform/pdf`, `pdfjs-dist` 6.5.438, bloc à la demande) mais n'en
écrit aucun. Les chemins d'enregistrement existent : `saveFile` (`src/features/app/saveFile.ts`) sur la façade `FileService`
(`src/platform/files` : Rust `export_save_file` sur le PC, plugin `ct-files` sur l'iPhone, téléchargement dans le navigateur) ; l'extension
`pdf` est déjà dans `ALLOWED_EXTENSIONS` (`src-tauri/src/export_common.rs`), commune au PC et à l'iPhone.

Le contenu demandé est du texte et des chiffres (poids, mensurations, ratios, Strength Score, adhérence, volume, nutrition, récupération,
records) : aucune image, aucune police embarquée, aucun formulaire. Le texte est en français (accents, guillemets, espaces insécables).

## Options mesurées (le 2026-12-15, `npm view` et `npm pack`, fichiers minifiés du paquet compressés par `gzip -9`)

| Critère | `pdf-lib` 1.17.1 | `jsPDF` 4.2.1 | Écrivain maison |
|---|---|---|---|
| Licence | MIT | MIT | code du dépôt |
| Taille du module (min, gzip) | 523 417 o, **205 996 o** (pako et polices standard inclus) | 343 605 o, **109 040 o** (hors fflate, fast-png, @babel/runtime) | de l'ordre de 3 à 5 Kio gzip (mesuré par `npm run test:bundle`, bloc à la demande) |
| Maintenance | dernière version 2021, paquet modifié en 2022 ; aucun correctif depuis | active (4.2.1, mars 2026) | la nôtre ; format PDF 1.4 figé depuis 2001 |
| Dépendances transitives | 4 (`pako`, `tslib`, `@pdf-lib/standard-fonts`, `@pdf-lib/upng`) | 3 (`fflate`, `fast-png`, `@babel/runtime`) | aucune |
| Code réseau embarqué | aucun appel trouvé | `XMLHttpRequest` (chargement de polices et d'images par URL) : inutilisé ici, mais présent dans le bloc | aucun |
| WKWebView (iPhone) et WebView2 (PC) | JavaScript pur ; non éprouvé dans l'app | JavaScript pur ; non éprouvé dans l'app | JavaScript pur, aucune API au-delà de `TextEncoder` et `Uint8Array` |
| Accents français | polices standard en WinAnsi | polices standard en WinAnsi | polices standard en WinAnsi (même limite) |
| Mise en page (retour à la ligne, pagination) | à écrire nous-mêmes | partielle (`splitTextToSize`) | à écrire (une centaine de lignes) |

Constat : les trois options écrivent le texte de la même façon (polices standard Helvetica de la spécification PDF, encodage WinAnsi) ;
les deux bibliothèques apportent surtout ce dont le bilan n'a pas besoin (polices TrueType embarquées, images, formulaires, modification
de PDF existants). Le dépôt écrit déjà des PDF à la main pour ses fixtures (`tests/fixtures/pdf/generate.ts`, IMPORT-0303), lus sans
erreur par pdf.js ; pdf.js, déjà dans le dépôt, sert de lecteur indépendant pour vérifier ce que l'écrivain produit.

## Décision

1. **Écrivain maison minimal**, sans dépendance nouvelle : `src/platform/pdf/writer.ts` (format de fichier, sans Tauri ni React, à côté de
   la lecture ; n'importe jamais `pdfjs-dist`, la règle eslint de D-676 est inchangée). Aucune ligne dans `docs/licences.md`,
   `package.json` et `package-lock.json` inchangés.
2. Format : PDF 1.4, A4 portrait (595 × 842 points), objets non compressés, table `xref` exacte, `trailer` avec `/Root` et `/Info`
   (`/Producer (Spartiate)` et `/Title` seulement : aucune date de création, aucune donnée personnelle dans les métadonnées, fichier
   déterministe pour un même modèle). Deux polices standard non embarquées : `Helvetica` et `Helvetica-Bold`, `/Encoding /WinAnsiEncoding`.
3. Contenu permis : lignes de texte (taille, gras, couleur grise ou noire), traits et rectangles pleins (barres simples). Rien d'autre :
   ni image, ni JavaScript, ni lien, ni action, ni pièce jointe, ni formulaire, ni chiffrement.
4. Texte : conversion en WinAnsi (Latin-1 et les signes typographiques de la page 1252 : ’ « » – — … œ Œ €) ; espaces insécables
   (U+00A0, U+202F) écrites comme U+00A0 ; tout autre caractère hors WinAnsi devient « ? » (jamais une erreur, jamais un octet invalide) ;
   caractères de contrôle retirés ; `(`, `)` et `\` échappés. Largeurs de Helvetica (métriques AFM standard) pour le retour à la ligne et
   l'alignement à droite ; un caractère sans largeur connue compte pour 0,556 em ; le gras compte 10 % de plus (marge prudente).
5. Pagination automatique : une ligne qui ne tient pas sur la page commence la suivante ; numéro de page en pied (« Page n sur N »,
   texte fourni par l'appelant).
6. Couches : le **modèle** du bilan est assemblé dans `src/domain/review/monthlyReport.ts` (pur, réutilise les calculs existants du
   domaine) ; la **lecture** des données dans `src/features/progress/monthlyReport/` (repositories) ; la **mise en page** (textes de
   `src/i18n`, dates et nombres en français) dans `src/features/progress/monthlyReport/renderPdf.ts` ; l'**octet** dans
   `src/platform/pdf/writer.ts` ; l'**enregistrement** par `saveFile` (chemins existants, nom `spartiate-bilan-AAAA-MM.pdf`, type
   `application/pdf`). Aucune commande Rust, aucune capability, aucun plugin nouveau.
7. Chargement : le générateur entier (lecture, modèle, mise en page, écrivain) est un bloc importé dynamiquement au clic sur
   « Exporter » ; il n'entre jamais dans le départ ni dans le bloc de Progrès › Séances (garde par `tests/bundle/startBundle.test.ts`).

## Alternatives écartées

- `pdf-lib` : 206 Kio gzip pour quelques pages de texte, plus maintenu depuis 2021 (aucun correctif de sécurité possible sans fork).
- `jsPDF` : maintenu, mais 109 Kio gzip hors dépendances, code de chargement par URL embarqué (à neutraliser et à surveiller), trois
  dépendances transitives à suivre en licence et en audit ; rien de ce qu'il ajoute ne sert au bilan.
- Image (canvas) convertie en PDF : texte non sélectionnable ni lisible par un lecteur d'écran, rendu dépendant de la WebView.
- Impression du navigateur (`window.print`) : absente de WKWebView dans Tauri, aucun contrôle du nom ni du dossier.

## Conséquences

- Limite assumée : polices standard non embarquées, donc pas de caractère hors WinAnsi (emoji, alphabet non latin : « ? ») ; le bilan est
  écrit en français avec des noms d'exercice du catalogue, qui sont en Latin-1. Un nom personnalisé exotique serait altéré, jamais refusé.
- Le rendu des polices standard dépend du lecteur (Aperçu, Fichiers d'iOS, Edge, Acrobat substituent une Helvetica ou équivalent) : la
  mise en page garde des marges larges pour absorber l'écart de métriques.
- Évolution : si un jour il faut une image, une police embarquée ou un graphique riche, un nouvel ADR rouvre le choix (jsPDF en premier).
- Tests exigés : écrivain (en-tête `%PDF-1.4`, `xref` exacte, `%%EOF`, échappement, conversion WinAnsi, pagination, déterminisme), relu
  par pdf.js réel (texte extrait identique, aucune erreur de structure) ; modèle du domaine (valeurs inventées) ; PDF du bilan (texte des
  sections, ni `NaN` ni `undefined`) ; bouton, annulation et erreur d'écriture visible ; bloc hors du départ.
- **Non prouvé sur l'appareil** : l'enregistrement du PDF dans Fichiers sur l'iPhone et son ouverture par l'aperçu d'iOS (H-53 proposée, UNVERIFIED,
  docs/capability-matrix.md) ; aucun CONFIRMED sans constat d'Ali (D-36).
