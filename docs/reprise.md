# Reprise — dépôt Spartiate

État au 2026-12-11 : **v0.32.2 publiée le 10/12 SANS Plus** (D-1046, #330). Constats PC du 10/12 : docs/CONSTATS-0322.md. **Réponses d'Ali du 11/12** : Q-64 A (D-1064, BL-240) et Q-65 A (D-1065, BL-239, seuils du roumain à valider : Q-67) au lot 0.33 ; Q-66 B (D-1066) : essai Watch annulé (BL-243), H-52 UNVERIFIED, Watch écartée avec le compte gratuit jusqu'au 04/01 (option C, compte développeur). Examens 7 et 8 (BL-237, BL-238) et constats iPhone : à vérifier par Ali dans l'app (reportés). **Ordre (D-1047, D-1048)** : 0.32.3 (Plus, #324, wt-PLUS-0324, nouvelle méthode, BL-197, correctifs BL-231 à BL-236) → lot 0.33 en une publication (docs/LOT-0.33.0.md) → lot 0.34 en une publication (docs/LOT-0.34.0.md, BL-221 à BL-228) → Mensurations (BL-177, BL-179, BL-180, BL-242) → fiabilité (C-113, C-152, BL-157, BL-220, BL-241). Plus, 6e refus : `STATE_TESTS` lie 47 éléments sans leur composant ; **avant toute 7e relecture : envoyer à Ali en 3 lignes la cause des 6 refus et le changement de méthode.** Toute attente d’Ali et toute publication = message clair dans la session, sans notification (D-1067).

Synchro BL-218 (0.32.1) : cause à la source non prouvée (docs/SYNC-0321.md) ; H-50 (version iCloud plus ancienne) et H-51 (arrêt brutal, fsync seul) UNVERIFIED, départagées par inspect-segment. Fiches docs/<ticket>.md. Mémoire inter-sessions (D-52, ≤ 5 Ko). Règles : AGENTS.md et CLAUDE.md. PRD v6.3 : docs/prd/README.md. Compte (seul décompte, `node scripts/release/backlog-count.mjs`, BL-147) : Registre : 32 lignes « à faire » (CI 1, docs et qualité 1, ui 1, réglages et synchro 1, entraînement 11, réglages 2, release 1, progrès 6, récupération 1, synchro 1, qualité 1, nutrition et synchro 1, architecture 1, entraînement et synchro 1, nutrition 1, récupération et synchro 1), 37 « fait en partie », 0 « à trancher par Ali », 32 constats d'Ali.. Points ouverts : **docs/backlog.md** (D-320) ; questions : docs/decisions-a-prendre.md.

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
