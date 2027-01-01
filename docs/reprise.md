# Reprise — dépôt Spartiate

État au 2027-01-02 : **v0.34.6 (myo-reps, nutrition, succès ; D-1373), à installer sur PC et iPhone le même jour (D-1369)** ; schéma 30. Réponses d’Ali : Q-170 à Q-183 et Q-213 à Q-216 (D-1350 à D-1368), audit (D-1370 à D-1372, BL-251 à BL-354, priorités après la 0.34.6) ; Q-184 à Q-234 (D-1374 à D-1421, BL-356 à BL-366) ; Q-235 à Q-243, Q-250 à Q-252 (D-1422 à D-1433), Q-244 à Q-246, Q-253 (D-1434 à D-1437) ; ouvertes : Q-247 à Q-249. Fusionnées, pour la 0.34.7 : #378 récupération, #386, #389, #388. En cours : #387 AUDIT-SAISIE, #391, SUITES-0347b, AUDIT-UB4, #358 effort maximal, #362 PROG-0341. Programmes connus fusionnés (#355, validés par Ali avec corrections D-1291 à D-1295), proposés dans l’app seulement avec PROG-0341 (#362, migration 0032). Lot 0.34 en cours, une publication par fonction : effort maximal (#358, 0031), PROG-0341. PERF-1512 (D-1261 à D-1264) : couverture hors local, cache, vitest related, vitest doctor. Reste à vérifier par Ali dans l’app : constats de la 0.33.0 (CHANGELOG), examens 7 et 8 (BL-237, BL-238), constats iPhone. **Ordre (D-1047, D-1048)** : lot 0.34 (docs/LOT-0.34.0.md, BL-221 à BL-228, une publication par fonction, D-1072, détails validés D-1074) → Mensurations (BL-177, BL-179, BL-180, BL-242) → fiabilité (C-113, C-152, BL-157, BL-220, BL-241, BL-246). Q-66 B : Watch écartée jusqu’au 04/01 (D-1066). Règle D-1110 : tout choix d’agent visible par Ali ou qui change un calcul = Q- avant le code. Agents en parallèle sans limite fixe (D-1071). Publication dès que prête (D-1045) ; toute attente d’Ali et toute publication = message clair dans la session, sans notification (D-1067).

Synchro BL-218 (0.32.1) : cause à la source non prouvée (docs/SYNC-0321.md) ; H-50 (version iCloud plus ancienne) et H-51 (arrêt brutal, fsync seul) UNVERIFIED, départagées par inspect-segment. Fiches docs/<ticket>.md. Mémoire inter-sessions (D-52, ≤ 5 Ko). Règles : AGENTS.md et CLAUDE.md. PRD v6.3 : docs/prd/README.md. Compte (seul décompte, `node scripts/release/backlog-count.mjs`, BL-147) : Registre : 126 lignes « à faire » (CI 6, séance et moteur 20, nutrition et récupération 1, données et synchro 13, coquille, iOS et qualité 4, docs et qualité 2, ui 51, entraînement 6, réglages 3, release 1, progrès 3, synchro 1, qualité 9, récupération et synchro 1, récupération 5), 38 « fait en partie », 0 « à trancher par Ali », 32 constats d'Ali. Points ouverts : **docs/backlog.md** (D-320) ; questions : docs/decisions-a-prendre.md.

## Méthode et historique

- HIST-01 (20/11) : SHA d'avant le 20/11 changés. D-333 : jamais d'arrêt, dépassement consigné. D-374 amendée par D-1036 (remise à jour avec main seulement pour synchro, migrations, CI).
- Méthode : un worktree par ticket `.codex-tmp\wt-<ticket>` depuis origin/main, `node_modules` par jonction ; le main local de `C:\Dev\spartiate` est divergent : toujours origin/main.
- Pièges : le chapitre du PRD est figé par `prd-split.test.ts` (liste fermée de décisions) : une mise en cohérence passe par une D- ; `scripts/release/privacy.test.ts` refuse toute valeur attribuée à Ali et tout conseil de réinstaller l'app ; aucun `prettier --write`.

## Rappels

- **Dimanche 20/12 : remise à zéro complète (D-1069)**, procédure docs/RESET-2012.md : export complet et zip vérifiés sur chaque appareil, photos à part, « Repartir de zéro » PC puis iPhone, onboarding fermé sur le PC et rempli sur l’iPhone seulement, aucun retour arrière ; cycle « Lundi prochain » (21/12).

- **Lundi 4 janvier 2027 (D-652, BL-170, D-1029)** : réévaluer Siri / App Intents, Camera Control, micronutriments, widgets et Apple Watch (option C, compte développeur, D-1066), une question fermée par sujet.

- SideStore : échéance de la signature dans Plus › À propos et diagnostic.
- **Usage réel commencé le 16/11/2026 (D-292)** : données réelles d’Ali sur le PC, l’iPhone et iCloud Drive/Spartiate ; aucun accès des agents, fixtures synthétiques uniquement ; dépôt public (D-318 (5)). D-69 : HealthKit direct BLOCKED, import par Raccourcis.
- Décisions d'Ali du 20/11 (D-318) : D-243, D-244, D-246, D-291, D-311, D-314 à D-317 validées ; Recovery Split 50 % ; écarts au PRD traités en phase 3 sauf lot 0.29.0 (bilans, import de programme, objectif de pas, zone 2, notes sur 10, VISBODY, pictogrammes).
- Données réelles interdites (voir CLAUDE.md) ; jamais `git fetch circletasks` ; pas de `push --force` (seule exception : HIST-01, D-319), de `reset --hard`, de `rm -rf`, de push sur main ; aucun tag supprimé ou repoussé.
- Suite complète en CI seulement ; en local, des tests ciblés (`--maxWorkers=1`). Une compilation iPhone (`build-ios.yml`, `-f publish=false`) en fin de lot.
- Preuve native : aucun `CONFIRMED` sans constat d'Ali (D-36).
- Bundle de départ : 358 400 octets gzip, liste blanche `tests/bundle/start-modules.json`.
- Secrets : RELEASES_TOKEN, TAURI_SIGNING_PRIVATE_KEY et son mot de passe (noms seulement). Fournisseur IA : aucun (D-294).
