# AUDIT-SAISIE — pertes de saisie de l'audit 0.34 (D-1370)

Budget M. Constats UI-1, UI-2, UI-6, UI-7, UI-9 et UB-1 du rapport d'audit 0.34 (#383). Hors ticket : UI-4 (attend #358), SY-1 (sync-icloud). Aucun changement de schéma ni de synchro. Statut : code poussé, corrigé après relecture ; échec de garde de la CI corrigé (voir « CI »), seconde relecture à froid à faire.

| Constat | Reproduit | Rouge | Vert | Correction |
|---|---|---|---|---|
| UI-1 | oui | 28023b640, f673cedb5 | 68d8ef47f | `SetRow` compare la saisie à ce que la base contient vraiment (dernière écriture, sinon dernière lecture). Une charge remise à 45 est gardée ; une relecture ne la remplace plus par 47,5. Cas voisin corrigé : valeur retapée après un changement reçu de la base. |
| UI-2 | oui | 28023b640 | 68d8ef47f | « Annuler », Échap et ajout refusé (exercice déjà présent) relisent la séance une fois les brouillons écrits ; séries bloquées pendant la relecture ; échec dit à l'écran. |
| UB-1 | oui | 7401605f8 | 2d05cac68 | Après un refus ou un GPS indisponible, le brouillon qui porte un tracé est reproposé avec le message de refus. Derniers points écrits avant. |
| UI-7 | oui | 7401605f8 | 2d05cac68 | Lecture jamais réussie : message de lecture, « Réessayer », enregistrement bloqué. Seuls les champs modifiés partent. |
| UI-9 | oui | 7401605f8 | 2d05cac68 | Même `ConfirmDialog` que les mesures. |
| UI-6 | oui | a43cc1ec5, c9c3b9779 | 814927bbc | Garde commune (`setLeaveGuard` dans `navigation.ts`, `LeaveGuard` à la demande) : routine, import de programme, assiette, recette, VISBODY. Date VISBODY : saisie neuve gardée ; question si un bilan existe à la date voulue ou si la saisie corrige un bilan existant. |

Tests : `SetRow.auditUi1`, `SessionDraftCancel.auditUi2`, `CardioGps.auditUb1`, `BodyScreen.auditSaisie`, `LeaveGuard.auditUi6` (training, nutrition), `VisbodySection.auditUi6`.

Reste ouvert (question, non codé) : « Annuler » d'une recette, « Retour » de l'import et repli de la ligne « Mes recettes » perdent encore la saisie sans question (Q-236).

## Relecture à froid (ce58b18dc refusé), rouge 2b0f17017, vert 1bda08b7a

- Garde : « Lancer la séance » (et la version allégée) demande AVANT d'écrire (`confirmLeave`), puis navigue sans redemander. Autres appels relus : aucun autre n'écrit avant `navigate` sous un écran gardé. À la fusion de #358, `MaxEffortCard` (`startMaxEffort` puis `onStarted`) doit passer par `confirmLeave`, avec `navigate(..., true)`.
- Garde : routes comparées par onglet affiché (Programme = routines, cycle, matériel ; Journal ; Bilan ; Plan).
- UI-1 : une relecture qui rapporte une saisie déjà remplacée n'est plus remise à l'écran.
- UB-1 : stockage plein, le suivi en mémoire est proposé ; l'attente avant une reprise ratée n'entre pas dans la durée.
- VISBODY : lecture en échec, enregistrement bloqué et « Réessayer » ; seuls les champs modifiés sont écrits ou retirés ; question de date à la sortie du champ ou à l'enregistrement.
- Voulu : une notification touchée avec une saisie en cours pose la question.

## CI

- Run 51107846564 (f9048a2fe) : un seul job rouge, « Vitest node (5/5) », deux gardes : `testMarkers` (3 écarts) et `waitCeilings` (pause non inscrite).
- Pause : le faux GPS de `CardioGps.auditUb1` attendait 20 ms avant d'échouer. Supprimée : le test attend l'affichage du suivi, puis déclenche l'échec (`failWatch`). Rien d'inscrit dans `waitCeilings`.
- Plafonds : `tests/test-markers.json` réécrit par l'outil pour les deux nouveaux `beforeAll` de préchauffage (60 s, comme les autres suites qui appellent `warmTraining`) : `LeaveGuard.auditUi6` d'Entraînement et `SessionDraftCancel.auditUi2`. Ils bornent des importations à froid, pas une attente à l'écran ; aucun délai existant allongé.
