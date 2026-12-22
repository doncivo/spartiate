# AUDIT-SAISIE — pertes de saisie de l'audit 0.34 (D-1370)

Budget M. Constats UI-1, UI-2, UI-6, UI-7, UI-9 et UB-1 du rapport d'audit 0.34 (#383). Hors ticket : UI-4 (attend #358), SY-1 (sync-icloud). Aucun changement de schéma ni de synchro. Statut : code poussé, CI et relecture à faire.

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
