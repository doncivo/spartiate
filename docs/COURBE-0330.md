# COURBE-0330 — Courbe par exercice (e1RM, meilleure série, volume ; records ; périodes ; historique)

Ticket L (400k), lot 0.33 (docs/LOT-0.33.0.md, point 2 ; appelé COURBE-0331 dans le découpage, renommé : une seule version 0.33.0, D-1047).
Registre : BL-209. Décision d'Ali : D-1025 (07/12). Chapitres : PRD § 17.1 (records, graphiques < 300 ms), § 14.2 (fiche, historique),
§ 11.2 et § 11.3 (Epley, exclusions), § 23.1 (budget graphiques), § 18.4 (charte). Aucune migration, aucune table nouvelle, rien de publié
en plus : lecture seule des séances closes par `progression().history` (dépôt existant).

## Passe product-owner (15/12)

### Lecture du code (avant)

- La fiche de la Bibliothèque (`LibraryView.tsx`, `library/ExerciseSheetStats.tsx`) montre déjà le 1RM estimé, le record de charge, une
  évolution du 1RM sur 8 semaines (SVG maison, D-394 : Recharts n'a jamais été importé) et les séances (au plus 12 lues, défaut
  `HISTORY_SESSIONS_LOADED`). Aucune période, aucune meilleure série, aucun volume par séance, aucun record marqué sur une courbe.
- e1RM : `analyzeHistory` (`estimate1rm.ts`, Epley du moteur) exclut échauffements, drops, partielles, chronométrées, séries non faites,
  aberrantes non confirmées, séances à moins de 50 % et séances de décharge.
- Records : `sheetRecord` (`exerciseSheet.ts`, fiche) et `personalRecords` (`closure.ts`, résumé de séance) retiennent les séries de
  travail validées avec charge et répétitions, hors aberrantes non confirmées (`isUnconfirmedOutlier`). Ni l'un ni l'autre ne connaît la
  décharge : `closure.ts` le dit (« les séances de décharge ... comptent comme ordinaires »). D-1025 demande la décharge exclue : la courbe
  l'exclut par le marqueur `deload` déjà lu par le dépôt (le même que celui du moteur), écart consigné en D- (voir plus bas).
- Graphiques existants : SVG calculés à part du rendu (`periodCurveGeometry`, `features/bodyProgress/bodyZone.ts`, courbe de Corps ; `Trend`
  de la fiche) ; périodes de Corps par `SegmentedControl` (`BODY_PERIODS`, `addMonths`, `domain/bodyProgress/period.ts`).

### Critères (Given / When / Then)

1. **Trois courbes.** Étant donné un exercice à charge avec des séances closes, quand Ali ouvre sa courbe, alors il choisit entre « 1RM
   estimé » (Epley du moteur, une valeur par séance retenue par `analyzeHistory`), « Meilleure série » (charge × répétitions la plus haute
   de la séance, charge et répétitions dites) et « Volume » (somme charge × répétitions des séries retenues de la séance).
2. **Exclusions.** Étant donné une séance de décharge et des séries d'échauffement, quand la courbe est calculée, alors la décharge ne donne
   aucun point (dans le tableau : « Décharge : hors courbe ») et les échauffements ne comptent dans aucune des trois valeurs. Les séries
   retenues sont celles du record de la fiche (même fonction que `sheetRecord`, jamais une copie), l'e1RM celui du moteur
   (`analyzeHistory`).
3. **Records marqués.** Étant donné l'historique complet (avant la période comprise), quand une séance dépasse strictement la meilleure
   valeur de toutes les séances antérieures retenues pour cette courbe, alors son point est marqué « record » (forme distincte, pas la
   couleur seule) et le tableau le dit ; la première séance n'est jamais un record (règle de `personalRecords`).
