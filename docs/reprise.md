# Reprise — dépôt Spartiate

État au 2026-12-15 : **v0.32.3 publiée le 14/12 : Plus refait** (#324, PLUS-0324, D-1070) : chaque élément de Plus prouvé par mutant (méthode B, docs/refonte/inventaire/plus-mutants.tsv : 717 ROUGE, 2 ÉCARTÉ ; un ROUGE par plantage = PLANTAGE, non détecté), 8e relecture approuvée ; correctifs BL-231 à BL-236. #334 (CONSTATS-0330, Q-67 A, D-1068) : fusionnée le 15/12 (roumain aux ischios, score v2). Reste à vérifier par Ali dans l’app : examens 7 et 8 (BL-237, BL-238) et constats iPhone. **Ordre (D-1047, D-1048)** : lot 0.33 en une publication (docs/LOT-0.33.0.md, Q-64 A et Q-65 A) → lot 0.34 (docs/LOT-0.34.0.md, BL-221 à BL-228, une publication par fonction, D-1072, détails validés D-1074) → Mensurations (BL-177, BL-179, BL-180, BL-242) → fiabilité (C-113, C-152, BL-157, BL-220, BL-241). Q-66 B : Watch écartée jusqu’au 04/01 (D-1066). Règle du 15/12 (D-1110) : tout choix d’agent visible par Ali ou qui change un calcul = Q- avant le code. Décisions du 15/12 : D-1098 (eau saisie dans l’app seulement), D-1101 et D-1102 (bilan PDF) validées ; D-1105 (3) révisée, série en moins sur les secondaires seulement (ALLEGER-0330b, bloquant pour la 0.33.0) ; agents en parallèle sans limite fixe, selon la mémoire du PC (D-1071) ; BL-245 non bloquant pour la 0.33.0 (D-1073) ; publication dès que prête, D-1045 seule règle. Toute attente d’Ali et toute publication = message clair dans la session, sans notification (D-1067).

Synchro BL-218 (0.32.1) : cause à la source non prouvée (docs/SYNC-0321.md) ; H-50 (version iCloud plus ancienne) et H-51 (arrêt brutal, fsync seul) UNVERIFIED, départagées par inspect-segment. Fiches docs/<ticket>.md. Mémoire inter-sessions (D-52, ≤ 5 Ko). Règles : AGENTS.md et CLAUDE.md. PRD v6.3 : docs/prd/README.md. Compte (seul décompte, `node scripts/release/backlog-count.mjs`, BL-147) : Registre : 25 lignes « à faire » (CI 1, docs et qualité 1, ui 1, entraînement 8, réglages 2, release 1, progrès 4, récupération 1, synchro 1, qualité 2, nutrition et synchro 1, entraînement et synchro 1, récupération et synchro 1), 37 « fait en partie », 0 « à trancher par Ali », 32 constats d'Ali. Points ouverts : **docs/backlog.md** (D-320) ; questions : docs/decisions-a-prendre.md.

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
