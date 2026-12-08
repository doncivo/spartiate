# NUTRI-0322 — Nutrition en 3 onglets (Journal, Bilan, Plan), lot 0.32.0 « LOT 4 — NUTRITION »

Sources : docs/LOT-0.32.0.md (LOT 4), D-1012, D-1013, D-1020, D-1030, inventaire docs/refonte/inventaire/nutrition.json (536 éléments).
Chapitres : 15 (nutrition), 18 (écrans). Aucune migration, aucune table publiée, rien dans src/sync, src/domain/sync, src-tauri/src/sync.
Hors périmètre respecté : src/features/app/TodayScreen*, src/features/progress/**.
Budget : L, 300 k jetons ; le travail a été repris après deux compactages de l'agent précédent (dépassement consigné : la reprise a
coûté une relecture complète des tests migrés).

## Statut

**Livré :** refonte en 3 onglets (Journal avec « + Ajouter », Bilan avec bandeau « Pourquoi rien ne se calcule », Plan) ; garde DOM
d'inventaire (87 cas, iPhone et PC) verte sans exception `has` pour les clés d'autres modules ; tests existants migrés (liste ci-dessous).
**Reste :** constats iPhone d'Ali (captures `visual` et e2e, exécutés en CI seulement).

## Décisions d'Ali (08/12)

1. Les quatre éléments mal associés de l'inventaire ne sont pas contournés : l'inventaire est corrigé (vrai module), les surcharges `has`
   correspondantes sont retirées du test.
2. Palette de commandes à 6 entrées (au lieu de 3) pour que les anciens raccourcis restent valides : acceptée par Ali le 08/12.

## Inventaire corrigé (clé : ancien module → nouveau module, écran)

Plancher des modules inchangé (aucun élément ajouté ni retiré : seules les clés changent) ; nutrition 536 inchangé.
- cardio#timeLabel → nutrition#timeLabel (Journal : correction, Ajout rapide, quantité ; Recettes : quantité) ; supplements#timeLabel (Compléments, formulaire « Heure {n} »)
- backup#listLabel → recipes#listLabel (Journal, résultats « Recettes enregistrées »)
- injuries#empty → recipes#empty (Plan › Mes recettes) ; supplements#empty (Plan › Gérer les compléments)
- exportImport#modeLabel → recipes#modeLabel (quantité « Quantité en »)
Même défaut, trouvé en retirant les `has` : cardio#edit → nutrition#edit (Corriger) ; cardio#editTitle → nutrition#editTitle ;
cardio#edit → recipes#edit et supplements#edit ; cardio#remove → supplements#remove ; exportImport#previewTitle → nutritionQuick#previewTitle ;
nutrition#emptyHint → recipes#emptyHint et supplements#emptyHint (listes vides des recettes et compléments).

## Tests existants adaptés (ouvrir ⓘ ou › avant d'asserter ; aucune assertion affaiblie, aucun skip, aucun délai allongé)

- NutritionScreen.test : Journée complète ⓘ ; « + Ajouter » (chooseAdd) ; trois sections ; Jours de repos (ligne ›) avant chaque interrupteur,
  « Moyenne de la semaine » après ouverture de la ligne ; « Historique » ouvert avant « Manuelle » ; courbe du poids derrière « Tendance du poids
  sur 28 jours » ; « Objectif du profil : À renseigner, « Maintien » gardé » ; « Niveau d'activité : À renseigner » ; Premier check-in : phrases
  derrière ⓘ « Check-in » ; suspendu : `getAllByText` (la raison est dans le bandeau et dans la carte).
- StrategyErgo03 : Jours de repos (ligne › au lieu d'une région), ordre des titres Objectif, Cible, Jours de repos, Historique, Style (ordre de la
  maquette du lot), objectif manquant, activité « À renseigner ».
- Strategy0292 : Historique ouvert (ligne ›) avant « décidée le 9 novembre ». Strategy0299 : texte « À renseigner, « Prise » gardé ».
- Recipes : préchargement des modules à la demande (beforeAll) ; Mes recettes est une ligne › du Plan.
- OffSearch : « + Ajouter » puis menu ; attribution Open Food Facts et valeurs manquantes derrière ⓘ « Open Food Facts · ODbL » ; « Produits
  ignorés » derrière ⓘ « Résultats en ligne » ; préchargement (recettes, Ciqual) avant les cas.
- NutritionStates : dépassement lu dans le Journal (le chiffre héros n'est plus dans le Bilan).
- Plancher (C-088) : « il reste 300 » (repos) vérifié sur le même calcul (`remainingForDay` sur la cible du type de jour du modèle) ; la
  carte « Aujourd'hui » a quitté le Bilan, le Journal l'affiche (garde d'inventaire).
- DayCompleteness : nuance « Déclarée complète mais sans entrée » derrière ⓘ « Journée complète » ; onglet « Bilan ».
- CheckInErgo02 : résumé derrière › « Détail des semaines » ; borne ± 150 derrière ⓘ « Proposition » ; bandeau du Bilan pour le suspendu.
- CheckInErgo03 : phrase « Actuel » derrière ⓘ « Proposition ».
- Fix0320b : légende de la courbe derrière › « Tendance du poids sur 28 jours ».
- DashboardView.weighIn : message « Pèse-toi » et « Dépense non estimée » dans le bandeau (WhyBanner exporté) ; formule derrière ⓘ « Dépense estimée ».
- SupplementsView : préchargement du module des rappels. QuickMeals : phrase d'aperçu derrière ⓘ « Repas rapides ».
- FavoritesCiqual : « + Ajouter » (déjà migré). ErgoNutrition : chiffre héros sur le Journal seulement (le cas « dashboard » n'a plus de héros).

## Code corrigé pour que rien ne disparaisse

- Objectif du profil manquant : l'ancien choix gardé reste dit (« À renseigner, « Prise » gardé ») ; clé `goalProfileMissing` conservée (utilisée).
- Dépense : la confiance (« Confiance : aucune ») reste affichée même sans valeur ; bandeau : « Dépense non estimée » et « couverture insuffisante »
  ne sont plus masqués par la raison du check-in équivalente.
- `openInfo.ts` : expression régulière d'échappement réparée.
- `coverageSufficient` RÉTABLIE (réponse d'Ali) : quand aucune cause ne manque, une ligne discrète « ✓ Couverture suffisante » (petite, token `--ct-color-text-secondary`) remplace le bandeau ; absente quand le bandeau s'affiche. Élément d'inventaire `nutrition.dashboard.couverture.suffisante` ajouté (537 éléments, plancher nutrition relevé de 536 à 537 : un élément ajouté, aucun retiré) ; `couverture.etat` couvre les deux états (insuffisante : règle bilanEmpty ; suffisante : règle bilanFull et deux tests de sonde réelle, présence et absence).
- Doublons du bandeau : `buildCauses` (dashboard/whyCauses.ts, fonction pure) dédoublonne PAR CAUSE (clé), pas par texte rendu : `no-tdee` → `tdee`, `insufficient-coverage` → `coverage`, `no-weight` → `weigh`. Les liens des deux sources sont réunis et le texte de la raison du check-in est rangé dans `extra` (rien ne disparaît). Tests : whyCauses.test.ts (même cause deux fois = une ligne ; causes distinctes toutes présentes ; texte de chaque raison gardé).
- `weighInStale` (« vérifier l'import Santé ») : iPhone seulement ; sur PC, texte `weighInStalePc` sans consigne iPhone (test dans whyCauses.test.ts).

## Constats pour Ali

- L'inventaire citait de mauvais catalogues pour des clés d'autres modules (corrigé, voir plus haut).
- La palette garde 6 commandes au lieu de 3 : acceptée.
- « Couverture suffisante » rétablie en petit (réponse d'Ali).

## Garde d'inventaire renforcée (revue de #321)

- Nouveau champ `all` (motifs reliés en « ET », chacun doit être à l'écran) ; une sonde par clé avec les valeurs réelles : tendance (104 kg · dernière pesée, « Tendance en apprentissage · n pesées sur 14 »), confiance, `balance.couverture` (jours complets ET pesées), poids estimé, aberrante (état `bilanOutlier`), base de formule (état `bilanFormula`), termes, formule, pas-raison, `profil-ouvrir` (À renseigner ET bouton), `checkin.suspendu.*` (titre, lead, aucune-cible, raison-dépense : chacun son texte). Sonde `route-repas` sans la clause toujours vraie.
- Raisons poids, couverture, rythme : pas d'état d'écran dans la garde ; vérifiées par whyCauses.test.ts. Pas (ligne, plafond, source) : `own` vers dashboard/StepsAdjustment.test.tsx, qui vérifie désormais le plafond (cas `base(2000)` + 40 000 pas : « +300 kcal » et `stepsAdjCapped`, et le cas sans plafond). Mutant : mention de plafond retirée de DashboardView.tsx → le test échoue ; code remis.
- Import Santé (F) : lu sur la PLATEFORME (`container.platform.os === 'ios'`, lu par BilanView, passé à WhyBanner), plus sur la mise en page. Test de la garde : PC en mise en page étroite → `weighInStalePc` ; iPhone → mention gardée.
- Mutants (consignés) : (a) boucle des raisons du check-in retirée de buildCauses → la garde échoue (`checkin.suspendu.raison-depense`, 2 dispositions) ; (b) `meals: true` ignoré dans NutritionScreen.tsx (`openMeals={false}`) → la garde échoue (`shell.navigation.route-repas`, 2 dispositions). Code remis (`git checkout` des deux fichiers).
- C-088 : le Journal d'un jour de repos affiche « 300 » (cible de repos 2 200 − 1 900), pas 500 : lu à l'écran (NutritionScreen.inventory.test.tsx), le calcul de domaine seul est retiré de Plancher.test.tsx.
- NutritionScreen.test : `getAllByText(...).length > 0` remplacés par des comptes exacts (3 « — » ; 2 occurrences, bandeau et carte). StrategyErgo03 : la section est la région rendue par `openRow` (aria-controls), plus `section = r`.
- Écart de méthode : le rouge de la couverture et du doublon est le commit 35c9e165e ; les renforcements de garde (revue) et F ont été ajoutés en vert, tests écrits avec le code.

## CI de #321 (run 48092605092) : causes et corrections

- Vitest node : (1) `stepsAdjTitle` n'avait plus d'appelant (le bloc des pas, aria-label sur main, est passé derrière ⓘ) : clé NON supprimée, son texte est rendu en tête de la section « pas » de l'explication « Dépense estimée » ; (2) waitCeilings : `NutritionScreen.inventory.test.tsx` (nouveau fichier) porte un plafond de 3 s sur signal et un budget d'état de 60 s : inscrit avec son motif dans tests/unit/waitCeilings.test.ts, rien allongé ; (3) testMarkers : `test-markers.mjs --write` (plafond 21 → 22, un fichier ajouté, celui du point 2).
- e2e pc, iphone, iphone-webkit et Captures : (a) `getByLabel('Quantité (g)')` trouvait aussi le bouton ⓘ « Explication : Quantité (g) » (correspondance par sous-chaîne) : un seul champ, pas de double formulaire, donc spec corrigée par `exact: true` (C193, V0-7-1, capture) ; (b) « Ajout rapide » est un élément du menu « + Ajouter » : CI-0305 passe par le menu ; (c) FIX-092 Nutrition : trois onglets ne défilent plus (`data-scroll` absent, voulu), la bande est trouvée comme le radiogroup parent des onglets, hauteur ≥ 52 px inchangée. Aucun délai ni assertion affaibli.

## Passes

**Product-owner.** Critères : (1) 3 onglets, rien ne disparaît (garde 87 cas verte) ; (2) explications derrière ⓘ, détails derrière › ; (3) bandeau
du Bilan : cause et lien vers l'écran qui règle ; (4) aucune valeur à 0 par défaut. Verdict : conforme, sous réserve des captures d'Ali.

**Module (nutrition).** Code relu : formules inchangées (src/domain/nutrition non touché) ; textes dans src/i18n ; pas de couleur en dur.

**qa-test.** Garde d'inventaire, tests migrés par lots ciblés (voir résultats de fin de ticket dans le commit) ; e2e et visual en CI seulement.

**Revue.** Points relevés : préchargements `beforeAll` ajoutés à six fichiers (NutritionScreen, StrategyErgo03, Recipes, OffSearch, Search0292, SupplementsView ; relevé par `git diff` contre la base) (chargement à la demande froid dans jsdom), `getAllByText` pour le
suspendu (deux lignes légitimes), ordre des titres du Plan modifié par la maquette du lot.

## Résultats (fin de ticket)

- Tests nutrition par lots ciblés (`--maxWorkers=2 --testTimeout=30000`) : 56 fichiers, verts après correction ; garde DOM d'inventaire 87 cas verte ;
  ErgoScreens vert ; scripts/release/inventory.test.ts 11/11 (planchers inchangés) ; units et stampBeforeWrite verts ; lint et typecheck propres.
- `npm run test:bundle` : 192 cas sur 193 verts (plafond en octets et liste blanche inchangés). Seul échec : IMPORT-0303, `node_modules/pdfjs-dist`
  absent du manifeste, `pdfjs-dist` n'étant pas installé dans ce worktree (étranger au ticket ; à relire en CI).
- Inventaire : renvois `fichier:ligne` de 19 éléments (Dashboard, Check-in, coque) recalés sur le code actuel ; aucun élément retiré.
- Lint : espaces insécables de l'inventaire écrits par `String.fromCharCode`. Doublons de clés retirés dans la table des états du test.
- Bandeau et cartes du Bilan : classe `ct-flat` (règle ERGO-01b).
