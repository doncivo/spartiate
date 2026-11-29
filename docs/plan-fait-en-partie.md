# Plan des lignes « fait en partie » du registre (D-803)

Rédigé le 2026-11-28, après la publication de la 0.30.4. Compte de `node scripts/release/backlog-count.mjs` ce jour : **96 lignes « fait en partie »**, plus BL-189 « à faire » (rapprochement avec le chiffre de 95 ci-dessous). Chaque ligne est classée une fois (script de travail, vérifié : aucune oubliée, aucune en double). Aucun lot ne démarre avant la validation d'Ali.

Budgets : S ≈ 50 k, M ≈ 150 k, L ≈ 400 k jetons (CLAUDE.md). Durée indicative, CI et relectures comprises : S ≈ 45 min, M ≈ 2 h, L ≈ 5 h.

## Plan du 29/11 (après la 0.31.0, D-913 à D-916)

Compte de `node scripts/release/backlog-count.mjs` sur main (c649a08e) : 0 « à faire », **57 « fait en partie »**, **1 « à trancher par Ali »** (C-136, Q-50), 30 constats d'Ali. Réponses d'Ali du 29/11 : Q-50 C (D-913), Q-51 B (D-914), Q-52 A (D-915). Les 58 lignes sont classées une fois chacune ; le texte « reste » de chaque ligne a été relu en entier.

| Lot | Version | Lignes | Taille | Durée | Contenu |
|---|---|---|---|---|---|
| CLEAN-B (Q-52 A) | 0.31.1 | CLEAN-03, BL-133, BL-003, BL-004, C-132, C-133, BL-042 (7) | L | 5 h | Dépôts hérités et leurs tests supprimés (preuve par fichier), `targetReminders` et `deleteExternalEventsOf` retirés du catalogue de synchro, catalogues i18n hérités et clés mortes, modules sans importeur ; relecture sync-icloud. |
| CI-B | 0.31.1 | BL-163, § 23.1 e (2) | S | 45 min | Scène « en apprentissage J+3 » (résumé de 3 nuits) et relecture des paires du run `visual` ; run vert de la spec de saisie décimale sur iphone-webkit. |
| DATA-B (Q-50 C, Q-51 B) | 0.31.2 | C-136, C-067, C-148, C-150, C-134, BL-189 (6) | M ×2 | 4 h | Export complet compacté, mesure sur 24 mois (ADR 48 Mio seulement si nécessaire) ; Library/WebKit exclu de la sauvegarde iCloud et essai dans docs/constats-ali.md ; `read_summary` sans `task`, fsync du dossier, `immutable` ; code mort de la synchro ; fenêtre d'appairage (couleurs, QR, marqueur) ; trou 1 de BL-189 par avenant de l'architecte. |
| SHELL-B | 0.31.2 | C-085, C-084, C-162, § 22 b, C-141, § 22 a, BL-145, A-004, C-176, BL-136 (10) | M ×2 | 4 h | `tProgression` typé depuis l'émetteur du domaine ; séparateur de milliers ; console de `logDesktopFailure` par codes déclarés ; plugin Speech retiré (compilation iPhone) ; couches des tests ; plafonds e2e sur signal ; recensement des tests qui se recalculent ; e2e des sous-écrans de Réglages. |
| REL | 0.31.1, 0.31.2 | — | S ×2 | 2 h 20 | Version, CHANGELOG, reprise, une compilation iPhone par version, PC et iPhone le même jour. |
| CONSTAT | — | BL-005, C-068, C-074, C-103, C-105, C-120, C-131, C-145, C-146, C-153, C-154, C-155, C-156, C-159, BL-118, BL-126, BL-169, BL-174, BL-184, § 13.3 b, § 18.1 e, § 18.3 a, § 18.6 c, § 19.1 b, § 23.1 c (25) | 0 | Ali | Code livré ; l'essai est dans docs/constats-ali.md ; la ligne passe à « fait » sur le constat, ou revient en lot sur un défaut. C-067 reçoit en plus l'essai de D-914. |
| DÉCISION | — | C-169, § 23.1 b (CP-8), C-194 (CP-1 et Q-55), BL-149 (CP-1 à CP-20), C-179 (Q-53), § 22 d (Q-54), § 19.1 a (Q-55), BL-112 (Q-56 ; constat 0.30.7 aussi) (8) | — | Ali | Rien ne change sans réponse ; la ligne rejoint un lot ou est close. |

