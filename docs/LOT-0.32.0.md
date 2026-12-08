# Lot 0.32 — refonte des écrans PC et iPhone (prompt d'Ali du 07/12/2026, recopié)

Recopie fidèle, à une exception près : les valeurs du prompt d'origine (poids, date et durée de la séance restée ouverte, charges de la
maquette) sont remplacées par « … » ou par un exemple synthétique, le dépôt étant public (D-318, `scripts/release/privacy.test.ts`).
Décisions du lot : D-1011 à D-1022 et D-1030 (docs/decisions.md) ; registre : BL-190 à BL-205, BL-213, BL-214 (docs/backlog.md, section 8).

## Prompt

Demande d'Ali du 07/12/2026 : refonte des écrans PC et iPhone (navigation, moins de texte), d'après une recette écran par écran avec
captures et maquettes validées par Ali.

Avant d'agir : relis docs/reprise.md, docs/backlog.md, docs/decisions.md et docs/decisions-a-prendre.md sur origin/main (v0.31.6).
Consigne les décisions en D- et ouvre les lignes au registre (numéros suivants libres). Propose-moi le découpage en lots avec une
estimation, puis enchaîne sans m'attendre. Mêmes règles qu'avant : test rouge puis vert, relecture indépendante, relecture sync-icloud
dès qu'une table publiée change, CI verte avant fusion, aucune donnée réelle (ni dans les tests, ni dans les captures, ni dans les
fixtures), pas de push sur main, pas de force push, aucun tag supprimé ou reposé, PC et iPhone publiés le même jour, aucune attente
inactive de la CI.

RÈGLE ABSOLUE : aucune fonction, aucun bloc et aucune donnée existants ne disparaissent. Pour chaque écran refondu, commence par
l'inventaire de tout ce qu'il affiche aujourd'hui, y compris Entraînement › Journal, que je n'ai pas fait passer en recette. Un test
vérifie ensuite que chaque élément de l'inventaire se retrouve dans le nouvel écran, même derrière un « › », un ⓘ ou un menu ⋯.

RÈGLES DE TEXTE, pour tous les écrans :
- Les explications passent derrière un ⓘ que l'on touche ; plus aucun paragraphe explicatif permanent sous les blocs.
- Un état vide tient en une ligne (« Disponible après… », « Rien encore cette semaine »), et les listes de valeurs à 0 ou « — » sont masquées.
- Les onglets tiennent dans la largeur de l'iPhone (16 Pro Max) sans défilement caché ; sinon, on réduit leur nombre.
- Aucune consigne propre au PC sur l'iPhone (« Alt + flèche »), et inversement.

LOT 1 — DÉFAUTS, en premier
1. Séance restée ouverte : une séance non terminée depuis plus de 24 h (aujourd'hui « Jeudi — Poussée », 0/20, chrono de plus de
   400 h) n'affiche plus « Reprendre la séance ». Elle affiche un bandeau « Séance de jeudi J/M restée ouverte (0 série) : Terminer ·
   Abandonner », sur Aujourd'hui et sur Entraînement. Le chrono est borné.
2. Poids : Aujourd'hui affiche … kg (dernière pesée) et Nutrition ou Force affichent … kg (tendance), sans dire lequel est lequel.
   Chaque affichage dit « tendance » ou « dernière pesée le … ».
