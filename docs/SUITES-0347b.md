# SUITES-0347b — suites de #388 et #389 (BL-375)

Budget M, destiné à la 0.34.7. Réponses d'Ali du 01/01 : D-1425 (Q-238 B), D-1426 (Q-239 B), D-1427 (Q-240 B), D-1429 (Q-242 B). Aucune migration, aucun calcul, aucun fichier de synchro, aucun module nouveau dans le départ.

| Décision | Rouge | Vert | Correction |
|---|---|---|---|
| D-1425 | 7aa4129b1 | 90b737e60 | Carte Récupération, iPhone et PC : « Résumé du … » en clair sous le titre quand ce n'est pas celui du jour ; retiré de l'ⓘ pour n'être dit qu'une fois. Résumé du jour : rien de plus. |
| D-1426 | 7aa4129b1 | 90b737e60 | iPhone : « Ouvrir Apple Santé » dès qu'un échec d'import est affiché ; un seul bouton, même après 48 h ou sans résumé. |
| D-1427, point 1 | 31feaa190 | f2f12e4dc | Rappels : « Réessayer » ; « Lecture… » puis « Non lu » à la place des interrupteurs tant que le réglage n'est pas lu. La relecture n'écrit et ne replanifie rien. |
| D-1427, points 2 et 3 | 31feaa190 | f2f12e4dc | Séance proposée et remplacement : un bouton « Réessayer » relit seulement ce qui a échoué ; réglages, exercice choisi et case « routine » gardés. |
| D-1427, point 4 | 7aa4129b1 | 90b737e60 | Échec d'import et ancienneté dans un seul encadré. |
| D-1427, point 5 | 31feaa190 | f2f12e4dc | Blessures : échec et « Réessayer » juste sous le titre ; la saisie en cours reste. |
| D-1429 | 596e0167a | ed4610043 | « Export complet » enregistré malgré une donnée refusée ; l'avertissement (pas réimportable, type de donnée) remplace le message de succès. « Exporter mes données » reste refusé. |

Tests : `RecoveryToday.suites0347b`, `RecoveryNotificationsSection.failure`, `GeneratedSession.auditSf1`, `unreadableInjuries.auditSf6`, `exportReread`.

Tests qui figeaient l'ancien comportement, réécrits dans les commits rouges : date derrière ⓘ (`RecoveryToday.test`), interrupteurs inactifs mais affichés (SF-2), export complet refusé (DA-5).

## Choix

- Pendant une relecture de la séance proposée ou du remplacement, la phrase d'échec reste jusqu'au succès : elle est vraie tant que le filtre n'est pas appliqué.
- Pendant la lecture des rappels, « Pas encore de proposition » n'est plus affiché : c'était une cause inventée tant que rien n'était lu.
- Une archive complète illisible (et non une donnée refusée), ou de plus de 48 Mio, reste refusée : D-1429 ne porte que sur une donnée refusée.
- La relecture s'arrête à la première donnée refusée : l'avertissement dit « au moins une donnée » et nomme le type de celle-là.

## Passes

- **Product-owner** : quatre décisions, chacune avec son test ; rien hors périmètre.
- **Module** : corrections ci-dessus ; fusion à blanc sans conflit avec #358, #387, #391, #392 et #393.
- **QA** : cas ajoutés au-delà des décisions : résumé du jour, PC, second échec après « Réessayer », une lecture réparée et l'autre non, enregistrement annulé ou en échec après l'avertissement, archive illisible.
- **Relecture du diff** : par le même agent, en passe séparée ; une relecture à froid (relecteur-ergonomie, récupération) reste à faire avant la fusion.

## Question ouverte (non codée autrement, D-1110 ; numéro à attribuer)

**Encadré unique, deux phrases qui commencent par « Dernier import ».** Après 48 h avec un échec, l'encadré dit « Dernier import en échec (…) » puis « Dernier import il y a 4 jours : les valeurs peuvent être dépassées. » La seconde parle du dernier import réussi, sans le dire.
- **A (codé)** : garder les deux phrases telles quelles. Ce que ça change pour toi : rien de plus que l'encadré unique.
- **B** : dans ce cas seulement, écrire « Dernier import réussi il y a 4 jours. » Ce que ça change pour toi : les deux phrases ne semblent plus se contredire, et « les valeurs peuvent être dépassées » n'est dit qu'une fois.
- Recommandation : **B**.

## Registre

BL-375 et les décisions D-1425 à D-1429 sont dans #393 (DOC-0101b), pas encore fusionnée : passer BL-375 à « fait » et recalculer le compte de `docs/reprise.md` après sa fusion.
