# SHELL-0306 — lot SHELL-A : coquille, iOS et qualité (0.30.6)

Origine : docs/plan-fait-en-partie.md (SHELL-A, 16 lignes) et deux décisions d'Ali du 28/11 : D-809 (vocabulaire, C-084) et D-810 (PRD au livré, C-188). Chapitres : 18 (coquille, états dégradés), 19 (plugins, iOS), 22 (sécurité), 23 et 28 (CI), 6 à 13 et 26 (HealthKit). Budget L. Décisions D-851 à D-862.

## Critères (Given / When / Then)

- C-164 : Given un build de production, When `setGeolocation(faux)` est appelé, Then rien n'est branché et le stub « sans GPS » reste en place.
- C-162 / § 22 b : Given une erreur dont le message porte un chemin ou une valeur en kg, When `logDesktopFailure` la note, Then la console est en liste blanche : codes, compteurs de 1 à 3 chiffres, versions et noms d'erreur ; le reste devient « [masqué] ».
- C-120 : Given un toast « Annuler », When un lecteur d'écran l'annonce, Then seule la région du message porte `role="status"`, le bouton en est exclu.
- C-121 : Given un piège de focus contenant des éléments `hidden`, `display: none` ou `visibility: hidden`, When Tab ou Maj+Tab boucle, Then seuls les éléments visibles comptent.
- C-131 : Given le code, When on cherche vous, votre, vos, veuillez, Then rien (garde `tests/unit/tutoiement.test.ts`). Le format 12 h reste : constat d'Ali.
- C-106 : Given le départ, Then `fr.capture.ts` n'existe plus et `fr` n'a plus de branche `capture`.
- D-809 : Given Progrès › Force, Then le groupe s'appelle « Ischio-jambiers ».
- D-810 : Given les chapitres 6, 7, 8, 10, 13, 18, 19, 23, 26 et 28, Then ils disent 1 024 px, la palette de commandes Ctrl+K, HealthKit en lecture seule, la CI sur PR et push sur main (D-858 à D-861).
- C-149 : Given les capabilities, Then chaque nombre de commandes annoncé égale le nombre de permissions `allow-*` (`tests/unit/capabilityDescriptions.test.ts`).
- BL-145 : Given `tests/unit/testLayers.test.ts`, Then plus que `src/i18n/plural.test.ts` en exception.

## Passes

- product-owner : critères ci-dessus ; lignes non faites réécrites dans docs/backlog.md (C-085, C-134, C-141, § 22 a, C-150, C-194, BL-136) avec la raison.
- shell-navigation : composants `Toast` et `useFocusTrap` (apparence inchangée), `logDesktopFailure`, `setGeolocation`, retrait de `fr.capture`, déplacement des tests. Départ : `tests/bundle/start-modules.json` réduit d'une ligne, aucun ajout.
- qa-test : rouge puis vert par point. C-106, C-120, C-121, C-162, C-164, BL-145 et D-809 : rouge 29c418a1, vert 65a37914 (ce commit, intitulé « tests rouges du PRD », porte aussi leur code). D-810 : rouge 65a37914 puis 166bea1d, vert 72195916 puis le commit de relecture. C-149 : rouge 3aabbe6e, vert 72195916. Tests ciblés verts (les délais de 5 s qui expirent sous charge ont été relancés seuls, aucun délai allongé). Rust non touché : C-150 non fait. Historique non réécrit.
- Déplacement mécanique (BL-145) : 3 tests de `src/domain/sync/` (compat, devices, epochCarryReport) et `syncBanners.test.ts`, qui venait de `src/domain/` (pas de `src/domain/sync/`), vers `src/sync/domainTests/`, seuls les chemins d'import changent ; relecture sync-icloud : APPROUVÉ (D-26).
- code-reviewer : relecture : voir la PR.
- Limite C-121 : un ancêtre masqué par une classe CSS (sans attribut `hidden`, sans style en ligne calculé) n'est pas détecté ; seuls `hidden`, `display` et `visibility` calculés le sont.
- Relecture : D-860 étendu aux chapitres 03, 13 (ligne 36) et 16 ; assertion `HKWorkout` rétablie ; console : un code de 4 chiffres ou plus n'est pas imprimé ; le filtre « code seul » a été abandonné (9 fichiers de CI rouges), liste noire de motifs abandonnée à l'audit (nombres nus, dates, noms, EAN, UUID, base64 passaient) au profit d'une liste blanche.

## C-162 retiré de la version (D-863)

Après deux essais écartés (code seul : CI rouge, run 46204825574 ; liste blanche : « 82 kg » et des UUID passaient, relecture de confidentialité), `src/platform/desktop/log.ts`, `src/features/updater/updater.test.ts` reviennent à leur état de main et `logConsole.test.ts` est retiré ; C-162 et § 22 b restent « fait en partie » (D-863).