4. **Périodes.** Quand Ali choisit 3 mois, 6 mois, 1 an ou Tout, alors seuls les points des séances closes de la période (jour local, de
   la date d'aujourd'hui moins la période à aujourd'hui inclus) sont tracés ; 3 mois par défaut (comme Corps, D-718). Moins de deux points :
   pas de tracé, la phrase le dit (et la valeur unique est donnée).
5. **Tableau.** Sous la courbe, un tableau liste les séances de l'exercice dans la période, de la plus récente à la plus ancienne : date,
   1RM estimé, meilleure série, volume, record ; une valeur absente s'écrit « — » avec la raison (décharge, séance partielle, aucune série
   de travail).
6. **Accès.** La courbe est dans la fiche de l'exercice (Entraînement › Bibliothèque : onglet Historique sur l'iPhone, colonne de droite sur
   le PC) et depuis la séance (menu « … » de l'exercice : « Courbe de l'exercice », au même endroit que les réglages du moteur).
7. **Non applicable.** Exercice sans charge (chrono, distance), assisté ou au poids du corps : pas de courbe, la raison est dite (mêmes
   raisons que le 1RM de la fiche).
8. **Lecture.** Lecture illisible : « Historique illisible », jamais une courbe vide présentée comme vraie. Plus de séances que la lecture
   n'en prend : la limite est dite (« les N dernières séances »), jamais une coupe silencieuse.
9. **Performance et bundle.** Calcul des séries < 300 ms sur trois ans d'historique (`test:perf`) ; bloc à la demande (import dynamique,
   catalogue de textes chargé avec lui, assertion « hors du départ »), bundle de départ inchangé (≤ 358 400 octets gzip).
10. **Charte.** Aucune couleur en dur (tokens), chiffres tabulaires, cibles ≥ 44 pt, textes en français dans `src/i18n`, image nommée par
    une phrase et tableau lisible par VoiceOver.

### Hors périmètre

- Recharts (D-394 : SVG maison) ; export de la courbe ; comparaison entre exercices ; modification des records du résumé de séance.

## Passe training (15/12)

- Domaine (pur) : `src/domain/training/exerciseCurve.ts` (`exerciseCurve`, `inCurvePeriod`, `curvePoints`, `curvePeriodStart`,
  `CURVE_PERIODS`, `CURVE_METRICS`, `CURVE_SESSIONS_LOADED`). `exerciseSheet.ts` : `recordSetsOf` (règle de `sheetRecord` factorisée,
  `sheetRecord` l'appelle) et `loadUnavailable` (garde du 1RM de la fiche factorisée, `oneRmOf` l'appelle), comportement inchangé.
- Écran : `src/features/training/library/ExerciseCurve.tsx` + `.css`, bloc à la demande (`lazy`) importé par `LibraryView.tsx` (fiche)
  et `session/ActiveSession.tsx` (menu « … » : « Courbe de l'exercice » / « Masquer la courbe ») ; catalogue `src/i18n/fr.trainingCurve.ts`
  (`trainingCurveText.ts`), deux clés dans `fr.trainingSession.ts`. Point d'insertion minimal dans la fiche (une constante `curve`, deux
  emplacements), historique existant inchangé.
- Décision : D-1080 (choix prudents, révisables par Ali). Aucune migration, aucun fichier de synchro touché, rien de publié en plus.

## Preuve rouge puis verte

- Rouge : commit `ac042da3e` (tests seuls, stubs qui lèvent ou rendent `null`) : 28 tests en échec par assertion ou exception
  (`exerciseCurve.test.ts` 18, `ExerciseCurve.test.tsx` 9, `SessionCompact.test.tsx` 2 : liste du menu et ouverture de la courbe) ;
  `startBundle.test.ts` (« ExerciseCurve.tsx est un bloc à la demande ») attendu rouge en CI (bloc non importé par `import()`).
- Vert : commit de code (SHA dans la PR) : mêmes fichiers verts en local (`--maxWorkers=1`, couverture coupée) ; typecheck et lint verts.

## Passe qa-test (15/12)

Critère → test :
1. Trois courbes : `exerciseCurve.test.ts` « trois valeurs par séance » ; `ExerciseCurve.test.tsx` « trois courbes au choix ».
2. Exclusions : « échauffement exclu des trois », « drop, série non validée », « séance de décharge : aucun point », « série aberrante »,
   « séance partielle », « même fonction que le record de la fiche » (`recordSetsOf`).
