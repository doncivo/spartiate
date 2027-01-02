# AUDIT-SAISIE — pertes de saisie de l'audit 0.34 (D-1370)

Budget M. Constats UI-1, UI-2, UI-6, UI-7, UI-9 et UB-1 du rapport d'audit 0.34 (#383). Hors ticket : UI-4 (attend #358), SY-1 (sync-icloud). Aucun changement de schéma ni de synchro. Statut : code poussé ; relectures à froid et ergonomie APPROUVÉES à 0fb6658bb ; petits correctifs et réponses d’Ali codés ensuite (dernières sections), à relire ; CI à lire.

| Constat | Reproduit | Rouge | Vert | Correction |
|---|---|---|---|---|
| UI-1 | oui | 28023b640, f673cedb5 | 68d8ef47f | `SetRow` compare la saisie à ce que la base contient vraiment (dernière écriture, sinon dernière lecture). Une charge remise à 45 est gardée ; une relecture ne la remplace plus par 47,5. Cas voisin corrigé : valeur retapée après un changement reçu de la base. |
| UI-2 | oui | 28023b640 | 68d8ef47f | « Annuler », Échap et ajout refusé (exercice déjà présent) relisent la séance une fois les brouillons écrits ; séries bloquées pendant la relecture ; échec dit à l'écran. |
| UB-1 | oui | 7401605f8 | 2d05cac68 | Après un refus ou un GPS indisponible, le brouillon qui porte un tracé est reproposé avec le message de refus. Derniers points écrits avant. |
| UI-7 | oui | 7401605f8 | 2d05cac68 | Lecture jamais réussie : message de lecture, « Réessayer », enregistrement bloqué. Seuls les champs modifiés partent. |
| UI-9 | oui | 7401605f8, a7eb01778 | 2d05cac68, 3eef2a6fd | Q-203 B (Ali, 01/01) remplace la confirmation : voir « Réponses d'Ali ». |
| UI-6 | oui | a43cc1ec5, c9c3b9779 | 814927bbc | Garde commune (`setLeaveGuard` dans `navigation.ts`, `LeaveGuard` à la demande) : routine, import de programme, assiette, recette, VISBODY. Date VISBODY : saisie neuve gardée ; question si un bilan existe à la date voulue ou si la saisie corrige un bilan existant. |

Tests : `SetRow.auditUi1`, `SessionDraftCancel.auditUi2`, `CardioGps.auditUb1`, `BodyScreen.auditSaisie`, `LeaveGuard.auditUi6` (training, nutrition), `VisbodySection.auditUi6`.

