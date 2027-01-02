# SUITES-0347b — suites de #388 et #389 (BL-375)

Budget M, destiné à la 0.34.7. Réponses d'Ali du 01/01 : D-1425 (Q-238 B), D-1426 (Q-239 B), D-1427 (Q-240 B), D-1429 (Q-242 B). Réponses du 02/01 : D-1441, D-1443, D-1444. Aucune migration, aucun calcul hors D-1441, aucun fichier de synchro, aucun module nouveau dans le départ.

| Décision | Rouge | Vert | Correction |
|---|---|---|---|
| D-1425 | 7aa4129b1 | 90b737e60 | Carte Récupération, iPhone et PC : « Résumé du … » en clair sous le titre quand ce n'est pas celui du jour ; retiré de l'ⓘ pour n'être dit qu'une fois. Résumé du jour : rien de plus. |
| D-1426 | 7aa4129b1 | 90b737e60 | iPhone : « Ouvrir Apple Santé » dès qu'un échec d'import est affiché ; un seul bouton, même après 48 h ou sans résumé. |
| D-1427, point 1 | 31feaa190 | f2f12e4dc | Rappels : « Réessayer » ; « Lecture… » puis « Non lu » à la place des interrupteurs tant que le réglage n'est pas lu. La relecture n'écrit et ne replanifie rien. |
| D-1427, points 2 et 3 | 31feaa190 | f2f12e4dc | Séance proposée et remplacement : un bouton « Réessayer » relit seulement ce qui a échoué ; réglages, exercice choisi et case « routine » gardés. |
| D-1427, point 4 | 7aa4129b1 | 90b737e60 | Échec d'import et ancienneté dans un seul encadré. |
| D-1427, point 5 | 31feaa190 | f2f12e4dc | Blessures : échec et « Réessayer » juste sous le titre ; la saisie en cours reste. |
| D-1429 | 596e0167a | ed4610043 | « Export complet » enregistré malgré une donnée refusée ; l'avertissement (pas réimportable, type de donnée) remplace le message de succès. « Exporter mes données » reste refusé. |
| D-1441 (Q-254 B) | 93092cb5d | d055b12b3 | Premier check-in en perte, sans objectif enregistré : protéines proposées limitées au plafond (`proteinRange().max`). Calories et lipides inchangés, glucides relevés d'autant. |
| D-1443 (Q-256 B) | a41336f2e | 4b7f59efb, aea2ad4f9 | À côté d'un échec : « Dernier import réussi il y a N jours. » ; « : les valeurs peuvent être dépassées » gardé si l'échec ne le dit pas (import incomplet). Sans import enregistré ou sans échec : texte d'avant. |
| D-1444 (Q-257 B) | 3d317c2d6 | ce10ab4d5 | Séance proposée et remplacement : « Lecture… » annoncé pendant l'essai, bouton sans effet mais focalisable, puis l'échec de nouveau, annoncé. |

Tests : `checkIn.suites0347`, `RecoveryToday.suites0347b`, `RecoveryNotificationsSection.failure`, `GeneratedSession.auditSf1`, `unreadableInjuries.auditSf6`, `exportReread`.

Tests qui figeaient l'ancien comportement, réécrits dans les commits rouges : date derrière ⓘ (`RecoveryToday.test`), interrupteurs inactifs mais affichés (SF-2), export complet refusé (DA-5).

## Choix

- D-1444 : aucune durée minimale ajoutée à « Lecture… » ; si la lecture échoue aussitôt, le texte passe très vite, mais l'échec est annoncé de nouveau.
- D-1441 : `NUTRITION_ENGINE_VERSION` reste à 3. La règle est d'incrémenter quand un résultat change ; la 0.34.6 publiée est en version 2 et la 3 (D-1404) n'est pas encore publiée : les deux changements sortent ensemble.
- D-1441 : seul `proposeCheckIn` calcule une valeur initiale. L'accueil montre la fourchette de `proteinRange`, Stratégie ouvre un formulaire vide : rien à aligner.
- Pendant la lecture des rappels, « Pas encore de proposition » n'est plus affiché : c'était une cause inventée tant que rien n'était lu.
- Une archive complète illisible (et non une donnée refusée), ou de plus de 48 Mio, reste refusée : D-1429 ne porte que sur une donnée refusée.
- La relecture s'arrête à la première donnée refusée : l'avertissement dit « au moins une donnée » et nomme le type de celle-là.

## Passes

- **Product-owner** : quatre décisions, chacune avec son test ; rien hors périmètre.
- **Module** : corrections ci-dessus ; fusion à blanc sans conflit avec #358, #387, #391, #392 et #393.
- **QA** : cas ajoutés au-delà des décisions : résumé du jour, PC, second échec après « Réessayer », une lecture réparée et l'autre non, enregistrement annulé ou en échec après l'avertissement, archive illisible.
- **Relecture du diff** : par le même agent, en passe séparée ; une relecture à froid (relecteur-ergonomie, récupération) reste à faire avant la fusion.

## Relectures (02/01, tête 291c1d1d6)

À froid, récupération et ergonomie : approuvées, aucun bloquant. Corrigé ensuite : « Non lu » sur une ligne à côté de l'interrupteur absent, commentaire périmé de la carte Récupération.

Les ajouts du 02/01 (D-1441, D-1443, D-1444) sont postérieurs à ces relectures : à relire (relecteur-nutrition pour D-1441, récupération et ergonomie pour les deux autres).

## Questions ouvertes

Aucune. Q-256 et Q-257 tranchées par Ali le 02/01 (D-1443, D-1444). BL-375 : fait (#394).

## Relectures des ajouts (02/01, tête 7b00c64e3)

À froid, nutrition, récupération et ergonomie : approuvées, aucun bloquant. Corrigé ensuite (test rouge, puis vert) : un fichier non lu pendant le dernier import lui-même ne laisse plus dire cet import « réussi ». L'attendu de D-1441 est écrit en dur (C-176).