Total : 7 + 2 + 6 + 10 + 25 + 8 = 58 lignes. **Temps restant de l'agent : environ 16 h** (≈ 1,15 M jetons : L 400 k, S 50 k, M ×4 600 k, REL 100 k), deux versions, en deux jours de CI (29/11 au soir → 01/12). Temps d'Ali, hors agent : les 25 constats (essais déjà écrits) et les 8 décisions. Les lots d'une même version se développent en parallèle quand ils ne touchent pas les mêmes dossiers ; CLEAN-B passe avant DATA-B (tous deux dans `src/sync`).

### Complément du 29/11 : réponses CP-1 à CP-20 (D-945 à D-965)

BL-149 close (20 réponses consignées). CP-8 B fait en DEC-0311 (PRD § 16.3 amendé ; C-169 et § 23.1 b closes). Les 17 réponses A gardent le comportement actuel (rien à coder ; C-194 n'attend plus CP-1, seulement Q-55). Nouveau lot, placé dans la 0.31.2 pour ne pas retarder la 0.31.1 :

| Lot | Version | Travail | Taille | Durée |
|---|---|---|---|---|
| RECUP-NUTRI-B | 0.31.2 | CP-7 B : rythme de perte ou de prise partagé par synchro, une seule cible sur PC et iPhone (migration, catalogue de synchro, relecture sync-icloud) | M | 2 h |
| RECUP-NUTRI-B | 0.31.2 | CP-16 B : recalcul unique des 30 derniers jours de baseline de récupération après la mise à jour (test rouge puis vert, mention au CHANGELOG : des scores passés peuvent changer) | S | 45 min |

Registre après DEC-0311 : 53 « fait en partie ». Lignes en attente d'une décision d'Ali : 4 (C-179 Q-53, § 22 d Q-54, § 19.1 a et C-194 Q-55, BL-112 Q-56). **Temps restant de l'agent : environ 17 h** (16 h du plan, moins CI-B fait, plus RECUP-NUTRI-B 2 h 45, plus l'ADR 48 Mio de Q-50 C).

### Complément du 29/11 (soir) : Q-53 à Q-56 (D-986 à D-990)

| Lot | Version | Travail | Taille | Durée |
|---|---|---|---|---|
| CI-C | 0.31.2 | Q-53 A (C-179) : baisse du nombre de tests bloquante sauf ligne justifiée ; Q-54 A (§ 22 d) : signature Windows en job distinct, prouvée par le tag v0.31.2 | S ×2 | 1 h 30 |
| MOTEUR-B | 0.31.2 | Q-56 A (BL-112) : distance d'une séance close corrigeable dans l'historique (migration du déclencheur de `distance_m`, relecture sync-icloud) | M | 2 h |

Q-55 B : § 19.1 a et C-194 closes. Plus aucune question ouverte ; les lignes restantes attendent du code (lots ci-dessus et DATA-B partie 2) ou tes constats.

## Rapprochement du compte (95 ou 96)

Compte de `node scripts/release/backlog-count.mjs` sur docs/backlog.md de main, commit par commit (relu le 28/11) :

