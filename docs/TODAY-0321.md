# TODAY-0321 — Aujourd'hui, iPhone et PC (lot 0.32, version 0.32.1, taille L)

Décisions : D-1012 (rien ne disparaît), D-1013 (ⓘ, état vide d'une ligne, listes vides masquées, consignes par plateforme), D-1019, D-1020 (Constance et Pas quittent Aujourd'hui), D-1030 (places des éléments), D-1031 (records, « Cette semaine » et carte État restent sur PC derrière › tant que PROG-0322 et PLUS-0324 ne sont pas livrés). Plan : docs/LOT-0.32.0.md, « LOT 2 — AUJOURD'HUI ». Chapitre : PRD 18. Inventaire : docs/refonte/inventaire/aujourdhui.json (208 éléments).

## Budget
Annoncé L (400k). Un premier agent a consommé 330k à lire le code, puis s'est arrêté ; dépassement admis par le coordinateur jusqu'à 800k au total (arrêt au double). Consigné ici, la session continue.

## Passes
1. Product-owner : la règle d'Ali (aucune fonction, aucun bloc, aucune donnée ne disparaît) prime ; chaque élément de l'inventaire reste accessible à sa `cible`, éventuellement derrière ›, ⓘ ou ⋯. Aucune question de produit bloquante.
2. Agent du module : voir « Réalisation ».
3. QA : le test DOM d'inventaire (`src/features/app/TodayScreen.inventory.test.tsx`), plus les tests adaptés.
4. Revue : voir « Revue ».

## Étape 1 — test rouge
Fichier : `src/features/app/TodayScreen.inventory.test.tsx` (SQLite réelle, 20 scénarios synthétiques, iPhone et PC, chemins par `openPath`, un rendu par scénario, chemins ouverts une seule fois chacun, attente totale bornée à 5 s par scénario pour les éléments absents).

