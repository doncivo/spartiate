# Lot 0.34 — huit fonctions issues de la comparaison avec dix apps de musculation (décisions d'Ali du 10/12/2026)

Décisions : D-1048 à D-1058 (docs/decisions.md) ; registre : BL-221 à BL-230 (docs/backlog.md, section 10) ; étude Apple Watch :
docs/WATCH-0340.md. Apps comparées par Ali : Alpha Progression, Hevy, Fitbod, Strong, Boostcamp, JEFIT, MacroFactor Workouts, Gravl,
JuggernautAI, Caliber.

## Place dans l'ordre global (D-1047, D-1048)

0.32.3 (refonte de Plus) → lot 0.33 (cinq fonctions, docs/LOT-0.33.0.md) → **lot 0.34** → Mensurations (BL-177, BL-179, BL-180) →
fiabilité (C-113, C-152, BL-157, BL-220). Aucun code du lot 0.34 avant la publication du lot 0.33. Le lot 0.34 sort en **une
publication par fonction** (0.34.x, PC et iPhone le même jour), dès que la fonction est prête (D-1072, amende la publication unique ;
D-1045). Les détails ci-dessous (règles des programmes, bouton vidéo sur la fiche et en séance, pas vers le PC dans le lot
fiabilité, libellés des correctifs) sont validés par Ali tels quels (D-1074). Agents en parallèle sans limite fixe (D-1071).

## Ordre de développement

| # | Fonction | Décision | Registre | Taille | Relecture sync-icloud |
|---|----------|----------|----------|--------|-----------------------|
| 1 | Programmes connus : 5/3/1 (Wendler), GZCL, nSuns, PPL hypertrophie, Haut/Bas hypertrophie, StrongLifts 5×5 | D-1049 | BL-221 | L | non (contenu embarqué) |
| 2 | Vidéos d'exercices par lien externe, 196 liens relus par Ali, lien modifiable depuis la fiche | D-1050 | BL-222 | M | oui si le lien modifié est publié |
| 3 | Myo-reps, rest-pause, suivi gauche/droite des unilatéraux | D-1051 | BL-223 | L | oui |
| 4 | Carte du corps (récupération du jour, volume de la semaine) et « Équilibre des mouvements » | D-1052 | BL-224 | L | non (lecture seule) |
| 5 | Séance effort maximal en fin de cycle, après la décharge | D-1053 | BL-225 | M | oui si le cycle porte le recalage |
| 6 | « Copier le résumé de la semaine » (séances seules, presse-papiers) | D-1054 | BL-226 | S | non |
| 7 | Export CSV des séances (une ligne par série) | D-1055 | BL-227 | S | non |
| 8 | Succès (constance, records) et note par exercice (stabilité, amplitude) avec ⓘ | D-1056 | BL-228 | L | oui si les succès sont stockés |

Hors lot : étude Apple Watch (D-1057, BL-229 ; tranchée : D-1063, essai annulé : D-1066) ; écartés par Ali (D-1058, BL-230).

## Points à trancher dans chaque ticket (product-owner)

- 1 : le schéma des programmes (`content/programs`) ne décrit aujourd'hui qu'une périodisation générique (séries, RIR, facteur de
  charge par semaine). Le cycle mensuel du 5/3/1, la règle du 5×5 (+ charge à chaque réussite, −10 % après 3 échecs) et les niveaux
  T1/T2/T3 du GZCL demandent une extension **additive** du schéma (champ de méthode de progression, versionné), validée par le même
  script `scripts/content/validate-content.mjs` ; les règles vivent dans `src/domain/training`, vecteurs inventés. ADR avant code si
  le moteur change de contrat. Ali relit chaque programme avant la publication (comme H-8). Provenance dans docs/licences.md.
- 2 : aucun téléchargement : le lien s'ouvre dans le navigateur du système (réseau requis, dit à l'écran). Liste des 196 liens
  proposée dans un fichier relu par Ali avant toute intégration. Lien modifié par Ali : stockage (local ou publié) tranché en ticket.
- 3 : migration additive, règles du 1RM, du volume et des records écrites pour chaque type, lecture des exports antérieurs garantie.
- 5 : proposée, acceptable ou ignorable, jamais imposée ; le 1RM recalé n'écrase pas l'historique.
- 6 : aucune donnée corporelle (poids, HRV, FC, sommeil, mensurations, photos), aucun appel réseau ; presse-papiers seulement.
- 8 : la note par exercice explique son calcul derrière ⓘ ; aucun succès social ni partage.

## Règles du lot

Mêmes règles que les lots 0.32 et 0.33 : test rouge puis vert, quatre passes (product-owner, agent du module, qa-test, code-reviewer),
garde « rien ne disparaît » pour tout écran touché, preuve par mutant dès le brief, relecture sync-icloud pour toute table publiée
nouvelle ou modifiée, CI verte avant fusion, aucune donnée réelle, chargement à la demande (bundle de départ ≤ 358 400 octets gzip).

## Reporté

Apple Watch (développement), widgets et micronutriments : réévaluation le lundi 4 janvier 2027 (D-652, D-1029, D-1057).