Questions tranchées par Ali le 01/01 : Q-235 B (D-1422), Q-236 B (D-1423), Q-241 B (D-1428), Q-243 A (D-1430) ; décisions inscrites par DOC-0101b (#393).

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

## Seconde relecture à froid (5e1ecb411 refusé), rouge 7fa699400, vert 8fad34850

- UI-1 : `SetRow` ne compare plus que les champs affichés. Une série ordinaire gardait ses côtés de départ, une série par côté ses répétitions de départ : une relecture dépassée n'était pas reconnue. Reproduit pour les répétitions, la durée, l'unilatéral et l'unilatéral en durée ; la distance était juste (test gardé). Même cause : 9 gardé puis relu, le champ ne suivait plus une valeur reçue ensuite.
- UB-1 : `settle` lit l'instant du dernier point retenu, pas le nombre de points. La distance seule (piste du relecteur) n'est pas sûre : rejouée sur des points arrondis, elle peut dépasser la distance gardée et ajouter l'attente à la durée (test).
- VISBODY : oui, on pouvait enregistrer à l'ancienne date pendant la question de date. L'envoi est bloqué tant qu'elle est ouverte.
- Limite connue, déjà vraie pour la charge : une proposition acceptée égale à une valeur tapée puis remplacée depuis la dernière lecture passe pour une relecture dépassée ; l'écran garde la saisie.

## Réponses d'Ali du 01/01, rouge a7eb01778, vert 3eef2a6fd

- Q-203 B (pesée seule) : « × » efface aussitôt, puis « Pesée du … effacée · Annuler » (bandeau commun `container.undo`, 5 s ou Ctrl+Z). « Annuler » est une nouvelle écriture (`restore`, rétablissement publié par les déclencheurs existants, aucun fichier de synchro touché) ; pesée changée depuis : rien n'est écrit et c'est dit. Les 5 dernières pesées dépliées, le reste derrière « › ».
- Q-205 B : la garde de navigation ne couvrait pas « Annuler ». Même question désormais pour une recette, un exercice personnel et un profil de matériel (aussi en choisissant un autre profil), seulement si quelque chose a changé ; changer d'onglet demande aussi pour ces deux derniers.
- Deux travaux sur le même écran (routine et matériel) : chacun est demandé ; la garde n'en retenait qu'un.

## Relectures de 7a1f6dffa : à froid APPROUVÉE, ergonomie REFUSÉE ; rouge 3e2a20ed5, vert a2cceabf3

- Plus sur PC : changer de ligne à gauche démonte le panneau sans passer par une route ; `confirmLeave` y est appelé aussi, sauf pour la ligne déjà ouverte.
- Double appui sur « × » : la liste ne remonte plus. La ligne effacée reste en place, « effacée », sans bouton, jusqu'à la sortie de l'écran ; une autre pesée s'efface sans attendre, sans durée fixe. L'échec d'un effacement est dit sous la liste.
- `restore` lève le signal de synchro comme les autres écritures.
- Pesées non lues : échec et « Réessayer » dans la carte Poids, plus jamais « Aucune pesée enregistrée ».
- GPS, suivi gardé après un refus : la cause en bref, puis une seule consigne (reporter, ou autoriser pour reprendre). Sans suivi gardé, texte inchangé.
- Détails notés, non changés : la question de `LeaveGuard` a le même titre et le même bouton pour tous les travaux ; son bouton dit « Continuer la saisie », celui du retour de la routine « Continuer la modification ».

## Après l'approbation de 0fb6658bb (à froid APPROUVÉE, ergonomie APPROUVÉE), rouge 3993bea80, vert d5fc926a9

- Plus de 30 pesées : une pesée rétablie par « Annuler » quitte les lignes « effacée », même si elle n'est plus parmi les 30 dernières (elle n'est alors plus listée).
- « Pesée enregistrée » s'efface avec la pesée enregistrée ; sa ligne reste, vide : la liste ne remonte pas sous le doigt.
- Échec de lecture des pesées suivi à part de celui du profil : une pesée enregistrée puis relue le lève ; le profil non lu reste dit, son enregistrement bloqué.
- `SettingsScreenPc.auditSaisie` : données d'entraînement lues une fois en `beforeAll`, aucun délai ajouté. Attente dépassée sous charge, non reproduite ici : pas de rouge. Cas mesuré à 3,1 et 2,2 s avant, 1,7 et 1,4 s après.
- Run 53205680463 (0fb6658bb) rouge : `unusedKeys`, quatre clés GPS construites à l'exécution. Écrites en entier dans `CardioGps` (0afa9f21f), textes et garde inchangés.
- Fusions de main (6bbf0d674, puis 78b500a94 avec #388) ; `tests/test-markers.json` réécrit par l'outil : deux plafonds de plus que main (les deux préchauffages décrits plus haut), aucun augmenté.

## Réponses d'Ali du 01/01 (D-1422, D-1423, D-1428, D-1430), rouge bf721967c, vert d4f9a59ad

- D-1422, assiette : plus de garde. `plateDraft.ts` la garde en mémoire, par conteneur (un par lancement) : ni base ni synchro. Changer de coquille iPhone / PC la garde aussi. « Vider » et l'ajout au journal la vident. Jour et retour : voir la section suivante.
- Limites de l'assiette : un nom de recette tapé sans être enregistré, une quantité illisible et un aliment choisi mais pas encore ajouté ne sont pas gardés (déjà vrai en fermant la recherche) ; une quantité illisible revient à la dernière valide.
- D-1423 : « Retour » de l'import passe par `ask`. `GuardedDisclosure` (« Mes recettes », « Matériel ») ne demande que pour les travaux de sa propre ligne : une routine modifiée à côté n'est pas concernée. Cas voisin corrigé : passer de la route Matériel à Programme repliait la ligne et perdait le profil modifié ; elle reste ouverte sous une saisie.
- D-1428 : `group` facultatif sur une commande annulable. Le bandeau repropose la précédente du même groupe si elle était encore affichée quand la suivante l'a remplacée, 5 s chacune, aussi après une annulation impossible ou en échec. Seules les pesées portent un groupe ; conflits de synchro et séance : inchangés.
- D-1430 : rien à coder, la ligne « effacée » reste.
- Test réécrit : « Retour aux routines » de `ProgramImportView.test.tsx` figeait la sortie sans question, changée par D-1423.

## Relectures de 1b3703ef4 : REFUSÉES pour D-1422 seulement ; rouge b809678a2, vert 1af26c8e0

- Jour : l'assiette prend son jour au premier aliment et s'écrit à ce jour. Ni une ouverture, ni un autre ajout, ni minuit ne le changent. Vidée, la suivante prend le jour de sa recherche.
- Journal : il s'ouvre toujours au jour même, ajouts compris. La recherche ne se rouvre seule que pour une assiette du jour même. Le test qui figeait le déplacement de l'assiette est réécrit.
- Heure : sans heure propre, même règle qu'avant, appliquée au jour de l'assiette (12:00 pour un autre jour). Remplacé par D-1450.
- Ajout lent : `saving` est dans `plateDraft`, commun à tous les écrans : une seule écriture. À la fin, seuls les aliments et grammes écrits sortent de l'assiette (`unwrittenPlate`) ; en échec elle reste entière, l'échec est dit et le bouton revient.
- Ligne Matériel : la route `equipment` la rouvre même refermée à la main après une saisie.
- Double appui sur « Annuler » : moins de 500 ms après le premier, le second ne touche pas la pesée reproposée. Ctrl+Z inchangé.
- Q-261, Q-262 et Q-263, tranchées par Ali le 02/01 : section suivante.

## Réponses d'Ali du 02/01 (D-1448, D-1449, D-1450), rouge 0786169ca, vert 789f30383

- D-1448 : `plateDraft` tient une assiette PAR JOUR. « + Repas » ouvre celle du jour même, vide ou non. Toute saisie d'un autre jour attend sous « Assiette du lundi 9 · Reprendre » (une ligne par jour) ; « Reprendre » ouvre la recherche à ce jour, et la fermer ramène au jour d'avant. Deux assiettes de jours différents ne se mêlent jamais. La ligne est cachée pendant un ajout rapide, un repas rapide ou une correction : la toucher y perdrait la saisie.
- D-1449 : aliment ou recette en cours, quantité ou portions, heure tapée, nom de recette non enregistré et quantité illisible de l'assiette sont gardés avec le jour, en mémoire seulement. « Choisir un autre aliment », « Annuler » et Échap oublient l'aliment en cours. L'ajout direct lent suit la même règle que l'assiette : une seule écriture, échec dit au retour. Un seul aliment choisi, sans assiette, attend sous la même ligne.
- D-1450 : heure du premier aliment, proposée à tous. Une heure choisie pour un aliment l'emporte, y compris dans l'étape de quantité (elle y était perdue). Assiette commencée pour un autre jour que celui en cours : 12:00, règle d'avant gardée.
- Non gardés, hors D-1449 : texte de recherche et formulaire de création de fiche.

## Relectures de 1b9aaf0f3 : ergonomie APPROUVÉE ; nutrition et à froid REFUSÉES ; rouge 0c7bcb394, vert f51ba8c2d

- Heure (D-1450) : l'heure affichée dans l'étape de quantité est l'heure écrite. Le premier aliment donne à l'assiette l'heure affichée quand il a été choisi, même repris plus tard ou le lendemain.
- Échec d'un ajout, recherche fermée ou autre jour affiché : dit dans le Journal (`writeError`), la saisie reste entière. Étape déjà remplacée par un autre aliment : dit aussi.
- Fin d'écriture d'un aliment : ne touche que sa propre étape (`id`), jamais la suivante.
- Aliment retiré pendant l'écriture (« Vider » ou un seul) puis remis : nouvelle saisie, gardée (`writing`).
- Création d'une fiche aliment : « Reprendre » est caché, et la fin d'une écriture ne ferme plus le formulaire.
- En attente d'Ali, non codées : Q-268 à Q-271, Q-273, Q-274.

## Relectures de bc07e0b94 : à froid, nutrition et ergonomie APPROUVÉES ; deux retouches ensuite (test rouge puis vert)

- Ajout direct au journal pendant qu'une assiette attend : heure actuelle, comme avant ce lot ; bc07e0b94 proposait celle de l'assiette, sans décision d'Ali (D-1110). « Ajouter à l'assiette » garde l'heure de l'assiette (D-1450). Question Q-275.
- « Vider » pendant une écriture qui échoue : l'échec est dit une fois, aucune alerte ne reste sur une assiette vide.