3. Cycles multiples : « Plusieurs cycles sont actifs (commencés sur deux appareils) ». Propose une résolution (garder le plus récent,
   clore l'autre à sa date), sous forme de question fermée si elle est irréversible.
4. Compléments : retours à la ligne cassés (« 14:1 / 5 », « 5 / g »).
5. Plus : la ligne « Expire le … » prend le titre « Signature SideStore ».
6. Plus : « Oublier » (iCloud Drive / Spartiate) passe dans la zone « Avancé » (lot 6), avec une confirmation à taper.

LOT 2 — AUJOURD'HUI (iPhone et PC), maquette validée. Ordre de haut en bas :
- Bandeau de séance restée ouverte (si elle existe), et indicateur de synchro (« À jour », ou un retard).
- Séance du jour : nom, semaine du cycle, exercices, séries, durée estimée, bouton Démarrer.
- Récupération : score sur 100 avec une phrase (« Bonne forme, séance normale »), puis HRV, FC au repos et Sommeil en trois cases ;
  les explications derrière ⓘ.
- Nutrition : kcal restantes, une barre, une ligne P / G / L, un bouton « + Repas » (qui ouvre Rechercher, Ajout rapide, Repas
  rapides, Recettes) et « Récents ».
- Compléments : cochés d'un geste, compteur « 0 sur 3 ».
- Check-in du matin replié en une ligne (fatigue, sommeil, les 9 cases « ce qui a compté hier », pas) ; il s'ouvre au toucher.
- Poids : tendance et dernière pesée sur une ligne, bouton « + Pesée ».
- Retirés d'Aujourd'hui : Constance et Pas (ils restent dans Progrès et dans le check-in). Objectif : environ un écran et demi au
  lieu de six.

LOT 3 — PROGRÈS : 4 onglets au lieu de 6 (Séances, Force, Corps, Récup)
- Séances : « Cette semaine » (l'ancien Bilan : faits, conseil, et derrière « › » les semaines précédentes et Exporter) ; Constance
  (calendrier derrière « › ») ; Adhérence et Prescriptions respectées en 4 cases ; Volume par muscle (5 lignes, les autres muscles et
  la moyenne sur 8 semaines derrière « › »).
- Force : Strength Score ; Détail par mouvement, Méthode et groupes inconnus derrière « › ».
- Corps : inchangé (Mesures, Santé, VISBODY, Photos ; Mensurations du lot 0.30.1).
- Récup : Tendances sur 30 jours (4 cases, courbe au toucher) ; Activité (Pas, Cardio en zone 2, Cardio sur 4 semaines, Objectifs) ;
  Ce qui change ta Recovery ; Notes du matin derrière « › ».

LOT 4 — NUTRITION : 3 onglets au lieu de 6 (Journal, Bilan, Plan)
- Journal : navigation par jour, kcal restantes et P / G / L, repas du jour, un seul bouton « + Ajouter » (Rechercher, Ajout rapide,
  Repas rapides, Recettes), choix Non déclarée / Complète / Incomplète avec ⓘ.
- Bilan : un bandeau qui dit pourquoi rien ne se calcule, avec un lien vers l'écran qui règle le problème (« Dépense inconnue :
  renseigne ton niveau d'activité », « aucune pesée depuis le … : vérifier l'import Santé ») ; Balance sur 7 jours ; Poids sur 28
  jours (tendance, dernière pesée, courbe derrière « › ») ; Dépense estimée ; résultat du check-in du lundi (détail des semaines
  derrière « › »).
- Plan : Objectif (objectif du profil, rythme, niveau d'activité, « À renseigner » en couleur s'il manque) ; Cible (Modifier, jours
  de repos, historique des cibles derrière « › ») ; style et jour du check-in ; Gérer les compléments ; Mes recettes.

LOT 5 — ENTRAÎNEMENT : 4 onglets (Programme, Journal, Cardio, Bibliothèque)
- Programme regroupe Routines et Cycle. Matériel passe dans Plus.
- « Changer de programme » (bilan) propose « Aujourd'hui » (défaut) ou « Lundi prochain », date passée refusée, comme « Commencer le
  cycle » (D-1040, test rouge puis vert).
- Écran de séance compact, maquette validée :
  - En-tête : retour, nom de la séance, chrono, compteur de séries ; Pause ; Forme (Frais / Normal / Fatigué) ; le repos par défaut
    dans un menu.
  - Récupération par muscle sur une ligne repliable.
  - Exercice : vignette d'illustration (licence visible en grand) ; nombre de séries et repos ; proposition sur une ligne (exemple
    synthétique « 50 kg × 10·9·8·8 », raison derrière ⓘ, OK / Modifier / Refuser).
  - Une ligne par série : n°, cible, kg, répétitions, RIR, bouton ✓. La série en cours est mise en évidence, avec − / + sur la charge
    et les répétitions ; mêmes contrôles sur toutes les séries.
  - Type de série par appui long sur la ligne (Normale, Échauffement, Échec, Dégressive, Partielle) ; l'explication des types
    n'apparaît qu'une fois, dans ce menu. Glisser vers la gauche = supprimer, avec Annuler (Q-38).
  - Ressenti Facile / Juste / Dur en une ligne.
  - Menu ⋯ de l'exercice : + Série, Remplacer, Sauter, Retirer, Retirer et ne plus proposer, Deload pour cette séance, Notes,
    Réglages du moteur.
  - Demande d'Ali : dès que la dernière série d'un exercice est validée, l'exercice se replie en un résumé (« 4 séries · 50 kg · fait
    ✓ ») et l'exercice suivant s'ouvre automatiquement, avec ses séries, sa proposition, les valeurs de la dernière fois et le repos ;
    l'écran défile jusqu'à lui. Un exercice terminé se rouvre au toucher pour corriger. Les exercices pas encore commencés sont repliés.
  - En bas : + Exercice, Circuit, Abandonner (confirmation), Terminer la séance.
- Cardio : le ressenti devient 10 boutons en ligne ; les espaces vides entre les champs disparaissent ; l'aide sur la durée passe
  derrière ⓘ.

LOT 6 — PLUS
- Matériel (venu d'Entraînement) : profils de matériel ; cases à cocher regroupées par famille (Barres, Haltères et kettlebells,
  Machines, Poulies, Bancs, Accessoires), repliées, avec un compteur « 12 sur 28 » ; libellés ambigus corrigés (« Pas 2 kg » devient
  « Écart entre haltères : 2 kg » ; « Kettlebells 4 · 20 » devient « Kettlebells : 4 à 20 kg » ; une étiquette sur chaque disque).
