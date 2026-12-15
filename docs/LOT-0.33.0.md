# Lot 0.33 — cinq fonctions nouvelles, après la refonte (prompt d'Ali du 07/12/2026, recopié)

**Mise à jour du 10/12 (D-1047)** : une seule publication 0.33.0, après la refonte de Plus (0.32.3) ; ordre de
développement : calculateur de disques et courbe par exercice, puis eau et bilan PDF, puis séance allégée en dernier. Les versions
0.33.1 et 0.33.2 et la mention de 0.32.4 ci-dessous sont caduques.

**Mise à jour du 15/12 (D-1071, D-1073)** : la 0.33.0 part dès qu'elle est prête (D-1045), sans fenêtre de date ; BL-245 (début de
semaine dans « Prochaine séance ») y entre s'il est prêt, sans la bloquer ; plus de limite fixe au nombre d'agents en parallèle.

Décisions : D-1023 à D-1029 (docs/decisions.md) ; registre : BL-206 à BL-212 (docs/backlog.md, section 9) ; question fermée Q-60
(docs/decisions-a-prendre.md). Aucun code avant la publication de la refonte (lot 0.32, docs/LOT-0.32.0.md, dernière version 0.32.4).

## Prompt

Demande d'Ali du 07/12/2026 : cinq nouvelles fonctionnalités, à livrer APRÈS la refonte des écrans (Refonte-ecrans), dans les nouveaux
écrans.

Avant d'agir : relis docs/reprise.md, docs/backlog.md et docs/decisions.md sur origin/main. Consigne en D- et ouvre les lignes au
registre maintenant ; propose le découpage en lots avec une estimation ; ne code qu'une fois la refonte publiée. Mêmes règles qu'avant :
test rouge puis vert, relecture indépendante, relecture sync-icloud pour toute table publiée nouvelle ou modifiée, CI verte avant
fusion, aucune donnée réelle, PC et iPhone le même jour. Aucune donnée corporelle envoyée à un service extérieur. Les calculs vivent
dans le domaine pur, testés avec des valeurs inventées.

1. CALCULATEUR DE DISQUES (Entraînement)
- Pour une charge à la barre (séance, fiche d'exercice, proposition), affiche les disques à mettre de chaque côté, à partir du profil
  de Matériel actif : barre (olympique, EZ, hexagonale, droite), disques disponibles et leur nombre.
- Exemple attendu (valeurs inventées) : 82,5 kg avec une barre de 20 kg → par côté : 20 + 10 + 1,25. Si la charge est impossible avec
  le matériel, propose la plus proche en dessous et dis-le.
- Accès : toucher la charge sur la ligne de la série en cours. Barre guidée Smith : poids à vide du profil, ou « à vérifier en salle ».

2. COURBE PAR EXERCICE (Entraînement › Bibliothèque › fiche, et depuis la séance)
- Courbes dans le temps : e1RM (Epley, même formule que le moteur), meilleure série, volume par séance ; records marqués ; périodes
  3 mois, 6 mois, 1 an, Tout.
- Séances de décharge et séries d'échauffement exclues (règles actuelles des records).
- Tableau de l'historique des séances de l'exercice sous la courbe.

3. SUIVI DE L'EAU (Nutrition et Aujourd'hui)
- Sur Aujourd'hui (bloc Nutrition) : « + verre » d'un geste, total du jour et cible.
- Cible quotidienne réglable dans Nutrition › Plan (2,5 l par défaut), taille du verre réglable (250 ml par défaut).
- Nouvelle donnée synchronisée (migration, relecture sync-icloud). Historique sur 7 jours dans Nutrition › Bilan.
- Import Apple Santé de l'eau seulement si le raccourci l'envoie déjà ; sinon, saisie dans l'app uniquement.

