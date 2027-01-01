# RECUP-1812 — récupération selon les sources (D-1334 à D-1337)

Décisions d'Ali du 18/12/2026 (D- dans #371) : D-1334 (Q-156 B), D-1335 (Q-157 B), D-1336 (Q-158 B), D-1337 (Q-159 B). Chapitre : 16 (§ 16.1, § 16.3).
Branche RECUP-1812 depuis `origin/main` `b19da869`, PR #378. Relecture : relecteur-recuperation (D-1330).

## Codé (test rouge puis vert)

- D-1337 : « sommeil court » au niveau B sous 7 h, message sans effet sur le score. Rouge `96c1c872c`, vert `7a1b41d33`.
- D-1336 : récupération par muscle 48 h hors échec, × volume (borné à [0,5 ; 1]) × (1 + 0,5 × part des séries « Dur »). Rouge `2a7069f57`,
  vert `7a4ec6ebc`.
- D-1334 : HRV du score = moyenne sur 7 jours du logarithme, contre la baseline du logarithme ; ⓘ « Recovery » qui dit la méthode.
  Rouge `7e93670e9`, vert `7b6425ee3`.
- D-561 : `RECOVERY_ENGINE_VERSION` 2 → 3. Rouge `2531acfde`, vert `2e26368ff`. Un PC resté en version 2 reçoit et lit une ligne 3 (la version n'est
  jamais comparée à la lecture ; essai iPhone → PC avec une version plus récente) ; un jour stocké n'est réécrit que s'il est recalculé (30 jours au plus, D-1368).

## Non codé

- D-1335 : migration nécessaire (aucune colonne de ressenti de séance sur `workout`) ; à ordonner après 0031/0032.

## Réponses d'Ali du 22/12 (Q-178 à Q-182)

- D-1357 (Q-178 B) : nuit à plus de 2,5 σ au-dessus de la base (échelle du score, logarithme ; nuit du jour comprise) écartée de la moyenne sur
  7 jours ; une nuit basse reste comptée. Rouge `34c85f426`, vert `21a090ba1`.
- D-1361 (Q-182 B) : base de la HRV sur les 14 nuits valides avant la fenêtre de 7 jours, toujours dans les 30 jours de D-479 ; base 50 ms (σ 5)
  puis 7 nuits à 39 ms → 9. FC de repos inchangée. Mêmes commits.
- Effet de bord corrigé (mêmes commits) : une mesure de nuit arrivée après coup recalcule aussi les jours suivants déjà calculés (BL-249, corrigé pour
  les 30 derniers jours ; reste : une mesure datée de 30 à 59 jours ne recalcule rien). Lecture de
  60 jours d'échantillons pour 30 jours recalculés et une base à 30 jours au plus : suffisante, inchangée.
- Confirmés sans changement : Q-179 A (détail HRV sur la nuit seule), Q-180 A (moyenne des nuits disponibles), Q-181 A (+ 50 % en « Dur », 72 h).

## CI rouge du run 50418101999

`service.fix1812.test.ts` (#373) attendait des jambes sous 100 % 51 h après 5 séries sans ressenti : vrai avec 80 h (96 h × 5/6), faux avec les 40 h
de D-1336. Le code recalcule bien les jours suivants. Test réécrit en `b0a997a2c` (séance en « Dur », 60 h, 85 %) ; il échoue si le recalcul
des jours suivants est retiré.

## Réponses d'Ali du 22/12 (Q-213 à Q-216)

Rouge `934d660d9`, vert `84834d201` pour les trois premières.

- D-1365 (Q-213 B) : base sur les nuits avant la fenêtre dès 7 (14 au plus), sinon jusqu'à la veille ; 13 nuits autour de 50 ms puis 7 à 39 ms → 10.
  Le compteur J+x/14 et la qualité comptent toujours les nuits jusqu'à la veille : ils ne reculent pas.
- D-1367 (Q-215 B) : clé `hrv_night_excluded` dans `explanation_keys` (colonne JSON déjà publiée, sans migration) ; la phrase s'ajoute à l'ⓘ du score,
  sur l'iPhone et sur le PC (essai de synchro). Un PC plus ancien ignore la clé, sans erreur.
- D-1368 (Q-216 B) : `SLEEP_RULES_VERSION` 4 → 5, recalcul unique des 30 derniers jours sur l'iPhone, repris après une coupure ; chaque jour part au plus
  une fois en synchro (30 au plus), les jours déjà réécrits ne repartent pas.
- BL-355 (relecture sync-icloud, défaut antérieur, lu dans le code) : sur un iPhone réinstallé puis réassocié, sans mesures locales, ce recalcul réécrit
  sans score les jours reçus par la synchro, et le PC les reçoit. Non traité ici (0.36.x).
- D-1366 (Q-214 B) : pas de score si toutes les nuits sont trop hautes ; NON codé ici, migration dans une version suivante. En attendant, elles sont comptées.
- Q-217 ouverte : « Nuit courte » sous 7 h s'affiche aussi hors niveau B (`daySummary.ts:65`), alors que D-1337 parle du niveau B.

## SI-1 (audit 0.34, tranché par Ali le 22/12)

- Défaut reproduit : chaque mini-série de myo-reps ou de rest-pause comptait pour une série entière dans la récupération par muscle. Elle prend
  maintenant sa part de `volumeUnits` (1 + ⅔ par mini-série validée, 3 au plus, D-1353, D-1354), calculée par la règle de Progrès, sans copie.
  Exemple : 2 séries et une activation à 5 mini-séries : 48 h → 40 h ; en « Dur » 72 h → 60 h (D-1360). Rouge `9c82009f5`, vert `c3a3bcbdf`.
- Séries ordinaires inchangées (5 séries → 40 h avant et après). Exertion non touchée : elle additionne kg × répétitions de chaque ligne.

## Première relecture à froid (avant les réponses du 22/12)

- Tests ajoutés : HRV nulle ou négative (nuit du jour : `measure_missing_hrv` ; nuit de la fenêtre ou de la baseline : ignorée du logarithme).
- Corrigé (test rouge puis vert) : sans z de la nuit (σ linéaire nul ou indéfini), plus de contributeur HRV ; l'ancien `zHrvNight ?? zHrv`
  basculait sans le dire sur le z à 7 jours (`recoveryContributors`, daySummary.ts).

## Relectures du 22/12

Sur `098d9a778` :

- relecteur-recuperation : écarts non bloquants, aucune erreur de calcul.
- Relecture à froid : refusée (version du moteur restée à 2, fiche incomplète) ; corrigé ci-dessus.

Sur `1c4f09d4f` (CI verte) : approuvée par relecteur-recuperation, par sync-icloud et par la relecture à froid.
