# AUDIT-INFO — informations fausses ou cachées de l'audit 0.34 (D-1370)

Budget M. Constats UB-3, SF-1 à SF-6 et UI-3 du rapport d'audit 0.34 (#383). Hors ticket : UI-4, DT-2, DT-4, DT-5, UB-4, UB-6, DA-5, SY-*. Aucune migration, aucune table publiée, aucun calcul changé, rien de nouveau dans le départ. Statut : code poussé, corrigé après relecture ; seconde relecture à froid à faire.

| Constat | Reproduit | Rouge | Vert | Correction |
|---|---|---|---|---|
| UB-3 | oui | 84d57683d (test qui figeait le texte faux, réécrit) | 7716619ab | Les gênes sont dites synchronisées entre tes appareils, chiffrées et présentes dans l'export. |
| SF-1 | oui | be27e6587 | 68733ba97 | Gênes ou exercices écartés illisibles : dit dans la séance proposée et au remplacement d'un exercice. |
| SF-2 | oui | 25044920c | 5d54c1927 | Réglage de rappel illisible : dit, rappels posés gardés, interrupteurs inactifs (rien n'est écrasé). |
| SF-3 | oui | 8d3b9e857 | a39c05ee1 | Carte « Compléments » : lecture en échec dite, avec « Réessayer ». |
| SF-6 | oui | 8d3b9e857, 242bb5bbc | a39c05ee1, 12b514a5b | Blessures et check-in : lecture en échec dite, avec « Réessayer » ; « Aucune gêne » seulement après une lecture réussie. |
| SF-4 | oui | fe8d752a8, 73fbf5e5a, 242bb5bbc, 4eefd0786 | 7fd77c38d, 12b514a5b | Échec de l'import gardé dans le réglage local `recovery.importTrouble` (instant, types, codes, aucune valeur de santé), dit sur la carte Récupération et dans Apple Santé, levé seulement par un fichier importé. Cause actuelle nommée, avec sa date : dossier, aucun fichier, fichier non lu ou non trouvé, calcul. Un fichier non lu n'est plus dit « pas de mesure ». Corps et nutrition : dossier inaccessible gardé avec le dernier import (`folderFailedAt`). |
| UI-3 | oui | fe8d752a8, 242bb5bbc | 7fd77c38d, 12b514a5b | Après un import qui a écrit, les tables touchées sont annoncées (`announceLocalChanges`) : Aujourd'hui, la carte du corps, les pesées et la nutrition se relisent. |
| SF-5 | oui | fe8d752a8 | 7fd77c38d | « dernier import dim. 8 nov. à 08:15 » quand ce n'est pas aujourd'hui ; aujourd'hui, l'heure seule. |

Tests : `GeneratedSession.auditSf1`, `unreadablePrefs.auditSf2`, `SupplementsReminders.auditSf2`, `SupplementsTodayCard.auditSf3`, `unreadableInjuries.auditSf6`, `importTrouble.auditSf4` (SF-4 et UI-3), `PlusSections.d.plusProof` (SF-5), `src/domain/recovery/importTrouble.test.ts` (règle pure ; première version écrite avec le code, réécrite rouge en 242bb5bbc).

## Choix

- Un échec n'est levé que par un import, quel que soit le déclencheur : le dossier par n'importe quel fichier importé, un type par son propre fichier. Un dossier vide sans échec en cours n'en crée pas.
- La cause change (dossier de nouveau lisible mais vide, fichier illisible devenu absent) : la cause actuelle est dite. Chaque cause garde sa date ; « Dernier import » est réservé à la plus récente.
- Corps et nutrition : un échec d'écriture suit la même règle. Un test figeait son effacement par un dossier vide ; il est réécrit (4eefd0786).
- SF-5 : deux tests de `AppleHealthScreen` avaient un import daté d'un autre jour que l'horloge du test ; il est daté du jour. Mutant « raccourcis-heure » mis à jour et rejoué (rouge).
- Essai non fait (30 minutes, import en cours) ou choix annulé : l'échec gardé reste tel quel.
- Jamais d'import réussi et aucun résumé : la carte garde « jamais importé » ; l'échec est dit dans Apple Santé.

## Relectures (4759a6b27)

- **À froid : refusée.** Cinq points corrigés, rouge 242bb5bbc, vert 12b514a5b : échec levé sans import, phrase d'échec perdue après un choix annulé écran ouvert, résumé du check-in non relu au repli, causes redatées, « Dernier import » non relu après un import automatique.
- **Récupération : approuvée**, avec le point des causes redatées, corrigé.
- **Ergonomie : approuvée**, cinq gênes non codées posées en Q-240.

## Points ouverts (non codés, D-1110 ; texte complet dans docs/decisions-a-prendre.md)

- **Q-238** : date du résumé en clair quand ce n'est pas celui du jour. A codé (derrière ⓘ), recommandation B. Dès qu'un fichier est importé, le résumé du jour est recalculé : restent le matin avant le premier import et le PC avant la synchro.
- **Q-239** : bouton vers Apple Santé sous la phrase d'échec. A codé (après 48 h seulement), recommandation B.
- **Q-240** : cinq gênes d'ergonomie. A codé, recommandation B.

## Limites

- PC : l'échec d'import est propre à l'iPhone (réglage local, jamais synchronisé) ; le PC ne le montre pas.
- Apple Santé, corps et nutrition : un échec automatique survenu pendant que l'écran est ouvert n'apparaît qu'à sa réouverture.
