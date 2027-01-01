# AUDIT-0.34 — audit complet du code (D-1362)

Demandé par Ali le 22/12/2026. Lecture seule sur main `0b5e7a7ad` (0.34.4 et succès, code identique à la 0.34.5) : aucun code modifié, **aucun test exécuté**, aucune ligne au registre, aucune Q-. Chaque preuve est un scénario lu dans le code, pas un constat sur l’appareil.

## Résumé

**104 constats retenus : 0 bloquant, 26 importants, 78 mineurs.** 112 relevés au départ, 6 doublons fusionnés, 2 écartés.

| Module | Bloquant | Important | Mineur | Total |
|---|---|---|---|---|
| Base et migrations (src/db) | 0 | 0 | 9 | 9 |
| Documents | 0 | 0 | 1 | 1 |
| Natif et plateforme | 0 | 1 | 3 | 4 |
| Règles métier (src/domain) | 0 | 3 | 16 | 19 |
| Scripts, CI et contenu | 0 | 1 | 4 | 5 |
| Synchro | 0 | 1 | 4 | 5 |
| Tests | 0 | 1 | 6 | 7 |
| Écrans, services et textes | 0 | 19 | 35 | 54 |
| **Total** | **0** | **26** | **78** | **104** |

Bloquant : perte de données ou état faux non dit, courant. Important : tu peux le subir, ou il fausse un chiffre ou un conseil. Mineur : rare, sans effet sur tes données, ou documentation.

### Les constats importants, et ce que ça change pour toi

