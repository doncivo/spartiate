# SHELL-0311b — lot SHELL-B, partie 2 : C-085 et C-084 (0.31.2)

Origine : docs/plan-fait-en-partie.md (SHELL-B), lignes C-085 et C-084 de docs/backlog.md. Chapitres : 18 (textes, ton), 11 (§ 11.4, explications du moteur). Budget M. Décisions D-970 et D-971. Le constat d'Ali sur « Ischio-jambiers » (docs/constats-ali.md, 0.30.6) n'est pas touché.

## Critères (Given / When / Then)

- C-085 : Given le moteur qui explique une prescription, When une clé est émise, Then ses paramètres ont le type exact de la table du domaine, et `tProgression` n'accepte que les paires clé / paramètres du catalogue ; `tests/untyped-translators.json` ne garde que `tDynamic` (plafond 1).
- C-085 : Given les 247 rendus relevés avant la migration (tous les textes du catalogue, phrases pour un et deux haltères, notes), When on les rend après, Then ils sont identiques.
- C-084 : Given une série de distance de 1 250 m, When la séance, l'historique, la fiche d'exercice ou la proposition du moteur l'affichent, Then « 1 250 m » avec l'espace fine insécable (U+202F) ; sous 1 000, rien ne change.
- C-084 : Given un nombre brut devant kcal, pas, m, g ou ml dans un appel de texte, When la garde tourne, Then elle échoue ; seule exception nommée : `errorWeight` (kg borné à 300).

## Passes

- product-owner : critères ci-dessus ; C-084 reste « fait en partie » (balayage par script des appels à objet simple, pas des paramètres passés par variable).
- agent du module : domaine (`explain.ts`, unions discriminées), `progressionText.ts` (traducteur typé, ponts typés), `ExerciseProgression.tsx` (plus de tables de clés ni de paramètres libres), `trainingText.ts` (`formatMeters`), `SetRow`, `HistorySetRow`, `LibraryView`. Aucun module ajouté au départ.
- qa-test : C-085 rouge 93df519b, vert c943f5cb ; C-084 rouge 36c9215a, vert db0284db. Ciblés : 508 tests verts sur 56 fichiers (séance, historique, bibliothèque, i18n), typage et lint propres ; un test de `ExerciseProgression.test.tsx` a dépassé son délai sous charge, relancé seul : 12/12. Aucun délai allongé. Bundle : départ 181 470 octets normalisés (181 462 bruts), marge de 176 930 sous le plafond de 358 400 ; `start-modules.json` inchangé.

## Passe code-reviewer

Relecture du 29/11 (PR #289) : changements demandés, faits dans les commits « relecture » (rouge 29252a33).

- Important : `ExerciseProgression.tsx` préremplissait le champ de correction de charge par `progressionNumber` ; à 1 000 kg (`LOAD_MAX_KG`) la saisie « 1 000 » (U+202F) était refusée par `parse`. Le champ se préremplit par `progressionInput` (virgule, aucun séparateur). Recherche par script de tout autre champ prérempli par un formateur d'affichage à milliers (`useState`, `set…(`, `value=`, `defaultValue=` avec `formatInt`, `formatLocaleNumber`, `formatMeters`, `formatVolume`, `formatCount`, `progressionNumber`, `formatTenth`, `formatSigned`) : aucun autre.
- Suggestions : alias `Set` renommé `SetIndex` (domaine) ; `cut`, `ratio` et `rank` des alertes, options et notes passent par `progressionNumber` (« 7.5 % » → « 7,5 % »). Les 247 rendus de référence sont inchangés (leurs valeurs sont entières) : relevé non modifié.
- Contrôles : vitest ciblé (i18n, garde des milliers, untypedTranslators, domaine explain, training/session), `tsc --noEmit` et eslint propres.

### Relecture, suite

- Test du composant (`ExerciseProgression.test.tsx`) : presse à cuisses à 1 000 kg (aucune grille), « Modifier » : le champ affiche « 1000 », l'enregistrement est accepté (« Valeurs retenues : 1 000 kg × 9. », décision tracée à 1000). Rouge vérifié localement en remettant `const kg = progressionNumber;` (ligne 99) : le champ valait « 1 000 » (U+202F) ; le code a ensuite été remis. Commit rouge impossible dans l'ordre : le correctif de la relecture est déjà dans l'historique (876a3e3b), le test est donc ajouté vert, avec la preuve rouge faite à la main.
- CI rouge `selfComputedTests` : l'attendu de `alertText` dans `progressionText.test.ts` se recalculait par `tProgression` ; il est écrit en dur (« Récupération basse : charge réduite de 7,5 %. »). Le relevé `tests/self-computed-tests.json` n'est pas touché.
