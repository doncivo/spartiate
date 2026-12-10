# Reprise — dépôt Spartiate

État au 2026-12-10 soir : **v0.32.2 publiée le 10/12 SANS Plus** (D-1046 ; #330, main 23e486f0e ; écrans TODAY #317, PROG #319, NUTRI #321, TRAIN #325, SEANCE #326). v0.32.1 (synchro BL-218) installée PC et iPhone le 09/12. **Aucune publication ce soir : Ali fait les constats de la 0.32.2, guidé (CHANGELOG « À constater »).** **Priorités d'Ali (D-1047)** : 0.32.3 (refonte de Plus, #324 en brouillon, wt-PLUS-0324, nouvelle méthode, BL-197 compris) → lot 0.33 (docs/LOT-0.33.0.md) en **une seule publication**, développé dans l'ordre : calculateur de disques et courbe par exercice, puis eau et bilan PDF, puis séance allégée (seuil 33) en dernier → Mensurations (BL-177, BL-179, BL-180) → fiabilité (C-113, C-152, BL-157, BL-220). Plus, 6e refus : `STATE_TESTS` lie 47 éléments sans leur composant, fausse preuve `renommer-annuler`, CI rouge (forgetHygiene, « CircleTasks » dans une preuve, e2e) ; 154 preuves et 154 mutants rouges déjà faits. **Avant toute 7e relecture : envoyer à Ali en 3 lignes la cause des 6 refus et le changement de méthode.** Toute attente d’Ali et toute publication = message + notification (le téléphone ne la reçoit que si Remote Control est connecté).

Cause à la source du segment raccourci (SYNC-0321b, recensement de 13 chemins dans docs/SYNC-0321.md) : **non prouvée. Impossible par le code** pour 7 chemins ; **possible par le code** : aucun retrait de lignes, mais deux faiblesses corrigées en SYNC-0321b (fsync seul → `F_FULLFSYNC` ; perte non vue sur segment évincé → contrôle à chaque cycle, instantané forcé). **Hors du code**, deux hypothèses UNVERIFIED : H-50 (iCloud a gardé une version plus ancienne) et H-51 (arrêt brutal de l'iPhone avec fsync seul) ; inspect-segment les départage (68 lignes nettes : H-50 ; octets nuls ou ligne incomplète : H-51). Fiches docs/<ticket>.md. Mémoire inter-sessions (D-52, ≤ 5 Ko). Règles : AGENTS.md et CLAUDE.md. PRD v6.3 : docs/prd/README.md. Compte (seul décompte, `node scripts/release/backlog-count.mjs`, BL-147) : Registre : 20 lignes « à faire » (CI 1, docs et qualité 1, ui 1, réglages et synchro 1, entraînement 7, réglages 1, release 1, progrès 2, récupération 1, synchro 1, qualité 1, nutrition et synchro 1, architecture 1), 37 « fait en partie », 0 « à trancher par Ali », 30 constats d'Ali. Points ouverts : **docs/backlog.md** (D-320) ; questions : docs/decisions-a-prendre.md.

## Méthode et historique

- HIST-01 (20/11) : SHA d'avant le 20/11 changés. D-333 : jamais d'arrêt, dépassement consigné. D-374 amendée par D-1036 (remise à jour avec main seulement pour synchro, migrations, CI).
- Méthode : un worktree par ticket `.codex-tmp\wt-<ticket>` depuis origin/main, `node_modules` par jonction ; le main local de `C:\Dev\spartiate` est divergent : toujours origin/main.
- Pièges : le chapitre du PRD est figé par `prd-split.test.ts` (liste fermée de décisions) : une mise en cohérence passe par une D- ; `scripts/release/privacy.test.ts` refuse toute valeur attribuée à Ali et tout conseil de réinstaller l'app ; aucun `prettier --write`.

## Rappels

- **Lundi 4 janvier 2027 (D-652, BL-170)** : réévaluer Siri / App Intents, Camera Control et micronutriments (D-412), une question fermée par sujet.

- SideStore : signature renouvelée par Ali le 09/12, prochaine échéance le 16/12 ; date exacte dans Plus › À propos et diagnostic.
- **Usage réel commencé le 16/11/2026 (D-292)** : données réelles d’Ali sur le PC, l’iPhone et iCloud Drive/Spartiate ; aucun accès des agents, fixtures synthétiques uniquement ; dépôt public (D-318 (5)). D-69 : HealthKit direct BLOCKED, import par Raccourcis.
- Décisions d'Ali du 20/11 (D-318) : D-243, D-244, D-246, D-291, D-311, D-314 à D-317 validées ; Recovery Split 50 % ; écarts au PRD traités en phase 3 sauf lot 0.29.0 (bilans, import de programme, objectif de pas, zone 2, notes sur 10, VISBODY, pictogrammes).
- Données réelles interdites (voir CLAUDE.md) ; jamais `git fetch circletasks` ; pas de `push --force` (seule exception : HIST-01, D-319), de `reset --hard`, de `rm -rf`, de push sur main ; aucun tag supprimé ou repoussé.
- Suite complète en CI seulement ; en local, des tests ciblés (`--maxWorkers=1`). Une compilation iPhone (`build-ios.yml`, `-f publish=false`) en fin de lot.
- Preuve native : aucun `CONFIRMED` sans constat d'Ali (D-36).
- Bundle de départ : 358 400 octets gzip, liste blanche `tests/bundle/start-modules.json`.
- Secrets : RELEASES_TOKEN, TAURI_SIGNING_PRIVATE_KEY et son mot de passe (noms seulement). Fournisseur IA : aucun (D-294).