| ID | Constat | Pour toi | Confiance | Déjà couvert |
|---|---|---|---|---|
| UB-3 | Blessures : « Ces informations restent sur cet appareil » est faux | tes gênes passent par iCloud (chiffrées) et figurent en clair dans l'archive d'export, alors que l'écran dit le contraire. | 95 | aucun (D-447 et D-464 ont changé la règle, pas le texte) |
| DT-2 | Série de constance, adhérence et succès jugés avec le seul cycle en cours | commencer un nouveau cycle change ta série passée, et peut donner ou retirer un succès. | 93 | Q-183 en partie (pauses des anciens cycles, pas l'objectif passé) |
| DT-3 | Écart de répétitions faux dans le résumé de fin de séance (exercices en durée, en distance, myo-reps) | une planche réussie s'affiche comme un gros échec à la fin de la séance. | 93 | aucun (non corrigé par #375, #358, #362) |
| UI-5 | Aujourd'hui : « Macros et dépense » ignore la cible du jour de repos | un jour de repos, si tu as une cible de repos, la carte et son détail affichent deux cibles différentes. | 93 | aucun |
| CO-3 | « Ressenti Dur la dernière fois » affiché sans ressenti Dur | l'app t'attribue un ressenti que tu n'as pas donné, et la vraie raison (RIR 1) n'est pas dite. | 92 | aucun |
| DT-1 | La semaine de décharge d'un cycle clos n'est plus reconnue : le bilan peut conseiller d'ajouter des séries | juste après la décharge, l'app peut dire « ajoute des séries » pour une semaine volontairement légère, et le texte copié ne signale pas la décharge. | 92 | aucun |
| SF-3 | Carte « Compléments » d'Aujourd'hui : lecture en échec = carte absente, comme si rien n'était à prendre | tu peux croire que tu n'as rien à prendre alors que l'app n'a pas pu lire tes compléments. | 92 | aucun |
| UI-3 | iPhone : l'import automatique Santé ne met pas à jour l'écran Aujourd'hui déjà ouvert | le matin, tu peux lire le score de récupération d'hier en croyant lire celui du jour. | 92 | aucun |
| TY-1 | « Charges tenues » dit « aucune charge proposée » alors que l'app a proposé des charges et qu'Ali les a acceptées | Progrès te dit que l'app ne t'a proposé aucune charge, alors que tu suis ses propositions à chaque séance. | 90 | aucun (#358 pour sa seule séance) |
| UI-1 | Série : une charge remise à sa valeur d'origine revient à la valeur annulée | une charge que tu as corrigée peut remonter toute seule et être validée fausse. | 90 | aucun |
| CO-2 | Couverture et onboarding : la dépense mesurée demande bien plus que ce qui est écrit | après deux semaines bien remplies, la dépense reste celle de la formule, alors que l'app annonçait le contraire. | 88 | aucun |
| DT-5 | Le cycle par défaut prescrit RIR 1, et RIR 1 bloque la hausse de charge | si tu respectes le RIR demandé et que tu le notes, la charge n'augmente plus à partir de la semaine 3. | 88 | aucun |
| SF-1 | Séance générée : gênes illisibles, les exercices à éviter sont proposés sans le dire | l'app peut te proposer un mouvement que tu as déclaré douloureux, sans prévenir. | 88 | aucun |
| SF-4 | Import automatique Raccourcis en échec : dit nulle part, et le score d'hier reste affiché en grand | le matin, tu peux lire le score d'hier en croyant que c'est celui d'aujourd'hui, sans savoir que l'import a raté. | 88 | aucun |
| CO-6 | Décharge des cycles de 4 et 6 semaines annoncée « moitié des séries » | la même semaine de décharge est décrite de deux façons selon l'écran. | 87 | aucun |
| SF-2 | Rappels de coucher, du matin et de compléments : un réglage illisible vaut « désactivé » et efface les rappels posés | tes rappels peuvent disparaître sans que rien ne le dise, et un réglage peut être écrasé. | 87 | aucun (D-804 : mesures seulement) |
| TE-1 | Le code Swift qui écrit le journal de synchro de l'iPhone n'est exécuté par aucun test | une erreur dans l'écriture de la synchro côté iPhone ne serait vue que sur ton iPhone, avec tes vraies données. | 85 | ADR 0011 ligne 1510, point 6 (limite assumée) |
| UI-2 | Séance : saisie non validée absente de l'écran après « Ajouter un exercice » ou « Remplacer » puis « Annuler » | ta saisie semble perdue, et valider sans regarder enregistre le mauvais chiffre. | 85 | aucun |
| UI-4 | Cycle : l'écran Programme ouvert ne suit pas la synchro et peut défaire un geste fait sur l'autre appareil | une pause ou une fin de cycle posée sur l'iPhone peut disparaître à cause d'un clic sur le PC. | 85 | aucun (#358 touche CycleView sans corriger) |
| UI-6 | Changer d'onglet ou de section efface un travail en cours sans prévenir | un appui sur la barre d'onglets peut effacer plusieurs minutes de saisie. | 80 | aucun (C-073 / D-356 : retour seulement ; BL-117 : fermeture de la recherche seulement) |
| UB-1 | Cardio : un suivi GPS retrouvé est écrasé après un refus de localisation | une sortie déjà enregistrée peut disparaître si tu touches « Démarrer » après avoir réglé la permission. | 80 | aucun (C-067, D-885, D-886 : autre cas) |
| DT-4 | Une « Séance proposée » terminée ne compte pas comme le jour du programme fait | l'app te redemande la séance que tu viens de faire. | 78 | aucun |
| CI-2 | La garde « suite verte » accepte un tag posé sur une branche jamais fusionnée | une erreur de tag peut livrer sur le PC et l'iPhone une version sans les derniers correctifs de main, ou avec un travail non fusionné, sans qu'aucun contrôle ne l'arrête. | 75 | aucun (complète C-172 / D-359) |
| SY-1 | « Restaurer » un conflit de suppression dit « restaurée » alors que la séance (ou l'aliment, la recette) reste supprimée ou incomplète | après avoir supprimé sur le PC une séance que tu venais de corriger sur l'iPhone, « Restaurer » annonce que c'est fait, mais la séance ne revient pas dans l'historique. | 75 | aucun |
| UI-7 | Profil : après une lecture en échec, « Enregistrer » efface le profil | cas rare, mais ton profil et ton objectif pourraient être effacés sur les deux appareils. | 55 | aucun |
| TA-1 | Date d'expiration de la signature probablement fausse après un simple « Actualiser » de SideStore | après un renouvellement sans mise à jour, l'app peut annoncer une expiration qui n'est plus vraie, et une vraie alerte devient moins crédible. | 50 | BL-185 et H-7 en partie |

## Méthode et limites

- Relevé par module avec les agents de pr-review-toolkit : code-reviewer, silent-failure-hunter, pr-test-analyzer, type-design-analyzer, comment-analyzer, code-simplifier ; sync-icloud pour la synchro.
- Puis passe à scores de confiance (0 à 100) par des relecteurs qui n’avaient pas écrit les constats. sync-icloud, coach-sportif, relecteur-nutrition et relecteur-recuperation ont jugé ceux de leur domaine. Gravité et confiance affichées : celles de la relecture. Sous 50, le constat est écarté ; de 50 à 60, à confirmer avant tout ticket.
- Non lus ou lus en partie : zones citées en fin de rapport.

## Base et migrations (src/db)

### SF-10 — workoutRepository.ts contient un octet NUL : les recherches texte le sautent

- **Gravité : mineur** · confiance 100 · aussi relevé sous SI-15
- Fichier : src/db/repositories/sql/workoutRepository.ts:456
- Preuve : le séparateur de clé de `latest.set(...)` est un octet NUL écrit tel quel dans le source (1 occurrence). `grep` répond « Binary file … matches » sans montrer les lignes. Toute recherche ou relecture par grep sans `-a` ignore donc le contenu du plus gros dépôt d'entraînement. Aucun effet à l'exécution. Non vérifié : si une garde du dépôt passe par grep.
- Pour Ali : rien de visible ; un défaut dans ce fichier peut échapper à un contrôle.
- Correction proposée : écrire la séquence d'échappement `\u0000` à la place de l'octet.
- Couvert par : aucun
- Relecture (confirmé) : Un octet NUL compté dans workoutRepository.ts, et grep répond « Binary file matches » pendant cette relecture. Aucun effet à l'exécution.

### CO-8 — Nuit trop courte ou sommeil absent : « Pas assez de nuits » / « En apprentissage »

- **Gravité : mineur** · confiance 90
- Fichier : src/db/repositories/sql/recoveryRepository.ts:95 (`storedReason`) ; src/domain/recovery/recoveryScore.ts:42-44 ; src/features/recovery/display.ts:16 ; src/i18n/fr.recovery.ts:41-42
- Preuve (non exécuté) : base complète, nuit de 170 min : `measure_missing_sleep`, rangé en base sous `baseline_incomplete`. À la lecture, `recoveryDial` renvoie `learning` avec `nights: learningNights` sur 14 : l'écran annonce un apprentissage, même à 14 nuits. La phrase « Sommeil non mesuré » (ligne 41) n'est jamais atteinte depuis la base.
- Pour Ali : après une nuit très courte, l'app te dit qu'elle apprend encore, au lieu de dire que le sommeil de la nuit est inutilisable.
- Correction proposée : élargir le CHECK et l'énumération publiée à la prochaine migration de récupération ; d'ici là, ne pas dire « apprentissage » quand `learningNights` atteint le minimum.
- Couvert par : D-92 (limite connue)
- Relecture (nuancé) : relecteur-recuperation : le rangement de la raison est voulu, le texte affiché est faux. Cas étroit, aucun score faux.

### TY-7 — Rouvrir une série de distance en séance perd la valeur d'avant

- **Gravité : mineur** · confiance 88
- Fichier : src/db/repositories/sql/workoutRepository.ts:883 (à comparer à la ligne 1072)
- Preuve (non exécuté) : `unvalidateSet` écrit `serializeCorrectedFrom({ reps, loadKg, durationSec, rir })`, sans `distanceM` ni `sides`, que `correctSet` garde. Scénario : marche du fermier validée à 40 m, rouverte, revalidée à 50 m. L'historique affiche « corrigée » au lieu de « corrigée : 40 → 50 m » (HistorySetRow.tsx, `from.distanceM === undefined ? null : …`).
- Pour Ali : l'historique dit que la série a été corrigée, sans dire l'ancienne distance.
- Correction proposée : une seule fonction qui construit la valeur d'avant, utilisée aux deux endroits.
- Couvert par : aucun
- Relecture (confirmé) : coach-sportif : unvalidateSet omet distanceM et les côtés, correctSet les garde. Vaut donc aussi pour le gauche / droite.

### DB-1 — Le tracé GPS reste sur l'iPhone quand la séance cardio est supprimée depuis le PC

- **Gravité : mineur** · confiance 85
- Fichier : src/db/repositories/sql/cardioRepository.ts:102-106 ; src/db/repositories/sql/syncRepository.ts:341-347 ; src/db/migrations/0018_cardio.ts (table `cardio_track`, sans clé étrangère ni déclencheur)
- Preuve (non exécuté) : 1. séance GPS enregistrée sur l'iPhone (ligne dans `cardio_track`). 2. suppression sur le PC : `remove` y efface le tracé local (il n'y en a pas) et publie `deleted_at`. 3. l'iPhone applique `deleted_at` par le moteur, qui n'appelle pas `remove` ; plus tard la purge fait seulement `DELETE FROM cardio_session` (`deleteRows`). Aucun code n'efface alors `cardio_track` : le seul nettoyage d'orphelins est dans `dataResetRepository.wipe` (« Repartir de zéro »). La séance n'étant plus listée, le tracé n'est plus supprimable à la main. Même effet pour une suppression par import (`exportImportRepository.softDelete`). Second cas, plus rare : `remove` fait UPDATE puis DELETE hors transaction (contrairement à `add`, qui utilise `atomic`) ; app tuée entre les deux = tracé orphelin, et un nouvel appel sort dès `if (!(await read(id))) return`.
- Pour Ali : supprimer une sortie depuis le PC laisse ses positions GPS dans la base de l'iPhone et dans les sauvegardes de cette base, sans que rien ne le dise.
- Correction proposée : effacer les tracés dont la séance est absente ou supprimée (à l'ouverture de Cardio ou après l'application de la synchro) ; passer `remove` dans `atomic`. Attention à la restauration d'une suppression : fixer le moment de l'effacement.
- Couvert par : aucun
- Relecture (confirmé) : sync-icloud (confiance non donnée ; auteur du constat : 85) : rien n'efface cardio_track après un deleted_at reçu, contraire à D-221. Effacer à la purge, pas dès la suppression ; délai d'au moins 30 jours à faire choisir par Ali.

### DB-4 — Réglages de progression et retour de charge : aucun signal de synchro, commentaire périmé

- **Gravité : mineur** · confiance 85
- Fichier : src/db/repositories/sql/index.ts:48-49 ; appelants src/features/training/library/ProgressionTuning.tsx:59 et RevertPrescription.tsx:62-63
- Preuve (non exécuté) : le commentaire dit « Tables locales en 0.3.0 (aucune capture) : pas de signal de synchro », mais la migration 0006 publie `progression_profile` et `recommendation_decision`. `saveConfigOverrides`, et `recordDecision` sur une séance close, remplissent `sync_outbox` par déclencheur sans appeler `notifyLocalWrite`. Le cycle à 3 s (`LOCAL_WRITE_DEBOUNCE_MS`) ne part pas ; la publication attend le cycle périodique de 25 s ou le masquage de l'app. Aucune donnée perdue.
- Pour Ali : ces deux gestes arrivent sur l'autre appareil jusqu'à environ 25 s plus tard que les autres.
- Correction proposée : `signalingWrites(…, ['saveConfigOverrides', 'recordDecision'])` et commentaire corrigé (un signal de trop pendant une séance ouverte est sans effet publié).
- Couvert par : aucun
- Relecture (confirmé) : sync-icloud (confiance non donnée ; auteur du constat : 85) : aucune perte, retard jusqu'à 25 s plus 5 s de sondage. Ne lever le signal pour recordDecision que si la séance est close.

### TY-6 — Décharge modifiée par Ali sur un exercice assisté personnalisé : reconnue à l'envers

- **Gravité : mineur** · confiance 80
- Fichier : src/db/repositories/sql/progressionRepository.ts:142 ; aussi lu par src/db/repositories/sql/workoutRepository.ts:457
- Preuve (non exécuté) : `return row.accepted === 1 || (… row.chosen_load_kg <= p.loadKg + 1e-9);`. Pour un assisté, la décharge garde l'assistance (D-273, D-284). Décharge proposée à 30 kg d'assistance, Ali choisit « Modifier » à 40 kg (plus facile) : `40 <= 30` faux, la séance allégée devient une séance normale et sert de référence. S'il choisit 20 kg (plus dur) : comptée comme décharge et écartée.
- Pour Ali : après une semaine légère encore allégée à la main, la proposition suivante peut partir de cette séance légère.
- Correction proposée : inverser la comparaison pour un exercice assisté (information à passer à la fonction). La traction assistée du catalogue n'est pas touchée.
- Couvert par : aucun
- Relecture (confirmé) : coach-sportif : comparaison <= fausse pour une assistance. Seulement un exercice personnalisé en load-reps.

### DB-2 — Au-delà de 200 séances cardio, les plus anciennes disparaissent de la liste sans le dire

- **Gravité : mineur** · confiance 75
- Fichier : src/db/repositories/sql/cardioRepository.ts:22 et 58-59 ; src/features/cardio/CardioView.tsx:138 et 440
- Preuve (non exécuté) : 201 séances vivantes ; `list()` attendu 201, obtenu 200. `LIST_MAX` borne aussi une limite demandée plus grande (`Math.min(LIST_MAX, …)`), et le dépôt n'a pas de pagination, contrairement aux séances de musculation (`LIMIT ? OFFSET ?`). L'écran affiche `load.sessions` entier, sans mention de coupure.
- Pour Ali : à 3 séances par semaine, les plus anciennes ne sont plus visibles, modifiables ni supprimables après environ 15 mois ; elles restent en base.
- Correction proposée : pagination « Plus anciennes », comme l'historique, ou au moins une mention de la limite.
- Couvert par : aucun
- Relecture (confirmé) : LIST_MAX = 200 borne aussi une limite plus grande, sans pagination, et CardioView appelle list() sans mention de coupure. Effet seulement après 200 séances cardio ; rien n'est effacé.

### DB-3 — Un seul résumé de récupération au contenu inconnu fait échouer toute la lecture

- **Gravité : mineur** · confiance 70
- Fichier : src/db/repositories/sql/recoveryRepository.ts:49-52 et 245-247 ; src/db/parse/recoveryJson.ts:28-32 ; src/features/recovery/RecoveryToday.tsx (`read`)
- Preuve (non exécuté) : la synchro accepte tout JSON valide pour `contributors` (`isValidValue`, type `json`, src/domain/sync/syncTables.ts:954). Le dépôt, lui, refuse une clé hors `hrv`, `resting_hr`, `sleep` : `parseContributors` rend `null`, `toDay` lève `invalid`, et `rows.map(toDay)` perd toute la période. Scénario : l'iPhone est mis à jour vers une version qui ajoute un contributeur, le PC ne l'est pas encore ; `latestDay()` et `listDays()` échouent sur le PC. Une clé d'explication inconnue est au contraire ignorée, et les décisions illisibles de progression sont sautées (I4-08).
- Pour Ali : si le PC a une version de retard, la carte Récupération, les tendances et le bilan du mois peuvent tomber en erreur à cause d'un seul jour. Aucun cas actuel : les deux appareils à la même version ne le produisent pas.
- Correction proposée : ignorer un contributeur inconnu, et sauter puis signaler une ligne illisible dans `listDays`. À faire avant tout ajout de contributeur.
- Couvert par : aucun
- Relecture (confirmé) : sync-icloud : la synchro accepte à raison tout JSON lisible, la lecture échoue sur une clé inconnue ; corriger côté lecture seulement. relecteur-recuperation (confirmé, mineur, 80) : le recalcul de tous les jours s'arrêterait aussi sur l'iPhone.

### DB-5 — Décisions lues par séance sans index

- **Gravité : mineur** · confiance 50
- Fichier : src/db/migrations/0005_progression.ts:53 (seul index : `exercise_id, decided_at`) ; requêtes src/db/repositories/sql/workoutRepository.ts:451, 980, 1006, 1088 et progressionRepository.ts:371 et 384 ; déclencheur de clôture src/db/migrations/0006_progression_sync.ts:85-90
- Preuve (non exécuté, aucun `EXPLAIN QUERY PLAN` ni mesure) : ces requêtes filtrent `recommendation_decision` par `workout_id`, colonne sans index : table parcourue en entier (sauf progressionRepository.ts:371, qui peut passer par `exercise_id`). La lecture de workoutRepository.ts:451 (`pastMetaFor`) sert à `summary`, relancé après chaque série validée (`announceRecords`, src/features/training/session/ActiveSession.tsx). Même manque pour `workout_set.technique_parent_id` (workoutRepository.ts:256 et 905).
- Pour Ali : rien aujourd'hui ; un ralentissement progressif de la validation des séries est possible après plusieurs années d'historique.
- Correction proposée : index `recommendation_decision(workout_id)`, et index partiel sur `technique_parent_id`, à joindre à la prochaine migration, après mesure.
- Couvert par : aucun
- Relecture (nuancé) : Le seul index est bien (exercise_id, decided_at). Aucune mesure ne montre une lenteur et la table reste petite pour un seul utilisateur : à joindre à une migration future, après mesure.

## Documents

### CO-16 — PRD et matrice : règles périmées qui contredisent le code et les décisions

- **Gravité : mineur** · confiance 90
- Fichier et preuve :
  - docs/prd/19-plugins-swift-et-contrat-ios.md:32 exige `NSHealthUpdateUsageDescription` ; scripts/ios/plist-contract.json:76 l'interdit. L'ajouter ferait échouer le contrat.
  - docs/prd/16-recuperation-src-domain-recovery-plugin-healthkit-i5.md:21-22 liste `healthkit_write_workout`, `healthkit_write_body_mass`, `delete_sample`, alors que la ligne 17 et D-860 disent « aucune écriture » ; docs/prd/15-nutrition-adaptative-src-domain-nutrition-i4.md:49 garde « Écriture Apple Santé » ; docs/capability-matrix.md:40 laisse H-3c `UNVERIFIED` au lieu de « sans objet » (D-860).
  - docs/prd/16-…:32 : Exertion du cardio par zones de FC ; code et D-220 / D-505 : minutes × ressenti.
  - docs/prd/11-moteur-de-progression-src-domain-training.md:35 : charge de départ « niveau × standards × 0,9 » ; D-72 et D-414 : saisie par Ali. Ligne 34 : `minSetsForConfident: 3`, absent du code.
  - docs/prd/12-generation-de-seance-et-mesocycle-src-domain-training-i3.md:7 : « muscles ≥ 80 % » ; D-318 (4) et `RECOVERY_SPLIT_CONFIG` : 50 %.
  - docs/prd/09-synchronisation-pc-iphone.md:32 : `cardio_session` publiée avec « tracé compressé » ; D-222 et l'écran : le tracé reste sur l'iPhone. Suivre le PRD publierait des positions.
  - docs/prd/22-securite-journaux-cle-api.md:13 : verrou Face ID « activation différée » ; docs/capability-matrix.md:62 : activation levée pour l'iPhone le 20/11.
- Pour Ali : rien à l'écran ; un agent qui suit ces lignes coderait l'inverse de tes décisions.
- Correction proposée : une passe documentaire qui amende ces lignes en citant la décision.
- Couvert par : D-860, D-220, D-505, D-1335
- Relecture (confirmé) : relecteur-recuperation (lignes du § 16) : écritures Santé et zones de FC encore au PRD. relecteur-nutrition (§ 15.5 : confirmé, mineur, 85) : « Écriture Apple Santé » contraire à D-860.

## Natif et plateforme

### TA-1 — Date d'expiration de la signature probablement fausse après un simple « Actualiser » de SideStore

- **Gravité : important** · confiance 50
- Fichier : src-tauri/src/signing.rs:229 (lecture à côté de l'exécutable) et :198 ; hypothèse écrite en :3-4 et dans docs/adr/0013-iphone-gestes-verrouillage-expiration.md § 3.1 (« SideStore »)
- Preuve : scénario, non exécuté, à confirmer sur l'iPhone.
  1. L'app est installée ; `embedded.mobileprovision` du paquet expire le jour J.
  2. À J-2, « Actualiser » dans SideStore, sans nouvelle version.
  3. Le code suppose que le fichier du paquet est réécrit « à l'installation et à chaque actualisation ». Or, dans AltStore (projet dont SideStore est issu, `AppManager.swift`, branche develop, consulté le 22/12), le cas `.refresh` ne re-signe et ne réinstalle le paquet que si le certificat a changé, si `needsResign` est vrai, si l'app de sauvegarde est présente ou si le serveur local ne sait pas actualiser ; sinon il n'installe que les profils (`FetchProvisioningProfilesOperation`, `RefreshAppOperation`). Le fichier lu par Spartiate garderait donc l'ancienne date.
  4. Attendu : « Expire le J+5 ». Obtenu si SideStore fait de même : « Expire le J », puis bandeau « expire dans… » et « expirée » alors que l'app fonctionne ; l'alerte reste programmée pour l'ancienne date.
- Limite : le code actuel de SideStore est réorganisé, le fichier équivalent n'a pas pu être lu ; comportement déduit d'AltStore. La matrice (docs/capability-matrix.md:21) dit « renouvellement non constaté » ; les dates constatées suivent des mises à jour, qui réécrivent bien le paquet.
- Pour Ali : après un renouvellement sans mise à jour, l'app peut annoncer une expiration qui n'est plus vraie, et une vraie alerte devient moins crédible.
- Correction proposée : d'abord le constat (noter « Expire le … » avant et après un « Actualiser » sans mise à jour). S'il confirme : dire dans l'app que la date est celle de la dernière installation (« SideStore fait foi »), corriger le commentaire et l'ADR 0013.
- Couvert par : BL-185 et H-7 en partie
- Relecture (nuancé) : Le code lit seulement embedded.mobileprovision du paquet, et l'ADR 0013 suppose sa réécriture à chaque actualisation, sans preuve. Le comportement de SideStore est déduit d'AltStore : à constater sur l'iPhone avant toute correction.

### TA-4 — La sauvegarde d'avant migration s'exécute sur le fil principal

- **Gravité : mineur** · confiance 75
- Fichier : src-tauri/src/backup.rs:2095
- Preuve : `pub fn backup_database_before_migration(...)` n'est pas `async` ; Tauri exécute une telle commande sur le fil principal. Elle fait `VACUUM INTO`, `sync_all`, renommage et purge. `daily_backup`, `check_backup` et `restore_backup` (:2143, :2199, :2228) passent par `async` et `spawn_blocking`. Non exécuté, durée non mesurée ; elle croît avec la base, photos comprises.
- Pour Ali : au premier lancement d'une version qui change le schéma, la fenêtre peut se figer le temps de la copie. Sur l'iPhone, un gel long exposerait à une fermeture par iOS ; la base d'origine resterait intacte (copie vers `.tmp` puis renommage).
- Correction proposée : la passer en `async` avec `spawn_blocking`, comme les trois autres.
- Couvert par : aucun
- Relecture (confirmé) : Commande synchrone, donc exécutée sur le fil principal par Tauri, avec VACUUM INTO et fsync. Seulement aux migrations ; gel non mesuré, sans doute bref sur une petite base, et base d'origine intacte.

### TA-2 — « Installer et redémarrer » (PC) ferme l'app sans le dernier cycle de synchro que fait « Quitter »

- **Gravité : mineur** · confiance 70
- Fichier : src/platform/desktop/tauriDesktop.ts:86 ; appelant src/features/updater/updaterStore.ts:125
- Preuve : scénario, non exécuté. `await update.downloadAndInstall(...)` : sous Windows, `tauri-plugin-updater` 2.13.1 (`src/updater.rs:979`) lance l'installeur puis appelle `std::process::exit(0)`. `desktop://quitting` n'est jamais émis, donc `onQuitting` (src/features/app/desktop.ts:83 : attente des écritures en file, puis `syncBeforeQuit`) ne tourne pas ; `relaunchApp()` ligne 94 n'est pas atteint. L'ADR 0006 (avenant « Quitter ») exige pourtant ce dernier cycle.
  Exemple : modifier un programme sur le PC, cliquer aussitôt « Installer et redémarrer » : la modification n'est publiée qu'au cycle suivant la réouverture, par la nouvelle version, éventuellement avec un `sv` plus récent (la situation décrite dans BL-189, trou 1). Rien n'est perdu en base : les écritures déjà validées dans SQLite restent.
- Pour Ali : un changement fait juste avant la mise à jour du PC arrive plus tard sur l'iPhone, pas du tout tant que le PC n'est pas rouvert.
- Correction proposée : séparer `download()` et `install()` ; entre les deux, attendre les écritures et `syncBeforeQuit` (mêmes 4,5 s). Vérifier que la permission updater couvre les deux commandes.
- Couvert par : aucun
- Relecture (nuancé) : sync-icloud : exact, mais seules les écritures des dernières secondes sont concernées et l'installeur doit relancer l'app. Correction valable, effet réel faible.

### TA-3 — Sauvegarde de plus de 512 Mo créée avec succès, puis refusée comme « corrompue » à la restauration

- **Gravité : mineur** · confiance 62
- Fichier : src-tauri/src/backup.rs:51 et :919 (plafond) ; :468 et :524 (créations sans contrôle)
- Preuve : test qui échouerait, non exécuté : base de 513 Mio ; `create_daily_backup` rend `created: true` ; attendu : `check_backup_file` accepte le fichier, ou la création avertit ; obtenu : `corrupt`, « sauvegarde de plus de 512 Mo ». La liste montre alors un résumé vide (:627).
  Les photos de progression sont dans la base (2 Mo au plus chacune, src/domain/bodyProgress/measurements.ts:79) et leurs octets ne sont pas synchronisés (D-99) : les sauvegardes locales sont leur seul autre exemplaire. Il faudrait au moins 256 photos de taille maximale, bien plus en pratique.
  Effet voisin, sans seuil : jusqu'à 14 + 5 + 3 copies complètes (backup.rs:34, :38, :42), photos comprises ; 50 Mo de photos peuvent occuper environ 1,1 Go sur l'iPhone.
- Pour Ali : avec beaucoup de photos, les sauvegardes sembleraient bonnes mais ne pourraient plus être restaurées.
- Correction proposée : contrôler la taille à la création et avertir avant le plafond (par exemple à 400 Mo) ; code `too-large` distinct de `corrupt`.
- Couvert par : aucun (ADR 0009 : plafond seulement)
- Relecture (confirmé) : Plafond de 512 Mo contrôlé à la vérification, jamais dans create_migration_backup ni create_daily_backup. Seuil très lointain (au moins 256 photos au maximum de 2 Mo).

## Règles métier (src/domain)

### DT-3 — Écart de répétitions faux dans le résumé de fin de séance (exercices en durée, en distance, myo-reps)

- **Gravité : important** · confiance 93 · aussi relevé sous SI-2
- Fichier : src/domain/training/summaryGap.ts:47 (et 35, 51 pour les mini-séries) ; appel src/features/training/session/WorkoutSummary.tsx:83-88
- Preuve (non exécuté) : `(s.reps ?? 0) - (reps[i] ?? reps[reps.length - 1] ?? 0)`. Pour `time` et `distance`, la décision garde des secondes ou des mètres dans `reps` (ExerciseProgression.tsx, `timedValue`, `distanceValue`), et la série faite a `reps: null` (SetRow.tsx, `validate`).
  - Planche, proposition 45 s × 3 acceptée et tenue 45 s × 3 : attendu « comme prévu », obtenu −135, affiché « 135 répétitions de moins que prévu ».
  - Myo-reps : les mini-séries sont dans `own`. Activation 12 réussie (cible 12) puis 3 mini-séries de 4 : obtenu −24, et 4 séries prévues au lieu de 1.
- Pour Ali : une planche réussie s'affiche comme un gros échec à la fin de la séance.
- Correction proposée : exclure les séries à `techniqueParentId` ; comparer `durationSec` ou `distanceM` selon la métrique, avec un texte en secondes ou en mètres, sinon `repsDelta: null`.
- Couvert par : aucun (non corrigé par #375, #358, #362)
- Relecture (confirmé) : coach-sportif : s.reps ?? 0 comparé à des secondes ou des mètres ; −135 et −24 recalculés. Les mini-séries décalent aussi le rang des séries suivantes.

### TY-1 — « Charges tenues » dit « aucune charge proposée » alors que l'app a proposé des charges et qu'Ali les a acceptées

- **Gravité : important** · confiance 90
- Fichier : src/domain/training/progressStats.ts:341-343 ; src/domain/training/session.ts:258 ; src/features/training/session/ExerciseProgression.tsx:324 ; src/features/progress/TrainingProgress.tsx:89, 209
- Preuve (non exécuté) : `prescriptionAdherence` ne connaît la charge proposée que par `set.targetLoadKg`. Une séance lancée depuis une routine crée ses séries avec `targetLoadKg: null` (session.ts:258). Accepter la proposition écrit la charge réalisée, jamais la cible : `workouts.updateSet(s.id, … { loadKg, reps: value })`. La charge proposée ne vit que dans `recommendation_decision`, que cette fonction ne lit pas. Relevé des écritures de `target_load_kg` : séance copiée, remplacement avec estimation, échauffement, mini-séries, série ajoutée ; aucune à l'acceptation. Scénario : 4 semaines de séances de routine, « Accepter » à 80 kg à chaque fois, toutes les séries faites à 80 kg. Attendu : charges tenues 100 %. Obtenu : `loadsProposed = 0`, `loadsPercent = null`, texte « Charges tenues : aucune charge proposée sur la période. » (src/i18n/fr.trainingProgress.ts:44). Même cause dans le replay (src/domain/training/replay.ts:107-110) : « Charge : 80 kg — sans cible » (fr.workoutReplay.ts:15). Le résumé de fin de séance, lui, lit la décision (summaryGap.ts:38). Les tests posent `targetLoadKg: 60` à la main (progressStats.prescription.test.ts:41) et ne voient pas l'écart.
- Pour Ali : Progrès te dit que l'app ne t'a proposé aucune charge, alors que tu suis ses propositions à chaque séance.
- Correction proposée : passer à `prescriptionAdherence` et au replay la charge retenue ou proposée de la décision (comme `GapTarget`), avec repli sur `targetLoadKg`. Choisir avec Ali entre charge proposée et charge retenue quand il a modifié. Test depuis une vraie séance de routine avec décision acceptée.
- Couvert par : aucun (#358 pour sa seule séance)
- Relecture (confirmé) : coach-sportif : targetLoadKg null au départ d'une routine et d'une séance proposée, et decide n'écrit que la charge faite. D-456 ne prévoit pas ce vide.

### DT-5 — Le cycle par défaut prescrit RIR 1, et RIR 1 bloque la hausse de charge

- **Gravité : important** · confiance 88
- Fichier : src/domain/training/prescribe.ts:246 et 414-416 ; src/domain/training/config.ts:93 (`hardRirAtMost: 1`), 361-366 (`mesoWeeks: 5`, `rirStart: 3`, `rirEnd: 1`) ; src/domain/training/mesocycle.ts (`workWeekPlan`)
- Preuve (non exécuté) : cycle de 5 semaines : RIR cible 3, 2, 1, 1 puis décharge. Semaine 3, séance proposée à RIR 1 ; Ali fait 10-10-10 en haut de plage et saisit RIR 1, comme demandé. `minRir <= hardRirAtMost` donne `hard`, donc `hold-hard` : même charge. Idem semaine 4. `targetRir` est pourtant lu dans l'historique, sans effet sur `hard`.
- Pour Ali : si tu respectes le RIR demandé et que tu le notes, la charge n'augmente plus à partir de la semaine 3.
- Correction proposée : question à Ali ; par exemple ne bloquer que si le RIR réalisé est SOUS le RIR cible, ou si « Dur » est choisi.
- Couvert par : aucun
- Relecture (confirmé) : coach-sportif (confirmé pour la règle) : code conforme au PRD § 11.2 (5), en conflit avec § 12.5. Option B recommandée (comparer au RIR demandé), par une Q-.

### DT-6 — Équilibre des mouvements : chaque mini-série compte pour une série

- **Gravité : mineur** · confiance 96 · aussi relevé sous SI-5
- Fichier : src/domain/training/movementBalance.ts:51
- Preuve (non exécuté) : le filtre `!set.done || !config.volumeSetKinds.includes(set.setKind)` n'a pas l'exclusion `techniqueParentId` de `weeklyMuscleVolume` (progressStats.ts:100). Une série myo-reps de 1 + 4 donne 5 séries de poussée au lieu de 1 (D-1219).
- Pour Ali : la part poussée / tirage est faussée par les myo-reps.
- Correction proposée : celle de #375 (`volumeUnits`, déjà lue sur origin/MYO-1912).
- Couvert par : PR #375
- Relecture (confirmé) : coach-sportif : pas de filtre techniqueParentId. Corrigé par #375 ; coefficient ⅔ et rest-pause (D-1353, D-1354) pas encore dans la branche lue.

### CO-14 — Commentaire de `prescribeUnloaded` contraire au code

- **Gravité : mineur** · confiance 93
- Fichier : src/domain/training/prescribe.ts:502-517, surtout 515-516
- Preuve : « Fatigue, stagnation et position ne s'appliquent pas » ; la même fonction calcule `stallOptions` (736) et `positionFactor` (741), et réduit les valeurs (743). L'en-tête cite `bodyweight-reps` et `time`, pas `distance` (D-900).
- Pour Ali : rien aujourd'hui ; un agent pourrait retirer ou doubler une règle en croyant le commentaire.
- Correction proposée : récrire le point 4 selon BL-112 et ajouter `distance`.
- Couvert par : aucun
- Relecture (confirmé) : coach-sportif : le code applique fatigue, stagnation et position (D-539).

### CO-15 — `positionDiscount` dit « appliqué par la génération (I3) »

- **Gravité : mineur** · confiance 93
- Fichier : src/domain/training/config.ts:50
- Preuve : les seuls usages sont dans `prescribe.ts` (`positionMultiplier`, 38 ; 316 et 741), dont le commentaire dit « appliqué par `prescribe` (REV-01 constat 6) ».
- Pour Ali : rien aujourd'hui ; risque de décote appliquée deux fois si un agent suit le commentaire.
- Correction proposée : « appliqués par `prescribe` ».
- Couvert par : aucun
- Relecture (confirmé) : coach-sportif : seul prescribe.ts lit positionDiscount.

### DA-2 — Le check-in peut proposer une cible de repos dont les macros dépassent les kcal

- **Gravité : mineur** · confiance 90
- Fichier : src/domain/nutrition/checkIn.ts:126-133 ; src/domain/nutrition/restDay.ts:38 (`carbFor`) et `shiftTarget`
- Preuve (non exécuté) : 80 kg, entraînement 2 160 kcal (P 160, L 80, G 200), repos 1 400 kcal (P 160, L 80, G 10), ajustement de −150 kcal, plancher 1 200. `bounded(plan.rest)` appelle `shiftTarget` : kcal = 1 250, `carbFor` borne les glucides à 0, P et L inchangés.
  Attendu (D-550) : jamais de kcal sans rapport avec les macros. Obtenu : 1 250 kcal affichées pour 4 × 160 + 9 × 80 = 1 360 kcal de macros.
  L'alerte `macros-infeasible` (checkIn.ts:213) n'est évaluée que sur la moyenne hebdomadaire. `restTargetFromGap` a été corrigée pour ce cas, `shiftTarget` non.
- Pour Ali : un jour de repos, la cible de calories et celles de protéines et lipides peuvent être impossibles à tenir ensemble.
- Correction proposée : dans `bounded`, si P et L dépassent les kcal, appliquer la règle de D-550 (kcal recalculées, ajustement signalé) ou rendre l'alerte `macros-infeasible`.
- Couvert par : C-037 / D-550 en partie
- Relecture (confirmé) : relecteur-nutrition : recalculé, 110 kcal d'écart au jour de repos, contraire à D-550. La correction change la moyenne (D-272) : à soumettre par Q-.

### DA-3 — Export complet : le rythme de l'objectif manque dans le CSV du profil

- **Gravité : mineur** · confiance 90
- Fichier : src/domain/exportImport/fullExport.ts:126 et :213
- Preuve (non exécuté) : profil avec `goalRateKg` = 0,5. `data.json` écrit `goal_rate_kg` (archive.ts:256) ; `csv/profile.csv` s'arrête à `units` (`rows = p ? [[p.id, p.sex, p.birthYear, p.heightCm, p.goal, p.experience, p.units]] : []`). `contenu.json` et docs/export-complet.md ne listent pas non plus la colonne.
- Pour Ali : en ouvrant l'export dans un tableur, tu ne vois pas ton rythme de perte ou de prise.
- Correction proposée : ajouter la colonne en fin de table et dans docs/export-complet.md ; vérifier la règle de version du format.
- Couvert par : aucun
- Relecture (confirmé) : relecteur-nutrition : goal_rate_kg absent du CSV du profil, présent dans data.json.

### DT-10 — Résumé copié pour Claude : mini-séries présentées comme des séries normales

- **Gravité : mineur** · confiance 90 · aussi relevé sous SI-7
- Fichier : src/domain/review/weekSummary.ts:29, 106 et 117-125
- Preuve (non exécuté) : `WeekSummarySetInput` ne contient pas `techniqueParentId` ; `keptSet` garde les mini-séries. Une série myo-reps 12 puis 4-4-4 sort en 4 séries à la même charge, et `setCount` vaut 4 (D-1219 : 1 série).
- Pour Ali : l'analyse faite à partir du texte croit que tu as fait 3 séries très faibles.
- Correction proposée : regrouper « 12 + 4 + 4 + 4 (myo-reps) » et compter une série.
- Couvert par : aucun (non corrigé par #375)
- Relecture (confirmé) : coach-sportif : keptSet ignore les mini-séries. La règle à appliquer est D-1353 / D-1354, plus D-1219.

### DT-7 — Copier une séance perd la distance ; le replay la dit « sans valeur »

- **Gravité : mineur** · confiance 88
- Fichier : src/domain/training/session.ts:290 ; src/domain/training/replay.ts:115-118
- Preuve (non exécuté) : `const target = s.setKind === 'timed' ? s.durationSec : s.reps;`. Marche du fermier 24 kg × 40 m : série `work`, `reps: null`, `distanceM: 40`. Copie : cible attendue 40, obtenue `null` ; le texte « Dernière fois : 24 kg · 40 m » (SetRow.tsx) ne peut jamais s'afficher. Replay : `measure = 'reps'`, `actual = null`, donc `noValue`.
- Pour Ali : en recopiant une séance avec un porté, tu ne vois plus la distance de la dernière fois.
- Correction proposée : lire `distanceM` quand `reps` et `durationSec` sont absents, dans les deux fonctions.
- Couvert par : aucun
- Relecture (confirmé) : coach-sportif : planFromPastWorkout et effortOf ignorent distanceM. Deux exercices concernés.

### CO-7 — Portés (distance) : « Charge réduite » alors que ce sont les mètres

- **Gravité : mineur** · confiance 85
- Fichier : src/domain/training/explain.ts:100, 235 et 287 ; src/domain/training/prescribe.ts:742-759 ; src/i18n/fr.progression.ts:101
- Preuve (non exécuté) : `isUnloaded` ne contient que `bodyweight-reps` et `time`. Pour `distance`, `prescribeUnloaded` réduit les valeurs (`cutValues`, donc les mètres) et garde la charge, mais la note choisie est `notePosition` : « Charge réduite de 7 % : 2ᵉ exercice de ce muscle ». `constraintAlerts` ne s'arrête pas non plus pour `distance` et peut dire « charge réduite » à charge maintenue.
- Pour Ali : sur un porté, l'app dit avoir baissé le poids alors qu'elle a raccourci la distance.
- Correction proposée : traiter `distance` comme `sameValues` dans la note et les alertes, avec une note « Distance réduite de {cut} % ».
- Couvert par : aucun
- Relecture (nuancé) : coach-sportif : note de position fausse, alerte seulement avec une seconde contrainte. En décharge, la charge d'un porté baisse bien ; deux exercices.

### DA-4 — Import manuel du poids : un fichier long garde les pesées les plus anciennes

- **Gravité : mineur** · confiance 85
- Fichier : src/domain/health/shortcutWeights.ts:43
- Preuve (non exécuté) : fichier de 1 500 pesées triées « Plus ancien en premier », comme le demande le guide (partie A). `lines.slice(0, MAX_LINES)` avec `MAX_LINES = 1000` lit les 1 000 premières : les 500 plus récentes sont ignorées. Le guide (docs/guide-raccourcis-sante.md:34) promet l'inverse et une autre limite : « au-delà de 10 000 lignes, Spartiate garde les plus récentes, lues par la fin ». L'autre lecteur a été corrigé (D-348), pas celui-ci.
- Pour Ali : si tu importes à la main plusieurs années de pesées, les dernières manquent.
- Correction proposée : lire les dernières lignes, avec la même limite que l'autre lecteur, et corriger le texte `shortcutTruncated` (src/i18n/fr.health.ts:31).
- Couvert par : C-052 / D-348 en partie
- Relecture (confirmé) : relecteur-nutrition : slice(0, 1000) garde les plus anciennes avec le tri du guide. Irréaliste sur 30 jours et troncature dite, mais elle contredit le guide.

### DT-9 — Durée 0 pour une séance oubliée après une pause reprise

- **Gravité : mineur** · confiance 85
- Fichier : src/domain/training/closure.ts:85 ; src/domain/training/pause.ts:57 ; src/domain/training/staleSession.ts:45-48
- Preuve (non exécuté) : début 18:00, dernière série 18:50, pause 18:55 à 20:00 reprise sans nouvelle série, « Terminer » le lendemain. Fin = 18:50 ; durée = 50 min − 65 min de pause, bornée à 0. Attendu : 50 min. Une pause encore en cours est bien traitée ; seule la pause déjà cumulée pose problème.
- Pour Ali : la séance s'affiche à 0:00 dans l'historique et le résumé.
- Correction proposée : prendre la fin de la dernière pause comme dernière activité, ou ne retirer que les pauses antérieures à la fin (exige de garder leurs instants).
- Couvert par : aucun
- Relecture (nuancé) : coach-sportif : exact, seulement si la dernière activité date de plus de 24 h ; « le lendemain » ne suffit pas toujours.

### TY-5 — « Charges tenues » : sens inversé pour les tractions assistées

- **Gravité : mineur** · confiance 85
- Fichier : src/domain/training/progressStats.ts:343 ; appel src/features/progress/TrainingProgress.tsx:89
- Preuve (non exécuté) : `set.loadKg >= set.targetLoadKg` sans savoir que la charge saisie est une assistance (le type d'entrée ne porte pas cette information). Scénario : séance copiée (session.ts:298 : `targetLoadKg: s.loadKg`) avec traction assistée à 30 kg d'assistance. Faite à 25 kg (plus dur) : `25 >= 30` faux, « non tenue ». Faite à 40 kg (plus facile) : « tenue ». Le résumé de séance gère déjà ce cas (summaryGap.ts:40, BL-140).
- Pour Ali : quand tu progresses avec moins d'assistance, Progrès le compte comme une charge non tenue.
- Correction proposée : passer l'ensemble des exercices assistés, comme `prescriptionGaps`, et comparer dans l'autre sens. À corriger avec TY-1, qui étendrait l'erreur aux séances de routine.
- Couvert par : aucun
- Relecture (confirmé) : coach-sportif : loadKg >= targetLoadKg sans notion d'assistance. À corriger dans le même ticket que TY-1.

### DA-1 — Le jour le plus ancien d'un import de nutrition est réécrit par un total partiel

- **Gravité : mineur** · confiance 80
- Fichier : src/domain/health/bodyShortcutFiles.ts:151 (somme par jour, aucun jour partiel signalé) ; src/domain/nutrition/renphoDay.ts:71-75 ; src/features/settings/healthBodyImport/service.ts (cas `update` de l'import de nutrition)
- Preuve (non exécuté) :
  1. Un jour J est importé en entier : 2 400 kcal.
  2. Trente jours plus tard, à 18:00, le raccourci exporte « Date de début, au cours des derniers 30 jours ». Si le filtre compte à partir de l'heure de l'export, seuls les échantillons de J postérieurs à 18:00 restent (900 kcal).
  3. `if (spec.mode === 'sum') byDay.set(instant.day, { value: (current?.value ?? 0) + value, … })` donne 900 ; `planRenphoDay` compare et rend `update` ; le service écrit `repos.meals.update(plan.id, { kcal: totals.kcal, … })`.
  Attendu : 2 400 gardé. Obtenu : 900. La même chose se répète pour chaque jour qui sort de la fenêtre. Un jour absent est aussi créé avec un total partiel.
  L'entrée unique « Renpho — total du jour » compte comme jour complet (`imported-day-total`, src/domain/nutrition/dayTotals.ts:78 ; D-547) : le total faux entre dans la dépense mesurée.
  Ce défaut a déjà été corrigé pour les pas (C-052, D-348 : `partialDay`, src/domain/recovery/shortcutFiles.ts:242), pas pour la nutrition. Un fichier tronqué à 10 000 lignes a le même effet.
  Limites : le filtre « 30 jours » à l'heure près est l'hypothèse déjà retenue par D-348, non prouvée sur appareil. Aucun effet si l'app source écrit un seul échantillon par jour à 00:00 : le jour est alors présent en entier ou absent.
- Pour Ali : si tu copies ta nutrition depuis Santé, un ancien jour complet peut devenir un jour à moitié vide et fausser ta dépense mesurée.
- Correction proposée : rendre `partialDay` dans `parseBodyFile` pour les sommes, avec la règle de D-348 (jamais réécrit) ; décider aussi si un jour partiel créé peut compter comme complet. Même règle pour les fibres.
- Couvert par : aucun
- Relecture (nuancé) : relecteur-nutrition : mécanisme exact, mais Ali saisit sa nutrition dans Spartiate, n'a pas ces blocs (D-293 point 4) et le journal saisi prime. Le filtre à l'heure près reste une hypothèse.

### DT-8 — Une série de plus que la fois précédente retarde la hausse de charge

- **Gravité : mineur** · confiance 80
- Fichier : src/domain/training/prescribe.ts:73-75, 251 et 439-441
- Preuve (non exécuté) : `complete: atLoad.length >= sets`, `sets` étant la cible d'AUJOURD'HUI. Plage 8–12, 12-12-12 sur 3 séries, puis séance à 4 séries (semaine 4 du cycle : +1) : attendu une hausse, obtenu la même charge en 12-12-12-9. Plage fixe 5–5, 3 séries faites sur 5 : aucune série sous le haut de plage, l'échelle propose 6-5-5-5-5, au-dessus de la plage.
- Pour Ali : tu as tout réussi, mais la charge ne monte pas parce que le programme ajoute une série.
- Correction proposée : juger « haut de plage » sur les séries prévues à la séance de référence ; borner l'échelle au haut de plage quand des séries manquent.
- Couvert par : aucun
- Relecture (confirmé) : coach-sportif (confirmé, à arbitrer) : deux passages du cycle par défaut concernés (S2 et S4), pas un. Compléter les séries est voulu, dépasser une plage fixe ne l'est nulle part ; même Q- que DT-5.

### SI-8 — Score de force et succès : jour UTC comparé au jour local des pesées

- **Gravité : mineur** · confiance 50
- Fichier : src/domain/training/achievements.ts:189 ; src/domain/training/strengthScore.ts:141 ; même défaut pour le nom du fichier partagé, src/features/training/session/WorkoutSummary.tsx (`shareFile`)
- Preuve (non exécuté) : `w.date <= at.slice(0, 10)`, où `w.date` est un jour local et `at` un instant UTC. Séance finie le 10 juillet à 0 h 30 à Paris (`at` = 2026-07-09T22:30Z) : une pesée datée du 10 juillet est ignorée. Partout ailleurs le jour local est calculé par `localDayOf`.
- Pour Ali : effet très faible, seulement après minuit ; le fichier partagé porte alors la date de la veille.
- Correction proposée : passer au domaine le jour local de la séance, calculé par l'appelant.
- Couvert par : aucun
- Relecture (confirmé) : achievements.ts:189, strengthScore.ts:141 et shareFile coupent bien un instant UTC à 10 caractères. Effet seulement entre minuit et 1 h ou 2 h, une pesée au plus.

### SI-9 — Jours d'inactivité : le décalage horaire d'aujourd'hui est appliqué à une séance passée

- **Gravité : mineur** · confiance 50
- Fichier : src/domain/training/constraints.ts:96-100, 155 ; appels : ExerciseProgression.tsx:262, todaySessionPreview.ts:77
- Preuve (non exécuté) : `daysBetween` applique le même `utcOffsetMinutes` aux deux dates. Séance finie en heure d'hiver à 23 h 30 (22 h 30 UTC), relue en heure d'été (+120 min) : elle tombe au lendemain 0 h 30, donc un jour d'inactivité de moins.
- Pour Ali : la baisse de charge après une pause peut arriver un jour plus tard, deux fois par an et après une séance tardive seulement.
- Correction proposée : donner au moteur des jours locaux déjà calculés.
- Couvert par : D-507 (choix prudent, révisable)
- Relecture (nuancé) : Calcul exact, mais D-507 fixe le fuseau de l'appareil au moment du calcul. Un jour d'écart au plus, après une séance tardive et un changement d'heure.

### SI-14 — Formule du 1RM récrite à l'envers dans l'alerte de saisie aberrante

- **Gravité : mineur** · confiance 50
- Fichier : src/domain/training/outlierEntry.ts:57 ; formule d'origine : src/domain/training/estimate1rm.ts:17
- Preuve : `usual = current / (1 + reps / 30)` au lieu d'un inverse exporté à côté de `epley`. Si la formule change, la charge « habituelle » de l'alerte ne suivra pas.
- Pour Ali : aucun effet aujourd'hui.
- Correction proposée : exporter `inverseEpley` depuis estimate1rm.ts.
- Couvert par : aucun
- Relecture (confirmé) : outlierEntry.ts:57 récrit bien l'inverse d'Epley. Formules équivalentes aujourd'hui : simple dette, sans effet.

## Scripts, CI et contenu

### CI-2 — La garde « suite verte » accepte un tag posé sur une branche jamais fusionnée

- **Gravité : important** · confiance 75
- Fichier : scripts/release/check-suite-verte.mjs:11-25 ; appels .github/workflows/build-windows.yml:41-48 et .github/workflows/build-ios.yml:40-47
- Preuve : le script ne regarde que le nom, l'état et la date du check ; rien ne vérifie que le SHA appartient à `main`. Or une PR verte porte aussi ce check sur son commit de tête. Vérifié sur GitHub : `ec23a48e6` (tête de la PR #379) a « suite verte » = success, alors que le commit fusionné est `255105ae1`.
  Test qui échouerait : garde appelée avec le SHA de tête d'une PR verte non fusionnée ; attendu « refusé : hors de main », obtenu `{ ok: true }`. Le message du script dit pourtant « la suite doit avoir tourné sur ce commit de main ».
  Il suffit d'un `git tag vX.Y.Z` posé depuis le mauvais worktree, avec une version montée : compilation, signature et publication partent. Le seul rempart est la procédure manuelle d'AGENTS.md (`git rev-parse <tag>` = `origin/main`). `main` n'a ni protection ni ruleset (D-1036).
- Pour Ali : une erreur de tag peut livrer sur le PC et l'iPhone une version sans les derniers correctifs de main, ou avec un travail non fusionné, sans qu'aucun contrôle ne l'arrête.
- Correction proposée : dans `garde`, exiger que le SHA soit dans `main` (`gh api repos/…/compare/<sha>...main`, statut `ahead` ou `identical`, sinon échec), avec test du script.
- Couvert par : aucun (complète C-172 / D-359)
- Relecture (confirmé) : Le script ne lit que le check du SHA, jamais l'appartenance à main ; une tête de PR verte passe donc. Seule la procédure de tag d'AGENTS.md protège, et une version non fusionnée peut porter un autre schéma.

### CI-3 — Le relevé des tests désactivés ne voit pas plusieurs formes de « skip », et le plancher les compte comme des tests

- **Gravité : mineur** · confiance 100 · aussi relevé sous TE-4
- Fichier : scripts/release/test-markers.mjs:17-18 ; scripts/ci/test-counts.mjs:34, :43 et :48
- Preuve : `classifyLine` exécuté. Rendent `null` (invisible) : `test.describe.skip(`, `test.describe.fixme(`, `test.describe.only(`, `it.skip.each(`, `describe.skip.each(`, `it.concurrent.skip(`, `it.fails(`, `context.skip(`, `{ skip: true }`, `test.describe.configure({ retries: 2 })`. Seul `it.skip(` est vu. Le motif exige que `test`, `it` ou `describe` ne soit pas précédé d'un point et que `(` suive aussitôt `skip`.
  Second filet : le plancher additionne `total`, tests ignorés compris (`s.expected + s.unexpected + s.flaky + s.skipped`). Un `test.describe.skip` sur un fichier e2e laisse donc `e2e pc` à 102 : suite verte. `forbidOnly` couvre `.only` en CI, pas `skip`.
  `context.skip` existe déjà dans tests/nsis/installerScript.test.ts:23, hors relevé ; il est sans danger car un script absent est un échec en CI.
- Pour Ali : un groupe de tests pourrait être désactivé sans que la CI le dise, malgré la règle « jamais de test désactivé ».
- Correction proposée : élargir le motif à ces formes (cas ajoutés à testMarkers.test.ts) et contrôler aussi le nombre de tests réussis, ou un plafond d'ignorés par libellé.
- Couvert par : aucun (BL-044, D-641, C-179 livrés avec ce trou)
- Relecture (confirmé) : Motifs relus : test.describe.skip, it.fails et skip.each ne sont pas reconnus, et le plancher compte les tests ignorés. Seul usage trouvé : context.skip dans tests/nsis, déjà cité et sans danger.

### CI-5 — content/README.md décrit un contenu sans image, alors que 102 images sont livrées

- **Gravité : mineur** · confiance 100
- Fichier : content/README.md:3 et :12 (et le nombre de matériels du même tableau)
- Preuve : le texte dit « Aucune image ni vidéo n'est embarquée (H-9, D-71) » et « `exercises/media/` … (vide) ». Le dossier contient 102 images et `sources.json`, 94 exercices ont un pictogramme, et `validate-content.mjs` compte 77 matériels au lieu de 76. Les licences, elles, sont correctes dans docs/licences.md et contrôlées par le validateur.
- Pour Ali : rien de visible dans l'app ; un agent qui s'y fie pourrait se tromper sur les médias et leurs licences.
- Correction proposée : mettre ces lignes à jour et renvoyer à docs/licences.md.
- Couvert par : aucun
- Relecture (confirmé) : content/README.md dit encore « aucune image » et « (vide) » alors que exercises/media est rempli. Documentation seulement.

### CI-1 — La publication PC marque « latest » sans vérifier qu'une version plus récente existe déjà

- **Gravité : mineur** · confiance 75
- Fichier : .github/workflows/build-windows.yml:299-300 (création) et :317 (republication) ; groupe de concurrence par tag :22-24
- Preuve : scénario lu dans le code, non exécuté.
  1. Le tag vN échoue (runner, ou `garde` parce que la suite n'était pas finie). AGENTS.md demande alors de « relancer le run plus tard ».
  2. vN+1 est publié entre-temps et devient « latest ».
  3. Le run de vN est relancé : `gh release create "$TAG" … --latest`, ou `gh release edit "$TAG" --repo "$RELEASES_REPO" --latest`. Aucune comparaison avec la version déjà publiée : vN redevient « latest ».
  4. L'app lit `releases/latest/download/latest.json` : elle y trouve N.
  Même effet sans relance si vN et vN+1 se compilent en même temps et que N finit en dernier : `group: build-windows-${{ github.ref }}` ne sérialise pas deux tags différents.
  L'iPhone a cette garde (`check-source.mjs:83`, « aucune rétrogradation »), pas le PC. Les relances existent vraiment : le run de v0.34.3 a été publié à la 2e tentative, 1 h 38 après sa création. Aucun retour en arrière constaté à ce jour (« latest » = v0.34.4).
- Pour Ali : le PC resté en N ou avant ne se voit pas proposer N+1 et se croit à jour, alors que l'iPhone l'a déjà, jusqu'à la publication suivante. Aucune donnée perdue, aucun retour à une version plus ancienne.
- Correction proposée : avant de publier, lire la version de la release « latest » du dépôt public ; si elle est supérieure à celle du tag, publier avec `--latest=false` et un avertissement (ou échouer). Mettre le job `publish` dans un groupe de concurrence commun à tous les tags PC. Test : comparateur de versions dans un script, plus garde statique du workflow.
- Couvert par : aucun
- Relecture (nuancé) : Lu : aucune comparaison avec la version déjà « latest », et la concurrence est par tag. Il faut relancer N après la publication de N+1 : rare, visible au contrôle de latest.json, réparé à la publication suivante, sans perte de données.

### CI-4 — Secrets de signature et de publication non limités aux tags

- **Gravité : mineur** · confiance 75
- Fichier : .github/workflows/build-windows.yml:159-166 (job `sign` sans `environment`) et :250 ; réglages GitHub du dépôt
- Preuve : lecture par l'API. `TAURI_SIGNING_PRIVATE_KEY` et son mot de passe sont des secrets de dépôt. L'environnement `releases` a `protection_rules: []` et `deployment_branch_policy: null`. Un workflow poussé sur n'importe quelle branche peut donc lire la clé et le jeton. Les tests de structure (D-994) ne contrôlent que les workflows versionnés dans la branche testée.
- Pour Ali : si un agent ou un outil ayant accès au dépôt était détourné, il pourrait signer et publier une fausse mise à jour que le PC accepterait.
- Correction proposée : appliquer les réglages déjà recommandés dans docs/release-pc.md : environnement `releases` limité à `v*` et `ios-v*`, environnement `signing` limité à `v*` portant les deux secrets. Le job à rattacher est désormais `sign`, pas `windows` comme l'écrit ce document.
- Couvert par : aucun (réglage recommandé dans docs/release-pc.md, non appliqué)
- Relecture (confirmé) : Relu par l'API GitHub : deux secrets de signature au niveau du dépôt, environnement releases sans règle, main non protégée. Il faut déjà un droit d'écriture sur le dépôt.

## Synchro

### SY-1 — « Restaurer » un conflit de suppression dit « restaurée » alors que la séance (ou l'aliment, la recette) reste supprimée ou incomplète

- **Gravité : important** · confiance 75
- Fichier : src/domain/sync/conflictRestore.ts:65-69 ; src/features/sync/syncConflictUseCases.ts:124-126 et 278-280 ; src/db/repositories/sql/workoutRepository.ts:1081-1089
- Preuve : scénario (non exécuté).
  1. Séance close S, connue des deux appareils. iPhone hors ligne : une série de S est corrigée (`correctSet`, qui n'écrit que `workout_set`). PC : S est supprimée (`deleteClosed`, qui pose `deleted_at` sur toutes les séries, les décisions et la séance).
  2. Synchro : un conflit est inscrit sur `deleted_at` de la série seule (src/sync/apply.ts:495-504). La séance n'ayant pas été modifiée sur l'iPhone, elle n'a pas de conflit.
  3. Plus, Appareils et synchro, « Restaurer » : la branche suppression sort avant tout contrôle de parent :
     `if (isDeletionColumn(input.column)) { ... return { kind: 'element', deleted: wanted }; }` puis seulement ensuite `if (input.parent !== null && input.parent !== 'live') return { kind: 'refused', reason: 'parent-gone' }`.
     `parent` n'est de toute façon calculé que pour une colonne de clé étrangère (`parentTableOf(catalogue, table, column)`), donc null pour `deleted_at`.
  4. Obtenu : seule cette série a `deleted_at = NULL`, la séance et les autres séries restent supprimées, résultat `{ status: 'restored' }`, conflit marqué restauré. Attendu : séance de nouveau visible avec ses séries, ou refus nommé (`parent-gone`).
  Même cascade, dans l'autre sens (parent restauré, enfants laissés supprimés) : aliment et portions (src/db/repositories/sql/foodRepository.ts:148-149), recette et ingrédients (src/db/repositories/sql/recipeRepository.ts:216-217).
  Test manquant : aucun cas `workout` dans tests/unit/sync/conflicts/.
- Pour Ali : après avoir supprimé sur le PC une séance que tu venais de corriger sur l'iPhone, « Restaurer » annonce que c'est fait, mais la séance ne revient pas dans l'historique.
- Correction proposée : pour une restauration d'élément, regarder les parents de la ligne (catalogue `parents`) ; restaurer dans la même transaction le parent et les lignes supprimées par le même geste (même hlc de suppression), sinon refuser avec `parent-gone`. Test rouge sur workout / workout_set, puis food et recipe.
- Couvert par : aucun
- Relecture (confirmé) : decideRestore sort avant le contrôle du parent, et restore n'écrit que deleted_at de la ligne en annonçant « restored » ; deleteClosed supprime bien séries, décisions et séance. Rare (correction et suppression croisées hors ligne), mais succès faux sur une séance qui reste supprimée.

### SI-11 — Avertissement hérité de CircleTasks, encore lu mais jamais écrit

- **Gravité : mineur** · confiance 75
- Fichier : src/features/sync/SyncDetailsDedup.tsx:17, monté par SyncDetailsScreen.tsx:183 ; src/db/repositories/sql/index.ts:101
- Preuve (recherche dans src) : `recurrenceDedupFailures` n'est écrit que par un test ; `repos.occurrenceDedup` n'a aucun appelant en production. L'écran lit donc à chaque ouverture un compteur qui ne peut pas changer.
- Pour Ali : rien de visible ; du code de l'ancien projet part encore dans l'app.
- Correction proposée : retirer le composant, le repository et la règle `occurrenceDedup`, après avis de sync-icloud. Les tables héritées, gardées par D-912 et D-918, ne sont pas concernées.
- Couvert par : aucun pour cet élément (voisins C-133, BL-042)
- Relecture (confirmé) : Hors test, aucune écriture de recurrenceDedupFailures ni aucun appelant de repos.occurrenceDedup. Code mort sans effet visible.

### SY-2 — « À jour » affiché alors que le journal d'un autre appareil n'est plus lu (état `rollback`)

- **Gravité : mineur** · confiance 75
- Fichier : src/features/sync/syncText.ts:208 et 301 ; src/sync/engine.ts:125-127, 875, 933 et 1303-1320
- Preuve : scénario (non exécuté).
  1. iCloud relivre un ancien `state.spx` de l'iPhone (`stateSeq` inférieur au dernier accepté). `acceptStates` pose `status = 'rollback'` et ne met pas l'appareil dans `accepted`.
  2. La boucle de lecture ne parcourt que `accepted` (`for (const [id, state] of accepted)`) : l'iPhone n'est pas lu, et `allRead`, initialisé à `true`, n'est jamais mis à `false` pour lui. La ligne 950, qui traite `rollback` comme une lecture incomplète, n'est donc pas atteinte.
  3. `lastSyncAt` avance sans `partialRead`. `statusLine` ne regarde que `status.devices.some((d) => !d.self && d.status === 'corrupt')`.
  Obtenu : « À jour » en vert (`syncStatusTone` = `success`), avec le bandeau « État ancien relivré ». Attendu : « Synchro incomplète », selon l'avenant de l'ADR 0011 « À jour interdit sans preuve » (ligne 1446).
  Test manquant : `statusLine` et `syncStatusTone` en phase `idle` avec un autre appareil `rollback`.
- Pour Ali : l'écran peut dire « À jour » pendant que les dernières saisies de l'autre appareil n'arrivent pas.
- Correction proposée : traiter `rollback` comme `corrupt` dans les deux fonctions, et mettre `allRead = false` pour un appareil actif dont l'état n'est pas accepté. Examiner `foreign` au même moment (cas à trois appareils ; à deux, la phase `key-mismatch` le dit déjà).
- Couvert par : aucun (D-673 ne couvre que les appareils lus en partie)
- Relecture (confirmé) : Un état rejoué n'entre pas dans accepted, donc allRead reste vrai, et statusLine comme syncStatusTone ne testent que corrupt. Le bandeau de l'appareil reste affiché, et l'ADR 0011 décrit un cas de rollback qui se répare seul.

### SI-3 — Listes « clés d'identité » de la synchro : deux copies différentes, et des clés récentes absentes des deux

- **Gravité : mineur** · confiance 65
- Fichier : src/sync/forget.ts:388 (13 clés) ; src-tauri/src/backup.rs:1133 (18 clés) ; clés absentes des deux : src/sync/meta.ts:40, 43, 45 (`ownDeletionReceipts`, `publishRotation`, `snapshotForced`)
- Preuve (non exécuté) : scénario « Associer de nouveau » dans la même époque.
  1. Une publication avait échoué : `publishRotation` = { epoch, segment: 5, … } reste en base.
  2. `prepareRejoin` (forget.ts:435) remet à zéro sa liste, `head` compris, mais pas `publishRotation`.
  3. À la publication suivante sous la nouvelle identité, publisher.ts:520 exécute `if (rotation !== null && rotation.segment >= current.segment) segment = rotation.segment;` : le journal neuf commence au segment 5 au lieu de 1.
  4. Chez l'autre appareil (curseur 0), engine.ts traite `cursor.segment === 0 && minListed > 1` comme un segment disparu (`hole`) : reprise depuis un instantané ou état `corrupt`.
  De plus `ownStateHlcs` est remis à zéro à la restauration (Rust) mais pas à la réassociation. ADR 0011 (avenant Y-TECH-04, point 6) admet cet écart pour la restauration seulement. Aucun test ne compare forget.ts et backup.rs ; `tests/unit/sync/restoreOtherDevice.test.ts:41` est une troisième copie à la main.
- Pour Ali : dans un cas rare (synchro en échec, puis « Associer de nouveau »), l'autre appareil peut croire qu'il manque un fichier.
- Correction proposée : une liste unique dans meta.ts, chaque clé classée « identité » ou « gardée », et un test qui lit la liste de backup.rs. Décider le sort de chaque clé avec sync-icloud.
- Couvert par : aucun
- Relecture (nuancé) : sync-icloud : exact pour publishRotation, absent des deux listes, mais il faut un appareil oublié pendant une rotation en échec puis réassocié. Écart entre listes en partie voulu ; base locale intacte.

### SY-3 — Fichier local `folder.json` illisible : la synchro s'arrête sans bandeau, comme si elle n'avait jamais été configurée

- **Gravité : mineur** · confiance 50
- Fichier : src-tauri/src/sync/service.rs:428-441 ; src-tauri/src/sync/folder.rs:101-107 ; src/sync/engine.ts (préconditions, `if (!folder.configured)`) ; src/domain/syncBanners.ts (`phaseBanner`, cas `not-configured`)
- Preuve : scénario (non exécuté).
  1. Dossier lié et clé présente. Au premier accès, la lecture de `folder.json` échoue : fichier abîmé, ou erreur d'accès passagère (fichier occupé). `read_config_file` rend `Err(())` dans les deux cas.
  2. `ensure_loaded` a déjà posé `inner.loaded = true` ; il écrit `folder-file-unreadable` au journal et garde `record = None`. Le fichier n'est pas relu de la session.
  3. `folder_info` rend `configured: false`, le cycle rend `not-configured`, et `phaseBanner` répond « aucun bandeau », avec le commentaire « un choix de l'utilisateur, pas un échec ».
  Obtenu : plus aucun cycle ; seul Plus montre « Non configurée ». Attendu : une erreur visible, distincte de « jamais configurée », et une nouvelle lecture au cycle suivant.
  Part voulue : le test `y01_4_unreadable_or_foreign_folder_json_is_treated_as_not_configured_without_panic` (src-tauri/tests/desktop/sync_qa_folder.rs:370) fixe `configured = false` pour un contenu invalide. Il ne couvre ni l'erreur de lecture passagère, ni l'absence de bandeau.
- Pour Ali : la synchro peut s'arrêter sans avertissement. Après une erreur passagère, relancer l'app suffit ; si le fichier est abîmé, il faut choisir de nouveau le dossier.
- Correction proposée : ne poser `loaded` qu'après une lecture réussie ou un fichier absent ; rendre une erreur visible quand le fichier existe mais ne se lit pas, avec « Choisir le dossier ». Le format publié ne change pas.
- Couvert par : aucun
- Relecture (nuancé) : loaded est posé avant la lecture et toute erreur devient « non configurée », sans bandeau. Pour un contenu invalide, ce résultat est fixé par le test y01_4 ; reste l'erreur d'accès passagère, rare et levée au redémarrage.

## Tests

### TE-1 — Le code Swift qui écrit le journal de synchro de l'iPhone n'est exécuté par aucun test

- **Gravité : important** · confiance 85
- Fichier : src-tauri/plugins/folder-bookmark/ios/Sources/FolderBookmarkPlugin.swift:998 (`append`), :1042 (`writeAtomic`), :1094 (`rename`), :1153 (`remove`)
- Preuve : ce fichier de 1 347 lignes n'a que des gardes de texte : src/platform/folderBookmark0295.swift.test.ts et src/platform/folderBookmark0321b.swift.test.ts lisent la source et cherchent des chaînes (ex. `swift.split('try self.syncDirectory(dirFd)').length - 1` égal à 2). La table commune `tests/fixtures/sync/syncfs-conformance.json` est rejouée par `memory.ts`, `StdFs` et le FAUX du plugin (`src-tauri/tests/desktop/sync_fs_conformance.rs`), jamais par le Swift. Scénario : dans `append`, retirer `O_APPEND` de `var flags = O_WRONLY | O_APPEND | O_NOFOLLOW | O_CLOEXEC` ; l'app compile, l'ajout suivant écrase le début du segment sur l'iPhone, et la conformité reste verte puisqu'elle n'appelle pas ce code. Précédent : D-633 (0.29.x) levait une erreur de `fsync` du dossier qui aurait pu bloquer toute publication de l'iPhone ; le risque a été vu par relecture (D-642), et H-43 est encore UNVERIFIED.
- Pour Ali : une erreur dans l'écriture de la synchro côté iPhone ne serait vue que sur ton iPhone, avec tes vraies données.
- Correction proposée : sortir les opérations de fichiers (sans UIKit ni Tauri) dans une cible Swift testable et rejouer `syncfs-conformance.json` par `swift test` sur le runner `macos-latest` déjà utilisé par build-ios.yml. L'éviction iCloud réelle reste un constat d'appareil.
- Couvert par : ADR 0011 ligne 1510, point 6 (limite assumée)
- Relecture (nuancé) : sync-icloud : fait exact, mais limite écrite et non un oubli ; manque de preuve, aucun défaut démontré. swift test ne couvrirait ni iCloud ni fsync sur l'iPhone.

### TE-3 — La garde des délais de test ne voit pas 76 délais longs, ni un délai allongé

- **Gravité : mineur** · confiance 100
- Fichier : scripts/release/test-markers.mjs:20 (motif « plafond ») ; tests/unit/waitCeilings.test.ts (second test)
- Preuve : `classifyLine` reconnaît `timeout: N`, `testTimeout`, `setTimeout` de test et `test.slow`, pas le délai passé en troisième argument (`}, 120_000);`). Relevé par grep : 76 occurrences dans les tests (54 `beforeAll`, 22 tests), de 20 s à 300 s, ex. tests/unit/sync/engine.property.test.ts:131 (`}, 300_000);`), tests/unit/sync/conflicts/qaPublisherSlices.test.ts:216. En plus, le test intitulé « aucun ne dépasse son signal » compare seulement la LISTE des fichiers, et `test-markers.json` seulement un nombre : passer `timeout: 3000` à `60_000` dans un fichier inscrit laisse tout vert. Je ne prétends pas que ces 76 délais ont été allongés : la garde ne permet simplement pas de le savoir.
- Pour Ali : ta règle « jamais de test allongé » n'est pas vraiment contrôlée par la machine.
- Correction proposée : reconnaître le troisième argument et figer la valeur en ms de chaque plafond, pas le nombre par fichier.
- Couvert par : A-004 / D-928 (fait, trou dans la garde)
- Relecture (confirmé) : Le troisième argument n'est pas reconnu (78 lignes par mon grep, 76 selon le constat) et le second test ne compare que la liste des fichiers, pas les valeurs. Aucun allongement prouvé.

### TE-5 — Un test de contraste a perdu sa vérification : son corps est vide

- **Gravité : mineur** · confiance 100
- Fichier : src/ui/theme/contrastCss.test.ts:404
- Preuve : `it('garde : l’inventaire voit les jetons de toutes les feuilles', () => { });` passe toujours. La boucle d'origine (`for (const token of [...]) expect(all, token).toContain(token);`) a été retirée au commit f16de6967, le test vide est resté. Effet limité : le test « chaque entrée de DECORATIFS et de REPORTES existe encore » échouerait si l'inventaire était vide, mais pas si une feuille sans jeton de ces listes n'était plus lue.
- Pour Ali : un voyant vert de plus dans la CI, qui ne vérifie rien.
- Correction proposée : remettre l'assertion avec des jetons actuels, ou supprimer le test (avec la ligne de baisse du compteur).
- Couvert par : aucun
- Relecture (confirmé) : Corps du test vide, assertion retirée au commit f16de6967 (diff relu). Les deux tests suivants de l'inventaire limitent l'effet.

### TE-6 — « Le registre de l'app est valide » vérifie les migrations de CircleTasks

- **Gravité : mineur** · confiance 100
- Fichier : src/db/migrator.test.ts:16 et :113
- Preuve : `import { legacyMigrations as appMigrations } from '../../tests/fixtures/legacy-schema';` puis `validateMigrations(appMigrations)`. Le titre annonce le registre de l'app, le test lit celui de l'ancien projet. Pas de trou réel : le registre Spartiate passe par `migrate` dans les tests de src/db/migrations, et par le plugin natif dans src-tauri/tests/desktop/wasm_native_parity.rs.
- Pour Ali : rien de visible ; le titre trompe le prochain relecteur.
- Correction proposée : importer `migrations` de src/db/migrations, ou renommer le test.
- Couvert par : aucun (voisin BL-133)
- Relecture (confirmé) : L'import est bien legacyMigrations sous le nom appMigrations. Titre trompeur ; le constat dit lui-même que le vrai registre est exercé ailleurs.

### TE-7 — L'étape CI « cargo test --lib » ne lance aucun test

- **Gravité : mineur** · confiance 100
- Fichier : .github/workflows/tests.yml:231-235
- Preuve : le commentaire annonce les « tests unitaires de la bibliothèque (événements io-*) ». Il n'y a plus aucun `#[test]` ni `#[cfg(test)]` dans src-tauri/src (grep vide) : ils sont passés dans src-tauri/tests/desktop/sync_io_events.rs, exécutés par `--test desktop`. L'étape compile puis lance 0 test, et sa sortie n'entre pas dans le comptage.
- Pour Ali : temps de CI dépensé pour un contrôle vide ; aucune perte de couverture.
- Correction proposée : retirer l'étape, ou refuser 0 test.
- Couvert par : aucun (suite de C-148)
- Relecture (confirmé) : Aucun #[test] ni #[cfg(test)] dans src-tauri/src : l'étape --lib lance 0 test. Temps de CI seulement, aucune couverture perdue.

### TE-2 — Aucun test ne change de fuseau pour le jour d'une séance : après un voyage, une séance peut changer de semaine

- **Gravité : mineur** · confiance 78
- Fichier : src/features/progress/constancyData.ts:12 et :31 ; vitest.config.ts:5
- Preuve : `readConstancy` calcule `starts.map((iso) => localDayOf(Date.parse(iso)))`, et `localDayOf` lit le fuseau ACTUEL de l'appareil. Aucun décalage n'est enregistré avec la séance (la seule colonne `utc_offset_min` est sur `recovery_sample`, migration 0023). Tous les tests tournent en Europe/Paris (Vitest et Playwright) ; seuls trois fichiers changent `TZ`, tous de notifications ; `constancyData.test.ts` ne teste que la base fermée. Test qui échouerait : séance close commencée le dimanche 27/12/2026 à 20 h à New York (`2026-12-28T01:00:00Z`). Sous TZ=America/New_York le jour est le 27/12 ; sous TZ=Europe/Paris, le même appel rend le 28/12, donc la semaine suivante. Attendu : le même jour dans les deux cas. Même calcul dans la revue de la semaine, le bilan du mois et la carte Séance.
- Pour Ali : au retour d'un voyage (ou au même moment sur le PC resté à Paris), une séance du dimanche soir peut passer à la semaine suivante et casser ta série de constance.
- Correction proposée : d'abord une décision d'Ali (garder le jour vécu ou le fuseau courant) : D-478 l'a tranché pour les mesures de récupération seulement, D-507 garde le fuseau de l'appareil pour l'inactivité. Puis un test sous deux fuseaux. À lier à la pause « voyage » de Q-170.
- Couvert par : aucun
- Relecture (nuancé) : coach-sportif : exact, PC et iPhone peuvent diverger pendant un voyage, mais il faut une séance du soir en bord de semaine et une semaine juste à l'objectif. Q- requise ; garder le jour vécu demande une colonne.

### TE-8 — Deux tests instables connus restent ouverts

- **Gravité : mineur** · confiance 75
- Fichier : tests/smoke/pc-installeur.spec.ts:168 ; src/features/settings (settingsStore.d.plusProof, SettingsScreen.s0.plusProof)
- Preuve : docs/backlog.md:573 (la désinstallation de fumée a dépassé 180 s sur le run 47825700020 puis est passée, cause non nommée) et docs/backlog.md:626 (« demarrage-erreur », rouge fortuit sous charge), tous deux « à faire ». Le premier protège la conservation des données à la désinstallation : un rouge fortuit pousse à l'ignorer.
- Pour Ali : la CI peut être rouge sans défaut réel et retarder une publication.
- Correction proposée : nommer la cause du premier avant le second.
- Couvert par : BL-215, BL-244
- Relecture (confirmé) : Les deux lignes du registre sont « à faire » : rien de nouveau, simple rappel de tickets ouverts.

## Écrans, services et textes

### UB-3 — Blessures : « Ces informations restent sur cet appareil » est faux

- **Gravité : important** · confiance 95
- Fichier : src/i18n/fr.injuries.ts:7, affiché par src/features/settings/injuries/InjuriesSection.tsx:114
- Preuve : la table `injury` est publiée vers l'autre appareil (src/domain/sync/syncTables.ts:864-870 ; D-447, D-464) et sort dans l'archive d'export (`TRAINING_EXPORT_TABLES`, src/domain/exportImport/archive.ts:100). Le texte date de D-402, quand la gêne était « jamais publiée, jamais exportée » ; D-464 a remplacé cette règle, pas la phrase.
- Pour Ali : tes gênes passent par iCloud (chiffrées) et figurent en clair dans l'archive d'export, alors que l'écran dit le contraire.
- Correction proposée : « Ces informations sont partagées entre tes deux appareils, chiffrées, et figurent dans tes exports. »
- Couvert par : aucun (D-447 et D-464 ont changé la règle, pas le texte)
- Relecture (confirmé) : injury est dans le catalogue publié (syncTables.ts, INJURY_TABLE) et dans TRAINING_EXPORT_TABLES (archive en clair) ; l'écran affirme l'inverse sur une donnée de santé. Un texte à corriger.

### DT-2 — Série de constance, adhérence et succès jugés avec le seul cycle en cours

- **Gravité : important** · confiance 93
- Fichier : src/features/progress/constancyData.ts:32-35 ; src/domain/training/progressStats.ts:158-160 et 178-192 ; repris par src/features/progress/achievementsData.ts:79 et src/features/progress/monthlyReport/monthlyReportData.ts:87-89
- Preuve (non exécuté) : `readConstancy` rend `{ target: { perWeek, since: cycle.startDate }, pauses: cycle.pauses }` du seul cycle courant ; avant `since`, `weeklyTargetFor` retombe sur l'objectif par défaut (1 séance) ; sans cycle, `pauses: []`.
  - Cas A : programme à 3 séances, 6 semaines à 2 séances : série 0. Ali commence un nouveau cycle : ces semaines sont rejugées à 1 séance, la série passe à 6 et le succès « 4 semaines » apparaît.
  - Cas B : 4 semaines tenues, 1 semaine en pause à 0 séance, 4 semaines tenues : série 8, succès « 8 semaines ». Nouveau cycle : la pause de l'ancien n'est plus lue, la semaine vide casse la série, le meilleur retombe à 4 et le succès disparaît.
  - Rapport mensuel : l'adhérence d'un mois tenu sous l'ancien cycle devient absente (`week < since`).
- Pour Ali : commencer un nouveau cycle change ta série passée, et peut donner ou retirer un succès.
- Correction proposée : passer à la constance la liste des périodes (début, fin, objectif, pauses) de tous les cycles, et prendre pour chaque semaine l'objectif en vigueur. L'objectif passé d'une routine modifiée depuis n'est pas conservé : à trancher.
- Couvert par : Q-183 en partie (pauses des anciens cycles, pas l'objectif passé)
- Relecture (confirmé) : coach-sportif (confirmé, aggravé) : « Répéter » suffit pour que tout le passé soit rejugé à 1 séance et sans pauses, environ toutes les 5 semaines. Contredit D-1251, D-1252 et D-1350.

### UI-5 — Aujourd'hui : « Macros et dépense » ignore la cible du jour de repos

- **Gravité : important** · confiance 93
- Fichier : src/features/nutrition/NutritionTodayDetails.tsx:21, 48 ; à comparer à NutritionRemainingCard.tsx:44 et JournalView.tsx:124
- Preuve (non exécuté) : le détail prend `snapshot.target?.target`, la cible d'entraînement brute. La carte juste au-dessus passe par `loadDayTarget` et le Journal par `dayTargetFor` (D-270).
  Test qui échouerait : cible 2 600 kcal avec 300 g de glucides, plan de repos 2 400 kcal avec 250 g, un jour de repos. Attendu dans le détail : « sur 250 » ; obtenu : « sur 300 ». Il ne s'abonne pas non plus à `workout` / `workout_set`.
- Pour Ali : un jour de repos, si tu as une cible de repos, la carte et son détail affichent deux cibles différentes.
- Correction proposée : utiliser `loadDayTarget` dans le détail et s'abonner aussi à `workout` et `workout_set`.
- Couvert par : aucun
- Relecture (confirmé) : relecteur-nutrition : les détails lisent snapshot.target.target alors que la carte passe par loadDayTarget. Seuls les glucides diffèrent, et seulement avec une cible de repos.

### CO-3 — « Ressenti Dur la dernière fois » affiché sans ressenti Dur

- **Gravité : important** · confiance 92
- Fichier : src/i18n/fr.progression.ts:35 et 63 ; src/domain/training/prescribe.ts:246 et 726 ; src/domain/training/config.ts:93
- Preuve (non exécuté) : `const hard = last.difficulty === 'hard' || (minRir !== null && minRir <= config.hardRirAtMost)`, avec `hardRirAtMost: 1`. Haut de plage partout, ressenti « Juste » ou vide, une série à RIR 1 : raison `hold-hard`, phrase « Même charge : ressenti Dur la dernière fois. » Le RIR 1 est la cible des semaines 3 et 4 du cycle de 5 semaines.
- Pour Ali : l'app t'attribue un ressenti que tu n'as pas donné, et la vraie raison (RIR 1) n'est pas dite.
- Correction proposée : deux phrases, « ressenti Dur » et « 1 répétition en réserve ou moins ».
- Couvert par : aucun
- Relecture (confirmé) : coach-sportif : hold-hard couvre deux causes, la phrase n'en dit qu'une ; même défaut dans explainHoldHardNoLoad. À corriger même si DT-5 reste en l'état.

### DT-1 — La semaine de décharge d'un cycle clos n'est plus reconnue : le bilan peut conseiller d'ajouter des séries

- **Gravité : important** · confiance 92
- Fichier : src/features/progress/weeklyReviewData.ts:84-87 ; src/features/progress/weekSummaryData.ts:49-52 ; cause : src/domain/training/mesocycle.ts:280 et src/domain/review/weeklyReview.ts:142
- Preuve (non exécuté) : la décharge est la dernière semaine du cycle ; Ali répond ensuite au bilan du cycle (« Répéter »), ce qui le clôt.
  1. `cycleAt(date)` prend le cycle le plus récent commencé avant la date : pour la semaine de décharge, c'est bien l'ancien cycle.
  2. `mesocycleState` rend `spec.status === 'completed' ? 'completed' : …` pour TOUTE date, même pendant le cycle.
  3. `reviewCycleMarker` : `if (state.phase !== 'active' && state.phase !== 'paused') return null;` : « Aucun cycle suivi ».
  4. `weeklyRecommendations.ts` ne voit plus `cycleDeload` et passe à la règle `setRange` (l. 98) : moins de 10 séries donne `trainingVolumeLow`.
  Test qui échouerait : cycle de 5 semaines clos le lundi suivant, semaine de décharge à 6 séries, séances prévues faites ; attendu `trainingDeload`, obtenu `trainingVolumeLow`. Même cause pour le résumé copié pour Claude : `deload` vaut `false` sur ces séances.
- Pour Ali : juste après la décharge, l'app peut dire « ajoute des séries » pour une semaine volontairement légère, et le texte copié ne signale pas la décharge.
- Correction proposée : pour une date antérieure ou égale à `endedOn`, calculer l'état du cycle clos comme s'il était actif, dans une fonction du domaine partagée par les deux lecteurs.
- Couvert par : aucun
- Relecture (confirmé) : coach-sportif : un cycle clos donne phase completed à toute date et reviewCycleMarker rend null ; sessionsPlanned ne protège pas non plus. Limite écrite dans BILAN-029, mais contraire à D-457.

### SF-3 — Carte « Compléments » d'Aujourd'hui : lecture en échec = carte absente, comme si rien n'était à prendre

- **Gravité : important** · confiance 92
- Fichier : src/features/nutrition/supplements/SupplementsTodayCard.tsx:60-62, 115-117, 122
- Preuve : `catch { return null; }` puis `if (items === null || (…)) return null;`. Selon D-214 la carte n'apparaît que si une prise est due : son absence veut
  dire « rien à prendre ». Trois conséquences : (a) prises dues non affichées, ni message ni journal ; (b) l'état durable d'échec de « Pris »
  (`trouble`, FIX-0242), fait pour persister, est masqué avec la carte ; (c) si cocher échoue puis que la relecture échoue aussi, `setError(true)`
  est suivi de `setItems(null)` : le message d'erreur disparaît avec la carte.
  Le commentaire du composant dit « lecture impossible : rien n'est affiché », mais D-214 ne le décide pas et AGENTS.md interdit l'échec silencieux.
- Pour Ali : tu peux croire que tu n'as rien à prendre alors que l'app n'a pas pu lire tes compléments.
- Correction proposée : état `failed` distinct, avec une phrase et « Réessayer », comme la carte Séance (C-075) et l'eau (`WaterToday`) ; garder la liste déjà lue si une relecture échoue.
- Couvert par : aucun
- Relecture (confirmé) : relecteur-nutrition : catch qui rend null sans journal, donc carte absente avant tout message. D-214 ne prévoit l'absence que si aucune prise n'est due.

### UI-3 — iPhone : l'import automatique Santé ne met pas à jour l'écran Aujourd'hui déjà ouvert

- **Gravité : important** · confiance 92
- Fichier : src/features/settings/recoveryImport/index.ts:133-147 ; src/features/recovery/RecoveryToday.tsx:135, 237-254 ; src/features/sync/remoteChanges.ts:38
- Preuve (non exécuté) : l'import part 3 s après l'ouverture, au retour au premier plan, puis parfois 45 s après. Il écrit `recovery_day`, pesées, mesures et repas. `RecoveryToday` ne relit que sur `useSyncedData(['recovery_day'])`, au changement de jour ou sur « Réessayer ». Or aucun import n'appelle `announceLocalChanges` (seuls appelants : supplementWake, HistoryDetail, closeWorkout, TodaySessionCard). Le signal `notifyLocalImport` n'est écouté que par PlusSections.
  Scénario : ouverture le matin, Aujourd'hui lit le score d'hier ; l'import écrit celui du jour ; l'écran garde celui d'hier jusqu'au changement d'onglet. La date du résumé n'est dite que derrière ⓘ (l. 135), et l'ancienneté seulement après 48 h.
- Pour Ali : le matin, tu peux lire le score de récupération d'hier en croyant lire celui du jour.
- Correction proposée : après un import qui a écrit, appeler `announceLocalChanges` avec les tables touchées ; afficher la date du résumé dans la carte quand ce n'est pas celle du jour.
- Couvert par : aucun
- Relecture (confirmé) : relecteur-recuperation : parcours normal du matin, aucun import n'annonce ses écritures ; annoncer recovery_day après le recalcul. relecteur-nutrition (part poids : confirmé, mineur, 80) : une pesée importée n'apparaît qu'à la relecture suivante.

### UI-1 — Série : une charge remise à sa valeur d'origine revient à la valeur annulée

- **Gravité : important** · confiance 90
- Fichier : src/features/training/session/SetRow.tsx:192 (et 183-187) ; src/features/training/session/ActiveSession.tsx:337-343
- Preuve (non exécuté) : `if (set.done || sameDraft(draft, savedDraft.current) || sameDraft(draft, synced.draft)) return null;`
  1. Série à faire préremplie à 45 kg. « + » : 47,5 ; une seconde plus tard, 47,5 est écrit en base (`saveDraft`, sans relire la séance).
  2. « - » : retour à 45. C'est égal à `synced.draft`, donc rien n'est écrit : la base garde 47,5.
  3. Valider une autre série relit la séance ; `stored` change et le champ, encore égal à `synced.draft`, passe à 47,5 (l. 186). Même effet en fermant puis rouvrant l'app.
  Test qui échouerait : après 45 -> 47,5 (délai) -> 45 (délai), `onDraft` doit avoir reçu 45 en dernier ; obtenu : 47,5.
- Pour Ali : une charge que tu as corrigée peut remonter toute seule et être validée fausse.
- Correction proposée : comparer seulement à `savedDraft.current`. Garder la comparaison à `synced.draft` uniquement tant que rien n'a été écrit.
- Couvert par : aucun
- Relecture (confirmé) : coach-sportif : le retour à 45 égale synced.draft, rien n'est écrit, puis la relecture remet 47,5. Fausse la référence du moteur si la série est validée.

### CO-2 — Couverture et onboarding : la dépense mesurée demande bien plus que ce qui est écrit

- **Gravité : important** · confiance 88
- Fichier : src/i18n/fr.nutrition.ts:344 (src/features/nutrition/dashboard/whyCauses.ts:65) ; src/i18n/fr.onboarding.ts:39 ; calcul src/domain/nutrition/tdee.ts:84-118 et src/domain/nutrition/config.ts:45-50
- Preuve (non exécuté) : textes « il faut 4 jours complets et 2 pesées sur 7 jours pour la dépense » et « recalculé après 2 semaines de données ». Le code exige 12 jours complets sur 21 (`minCompleteDaysInTdeeWindow: 12`, `tdeeWindowDays: 21`) et une pesée de 7 jours au plus à chaque bout, dont le début (`endDate − 21`). Avec 14 jours parfaits depuis la première saisie : `no-trend-at-start`, dépense mesurée nulle.
- Pour Ali : après deux semaines bien remplies, la dépense reste celle de la formule, alors que l'app annonçait le contraire.
- Correction proposée : dire « 12 jours complets sur 21 et une pesée récente au début et à la fin » pour la mesure, et « environ 3 semaines » à l'onboarding.
- Couvert par : aucun
- Relecture (confirmé) : relecteur-nutrition (confirmé, à compléter) : 12 jours complets sur 21 et une pesée récente à chaque bout. Deux raisons d'échec ne sont affichées nulle part ; « 2 semaines » est juste si des pesées d'avant sont importées.

### SF-1 — Séance générée : gênes illisibles, les exercices à éviter sont proposés sans le dire

- **Gravité : important** · confiance 88
- Fichier : src/features/training/session/GeneratedSession.tsx:118-122 (gênes), 104-108 (exercices écartés)
- Preuve : scénario. Une gêne active (épaule) ; la lecture de `injury` échoue à l'ouverture de « Séance proposée ». Extrait :
  `loadInjuries(access.repos).then((read) => { if (alive) setInjuries(read); }, () => undefined)`. `injuries` reste `{ v: 1, items: [] }`,
  `injuryAvoidance` n'écarte rien, la séance est proposée et démarrable. Test qui échouerait : `injuries().read()` rejette ; attendu un message, obtenu rien.
  Le même cas est déjà traité dans le remplacement en séance (ReplaceExercise.tsx, `injuriesUnread`, texte `replaceInjuriesUnread` : « Gênes déclarées
  illisibles : les remplaçants proposés n'en tiennent pas compte. », D-525) : l'écran de génération a été oublié.
  Même silence pour les exercices « ne plus proposer » (ligne 108, et ActiveSession.tsx:196).
- Pour Ali : l'app peut te proposer un mouvement que tu as déclaré douloureux, sans prévenir.
- Correction proposée : même état `injuriesUnread` et même phrase que ReplaceExercise ; une phrase aussi pour les écartés.
- Couvert par : aucun
- Relecture (confirmé) : coach-sportif : refus avalé, liste vide, séance démarrable. loadInjuries peut aussi échouer sur une écriture (reprise de l'ancien réglage).

### SF-4 — Import automatique Raccourcis en échec : dit nulle part, et le score d'hier reste affiché en grand

- **Gravité : important** · confiance 88
- Fichier : src/features/settings/recoveryImport/service.ts:432, 473-475, 518 ; src/features/settings/recoveryImport/index.ts:135-143 ; src/features/recovery/RecoveryToday.tsx:117, 135 ; src/features/settings/healthBodyImport/service.ts:314-316
- Preuve : scénario sur iPhone. Hier 7 h : import réussi. Ce matin : dossier iCloud inaccessible à l'ouverture.
  1. `execute` rend `folder-unavailable` ; `if (result.status === 'done') last = result;` : l'échec n'est gardé ni en mémoire ni en base, seulement au journal. `startRecoveryImportOnOpen` ignore le statut.
  2. Aucun `recovery_day` n'est calculé pour aujourd'hui. `RecoveryToday` prend `latestDay()`, donc le résumé d'hier, et montre son score sur le cadran.
  3. `stale` compare `importedAt` (hier) à 48 h : pas d'avis. La seule mention est « Résumé du … », dans le texte derrière ⓘ (ligne 135).
  4. Plus › Apple Santé montre seulement le dernier import réussi. L'erreur n'apparaît que si Ali appuie sur « Importer maintenant ».
  Variante : fichiers importés mais calcul en échec (`recomputeFailed`). `importedAt` est frais, l'avis de 48 h ne vient donc jamais tant que les
  imports passent ; `recRecomputeFailed` n'est affiché qu'après un import manuel (`importStatusMessage`).
  Variante : seul `hrv.csv` illisible, les autres importés : la carte dit « Pas de HRV mesurée cette nuit », ce qui est une fausse cause.
  L'import corps et nutrition garde son échec d'écriture (`healthBody.lastImport.failed`), mais pas `folder-unavailable`.
- Pour Ali : le matin, tu peux lire le score d'hier en croyant que c'est celui d'aujourd'hui, sans savoir que l'import a raté.
- Correction proposée : garder l'issue du dernier essai automatique (code, date) dans un réglage local, effacée au succès ; la dire dans Apple Santé et sur la carte ; afficher « Résumé du … » en clair dès que le jour n'est pas aujourd'hui.
- Couvert par : aucun
- Relecture (confirmé) : relecteur-recuperation : folder-unavailable n'est que journalisé. Distinct de UI-3, à corriger ensemble ; sortir la date de l'ⓘ demande une Q-.

### CO-6 — Décharge des cycles de 4 et 6 semaines annoncée « moitié des séries »

- **Gravité : important** · confiance 87
- Fichier : src/i18n/fr.progression.ts:64, 83, 113 ; src/domain/training/mesocycle.ts:92-94 ; src/domain/training/prescribe.ts:202, 394, 672 ; en-tête incomplet src/domain/training/mesocycle.ts:15
- Preuve (non exécuté) : ces cycles posent 2 séries, charge × 0,9, RIR 3 à 4 (`PROGRAM_DELOAD_*`). Routine de 3 séries : « Deload : moitié des séries (2) » ; routine de 2 séries : rien n'est retiré. La proposition dit « au moins 4 répétitions en réserve » (`Math.max(target.rir, deloadRirAtLeast)`), l'écran du cycle « 3 à 4 » (fr.trainingCycle.ts:38). L'en-tête de mesocycle.ts ne décrit que « séries ÷ 2, charge × 0,8, RIR ≥ 4 ».
- Pour Ali : la même semaine de décharge est décrite de deux façons selon l'écran.
- Correction proposée : phrase propre quand `deloadSets` est fourni (« {sets} séries, charge à 90 %, 3 à 4 en réserve ») ; compléter l'en-tête.
- Couvert par : aucun
- Relecture (confirmé) : coach-sportif : 3 séries deviennent 2 et 2 restent 2, dites « moitié ». Cycles de 4 et 6 semaines seulement, calcul conforme à D-269.

### SF-2 — Rappels de coucher, du matin et de compléments : un réglage illisible vaut « désactivé » et efface les rappels posés

- **Gravité : important** · confiance 87
- Fichier : src/features/notifications/recoveryNotifications.ts:71-77 ; src/features/notifications/supplementNotifications.ts:68-74
- Preuve : scénario. Rappels de compléments activés et posés ; au retour au premier plan, `settings.get` échoue une fois. `readPrefs` fait
  `catch { return parseSupplementNotificationPrefs(null); }`, soit `enabled: false`. `hasOurs` est vrai, donc `pass` continue, planifie zéro et
  appelle `scheduler.replace([...others, ...ours])` avec `ours` vide : les rappels déjà posés sont retirés, statut `planned`, aucun journal d'échec.
  Ils ne reviennent qu'au passage suivant réussi.
  Second effet (récupération) : l'écran affiche les deux interrupteurs éteints ; en allumer un seul écrit `{ bedtime: true, morning: false }` par-dessus le réglage stocké.
  Le `catch` de RecoveryNotificationsSection.tsx:48 (« lecture en échec dite », C-129) ne se déclenche jamais pour ces réglages : le service avale l'erreur avant.
  Voisins dans SupplementsView.tsx : si l'enregistrement du choix échoue (`FAILED`), `setReminders({ enabled, result })` (ligne 236) montre quand même
  l'interrupteur dans l'état demandé ; si le chargement des rappels échoue (ligne 142), la section reste vide sans phrase.
- Pour Ali : tes rappels peuvent disparaître sans que rien ne le dise, et un réglage peut être écrasé.
- Correction proposée : reprendre la règle de `measurementNotifications.ts` (D-804) : `readPrefs` rejette, la planification rend `failed` sans toucher aux rappels posés, l'écran dit l'échec et garde les interrupteurs inactifs.
- Couvert par : aucun (D-804 : mesures seulement)
- Relecture (confirmé) : relecteur-recuperation : échec de lecture = interrupteurs éteints et rappel posé retiré ; la correction doit couvrir trois lectures. relecteur-nutrition (confirmé, important, 88) : même effet sur les compléments, réglage écrasé possible, cas rare réparé au passage suivant réussi.

### UI-2 — Séance : saisie non validée absente de l'écran après « Ajouter un exercice » ou « Remplacer » puis « Annuler »

- **Gravité : important** · confiance 85
- Fichier : src/features/training/session/ActiveSession.tsx:690-735 et 337-343 ; SetRow.tsx:238
- Preuve (non exécuté) : ouvrir le choix d'exercice rend un autre écran (retour anticipé) et démonte les lignes. La saisie part en base au démontage, mais « Annuler » fait seulement `setPicking(false)` ou `setReplacing(null)`, sans `reload()`. Les lignes remontées repartent de l'ancien `workout`.
  Scénario : taper 60 kg x 8 sans valider, « Ajouter un exercice », « Annuler » : le champ montre l'ancienne valeur, la base contient 60 x 8. Valider alors enregistre l'ancienne valeur.
- Pour Ali : ta saisie semble perdue, et valider sans regarder enregistre le mauvais chiffre.
- Correction proposée : relire la séance à l'annulation, une fois l'écriture du brouillon finie ; ou garder la séance montée et masquée (`hidden`).
- Couvert par : aucun
- Relecture (nuancé) : coach-sportif : exact, mais la saisie est en base et revient à la prochaine relecture. Le risque est de valider l'ancienne valeur entre-temps.

### UI-4 — Cycle : l'écran Programme ouvert ne suit pas la synchro et peut défaire un geste fait sur l'autre appareil

- **Gravité : important** · confiance 85
- Fichier : src/features/training/cycle/CycleView.tsx:152-165, 188 ; src/db/repositories/sql/mesocycleRepository.ts:231-242
- Preuve (non exécuté) : la lecture dépend de `[fetchCycle, apply, day]`, sans `useSyncedData`. `saving(record, spec)` construit la ligne depuis le `record` lu à l'ouverture, et `save` réécrit toutes les colonnes (`pauses`, `status`, `ended_on`…) sans vérifier que la ligne a changé.
  Scénario : Programme ouvert sur le PC ; pause posée sur l'iPhone et reçue par le PC ; « Anticiper la semaine légère » sur le PC réécrit `pauses` sans la pause, avec un horodatage plus récent, puis publie. Même chose pour un cycle clos sur l'iPhone : il redevient actif.
- Pour Ali : une pause ou une fin de cycle posée sur l'iPhone peut disparaître à cause d'un clic sur le PC.
- Correction proposée : `useSyncedData(['mesocycle', 'routine', 'workout'])`, et dans la transaction relire la ligne puis refuser (et réafficher) si son `hlc` a changé.
- Couvert par : aucun (#358 touche CycleView sans corriger)
- Relecture (confirmé) : sync-icloud : aucun useSyncedData, et save réécrit toutes les colonnes sans contrôle ; une pause reçue est effacée puis publiée, sans conflit au journal. coach-sportif (confirmé, important, 85) : une pause perdue casse aussi la constance.

### UI-6 — Changer d'onglet ou de section efface un travail en cours sans prévenir

- **Gravité : important** · confiance 80
- Fichier : src/features/training/RoutinesView.tsx:285-287, 475 ; src/features/nutrition/journal/JournalView.tsx:84 ; src/App.tsx:101-106 ; src/features/bodyProgress/VisbodySection.tsx:170-173
- Preuve (non exécuté) : App.tsx ne rend que l'onglet actif, donc le quitter démonte l'écran. La confirmation de l'éditeur de routine (`dirty ? setLeaving(true) : onClose()`) ne protège que son bouton de retour. L'assiette (`useState<Plate>([])`) vit dans l'écran Journal. Dans Visbody, changer la date fait `setDirty(false)` et la saisie n'est plus protégée.
  Scénario : modifier trois jours d'une routine, toucher « Aujourd'hui », revenir : tout est perdu, sans message. Même structure pour l'éditeur de recette et l'import de programme.
- Pour Ali : un appui sur la barre d'onglets peut effacer plusieurs minutes de saisie.
- Correction proposée : une garde commune de navigation (« Quitter sans enregistrer ? »), ou des brouillons gardés hors de l'écran.
- Couvert par : aucun (C-073 / D-356 : retour seulement ; BL-117 : fermeture de la recherche seulement)
- Relecture (confirmé) : App.tsx ne monte que l'onglet actif et navigation.ts n'a aucune garde : brouillon de routine et assiette perdus. Visbody : changer la date après la saisie vide les champs, contrairement au commentaire « jamais par-dessus une saisie ».

### UB-1 — Cardio : un suivi GPS retrouvé est écrasé après un refus de localisation

- **Gravité : important** · confiance 80
- Fichier : src/features/cardio/CardioGps.tsx:178 (aussi 163 et 193), 324, 181-182
- Preuve : scénario, non exécuté. (1) Un suivi interrompu est retrouvé ; « Reprendre » appelle `start(state.draft)` (l. 308). (2) La localisation est refusée : `setState({ kind: 'blocked', reason: 'gpsDenied' })` ; l'état ne garde pas le brouillon. (3) Ali autorise dans les réglages iOS, revient : le seul bouton est `<Button onClick={() => void start()}>` (l. 324), sans brouillon. (4) `track: resume === null ? emptyTrack() : restoreTrack(resume)` repart de 0, et la première écriture du nouveau suivi remplace l'unique brouillon. Même suite si l'accès est retiré pendant la sortie (événement `denied`, l. 163). Attendu : l'ancien tracé est encore proposé ; obtenu : 0 km, sans un mot. Quitter puis rouvrir l'écran avant d'appuyer sauve le brouillon.
- Pour Ali : une sortie déjà enregistrée peut disparaître si tu touches « Démarrer » après avoir réglé la permission.
- Correction proposée : après un blocage, relire le brouillon ; s'il existe, revenir à l'écran « suivi retrouvé » avec le message de refus.
- Couvert par : aucun (C-067, D-885, D-886 : autre cas)
- Relecture (confirmé) : Vérifié pas à pas : blocked ne garde pas le brouillon, start() repart d'emptyTrack et la première écriture est immédiate (lastDraftMs null). Aussi par gpsUnavailable si watch échoue, sans passer par les réglages. Rare ; quitter l'écran avant d'appuyer sauve le tracé, et tant que l'accès reste refusé rien n'est écrasé.

### DT-4 — Une « Séance proposée » terminée ne compte pas comme le jour du programme fait

- **Gravité : important** · confiance 78
- Fichier : src/features/training/session/generationInput.ts (`startGeneratedSession`, `start({ source: 'empty', … })`) ; src/db/repositories/sql/workoutRepository.ts:341-343 (`routineId: null, dayId: null`) ; src/domain/training/programDay.ts (`nextProgramDay` : `w.routineId !== routineId || w.routineDayId === null` ; `programDayFor` : `doneToday`)
- Preuve (non exécuté) : cycle actif, jour « Lundi — Poussée ». Ali passe par « Proposer une séance » (seule voie qui applique les séries et le RIR de la semaine), la fait et la termine.
  - Jours rattachés : `doneToday` est faux, la carte repropose la même séance le même jour (symptôme de C-063).
  - Sans jours rattachés : la rotation n'avance pas, le même jour revient à la séance suivante.
  Le lien local `training.cycleSession` garde la routine, pas le jour, et la carte ne le lit pas.
- Pour Ali : l'app te redemande la séance que tu viens de faire.
- Correction proposée : garder le jour de routine d'origine sur la séance proposée, sans déclencher « Mettre à jour la routine ? ». Un lien local ne suffit pas : l'autre appareil ne le verrait pas. Relecture sync-icloud si un champ publié est ajouté.
- Couvert par : aucun
- Relecture (nuancé) : coach-sportif : faits exacts, mais « séance proposée = séance libre » est écrit (sessionLink.ts, D-243) : à trancher par Ali. sync-icloud (champ publié : nuancé, important, 80) : routine_id et routine_day_id sont déjà publiés, aucune migration, mais ils ouvrent aussi la mise à jour de la routine.

### UI-7 — Profil : après une lecture en échec, « Enregistrer » efface le profil

- **Gravité : important** · confiance 55
- Fichier : src/features/settings/BodyScreen.tsx:105-107, 128-141 ; src/db/repositories/sql/bodyRepositories.ts:74-104
- Preuve (non exécuté) : si la première lecture échoue, les champs restent vides et le message dit un échec d'enregistrement (`errorSave`), pas de lecture. Le bouton reste actif. `saveProfile` envoie chaque champ vide comme `null`, et le dépôt documente « null efface, omis garde ». L'objectif effacé efface aussi le rythme (l. 89-91).
  Test qui échouerait : `profiles.get` rejette une fois, puis Ali saisit sa taille et enregistre. Attendu : sexe, objectif et année gardés ; obtenu : `null`, publié à l'autre appareil.
- Pour Ali : cas rare, mais ton profil et ton objectif pourraient être effacés sur les deux appareils.
- Correction proposée : bloquer l'enregistrement tant que la lecture n'a pas réussi, avec un message de lecture et « Réessayer » ; n'envoyer que les champs modifiés.
- Couvert par : aucun
- Relecture (confirmé) : relecteur-nutrition : saveProfile envoie null pour chaque champ vide et save efface sur null, objectif et rythme compris. Il faut une lecture en échec. Avis partagés : important (82) pour relecteur-nutrition, mineur (55) pour la passe à scores ; gravité haute gardée, confiance basse retenue.

### CO-10 — Journal de facteurs : le compteur n'est pas celui des jours renseignés

- **Gravité : mineur** · confiance 95
- Fichier : src/features/recovery/RecoveryProgress.tsx:138 ; src/i18n/fr.recoveryFactors.ts:35-36 ; src/domain/recovery/factors.ts:50-51
- Preuve (non exécuté) : le texte « Journal renseigné : {n} jours sur 30 » reçoit `analysis.pairedDays`, défini « Jours renseignés dont la Recovery du lendemain existe ». 25 jours remplis, 12 scores le lendemain : « 12 jours sur 30 ».
- Pour Ali : le compteur avance moins vite que tes saisies, sans dire pourquoi.
- Correction proposée : « {n} jours sur {min} avec un score de récupération le lendemain ».
- Couvert par : aucun
- Relecture (confirmé) : relecteur-recuperation : pairedDays est affiché comme « Journal renseigné ». Règle de calcul saine, seul le texte ment.

### UB-5 — Import d'archive : le refus annonce « dépasse 2 Mo », la limite est 48 Mio

- **Gravité : mineur** · confiance 95
- Fichier : src/i18n/fr.exportImport.ts:81 ; src/features/settings/ExportImportScreen.tsx:173 et 188
- Preuve : `files.pickBytes({ accept: ['.zip'] })` prend le plafond `DEFAULT_PICK_ARCHIVE_MAX_BYTES = 48 * 1024 * 1024` (src/platform/files/types.ts:59) ; le dépassement affiche `reasonTooLarge: 'le fichier dépasse 2 Mo.'`. Le texte d'export du même catalogue dit bien 48 Mio.
- Pour Ali : une archive trop lourde est refusée avec un chiffre faux, qui fait croire que 3 Mo serait déjà trop.
- Correction proposée : « le fichier dépasse 48 Mio. », avec un test qui lie le texte à la constante.
- Couvert par : aucun (C-136 / D-938 : limite relevée, texte oublié)
- Relecture (confirmé) : pickBytes plafonne à 48 Mio et le refus too-large affiche « dépasse 2 Mo ». Vu seulement avec une archive de plus de 48 Mio, que l'export refuse déjà de produire.

### CO-9 — ⓘ Récupération : « Base incomplète » dit aussi quand la base est complète

- **Gravité : mineur** · confiance 92
- Fichier : src/i18n/fr.recovery.ts:71 ; src/domain/recovery/daySummary.ts:76 (`level`, puis `if (level === 'B') keys.push('level_b_absolute_thresholds')`)
- Preuve (non exécuté) : le niveau est B dès que le score est nul et que sommeil et FC de repos existent. Base de 14 nuits, HRV absente cette nuit : raison `measure_missing_hrv`, niveau B, et l'ⓘ ajoute « Base incomplète : seuils généraux utilisés pour le sommeil. »
- Pour Ali : deux raisons se contredisent, « pas de HRV cette nuit » et « base incomplète ».
- Correction proposée : « Pas de score aujourd'hui : seuils généraux utilisés pour le sommeil. »
- Couvert par : aucun
- Relecture (confirmé) : relecteur-recuperation : le texte n'est vrai que pour une des causes du niveau B. Phrase derrière ⓘ, aucun calcul touché.

### CO-13 — Les textes envoient vers « Stratégie », la section s'appelle « Plan »

- **Gravité : mineur** · confiance 90
- Fichier : src/i18n/fr.nutrition.ts:11 (`sectionStrategy: 'Plan'`) contre 40, 365, 449, 450, 454, 458, 476
- Preuve : « Définis une cible dans Stratégie », bouton « Ouvrir Stratégie », « Modifiable plus tard dans Stratégie » ; l'onglet affiché porte le libellé « Plan ».
- Pour Ali : tu cherches un écran « Stratégie » qui n'est plus nommé ainsi.
- Correction proposée : remplacer « Stratégie » par « Plan » dans ces textes.
- Couvert par : aucun
- Relecture (confirmé) : relecteur-nutrition : section nommée « Plan », « Stratégie » dans les textes, les maquettes et le § 15.5. Le nom à garder se tranche par Ali (Q-).

### SF-5 — Plus › Apple Santé : « dernier import 07:12 » sans la date

- **Gravité : mineur** · confiance 90
- Fichier : src/features/settings/PlusSections.tsx:84, 121
- Preuve : `formatLocalTime(lastImport, …)` ne rend que `HH:MM`, inséré dans « via Raccourcis · dernier import {time} ». Un import d'il y a cinq jours s'affiche comme celui de ce matin. Cas visé : HealthKit bloqué (compte Apple gratuit, `healthkit.entitlementMissing`). Aggrave SF-4.
- Pour Ali : la ligne a l'air à jour même si l'import ne marche plus depuis des jours.
- Correction proposée : ajouter le jour quand ce n'est pas aujourd'hui.
- Couvert par : aucun
- Relecture (confirmé) : relecteur-recuperation : formatLocalTime coupe à HH:MM ; visible seulement quand entitlementMissing est vrai. Aggrave SF-4, mais défaut distinct.

### SF-6 — Blessures : lecture en échec affichée « Aucune gêne déclarée »

- **Gravité : mineur** · confiance 90 · aussi relevé sous UI-11
- Fichier : src/features/settings/injuries/InjuriesSection.tsx:48-52, 159 ; src/features/settings/injuries/InjuryCheckinCard.tsx:34-38 ; src/features/app/TodayCheckin.tsx:63
- Preuve : refus de `loadInjuries` → `() => undefined`, `value` reste `EMPTY`, et `value.items.length === 0` affiche `tInjuries('empty')`. La carte de check-in disparaît sans phrase ; le résumé du check-in du matin n'est que journalisé. Pas de perte : `saveInjuries` n'écrit que les gênes changées.
- Pour Ali : tes gênes semblent effacées alors qu'elles sont toujours là, et tu peux les redéclarer en double.
- Correction proposée : état d'échec et « Réessayer » ; ne jamais afficher « Aucune gêne » sans lecture réussie.
- Couvert par : aucun
- Relecture (confirmé) : relecteur-recuperation : lecture en échec = « Aucune gêne déclarée » ; même constat et même fichier que UI-11, SF-6 ajoute la carte de check-in. Aucune donnée perdue.

### CO-1 — Premier check-in : la condition affichée n'est pas celle du calcul

- **Gravité : mineur** · confiance 88
- Fichier : src/i18n/fr.nutrition.ts:441 (affiché par src/features/nutrition/checkIn/CheckInView.tsx:194) ; commentaire src/domain/nutrition/firstCheckIn.ts:17 ; calcul src/domain/nutrition/checkIn.ts:149
- Preuve (non exécuté) : l'ⓘ dit « D'ici là, il faut au moins 4 jours complets et 2 pesées sur cette semaine ». Le calcul fait `const coverage = current === null ? null : twoWeekCoverage(...)`. (a) Cible en cours, première semaine avec 4 jours et 2 pesées : la semaine d'avant est vide, le check-in est suspendu. (b) Aucune cible : aucun minimum n'est exigé (D-475).
- Pour Ali : tu remplis la semaine demandée et le check-in reste suspendu ; ou, sans cible, on te demande un minimum inutile.
- Correction proposée : avec cible, « 4 jours complets et 2 pesées par semaine, deux semaines de suite » ; sans cible, retirer la phrase. Corriger le commentaire.
- Couvert par : aucun
- Relecture (confirmé) : relecteur-nutrition : (a) et (b) exacts, mais l'écran « premier check-in » ne concerne plus Ali sauf réinstallation. Aucun calcul faux.

### CO-4 — Pourcentages écrits en dur alors qu'ils sont réglables par exercice

- **Gravité : mineur** · confiance 88
- Fichier : src/i18n/fr.progression.ts:37, 57, 79, 105 ; src/i18n/fr.trainingRecovery.ts:8, 10, 13, 15 ; src/i18n/fr.trainingCycle.ts:53 ; bornes src/domain/training/config.ts:125-136
- Preuve (non exécuté) : « Réglages du moteur » (D-902) accepte `fatigueDrop` de 5 à 50 %, `maxGainPerSession` de 1 à 10 %, `lowRecoveryLoad` et `deloadLoad` de 50 à 100 %. Avec `fatigueDrop` = 10 %, une baisse de 12 % déclenche « plus de 20 % de répétitions en moins ». Avec `maxGainPerSession` = 5 %, la phrase dit « plafonnée à +10 % ». `explain.ts` tire déjà d'autres valeurs de `activeConfig`.
- Pour Ali : si tu changes un réglage, l'explication continue de citer l'ancien chiffre.
- Correction proposée : passer la valeur de `activeConfig` en paramètre ; pour la séance entière, ajouter « sauf réglage de l'exercice ».
- Couvert par : aucun
- Relecture (confirmé) : coach-sportif : faux seulement après une surcharge posée par Ali ; charge calculée juste.

### CO-5 — Réglages du moteur : « ne peut que rendre le moteur plus prudent » est faux

- **Gravité : mineur** · confiance 88
- Fichier : src/i18n/fr.trainingTuning.ts:6 ; même affirmation en commentaire, src/domain/training/config.ts:121-123
- Preuve (non exécuté) : bornes `lowRecoveryLoad` max 1, `deloadLoad` max 1, `fatigueDrop` max 0,5, `stallSessions` max 10, `detrainStartDays` max 60. À 100 %, la charge n'est plus réduite en récupération basse ni en deload ; à 50 %, l'alerte de fatigue ne part presque plus. Seuls le plafond de hausse et le recalibrage « Facile » sont bornés du côté prudent.
- Pour Ali : tu peux désactiver une protection en croyant que c'est impossible.
- Correction proposée : dire quels réglages réduisent une protection, ou resserrer les bornes (choix à te soumettre) ; aligner le commentaire.
- Couvert par : aucun
- Relecture (confirmé) : coach-sportif : phrase fausse, mais il faut taper soi-même 100 % et les bornes sont affichées. Corriger la phrase, pas les bornes.

### SF-8 — Repos par défaut : enregistrement en échec, la valeur revient en arrière sans explication

- **Gravité : mineur** · confiance 88
- Fichier : src/features/training/session/SessionScreen.tsx:98-105
- Preuve : `settings.set('training.restSeconds', seconds).catch(async () => { … setLoad({ … restSetting: stored }) })` : ni message ni journal. Si la relecture échoue aussi, `.catch(() => null)` affiche « aucun réglage » à la place de la valeur stockée.
- Pour Ali : ton choix de repos s'annule tout seul, sans que tu saches pourquoi.
- Correction proposée : message d'échec à côté du champ, et valeur précédente gardée si la relecture échoue.
- Couvert par : aucun
- Relecture (confirmé) : coach-sportif : la valeur affichée reste juste dans le cas simple, seul le message manque. Aucun effet sur les charges.

### SI-6 — En séance : le compteur du bloc compte les mini-séries, la numérotation non

- **Gravité : mineur** · confiance 88
- Fichier : src/features/training/session/ActiveSession.tsx:820, 835-845 ; comparer à la numérotation `!isMiniSet(set)`, vers la ligne 945
- Preuve (non exécuté) : `block.sets.filter((s) => s.setKind !== 'warmup')`. Une activation et 3 mini-séries, puis 2 séries : la liste numérote 1 à 3, l'en-tête dit « n/6 ».
- Pour Ali : l'en-tête annonce 6 séries là où tu en vois 3.
- Correction proposée : même filtre `isMiniSet` aux deux endroits.
- Couvert par : aucun (non corrigé par #375)
- Relecture (confirmé) : coach-sportif : work et doneWork comptent les mini-séries, rank non. L'en-tête doit suivre la numérotation, pas le volume en ⅔.

### TY-4 — Exertion : les portés mesurés en mètres comptent zéro

- **Gravité : mineur** · confiance 88
- Fichier : src/features/settings/recoveryImport/index.ts:38-41 ; src/domain/recovery/exertion.ts (`setRepetitions`) ; src/domain/recovery/types.ts:39-55
- Preuve (non exécuté) : un porté validé a `reps: null`, `durationSec: null`, `distanceM: 40`. `RecoverySet` n'a pas de distance ; `setRepetitions` rend `null` et `dayExertion` fait `if (total === null || multiplier === null) continue;`. Scénario : seule séance du jour, 5 × 40 m à 30 kg. Obtenu : 0 point d'effort, comme un jour sans séance. La récupération par muscle, elle, compte bien ces séries (muscleRecovery.ts).
- Pour Ali : tes marches du fermier n'ajoutent rien à l'effort du jour.
- Correction proposée : ajouter `distanceM` à `RecoverySet` et fixer une équivalence en répétitions (choix de calcul : question à Ali avant de coder), ou dire à l'écran que les portés ne sont pas comptés.
- Couvert par : D-1335 (à coder)
- Relecture (nuancé) : relecteur-recuperation : confirmé pour deux exercices, réglé par D-1335 ; aucune équivalence mètres vers répétitions sourcée. coach-sportif (confirmé, mineur, 85) lui renvoie la décision.

### UB-2 — Séance : la récupération par muscle est figée au calcul, celle d'Aujourd'hui avance avec l'heure

- **Gravité : mineur** · confiance 88
- Fichier : src/features/training/session/RecoverySession.tsx:105 ; comparer src/features/bodymap/TodayMuscleMap.tsx:49
- Preuve : la séance lit `percent: r.percent` ; Aujourd'hui lit `muscleRecoveryPercentAt(r, nowIso)`, dont le commentaire (src/domain/recovery/muscleRecovery.ts:50-54) dit que « la valeur écrite au calcul est un instantané […] l'affichage la recalcule ». Test qui échouerait, non exécuté : ligne `percent: 45, hours: 48, lastWorkedAt: il y a 36 h` ; attendu 75 % partout ; obtenu 75 % dans Aujourd'hui, 45 % dans Séance, donc sous le seuil de 50 % et classé « à ménager ». L'écart dure le plus sur le PC, qui ne recalcule jamais ces lignes.
- Pour Ali : le même muscle peut être « récupéré » dans Aujourd'hui et « à ménager » dans la séance, au même moment.
- Correction proposée : appliquer `muscleRecoveryPercentAt` dans RecoverySession.
- Couvert par : C-062 (fait, cet écran oublié)
- Relecture (confirmé) : RecoverySession lit r.percent brut, seul TodayMuscleMap appelle muscleRecoveryPercentAt. Effet limité à un texte de suggestion prudente : aucune charge ni série changée (musclesToSpare n'a pas d'autre appelant).

### SI-4 — « Cette semaine » (Aujourd'hui, PC) compte des jours et les appelle « séances »

- **Gravité : mineur** · confiance 86
- Fichier : src/features/app/TodayPcSide.tsx:134, 168, 175 ; comparer à src/features/progress/constancyData.ts:30-31
- Preuve (non exécuté) : `count = week.filter((d) => doneDays.has(d.day)).length`, où `doneDays` est un ensemble de jours, affiché avec « {n} séances ». Deux séances le même jour : « 1 séance » ici, 2 dans Constance. Le jour est aussi pris sur `endedAt` ici et sur `startedAt` dans Constance (D-389 : jour du début) ; cette partie est UI-13. Seules les 10 dernières séances sont lues.
- Pour Ali : deux écrans peuvent donner un nombre de séances différent pour la même semaine.
- Correction proposée : compter les séances avec `closedStarts()`, comme Constance.
- Couvert par : aucun
- Relecture (confirmé) : coach-sportif : doneDays est un ensemble de jours affiché « séances ». La partie minuit est UI-13.

### CO-12 — Stagnation : « trois pistes ci-dessous » quand il n'y en a que deux

- **Gravité : mineur** · confiance 85
- Fichier : src/i18n/fr.progression.ts:106 ; src/domain/training/constraints.ts:204 et 215-217 ; src/domain/training/prescribe.ts:736
- Preuve (non exécuté) : exercice assisté, `lighter` renvoie null, donc pas de mini-deload ; distance, `stallOptions` a deux entrées ; charge déjà au minimum du matériel, même effet. L'alerte annonce toujours trois pistes.
- Pour Ali : tu cherches une troisième piste qui n'existe pas.
- Correction proposée : « des pistes ci-dessous », ou le nombre réel en paramètre.
- Couvert par : aucun
- Relecture (confirmé) : relecteur-nutrition (coach-sportif, maître, ne l'a pas jugé) : prescribe.ts:736 donne deux options, le texte en annonce toujours trois.

### SF-9 — Rappels de sommeil : autorisation iOS retirée ensuite, l'interrupteur reste allumé sans avertissement

- **Gravité : mineur** · confiance 85
- Fichier : src/features/notifications/recoveryNotifications.ts:113-116 ; src/features/settings/recoveryImport/index.ts:82 ; src/features/settings/RecoveryNotificationsSection.tsx:42-51
- Preuve : rappels activés, puis notifications coupées dans Réglages iOS. Après chaque import, `afterImport` rend `permission` (journal seul) et son résultat est ignoré. À l'ouverture de l'écran, seuls `readPrefs` et `readProposal` sont appelés : interrupteurs allumés, aucun message. Compléments et mesures, eux, replanifient à l'ouverture de leur écran et disent l'état.
- Pour Ali : l'app affiche un rappel actif qui ne sonnera jamais.
- Correction proposée : appeler `replan()` à l'ouverture de la section et afficher `MESSAGE[status]`.
- Couvert par : aucun
- Relecture (confirmé) : relecteur-recuperation : la section n'appelle que readPrefs et readProposal, et le statut de afterImport est ignoré. À corriger après SF-2.

### TY-2 — Exertion : une série gauche/droite ne compte que le côté le plus faible

- **Gravité : mineur** · confiance 85
- Fichier : src/features/settings/recoveryImport/index.ts:38-41 ; src/domain/recovery/exertion.ts (`setRepetitions`, `dayExertion`) ; type src/domain/recovery/types.ts:39-55
- Preuve (non exécuté) : `RecoverySet` n'a pas de champ pour les côtés, et la conversion copie `reps: s.reps`, qui vaut par construction le côté le plus faible (setTechnique.ts:96-99). Le tonnage de la séance et la courbe utilisent `liftedReps` (G + D) : closure.ts:71, exerciseCurve.ts:95. Scénario : rowing haltère à un bras, 4 séries de 30 kg, G 10 / D 10, difficulté « ok ». Kilos soulevés affichés : 4 × 30 × 20 = 2 400 kg. Exertion calculée sur 4 × 30 × 10 = 1 200 kg. Même effet sur un exercice unilatéral en durée (secondes du côté faible).
- Pour Ali : une séance faite surtout côté par côté pèse environ deux fois moins dans l'effort du jour que dans les kilos soulevés de la même séance.
- Correction proposée : passer `liftedReps(s)` (et la somme des côtés en durée) à `RecoverySet`, avec un test ; ou écrire en décision que l'Exertion garde le côté faible.
- Couvert par : D-1335 (à coder)
- Relecture (nuancé) : relecteur-recuperation : fait exact, mais D-1335 remplace le tonnage par ressenti × minutes, et la correction proposée créerait un écart avec les exercices à deux haltères. Ne pas corriger à part.

### UI-9 — Pesée supprimée d'un seul appui, sans confirmation ni annulation

- **Gravité : mineur** · confiance 85
- Fichier : src/features/settings/BodyScreen.tsx:174-182, 251
- Preuve (non exécuté) : « x » appelle directement `removeWeight`, donc `softDelete`, propagé par la synchro. Une pesée venue de Santé et supprimée ne revient pas à l'import (bodyRepositories.ts:155). Les autres mesures demandent confirmation (BodyProgress.tsx:450).
- Pour Ali : un appui raté efface une pesée sur les deux appareils.
- Correction proposée : même `ConfirmDialog` que les mesures.
- Couvert par : aucun
- Relecture (confirmé) : relecteur-nutrition : « × » appelle removeWeight sans confirmation, et une pesée Santé supprimée ne revient pas à l'import. Une pesée manuelle peut être ressaisie.

### TY-3 — Pesée importée de Raccourcis : jour recalculé dans le fuseau actuel, à l'inverse des autres mesures du même import

- **Gravité : mineur** · confiance 82
- Fichier : src/features/settings/healthBodyImport/service.ts:172 ; src/db/repositories/sql/bodyRepositories.ts:137 ; src/domain/recovery/shortcutFiles.ts:127-129
- Preuve (non exécuté) : `parseBodyFile` choisit une valeur par jour avec le décalage écrit dans le fichier (`offsetMin !== null ? localDayAt(at, offsetMin) : …`). `applyWeights` jette ce jour (`d.day`) et transmet le fuseau de l'appareil ; `saveHealth` recalcule `utcToLocal(input.measuredAt, input.timezone).date`. La masse grasse, le tour de taille et les fibres gardent `d.day`. Scénario : pesée à New York le 10/11 à 22 h (`2026-11-10T22:00:00-05:00`). Import sur place : ligne du 10/11. Retour à Paris, le fichier couvre encore ce jour : le même instant donne le 11/11 à 4 h, nouvel identifiant `weightId('2026-11-11','health')`, donc deuxième ligne pour une seule pesée. Autre cas, import seulement au retour, avec aussi une pesée le 11/11 à 7 h (-05:00) : les deux jours lus tombent sur le 11/11, la plus récente écrase l'autre et le 10/11 n'a aucune pesée, alors que la masse grasse y est.
- Pour Ali : après un voyage avec décalage horaire, une pesée du soir peut apparaître deux fois ou remplacer celle du lendemain, ce qui fausse un peu la tendance.
- Correction proposée : faire accepter à `saveHealth` le jour déjà calculé par la lecture du fichier ; traiter de même l'import manuel (src/domain/health/shortcutWeights.ts:68, qui utilise volontairement le fuseau de l'appareil, REV-01 constat 9) pour garder une seule règle. Test avec un décalage différent du fuseau de l'appareil : les tests actuels du service n'utilisent que Europe/Paris.
- Couvert par : C-058 en partie
- Relecture (nuancé) : relecteur-nutrition : exact et contraire à la lettre de D-551, mais l'autre règle (REV-01) est écrite : choix à confirmer par Ali. Effet faible, il faut un voyage et une pesée du soir.

### CO-11 — Onboarding : « pour estimer tes charges de départ »

- **Gravité : mineur** · confiance 80
- Fichier : src/i18n/fr.onboarding.ts:24 et 62
- Preuve (non exécuté) : « Pour estimer tes charges de départ et ta dépense » et « Les charges de départ restent prudentes ». Aucune charge de départ n'est tirée du profil : D-72 (1) et D-414, « toujours saisie par Ali » ; un exercice sans historique donne `to-enter`. La seule estimation est celle du remplacement, depuis un autre exercice (replacement.ts).
- Pour Ali : l'app promet des charges de départ qu'elle te demandera de saisir.
- Correction proposée : « Pour estimer ta dépense et tes cibles » ; « Tu saisis la première charge, l'app l'ajuste ensuite ». À revoir avec D-1325 (programmes connus, pas encore dans main).
- Couvert par : aucun (#362 en partie, sans toucher ce texte)
- Relecture (nuancé) : coach-sportif : contraire à D-72 (1) et D-414, mais lu une fois et sans effet sur un calcul.

### SI-1 — Récupération par muscle : chaque mini-série compte pour une série entière

- **Gravité : mineur** · confiance 80
- Fichier : src/features/settings/recoveryImport/index.ts:32-48 ; src/domain/recovery/muscleRecovery.ts:22-27
- Preuve (non exécuté) : la conversion des séances ne garde que `isWarmup`, `techniqueParentId` est perdu ; le calcul ajoute ensuite `m.weight * difficultyFactor` pour chaque série cochée. Trois séries myo-reps de développé (1 activation + 4 mini-séries chacune) : 15 séries effectives au lieu de 3 (D-1219) ou 7 (D-1342, 1 + ⅓ par mini-série). Avec `referenceEffectiveSets` = 6, le facteur atteint le plafond 1,5, soit 108 h pour les pectoraux (72 h de base), contre 84 h avec 7 séries. La PR #378 (origin/RECUP-1812) réécrit ce calcul mais compte toujours toutes les séries.
- Pour Ali : après une séance en myo-reps, l'app dit tes muscles fatigués plus longtemps qu'ils ne devraient l'être selon tes propres règles.
- Correction proposée : passer par la même unité de volume que Progrès (`volumeUnits` de #375) dans la conversion ; test avec une série myo-reps. À faire de préférence dans #378.
- Couvert par : aucun (non corrigé par #378 ni #375)
- Relecture (nuancé) : coach-sportif : mini-séries bien comptées entières, mais l'exemple atteint le même plafond (108 h) avec D-1353 ; l'écart reste pour les petites séances. Décision renvoyée au relecteur-recuperation, qui ne l'a pas jugé.

### UI-12 — Eau : réglage invisible sans message si sa lecture échoue

- **Gravité : mineur** · confiance 80
- Fichier : src/features/nutrition/water/WaterPlan.tsx:23-27, 33
- Preuve (non exécuté) : `loadWaterSettings(data).then(...)` sans gestion du rejet ; `target` reste `null` et le composant rend `null`.
- Pour Ali : le bloc disparaît sans explication.
- Correction proposée : afficher une ligne d'échec avec « Réessayer ».
- Couvert par : aucun
- Relecture (confirmé) : relecteur-nutrition : loadWaterSettings sans catch ; rejet non géré, bloc absent sans phrase.

### UB-6 — Import « Remplacer » : la liste de ce qui sera supprimé oublie des familles

- **Gravité : mineur** · confiance 80
- Fichier : src/i18n/fr.exportImport.ts:62 (aussi 11 et 61)
- Preuve : le texte cite « profil, pesées, entraînement, nutrition, récupération, mensurations, compléments, cardio ». Les tables de l'archive comprennent aussi `injury`, `exercise_exclusion`, `water_intake` et `exercise_video_link` (src/domain/exportImport/archive.ts:100). Les gênes, donnée de santé, ne sont citées ni à l'export ni au remplacement.
- Pour Ali : « Remplacer » peut effacer tes gênes déclarées et tes verres d'eau sans que la phrase les nomme.
- Correction proposée : compléter les trois textes.
- Couvert par : aucun
- Relecture (confirmé) : exportHint, mergeHint et replaceHint ne citent ni gênes, ni eau, ni exercices écartés, ni liens vidéo, pourtant dans TRAINING_EXPORT_TABLES. Le texte dit « toutes ses familles » et le nombre de suppressions est confirmé.

### UB-9 — Import Santé : « Jamais importé. » pour un fichier déjà importé

- **Gravité : mineur** · confiance 80
- Fichier : src/features/settings/HealthBodyImportSection.tsx:142 et 148 ; src/features/settings/healthBodyImport/service.ts (fin de `run`, `state.set`, et le `catch` qui écrit `files: []`)
- Preuve : chaque passage remplace le résumé entier par l'état des fichiers de CE passage. Un fichier absent cette fois est gardé `state: 'absent'` ; la ligne cherche `f.state === 'imported'`, ne trouve rien et affiche `bodyNever`. Scénario, non exécuté : poids importé lundi, fichier de poids absent mardi : la ligne Poids dit « Jamais importé. »
- Pour Ali : tes données sont bien là, mais l'écran dit qu'elles n'ont jamais été importées.
- Correction proposée : garder par fichier la date et les compteurs du dernier import réussi.
- Couvert par : aucun
- Relecture (confirmé) : Chaque passage réécrit le résumé entier ; un fichier absent ou un passage en échec (files vide) fait afficher « Jamais importé. » pour un type déjà importé. Affichage seul, données intactes.

### UI-8 — Double appui sur « Enregistrer » : complément ou gêne créés en double

- **Gravité : mineur** · confiance 78
- Fichier : src/features/nutrition/supplements/SupplementsView.tsx:189-210, 331 ; src/features/settings/injuries/InjuriesSection.tsx:83, 151 ; src/db/repositories/sql/supplementRepository.ts:64-82
- Preuve (non exécuté) : aucun état « occupé », bouton jamais désactivé, identifiant neuf à chaque appel. Deux appuis avant la fin de la première écriture créent deux lignes, publiées ; pour un complément, les rappels sont doublés.
- Pour Ali : un doublon à supprimer à la main, avec deux rappels.
- Correction proposée : garde par référence et bouton désactivé pendant l'écriture, comme C-077.
- Couvert par : aucun
- Relecture (confirmé) : relecteur-nutrition (part compléments seulement) : save n'a ni garde ni bouton désactivé, create à chaque appel.

### UI-13 — Séance à cheval sur minuit : jour différent selon l'écran

- **Gravité : mineur** · confiance 78
- Fichier : src/features/app/TodayPcSide.tsx:134 ; src/features/progress/constancyData.ts:31 ; src/features/training/cycle/CycleView.tsx (`closedSince`)
- Preuve (non exécuté) : la semaine d'Aujourd'hui et le compte du cycle utilisent `endedAt`, la constance utilise `started_at`. Séance du dimanche 23 h 30 au lundi 0 h 30 : comptée cette semaine dans Progrès, la suivante dans Aujourd'hui. D-349 retient la date de début pour la séance du jour.
- Pour Ali : rare, mais deux écrans peuvent donner deux comptes de semaine.
- Correction proposée : une seule fonction « jour de la séance », sur le début.
- Couvert par : aucun
- Relecture (nuancé) : coach-sportif : vrai entre Aujourd'hui PC et Constance (D-349, D-389), aussi la partie minuit de SI-4. Ne pas étendre à l'Exertion, qui compte volontairement le jour de fin.

### UI-10 — Pesée : date figée à l'ouverture de l'écran

- **Gravité : mineur** · confiance 72
- Fichier : src/features/settings/BodyScreen.tsx:74
- Preuve (non exécuté) : `useState(todayOf(...))` n'est jamais relu. Écran laissé ouvert la nuit : la pesée du matin est proposée à la date de la veille et remplace la pesée manuelle de ce jour (même identifiant date + source).
- Pour Ali : une pesée peut être rangée à la veille ; la date reste visible et modifiable.
- Correction proposée : suivre `useLocalDay` tant que la date n'a pas été choisie à la main.
- Couvert par : aucun
- Relecture (confirmé) : relecteur-nutrition : date jamais relue et saveManual remplace la pesée manuelle de la veille. La date reste visible à l'écran.

### UB-7 — Cardio : la date et l'heure du formulaire restent celles de l'ouverture

- **Gravité : mineur** · confiance 72
- Fichier : src/features/cardio/CardioView.tsx:105-122
- Preuve : `useState<Form>(blank)` lit l'horloge une fois ; rien ne la relit au changement de jour ni au retour au premier plan. Scénario, non exécuté : écran ouvert à 22:00, repris le lendemain à 08:00, durée saisie, enregistrement : la séance est datée d'hier 22:00.
- Pour Ali : une séance de cardio peut être rangée la veille si l'app est restée ouverte ; la date est visible, mais pas signalée.
- Correction proposée : tant que la date et l'heure n'ont pas été touchées, les relire au premier plan et à l'enregistrement.
- Couvert par : aucun (même famille que UI-10 ; C-074, C-096 : autres écrans)
- Relecture (confirmé) : useState(blank) lu à l'ouverture, jamais relu avant l'enregistrement ; date et heure visibles et modifiables. Demande un écran laissé ouvert.

### UB-4 — Apple Santé : le blocage « compte gratuit » est mémorisé pour toujours

- **Gravité : mineur** · confiance 68
- Fichier : src/features/settings/AppleHealthScreen.tsx:94, 115-116 ; src/features/settings/PlusSections.tsx:95 ; src/domain/dataReset.ts:142
- Preuve : `settings.set('healthkit.entitlementMissing', true)` est la seule écriture de production ; rien ne remet `false`, et « Repartir de zéro » garde la valeur (`'kept'`). `blocked = knownBlocked || …` puis `canAsk = … && !blocked` retirent « Autoriser l'accès », seul chemin qui referait l'essai. Scénario, non exécuté : blocage noté avec le compte gratuit ; app re-signée avec un compte développeur ; l'écran annonce encore Santé inaccessible, sans bouton.
- Pour Ali : si tu passes au compte développeur, l'accès direct à Apple Santé restera caché sur l'iPhone actuel.
- Correction proposée : un bouton « Réessayer », ou oublier le blocage quand la version ou la signature change.
- Couvert par : aucun (D-69 : définitif tant que le compte est gratuit ; D-1066 : question du 04/01)
- Relecture (nuancé) : Aucun code ne remet false et le bouton est masqué : exact. Sans effet aujourd'hui ; ne compte que si Ali prend un compte développeur, question ouverte pour le 4 janvier 2027. À corriger avant ce passage.

### UB-8 — Recettes : une lecture de la base en échec est présentée comme « Ciqual indisponible », sans résultat

- **Gravité : mineur** · confiance 68
- Fichier : src/features/nutrition/recipes/IngredientPicker.tsx:43
- Preuve : tout échec de `searchCatalogue` devient `{ hits: [], ciqual: 'unavailable', staleOff: [] }` : l'écran accuse la table Ciqual, dit qu'aucun aliment ne correspond et n'offre pas de réessai. La recherche du journal distingue ce cas (`failed: true` dans FoodSearchPanel, C-101).
- Pour Ali : tu peux croire que ton aliment n'existe pas et le recréer en double.
- Correction proposée : même état d'échec et même bouton « Réessayer » que FoodSearchPanel.
- Couvert par : aucun (C-101 : journal seulement)
- Relecture (confirmé) : Le catch rend ciqual unavailable et zéro résultat : l'écran dit « seules tes fiches sont proposées » puis « aucun », sans réessai. Demande une lecture SQLite en échec.

### SF-7 — Séance allégée ou fatigue déclarée : choix illisible à la reprise, charges pleines sans le dire

- **Gravité : mineur** · confiance 60
- Fichier : src/features/training/session/redDayState.ts:70 ; src/features/training/session/ActiveSession.tsx:233, 158
- Preuve : séance démarrée par « Alléger la séance » (choix `accepted`, `lightened` dans `training.redDay`). App rouverte, lecture du réglage en échec : `.catch(() => null)`, donc `saved === null`, et l'état est reconstruit avec `choice: null` : plus de modulation. Au mieux la journée rouge est reproposée, au pire (`recovery` illisible aussi) rien. Même chose pour `training.declaredFatigue`. D-1105 prévoit « illisible : rien » pour l'OFFRE, pas pour un choix déjà accepté.
- Pour Ali : après une réouverture, les charges proposées peuvent remonter alors que tu avais choisi une séance allégée.
- Correction proposée : distinguer « illisible » d'« absent » et le dire dans la séance.
- Couvert par : aucun
- Relecture (nuancé) : coach-sportif : voulu en partie (commentaire d'ActiveSession), mais le choix déjà accepté n'y est pas traité ; rare. relecteur-recuperation (confirmé pour la lecture, mineur, 70) : la proposition revient si le score reste rouge.

### UB-10 — Deux lectures en échec affichées comme un état normal (matériel, rappels de compléments)

- **Gravité : mineur** · confiance 52
- Fichier : src/features/settings/PlusHome.tsx:31-40 et 83 ; src/features/nutrition/supplements/SupplementsView.tsx:141-144 et 408
- Preuve : (a) l'échec de `getActive()` est avalé (`.catch(() => undefined)`), `name` reste `null` et la ligne affiche « Aucun profil » ; même texte pendant le chargement. (b) si le service de rappels échoue, l'erreur est seulement journalisée, `reminders` reste `null` : la section « Rappels » ne montre que son titre, sans interrupteur ni message.
- Pour Ali : l'app peut dire que tu n'as pas de profil de matériel, ou cacher l'interrupteur des rappels, alors que c'est une lecture ratée.
- Correction proposée : un état « Lecture impossible » dans les deux cas.
- Couvert par : aucun (voisin de SF-2)
- Relecture (nuancé) : Exact dans les deux cas, mais lecture en échec très rare et sans perte. Pour le matériel, null pendant la lecture est documenté dans le code, sans que l'écran le distingue de « aucun profil ».

### DA-5 — L'export ne vérifie pas que son contenu sera accepté à l'import

- **Gravité : mineur** · confiance 50
- Fichier : src/features/settings/ExportImportScreen.tsx:154 ; src/domain/exportImport/archive.ts:634
- Preuve (non exécuté) : avant d'enregistrer, l'export ne contrôle que la taille (`exportFitsImportLimit(archive.bytes.length)`), sous le commentaire « jamais d'archive qu'on ne saurait pas réimporter ». À l'import, une seule ligne hors règles refuse toute l'archive : `if (!rowBoundsOk(name, id, values)) throw new ArchiveError('invalid-data')`. Ces règles réutilisent des validations de saisie (`validateSupplementDraft`, `normalizeVideoLink`) : si l'une est durcie dans une version future, une ancienne ligne rendrait la sauvegarde illisible, et l'export dirait quand même « enregistré ».
- Pour Ali : tu pourrais découvrir qu'une sauvegarde est inutilisable seulement le jour où tu en as besoin.
- Correction proposée : relire l'archive avec `parseExportArchive` avant de l'enregistrer et nommer la table en cause en cas de refus ; mesurer le coût sur iPhone.
- Couvert par : C-136 / D-335 en partie (taille)
- Relecture (nuancé) : Seule la taille est contrôlée avant l'enregistrement et une ligne hors bornes refuse toute l'archive : exact. Mais aucune ligne fautive connue aujourd'hui ; risque futur, c'est une amélioration et non un défaut.

### SI-10 — Jour d'entraînement : seules les 60 dernières séances sont connues, les jours plus anciens passent en « repos »

- **Gravité : mineur** · confiance 50
- Fichier : src/features/nutrition/dayType.ts:9, 18 ; utilisé par dashboard/model.ts:89 et journal/JournalView.tsx:124
- Preuve (non exécuté) : `listClosed(60)`. Une séance faite hors des jours prévus, plus ancienne que les 60 dernières, n'est plus dans `strengthDays` : `dayTypeOf` rend `rest` et la cible affichée pour ce jour change. `closedStarts()` donne déjà toutes les dates sans limite.
- Pour Ali : en remontant loin dans le journal, un jour de séance peut afficher la cible de repos.
- Correction proposée : lire `closedStarts()`.
- Couvert par : aucun
- Relecture (confirmé) : listClosed(60) vérifié. Touche seulement l'affichage de jours anciens, avec une cible de repos et une séance faite hors des jours prévus.

### UI-14 — Séance : une relecture ratée est annoncée comme un enregistrement raté

- **Gravité : mineur** · confiance 50
- Fichier : src/features/training/session/ActiveSession.tsx:309-327
- Preuve (non exécuté) : la transaction et la relecture `get(workout.id)` partagent le même `catch`. Si l'écriture réussit et que la relecture échoue, l'écran dit l'échec et garde l'ancien état ; refaire « Ajouter une série » en crée une deuxième.
- Pour Ali : rare ; un message d'échec alors que la donnée est bien enregistrée.
- Correction proposée : séparer les deux échecs et proposer de relire.
- Couvert par : aucun
- Relecture (nuancé) : write() partage bien un seul catch entre la transaction et la relecture ; il faut qu'une lecture échoue juste après une écriture réussie, cas très rare et sans perte (une série en trop, visible).

## Constats écartés

- **SI-12 — Limites de synchro écrites deux fois (TypeScript et Rust), sans test d'égalité trouvé** : Faux positif : y08_4_limits_match_typescript_and_vectors (src-tauri/tests/desktop/sync_crypto.rs:226) lit limits.ts et compare neuf limites à Rust, plus les vecteurs. Il ne couvre pas toutes les constantes, mais « aucun test » est faux.
- **SI-13 — Début de semaine recopié dans les calculs de Progrès, sans test d'égalité** : Copie voulue et expliquée dans progressStats.ts (taille du bundle), et ses tests couvrent déjà dimanche et samedi sur des dates fixes. Il ne manque qu'un test d'égalité ; aucun écart actuel.

## Zones non lues ou lues en partie

Aucune zone ci-dessous n'est déclarée saine : elle n'a pas été jugée. Les zones lues par une seconde passe ne sont pas citées.

- **Tests** : environ 1 488 fichiers triés par script, une trentaine lus. La justesse des valeurs attendues (moteur, nutrition, récupération) n'est pas jugée ; tests Rust vus surtout par leurs noms ; `tests/visual`, `tests/bundle`, `tests/nsis` survolés.
- **Natif** : plugin SQL vendored non comparé à sa version d'origine (absente du dépôt) ; `src-tauri/tests`, `src/platform/pdf/writer`, fin de `src/platform/logs/sanitize.ts`, tables de `backup_triggers.rs`.
- **Synchro** : `src/platform/sync/memory.ts` (double de test) non comparé au stockage Rust ; textes des catalogues de synchro.
- **Base** : `src/db/seed`, 4 lecteurs de `src/db/parse`, dépôts hérités de CircleTasks.
- **Règles métier** : `eventOccurrences.ts`, `eventReminders.ts` et le détail des modèles hérités.
- **Écrans** : silhouette et cartes d'options de l'accueil, `renderPdf.ts`, `ShortcutsHelp`, export des journaux, feuilles de style ; une partie des textes contrôlée seulement par recherche de chiffres.
- **Scripts et contenu** : `scripts/cleanup`, `scripts/plus-mutants`, outils ponctuels ; textes d'exécution des exercices et poids des muscles (coach-sportif) ; valeurs Ciqual non recomparées à la source.
- **Accessibilité** : pas de passe dédiée.

## Choix qui te reviendront

Aucune Q- n'est ouverte ici, comme demandé. Après ta relecture, ces constats demanderont une question avant tout code : DT-2, DT-4, DT-5 avec DT-8, DA-2, DB-1, SI-1, TE-2, TY-3, CO-13, et la place de la date du résumé (UI-3, SF-4). TY-2 et TY-4 disparaissent avec D-1335.
