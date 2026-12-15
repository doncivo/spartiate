# Reprise — dépôt Spartiate

État au 2026-12-15 : **v0.33.0 publiée le 15/12 : lot 0.33 complet** (D-1047, schéma 28) : disques (#340, D-1075), courbe par exercice (#342), eau (#345, table water_intake publiée, D-1095 à D-1099), bilan mensuel PDF (#343, ADR 0020, H-53 UNVERIFIED), « Alléger la séance » (#344, #347, secondaires seulement), Bilan jour en cours (#339), roumain aux ischios (#334), BL-245 (#341). Q-68 à Q-71 tranchées par Ali le 15/12 (B, A, A, A : D-1112 à D-1115, aucun code). **Lot 0.34 démarré le 15/12** ; Q-72 à Q-80 (CSV, vidéos) tranchées : D-1190 à D-1198. Questions ouvertes : Q-81 à Q-122 (MYO, PROG, RESUME, CARTE, MAX, SUCCES ; PR #354 à #358, #360). Reste à vérifier par Ali dans l’app : constats de la 0.33.0 (CHANGELOG), examens 7 et 8 (BL-237, BL-238), constats iPhone. **Ordre (D-1047, D-1048)** : lot 0.34 (docs/LOT-0.34.0.md, BL-221 à BL-228, une publication par fonction, D-1072, détails validés D-1074) → Mensurations (BL-177, BL-179, BL-180, BL-242) → fiabilité (C-113, C-152, BL-157, BL-220, BL-241, BL-246). Q-66 B : Watch écartée jusqu’au 04/01 (D-1066). Règle D-1110 : tout choix d’agent visible par Ali ou qui change un calcul = Q- avant le code. Agents en parallèle sans limite fixe (D-1071). Publication dès que prête (D-1045) ; toute attente d’Ali et toute publication = message clair dans la session, sans notification (D-1067).

Synchro BL-218 (0.32.1) : cause à la source non prouvée (docs/SYNC-0321.md) ; H-50 (version iCloud plus ancienne) et H-51 (arrêt brutal, fsync seul) UNVERIFIED, départagées par inspect-segment. Fiches docs/<ticket>.md. Mémoire inter-sessions (D-52, ≤ 5 Ko). Règles : AGENTS.md et CLAUDE.md. PRD v6.3 : docs/prd/README.md. Compte (seul décompte, `node scripts/release/backlog-count.mjs`, BL-147) : Registre : 25 lignes « à faire » (CI 1, docs et qualité 1, ui 1, entraînement 8, réglages 3, release 1, progrès 4, récupération 1, synchro 1, qualité 2, entraînement et synchro 1, récupération et synchro 1), 37 « fait en partie », 0 « à trancher par Ali », 32 constats d'Ali. Points ouverts : **docs/backlog.md** (D-320) ; questions : docs/decisions-a-prendre.md.

## Méthode et historique

- HIST-01 (20/11) : SHA d'avant le 20/11 changés. D-333 : jamais d'arrêt, dépassement consigné. D-374 amendée par D-1036 (remise à jour avec main seulement pour synchro, migrations, CI).
- Méthode : un worktree par ticket `.codex-tmp\wt-<ticket>` depuis origin/main, `node_modules` par jonction ; le main local de `C:\Dev\spartiate` est divergent : toujours origin/main.
- Pièges : le chapitre du PRD est figé par `prd-split.test.ts` (liste fermée de décisions) : une mise en cohérence passe par une D- ; `scripts/release/privacy.test.ts` refuse toute valeur attribuée à Ali et tout conseil de réinstaller l'app ; aucun `prettier --write`.

## Rappels

- **Dimanche 20/12 : remise à zéro complète (D-1069)**, procédure docs/RESET-2012.md : export complet et zip vérifiés sur chaque appareil, photos à part, « Repartir de zéro » PC puis iPhone, onboarding fermé sur le PC et rempli sur l’iPhone seulement, aucun retour arrière ; cycle « Lundi prochain » (21/12).

- **Lundi 4 janvier 2027 (D-652, BL-170, D-1029)** : réévaluer Siri / App Intents, Camera Control, micronutriments, widgets et Apple Watch (option C, compte développeur, D-1066), une question fermée par sujet.

- SideStore : signature renouvelée par Ali le 09/12, prochaine échéance le 16/12 ; date exacte dans Plus › À propos et diagnostic.
- **Usage réel commencé le 16/11/2026 (D-292)** : données réelles d’Ali sur le PC, l’iPhone et iCloud Drive/Spartiate ; aucun accès des agents, fixtures synthétiques uniquement ; dépôt public (D-318 (5)). D-69 : HealthKit direct BLOCKED, import par Raccourcis.
- Décisions d'Ali du 20/11 (D-318) : D-243, D-244, D-246, D-291, D-311, D-314 à D-317 validées ; Recovery Split 50 % ; écarts au PRD traités en phase 3 sauf lot 0.29.0 (bilans, import de programme, objectif de pas, zone 2, notes sur 10, VISBODY, pictogrammes).
- Données réelles interdites (voir CLAUDE.md) ; jamais `git fetch circletasks` ; pas de `push --force` (seule exception : HIST-01, D-319), de `reset --hard`, de `rm -rf`, de push sur main ; aucun tag supprimé ou repoussé.
- Suite complète en CI seulement ; en local, des tests ciblés (`--maxWorkers=1`). Une compilation iPhone (`build-ios.yml`, `-f publish=false`) en fin de lot.
- Preuve native : aucun `CONFIRMED` sans constat d'Ali (D-36).
- Bundle de départ : 358 400 octets gzip, liste blanche `tests/bundle/start-modules.json`.
- Secrets : RELEASES_TOKEN, TAURI_SIGNING_PRIVATE_KEY et son mot de passe (noms seulement). Fournisseur IA : aucun (D-294).