- En haut, une carte « État de l'app » : synchro (« À jour », ou le retard en couleur), signature SideStore (date d'expiration,
  iPhone seulement), dernière sauvegarde, version. Toucher une ligne ouvre l'écran concerné.
- Ensuite, une liste courte de 6 lignes, chacune ouvrant son sous-écran avec un résumé à droite :
  1. Profil et poids (taille, dernière pesée, objectif).
  2. Matériel (profil actif).
  3. Sources et synchro (Apple Santé, Appareils et synchro, dossier iCloud Drive / Spartiate).
  4. Réglages (Thème, Début de semaine, Format de l'heure, Fuseau horaire, Face ID).
  5. Données (Export et import, Sauvegarde automatique et Restaurer).
  6. À propos (Version, Journaux, Licences).
- Zone « Avancé », en bas, en texte rouge : Repartir de zéro, Oublier le dossier iCloud Drive, Réinitialiser la synchronisation.
  Chacune demande une confirmation à taper (comme EFFACER aujourd'hui).
- Chaque appareil ne montre que ce qui le concerne : Face ID et Signature SideStore sont masqués sur le PC.

LIVRABLES : l'inventaire de chaque écran, les D- et BL-, le découpage en lots avec estimation, les captures de CI des nouveaux écrans
sur iPhone et PC, et la liste des constats que je ferai sur mes appareils.

## Découpage et estimation (D-1011)

Budgets au barème de CLAUDE.md (S 50k, M 150k, L 400k jetons) ; dépassement consigné, jamais d'arrêt (D-333). Une version par lot,
PC et iPhone publiés le même jour (tag `vX.Y.Z` puis `ios-vX.Y.Z`). Une PR par module (D-374), quatre passes par ticket.

| Version | Ticket | Contenu | Module | Taille |
|---|---|---|---|---|
| 0.32.0 | UI-0320 | Inventaires des 5 écrans (docs/refonte/inventaire/), garde « rien ne disparaît » (statique), D-, BL-, ce plan | docs, qualité | M |
| 0.32.0 | UI-0320b | Composants communs ⓘ (InfoTip), ligne « › » (DisclosureRow), menu ⋯ (OverflowMenu), état vide d'une ligne, garde des onglets à 440 px et des consignes par plateforme | ui | M |
| 0.32.0 | FIX-0320a | Séance restée ouverte > 24 h : bandeau Terminer · Abandonner sur Aujourd'hui et Entraînement, chrono borné | training, domain | M |
| 0.32.0 | FIX-0320b | Poids : « tendance » ou « dernière pesée le … » sur chaque affichage | nutrition, app | S |
| 0.32.0 | FIX-0320c | Cycles multiples : question fermée « garder le plus récent, clore l'autre à sa date » (table publiée `mesocycle` : relecture sync-icloud) | training, sync | M |
| 0.32.0 | FIX-0320d | Compléments : retours à la ligne cassés | nutrition | S |
| 0.32.0 | FIX-0320e | Plus : titre « Signature SideStore » | settings | S |
| 0.32.1 | TODAY-0321 | Aujourd'hui iPhone et PC (ordre de la maquette ; Constance et Pas retirés vers Progrès et le check-in) + test DOM « rien ne disparaît » | app, recovery, nutrition | L |
| 0.32.2 | PROG-0322 | Progrès en 4 onglets + test DOM | progress | L |
| 0.32.2 | NUTRI-0322 | Nutrition en 3 onglets, bandeau du Bilan avec lien + test DOM | nutrition | L |
| 0.32.3 | TRAIN-0323 | Entraînement en 4 onglets (Programme = Routines + Cycle ; Journal inchangé), Cardio compact + test DOM | training, cardio | M |
| 0.32.3 | SEANCE-0323 | Séance compacte, repli et ouverture automatique de l'exercice suivant + test DOM | training | L |
| 0.32.4 | PLUS-0324 | Plus : carte État de l'app, 6 lignes, zone Avancé (Oublier, Repartir de zéro, Réinitialiser la synchro, confirmations à taper), masquage par plateforme, Matériel déplacé et regroupé + test DOM | settings, sync (relecture), training | L |
| chaque version | REL-0.32.x | Version, CHANGELOG, planchers de tests, captures CI, constats d'Ali | release | S |

Total estimé : 4 M + 4 S + 6 L ≈ 3,2 M jetons sur cinq versions. Ordre : 0.32.0, puis 0.32.1 ; PROG-0322 et NUTRI-0322 en parallèle
(dossiers disjoints) ; TRAIN-0323 et SEANCE-0323 enchaînés (même dossier) ; PLUS-0324 peut démarrer pendant la revue de 0.32.3.