Défauts propres au test, corrigés avant le rouge :
- (a) sonde manquante : `aujourdhui.records.ligne` (aucun texte ni vérification) : sonde ajoutée (ligne de record ou « pas encore de record »).
- (b) durée : `full` dépassait 120 s (4 s d'attente par élément absent, un rendu et une fermeture par élément). Maintenant chaque scénario dure de 1 à 15 s (max 14,6 s) avec `--maxWorkers=1 --testTimeout=30000` ; la durée de 120 s par scénario est retirée.
- (c) « Error: import impossible » (deux fois) : ce n'est pas un module à la demande manquant. C'est le rejet VOULU du test « coquille » (`lazyScreen(() => Promise.reject(new Error('import impossible')))`, qui vérifie le message et « Réessayer » de la frontière d'erreur) : React le relaie en erreur de fenêtre et jsdom l'imprime. Il est désormais intercepté (`preventDefault` sur cet événement seulement) ; plus de bruit.
- (d) autres défauts de scénario, constatés en lisant les échecs (aucun ne tenait à l'écran à venir) : niveau du résumé de récupération `A` au lieu de `C` (la carte « valeurs inhabituelles » exige `C`) ; contributeurs nommés par tonalité (`hrv_up`, `hrv_down`) ; échec durable des prises seedé sans `v` ni `days` (lu comme une perte seule) et posé après le montage ; Constance rendue dans la boucle (démontait l'écran, test à part maintenant) ; bandeaux : `syncTrouble` sans `more` et région sans texte propre ; carte d'accueil masquée par la synchro factice (scénario `nocycle`) ; séance de plus de trois exercices ; jour de macros sans entrée ; case des compléments cherchée parmi toutes les cases (PC : celles des facteurs en tête) ; probe « chargement » relevée avant lecture ; « perimé » PC (texte propre au PC) ; ligne de synchro « À jour » (fausse source d'état) ; bouton de prochaine étape (trois libellés).

Sortie du rouge (commande : `npx vitest run --coverage.enabled=false --maxWorkers=1 --testTimeout=30000 src/features/app/TodayScreen.inventory.test.tsx`) : `Tests 17 failed | 35 passed (52)`, 123 s. Par cause, tout tient à l'écran qui n'existe pas encore :
- 125 chemins introuvables : clés `checkinTitle`, `weightCurveTitle`, `detailsTitle` (todayPc, recovery), `cardDetails`, `cardPlusMeal`, `factorsInfoSubject` absentes (nom « › undefined ») et boutons ⓘ « Récupération », « Sommeil », « Nutrition », « Poids », « Bienvenue », « Profil », « Première pesée », « Relier le PC », « Valeurs inhabituelles : repos conseillé », ⋯ « Séance du jour » absents.
- 7 éléments sans chemin : ordre des blocs (`ordre.iphone`, `ordre.pc`), carte « Check-in du matin » (`suivis.carte`, ×2), état d'échec de la carte Nutrition (`cardLoadFailed`), ligne vide de poids sur iPhone (`poids.absent-iphone`), ligne P / G / L masquée sans entrée (`macros.inconnu`).
- D-1020 : Constance et Pas sont encore sur Aujourd'hui ; D-1013 : « Check-in du matin » absent.
- Verts déjà : garde « chaque élément a une sonde », 8 bandeaux A-09, barre PC, carte appareil, raccourci, tous les éléments déjà à leur place (ex. séance, compléments, notes de gêne).

## Réalisation
Aujourd'hui devient une colonne unique, dans l'ordre : séance du jour, Récupération, Nutrition, Compléments, « Check-in du matin » (ligne › qui s'ouvre), Poids. Rien n'est supprimé : chaque élément est à sa cible (inventaire DOM : 64 tests verts).
- Déplacements (D-1020, D-1030) : Constance et Pas quittent Aujourd'hui (Constance : Progrès › Séances ; Pas : check-in du matin) ; notes du matin, journal de facteurs, carte de gêne (qui venait de Compléments) et objectif de pas sont dans le check-in ; macros et dépense dans Nutrition › « Macros et dépense » ; semaine, records et carte État sur PC dans › « Semaine, records et état » (D-1031, provisoire jusqu'à PROG-0322 et PLUS-0324) ; « Autre séance… » dans le menu ⋯ de la séance du jour.
- D-1013 : explications derrière ⓘ (Récupération, Sommeil, Nutrition, Poids, Bienvenue, pas, valeurs inhabituelles, journal de facteurs), états vides d'une ligne, listes vides masquées, aucune consigne de l'autre plateforme.
- Blocs à la demande (aucun module ajouté au départ, liste blanche inchangée) : TodayPcSide, TodayBlocks (poids, bienvenue), TodayCheckin puis TodayCheckinBody (qui charge à son tour InjuryCheckinCard et TrackingTodayCard dans leurs propres blocs, gardes I6-05 et SUIVIS-029), NutritionTodayDetails.
- Fichiers nouveaux : TodayBlocks, TodayCheckin, TodayCheckinBody, NutritionTodayDetails, RecoverySteps, FactorJournalSection. `DisclosureRow` gagne un `onToggle` optionnel. Route `quick` de la navigation (Ajout rapide).
- Inventaire `aujourdhui.json` : `fichier:ligne` renumérotés par script (.codex-tmp), 6 sources ajoutées, `trendLabel` remplacé par `trendValue` ; 208 éléments, plancher inchangé.

## Tests modifiés
Aucun affaibli ; chaque assertion est conservée à sa nouvelle place (ouverture par `openPath`).
- ErgoToday.test : cadran Recovery en héros devient « score en héros, les Pas ont quitté la carte » (D-1020).
- ErgoToday02.test : semaine, records, macros, état ouverts via › ; colonne unique (séance puis Récupération) ; l'erreur de lecture est dite par la ligne « Lecture impossible : nutrition, semaine et records ».
- TodayScreen.test : poids en une ligne (ⓘ pour l'état vide et l'apprentissage), › Courbe et profil, bouton « + Pesée », carte État dans le détail.
- RecoveryToday.test : trois cases (HRV, FC, Sommeil), Exertion et zone derrière ›, qualité et avis derrière ⓘ, Pas testés sur RecoverySteps.
- RecoveryTrends.test : zone cible derrière › puis ⓘ. RecoveryFactors.test : journal testé sur FactorJournalSection, avertissement derrière ⓘ.
- NutritionRemainingCard.test : type de jour et « partielle » derrière ⓘ Nutrition, « Ouvrir le journal » derrière › « + Repas ».
- TrackingSteps.test : raison de l'absence derrière ⓘ ; l'assertion « — » disparaît (D-1013 : pas de « — » seul, la raison la remplace).
- ErgoP1.test, FixProgramme.screens.test : « Autre séance… » est un menuitem du menu ⋯ ; la ligne « faite » est précédée de son titre.
- TodayScreen.inventory.test (après le commit rouge) : défauts du test seulement (scénarios supplémentaires, graines synthétiques, `inOrderEventually`, types, espaces irréguliers échappés) ; aucune sonde retirée.

## Revue
Passes faites par le même agent. Points relevés : doublon D-1031/D-1032 retiré de decisions.md (consignées dans la PR #316) ; deux gardes du bundle (I6-05, SUIVIS-029) exigeaient un bloc propre : les deux cartes sont rechargées à la demande par le check-in.

## Budget (dépassement consigné)
Annoncé L (400k) ; premier agent 330k ; cette session environ 450k de plus, soit au plus 800k au total (limite du double non atteinte). Une relance de tests mal conçue (tube grep, dossiers entiers) a coûté du temps, pas un blocage de la suite.

## Preuves
- Tests : inventaire DOM 64/64 ; dix fichiers adaptés verts (TrackingSteps et FixProgramme.screens échouent par délai sous `--maxWorkers=2`, verts seuls) ; hardcodedUnits, warmTraining, privacy, prudentReview, docs-paths, inventory.test verts ; typecheck et lint : voir rapport.
- Bundle : départ 184 207 octets gzip bruts (184 220 normalisés), plafond 358 400, marge 174 180 ; `npm run test:bundle` : 212 verts, 1 échec local connu IMPORT-0303 (pdfjs absent du manifeste), non masqué.
- Rouge : 0ba3b8a36
- Vert : de0750d8e

## Corrections de relecture (PR #317)
Rouge : « TODAY-0321 : tests rouges (relecture) » ; vert : commit suivant.
1. Inventaire DOM : la règle `seance.(carte|…)` ne gardait que `carte` (texte « Séance du jour ») ; semaine-cycle, meta, exercices-iphone, cible-series, lancer et saisir-ici sont cherchés par leur propre clé de texte. `recup.chargement` n'avait qu'un `check: () => true` : nouveau scénario `recoveryPending` (la lecture de la récupération ne se termine jamais), la sonde cherche le texte de chargement.
   Preuve du mutant : retrait de `<CycleMarker>` et du bouton Lancer/Saisir ici dans `TodaySessionCard.tsx` → 2 tests rouges (`seance.semaine-cycle`, `seance.lancer` sur iPhone ; `seance.semaine-cycle`, `seance.saisir-ici` sur PC) ; code remis.
2. TrackingSteps : `not.toContain('—')` ajouté (la raison remplace la valeur, aucun « — »).
3. `TrackingTodayCard` (la carte) n'était plus rendue : supprimée, avec la clé `todayTitle`. Pas, notes du matin et échec sont atteignables dans le check-in (`StepsGoalBlock` et `MorningRatings`, rendus par `TodayCheckinBody`). Les tests TrackingSteps, TrackingRatings et TrackingFailure portent maintenant sur `CheckinSuivis` (testKit), les deux mêmes composants dans une région « Check-in du matin ». L'élément d'inventaire `suivis.carte` pointe la ligne « Check-in du matin » (`fr.today#checkinTitle`).
4. `TodayBlocks` : `' · '` remplacé par `SEP` (même valeur : pas de test rouge possible, vérifié par lecture).
5. `MorningRatings` : `aria-describedby` rétabli vers l'échelle (texte masqué `ct-visually-hidden`, car le texte visible est derrière ⓘ).
6. Clés mortes `weightAdd` et `trendLabel` retirées ; « Autre séance… » désactivé pendant `busy` (`disabled` ajouté à `ContextMenuItem` et à `OverflowMenu`) ; « Repas rapides » (même écran que « Repas récents », seul présent à l'inventaire) retiré du menu « + Repas » ; la ligne P / G / L montre « — » pour une macro manquante.
7. Pas de fusion de main (le coordinateur la fera après #316 : docs/reprise.md, docs/decisions-a-prendre.md).

## CI de la PR #317 (run 48071147813) : tests suivis à la nouvelle disposition
Aucune assertion retirée ni affaiblie, aucun délai allongé, aucun skip. Chaque test adapté ouvre d'abord ce que la disposition de D-1013 met derrière ›, ⓘ ou ⋯.
- `ErgoP2.test` : « Ajouter un repas » n'est plus un bouton, c'est le titre de la ligne › « + Repas » ; le test ouvre › puis clique « Rechercher » (même route `journal` + `search`), « Ouvrir le journal » reste vérifié.
- `workoutSync.test` (2 tests FIX-0243) : « Jour de repos » / « Jour d'entraînement » sont derrière ⓘ Nutrition ; le test l'ouvre (le volet reste ouvert quand la carte relit : « sans remontage » tient). Import préalable des dépôts et du volet (premier import à froid > 1 s dans le premier test du fichier).
- `Fix0320b.test` : « tendance » est dite sur la ligne du poids (« … · tendance : en apprentissage ») ; assertion sur « dernière pesée le … · tendance : ».
- `TodaySessionPc.test`, `TodaySessionPreview.test` : « Autre séance… » est un menuitem du menu ⋯ « Séance du jour » ; le test vérifie qu'il n'est plus un bouton en pied puis l'ouvre (comme ErgoP1).
- `TodayWeekday.prog04.test` : repos en une ligne « Repos · Prochaine séance jeudi : Poussée. » (EmptyLine, aucun mot répété, jour retiré du nom de séance, correction demandée par Ali sur la PR #317) ; « Autre séance… » via ⋯.
- `ErgoP1.test` (échec seul, aussi présent sur PROG-0322 : indépendant de ce lot) : le premier test attendait la carte plus d'1 s ; la carte lit d'abord le dépôt des séances, importé à la demande (~0,5 s à froid) avant le cycle, la routine et l'aperçu. Import préalable du dépôt dans `beforeAll` (comme déjà pour l'aperçu), aucun délai allongé. Même import dans `TodaySessionPreview.test`.
- `logConsole.test` : les deux codes de journal nouveaux (`today-checkin`, `today-nutrition-details`) sont déclarés dans `CONSOLE_CODES` (mots de code, jamais de donnée).
- `waitCeilings.test` : un seul plafond de délai nouveau, `inOrderEventually` de `TodayScreen.inventory.test` (`timeout: 4000`, attente de l'arrivée des blocs à la demande avant de juger leur ordre) ; inscrit avec son motif, non allongé. `tests/test-markers.json` réécrit (`--write`) pour ce seul plafond (21 → 22).
- `TodayScreen.inventory.test` (relecture 2) : `seance.semaine-cycle` cherchait `/Semaine[^]*?sur/`, satisfait par « Semaine, records et état » sur PC ; cherché maintenant par `/Semaine \d+ sur \d+/`. Preuve par mutant : retrait de `<CycleMarker>` rouge sur iPhone et sur PC.
- `ContextMenu` / `OverflowMenu` : `disabled` remplacé par `aria-disabled="true"` avec garde dans `onClick` (l'élément garde le focus, Échap ferme encore le menu), style `[aria-disabled='true']` par token ; test unitaire dans `OverflowMenu.test` ; `ErgoP1.test` vérifie `aria-disabled` au lieu de `toBeDisabled`.
- `tests/visual/capture.spec.ts` (« Degrade-apprentissage ») et `tests/e2e/C193-degrades.spec.ts` : le cadran est dans `.ct-recovery__score` (la grille `.ct-recovery__dials` n'existe plus, trois cases dessous) ; l'explication du résumé jamais reçu est derrière ⓘ « Récupération » (le spec l'ouvre puis attend le même texte). Même assertions.