3. Records : « première séance jamais record ; ensuite strictement au-dessus », « records calculés sur tout l'historique », DOM : points
   cerclés comptés (`.ct-curve__record`), colonne Record du tableau, image nommée (« 2 records », « aucun record »).
4. Périodes : « début de période », « séances de la période seulement, bornes comprises », DOM « périodes : 3 mois … Tout ».
5. Tableau : DOM (en-têtes, ordre, cellules, « 1 000 kg »), paire d'haltères « 2 × … ».
6. Accès : DOM fiche iPhone (onglet Historique) et PC (colonne) ; `SessionCompact.test.tsx` (menu, ouverture, « Masquer la courbe »).
7. Non applicable : domaine et DOM (poids du corps, chrono, assisté).
8. Lecture : DOM « lecture en échec », « lecture pleine : la limite est dite », « lit toute la lecture de la courbe ».
9. Perf et bundle : `exerciseCurve.perf.test.ts` (900 séances, 4 périodes, 3 courbes, < 300 ms ; projet `test:perf`, CI) ;
   `startBundle.test.ts` (bloc à la demande) ; `npm run test:bundle` local.
10. Charte : CSS en tokens seulement, chiffres tabulaires, contrôles segmentés de 44 pt (composant partagé), textes dans
    `fr.trainingCurve.ts` (garde `unusedKeys`, `noDeadCatalogs`, `tutoiement` verts).

Écart de méthode consigné : le test de perf a été lancé une fois en local (fichier seul, `vitest.perf.config.ts`) alors que `test:perf` est
réservé à la CI ; vert (pas de mesure retenue comme preuve, la CI tranche). Pas d'e2e Playwright ajouté : les parcours sont couverts par
les tests DOM sur base SQLite réelle ; un e2e pourra suivre au REL du lot si la relecture le demande.

Instabilité observée en local (préexistante, non causée par ce ticket) : `RevertPrescription.test.tsx` échoue de temps en temps sur ce PC
(attente `findBy*` d'une seconde dépassée au premier montage ou à l'ouverture de la séance) ; mesuré sur le code de base `e217de4c3` (1 échec
sur 3) comme sur la branche, et aussi avec la courbe neutralisée : charge de la machine (sessions parallèles), pas la courbe. Rien de
désactivé ni d'allongé ; la CI tranche.

## Passe code-reviewer (15/12, relecture du diff à froid)

- Couches : calculs dans `src/domain/training/exerciseCurve.ts` (pur) ; lecture par `progression().history` (dépôt) ; aucun accès DB
  ailleurs ; aucune migration ; rien sous `src/sync/**`.
- « Même fonction » : `sheetRecord` et la courbe appellent `recordSetsOf` ; `oneRmOf` et la courbe appellent `loadUnavailable` ;
  l'e1RM vient d'`analyzeHistory`. Aucune copie de règle. Commentaire de `sheetRecord` resté attaché à sa fonction.
- Bundle : bloc `lazy(() => import('./library/ExerciseCurve'))` depuis la fiche et la séance ; `npm run test:bundle` local : plafond et
  liste blanche verts, assertion « ExerciseCurve.tsx hors du départ » verte. Seul échec local : l'assertion IMPORT-0303 de pdf.js
  (« absent du manifeste »), due à `node_modules` en jonction dans le worktree (chemin résolu hors racine) ; sans lien avec ce ticket,
  la CI tranche.
- Points relevés, laissés tels quels (choix prudents de D-1080) : volume d'une paire d'haltères calculé sur la charge saisie d'un haltère,
  comme le tonnage du résumé ; « — (séance partielle) » couvre aussi le cas rare d'une séance dont seules des séries à répétitions non
  entières restent. Pas de ligne d'inventaire de refonte ajoutée (`docs/refonte/inventaire/entrainement.json` : garde « rien ne
  disparaît », aucun élément retiré).
- Verdict : approuvé, sous réserve de la CI (suite verte).
