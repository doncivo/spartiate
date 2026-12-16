# Licences — polices et icônes embarquées (PREP-04)

Toutes ces ressources sont embarquées dans l'app (fichiers locaux inclus dans `dist/` puis
dans le bundle Tauri) : aucune n'est chargée depuis Internet au moment de l'exécution.

## Cinzel

- Rôle : capitales romaines des titres et des grands chiffres (`--ct-font-title`), une seule graisse (600) ; charte § 18.4 du PRD.
- Paquet : [`@fontsource/cinzel`](https://www.npmjs.com/package/@fontsource/cinzel).
- Licence : SIL Open Font License 1.1 (OFL).
- Copyright : The Cinzel Project Authors (github.com/NDISCOVER/Cinzel).
- Fichiers embarqués : `cinzel-latin-600-normal.woff2`, `cinzel-latin-ext-600-normal.woff2` (sous-ensembles latin et latin-ext seulement).
- Texte complet de la licence : `node_modules/@fontsource/cinzel/LICENSE`.
- Le corps de texte utilise la police du système (SF Pro, Segoe UI) : aucune police embarquée pour lui. Fraunces et DM Sans (PREP-04) sont retirées.

## Lucide

- Rôle : icônes au trait des maquettes (`src/ui/Icon.tsx`), importées nommément par
  composant pour permettre le tree-shaking.
- Paquet : [`lucide-react`](https://www.npmjs.com/package/lucide-react).
- Licence : ISC.
- Texte complet de la licence : `node_modules/lucide-react/LICENSE`.

## Rappel OFL

La licence SIL OFL autorise l'intégration et la redistribution des polices avec le
logiciel, à condition de conserver la mention de copyright et le texte de la licence
(ce que fait ce document) et de ne pas vendre les polices seules. CircleTasks ne
redistribue pas les fichiers de police séparément de l'application.

# Licences — dépendances Rust des agendas externes (K-01, ADR 0008)

- `keyring` 3 (coffre système : Gestionnaire d'identification Windows, Trousseau iOS) : MIT OU Apache-2.0.
- `reqwest` 0.13 avec `rustls` (HTTP des agendas, déjà compilé par l'updater) : MIT OU Apache-2.0.
- `url`, `sha2`, `rand`, `base64` (analyse d'URL, PKCE) : MIT OU Apache-2.0.

# Licences — lecture de texte des images (Q-04, PRD sections 7 et 10)

- Windows.Media.Ocr (PC) : API du système (Windows 10 et 11), via la crate `windows` 0.62 (MIT OU Apache-2.0, déjà compilée par Tauri) ; aucune donnée embarquée. Le pack de langue français est installé par l'utilisateur (Paramètres Windows).
- Vision (iPhone) : framework du système, appelé par le plugin Swift `vision` ; aucune donnée embarquée.
- Plus aucun repli embarqué : `tesseract.js`, `tesseract.js-core`, `@tesseract.js-data/fra` et `chrono-node` sont retirés en CLEAN-02 (0.19.1, D-200).

# Licence — Recharts (retiré, BL-116)

- `recharts` et ses dépendances (`victory-vendor`, d3 dont `d3-ease` sous BSD-3-Clause, `@reduxjs/toolkit`, `immer`, `reselect`, `decimal.js-light`) ne sont plus livrés : la dépendance n'était jamais importée (graphiques en SVG, D-394) et a été retirée de `package.json` et du verrou en SHELL-0294e ; l'avis BSD de `d3-ease` a quitté l'écran « Licences » et `public/THIRD-PARTY-NOTICES.txt` en même temps.

# Licences — export de fichiers (H-03)

- Aucun plugin Tauri dialog ni fs côté WebView : « Enregistrer sous » est ouvert et le fichier écrit par Rust. Seule la crate `tauri-plugin-dialog` (MIT OU Apache-2.0, projet Tauri, PC Windows uniquement) sert à ouvrir la boîte depuis Rust ; `tauri-plugin-opener` (déjà présent) affiche le fichier dans le dossier.
- Aucune dépendance pour le PDF ni le PNG (dessin canvas, PDF minimal écrit par `src/domain/pdfDocument.ts`).

# Licences — GPS du cardio (I6-06, D-222)

- `@tauri-apps/plugin-geolocation` 2.5.0 (npm) et `tauri-plugin-geolocation` 2.5.0 (crate, avec son code Swift) : licence **MIT OU Apache-2.0**, projet Tauri (plugin officiel). iPhone seulement ; aucune dépendance transitive nouvelle côté npm (`@tauri-apps/api` déjà présent).

# Licences — dépendances Rust de la synchronisation (Y-08, ADR 0011 section 2)

Ajoutées en dépendances directes **sans nouvelle entrée dans `Cargo.lock`** (déjà compilées par les dépendances existantes ; seule la liste des dépendances du paquet `circletasks` change) :

- `aws-lc-rs` 1.18 (AES-256-GCM par `RandomizedNonceKey`, HKDF-SHA256, SHA-256, aléa système), fonctionnalités `aws-lc-sys` et `alloc` seulement : licence **ISC ET (Apache-2.0 OU ISC)** ; déjà fournisseur de `rustls` (via `reqwest`). Bibliothèque C embarquée `aws-lc-sys` 0.45 : ISC, Apache-2.0, MIT, BSD-3-Clause (fichiers d'origine OpenSSL / BoringSSL), voir le dépôt `aws/aws-lc`.
- `zeroize` 1.9 (effacement des tampons de clé) : MIT OU Apache-2.0 ; déjà tirée par `keyring` et `aws-lc-rs`.
- `security-framework` 3.7, **cible iOS seulement** (clé de synchro au Trousseau avec `kSecAttrAccessibleWhenUnlockedThisDeviceOnly`, non synchronisée) : MIT OU Apache-2.0 ; même version que celle déjà compilée pour iOS par `rustls-platform-verifier` (`cargo tree --target aarch64-apple-ios -i security-framework@3.7.0`).
- `windows` 0.62 : fonctionnalités ajoutées (`Win32_Security`, `Win32_System_IO`, `Win32_Storage_FileSystem`, `Win32_Storage_CloudFilters`, `Win32_UI_Controls`, `Wdk_Foundation`, `Wdk_Storage_FileSystem`), même crate, même licence (MIT OU Apache-2.0).

# Licence — qrcode-generator (Y-06, ADR 0011 section 10.3)

- Paquet : [`qrcode-generator`](https://www.npmjs.com/package/qrcode-generator) **2.0.4** (version exacte), licence **MIT** (copyright Kazuhiko Arase), sans aucune dépendance.
- Usage : dessin du QR code d'association dans la seule fenêtre `pairing` (`src/features/sync/pairing-window/PairingView.tsx`), chargé à la demande ; absent du bundle principal et du bundle `capture` (contrôlé par `npm run test:bundle`, `tests/bundle/pairingBundle.test.ts`).
- Avis de licence : en tête de `node_modules/qrcode-generator/dist/qrcode.d.ts` et de `dist/qrcode.mjs` (le paquet ne fournit pas de fichier `LICENSE` séparé). « QR Code » est une marque déposée de DENSO WAVE INCORPORATED.

# Licence — table Ciqual de l'Anses (I4-02, H-11)

- Donnée : **Table de composition nutritionnelle des aliments Ciqual 2025** (3 484 aliments), publiée par l'Anses (Observatoire des aliments) sur Recherche Data Gouv, **DOI 10.57745/RDMHWY**, version 1.0 du 2025-11-19 (fichiers du 2025-11-03). Licence indiquée par l'entrepôt : **Licence Ouverte Etalab 2.0** (SPDX `etalab-2.0`), qui autorise la réutilisation, y compris commerciale, sous réserve de mentionner la source et la date de la dernière mise à jour.
- Édition retenue : la 2025, car la notice data.gouv.fr de l'édition 2020 indique que la version de Recherche Data Gouv « annule et remplace » celle-ci.
- Fichiers sources (XML, français), téléchargés depuis `https://entrepot.recherche.data.gouv.fr/api/access/datafile/<id>` puis vérifiés par MD5 contre les sommes publiées par l'entrepôt (le générateur refuse toute autre somme) :
  - `alim_2025_11_03.xml` (id 666252) : `8e1171d63cee4b6010cfce25dd29243d`
  - `alim_grp_2025_11_03.xml` (id 666250) : `c31aeea90349c3aab86f98ef5f4f10da`
  - `compo_2025_11_03.xml` (id 666249, 69 Mo) : `2da725585946434df320d8041631998b`
  - `const_2025_11_03.xml` (id 666246) : `d8f2f25fdacb887bc993a6eeaf80f203`
- Génération : `node scripts/content/build-ciqual.mjs <dossier-des-xml>` écrit `content/food/ciqual.json` (déterministe, un aliment par ligne) ; `node scripts/content/build-ciqual.mjs --check` le valide. Les XML ne sont pas versionnés.
- Contenu retenu par aliment : code, nom français, groupe, énergie (kcal, constituant 328, règlement UE 1169/2011), protéines (25003, N x 6,25), lipides (40000), glucides (31000), fibres (34100), pour 100 g. Une valeur absente (« - ») ou « < x » devient `null` (inconnue) : elle n'est jamais remplacée par zéro ; « traces » compte pour 0 g, pour tous les constituants (D-477, Q-20 B, CONTENT-0293). Le code de groupe 00 (« aliment moyen ») n'a pas de nom dans la table : `group` vaut `null`.
- Décomptes à la génération (valeurs `null`) : absentes `{kcal 143, protéines 29, lipides 20, glucides 70, fibres 70}` ; « traces » (écrites 0) `{2, 4, 15, 134, 45}` ; « < x » `{0, 0, 166, 8, 130}`.
- Attribution due (affichée sous les résultats Ciqual de la recherche d'aliments depuis NUTRI-0291, PR #201, BL-107) : « Source : Anses, Table de composition nutritionnelle des aliments Ciqual 2025 (Licence Ouverte Etalab 2.0). » Elle est portée par le champ `source.attribution` du fichier.
- Chargement : à la demande (import dynamique), jamais dans le paquet de départ (`src/features/nutrition/catalogue/ciqualCatalogue.ts`).
- **H-11 reste UNVERIFIED** (D-36) : la licence est lue dans les métadonnées de l'entrepôt, aucun constat d'Ali ; pas de CONFIRMED depuis une lecture.

# Licence — Open Food Facts (I4-02 : cache ; I4-05 : recherche en ligne et scan, H-12)

- I4-05 : l'app interroge Open Food Facts (`world.openfoodfacts.org`, API publique sans clé, appel fait par Rust) sur geste d'Ali seulement : « Chercher en ligne », code-barres saisi ou scanné. Seuls un code ou un texte de recherche partent ; aucune donnée personnelle, aucune photo. Les fiches choisies sont enregistrées dans le cache local (90 jours) et restent des données dérivées de la base, sous **ODbL 1.0** ; l'app indique la source à chaque fiche (badge « Open Food Facts », mention « Source : Open Food Facts, contributeurs d'Open Food Facts (licence ODbL) » dans la fiche et la liste). Les contenus des fiches (champs saisis par les contributeurs) relèvent de la Database Contents License 1.0 ; les images (CC BY-SA) ne sont ni récupérées ni affichées. Base : https://world.openfoodfacts.org, licence : https://opendatacommons.org/licenses/odbl/1-0/. **H-12 reste UNVERIFIED** (D-36) : constat d'Ali demandé (check-list de `docs/capability-matrix.md`).

- Données : base **Open Food Facts**, licence **ODbL 1.0** (base de données) ; contenus des fiches sous licence Database Contents License ; images CC BY-SA (non utilisées). Attribution requise : « Open Food Facts, contributeurs d'Open Food Facts, ODbL » avec lien vers `https://world.openfoodfacts.org`.
- I4-02 (historique) : cette étape n'embarquait aucune donnée OFF et n'appelait pas l'API ; l'appel est fait depuis I4-05 (ci-dessus). Elle fournissait seulement le dépôt local validé des produits (`food.source = 'off'`, cache de 90 jours). Les fiches OFF mises en cache restent des données dérivées sous ODbL : l'attribution est affichée avec la provenance « OFF » sur chaque ligne de résultat (I4-05). **H-12 reste UNVERIFIED** (aucun constat d'Ali).

# Licences — médias d'exercice (I6-07, H-9)

- Source retenue : **Everkinetic**, dépôt `https://github.com/everkinetic/data` (organisation « Everkinetic », projet fondé sur everkinetic.com, créé par Greg Priday), commit épinglé `446bb9a3d0c3beb6b84f7c9d77dfc8af707a2ab6` (2022-02-20), consulté le 2026-11-13.
- Licence : **Creative Commons Attribution-ShareAlike 4.0 International** (CC BY-SA 4.0, `https://creativecommons.org/licenses/by-sa/4.0/`), texte complet dans `LICENSE.md` du dépôt, licence déclarée par GitHub `CC-BY-SA-4.0`. wger redistribue les mêmes illustrations avec l'auteur « Everkinetic » sous CC BY-SA.
- Fichiers embarqués : `content/exercises/media/<id-exercice>.png`, copies à l'identique de `dist/png/<n>-tension.png` à l'origine (87 fichiers : aucune retouche) ; les 14 images web de MEDIA-02 et l'image wger de CONTENT-0293 sont au contraire **réduites et passées en gris** (compléments plus bas) ; un fichier par exercice, 87 exercices sur 196 (I6-07 ; 101 depuis MEDIA-02, voir plus bas). Registre de provenance : `content/exercises/media/sources.json` (fichier, exercice, chemin d'origine, taille, SHA-256), produit par `node scripts/content/build-media.mjs` depuis la correspondance relue `scripts/content/media-map.json`, vérifié par `validate-content.mjs`.
- Attribution affichée par l'app sous chaque image (fiche d'exercice) : « Illustration : Everkinetic (Greg Priday et contributeurs), CC BY-SA 4.0, creativecommons.org/licenses/by-sa/4.0 ». Partage à l'identique : les 87 images d'origine ne sont pas modifiées (les images réduites sont signalées comme modifiées sous l'image, voir plus bas) ; le code de Spartiate n'est pas une œuvre adaptée (agrégation).
- Refusées ou non retenues : free-exercise-db (provenance des images non déclarée), wger au lot I6-07 (licence et auteur à vérifier image par image : une image a été retenue ensuite, voir le complément CONTENT-0293), Wikimedia Commons (fichier par fichier, lot suivant), WorkoutLabs (droits réservés), Darebee (CC BY-NC-ND). Détail : `docs/I6-07.md`.
- Aucun téléchargement par l'app : les images sont dans le paquet, chargées à la demande à l'ouverture d'une fiche. **H-9 reste UNVERIFIED** (D-36) : licence lue sur la page du dépôt, aucun constat d'Ali.

## Complément MEDIA-02 (0.26.0) : images web d'Everkinetic, réduites

- Même dépôt, même commit épinglé (`446bb9a3`), même licence **CC BY-SA 4.0** ; dossier `images-web/` (dossier source du dépôt Everkinetic) (dessins du site everkinetic.com),
  consulté le 2026-11-16. Source déclarée `everkinetic-web` dans `validate-content.mjs` (D-301).
- 14 fichiers embarqués (liste dans `scripts/content/media-map.json`, entrées `source: "everkinetic-web"`) : **réduits** par
  `scripts/content/png-reduce.mjs` (Node seul : niveaux de gris 8 bits, hauteur ≤ 640 px, D-302). Ce sont des œuvres adaptées : elles restent
  sous CC BY-SA 4.0 ; le registre garde l'empreinte et la taille d'origine (`originSha256`, `originBytes`, `transform`).
- Attribution affichée sous ces images : « Illustration : Everkinetic (Greg Priday et contributeurs), CC BY-SA 4.0,
  creativecommons.org/licenses/by-sa/4.0 ; image réduite et passée en niveaux de gris » (modification signalée, CC BY-SA 4.0 § 3(a)(1)(B)).
- wger (API publique, licence lue image par image le 2026-11-16) : **aucune image retenue en MEDIA-02** (D-300 ; une image retenue depuis, voir le complément CONTENT-0293) ; candidates refusées pour licence non
  crédible (rendus d'origine commerciale, filigranes), image marquée générée par IA, source externe sans licence vérifiable ou mauvais
  matériel. Détail : `docs/MEDIA-02.md`. Total du catalogue : 101 exercices sur 196, 4 495 435 octets. **H-9 reste UNVERIFIED** (D-36).

## Complément CONTENT-0293 (0.29.3, BL-010) : une image de wger, auteur par image

- Source déclarée `wger` dans `validate-content.mjs` (source à auteur par image) : API publique `https://wger.de/api/v2/exerciseimage/346/`, licence 2 de wger =
  « Creative Commons Attribution Share Alike 4 » (`https://creativecommons.org/licenses/by-sa/4.0/`), auteur déclaré « utkb », image non générée par IA
  (`is_ai_generated` faux), consultée le 2026-11-25 (requête anonyme, aucune donnée personnelle). Fichier d'origine :
  `https://wger.de/media/exercise-images/458/b7bd9c28-9f1d-4647-bd17-ab6a3adf5770.png` (239 054 octets, SHA-256 au registre).
- Un fichier embarqué : `content/exercises/media/plank.png` (exercice `plank`, « Planche »), **réduit** par `png-reduce.mjs` (gris 8 bits, hauteur ≤ 640 px) : œuvre
  adaptée, sous CC BY-SA 4.0. L'auteur est consigné par image (`media.author` dans `exercises.json`, `author` au registre ; le validateur exige les deux et leur égalité).
- Attribution affichée sous l'image : « Illustration : utkb (wger.de), CC BY-SA 4.0, creativecommons.org/licenses/by-sa/4.0 ; image réduite et passée en niveaux de gris ».
  Le pictogramme de la planche est retiré (la photo est prioritaire). Total du catalogue : 102 exercices sur 196. **H-9 reste UNVERIFIED** (D-36).

# Licences — programmes connus (PROG-0340, BL-221, D-1049)

- Fichiers : `content/programs/wendler-531-bbb-4j.json`, `gzclp-4j.json`, `nsuns-5j.json`, `ppl-reddit-6j.json`, `phul-4j.json`, `stronglifts-5x5.json`.
  Contenu écrit dans le dépôt : structure des séances, séries, répétitions et pourcentages des méthodes publiées, exercices de notre bibliothèque ;
  aucun texte, tableur, image ni logo tiers recopié.
- Méthodes reprises (structure et règles, non protégées en elles-mêmes) ; les noms sont cités pour identifier la méthode, sans affiliation :
  5/3/1 et « Boring But Big » (Jim Wendler, *5/3/1*, 2009) ; GZCLP (méthode GZCL de Cody Lefever, adaptation linéaire publiée en 2016) ;
  nSuns 5/3/1 LP (feuille publiée par l'utilisateur Reddit « nSuns », 2016) ; PPL de Reddit (programme publié par l'utilisateur Reddit
  « Metallicadpa », 2016) ; PHUL (Brandon Campbell, « Power Hypertrophy Upper Lower ») ; StrongLifts 5×5 (Mehdi Hadim, stronglifts.com).
  « 5/3/1 » et « StrongLifts » sont des marques de leurs auteurs.
- Valeurs vérifiées le 15/12 sur les sources publiées citées par URL dans docs/PROG-0340-programmes.md (sources d'origine inaccessibles signalées,
  écarts entre sources listés) ; Ali relit ce document avant toute publication (D-1049, D-1123).

# Licences — Strength Score maison (STR-0300, D-675)

- Aucune donnée tierce : le Strength Score est calculé par un moteur maison (`src/domain/training/strengthScore.ts`) à partir des séances de l'utilisateur, de son poids de corps et de seuils proposés par Claude à partir de nos formules (`src/domain/training/config.ts`, docs/STR-0300-seuils.md ; validés par Ali, Q-42, D-744).
- Fichier embarqué : `content/strength/standards.json` (schéma 2) ne porte que les mouvements de référence, leurs groupes et la charge totale ; aucun chiffre, aucune source, aucune attribution à afficher.
- Les normes tierces embarquées jusqu'à la 0.29.x et leur script de construction sont retirés (D-675, D-679, D-695) ; l'historique reste dans docs/STR-01.md, docs/decisions.md (D-310, D-503) et le CHANGELOG.

# Licences — dépendances npm livrées (FIX-0272, A-003)

Toutes les dépendances de `dependencies` (package.json), version et licence du verrou (package-lock.json). Les outils de développement (`devDependencies`) ne sont pas livrés.

<!-- licences-npm:début (généré par scripts/release/licences-npm.mjs) -->
| Paquet | Version | Licence |
|---|---|---|
| `@fontsource/cinzel` | 5.3.0 | OFL-1.1 |
| `@tauri-apps/api` | 2.12.1 | Apache-2.0 OR MIT |
| `@tauri-apps/plugin-autostart` | 2.7.0 | MIT OR Apache-2.0 |
| `@tauri-apps/plugin-barcode-scanner` | 2.5.1 | MIT OR Apache-2.0 |
| `@tauri-apps/plugin-geolocation` | 2.5.0 | MIT OR Apache-2.0 |
| `@tauri-apps/plugin-opener` | 2.7.0 | MIT OR Apache-2.0 |
| `@tauri-apps/plugin-process` | 2.4.0 | MIT OR Apache-2.0 |
| `@tauri-apps/plugin-sql` | 2.5.0 | MIT OR Apache-2.0 |
| `@tauri-apps/plugin-updater` | 2.13.1 | MIT OR Apache-2.0 |
| `lucide-react` | 1.49.0 | ISC |
| `pdfjs-dist` | 6.5.438 | Apache-2.0 |
| `qrcode-generator` | 2.0.4 | MIT |
| `react` | 18.3.1 | MIT |
| `react-dom` | 18.3.1 | MIT |
| `zustand` | 5.0.15 | MIT |
<!-- licences-npm:fin -->

# Licences — pictogrammes des exercices sans photo (MEDIA-03, D-413)

- Fichiers embarqués : `content/exercises/pictograms/<id-exercice>.svg` (95 pour 95 exercices sans photo), **dessinés pour le projet** : aucune image copiée ni adaptée d'une source tierce. Générés par `node scripts/content/build-pictograms.mjs` depuis `scripts/content/pictograms/specs.mjs` (angles d'articulations, gabarit unique `skeleton.mjs`).
- Licence : œuvre originale du projet Spartiate, mêmes conditions que le code du projet ; aucune attribution tierce exigée. Aucune donnée personnelle.
- Affichage : mention discrète « pictogramme » sous le dessin ; une photo sous licence (Everkinetic, plus haut) reste prioritaire et le validateur refuse un pictogramme pour un exercice qui a une photo.
- Contrôle : `validate-content.mjs` (plafond 6 144 octets, aucun script, `on*`, lien, adresse externe, `foreignObject`, feuille de style, couleur en dur).

# Licence — lecture du texte des PDF (IMPORT-0303, D-676)

- Rôle : extraction locale du texte d'un PDF dans l'import de programme (`src/platform/pdf/index.ts`, seul point d'import), chargée à la demande ; aucun appel réseau.
- Paquet : [`pdfjs-dist`](https://www.npmjs.com/package/pdfjs-dist) **6.5.438** (version exacte), projet PDF.js de Mozilla.
- Licence : **Apache-2.0** ; texte complet : `node_modules/pdfjs-dist/LICENSE`, repris dans `public/THIRD-PARTY-NOTICES.txt`. Le paquet ne contient aucun fichier NOTICE.
- Fichiers embarqués (dans `dist/assets`, hors du bundle de départ) : `legacy/build/pdf.min.mjs` (bloc à la demande `pdf.min-*.js`) et `legacy/build/pdf.worker.min.mjs` (worker `pdf.worker.min-*.mjs`). Aucun CMap, police standard, profil ICC ni module wasm du paquet n'est embarqué ni chargé.
- Dépendance facultative `@napi-rs/canvas` (MIT, binaires Node par plateforme) : installée pour les tests sous Node seulement, jamais dans `dist/`.
- Aucun crate cargo ajouté.
