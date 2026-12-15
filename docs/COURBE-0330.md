# COURBE-0330 — Courbe par exercice (e1RM, meilleure série, volume ; records ; périodes ; historique)

Ticket L (400k), lot 0.33 (docs/LOT-0.33.0.md, point 2 ; appelé COURBE-0331 dans le découpage, renommé : une seule version 0.33.0, D-1047).
Registre : BL-209. Décision d'Ali : D-1025 (07/12). Chapitres : PRD § 17.1 (records, graphiques < 300 ms), § 14.2 (fiche, historique),
§ 11.2 et § 11.3 (Epley, exclusions), § 23.1 (budget graphiques), § 18.4 (charte). Aucune migration, aucune table nouvelle, rien de publié
en plus : lecture seule des séances closes par `progression().history` (dépôt existant).

## Passe product-owner (15/12)

### Lecture du code (avant)

- La fiche de la Bibliothèque (`LibraryView.tsx`, `library/ExerciseSheetStats.tsx`) montre déjà le 1RM estimé, le record de charge, une
  évolution du 1RM sur 8 semaines (SVG maison, D-394 : Recharts n'a jamais été importé) et les séances (au plus 12 lues, défaut
  `HISTORY_SESSIONS_LOADED`). Aucune période, aucune meilleure série, aucun volume par séance, aucun record marqué sur une courbe.
- e1RM : `analyzeHistory` (`estimate1rm.ts`, Epley du moteur) exclut échauffements, drops, partielles, chronométrées, séries non faites,
  aberrantes non confirmées, séances à moins de 50 % et séances de décharge.
- Records : `sheetRecord` (`exerciseSheet.ts`, fiche) et `personalRecords` (`closure.ts`, résumé de séance) retiennent les séries de
  travail validées avec charge et répétitions, hors aberrantes non confirmées (`isUnconfirmedOutlier`). Ni l'un ni l'autre ne connaît la
  décharge : `closure.ts` le dit (« les séances de décharge ... comptent comme ordinaires »). D-1025 demande la décharge exclue : la courbe
  l'exclut par le marqueur `deload` déjà lu par le dépôt (le même que celui du moteur), écart consigné en D- (voir plus bas).
- Graphiques existants : SVG calculés à part du rendu (`periodCurveGeometry`, `features/bodyProgress/bodyZone.ts`, courbe de Corps ; `Trend`
  de la fiche) ; périodes de Corps par `SegmentedControl` (`BODY_PERIODS`, `addMonths`, `domain/bodyProgress/period.ts`).

### Critères (Given / When / Then)

1. **Trois courbes.** Étant donné un exercice à charge avec des séances closes, quand Ali ouvre sa courbe, alors il choisit entre « 1RM
   estimé » (Epley du moteur, une valeur par séance retenue par `analyzeHistory`), « Meilleure série » (charge × répétitions la plus haute
   de la séance, charge et répétitions dites) et « Volume » (somme charge × répétitions des séries retenues de la séance).
2. **Exclusions.** Étant donné une séance de décharge et des séries d'échauffement, quand la courbe est calculée, alors la décharge ne donne
   aucun point (dans le tableau : « Décharge : hors courbe ») et les échauffements ne comptent dans aucune des trois valeurs. Les séries
   retenues sont celles du record de la fiche (même fonction que `sheetRecord`, jamais une copie), l'e1RM celui du moteur
   (`analyzeHistory`).
3. **Records marqués.** Étant donné l'historique complet (avant la période comprise), quand une séance dépasse strictement la meilleure
   valeur de toutes les séances antérieures retenues pour cette courbe, alors son point est marqué « record » (forme distincte, pas la
   couleur seule) et le tableau le dit ; la première séance n'est jamais un record (règle de `personalRecords`).
4. **Périodes.** Quand Ali choisit 3 mois, 6 mois, 1 an ou Tout, alors seuls les points des séances closes de la période (jour local, de
   la date d'aujourd'hui moins la période à aujourd'hui inclus) sont tracés ; 3 mois par défaut (comme Corps, D-718). Moins de deux points :
   pas de tracé, la phrase le dit (et la valeur unique est donnée).
5. **Tableau.** Sous la courbe, un tableau liste les séances de l'exercice dans la période, de la plus récente à la plus ancienne : date,
   1RM estimé, meilleure série, volume, record ; une valeur absente s'écrit « — » avec la raison (décharge, séance partielle, aucune série
   de travail).
6. **Accès.** La courbe est dans la fiche de l'exercice (Entraînement › Bibliothèque : onglet Historique sur l'iPhone, colonne de droite sur
   le PC) et depuis la séance (menu « … » de l'exercice : « Courbe de l'exercice », au même endroit que les réglages du moteur).
7. **Non applicable.** Exercice sans charge (chrono, distance), assisté ou au poids du corps : pas de courbe, la raison est dite (mêmes
   raisons que le 1RM de la fiche).
8. **Lecture.** Lecture illisible : « Historique illisible », jamais une courbe vide présentée comme vraie. Plus de séances que la lecture
   n'en prend : la limite est dite (« les N dernières séances »), jamais une coupe silencieuse.
9. **Performance et bundle.** Calcul des séries < 300 ms sur trois ans d'historique (`test:perf`) ; bloc à la demande (import dynamique,
   catalogue de textes chargé avec lui, assertion « hors du départ »), bundle de départ inchangé (≤ 358 400 octets gzip).
10. **Charte.** Aucune couleur en dur (tokens), chiffres tabulaires, cibles ≥ 44 pt, textes en français dans `src/i18n`, image nommée par
    une phrase et tableau lisible par VoiceOver.

### Hors périmètre

- Recharts (D-394 : SVG maison) ; export de la courbe ; comparaison entre exercices ; modification des records du résumé de séance.
