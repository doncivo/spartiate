# Reprise — dépôt Spartiate

État au 2026-12-08 : **lot 0.32 (refonte des écrans) en cours** : plan dans docs/LOT-0.32.0.md ; inventaires docs/refonte/inventaire/ ; Q-60 = 33, Q-61 = Séances (D-1032) ; lot 0.33 (docs/LOT-0.33.0.md) après la refonte. v0.32.0 publiée le 08/12. **Numérotation (Q-62, défaut A) : 0.32.1 = correctif de synchro BL-218 seul, PC et iPhone le même jour (après 20 h : le lendemain matin) ; 0.32.2 = refonte des cinq écrans en publication unique (D-1034), cible 11/12, au plus tard 12/12.** BL-219 : CI-0321 #315 fusionnée (diagnostic des tranches Vitest, 5 passages complets sans blocage ; « fait en partie » tant que la cause n’est pas nommée). D-1036 : PR verte et relue fusionnée sans remise à jour, sauf synchro, migrations et CI ; CI de main verte après chaque fusion, aucun tag sinon. **En cours :** SYNC-0321 #316 (BL-218, avenant 42 de l’ADR 0011, D-1039 ; relue sync-icloud ; reste : relecture indépendante, remise à jour avec main, CI) ; SYNC-0321b (PR juste après #316, avant 0.32.1 : `F_FULLFSYNC`, contrôle des segments au démarrage, recensement des chemins qui raccourcissent un segment ; conclusion : voir « Cause à la source » ci-dessous). Écrans : TODAY-0321 (worktree, rouge commité, écran fait, contrôles en cours) ; PROG-0322 et NUTRI-0322 (démarrés le 08/12) ; PLUS-0324 puis TRAIN-0323 et SEANCE-0323 à lancer. Synchro iPhone → PC arrêtée au 27/11 (`short`, `1:68`, tête `2:2`) : Ali saisit sur l’iPhone seulement jusqu’à la 0.32.1 ; mettre à jour le PC en premier (docs/SYNC-0321.md, « À vérifier »).

Cause à la source du segment raccourci (SYNC-0321b) : recensement en cours ; conclusion à écrire ici avant la fusion de #316. Questions ouvertes à Ali : pause 21 jours (D-1010), « lundi prochain » un lundi, « Changer de programme » démarre aujourd'hui. Fiches docs/<ticket>.md. Mémoire inter-sessions (D-52, ≤ 5 Ko). Règles : AGENTS.md et CLAUDE.md. PRD v6.3 : docs/prd/README.md. Compte (seul décompte, `node scripts/release/backlog-count.mjs`, BL-147) : Registre : 27 lignes « à faire » (CI 1, docs et qualité 1, ui 1, entraînement 8, nutrition et app 1, entraînement et synchro 1, nutrition 2, réglages 2, réglages et synchro 1, app 1, progrès 3, release 1, récupération 1, synchro 1, nutrition et synchro 1, architecture 1), 36 « fait en partie », 0 « à trancher par Ali », 30 constats d'Ali. Points ouverts : **docs/backlog.md** (D-320) ; questions : docs/decisions-a-prendre.md.

## Méthode et historique

- HIST-01 (20/11, docs/HIST-01.md) : SHA antérieurs au 20/11 changés ; aucun worktree d'avant à repousser. D-333 : jamais d'arrêt, dépassement consigné. D-374 amendée par D-1036 (remise à jour avec main seulement pour synchro, migrations, CI).
- Méthode : un worktree par ticket `.codex-tmp\wt-<ticket>` depuis origin/main, `node_modules` par jonction ; le main local de `C:\Dev\spartiate` est divergent : toujours origin/main.
- Pièges : le chapitre du PRD est figé par `prd-split.test.ts` (liste fermée de décisions) : une mise en cohérence passe par une D- ; `scripts/release/privacy.test.ts` refuse toute valeur attribuée à Ali et tout conseil de réinstaller l'app ; aucun `prettier --write`.

## Rappels

- **Lundi 4 janvier 2027 (D-652, BL-170)** : réévaluer Siri / App Intents, Camera Control et micronutriments (D-412), une question fermée par sujet.

- SideStore : signature à renouveler par Ali le 13/12 (constat d’Ali du 08/12) ; date exacte dans Plus › À propos et diagnostic.
- **Usage réel commencé le 16/11/2026 (D-292)** : données réelles d’Ali sur le PC, l’iPhone et iCloud Drive/Spartiate ; aucun accès des agents, fixtures synthétiques uniquement ; dépôt public (D-318 (5)). D-69 : HealthKit direct BLOCKED, import par Raccourcis.
- Décisions d'Ali du 20/11 (D-318) : D-243, D-244, D-246, D-291, D-311, D-314 à D-317 validées ; Recovery Split 50 % ; écarts au PRD traités en phase 3 sauf lot 0.29.0 (bilans, import de programme, objectif de pas, zone 2, notes sur 10, VISBODY, pictogrammes).
- Données réelles interdites (voir CLAUDE.md) ; jamais `git fetch circletasks` ; pas de `push --force` (seule exception : HIST-01, D-319), de `reset --hard`, de `rm -rf`, de push sur main ; aucun tag supprimé ou repoussé.
- Suite complète en CI seulement ; en local, des tests ciblés (`--maxWorkers=1`). Une compilation iPhone (`build-ios.yml`, `-f publish=false`) en fin de lot.
- Preuve native : aucun `CONFIRMED` sans constat d'Ali (D-36).
- Bundle de départ : 358 400 octets gzip, liste blanche `tests/bundle/start-modules.json`.
- Secrets : RELEASES_TOKEN, TAURI_SIGNING_PRIVATE_KEY et son mot de passe (noms seulement). Fournisseur IA : aucun (D-294).