| Commit de main | Événement | « fait en partie » | « à faire » |
|---|---|---|---|
| 9aeae4ea | v0.30.2 publiée (chiffre des comptes rendus de la 0.30.2 : 95) | 95 | 4 |
| 5b4e3a65 | #255 IMPORT-0303 : BL-126 passe de « à faire » à « fait en partie » (reste le constat H-45) | 96 | 3 |
| e41cf10e | #256 GEST-0303 : BL-169 passe de « à faire » à « fait en partie », § 18.1 c passe de « fait en partie » à « fait » | 96 | 2 |
| 645e8629 | #259, #260 : BL-188 et BL-187 faits, BL-189 ouverte (« à faire ») | 96 | 1 |
| 9b482496 | #262 : ce plan (aucun statut changé) | 96 | 1 |

Le chiffre de 95 est celui de la 0.30.2 ; sur main au 28/11, la commande compte 96 lignes « fait en partie », toutes classées ci-dessous (BL-126 comprise). La phrase de la première version de ce plan, qui attribuait l'écart à BL-169, était fausse : l'écart vient de BL-126. Après les réponses d'Ali (D-811), BL-108, C-190 et § 13.3 a sont closes : 93 lignes « fait en partie » restent.

## Réponses d'Ali du 28/11 (D-808 à D-815)