4. SÉANCE ADAPTÉE À LA RÉCUPÉRATION (Aujourd'hui et séance)
- Quand le score de récupération du jour est bas (seuil à proposer et à me soumettre en question fermée), la carte « Séance du jour »
  propose « Alléger la séance » : séries réduites et charges baissées selon les règles du moteur (comme la journée rouge actuelle).
  Rien ne change sans mon accord.
- Sans score de récupération (données manquantes), aucune proposition.
- La raison est dite derrière ⓘ.

5. BILAN MENSUEL PDF (Progrès › Séances › Exporter)
- Un PDF par mois : poids (tendance), mensurations et ratios, Strength Score et ses groupes, adhérence et volume, nutrition moyenne,
  récupération moyenne, records du mois.
- Généré localement sur l'appareil, sans réseau ; enregistrement choisi par moi (Fichiers sur l'iPhone, « Enregistrer sous » sur le
  PC). Aucune donnée réelle dans les tests ni dans les exemples.

Écarté pour l'instant (à réévaluer le lundi 4 janvier 2027 avec D-412) : widgets d'écran d'accueil et app Apple Watch, à cause de la
limite de signature de SideStore.

## Ce qui existe déjà (relevé du 07/12 sur origin/main v0.31.6)

- Calculateur : `src/domain/training/plates.ts` (SESS-01c, § 13.2) calcule déjà les disques par côté et le reste non atteignable ; il
  est affiché dans les extras d'exercice de la séance (`src/features/training/session/ExerciseExtras.tsx`). Manquent : l'accès par la
  charge de la série en cours, la fiche et la proposition, le type de barre du profil actif, la barre Smith, la phrase « charge la plus
  proche en dessous ».
- Journée rouge : `src/domain/training/redDay.ts` propose au lancement une baisse des charges (× 0,95) quand la Recovery du jour est
  ≤ `lowRecovery` (33) ; séries inchangées (D-93 révisée, D-170).
- e1RM : `src/domain/training/estimate1rm.ts` (Epley, formule du moteur).
- Eau : aucune donnée ni table.
- PDF : lecture seule (`src/platform/pdf`, import de programme) ; aucune écriture de PDF.

## Découpage et estimation (D-1023)

D-1047 (10/12) : le lot sort en UNE publication ; les numéros 0.33.1 et 0.33.2 ci-dessous ne gardent que l'ordre de travail.

| Version | Ticket | Contenu | Module | Taille |
|---|---|---|---|---|
| 0.33.0 | PLATES-0330 | Calculateur : charge de la série en cours touchable, fiche, proposition ; barre du profil actif ; Smith ; charge la plus proche en dessous dite | training, domain | M |
| 0.33.0 | ALLEGER-0330 | « Alléger la séance » sur la carte Séance du jour (seuil Q-60), séries réduites et charges baissées par le moteur, ⓘ | training, recovery, domain | M |
| 0.33.1 | EAU-0331 | Table publiée nouvelle (migration, catalogue de synchro, relecture sync-icloud), « + verre », cible et verre dans Plan, 7 jours dans Bilan, import Santé conditionnel | nutrition, db, sync | L |
| 0.33.1 | COURBE-0331 | Courbes e1RM, meilleure série, volume ; records ; périodes ; historique sous la courbe ; accès depuis la séance | training, progress | L |
| 0.33.2 | PDF-0332 | Bilan mensuel PDF généré sur l'appareil ; dépendance ou écrivain maison à trancher par architect (ADR) ; enregistrement par Fichiers / Enregistrer sous | progress, platform | L |
| 0.33.0 | CONSTATS-0330 | Bilan : jour en cours à part, hors couverture et balance (BL-240, D-1064) ; Force : soulevé de terre roumain à la barre aux ischios seuils validés (BL-239, D-1065, D-1068) | nutrition, progress, domain | S |
| chaque version | REL-0.33.x | Version, CHANGELOG, planchers de tests, captures CI, constats d'Ali | release | S |

Total estimé : 2 M + 3 L + 4 S ≈ 1,70 M jetons sur trois versions, après 0.32.4.
