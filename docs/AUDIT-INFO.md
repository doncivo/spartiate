# AUDIT-INFO — informations fausses ou cachées de l'audit 0.34 (D-1370)

Budget M. Constats UB-3, SF-1 à SF-6 et UI-3 du rapport d'audit 0.34 (#383). Hors ticket : UI-4, DT-2, DT-4, DT-5, UB-4, UB-6, DA-5, SY-*. Aucune migration, aucune table publiée, aucun calcul changé, rien de nouveau dans le départ. Statut : code poussé ; relecture à froid et relecture récupération à faire.

| Constat | Reproduit | Rouge | Vert | Correction |
|---|---|---|---|---|
| UB-3 | oui | 84d57683d (test qui figeait le texte faux, réécrit) | 7716619ab | Les gênes sont dites synchronisées entre tes appareils, chiffrées et présentes dans l'export. |
| SF-1 | oui | be27e6587 | 68733ba97 | Gênes ou exercices écartés illisibles : dit dans la séance proposée et au remplacement d'un exercice. |
| SF-2 | oui | 25044920c | 5d54c1927 | Réglage de rappel illisible : dit, rappels posés gardés, interrupteurs inactifs (rien n'est écrasé). |
| SF-3 | oui | 8d3b9e857 | a39c05ee1 | Carte « Compléments » : lecture en échec dite, avec « Réessayer ». |
| SF-6 | oui | 8d3b9e857 | a39c05ee1 | Blessures et check-in : lecture en échec dite, avec « Réessayer » ; « Aucune gêne » seulement après une lecture réussie. |
| SF-4 | oui | fe8d752a8, 73fbf5e5a | 7fd77c38d | Échec de l'import gardé dans le réglage local `recovery.importTrouble` (instant, types, codes, aucune valeur de santé), dit sur la carte Récupération et dans Apple Santé, effacé au succès. Cause nommée : dossier, fichier non lu, calcul. Un fichier non lu n'est plus dit « pas de mesure ». Corps et nutrition : dossier inaccessible gardé avec le dernier import (`folderFailedAt`). |
| UI-3 | oui | fe8d752a8 | 7fd77c38d | Après un import qui a écrit, les tables touchées sont annoncées (`announceLocalChanges`) : Aujourd'hui, la carte du corps, les pesées et la nutrition se relisent. |
| SF-5 | oui | fe8d752a8 | 7fd77c38d | « dernier import dim. 8 nov. à 08:15 » quand ce n'est pas aujourd'hui ; aujourd'hui, l'heure seule. |

Tests : `GeneratedSession.auditSf1`, `unreadablePrefs.auditSf2`, `SupplementsReminders.auditSf2`, `SupplementsTodayCard.auditSf3`, `unreadableInjuries.auditSf6`, `importTrouble.auditSf4` (SF-4 et UI-3), `PlusSections.d.plusProof` (SF-5), `src/domain/recovery/importTrouble.test.ts` (règle pure, écrit avec le code : pas une preuve rouge).

## Choix

- Fichiers choisis à la main : seul le type importé lève son échec ; un choix annulé ou sans fichier reconnu ne lève rien.
- Essai non fait (30 minutes, import en cours) : l'échec gardé reste, avec son instant d'origine.
- Jamais d'import réussi et aucun résumé : la carte garde « jamais importé » ; l'échec est dit dans Apple Santé.

## Points ouverts (non codés, D-1110)

- **Date du résumé en clair sur la carte Récupération** (proposée par UI-3 et SF-4, le relecteur demande une question). Quand le résumé affiché n'est pas celui du jour : A. « Résumé du … » en clair sous le titre ; B. laisser derrière ⓘ. Recommandation : A. L'échec d'import est désormais dit ; reste le cas d'un import réussi sans nuit du jour.
- Bouton vers Apple Santé sous la phrase d'échec de la carte (aujourd'hui seulement après 48 h sans import) : A. oui ; B. non. Recommandation : A.
- Apple Santé, corps et nutrition : un échec automatique survenu pendant que l'écran est ouvert n'apparaît qu'à sa réouverture.