Q-43 A (D-809), Q-44 A (D-810), Q-45 A (D-811), Q-46 A (D-808 : 20 choix prudents en questions fermées dans docs/choix-prudents-20.md, les autres acceptés, aucun lot bloqué), Q-47 A (D-812 : essai guidé avec une sauvegarde de test sans donnée réelle), Q-48 B (D-813 : pour chaque fichier supprimé, la PR cite le test actuel qui couvre le même comportement), Q-49 A (D-814 : 0.30.5 → 0.31.0 dans l'ordre, sans attendre Ali). Numérotation : D-815.

## Synthèse

| Lot | Module | Lignes | Taille | Contenu |
|---|---|---|---|---|
| CLOS | Lignes périmées à clore (agent seul) | 8 | S | Le reste écrit dans la ligne est déjà fait (C-004, C-006, C-007, C-010, C-030 en SEANCE-0292 ; C-035, C-037 en NUTRI-0292) ou porté par une autre ligne : vérifier le test qui le prouve, passer la ligne à « fait » ou la réécrire. |
| CONSTAT | Constat d'Ali seulement (code livré) | 15 | 0 | Aucun travail d'agent : l'essai est déjà dans docs/constats-ali.md ; la ligne passe à « fait » sur ton constat, ou revient en lot sur un défaut. |
| CI-A | CI | 12 | M | Entitlements en liste blanche, revérification de la signature au publish, e2e WebKit de la saisie, mesures de perf en CI, relecture des paires visuelles du run `visual`. |
| DATA-A | données et synchro (relecture sync-icloud) | 11 | M | Export et effacement, rename idempotent, zeroize des copies de clé, tests d'écrivain et promesses de la synchro. BL-189 (à faire, S) passe en tête de ce lot. |
| SHELL-A | coquille, iOS et qualité | 16 | L | Seize restes courts : traducteurs typés, annonces des lecteurs d'écran, focus, vouvoiement et 12 h, dictée retirée, capabilities, backup.rs, console, setters de test, synchronous=NORMAL, couches des tests. |
| WIN-A | coquille (Windows natif) | 3 | M | Marqueur de démarrage, lecteur réseau et chemins longs, WM_ENDSESSION : code et tests par l'agent, puis un constat d'Ali sur le PC (D-36). |
| SEANCE-A | séance et moteur | 6 | M | Commentaire faux, carte Séance muette en échec, promesses sans catch, axes du graphique, jour relu à minuit dans Entraînement et Nutrition (puis constat), brouillon GPS persistant. |
| NUTRI-A | nutrition et récupération | 8 | M | Focus du journal des facteurs, tests d'écran manquants, notification du check-in nutrition, « go-tos » et assiette en recette (BL-117), sélecteur sans annulation. |
| MOTEUR-A | séance et moteur | 2 | M | Saisie de la distance et métrique « distance » du moteur ; écran d'édition des constantes par exercice. |
| CLEAN-03 | coquille, iOS et qualité (banc legacy) | 8 | L ×2 | 131 fichiers sur le banc legacy (101 tests), méthodes SQL et catalogues hérités, code et clés morts. Taille selon la question Q-48. |
| QUESTION | À trancher par Ali | 7 | — | Questions fermées ci-dessous ; la ligne rejoint un lot ou est close selon ta réponse. |

Total : 96 lignes. Agent seul : 74 lignes (dont un constat d'Ali en fin de lot pour C-074 et WIN-A) ; constat d'Ali seul : 15 ; à trancher : 7.

## Versions proposées

- **0.30.5** : BL-189, CLOS, CI-A, DATA-A (≈ 400 k, une journée).
- **0.30.6** : SHELL-A, WIN-A (≈ 550 k).
- **0.30.7** : SEANCE-A, NUTRI-A, MOTEUR-A (≈ 450 k).
- **0.31.0** : CLEAN-03 (≈ 400 à 800 k selon Q-48), sans changement visible.
- Les lignes « constat » se ferment au fil de tes essais, sans lot. Total ≈ 1,8 à 2,2 M jetons, quatre versions.

## Questions fermées

- **Q-43 (C-084, vocabulaire)** — A (recommandé) : un seul mot par notion, celui de l'Entraînement (« Ischio-jambiers » remplace « Ischios » dans Progrès ; « Variée » et « décharge » gardés), nombres avec séparateur de milliers ; B : tu choisis d'autres mots (liste à me donner).
- **Q-44 (C-188, PRD contradictoire)** — A (recommandé) : le PRD est corrigé pour décrire ce qui est livré (1 024 / 900 px, Ctrl+K, HealthKit en lecture seule, CI à chaque PR et à chaque push sur main), une D- par point ; B : le code suit le PRD (lot à chiffrer point par point).
- **Q-45 (BL-108, C-190, § 13.3 a : « +30 s » et « Passer » dans la Live Activity)** — A (recommandé) : abandonné, la notification de fin de repos porte déjà ces deux actions (D-599), et les App Intents ne se vérifient pas sans Mac ni App Group ; B : tenté (M, compilation iPhone et ton constat, risque d'échec de signature SideStore).
- **Q-46 (BL-149, choix prudents : 452 relevés)** — A (recommandé) : je te présente seulement les 20 plus lourds, avec recommandation, les autres sont réputés acceptés ; B : tous, par thème, en plusieurs fois ; C : tous acceptés tels quels, BL-149 close.
- **Q-47 (§ 23.1 c, H-18 parité base Wasm / plugin natif)** — A (recommandé) : tu fais un constat (restaurer une sauvegarde de test sur le PC, essai écrit dans docs/constats-ali.md), puis H-18 passe CONFIRMED ; B : H-18 reste UNVERIFIED, la ligne est close en dette acceptée.
- **Q-48 (CLEAN-03, banc legacy de 131 fichiers)** — A : tout migrer sur le schéma Spartiate (L ×2) ; B (recommandé) : supprimer les tests legacy dont le comportement est déjà couvert par les suites Spartiate (preuve par fichier), migrer le reste (L) ; C : laisser sous plafond, ligne close en dette acceptée.
- **Q-49 (ordre)** — A (recommandé) : l'ordre des versions ci-dessus ; B : un autre ordre (à me donner).

## Lignes par lot

### CLOS — Lignes périmées à clore (agent seul)

| Ligne | Reste |
|---|---|
| C-169 | TESTS-FIGES (#172) : 8 séances et changement de salle testés ; restent sans test les règles non implémentées C-004, C-006, C-035, C-037… |
| § 23.1 b | vecteurs ajoutés (TESTS-FIGES #172) ; règles listées non implémentées : C-004, C-006, C-035, C-037, D-364 |
| § 8 I3 | C-001 corrigé (FIX-ASSIST #157) ; reste C-007 (grille de barre sans contrôle des disques montables, loadGrid.ts inchangé) |
| § 13.8 a | C-002 corrigé (FIX-ASSIST #157) ; reste C-030 (échauffement d'un lesté sur le lest seul, warmup.ts inchangé depuis) |
| § 13.8 b | C-003 corrigé (FIX-PROGRAMME, D-350, #167) ; reste C-010 (dégressives et partielles comptées dans l'écart) |
| C-180 | (CONTENT-0293) : empreintes des réponses et licences.md faits ; retrait de l’ancienne source et moteur maison faits (STR-0300, BL-174, D-675) ;… |
| C-192 | COQUILLE-PC, PR #181 ; restent le badge du minuteur dans le titre (BL-118), swipe et appui long tranchés par D-653 (Ali, 26/11, Q-38), livrés en… |
| BL-034 | voir C-129 (SHELL-0294d : réglages de notifications de récupération corrigés ; l'import de récupération journalisait déjà ses rejets) |

### CONSTAT — Constat d'Ali seulement (code livré)

| Ligne | Reste |
|---|---|
| BL-005 | constat d'Ali sur H-42 (UNVERIFIED, D-634), aucune nouvelle copie `state 2.spx` après la mise à jour qui porte D-632 ; fait : cause écrite comme… |
| C-153 | compilation du Swift par `build-ios.yml` et constat sur l'iPhone (D-36 : un contrôle statique ne vaut pas preuve) ; fait : accès précédent refermé… |
| C-154 | compilation du Swift par `build-ios.yml` et constat sur l'iPhone (« Supprimer le téléchargement » de `state.spx`, puis un cycle) ; fait : écriture… |
| C-156 | constat d'Ali (docs/constats-ali.md, 0.29.4) (SHELL-0294b, D-601 : file unique, libellé mis à jour, texte d'état final obligatoire, lastError sous… |
| C-159 | constat d'Ali H-32 (docs/constats-ali.md, 0.29.4) (SHELL-0294b, D-600 : bouclier posé à la désactivation de la scène et dessiné aussitôt ; Vision… |
| § 19.1 b | constat d'Ali H-32 (SHELL-0294b, D-600, C-159) |
| § 13.3 b | constat d'Ali (docs/constats-ali.md, 0.29.4) (SHELL-0294b, D-599 : répartiteur unique des actions, « +30 s » et « Passer » de la notification de… |
| BL-118 | constat d'Ali du titre réel sur Windows (D-36) |
| § 18.1 e | constat d'Ali |
| § 18.3 a | constat d'Ali (libellés de SideStore) |
| BL-126 | constat d'Ali (H-45, docs/constats-ali.md, section 0.30.3) |
| BL-169 | constat d'Ali (docs/constats-ali.md, section 0.30.3) |
| BL-174 | constat d'Ali sur les deux appareils |
| BL-184 | constat d'Ali (H-44, docs/constats-ali.md, section 0.30.2) |
| C-103 | champ heure en 12 h sur l’iPhone, à constater (D-670, Ali, 26/11, Q-24 : deux champs H et M en 24 h si le 12 h est constaté) |

### CI-A — CI

| Ligne | Reste |
|---|---|
| C-160 | codesign sans // true (CI-PUB #169, build-ios.yml:174) ; apply-entitlements.mjs en liste noire et check-plist-contract.mjs sans contrôle des valeurs |
| § 19.4 b | contrôles codesign sans « // true » (CI-PUB, build-ios.yml:174, #169) ; entitlements en liste noire (C-160) ; App Groups / iCloud hors compte… |
| C-179 | publish compare le SHA-256 au build (build-windows.yml) sans relancer verify-signature.mjs ; test-counts.mjs toujours informatif |
| § 22 d | actions figées et garde « suite verte » (CI-PUB, D-358, D-359, #169) ; restent signature en job distinct (D-360) et revérification au publish (C-179) |
| § 23.1 e | virgule décimale corrigée et testée en unitaire (FIX-SAISIE-NUTRI, D-344, #168) ; pas d'e2e WebKit de la saisie |
| § 23.1 g | démarrage mesuré (tests/e2e/perf-start.spec.ts) ; graphiques < 300 ms et génération < 1 s non mesurés |
| C-167 | médiane du démarrage à confirmer en CI (SHELL-0294e : « graphiques < 300 ms » gardé par `chartData.perf.test.ts`, génération < 1 s déjà gardée par… |
| BL-137 | médiane de cinq chargements à confirmer sur un run de la CI (jamais lancée ici) (SHELL-0294e, D-615 ; BL-167 fusionnée ici) |
| A-004 | job « Captures app et maquettes » de la CI à constater vert sur `settled` ; deux `waitForTimeout(1500)` d’e2e qui attendent l’absence d’un… |
| BL-161 | relecture de la paire visuelle PC-Entrainement-indisponible-app.png au prochain run `visual` |
| BL-162 | relecture de la paire visuelle au prochain run `visual` (SHELL-0294b, D-603 : bouton d’action sans retour à la ligne) |
| BL-163 | relecture des paires visuelles au prochain run `visual` (SHELL-0294b, D-603 : scènes qui attendent l’état visé) |

### DATA-A — données et synchro (relecture sync-icloud)

| Ligne | Reste |
|---|---|
| C-136 | plafond 24 Mio aligné (import.rs:22, FIX-EXPORT #164, D-335) ; reste la mesure d'une base synthétique de 12 mois |
| § 21.3 a | data.json et manifest.json, plafond 24 Mio (FIX-EXPORT, D-335, #164) ; reste la mesure d'une base synthétique de 12 mois (C-136) |
| C-127 | date du nom de fichier d'export en UTC (domaine) |
| § 21.3 b | horizon de remise à zéro (D-334, #164) et aperçu fusion/remplacement présents ; C-127 fait en partie (SHELL-0294c, D-609) : 2e confirmation et… |
| C-130 | aucune sauvegarde après l'effacement (SHELL-0294d, D-613 : attente de 10 s au plus de `syncNow`, puis rechargement) |
| § 21.4 | liste effacée exacte (FIX-EXPORT, D-336, #164) ; reste C-130 (sauvegarde après effacement ; rechargement si syncNow ne répond pas fait, D-613) |
| C-155 | compilation du Swift par `build-ios.yml` ; `rename` (snapshot_commit, store.rs) n'est pas idempotent : après un fsync en échec suivant un… |
| C-148 | copies de la clé en `String` dans `src-tauri/src/sync/**` (sync-icloud, `zeroize` est déjà une dépendance), code mort (SHELL-0294d, D-612 : texte… |
| BL-122 | un test d’écrivain noté pour epochSwitch et le report M2 (données et synchro) |
| BL-030 | double panne (écriture de l'échec impossible) notée au journal seulement, figée par `bl030Reintegration.test.ts` ; correctif (état en mémoire lu… |
| C-129 | promesses de la synchro et du bandeau de récupération non relues (SHELL-0294d, D-613 : réglages « Sommeil et rappels » corrigés, import de… |

### SHELL-A — coquille, iOS et qualité

| Ligne | Reste |
|---|---|
| C-085 | 2 traducteurs aux paramètres libres, nommés dans `tests/untyped-translators.json` (`tDynamic`, clé calculée de `t()`, voulue ; `tProgression`,… |
| C-106 | nt « Corps sans tendance ni dépense » dans Progrès et fr.capture.ts au départ (coquille) |
| C-120 | annonce par les lecteurs d'écran (le bouton est dans la région `role=status`) |
| C-121 | éléments masqués (hidden, visibility) comptés comme focalisables |
| C-131 | format 12 h, boîtes natives au vouvoiement |
| C-134 | ligne UNVERIFIED ajoutée (capability-matrix.md:64, MATRICE-DOC #171) ; restent exemption pairing.css, palette copiée, QR gardé après échec,… |
| C-141 | OCR utilisé par l'import de programme (D-423) ; dictée sans usage (D-415) mais speech_* encore dans build.rs:41-43 et capabilities/capture-ios.json |
| § 22 a | OCR utilisé par l'import (D-423) ; reste la dictée sans usage (D-415, C-141) ; 'wasm-unsafe-eval' et style-src 'unsafe-inline' retirés (BL-002,… |
| C-149 | descriptions des capabilities à relire une à une (SHELL-0294d, D-613 : descriptions de l'installeur et du paquet corrigées, sans test rouge :… |
| C-150 | secure_delete posé (FIX-CONFID-IOS, D-330) ; restent read_summary qui compte task (backup.rs:714-716), fsync du dossier, immutable |
| C-162 | message brut copié en console (`logDesktopFailure`, appelants à auditer un par un) (SHELL-0294d, D-613 : import du bloc de notification de repos… |
| C-164 | plugins/README.md complété (files, live-activity) ; setGeolocation, setSpeechRecognizer, setSystemSettings toujours exportés sans garde DEV |
| C-194 | imputation et assiette faites (NUTRI #180), blessures (BLESSURES #182), kg seul décidé (LOT-0.29.1) ; restent notification de check-in,… |
| BL-136 | autres sous-écrans de Réglages, projet e2e iphone sans agent utilisateur iPhone (CI) |
| BL-145 | 6 tests en exception motivée (4 de `src/domain/sync` à relire par sync-icloud, `src/i18n/plural.test.ts`, `src/platform/signing/signing.test.ts`)… |
| § 22 b | valeurs corporelles masquées TS et Rust (FIX-CONFID-IOS, D-331, #163) ; C-123 fait (D-612, capture posée avant le journal, message libre non gardé) |

### WIN-A — coquille (Windows natif)

| Ligne | Reste |
|---|---|
| C-143 | marqueur définitif écrit sans vérifier le jeton (`confirm` au point `Swapped`, sans test rouge simple) (SHELL-0294d, D-612 : marqueur illisible… |
| C-145 | lecteur réseau, temporaire au-delà de 255 caractères, repli JSON avant plafond (non commencé en SHELL-0294d : GetDriveTypeW et chemins longs à… |
| C-146 | WM_ENDSESSION (fermeture de session Windows) non traité, crochet de fenêtre natif à éprouver sur Windows (SHELL-0294b, D-601 : date de fin de la… |

### SEANCE-A — séance et moteur

| Ligne | Reste |
|---|---|
| C-009 | Seuil 50 % conservé par Ali (D-318 (4)) ; reste le commentaire faux config.ts:116 « le PRD ne fixe pas le seuil, à confirmer par Ali » |
| C-075 | carte Séance muette en échec (module séance) |
| C-079 | ActiveSession.tsx:479 reload avec catch ; :675 `void reload()` sans catch ; StartSession, RoutinesView, LibraryView, EquipmentView non revus |
| § 14.2 a | Recharts abandonné (D-394, SVG) ; le graphique de la fiche reste décoratif (ExerciseSheetStats.tsx:52 aria-hidden, sans axes) |
| C-074 | écrans Entraînement et Nutrition (leur propre jour), constat d'Ali à minuit |
| C-067 | Confirmation d'abandon faite (FIX-COQUILLE, PR #170) ; reste le brouillon persistant du suivi GPS (mémoire React seule, D-222) |

### NUTRI-A — nutrition et récupération

| Ligne | Reste |
|---|---|
| C-068 | Séance faite (FIX-COQUILLE, PR #170) ; reste le focus du journal des facteurs : RecoveryToday.tsx:318 clé avec hlc qui remonte la carte |
| § 18.6 c | focus après Entrée en séance fait (D-356, #170) ; C-121 (en partie) et C-122 faits (SHELL-0294c, D-606) ; reste le focus du journal des facteurs… |
| BL-101 | test d’écran de la case « Accepter » du check-in ; cible comparée exposée par weeklyBalance (NUTRI-0291) |
| BL-105 | garde avant `readPrefs` de `SupplementsView.tsx` sans cas (SHELL-0294e : valeurs exactes de la dépense lissée, déterminisme sans horloge) |
| § 19.1 a | rappel de check-in des gênes livré (BLESSURES-b, injuryNotifications.ts, #182) ; notification du check-in nutrition absente |
| § 15.3 a | récents et favoris livrés (REPAS-029a, D-424, D-425, #188) ; « go-tos » restent (BL-117) |
| § 15.3 b | assiette livrée (NUTRI-c, D-396, #180) ; enregistrement en recette, grammes, heure, conservation restent (BL-117) |
| C-105 | sélecteur sans cancel ; silhouette et date de la photo gardées (D-671, Ali, 26/11, Q-25 A) |

### MOTEUR-A — séance et moteur

| Ligne | Reste |
|---|---|
| BL-112 | saisie de la distance à l’écran et la métrique « distance » du moteur (coquille, iOS et qualité) |
| § 11 | l’écran d’édition des surcharges et leur passage au moteur (coquille, iOS et qualité) |

### CLEAN-03 — coquille, iOS et qualité (banc legacy)

| Ligne | Reste |
|---|---|
| CLEAN-03 | 131 fichiers sur le banc legacy, dont 101 tests (BL-133, D-655, plafond gardé par `tests/unit/cleanup/legacySyncInventory.test.ts`) ; 84 migrés… |
| BL-133 | 131 fichiers sur le banc legacy (101 tests, 30 supports ; plafond D-655), raisons dans docs/TECH-0291-BL133.md et docs/TECH-0298.md (textes longs,… |
| BL-003 | `targetReminders` et `deleteExternalEventsOf`, appelés par le moteur (`src/sync/purge.ts`, `snapshot.ts`) selon les règles du catalogue injecté, à… |
| BL-004 | catalogues hérités encore importés par fr.ts (clés multilignes, purge avec le banc legacy, BL-003) ; 163 clés mortes retirées (SYNC-0291, PR #200) |
| BL-042 | 28 modules sans importeur hors tests (`CircleTasks` hérité : CLEAN-03 ; kits de test ; `muscleGroupLabel.ts` à brancher), `src/sync` sans… |
| C-132 | 163 clés retirées (FIX-COQUILLE, PR #170) ; restent les autres clés mortes de fr.ts et fr.capture/fr.scan/fr.routines/fr.notifications au départ |
| C-133 | platform/ocr désormais utilisé (IMPORT-029, PhotoReader.tsx) ; restent csvImport, taskRules, taskTrash, quietHours, eventReminders… sans import de… |
| C-176 | tests qui se recalculent avec le code, non recensés un à un ; BL-100 et BL-105 faits (SHELL-0294e, docs/SHELL-0294e.md) |

### QUESTION — À trancher par Ali

| Ligne | Reste |
|---|---|
| C-084 | vocabulaire à arrêter avec Ali (Variée, décharge, Ischios) et nombres sans séparateur (SHELL-0294e, D-617 : pluriel selon la langue, « 0 groupe ») |
| C-188 | Recovery Split réglé par D-318 (4), couverture par D-363 ; restent 1 024/900 px, Ctrl+K, HealthKit lecture seule, CI à chaque push |
| BL-108 | boutons « +30 s » et « Passer » dans la Live Activity (App Intents compilés dans l'app et l'extension, sans App Group, invérifiables sans Mac,… |
| C-190 | SESS-01, PR #177 ; restent Live Activity +30 s et Passer (BL-108) et pause de séance (BL-110) |
| § 13.3 a | exercice suivant et sa charge dans la Live Activity (D-382, #177) ; boutons « +30 s » et « Passer » restent (BL-108) |
| BL-149 | recommandation et conséquences rédigées décision par décision pour les « à trancher », tri par mots-clés à revoir par Ali ; fait : relevé par… |
| § 23.1 c | CI verte de la PR, restauration sur un scénario commun, smoke Windows, puis promotion de H-18 par Ali ; fait : tests Rust du plugin natif et… |
