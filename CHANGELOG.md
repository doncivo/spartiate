# Changelog Spartiate

Le changelog de l'ancien projet est archivé : `docs/archive/circletasks/CHANGELOG.md` (D-40).

## 0.34.7

Pas de migration : schéma 30 inchangé. À installer sur le PC et l'iPhone le même jour (D-1369). Huitième publication du lot 0.34 : corrections prioritaires de l'audit (D-1370), récupération selon les sources et réponses d'Ali du 01/01 et du 02/01.

- **Saisies gardées (AUDIT-SAISIE)** : l'assiette en cours, l'aliment choisi, sa quantité et le nom de recette restent en mémoire quand tu changes d'onglet, jusqu'à la fermeture de l'app (D-1422, D-1449). Une assiette non ajoutée reste à son jour : le lendemain, « Assiette du lundi 9 · Reprendre » la rouvre (D-1448), à l'heure où elle a été commencée (D-1450). Pour une routine, un import de programme, une recette, un exercice personnel, un profil de matériel ou un bilan VISBODY, « Quitter sans enregistrer ? » est demandé avant de perdre la saisie (D-1423). Une pesée effacée se rétablit par « Annuler », et la précédente ensuite (D-1428, D-1430). En séance, une charge remise à sa valeur d'origine reste.
- **Récupération (RECUP-1812)** : la HRV du score est une moyenne sur 7 jours (D-1334) ; récupération par muscle de 48 h au plus hors échec, jusqu'à 72 h si tout est « Dur » (D-1336) ; « Nuit courte. » est dit sous 7 h, et ce seuil ne change pas le score (D-1337). Un seul ⓘ explique la méthode (D-1412, D-1413).
- **Nutrition** : le plafond de protéines ne descend jamais sous le minimum (D-1404, D-1431) ; une masse maigre de plus de 90 jours n'est plus utilisée, et l'app le dit en perte (D-1405, D-1432) ; au premier check-in en perte, sans objectif déjà enregistré, les protéines proposées sont limitées au plafond, calories inchangées (D-1441).
- **Informations justes (AUDIT-INFO, SUITES-0347b)** : une donnée illisible ou un import en échec est dit, au lieu de « rien » ; « Réessayer » dans les rappels, la séance proposée et le remplacement d'exercice (D-1427, D-1444) ; date du résumé de récupération affichée quand ce n'est pas celui du jour (D-1425) ; « Ouvrir Apple Santé » sur l'iPhone après un échec d'import (D-1426) ; ancienneté du dernier import réussi (D-1443).
- **Synchro et export (AUDIT-SYNC)** : « Rétablir » une suppression remet aussi les lignes liées, ou le refuse et le dit ; un appareil refusé donne « Synchro incomplète », jamais « À jour » ; un export est relu avant d'être enregistré. « Export complet » est enregistré malgré une donnée refusée, avec un avertissement (D-1429).
- **Apple Santé (AUDIT-UB4)** : « Réessayer » refait la demande d'accès au lieu de rester bloqué pour toujours. Avec un compte développeur gratuit, le même message revient : c'est normal.

À constater, sur le PC puis sur l'iPhone :

- Nutrition : composer une assiette, changer d'onglet, revenir : elle est là ; la vider. Sans attendre le lendemain : dans le Journal, passer à la veille (‹) et commencer une assiette, puis Aujourd'hui › « + Repas » › Rechercher : assiette vide, et la ligne « Reprendre ». Si l'app est fermée, l'assiette est perdue : c'est prévu.
- Plus › Profil et poids : effacer deux pesées de suite, puis « Annuler » dans le bandeau (5 s) ; sur l'iPhone, toucher deux fois vite ne doit en rétablir qu'une.
- Récupération : le score, la carte du corps et l'ⓘ de la méthode.
- iPhone, Apple Santé : « Réessayer », puis la date du dernier import.

## 0.34.6

Pas de migration : schéma 30 inchangé. À installer sur le PC et l'iPhone le même jour (D-1369). Septième publication du lot 0.34. Elle apporte aussi le contenu de la 0.34.5 (succès, note par exercice), publiée sur le PC seulement.

- **Myo-reps et rest-pause (MYO-1912)** : une série vaut 1, plus ⅔ par mini-série validée, 3 au plus (D-1353, D-1354), dans le volume par muscle, la plage 10–20, la carte du corps, l'équilibre, la revue de la semaine et le bilan du mois. Les semaines passées sont recalculées avec cette règle. Repos du rest-pause : 20 s, comme les myo-reps (D-1347). Charges, 1RM et kg soulevés inchangés.
- **Séance (audit SI-6)** : l'en-tête d'un exercice compte les séries comme la liste les numérote ; les mini-séries n'y sont plus comptées à part.
- **Nutrition selon les sources (NUTRI-1812)** : tendance de poids plus réactive (demi-vie de 6,6 jours, D-1338) ; prise de poids limitée à 0,5 % du poids par semaine (D-1339) ; en perte, protéines jusqu'à 2,6 g/kg, ou 3,1 g/kg de masse maigre si elle est connue (D-1340) ; énergie des pas calculée selon le poids (D-1341, D-1356).
- **Build iPhone (CI-2212)** : plus de mémoire pour la compilation, dont le manque avait fait échouer la 0.34.5 sur l'iPhone.

À constater, sur le PC puis sur l'iPhone :

- Progrès › Entraînement : le bloc « Succès », et le volume d'un muscle travaillé en myo-reps (une activation et 3 mini-séries validées comptent 3 séries).
- Nutrition : la tendance de poids et, au prochain check-in, les cibles proposées. Faire le check-in une fois les deux appareils en 0.34.6.

## 0.34.5

Pas de migration : schéma 30 inchangé, le PC et l'iPhone peuvent être mis à jour à des jours différents. Sixième publication du lot 0.34, une fonction (D-1072).

- **Succès et note par exercice (SUCCES-0340, BL-228)** : un bloc « Succès » dans Progrès › Entraînement réunit la constance (« 3 semaines · record 8 » : la série en cours et ton record, D-1332), les cycles terminés, les paliers de 1RM et les montées de niveau du Strength Score (D-1251 à D-1255, D-1331). Une ligne du résumé de fin de séance annonce les succès nouveaux, sans notification. La fiche d'exercice affiche « Note 8,7 / 10 · stabilité 4,2 / 5 · progression 4,5 / 5 », la note étant la somme des deux parties affichées (D-1256, D-1333), avec un ⓘ qui l'explique (D-1257).
- **Récupération (FIX-1812, BL-216)** : une séance de musculation close après la fin de son jour fait recalculer ce jour et les jours suivants déjà calculés (Exertion de la veille, besoin de sommeil, récupération par muscle).

À constater, sur le PC puis sur l'iPhone :

- Progrès › Entraînement : le bloc « Succès » et sa ligne de constance (série en cours et record).
- Une fiche d'exercice avec plusieurs séances : la note, dont les deux parties s'additionnent.
## 0.34.4

**Schéma 30 : mettre à jour le PC et l'iPhone le même jour, avant toute saisie.** Migration 0030 : les séries gardent leur type (myo-reps, rest-pause) et leurs côtés gauche/droite ; rien n'est modifié ni effacé, et une sauvegarde est faite avant la migration. Les séries saisies sur un appareil resté en 0.34.3 sont republiées après sa mise à jour. Cinquième publication du lot 0.34, une fonction (D-1072).

- **Myo-reps, rest-pause et gauche/droite (MYO-0340, BL-223)** : en séance, une série peut devenir « Myo-reps » ou « Rest-pause » : une ligne d'activation, puis une ligne cochable par mini-série, charge préremplie (D-1216), repos fixe de 20 s en myo-reps et 15 s en rest-pause (D-1217). Seule l'activation compte pour le 1RM, les records et la progression (D-1218, D-1220) ; une série entière vaut 1 série dans le volume (D-1219). Les exercices unilatéraux ont deux champs G et D sur une ligne, préremplis avec la cible (D-1221, D-1326) ; le côté le plus faible sert au 1RM, aux records et à la progression, les kilos soulevés comptent les deux côtés (D-1222). La fiche d'exercice affiche « + n mini-séries (r reps) » après l'activation (D-1327).

À constater, sur le PC puis sur l'iPhone :

- En séance, une série › type « Myo-reps » : l'activation, puis les mini-séries avec un repos de 20 s ; après la séance, la fiche de l'exercice affiche « + n mini-séries (r reps) ».
- Un exercice unilatéral (par exemple une fente) : les champs G et D sont préremplis ; corriger un côté, puis vérifier sur l'autre appareil après la synchro.

## 0.34.3

**Schéma 29 : mettre à jour le PC et l'iPhone le même jour, avant toute saisie.** Migration 0029 : une table synchronisée porte les liens vidéo que tu choisis ; rien n'est modifié ni effacé, et une sauvegarde est faite avant la migration. Un appareil resté en 0.34.2 garde les liens reçus de côté sans les afficher et les retrouve après sa mise à jour. Quatrième publication du lot 0.34 (une par fonction, D-1072).

- **Vidéos d'exercices par lien (VIDEO-0340, BL-222)** : chaque exercice de la bibliothèque (196) a un bouton « Vidéo » qui ouvre une recherche YouTube dans le navigateur, sur la fiche et en séance (D-1194 à D-1198). Sur la fiche, « Changer le lien » ouvre le champ « Lien vidéo (https) » ; « Revenir au lien proposé » (ou « Retirer le lien » pour un exercice que tu as créé). Un lien qui ne commence pas par https:// est refusé : « Le lien doit commencer par https:// » (D-1316). Le lien choisi est synchronisé entre le PC et l'iPhone (D-1195) et effacé par la remise à zéro (D-1282).

À constater, sur le PC puis sur l'iPhone :

- Une fiche d'exercice › « Vidéo » : le navigateur s'ouvre sur la recherche YouTube de l'exercice.
- « Changer le lien » avec une adresse en http : le message « Le lien doit commencer par https:// » ; avec une adresse https : le lien est gardé, et visible sur l'autre appareil après la synchro.

## 0.34.2

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 28, rien n'est modifié ni effacé. Troisième publication du lot 0.34 (une par fonction, D-1072).

- **Carte du corps et Équilibre des mouvements (CARTE-0340, BL-224)** : sur Aujourd'hui, une ligne repliable « Par muscle » dans la carte Récupération (silhouette face et dos, 11 zones ; chaque muscle avec son pourcentage, son état « à ménager » sous 50 %, « en récupération » ou « récupéré », et l'heure prévue du 100 % ; zone sans séance : « pas de séance récente »). Dans Progrès › Séances, la carte du volume de la dernière semaine complète face à la plage de 10 à 20 séries, en tête de « Volume par muscle », puis « Équilibre des mouvements » : poussée/tirage et haut/bas sur les 4 dernières semaines complètes, en séries et en parts, sans jugement. Chaque état est aussi écrit en texte, jamais par la couleur seule (D-1238 à D-1243).

À constater, sur le PC puis sur l'iPhone :

- Aujourd'hui › Récupération › « Par muscle » : la carte s'ouvre, chaque muscle a sa ligne de texte.
- Progrès › Séances : la carte du volume puis « Équilibre des mouvements » ; avec peu de séances, « pas assez de séances ».

## 0.34.1

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 28, rien n'est modifié ni effacé. Deuxième publication du lot 0.34 (une par fonction, D-1072).

- **« Copier le résumé de la semaine » (RESUME-0340, BL-226)** : dans Progrès › Séances, bloc du bilan, sous les conseils. Copie dans le presse-papiers un texte simple de tes séances des 7 derniers jours, aujourd'hui compris : une ligne par exercice, chaque série écrite une à une (charge, répétitions, RIR), records de la semaine ; séances closes et séries validées seulement, échauffements et notes exclus, décharges marquées « (décharge) ». Séances seules : aucune donnée corporelle, rien n'est envoyé (D-1054, D-1231 à D-1237, D-1280).

À constater, sur le PC puis sur l'iPhone :

- Progrès › Séances › « Copier le résumé de la semaine » : « Résumé copié : colle-le dans ta conversation avec Claude. » ; le texte collé liste tes séances des 7 derniers jours, sans poids, sommeil ni mensurations (copie dans la WebView de l'iPhone non prouvée tant que tu ne l'as pas vue).

## 0.34.0

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 28, rien n'est modifié ni effacé. Première publication du lot 0.34, une publication par fonction (D-1072).

- **Export CSV des séances (CSV-0340, BL-227)** : « Exporter les séances (CSV) » sous l'export complet, dans Plus › Export et import. Tout l'historique, une ligne par série cochée des séances terminées, échauffements compris (colonne « type »), décharges incluses ; 11 colonnes (date, heure, séance, exercice, série, type, répétitions, charge en kg, durée, distance, RIR) ; séparateur « ; », virgule décimale, UTF-8 avec BOM, pour Excel ; fichier `spartiate-series-AAAA-MM-JJ.csv`, enregistré où tu choisis (D-1190 à D-1193, D-1258).

À constater, sur le PC puis sur l'iPhone :

- Plus › Export et import › « Exporter les séances (CSV) » : « Fichier des séances enregistré » ; le fichier s'ouvre dans un tableur avec une ligne par série, accents et virgules décimales lisibles.

## 0.33.0

**Mets à jour le PC et l'iPhone le même jour.** Une migration : ta base passe du schéma 27 au schéma 28 (table nouvelle du suivi de l'eau, ajoutée sans rien modifier ni effacer). Avant la mise à jour, vérifie qu'une sauvegarde récente existe (Plus › Données). Lot 0.33 en une seule publication (D-1047).

- **Calculateur de disques (PLATES-0330, BL-206)** : « Disques pour … kg » sous la charge de la série en cours, « Disques » sous la proposition et dans la fiche d'exercice. Barre du profil de Matériel actif (olympique, EZ, hexagonale, droite ; masse par défaut dite si absente), disques déclarés dans le profil (jeu standard seulement si aucun n'est déclaré), le moins de disques possible puis les plus lourds d'abord (D-1075). Charge impossible : « Au plus près : … kg ». Barre guidée Smith sans poids à vide : « à vérifier en salle ».
- **Courbe par exercice (COURBE-0330, BL-209)** : 1RM estimé, meilleure série et volume par séance, records marqués, périodes 3 mois, 6 mois, 1 an et Tout, historique des séances sous la courbe ; fiche de la Bibliothèque (onglet Historique sur l'iPhone, colonne de droite sur le PC) et menu de la séance (« Courbe de l'exercice »). Décharges et échauffements exclus.
- **Suivi de l'eau (EAU-0330, BL-208)** : « + Verre de 250 ml » sur la carte Nutrition d'Aujourd'hui, total du jour sur la cible, « Annuler le dernier verre » puis « Rétablir » ; cible (2,5 l) et taille du verre réglables dans Nutrition › Plan ; « Eau sur 7 jours » dans Nutrition › Bilan. Synchronisé entre le PC et l'iPhone. Saisie dans l'app seulement, aucun import depuis Santé (D-1098).
- **Bilan mensuel PDF (PDF-0330, BL-210, BL-211)** : bloc « Bilan mensuel » en bas de Progrès › Séances, mois au choix parmi les 12 derniers, « Exporter le PDF » ; généré sur l'appareil, sans réseau, enregistré où tu choisis. Une section sans donnée le dit.
- **Alléger la séance (ALLEGER-0330, BL-207)** : Recovery du jour connue et ≤ 33 → « Alléger la séance » sur la carte Séance du jour, raison derrière ⓘ. Une série de moins sur les exercices secondaires seulement (jamais sous une), charges × 0,95 pour tous (D-1105, révisée par toi le 15/12). Rien ne change sans ton accord ; lancer normalement vaut refus, la journée rouge reste proposée dans la séance.
- **Nutrition › Bilan (BILAN-0330, BL-240)** : le jour en cours est à part, « Aujourd'hui, en cours », avec ses saisies ; il n'entre ni dans la couverture ni dans la balance (D-1064).
- **Progrès › Force (CONSTATS-0330, BL-239)** : le soulevé de terre roumain à la barre compte pour les ischios (seuils validés, D-1068) ; « Méthode maison, version 2. »
- **Aujourd'hui (SEMAINE-0330, BL-245)** : « Prochaine séance : … (prévue <jour>) » suit le réglage « Début de semaine ».

À constater, sur le PC puis sur l'iPhone :

- Séance en cours : toucher « Disques pour … kg » montre les disques par côté ; avec ton matériel, la proposition et la fiche aussi.
- Bibliothèque › un exercice déjà fait : la courbe et son historique s'affichent ; les périodes changent la courbe.
- Aujourd'hui : « + Verre de 250 ml » ajoute 250 ml ; « Annuler le dernier verre » le retire ; le verre ajouté sur un appareil apparaît sur l'autre après la synchro.
- Progrès › Séances › Bilan mensuel : « Exporter le PDF » enregistre un fichier lisible (Fichiers sur l'iPhone, « Enregistrer sous » sur le PC) (H-53).
- Recovery ≤ 33 : « Alléger la séance » apparaît, son ⓘ dit pourquoi ; une fois accepté, les secondaires ont une série de moins.
- Nutrition › Bilan : « Aujourd'hui, en cours » est à part.

## 0.32.3

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 27, rien n'est modifié ni effacé. Refonte de Plus (sortie de la 0.32.2, D-1046) et correctifs d'affichage des constats PC de la 0.32.2 (D-1059).

- **Plus (PLUS-0324)** : carte « État de l'app » en tête, puis six lignes (Profil et poids, Matériel, Sources et synchro, Réglages, Données, À propos) ; zone Avancé en bas, en rouge, avec un mot à taper avant Repartir de zéro (EFFACER), Oublier le dossier iCloud Drive (OUBLIER) et Réinitialiser la synchronisation (RÉINITIALISER). Sur PC, la ligne ouvre son panneau à droite. Rien n'a disparu : 717 des 719 éléments de l'ancien écran sont vérifiés par un test qui échoue quand l'élément est modifié ; 2 sont écartés avec leur motif.
- **Nutrition et Entraînement** : un seul titre (BL-231) ; les ⓘ isolés de Plan et Journal rattachés à leur libellé (BL-232).
- **Journal de Nutrition** : macros en « X g restants sur N » ou « X / N g », trois macros (BL-233) ; **Bilan** : une seule phrase de couverture (BL-234).
- **Progrès › Séances** : la semaine affichée est nommée (semaine dernière avec ses dates, ou semaine en cours) (BL-235).
- **Aujourd'hui** : « Prochaine séance : … (prévue <jour>) » quand le jour prévu est passé (BL-236).

À constater, sur le PC puis sur l'iPhone :

- Plus montre la carte « État de l'app », puis les six lignes ; chaque ligne s'ouvre (PC : panneau à droite).
- Zone Avancé : « Repartir de zéro » reste inactif tant que EFFACER n'est pas tapé ; **ne confirme pas** (remise à zéro prévue le 20/12, D-1069).
- Sur l'iPhone, « Signature SideStore » affiche sa date d'expiration ; sur le PC, ni Face ID ni Signature SideStore, mais Raccourcis clavier et Démarrer avec Windows.
- Nutrition et Entraînement n'ont qu'un titre ; Journal montre les trois macros ; Bilan dit une seule phrase de couverture.
- Progrès › Séances nomme la semaine affichée ; Aujourd'hui dit « (prévue <jour>) » si la séance prévue est passée.

## 0.32.2

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 27, rien n'est modifié ni effacé. Refonte de quatre écrans du lot 0.32 et de la séance, en une seule publication (D-1034, D-1043). Plus reste tel qu'en 0.32.1 : sa refonte sortira en 0.32.3 (D-1046). Aucun élément n'a disparu : chaque texte, bouton et état de l'ancien écran est vérifié par un test (« rien ne disparaît »).

- **Aujourd'hui (TODAY-0321)** : écran refait sur PC et iPhone ; sur PC, records, « Cette semaine » et État restent derrière « Semaine, records et état » (D-1031).
- **Progrès (PROG-0322)** : 4 onglets, Séances, Force, Corps, Récup ; Séances s'ouvre par défaut (D-1042).
- **Nutrition (NUTRI-0322)** : 3 onglets, Journal, Bilan, Plan.
- **Entraînement (TRAIN-0323)** : 4 onglets, Programme, Journal, Cardio, Bibliothèque (D-1040).
- **Séance compacte (SEANCE-0323)** : l'exercice terminé se replie et le suivant s'ouvre.

À constater, sur le PC puis sur l'iPhone :

- Aujourd'hui s'affiche refait ; sur le PC, « Semaine, records et état » ouvre records, « Cette semaine » et État.
- Progrès s'ouvre sur Séances ; Force, Corps et Récup sont accessibles.
- Nutrition montre Journal, Bilan et Plan ; marque un jour « Complète » dans le Journal : le nombre de jours complets sur 7 de Bilan augmente d'un (un jour non marqué n'entre dans aucun calcul, D-1060 ; jour en cours à part : D-1064, lot 0.33).
- Entraînement montre Programme, Journal, Cardio et Bibliothèque.
- En séance, l'exercice terminé se replie et le suivant s'ouvre.
- Plus est inchangé : chaque ligne s'ouvre, et « Signature SideStore » affiche « Expire le 16/12 ».

## 0.32.1

**Mets à jour le PC d'abord, puis l'iPhone, le même jour.** Aucune migration : ta base reste au schéma 27, rien n'est modifié ni effacé. Version de correctif de la synchro seule (Q-62 = A) ; la refonte des écrans sortira en 0.32.2.

- **Synchro iPhone → PC débloquée (SYNC-0321, BL-218)** : quand un segment clos de l'autre appareil a moins de lignes que son nombre annoncé, ou contient une ligne illisible, le PC le comble par l'instantané le plus récent qui couvre ce trou, au lieu d'attendre sans fin (`why: short`). Rien n'est sauté en silence : sans instantané couvrant, le PC attend en l'écrivant (`segment-gap-uncovered`). Avenant 42 à l'ADR 0011, D-1039.
- **L'iPhone surveille ses propres segments (SYNC-0321b)** : à chaque cycle, il relit sans téléchargement sa tête et son dernier segment clos ; s'il manque des lignes, il l'écrit (`segment-shrunk`) et publie aussitôt un instantané, sans attendre la règle des 7 jours. Écriture complète sur disque (`F_FULLFSYNC`) des segments, de l'état et des instantanés (D-1041).
- **Journaux** : une ligne illisible est nommée avec sa raison (`utf8`, `frame`, `decrypt`, `json`) ; une relecture impossible laisse une trace (`segment-reread-failed`, `segment-shrunk-unchecked`), jamais un échec silencieux.
- Interne : diagnostic des tranches Vitest bloquées en CI (CI-0321, BL-219) ; outil en lecture seule `scripts/sync/inspect-segment.mjs` (nombres seulement).

À constater (Plus › Journaux) : sur le PC, `segment-short-gap` puis `segment-gap-resumed` au premier cycle ; la ligne `cloud-pending … "why":"short"` ne revient plus et l'iPhone passe « À jour » ; les saisies faites sur l'iPhone depuis le 27/11 apparaissent sur le PC. Si `segment-gap-uncovered` apparaît à la place, ouvre l'iPhone mis à jour au premier plan (instantané publié au premier cycle), puis relance le PC. Cause de la perte de lignes non prouvée (H-50, H-51) : `inspect-segment` les départage.

## 0.32.0

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 27, rien n'est modifié ni effacé. Première version du lot de refonte des écrans (0.32.0 à 0.32.4) : les six défauts relevés, sans changement d'écran.

- **Séance restée ouverte (FIX-0320a)** : une séance sans activité depuis plus de 24 h affiche un bandeau « Terminer · Abandonner » sur Aujourd'hui et dans la séance ; le chrono ne compte plus au-delà. « Terminer » la clôt à l'heure de sa dernière série, pas à l'heure du geste ; le minuteur de repos s'arrête.
- **Poids étiqueté (FIX-0320b)** : chaque poids affiché dit « tendance » ou « dernière pesée le … » (Aujourd'hui, Plus › Profil et poids, Progrès › Force, Nutrition › tableau de bord et légende de sa courbe). Aucun calcul changé.
- **Compléments (FIX-0320b)** : heure, dose et état ne sont plus coupés en fin de ligne (« 14:15 », « 5 g » d'un seul tenant).
- **Signature SideStore (FIX-0320b)** : la ligne s'intitule « Signature SideStore » ; la valeur reste « Expire le … · dans N jours ».
- **Plusieurs cycles actifs (FIX-0320c)** : quand un cycle a été commencé sur chaque appareil, une question fermée demande lequel garder (A, B ou Plus tard) ; l'autre est clos à la date de début du cycle gardé, sans jamais clore les deux, même si tu choisis différemment sur le PC et sur l'iPhone.
- Interne : inventaire de chaque écran avant la refonte et garde « rien ne disparaît » (UI-0320) ; composants ⓘ, › et ⋯ (UI-0320b) ; serde_json 1.0.157 (CI-0320).

À constater : une séance laissée ouverte plus de 24 h montre le bandeau et se clôt à l'heure de sa dernière série ; les poids portent leur étiquette ; la ligne Compléments ne coupe plus « 5 g » ; s'il existe deux cycles actifs, la question apparaît sur les deux appareils. Synchro iPhone → PC : cette version ne change rien au blocage en cours (constat dans l'app Fichiers attendu).

## 0.31.6

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 27, rien n'est modifié ni effacé.

- **Journaux : ligne `cloud-pending` enfin lisible (SYNC-0316)** : en 0.31.5 elle s'affichait « [masqué] ». Elle donne maintenant `from` (appareil sur 8 caractères), `epoch`, `name` (fichier attendu), `kind`, `why`, `at` et `head` (positions `segment:enregistrement`). Toute autre valeur sous `at` ou `head` reste masquée.
- **Date de début du cycle (CYCLE-0316)** : « Commencer le cycle » propose « Aujourd'hui » ou « Lundi prochain » ; jamais une date passée. Avant la date, l'écran dit « Le cycle commence le … », aucun jour n'est compté manqué, et « Terminer sans suite » annule le cycle prévu.
- **Textes d'inactivité (CYCLE-0316)** : la durée de pause dite (« 3 semaines ») est calculée depuis la configuration du moteur, plus écrite en dur.

À constater : après la mise à jour du PC, Plus › Journaux après quelques minutes ; relève la ligne `cloud-pending` (from, epoch, name, why, at, head). Les copies « state 2.spx » à « state 5.spx » du dossier du PC peuvent être déplacées hors du dossier (H-48, docs/SYNC-0316.md).

## 0.31.5

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 27, rien n'est modifié ni effacé. Rien ne change à l'écran.

- **Journaux : le fichier attendu d'iCloud est nommé (SYNC-0315b)** : la ligne `cloud-pending` de Plus › Journaux donne le nom technique du fichier attendu (`<appareil sur 8 caractères>/<époque>/j-NNNNNNNN.spj`), son type (`segment`, `state`, `snapshot`, `epoch`), sa cause (`absent` : annoncé mais absent du dossier ; `cloud` : resté dans iCloud ; `short` : présent mais plus court que ce que l'autre appareil annonce ; `state` : état illisible ; `epoch` : autre époque), l'endroit où la lecture s'arrête (`at`, segment:enregistrements présents) et ce que l'autre appareil annonce (`head`). Jamais une donnée.
- **Entrées en trop classées (SYNC-0315b)** : `ignored-segment-copy`, `ignored-state-copy`, `ignored-snapshot-copy`, `ignored-icloud-stub` ou `ignored-other`, une fois par session.

À constater : après la mise à jour du PC, Plus › Journaux après quelques minutes ; relève la ligne `cloud-pending` (file, why, at, head) et les lignes `ignored-…`.

## 0.31.4

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 27, rien n'est modifié ni effacé.

- **Plus › Appareils et synchro lisible sur le PC (SYNC-0314, D-1001, D-1005)** : avec une synchro en retard, le titre de la liste ne s'écrit plus une lettre par ligne, « Synchroniser » reste horizontal et la phrase ne déborde plus sur le panneau. La liste de Plus, la barre latérale du PC et Aujourd'hui disent « Synchro incomplète depuis plus de 24 h » ; la phrase complète, avec son conseil, reste sur l'écran de synchro et dans le bandeau.
- **Dossier iCloud « en ligne seulement » (SYNC-0315, D-1006)** : sur le PC, l'app télécharge aussi le début (en-tête) des fichiers de synchro restés dans iCloud, avec les mêmes limites de temps que les autres lectures. L'écran distingue « iCloud arrêté » (ouvre iCloud pour Windows) de « Fichiers en cours de téléchargement depuis iCloud ».
- **Journaux plus précis (SYNC-0315)** : Plus › Journaux montre le code exact d'une erreur iCloud de Windows (`cloud-win32`, `cloud-ntstatus`, `cloud-hresult`, `root-open-hresult`), le nombre de lectures restées dans iCloud par type au cycle précédent (`cloud-pending-state`, `cloud-pending-head`, `cloud-pending-block`) et `cloud-stopped` quand iCloud était arrêté. Jamais un nom de fichier ni une donnée.
- **Séparateur de milliers (I18N-0314, D-1004)** : les grandeurs de 1 000 et plus (kcal, pas, m, g, ml) passent toutes par le format français, vérifié à la compilation.

À constater : après la mise à jour du PC, Plus › Journaux après quelques minutes ; relève les lignes `cloud-…` et le texte de Plus › Appareils et synchro.

## 0.31.3

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 27, rien n'est modifié ni effacé. Rien ne change à l'écran.

- **Synchro de l'inventaire du matériel (BL-189, avenant 41 de l'ADR 0011, D-999, D-1000)** : une modification de l'inventaire faite avant la mise à jour 0.30.5 et pas encore envoyée part maintenant avec la version de schéma où elle a été faite. L'appareil à jour garde la liste longue au lieu de la remplacer (l'écart reste inscrit et restaurable). Une marque interne illisible est signalée au journal technique puis effacée, sans perte.

Rien de nouveau à constater après cette mise à jour.

## 0.31.2

**Mets à jour le PC et l'iPhone le même jour.** Deux migrations : ta base passe au schéma 27 (une colonne ajoutée au profil en 26, un déclencheur de synchro pour la distance en 27 ; rien n'est effacé).

- **Rythme de perte ou de prise partagé (CP-7 B, D-951, D-966 à D-968)** : le rythme (kg par semaine) est désormais une donnée du profil, synchronisée : une seule cible sur le PC et l'iPhone. L'écran « Stratégie » est inchangé. À la mise à jour, chaque appareil reprend son rythme local une fois ; si le PC et l'iPhone en avaient deux différents, la valeur déjà synchronisée l'emporte, sinon la dernière modifiée.
- **Distance corrigeable dans l'historique (BL-112, Q-56 A, D-989, D-996 à D-998)** : la distance d'une série d'une séance terminée (marche du fermier…) se corrige dans Entraînement › Historique, comme la charge et les répétitions : « Corriger » ouvre « Distance (m) », la valeur d'avant reste affichée (« corrigée : 20 → 25 m »), la correction se synchronise et la prochaine proposition du moteur part de la valeur corrigée. Ta base passe au schéma 27 (un déclencheur ajouté, aucune donnée modifiée).
- **Récupération (CP-16 B, D-960, D-969)** : les 30 derniers jours sont recalculés une fois avec la règle actuelle des valeurs écartées ; des scores passés peuvent changer.
- **Confidentialité de la console du PC (C-162, D-863, D-925 à D-931)** : les messages techniques copiés dans la console ne gardent que des codes déclarés ; une valeur (« 82,5 kg », une date, un identifiant) est toujours masquée.
- **Dictée retirée (C-141, D-415)** : le plugin de reconnaissance vocale, jamais utilisé, est retiré ; l'iPhone ne demande plus l'accès au micro ni à la reconnaissance vocale. Le bouton « Ouvrir les réglages » reste (à constater).
- **Textes du moteur de progression (C-085, D-970 à D-972)** : phrases typées de bout en bout ; aucun texte ne change, sauf les pourcentages décimaux, désormais écrits à la française (« 7,5 % »). Les distances de 1 000 m et plus s'écrivent avec une espace (« 1 200 m », C-084).
- **Sauvegardes (C-150, D-976, D-977)** : le dossier des sauvegardes est écrit sur le disque après chaque copie ; une sauvegarde est relue sans risque d'écriture avant une restauration ; le résumé ne cite plus l'ancienne table des tâches.
- **Appairage (C-134, D-978)** : la fenêtre d'appairage suit les couleurs de l'app ; si le code QR ne peut pas être dessiné, le code et la clé de récupération sont effacés aussitôt.
- **Outillage (C-179, § 22 d, D-986, D-987, D-991 à D-995)** : une baisse du nombre de tests bloque désormais la CI ; la signature de l'installeur Windows se fait dans une étape séparée de la compilation (prouvée par cette version).

À constater (docs/constats-ali.md, sections 0.31.2) : la distance corrigée d'une séance terminée sur le PC et l'iPhone, le même rythme dans Stratégie sur les deux appareils, et « Ouvrir les réglages » sur l'iPhone sans le plugin de dictée.

## 0.31.1

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 25, rien n'est modifié ni effacé.

- **Export plus compact (Q-50 C, D-913, D-935)** : la configuration du moteur n'est plus répétée dans chaque décision de progression, elle est écrite une fois et restaurée à l'identique à l'import. Mesure sur une base inventée de 12 mois : export complet 19,06 Mio au lieu de 22,74. Tes anciennes archives restent importables.
- **Plafond d'import relevé à 48 Mio (ADR 0019, D-938)** : 24 mois d'usage soutenu font 38,09 Mio d'export complet, au-delà de l'ancien plafond de 24 Mio. Une archive hostile est refusée sans import partiel (D-939).
- **iPhone : brouillon du suivi GPS hors de la sauvegarde iCloud (Q-51 B, D-914, D-937)** : le stockage local de l'app (Library/WebKit) est exclu de la sauvegarde iCloud de l'iPhone, comme la base et les sauvegardes locales.
- **Nettoyage du code hérité (Q-52 A, D-915, D-917 à D-921)** : 10 fichiers retirés (dépôts des objectifs et des espaces, corbeille et état des rappels hérités, trois catalogues de textes jamais affichés). Les 116 fichiers restants de l’ancien banc testent du code toujours utilisé, surtout le moteur de synchro : ils sont gardés (relecture sync-icloud).
- **Captures** : l'état « Récupération en apprentissage J+3 » est maintenant capturé comme la maquette (BL-163) ; rien ne change à l'écran.

À constater (docs/constats-ali.md, section 0.31.1 (données)) : import d'une archive de test de plus de 24 Mio sur l'iPhone (H-46), et le brouillon GPS hors de la sauvegarde iCloud (H-38, C-067).

## 0.31.0

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 25, rien n'est modifié ni effacé. Rien ne change à l'écran.

- **Nettoyage du code hérité (D-910 à D-912)** : 21 fichiers retirés : 12 modules de code mort venus de l'ancien projet (import CSV, règles de tâches, listes de la semaine, saisie d'heures…) et leurs 9 tests ; aucun écran ne les utilisait. L'ancien banc de tests passe de 131 à 117 fichiers.
- **À trancher (Q-52)** : la plupart des 117 fichiers restants testent des entités de l'ancien projet que l'app n'utilise plus ; la question Q-52 de `docs/decisions-a-prendre.md` te propose de retirer ces dépôts hérités et leurs tests comme code mort.

Rien de nouveau à constater après cette mise à jour.

## 0.30.7

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 25, rien n'est modifié ni effacé. Le moteur de progression passe en version 7 (seuls les exercices de port changent, voir plus bas).

- **Distance dans les exercices de port (D-900, D-901)** : en séance, un port se saisit en mètres (« Distance (m) ») et l'historique l'affiche (« 24 kg · 20 m »). Le moteur fait monter les mètres par pas de 10 %, puis, si le cran de charge suivant n'est pas trop lourd (travail en hausse d'au plus 10 %), y passe en revenant au bas de la plage ; sinon il ajoute encore des mètres. Une ancienne série sans distance compte ses répétitions comme des mètres : vérifie la première proposition (constat 0.30.7).
- **Réglages du moteur par exercice (D-902)** : la fiche d'un exercice a un bloc « Réglages du moteur » ; tes réglages sont pris en compte par la séance et la carte « Séance du jour ».
- **Suivi GPS gardé (D-885 à D-887)** : si l'app se ferme pendant un suivi, il est retrouvé à la réouverture (« Reprendre le suivi », « Arrêter et reporter » ou « Abandonner le suivi »). Il reste sur l'appareil, n'est ni synchronisé ni exporté, et s'efface à l'enregistrement, à l'abandon et à « Repartir de zéro ». La question Q-51 te demande s'il doit aussi être exclu de la sauvegarde iCloud de l'iPhone.
- **Plus d’échec muet (D-880 à D-882)** : la carte « Séance du jour » dit quand la séance n'a pas pu être lue, avec « Réessayer » ; les autres écrans d'entraînement disent ou notent leurs échecs ; la carte et le cycle passent au jour suivant à minuit.
- **Graphique de la fiche d’exercice (D-883)** : deux axes lisibles et une description pour VoiceOver.
- **Récupération et Corps (D-890, D-891)** : le journal des facteurs garde ton curseur pendant la saisie ; « Ajouter une photo » ne reste plus bloqué si tu fermes le sélecteur sans choisir.

Après la mise à jour : la liste est dans `docs/constats-ali.md` (section 0.30.7).

## 0.30.6

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 25, rien n'est modifié ni effacé.

- **Fermeture de session Windows (D-874)** : quand tu te déconnectes ou éteins le PC avec Spartiate ouvert, l'app a jusqu'à 3 secondes pour finir d'enregistrer et de synchroniser avant de se fermer (avant, elle était coupée net).
- **Export sur un disque du PC seulement (D-872, D-873)** : l'export vers un lecteur réseau (par exemple Z:) est désormais refusé, avec un message ; un disque interne, une clé ou un disque USB passent comme avant. Un nom de fichier très long ne bloque plus l'export.
- **Restauration plus sûre au démarrage (D-871)** : une restauration n'est confirmée que si la base en place est bien celle qui a été restaurée.
- **Accessibilité (D-853)** : VoiceOver lit seulement le message en bas de l'écran, sans y ajouter « Annuler » (le bouton reste atteignable) ; dans une fenêtre, la touche Tab ne s'arrête plus sur des éléments cachés.
- **Mots (D-809, D-857)** : « Ischio-jambiers » partout, comme dans l'Entraînement (Progrès disait « Ischios »).
- **Spécification à jour (D-810, D-858 à D-861)** : le PRD décrit maintenant ce qui est livré (largeur 1 024 px, palette Ctrl+K, Apple Santé en lecture seule, CI à chaque PR et à chaque envoi sur main). Rien ne change dans l'app.

Après la mise à jour : la liste est dans `docs/constats-ali.md` (section 0.30.6).

## 0.30.5

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 25, rien n'est modifié ni effacé.

- **Listes de matériel longues, deux cas de plus couverts (D-816 à D-819)** : si l'appareil resté en arrière a modifié un profil de matériel juste avant sa mise à jour, ou si une modification mise de côté est rejouée plus tard, la liste longue n'est plus remplacée en silence : l'écart s'inscrit dans le journal des conflits (Plus › Appareils et synchro), où « Restaurer » la remet.
- **Export (D-836 à D-840)** : le nom du fichier exporté porte ton jour local, et non plus la date en temps universel. Une mesure sur une année d'usage inventée montre que l'export complet approche son plafond : la question Q-50 de `docs/decisions-a-prendre.md` te demande comment lui redonner de la marge (rien n'est perdu en attendant).
- **Échecs plus jamais muets (D-846, D-847)** : si la reprise des données mises de côté échoue au démarrage et que l'échec ne peut même pas être enregistré, l'écran de synchronisation le dit quand même jusqu'au démarrage suivant ; une mise de côté refusée dans la récupération affiche une alerte au lieu de rester « en cours ».
- **Compilation et publication plus sûres (D-824 à D-831)** : l'iPhone ne reçoit que les autorisations prévues (liste fermée), le contrat de ses réglages est vérifié valeur par valeur, et la signature de la mise à jour du PC est revérifiée juste avant sa publication. Rien ne change à l'écran.
- **Essai guidé H-18 (D-832 à D-835)** : une sauvegarde de test sans aucune donnée réelle et un pas-à-pas pour vérifier, sur le PC, que la restauration marche puis revenir à tes données sans rien envoyer à l'iPhone (`docs/constats-ali.md`, section 0.30.5).
- **20 choix à trancher (D-808)** : les 20 choix prudents les plus lourds t'attendent en questions fermées dans `docs/choix-prudents-20.md` (« CP-n : X »). Rien ne change tant que tu n'as pas répondu.

Après la mise à jour : l'essai H-18 est dans `docs/constats-ali.md`, section 0.30.5.

## 0.30.4

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 25, rien n'est modifié ni effacé.

- **Rythme des mesures, lecture impossible (D-804)** : si Spartiate ne parvient pas à lire tes réglages du rythme, Corps › Mesures le dit (« Réglages du rythme illisibles : rien n'a été modifié. ») avec « Réessayer », et le rythme et le rappel restent inactifs : un choix ne peut plus écraser ton réglage enregistré. Aucun rappel n'est posé sur des réglages inconnus.
- **Listes de matériel longues protégées (D-805 à D-807)** : si un appareil resté sur une version antérieure à la 0.30.2 réécrit un profil de matériel de plus de 64 matériels (qu'il lit vide), l'appareil à jour garde sa liste, l'inscrit dans le journal des conflits (Plus › Appareils et synchro, réversible) et la renvoie à l'autre appareil. La modification faite sur l'appareil ancien est alors écartée : mets les deux appareils à jour le même jour.

Rien de nouveau à constater après cette mise à jour : les essais en attente restent ceux des sections 0.30.2 et 0.30.3 de `docs/constats-ali.md`.

## 0.30.3

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 25, rien n'est modifié ni effacé.

- **Lire un PDF (D-676, D-786 à D-790)** : Entraînement › Routines › Importer un programme › « Lire un PDF » lit le texte d'un programme en PDF (10 Mo et 20 pages au plus), sur l'appareil, sans réseau ; les lignes rejoignent le texte et donnent l'aperçu habituel avant confirmation. Un PDF protégé ou scanné est refusé et la raison est dite (pour un scan : fais une capture de la page et lis-la comme une photo). Le fichier n'est jamais enregistré.
- **Gestes de la séance sur l'iPhone (D-653, D-797 à D-801)** : glisse une série à faire vers la gauche pour la supprimer, « Annuler » (5 s) la remet à sa place ; un appui long sur le titre d'un exercice le soulève pour le déplacer. Un défilement vertical ne supprime rien. Au clavier et avec VoiceOver, « Monter » et « Descendre » font le même déplacement. Sur le PC : pas de glissement à la souris ; au clavier, « Monter » et « Descendre » apparaissent au focus et déplacent un exercice ; sur un écran tactile, les gestes marchent au doigt.

Après la mise à jour : la liste est dans `docs/constats-ali.md` (section 0.30.3).

## 0.30.2

**Mets à jour le PC et l'iPhone le même jour, avant toute saisie.** Deux migrations : ta base passe au schéma 25 (trois colonnes ajoutées, vides pour ce qui existe déjà ; rien n'est modifié ni effacé). Une sauvegarde « Avant mise à jour » est faite d'abord. Un appareil resté en 0.30.1 garde de côté, sans les afficher, le temps de pause et le poids du gilet reçus de l'autre, et les reprend à sa mise à jour ; dans l'autre sens, une séance close ou un profil de matériel créé sur un appareil resté en 0.30.1 est mis de côté jusqu'à sa mise à jour, sans perte. Une base au schéma 25 restaurée dans une 0.30.1 est refusée, sans perte. **Mets à jour les deux appareils avant d'enregistrer un profil de matériel de plus de 64 matériels** : tant qu'un appareil plus ancien est connu, Spartiate le refuse et te le dit (D-796).

- **Chaque notification ouvre son écran (D-765, D-770 à D-773)** : le rappel des mesures ouvre Progrès › Corps › Mesures ; un rappel de complément, Nutrition › Compléments ; la fin de repos, la séance ; le check-in des gênes, la récupération du matin et le coucher conseillé, Aujourd'hui ; l'alerte de signature, Plus › SideStore.
- **Vraie pause de séance (D-658, D-778 à D-785)** : « Pause » dans la séance en cours arrête le chrono et le repos en cours, et suspend la saisie ; « Reprendre » repart sans compter la pause. Le résumé, l'Historique et le replay donnent la durée hors pause et la pause retirée. Terminer et Abandonner restent possibles pendant la pause.
- **Poids du gilet (D-674, D-791 à D-796)** : dans un profil de matériel, quand le gilet lesté est coché, un champ « Poids du gilet (kg) » ; ce poids devient un lest proposé pour les exercices au poids du corps. Sans poids, rien ne change. Un profil copié de « Salle complète » accepte maintenant le gilet.
- **« Lecture partielle » (D-673, D-774 à D-777)** : l'heure de dernière synchronisation avance comme avant ; quand un fichier de l'autre appareil n'a pas pu être lu en entier, « lecture partielle » s'affiche à côté (Plus, Détails, export des journaux), avec un avertissement dans Détails. La suite est lue au cycle suivant.
- **Corrigé** : le rythme des mesures ne revient plus à « Chaque semaine » quand tu le changes juste à l'ouverture de Corps › Mesures (D-766) ; trois tests instables trouvés et corrigés (rien ne change dans l'app).

Après la mise à jour : la liste est dans `docs/constats-ali.md` (section 0.30.2).

## 0.30.1

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 23, rien n'est modifié ni effacé. Les deux appareils restent compatibles avec un appareil resté en 0.30.0.

- **Progrès en 6 onglets (D-700, D-701)** : Récup, Séances, Bilan, Force, Corps, Activité, sur l'iPhone et sur le PC ; Corps a 4 sous-onglets (Mesures, Santé, VISBODY, Photos). Rien de ce qu'affichait Progrès n'a disparu : chaque bloc d'avant est rangé dans un onglet. L'onglet choisi est retenu quand tu changes de section ; toucher Progrès (ou Ctrl+4) quand il est déjà affiché revient à Récup. Au clavier : flèches, Début et Fin.
- **Corps › Mesures (D-702 à D-709)** : « cm » ne se coupe plus ; la silhouette et les pastilles choisissent la même zone ; chaque zone est colorée selon l'objectif de ton profil (vert dans le bon sens, orange à l'inverse, gris si stable ou pas assez de mesures), toujours avec un mot et une légende ; courbe avec période (4 sem., 3 mois, 6 mois, Tout), tour de taille de Santé en pointillé, rythme par mois et évolution du poids sous la courbe ; symétrie gauche / droite ; saisie guidée des 11 zones (la saisie zone par zone reste là).
- **Ratios (Q-41, D-745)** : taille / hauteur avec les bandes NICE (« non valable si IMC ≥ 35 ») ; taille / hanches avec < 0,90 homme et < 0,85 femme (« populations européennes ») ; épaules / taille sans repère, la valeur et son évolution ; poitrine / taille avec environ 1,30 à 1,35 chez l'homme (« esthétique, sans valeur santé »). Une mesure manquante donne « inconnu », jamais 0.
- **Rythme des mesures (D-710, D-713, D-714)** : réglage de 7, 14 ou 28 jours (7 par défaut) dans Corps › Mesures, avec « dernière séance de mesures il y a N jours » et « prochaine conseillée dans N jours » ; sur l'iPhone, un rappel à 09:00 le jour prévu, sans zone ni valeur sur l'écran verrouillé, désactivable au même endroit. L'autorisation des notifications n'est demandée que quand tu allumes ce rappel. Le PC n'envoie aucune notification.

Après la mise à jour : la liste est dans `docs/constats-ali.md` (section 0.30.1).

## 0.30.0

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 23, rien n'est modifié ni effacé. Les deux appareils restent compatibles avec un appareil resté en 0.29.9.

- **Strength Score maison (Q-29, Q-42)** : Progrès › Force calcule maintenant ton score avec la méthode maison et les seuils que tu as validés le 26/11 (D-744) ; plus aucune norme tierce, plus de Fer, Bronze, Argent ni Or. Un score de 0 à 100 par groupe musculaire et un score global, avec 5 niveaux (Débutant, Novice, Intermédiaire, Avancé, Élite). Chaque e1RM est ramené à 80 kg de poids de corps : à la barre par l'exposant 2/3 ; pour les tractions et les dips (poids de corps plus lest), par une simple proportion, comme tu l'as demandé. Sans pesée ou sans séance, le score reste « inconnu », jamais 0 ; pendant une semaine de décharge, il est figé. La carte détaille chaque mouvement (e1RM, force relative, score, niveau) et dit sa méthode.
- **Tes décisions du 26/11** : Q-42 (seuils) et Q-41 (repères des ratios de Corps › Mesures) sont consignées (D-744, D-745) ; plus aucune question n'est ouverte. Les repères des ratios arriveront à l'écran avec Corps › Mesures.

Après la mise à jour : la liste est dans `docs/constats-ali.md` (section 0.30.0).

## 0.29.9

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 23, rien n'est modifié ni effacé. Les deux appareils restent compatibles avec un appareil resté en 0.29.8.

- **Séance (Q-11)** : une charge que tu as décidée depuis ta dernière séance devient la référence de l'exercice ; une semaine de décharge, une reprise après une pause ou une journée rouge la réduisent, comme une charge tirée de l'historique (poids du corps et exercices chronométrés compris), avec la note « Référence : ta dernière décision, réduite comme une séance de ton historique. » ; le bouton de décharge reste disponible. Avant, elle était reprise telle quelle.
- **Journal des séances (Q-13)** : une série corrigée affiche maintenant sa valeur d'avant, par exemple « corrigée : 80 → 82,5 kg ».
- **Journaux (Q-34)** : l'écran, la ligne de Plus, le fichier exporté et les messages de Plus › Apple Santé disent « Journaux » ; le mot « Logs » n'apparaît plus.
- **Apple Santé (Q-18)** : les fichiers du raccourci « Spartiate — récupération » (HRV, FC repos, sommeil, pas) doivent finir par un saut de ligne ; sinon ils sont refusés avec un message qui dit quoi changer dans le raccourci. Les pesées (`poids.csv`) ne sont pas concernées. Le guide du raccourci est à jour.
- **Stratégie (Q-23)** : Nutrition › Stratégie et le check-in suivent l'objectif de ton profil (perte, maintien, prise), affiché en lecture seule ; il se change dans Plus › Profil et poids. Le rythme se règle toujours dans Stratégie ; un profil en prise sans rythme choisi suit 0,25 kg par semaine.

Après la mise à jour : la liste est dans `docs/constats-ali.md` (section 0.29.9). En priorité, sur l'iPhone, modifie le raccourci « Spartiate — récupération » comme le dit le guide (étape 3 bis), sinon ses fichiers seront refusés.

## 0.29.8

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 23, rien n'est modifié ni effacé. Les deux appareils restent compatibles avec un appareil resté en 0.29.7.

- **Tes décisions du 26/11** : tes réponses aux questions Q-11 à Q-40 sont consignées (D-647 à D-654, D-657 à D-680 ; D-679 et D-680 validées, D-695) et rangées au registre ; plus aucune question n'est ouverte. Elles seront livrées dans les versions suivantes (0.29.9, puis 0.30.0 à 0.30.3) ; cette version ne change encore rien à l'écran.
- **Spécification** : la description des droits de l'app sur l'iPhone (PRD § 19.4) dit maintenant ce que l'app porte réellement (une seule autorisation, Apple Santé) ; rien ne change dans l'app installée.
- **Maintenance** : six fichiers de tests de la synchro passent sur le banc de tests actuel, sans changer l'app.

Après la mise à jour : rien de nouveau à vérifier à l'écran ; la section « CSP stricte (D-650) » de `docs/constats-ali.md` liste les écrans à ouvrir à chaque version.

## 0.29.7

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 23, rien n'est modifié ni effacé. Les deux appareils restent compatibles avec un appareil resté en 0.29.6.

- **Textes** : vingt-deux autres groupes de textes de l'interface (entre autres Aujourd'hui, Entraînement et la séance, la génération de séance, Nutrition et les recettes, la récupération, le cardio, la force, la revue hebdomadaire, VISBODY, Plus, les journaux, la première ouverture et les messages de synchro) sont vérifiés à la compilation, comme ceux de la 0.29.6 : dans ces textes, une valeur manquante ou mal nommée est repérée avant la publication. Il ne reste que deux groupes à part, nommés dans le registre. L'affichage ne change pas.
- **Maintenance** : le contrôle automatique des textes ne se laisse plus tromper par un nom de remplacement. Le démarrage ne charge rien de plus.

Après la mise à jour : la liste est dans `docs/constats-ali.md` (section 0.29.7). En priorité, sur les deux appareils, parcours les cinq onglets et Plus › Appareils et synchro : aucun texte ne montre d'accolades ni de nom technique à la place d'un mot.

## 0.29.6

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 23, rien n'est modifié ni effacé. Les deux appareils restent compatibles avec un appareil resté en 0.29.5.

- **Textes** : vingt groupes de textes de l'interface (entre autres circuits, séance de récupération, médias d'exercice, minuteur de test des journaux, cycle et progrès, récupération, blessures, compléments, corps, saisie rapide de nutrition, import de programme, export et import, restauration de la synchro, Aujourd'hui sur le PC) sont vérifiés à la compilation : dans ces textes, une valeur manquante ou mal nommée est repérée avant la publication. L'affichage ne change pas.
- **Icône** : les icônes de l'app sont contrôlées à chaque vérification automatique ; une icône qui ne correspond plus au dessin d'origine est refusée.
- **Maintenance** : la couverture des tests est relevée module par module. Le démarrage ne charge rien de plus.

Après la mise à jour : la liste est dans `docs/constats-ali.md` (section 0.29.6). En priorité, sur les deux appareils, ouvre Progrès, Plus › Export et import et « Tester le minuteur (60 s) » (PC : Plus › Journaux › Outils de test ; iPhone : Plus › APP › Logs › Outils de test) : aucun texte ne montre d'accolades ni de nom technique à la place d'un mot.

## 0.29.5

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 23, rien n'est modifié ni effacé. Les deux appareils restent compatibles avec un appareil resté en 0.29.4.

- **Synchro sur l'iPhone** : quand iOS a retiré un fichier de synchro de l'iPhone pour gagner de la place (il n'en reste que le substitut iCloud), l'app ne l'écrase plus. Elle demande son téléchargement et réessaie au cycle suivant. Une écriture n'est dite réussie qu'une fois enregistrée sur le disque, quand le système le permet. L'accès au dossier de synchro n'est plus rouvert à chaque cycle sans être refermé.
- **Affichage** : les durées, unités et séparateurs passent par un seul formatage commun. L'affichage ne change pas (24 h, « min », « h », virgule décimale).
- **Démarrage** : les textes des routines ne sont plus chargés au démarrage, seulement à l'ouverture des écrans qui s'en servent.
- **Maintenance** : du code hérité de l'ancien schéma de synchro est retiré, et des contrôles automatiques sont ajoutés (cycles d'imports, tests liés entre eux, parité entre la base des tests et la base réelle, relevé des marqueurs de tests).

Après la mise à jour : la liste est dans `docs/constats-ali.md` (section 0.29.5). En priorité, sur l'iPhone, lance une synchro depuis Plus › Appareils et synchro : elle se termine sans erreur, et Plus › APP › Logs ne montre aucune erreur répétée.

## 0.29.4

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 23, rien n'est modifié ni effacé. Les deux appareils restent compatibles avec un appareil resté en 0.29.3.

- **Navigation sur le PC** : Ctrl+K ouvre une palette pour aller directement à un écran. Sous 1 100 px de large, la barre latérale se replie en icônes. Pendant un repos, le titre de la fenêtre affiche « Repos m:ss · Spartiate ».
- **Notifications et Live Activity sur l'iPhone** : la notification de fin de repos propose « +30 s » et « Passer », appliqués à la séance dès l'ouverture de l'app. La Live Activity ne se dédouble plus quand deux séries sont validées coup sur coup. Quand le verrouillage est activé ou les photos ouvertes, l'aperçu de l'app dans le sélecteur d'apps est masqué dès la sortie. Les textes des autorisations iOS sont réécrits. Les boutons sur la Live Activity elle-même ne sont pas encore faits.
- **Plus › Licences** : nouvel écran qui liste les polices, icônes et bibliothèques, avec leurs licences. Le bouton « Voir la procédure SideStore » mène à la procédure d'actualisation. « Remplacer » dans l'import demande une seconde confirmation quand des lignes vont disparaître. Aujourd'hui passe au nouveau jour à minuit sans rien toucher.
- **Robustesse sur le PC** : « Quitter » depuis l'icône de la zone de notification ferme proprement l'app une seule fois et laisse finir la dernière écriture (5 s au plus). Une icône de notification indisponible n'arrête plus l'app. Le diagnostic affiché quand la base ne s'ouvre pas ne donne plus que des noms de dossier et de fichier, jamais de chemin complet. « Repartir de zéro » recharge l'app même si la synchro ne répond pas, après 10 s au plus.
- **Sécurité** : la politique de contenu de l'app est plus stricte (aucun style ni code injecté). Les écrans s'affichent comme avant ; à vérifier sur les deux appareils (voir les constats).
- **Notes des anciennes versions** : la publication de l'iPhone réécrit les notes de six anciennes publications, pour en retirer un nom de lieu.
- **Maintenance** : une bibliothèque de graphiques jamais utilisée est retirée. Les contrôles automatiques du démarrage et de la qualité des tests sont renforcés.

Après la mise à jour : la liste complète est dans `docs/constats-ali.md` (section 0.29.4). En priorité :
- sur l'iPhone, pendant un repos, appuie longuement sur la notification puis sur « +30 s » ;
- sur les deux appareils, ouvre Nutrition, Progrès et Entraînement › Bibliothèque, et vérifie que tout s'affiche comme avant ;
- sur le PC, essaie Ctrl+K.

## 0.29.3

**Mets à jour le PC et l'iPhone le même jour.** Une migration : ta base passe au schéma 23 (cinq colonnes ajoutées, toutes vides pour ce qui existe déjà ; rien n'est modifié ni effacé). Une sauvegarde « Avant mise à jour » est faite d'abord. Un appareil resté en 0.29.2 garde de côté, sans les afficher, les nouvelles informations reçues de l'autre (séries ajoutées, valeurs d'avant correction, distance d'une série, réglages d'un exercice) et les reprend à sa mise à jour ; dans l'autre sens, une séance close reçue d'un appareil resté en 0.29.2 est mise de côté jusqu'à sa mise à jour, sans perte. Une base de schéma 23 restaurée dans une 0.29.2 est refusée, sans perte.

- **Séance et adhérence** : une série ajoutée pendant la séance est comptée à part dans la carte Adhérence (« Séries ajoutées en séance : n · retirées : m ») ; elle ne fausse plus les prescriptions respectées. Une série validée que tu rouvres ou corriges garde ses valeurs d'avant (répétitions, charge, durée, RIR), envoyées à l'autre appareil avec la séance ; elles ne sont pas encore affichées.
- **Préparé, sans effet visible** : la base sait désormais garder la distance d'une série et des réglages propres à un exercice ; aucun écran ne les saisit encore.
- **Récupération** : une FC au repos importée avec son fuseau (par exemple mesurée à l'étranger) compte pour le jour où elle a été prise.
- **Nutrition** : une cible prévue n'est plus remplacée par une décision datée du futur (horloge d'un appareil en avance). Dans Ciqual, une valeur « traces » compte pour 0 g ; une valeur absente ou « < x » reste « inconnue », jamais 0.
- **Import de programme** : une durée lue sur un exercice à répétitions, ou des répétitions lues sur un exercice chronométré, sont signalées dans l'aperçu avant la création.
- **Bibliothèque et matériel** : « Gilet lesté » rejoint le catalogue du matériel (il n'est ajouté à aucun profil). La planche a sa photo, avec son auteur et sa licence affichés sous l'image. Deux exercices ne peuvent plus porter des noms qui ne diffèrent que par la casse, un accent ou un pluriel.
- **Synchro et sécurité** : un fichier de garde de synchro illisible au démarrage arrête le démarrage avec une erreur claire au lieu d'être pris pour vide ; une transaction refusée est annulée proprement. La boîte « Oublier le dossier de synchro ? » rappelle que, sans ta clé, les données chiffrées déjà dans iCloud Drive deviennent illisibles, et renvoie à la clé de secours.

Après la mise à jour : la liste complète est dans `docs/constats-ali.md` (section 0.29.3). En priorité : au premier lancement de chaque appareil, Plus › Journaux ne montre aucune erreur de migration ; ajoute une série pendant une séance puis regarde la carte Adhérence.

## 0.29.2

**Mets à jour le PC et l'iPhone le même jour.** Une migration : ta base passe au schéma 22. Elle ne touche que tes réglages locaux ; rien n'est effacé, et aucune table ni colonne synchronisée n'est ajoutée. Le profil de matériel par défaut est renommé « salle-complete » dans tes réglages locaux ; son nom affiché, « Salle complète », ne change pas. Une sauvegarde « Avant mise à jour » est faite d'abord. Un appareil resté en 0.29.1 ne reçoit pas ce nouveau nom par la synchro et ne perd rien ; il lit les données écrites en 0.29.2, sans afficher les nouveaux groupes musculaires de la récupération. Une base de schéma 22 restaurée dans une 0.29.1 est refusée, sans perte.

- **Séance active** : la durée se tape au clavier (« 45,30 » donne 45 min 30 s), et l'heure de début se choisit avec le sélecteur de ton appareil. Une série prévue que tu commences à saisir est gardée si l'écran se ferme ; un report GPS ne remplace jamais ce que tu as tapé sans te le demander. Une série validée que tu rouvres est marquée comme corrigée dans le journal. Fermer le résumé te ramène à l'accueil d'Entraînement. Un record de charge ou de kilos soulevés est dit pendant la séance, avec une vibration sur l'iPhone. Les remplaçants proposés évitent les mouvements de tes gênes actives, et le disent. Pour les tractions et les dips, le champ s'appelle « Lest (kg) ». Le GPS n'ajoute plus de distance quand tu es immobile ; une marche réelle reste mesurée.
- **Moteur et progression** : une progression provisoire monte d'un seul cran de ton matériel, même si tu dis « Facile ». En décharge, la charge descend au cran de ton matériel, sans répétition ajoutée. Les charges proposées sont celles que ta barre et tes disques permettent de charger. Si ta dernière charge n'existe pas dans le matériel du profil (autre salle), la proposition la ramène à la plus grande disponible et le dit ; sous la plus petite, elle te demande de saisir la charge. Un exercice au poids du corps tient compte de la fatigue et de la stagnation, avec « −2 répétitions » ou une variante. Les séries dégressives ou partielles ne comptent plus pour « Mettre à jour la routine ? ». Un exercice chronométré compte sa durée cible dans la durée estimée. Un exercice ajouté par la génération a une plage adaptée : 5 à 10 répétitions pour les mouvements à plusieurs articulations, 8 à 15 pour l'isolation.
- **Nutrition** : les cibles des jours de repos restent cohérentes avec leurs macros, glucides arrondis, même à 0 g. Une cible de repos plus haute que celle des jours d'entraînement est refusée, avec sa raison. « −200 » se lit comme 200 kcal de moins. Un objectif de perte ou de gain sans rythme suspend le check-in, avec sa raison. « Tableau de bord » remplace « Dashboard », « saisi » remplace « loggé », et « Objectif du profil » distingue l'objectif du profil de celui de Stratégie. La déclaration de journée garde la dernière valeur de tes flèches rapides.
- **Compléments** : changer l'heure d'une prise ne fait plus perdre ta constance ; une prise cochée à l'ancienne heure couvre un créneau encore libre du même jour. Cocher puis décocher vite finit dans l'état que tu as choisi. Un « Pris » sur une heure qui n'existe plus est signalé, jamais ignoré en silence.
- **Récupération et Santé** : l'Exertion compte le cardio que tu saisis, et le cardio ne charge aucun muscle dans la récupération musculaire. La base de référence porte sur 30 jours ; avec moins de 14 nuits valides, l'écran affiche « Base en construction : J+x/14 » et ne conclut jamais à une bonne récupération. La nuit du jour suit le même seuil de 180 minutes que les autres nuits. Sur l'iPhone, un rappel de coucher ou du matin n'est plus perdu lors d'un changement d'heure. Après la mise à jour, les jours déjà calculés sont recalculés une fois ; leurs chiffres peuvent changer. Un total du jour importé de Santé (Renpho) rend ce jour complet, sauf si tu l'as déclaré incomplet.
- **Recherche et journal** : « Habituels », en tête de la recherche, liste les aliments pris au moins 3 fois sur 90 jours, 6 au plus. L'assiette reste en place quand tu fermes la recherche ; rien ne part au journal avant « Ajouter l'assiette au journal ». « Enregistrer en recette » crée une recette d'une portion. Les filtres Perso, Ciqual et Open Food Facts s'appliquent avant la limite de 50 résultats. Un code lu par la caméra est enregistré comme scan ; un code tapé à la main reste une recherche. Un UPC-A et son équivalent EAN-13 donnent la même fiche. Les récents, la recherche et les portions disent leur échec au lieu d'afficher une liste vide. Une fiche Open Food Facts de plus de 90 jours est signalée dans la liste.
- **Progrès et Corps** : un écart n'est dit « en 4 semaines » que si la mesure de référence a entre 28 et 42 jours ; au-delà, il donne sa date. Une photo de plus de 40 Mo est refusée avec un message, avant tout traitement. Une pesée aberrante ne déforme plus l'échelle du graphique : elle est comptée à part. « Taille » devient « Tour de taille » ou « Hauteur ». Les fibres importées de Santé ne s'affichent plus dans la carte Corps. Les zones de la silhouette se choisissent aussi avec les pastilles, au clavier.
- **Matériel** : les listes de poids se saisissent avec des points-virgules ; « 20 × 4 » donne quatre disques de 20 kg par côté. Un poids en double est refusé. Un matériel à la fois forcé et interdit est refusé ; forcé et interdit se règlent dans la modification d'un profil. Supprimer le profil actif efface son réglage local dans la même opération.
- **Maintenance** : une archive faite en 0.29.1 s'importe sans perte, et l'export écrit désormais le schéma 22. Un double appui sur une création de routine ou de programme n'écrit qu'une fois.

Après la mise à jour : la liste complète est dans `docs/constats-ali.md` (section 0.29.2). En priorité : sur l'iPhone, dans Journal › Rechercher, choisis un aliment et regarde si le champ « Heure » s'affiche en 24 h ; au premier lancement de chaque appareil, Plus › Journaux ne montre aucune erreur de migration ; sur l'iPhone, dans Progrès › Corps, touche le cou, les épaules et la poitrine de la silhouette et vérifie que la bonne zone est choisie.

## 0.29.1

**Mets à jour le PC et l'iPhone le même jour.** Une migration : ta base passe au schéma 21 (deux tables ajoutées, rien n'est modifié ni effacé) ; une sauvegarde « Avant mise à jour » est faite d'abord. Un appareil resté en 0.29.0 garde de côté les exercices écartés et les gênes reçus de l'autre, sans les afficher, jusqu'à sa mise à jour.

- **Exercices écartés et gênes communs aux deux appareils** : « Retirer, ne plus proposer » en séance et les gênes de Profil › Blessures sont maintenant synchronisés entre le PC et l'iPhone ; ce que tu avais déjà déclaré sur chaque appareil est repris une fois, sans perte. « Repartir de zéro » efface les gênes partout et garde les exercices écartés.
- **Progrès › Entraînement** : sous chaque muscle, la dernière semaine complète est dite « dans », « sous » ou « au-dessus de la plage cible » (10 à 20 séries difficiles par semaine) ; la carte Adhérence montre aussi les prescriptions respectées (séries faites, charges tenues, sur ce qui était proposé).
- **Bilan de la semaine** : une recommandation par thème (entraînement, nutrition, sommeil et récupération), chacune avec sa règle ; sans assez de données, « aucune recommandation ». Une semaine de pause ou de décharge ne conseille jamais d'ajouter des séries.
- **PC au zoom de 150 %** : la disposition PC (barre latérale) est gardée quelle que soit la largeur, et la fenêtre tient à l'écran sur un portable (taille minimale abaissée).
- **Séance et moteur** : les machines assistées personnalisées sont hors volume dans le journal ; une alerte ne dit plus « charge réduite » quand l'assistance est maintenue ; le résumé de fin ne confirme plus une charge aberrante par une séance de décharge ; si la charge de ta dernière séance n'existe pas dans le matériel du profil (autre salle), la proposition le dit.
- **Nutrition** : le check-in ne montre plus une variation de 0 kg inventée ; l'attribution Ciqual est écrite sous les résultats Ciqual ; l'import des pas s'écrit en une fois par fichier.
- **Maintenance** : compilation iPhone vérifiée avec le SDK iOS 26 (Apple Intelligence lié sans empêcher le lancement sous iOS 18) ; contrôle des dépendances Rust limité à ce qui est livré ; 29 anciens tests de synchronisation de plus sur le schéma de Spartiate ; textes inutilisés hérités retirés.

Après la mise à jour : la liste complète des vérifications est dans `docs/constats-ali.md` (section 0.29.1) ; en priorité, écarte un exercice sur l'iPhone puis vérifie qu'il n'est plus proposé sur le PC, déclare une gêne fictive sur le PC puis vois-la sur l'iPhone et marque-la « guérie » ; sur le PC, règle le zoom de Windows à 150 % et vérifie que la barre latérale reste.

## 0.29.0

**Mets à jour le PC et l'iPhone le même jour.** Aucune migration : ta base reste au schéma 20. Mais les notes du matin et les bilans VISBODY saisis en 0.29.0 voyagent par la synchro : un appareil resté en 0.28.1 les garde sans les afficher, et refuserait ensuite l'import de son propre export complet (la 0.29.0 l'importe sans perte).

- **Bilan de la semaine** (Progrès › Bilan) : un texte écrit par règles à partir de ta semaine (séances faites et prévues, records, volume par muscle, poids et tendance, nutrition, sommeil, cycle et décharge) ; chaque phrase dit d'où vient son chiffre ; « pas assez de données » plutôt qu'un 0 ; semaines précédentes consultables ; export en Markdown. Aucune IA, rien n'est envoyé.
- **Importer un programme** (Entraînement › Routines) : colle un programme (un bloc préparé avec Claude grâce au guide `docs/guide-import-programme.md`, ou des lignes « Squat 4×8-10 RIR 2 ») ou lis une photo ou une capture ; chaque exercice est rapproché de la bibliothèque, toute ligne non reconnue est montrée ; aperçu complet, rien n'est écrit avant « Créer la routine » ; aucune charge importée.
- **Repas rapides** : « Copier le repas d'hier », « Copier la journée d'hier », repas récents et repas favoris (enregistrés comme recettes d'une portion), quantités modifiables avant l'ajout.
- **Dépense du jour ajustée aux pas** (tableau de bord Nutrition) : affichage seulement, d'après les pas de la veille ; le check-in et tes cibles n'en tiennent jamais compte.
- **Suivis** : objectif de pas (8 000 par défaut) sur Aujourd'hui, minutes en zone 2 par semaine (objectif 150 min), notes du matin sur 10 (fatigue, sommeil ; sans effet sur la récupération), bilans VISBODY dans Progrès › Corps.
- **Verrou de l'iPhone** : dans Plus, la ligne « Verrouillage Face ID » (repli sur le code de l'iPhone), désactivée par défaut ; aucun verrou sur le PC.
- **Essai Apple Intelligence** (Plus › Journaux › Outils de test) : un essai du modèle local d'Apple avec un texte fixe, sans aucune de tes données ; il dit ce qu'il obtient (réponse ou erreur).
- **Pictogrammes** : les 95 exercices sans photo ont un dessin (positions de départ et d'arrivée, muscle principal en bronze), marqué « pictogramme ».
- **Maintenance** : 49 anciens tests de synchro passés sur le schéma de Spartiate (le reste suit) ; deux dépendances de développement mises à jour pour des avis de sécurité ; aucune alerte sur ce qui est livré.

Après la mise à jour : sur l'iPhone, active le verrou dans Plus et vérifie Face ID, le repli sur le code et le retour au premier plan ; lance l'essai Apple Intelligence et note ce qu'il affiche ; importe un programme collé puis une photo ; essaie « Copier le repas d'hier » ; regarde le bilan de la semaine et quelques pictogrammes (dont ceux de ta routine).

## 0.28.1

Aucune migration : ta base reste au schéma 20. Mets à jour le PC et l'iPhone le même jour, comme d'habitude.

- **Séance active** : remplacer un exercice (charge de départ estimée et dite, avec sa règle), « Sauter » le renvoie en fin de séance, « Retirer, ne plus proposer », vignettes des exercices, série « Échec », calcul des disques, fatigue déclarée au démarrage (« Fatigué » : aucune hausse ce jour-là), image du résumé à partager, faite sur l'appareil, sans donnée corporelle.
- **Progression** : les exercices au poids du corps montent en répétitions jusqu'au haut de la plage, puis prennent le plus petit lest disponible ; les exercices chronométrés (gainage…) montent en secondes. Depuis la fiche d'un exercice, « Revenir à la prescription précédente » remet la charge d'avant la dernière hausse, après confirmation, sans rien effacer.
- **Bibliothèque** : filtres par muscle et par mouvement, combinables avec les autres.
- **Progrès** : volume par muscle et par semaine sur 8 semaines, série de semaines tenues et calendrier du mois (aussi en carte sur Aujourd'hui), adhérence sur 4 semaines, tendances de récupération sur 30 jours ; la zone cible s'affiche sous le cadran Exertion.
- **Nutrition** : les jours sans saisie de la semaine sont estimés et toujours dits « estimés », avec leur marge d'incertitude (jamais enregistrés comme des mesures) ; « Assiette » dans la recherche du Journal pour ajouter plusieurs aliments d'un coup.
- **Blessures** : Profil › Blessures pour déclarer une gêne (muscle, mouvements douloureux) ; Spartiate évite ces mouvements dans ses propositions, sans remplacer un avis médical. Tous les 14 jours, une carte demande où en est la gêne (sur l'iPhone, un rappel neutre à 9 h). Les gênes restent sur l'appareil où tu les saisis.
- **PC** : clic droit (ou Maj+F10) sur une entrée du journal, une séance de l'historique, une routine ou un exercice ; double-clic pour ouvrir ; barre latérale repliable.
- **iPhone** : la taille du texte suit le réglage « Taille du texte » d'iOS (le texte de base passe de 16 à 17 px au réglage par défaut).
- **Synchronisation** : quand une ligne créée par un appareil resté à une version précédente est gardée de côté, Spartiate retient l'appareil qui l'a écrite et nomme le bon appareil à mettre à jour.

Après la mise à jour : déclare une gêne fictive dans Profil › Blessures puis marque-la « guérie » ; règle « Taille du texte » sur « Très grand » sur l'iPhone et vérifie qu'aucun écran ne déborde ; sur le PC, essaie le clic droit dans le journal et le repli de la barre latérale.

## 0.28.0

Aucune migration : ta base reste au schéma 20. Mets à jour le PC et l'iPhone le même jour, comme d'habitude.

- **Journaux** : aucune mesure corporelle (poids, fréquence cardiaque, sommeil, VFC…) ne passe plus en clair dans le journal technique, quelle que soit sa forme d'écriture. Sur l'iPhone, la base et les sauvegardes sont exclues de la sauvegarde iCloud de l'appareil (à constater, H-38).
- **Export et import** : une archive jusqu'à 24 Mio s'importe ; l'archive garde l'horizon de remise à zéro.
- **Saisie** : un nombre mal écrit (« 12,5,3 », « 8 kg ») est refusé au lieu d'être tronqué ; les repas et les pesées ont des bornes plausibles (l'import Renpho n'est pas concerné).
- **Programme et récupération** : une séance commencée avant minuit compte pour son jour de départ ; un échec d'enregistrement d'un jour de routine ne laisse rien à moitié fait. Corrections du plancher de charge et des règles de récupération.
- **Sauvegardes** : une sauvegarde, une restauration ou une mise de côté ne peut plus se lancer pendant une autre (« Une autre opération est en cours… réessaie dans un instant. Rien n'a été modifié. ») ; l'échange de base ne remplace jamais une base présente ; la sauvegarde de secours n'est jamais purgée.
- **Démarrage** : l'app ne se relance plus d'elle-même pendant une étape de la base ; l'attente d'une étape lente passe à 2 minutes avec un message adapté.
- **Accessibilité** : un anneau de focus bleu bien visible dans les deux thèmes ; bordures des champs plus contrastées ; l'interrupteur éteint du thème clair est plus foncé (contraste 3,80:1 au lieu de 2,04:1).
- **Publication** : une version ne se publie que si la suite de tests est verte sur son commit.

Après la mise à jour : regarde l'écran Plus en thème clair (interrupteurs éteints, anneau de focus au clavier sur le PC).

## 0.27.0

**Mets à jour le PC et l'iPhone le même jour.** La base passe au schéma 20 (migration additive, rien n'est effacé). Une ligne créée par un appareil resté en 0.26.0 est gardée de côté puis reprise dès que les deux appareils sont en 0.27.0.

- **Cible nutritionnelle** : une cible prévue pour une date future n'est plus jamais masquée par une décision prise avant cette date. Ça vaut pour un check-in d'une semaine passée, une décision venue de l'autre appareil, ou l'onboarding fait juste avant un import. Une cible importée compte comme une décision prise le jour de l'import. Une décision prise à sa date ou après passe toujours devant. La confirmation « Elle passera devant la cible prévue… » disparaît, puisque ce n'est plus vrai. En Fusionner, une cible prévue plus tard est désormais importée.
- **Stratégie** : la cible en vigueur dit pourquoi elle s'applique (« En vigueur depuis le 16 novembre · décidée le 14 novembre »). Aujourd'hui et Stratégie affichent la même cible.
- **Check-in** : « Accepter » au check-in du lundi garde la cible de repos que tu as enregistrée le matin même.
- **Séance du jour** : chaque jour de routine peut porter un jour de la semaine (Entraînement › routine › jour › « Jour de la semaine »). Une fois les jours rattachés, Aujourd'hui propose la séance du jour (« Jeudi — Poussée » le jeudi). Un jour sans séance affiche « Repos », avec la prochaine séance ; une séance manquée est sautée, pas décalée ; « Autre séance… » reste possible. Sans jour rattaché, rien ne change. À l'import d'une archive, un jour nommé « Lundi — … », « Mardi — … » est rattaché tout seul. Les jours d'entraînement proposés pour la cible des jours de repos suivent ces jours.
- **Cycle** : la durée proposée au lancement reprend ton dernier réglage (onboarding, cycle précédent ou archive), au lieu de 5 semaines. En semaine 1, sans séance close, changer la durée propose de l'appliquer tout de suite au cycle en cours.
- **Corrections** : les rappels de compléments ne se replanifient plus après la fermeture de l'écran. Les voiles et les ombres utilisent les couleurs du thème (aucun changement visible).

Après la mise à jour : dans Entraînement › ta routine, rattache chaque jour à son jour de la semaine (la mise à jour ne rattache pas les jours d'une routine déjà présente ; un import le fait), puis vérifie la cible du jour dans Nutrition › Stratégie.

## 0.26.0

Aucune migration : ta base reste au schéma 19. Mets à jour le PC et l'iPhone le même jour, comme d'habitude.

- **Stratégie** : l'écran est regroupé en Style, Objectif, Cible, Jours de repos et Historique, une ligne par réglage. La cible en vigueur reste en grand ; s'il y a une cible prévue plus tard, elle s'affiche dessous en bronze (« À partir du lundi 16/11 : [retiré] kcal · P · G · L [retirés] »).
- **Modifier ma cible** : le formulaire est replié et vide. Si une cible future existe, enregistrer une cible du jour demande une confirmation qui dit qu'elle passera devant. C'est pareil au check-in, pour « Accepter » et « Personnaliser ».
- **Jours de repos** : écrits en toutes lettres (« Repos le mercredi et le dimanche »).
- **Aujourd'hui** : la carte Séance affiche « Semaine 1 sur 4 », avec le badge bronze « Décharge » pendant la semaine de décharge, et rien sans cycle.
- **Routines sur PC** : les exercices d'un jour et les jours d'une routine se réordonnent par glisser-déposer, ou avec Alt+↑ / Alt+↓ sur la poignée ; le lecteur d'écran annonce la nouvelle position. Rien ne change sur l'iPhone.
- **Strength Score** (Progrès) : un score par groupe musculaire, calculé sur tes 1RM estimés, ton poids et ton sexe, à partir des normes publiques FitnessVolt (CC BY 4.0, source affichée). Un groupe sans mouvement de référence affiche « — » avec la raison. Les séances de décharge ne comptent pas. Pour l'instant, seuls la barre et le poids du corps sont notés : la source ne publie pas de normes pour les haltères.
- **Images d'exercices** : 14 nouvelles images, soit 101 exercices illustrés sur 196. Parmi elles, 4 exercices de ta routine : Développé épaules aux haltères, Rowing à la barre, Tirage vertical à la poulie et Pull-over à la poulie.
- **Guide Santé par Raccourcis** : le type s'appelle « Indice de masse grasse ». Le guide ajoute un filtre « Source : Apple Watch » pour la HRV, la FC de repos et le sommeil. Une seule automatisation, « Lorsque Spartiate est ouverte », lance les deux raccourcis : les automatisations à heure fixe échouent quand l'iPhone est verrouillé. La nutrition se saisit dans Spartiate.
- **Correction de la note 0.25.0 sur le GPS** : quitter l'écran Cardio **arrête** le suivi, et la durée et la distance en cours ne sont pas gardées. Enregistre avant de quitter l'écran. Si l'app passe seulement en arrière-plan, le suivi n'est pas arrêté : il s'affiche « en pause » jusqu'au point GPS suivant.

## 0.25.0

Aucune migration : ta base reste au schéma 19. Mets quand même à jour le PC et l'iPhone le même jour : une ligne créée par un appareil resté en 0.24.0 n'est reprise qu'une fois les deux appareils en 0.25.0.

- **Cardio GPS** : le suivi démarre et continue même si tu quittes l'écran Cardio pendant la demande d'autorisation ou pendant la séance ; la séance et son tracé s'enregistrent ensemble, sans doublon au nouvel essai.
- **Onboarding** : une synchro reçue pendant la validation n'écrit jamais de pesée que tu n'as pas saisie.
- **« Pris » des compléments** : en cas d'erreur, l'état reste visible sur Aujourd'hui (et non un message furtif).
- **Écrans PC de 1 024 à 1 920 px** : Corps et les autres écrans tiennent à ta largeur (~1 210 px) ; pluriels corrects partout (« 1 jour », « 2 jours »).
- **Décharge** : 2 séries par exercice, jamais plus que prévu ; un exercice assisté garde son assistance et ne devient jamais plus lourd, même après 30 jours sans séance.
- **Après une synchro** : une séance reçue fait passer le jour en jour d'entraînement et met à jour la cible et la carte « Séance du jour ».
- **Aujourd'hui sur PC** : la semaine suit le réglage « Début de semaine » ; « par haltère » cohérent dans les écarts ; « aperçu illisible » distinct de « à saisir ».
- **Jours d'entraînement par défaut** : repris de ta routine active ; le réglage du mésocycle fait à l'onboarding ne vaut que pour le premier cycle.
- **Synchro entre versions** : une ligne créée par un appareil resté à la version précédente n'est plus jamais perdue. L'appareil à jour la garde et affiche « Un appareil utilise une version plus ancienne. Mets-le à jour. » ; après la mise à jour, elle est reprise une seule fois.
- **Stratégie** : enregistrer la cible de repos ne passe plus devant une cible déjà prévue à une date future (ses valeurs et son propre réglage de repos restent les siens) ; l'interrupteur « Cible des jours de repos » a son libellé visible.
- **Démarrage** : l'app charge un peu moins de code au départ (−3,3 Ko).

## 0.24.0

Migration de la base (schéma 19, ajout de colonnes seulement) : mets à jour le PC et l'iPhone le même jour, avant toute saisie.

- **Mésocycle de 4, 5 ou 6 semaines** (Entraînement › Programme, et étape 7 de l'onboarding) : en 4 semaines, 3 puis 2 à 3 puis 2 répétitions en réserve, et une semaine de décharge ; en 6 semaines, 3, 3, 2 à 3, 2, 1 à 2, puis la décharge. Le cycle de 5 semaines est inchangé.
- **Décharge** (cycles de 4 et 6 semaines) : 2 séries par exercice, charges à 90 % arrondies vers le bas au cran de ton matériel, 3 à 4 répétitions en réserve. La décharge anticipée reste proposée, jamais imposée.
- **Exercices d'isolation** : à partir du 2e cycle, 1 répétition en réserve la dernière semaine de travail. Jamais 0.
- **Semaine de reprise** (désactivée par défaut) : semaine 1 avec une série de moins sur les exercices à 4 séries ou plus.
- **Durée du prochain cycle** : la changer pendant un cycle vaut pour le suivant ; le cycle en cours et ton historique ne bougent pas.
- **Tractions assistées en décharge** : l'assistance est gardée, l'exercice ne devient jamais plus lourd.
- **Cible des jours de repos** (Nutrition › Stratégie) : par un écart (−200 kcal par défaut, pris sur les glucides) ou en kcal, avec tes jours d'entraînement et la moyenne de la semaine. Aujourd'hui et le journal disent « Jour d'entraînement » ou « Jour de repos » ; une séance faite un jour de repos en fait un jour d'entraînement. Le check-in garde l'écart entre les deux cibles.
- **Import** : une archive exportée en 0.23.0 (sv 18) s'importe, en Remplacer comme en Fusionner.

## 0.23.0

Aucune migration : ta base et ta synchro restent telles quelles. Tu peux mettre à jour le PC et l'iPhone quand tu veux.

- **Charges aux haltères** : un exercice à deux haltères affiche « 2 × 26 kg » partout (Aujourd'hui, séance, fiche, journal, résumé, records) ; un seul haltère reste « 26 kg ». La saisie se fait toujours par haltère (« Charge par haltère (kg) ») ; rien ne change dans tes données.
- **Onboarding en 8 étapes comme sur l'aperçu** (iPhone et PC) : sur PC, les étapes à gauche avec leur avancement, et le clavier (Entrée, Tab, flèches pour le rythme, 1 / 2 / 3 pour l'expérience). Sur l'iPhone, ton poids est pré-rempli depuis Santé si tu l'as autorisé. À revoir par Plus › Profil et poids › « Revoir mes réglages ».
- **Aujourd'hui sur PC** : récupération puis séance du jour en tableau (exercices, cibles, charges, « Saisir la séance ici ») à gauche ; nutrition et macros, poids, dépense, semaine et derniers records à droite ; la carte « État » en petit, en bas.
- **Plus** : 4 groupes (Moi, Sources, App, Données), chaque réglage avec sa valeur actuelle ; sur PC, la liste à gauche et le réglage ouvert à droite.
- **Écrans refaits** : Progrès › Corps (silhouette, dernière mesure, écart sur 4 semaines, saisie en une ligne), fiche exercice, Matériel (PC), check-in hebdomadaire, Compléments, cardio GPS en cours (tracé schématique sur l'iPhone), Appareils et synchro.
- **États dégradés** : bandeaux fins ; une donnée manquante s'affiche « — » avec sa raison, jamais un zéro.

## 0.22.3

Aucune migration : ta base et ta synchro restent telles quelles. Tu peux mettre à jour le PC et l'iPhone quand tu veux.

- **Séance du jour comme sur l'aperçu** : avec un cycle en cours, la carte d'Aujourd'hui (iPhone et PC) et d'Entraînement donne la durée estimée et le nombre d'exercices (« ≈ 31 min · 5 exercices »), les 3 premiers exercices avec la charge que la séance te proposera, en bronze, puis « + n exercices ». « Lancer la séance » reste le bouton rouge.
- **Pas de chiffre deviné** : un exercice sans charge connue (jamais fait, au poids du corps) s'affiche sans charge ; la séance te dira « À saisir ».
- **Carte Poids sur PC** : inchangée.

## 0.22.2

Aucune migration : ta base et ta synchro restent telles quelles. Tu peux mettre à jour le PC et l'iPhone quand tu veux.

- **Bouton « Pris » sur le rappel de compléments (iPhone)** : appui long sur la notification, puis « Pris » ; les prises de cette heure sont cochées sans ouvrir l'app. Elles apparaissent cochées à la prochaine ouverture, avec le message « Prise cochée depuis la notification. », puis sur le PC après la synchro.
- **Deux appuis, une seule prise** : une action répétée ou rejouée ne coche rien de plus ; une prise que tu as décochée ensuite n'est pas recochée.
- **Écran verrouillé** : toujours aucun nom de complément, seulement « Compléments », « N prises à cocher » et le bouton « Pris ».
- **Appui sur la notification** : ouvre Aujourd'hui, comme avant, sans rien cocher.
- **À vérifier** : le bouton sur ton iPhone, app en arrière-plan et app fermée (H-36) ; si rien n'est coché app fermée, dis-le : l'action ouvrira l'app à la place.

## 0.22.1

Aucune migration : ta base et ta synchro restent telles quelles. Tu peux mettre à jour le PC et l'iPhone quand tu veux.

- **Même allure partout** : sur tous les écrans (Plus, Bibliothèque, Matériel, Journal des séances, Cardio, Stratégie, Check-in, Recettes, Compléments, Corps, Onboarding…), les titres de section sont en petites capitales bronze, les cartes laissent place à des filets fins, un seul bouton rouge par écran (l'action principale), des boutons arrondis d'au moins 44 px et des icônes de même taille et même trait.
- **Onglets** : l'onglet actif de l'iPhone et l'entrée active de la barre latérale du PC ont un trait bronze.
- **Séance du jour en un tap** : avec un cycle en cours, la carte « Séance du jour » d'Aujourd'hui et d'Entraînement donne le jour du programme et ses exercices ; « Lancer la séance » l'ouvre directement. « Autre séance… » garde les autres choix.
- **Ajouter un repas en 3 taps** : le bouton de la carte Nutrition ouvre le Journal avec la recherche déjà ouverte.
- **Charge en un tap** : sur la série en cours, « − / + » change la charge d'un cran de ton matériel (2,5 kg sans profil) et les répétitions d'une unité, sans clavier.
- **Aujourd'hui sur PC** : la récupération en tête, une seule carte « État » à droite ; le profil se règle dans Plus › Profil et poids.
- **Rangement** : « Journal des séances » quitte la carte Séance (la section « Journal » d'Entraînement le donne) ; « Tester le minuteur » passe dans Plus › Logs.

## 0.22.0

Aucune migration : ta base et ta synchro restent telles quelles. Tu peux mettre à jour le PC et l'iPhone quand tu veux.

- **Illustrations d'exercice** : 87 exercices sur 196 ont maintenant un dessin du mouvement dans leur fiche (Entraînement › Bibliothèque). Les dessins viennent d'Everkinetic, sous licence libre CC BY-SA 4.0 ; l'auteur et la licence sont écrits sous chaque image.
- **Rien n'est téléchargé** : les images sont dans l'app (3,7 Mo en tout) et ne se chargent qu'à l'ouverture d'une fiche ; le démarrage ne change pas.
- **Les autres exercices** restent sans image : aucune source à licence vérifiée ne les couvrait ; pas d'icône cassée.
- **À regarder** : si un dessin ne correspond pas à l'exercice, dis-le ; la liste des correspondances est dans `scripts/content/media-map.json`.

## 0.21.0

**Schéma 18 : mettre à jour le PC et l'iPhone le même jour, avant toute saisie.** Migration 0018 : une table synchronisée porte les séances cardio, une table propre à chaque appareil garde les tracés GPS. Un appareil resté en version précédente garde les séances reçues de côté et les reprend après sa mise à jour.

- **Cardio** (Entraînement › Cardio) : tu saisis une séance (marche, course, vélo, rameur, elliptique, SkiErg ou autre), son début, sa durée, la distance en km et la FC moyenne si tu les as, ton ressenti de 1 à 10 et des notes. L'historique liste tes séances ; tu peux les modifier ou les supprimer (avec confirmation).
- **Suivi GPS sur l'iPhone** : « Démarrer le suivi GPS » suit la durée et la distance tant que l'app reste ouverte (aucun suivi en arrière-plan). L'iPhone te demande d'abord l'autorisation « pendant l'utilisation ». « Arrêter et reporter » remplit le formulaire ; tu choisis le ressenti et tu enregistres. Le tracé reste sur l'iPhone : seules la durée et la distance vont sur le PC. Refus ou signal perdu : l'écran le dit, la saisie à la main reste là. Le PC n'a pas de GPS : saisie à la main.
- **Exertion** : le cardio compte enfin. Règle « minutes × ressenti » (45 min à 7/10 → 315 points → Exertion 6,5), ajoutée à la musculation avant la courbe du PRD ; constante réglable, à recaler avec toi après quelques semaines.
- **Progrès** : une carte Cardio donne tes séances, ta durée et ta distance par semaine sur quatre semaines.
- Export, import et export complet portent les séances cardio (jamais les tracés). « Repartir de zéro » efface aussi le cardio et les tracés.

## 0.20.0

**Schéma 17 : mettre à jour le PC et l'iPhone le même jour, avant toute saisie.** Migration 0017 : tes compléments et leurs prises sont enregistrés dans deux tables synchronisées. Un appareil resté en version antérieure garde ce qu'il reçoit sans l'afficher et le retrouve après sa mise à jour.

- **Compléments** : Nutrition › Compléments. Nom, dose et unité si tu veux, une à quatre heures de prise (24 h), les jours de la semaine ; actif ou en pause, modifiable, supprimable après confirmation.
- **La prise du jour en un tap** : la carte « Compléments » d'Aujourd'hui liste les prises dues ; un tap coche, un autre décoche. Cochée sur le PC, elle l'est aussi sur l'iPhone (et la même prise cochée des deux côtés n'en fait qu'une).
- **Constance** : sur 7 et 30 jours, et ta série de jours complets ; « — » quand rien n'était prévu.
- **Rappels sur l'iPhone** (désactivés par défaut) : une notification à chaque heure de prise, sans le nom du complément sur l'écran verrouillé, retirée quand c'est coché. Le PC n'envoie rien. Pas encore de bouton « Pris » dans la notification : un appui ouvre Aujourd'hui.

## 0.19.1

Rien ne change pour toi à l'écran, aucune migration : ta base et ta synchro restent telles quelles. Tu peux mettre à jour le PC et l'iPhone quand tu veux.

- **Second nettoyage** (ta décision du 12 novembre) : la lecture de texte de secours (tesseract.js), l'analyse de dates en langage libre (chrono-node) et la saisie rapide de tâches, héritées de CircleTasks et sans aucun écran dans Spartiate, sont retirées. L'app embarque environ 4,7 Mo de moins.
- **Gardé exprès** : la lecture de texte native (Vision sur l'iPhone, Windows sur le PC), prévue par le PRD pour importer un programme papier (I6). La retirer demande ta décision.
- **Pas encore fait** : la réécriture des tests de synchro qui s'appuient encore sur les anciennes tâches et projets de CircleTasks (222 fichiers) dépasse ce ticket ; elle passe dans un ticket dédié (CLEAN-03).

## 0.19.0

**Sans migration** (la base reste en schéma 15) : cette version peut s'installer sur PC et iPhone à tout moment.

Premier lot du chantier ergonomie, d'après l'aperçu esthétique que tu as validé le 12 novembre. Mêmes informations, mêmes onglets, seule la présentation change.

- **Séance active** : la série à faire maintenant est mise en avant au centre (« Série en cours », grands chiffres, « Valider la série » plus grand). Après validation, la suivante prend sa place, y compris dans un superset ou un circuit. Sous le chrono, tu vois où tu en es (« Exercice 2 sur 5 »).
- **Repos** : une barre se remplit pendant le repos, en plus du temps restant ; elle reste juste après un « +30 s » ou un redémarrage.
- **Un chiffre par bloc** : calories restantes (Aujourd'hui, Journal, Dashboard), séries faites d'une séance ouverte, Recovery (cadran agrandi), chiffres du résumé de séance et semaine du programme ressortent en grand, en bronze.
- **Moins de cartes** : la nutrition d'Aujourd'hui n'est plus encadrée, les pas sont dans le bloc Récupération, les chiffres du résumé ne sont plus dans une carte.
- **Import Santé plus court** : quand ta récupération date de plusieurs jours, « Ouvrir Apple Santé » est proposé directement dans la carte (un tap de moins).
- **Boutons plus faciles à toucher** : « Annuler » du bandeau d'annulation et les jours de la semaine de la configuration font au moins 44 points.
- **Progrès** ne dit plus « arrive avec une prochaine version » au-dessus de Récupération et Corps, qui y fonctionnent.
- **À valider** : quatre propositions qui changeraient la navigation (lancer la séance du jour en un tap, ajouter un repas en un tap de moins, « − / + » sur la charge, Aujourd'hui sur PC regroupé) t'attendent en maquettes dans `docs/maquettes/propositions/ergo-01-structure/`.

## 0.18.3

**Schéma 16 : mettre à jour le PC et l'iPhone le même jour, avant d'utiliser « Repartir de zéro ».** Migration 0016 : une petite table synchronisée porte les remises à zéro. Un appareil resté en 0.18.2 ou avant affiche « Mets à jour l'app », garde ses données le temps de sa mise à jour, puis efface à son tour.

- **Repartir de zéro** (ta décision) : Plus › Données › « Repartir de zéro », sur l'iPhone et le PC. L'écran dit ce qui est effacé (profil, objectifs, programmes, routines, matériel, séances, nutrition, pesées, mensurations, photos, récupération, Renpho, onboarding) et ce qui est gardé (tes réglages de l'appareil, l'appairage et la clé de synchro, le contenu fourni avec l'app). Tu confirmes en tapant EFFACER. C'est irréversible, sans archive avant.
- **Sur tes deux appareils** : l'autre appareil efface aussi à sa prochaine synchro, même s'il était hors ligne. Rien d'avant ne revient, ni d'un vieux journal, ni d'un appareil en retard. Ce que tu saisis après circule normalement.
- **Comme neuf** : après l'effacement, l'app redémarre sur l'onboarding. Refusé si une séance est en cours. Le dossier Santé n'est pas touché, le prochain import relit ses fichiers. Une sauvegarde d'avant ne peut plus être restaurée par erreur.

## 0.18.2

**Schéma 15 : mettre à jour le PC et l'iPhone le même jour, avant toute saisie.** Migration 0015 : tes favoris d'aliments sont enregistrés dans une table synchronisée. Un appareil resté en 0.18.1 ou avant garde les favoris reçus sans les afficher et les retrouve après sa mise à jour.

- **Favoris synchronisés** (ta décision) : une étoile posée sur le PC apparaît sur l'iPhone et inversement. Tes favoris d'avant sont repris une fois, dans leur ordre, à la première ouverture de « Rechercher un aliment » sur chaque appareil, puis réunis par la synchro, sans doublon. Retirer un favori sur un appareil le retire aussi sur l'autre ; si tu le remets plus tard ailleurs, c'est ton dernier geste qui compte. Un favori dont l'aliment n'est pas encore arrivé sur cet appareil reste masqué au lieu d'être effacé.
- **Journée rouge : charges −5 %** (ta décision) : quand tu acceptes la journée rouge (Recovery 33 ou moins), tes charges sont multipliées par 0,95 et arrondies vers le bas au matériel de ta salle (100 kg → 95 kg), jamais sous la charge la plus petite disponible (barre seule, plus petite paire d'haltères). Séries et répétitions restent celles de ta dernière séance, aucune hausse. Le bandeau dit « charges allégées de 5 % » et le bouton devient « Accepter l'allègement ». Sur un exercice assisté, l'assistance n'est jamais réduite.
- **Export** : l'export et l'export complet (`food_favorite.csv`) portent tes favoris. Une archive faite avant cette version s'importe toujours et ne retire jamais un favori.
## 0.18.1

**Sans migration** (la base reste en schéma 14) : cette version peut s'installer sur PC et iPhone à tout moment.

- **Moteur de base de données à jour** : Spartiate embarque maintenant SQLite 3.54.1 (avant : 3.46.0), qui corrige une faille de sécurité (RUSTSEC-2026-0459) : un fichier de base accompagné d'un journal `-wal` piégé pouvait faire relire des octets de mémoire. Tu n'avais rien à craindre en pratique (Spartiate n'ouvre que ta propre base et tes sauvegardes), mais l'exception qui tolérait cette faille dans nos contrôles est retirée.
- **Rien ne change pour toi** : tes données, tes séances et tes sauvegardes restent lisibles telles quelles. La protection ajoutée en 0.9.4 (une sauvegarde dont le journal `-wal` ne correspond pas est refusée) reste en place.

## 0.18.0

**Schéma 14 : mettre à jour le PC et l'iPhone le même jour, avant toute saisie.** Migration 0014 : les lignes de routine reçoivent leur groupe de circuit. Un appareil resté en 0.17 garde les groupes de routine reçus sans les afficher et les retrouve après sa mise à jour.

- **Superset, triset ou circuit dans tes routines** (ta décision) : dans l'éditeur de routine, « Grouper en circuit » relie des exercices d'un même jour (deux = superset, trois = triset, quatre ou plus = circuit), avec le nombre de tours, le repos entre exercices et le repos de fin de tour. Le groupe est enregistré avec la routine et tu le retrouves dans chaque séance démarrée depuis ce jour : séries alternées, repos du groupe. « Défaire le groupe » ou retirer un exercice d'un superset le dissout. Les programmes de départ et les séances proposées restent sans groupe tant que tu n'en crées pas.
- **Déroulé série par série** (ta décision) : dans Journal, le détail d'une séance passée propose « Voir le déroulé série par série ». Tu y revois chaque série dans l'ordre où tu l'as validée, avec l'heure, la charge, les répétitions et le repos réellement pris face à ce qui était prévu, et l'écart écrit en toutes lettres (« conforme », « 2,5 kg de plus », « plus long de 1 min 30 s »). Le repos est mesuré d'une validation à la suivante, exécution de la série comprise. Si l'heure d'une validation manque, le repos est dit « inconnu », jamais 0. Rien n'est créé ni modifié.
- **« Refaire cette séance »** : le bouton qui crée une nouvelle séance à partir d'une séance passée (même exercices, mêmes groupes, tes charges et répétitions en cibles) s'appelait « Rejouer cette séance ». Il fonctionne comme avant.
- **Export** : l'export et l'export complet (`routine_exercise.csv`) portent les groupes de tes routines. Une archive faite avant cette version s'importe toujours et ne retire jamais un groupe existant.

## 0.17.3

**Sans migration** (la base reste en schéma 13) : cette version peut s'installer sur PC et iPhone à tout moment ; installe pourtant les deux le même jour, pour voir le même nom de salle des deux côtés.

- **Une seule salle : « Salle complète »** (ta décision) : le profil de ta salle devient un profil générique avec tout le matériel d'une grande salle (machines Hammer Strength et Technogym, poulies, cages, Smith, banc décliné, pupitre, haltères de 2 à 58 kg, kettlebells de 4 à 20 kg). C'est le même profil, renommé : tes séances, ton historique, tes routines et ton profil actif ne bougent pas. Le préréglage « Salle commerciale » y est réuni. Tes copies personnelles gardent leur nom et leur contenu.
- **Fibres Renpho** : quand tu saisis un repas un jour où Renpho avait mis son total, ou quand tu supprimes ce total, les fibres de ce jour partent avec lui, tout de suite. Une correction des fibres à 0 g dans Santé est appliquée ; un fichier de fibres absent ne change rien.
- **Export complet** : le fichier `measurement.csv` dit maintenant l'unité de chaque ligne (cm, pct pour la masse grasse, kg, g pour les fibres) ; les valeurs ne changent pas.
- **Premier lancement** : l'assistant de départ ne s'ouvre plus tout seul si ta base contient déjà de la récupération, des facteurs, des mensurations ou des photos.
- **Petites finitions** : le fondu au bord des onglets défilants suit aussi un changement de taille de texte ; dans Plus, la ligne Apple Santé « dernier import » se met à jour dès qu'un import se termine.

## 0.17.2

**Sans migration** (la base reste en schéma 13) : cette version peut s'installer sur PC et iPhone à tout moment ; installe pourtant les deux le même jour, pour que le PC affiche les valeurs inhabituelles comme l'iPhone.

- **Dette de sommeil plus juste** (ta décision) : une nuit courte ajoute ce qui manque pour 7 h 30 ; une nuit longue rembourse maintenant jusqu'à 1 h de dette. La dette reste entre 0 et 3 h, sur les 7 nuits avant aujourd'hui. Avec des nuits irrégulières autour de 7 h 30, le besoin affiché redescend vers 7 h 30 à 8 h 45 au lieu de rester au plafond.
- **Nuit et réveil** : seuls les moments où tu dors comptent pour délimiter ta nuit ; un long bloc « Au lit » ne relie plus ta nuit à une sieste et ne repousse plus l'heure de ton réveil. Tous les stades de l'Apple Watch (Principal ou Essentiel, Profond, Paradoxal, Endormi non précisé) comptent comme du sommeil.
- **Recalcul automatique** : les résumés des 30 derniers jours sont recalculés une fois avec ces règles, à l'ouverture suivante, même si le dossier `sante` n'est pas joignable ou si les fichiers sont absents. S'il est interrompu, il reprend à l'ouverture d'après.
- **Valeurs inhabituelles** : la carte « repos conseillé » ne s'affiche que pour une HRV ou une FC au repos à plus de 2 σ de ta base (exactement 2 σ ne suffit plus), jugée sur la valeur exacte et non arrondie. Le PC affiche la même décision que l'iPhone.
- **Raccourci à l'ouverture de Spartiate** : si tu lances ton raccourci avec l'automatisation « Lorsque Spartiate est ouverte », Spartiate relit le dossier `sante` une seule fois, environ 45 secondes après l'ouverture, quand la première lecture n'a rien apporté de nouveau. Rien si tu quittes l'app avant. Le guide (`docs/guide-raccourcis-sante.md`, B.3 bis) explique comment créer cette automatisation.

## 0.17.1

**Sans migration** (la base reste en schéma 13) : cette version peut s'installer sur PC et iPhone à tout moment ; installe pourtant les deux le même jour (la règle des photos doit être la même des deux côtés).

- **Import d'une ancienne archive** : une archive faite avant les circuits (0.13.0 ou plus ancienne) n'efface plus tes groupes de circuit ni leurs repos, en « Fusionner » comme en « Remplacer ». Une valeur vraiment vidée dans une archive récente reste appliquée.
- **Photos protégées dans le sélecteur d'apps** : sur iPhone, l'écran Corps cache désormais ses photos dans l'aperçu du sélecteur d'apps, même si le verrouillage de l'app est désactivé ; si la protection ne peut pas se poser, l'écran te le dit. À constater sur ton iPhone (H-32).
- **Supprimer une photo** : seulement sur l'appareil qui a la photo, après confirmation. Sur le PC, qui n'a que la fiche, tu peux seulement « Masquer sur cet appareil » (rien ne change ailleurs) et tout réafficher plus tard.
- **Une suppression venue d'ailleurs n'efface plus ta photo** : si la fiche est supprimée sur l'autre appareil ou par un import, la photo reste sur ton iPhone, marquée « Supprimée sur un autre appareil ou par un import », jusqu'à ce que tu la supprimes toi-même.
- **Photo et fiche enregistrées ensemble** : un échec pendant l'ajout ou la suppression ne laisse plus une fiche sans image ni une image perdue.
- **« Revoir mes réglages »** part maintenant de ton profil et de ta dernière pesée actuels, plus d'un ancien brouillon. Terminer sans rien changer n'écrit rien et ne crée aucune pesée ; si tu remplaces une valeur déjà enregistrée, Spartiate te montre l'avant et l'après et te laisse refuser chaque remplacement.

## 0.17.0

**Sans migration** (la base reste en schéma 13) : cette version peut s'installer sur PC et iPhone à tout moment.

- **Nettoyage** : du code, des textes et des réglages hérités de l'ancien projet de tâches, qui ne servaient plus à rien dans Spartiate, ont été retirés ; rien ne change dans ce que tu vois ni dans tes données.

## 0.16.0

**Sans migration** (la base reste en schéma 13) : cette version peut s'installer sur PC et iPhone à tout moment ; installe pourtant les deux le même jour (un PC resté en 0.15.0 ne sait pas réimporter une archive contenant les nouvelles mesures).

- **Import des données de ta balance Renpho (I6-04)**, via Santé et l'app Raccourcis : dix fichiers de plus dans `iCloud Drive › Spartiate › sante` (poids, masse grasse, masse maigre, tour de taille, taille, énergie, protéines, glucides, lipides, fibres), lus par Spartiate comme ceux de la récupération (à l'ouverture, au retour au premier plan, « Importer maintenant »). Le guide `docs/guide-raccourcis-sante.md` (partie C) décrit les dix blocs du raccourci. Plus › Apple Santé › « Corps et nutrition depuis Raccourcis » dit, par fichier, les lignes lues, ajoutées, mises à jour et refusées (avec la raison), jamais une valeur.
- **Poids** : une pesée Santé par jour (la plus récente) ; ta saisie manuelle n'est jamais remplacée. **Composition et mensurations** : masse grasse, masse maigre, tour de taille et taille apparaissent dans Progrès › Corps (« Importé de Santé (Renpho) », lecture seule) ; tes mensurations saisies ne sont jamais touchées.
- **Nutrition « les deux selon les jours »** : si tu as saisi un repas dans le journal pour un jour, ton journal fait foi et rien n'est importé pour ce jour. Sinon, une seule ligne « Renpho — total du jour » porte les totaux, mise à jour à chaque import ; elle est remplacée dès que tu saisis un repas ce jour-là. Ce qui est supprimé par toi ne revient pas.
- **Valeurs hors limites** (poids, masse grasse, taille, tour de taille, énergie, macros) : rejetées et comptées. Rien n'est envoyé à un service tiers ; aucune valeur dans les journaux techniques.
- À constater sur iPhone : les types Santé et les unités exposés par Raccourcis (H-28 à H-31).

## 0.15.0

**Sans migration** (la base reste en schéma 13) : cette version peut s'installer sur PC et iPhone à tout moment.

- **Onboarding en 8 écrans (I3-07)**, sur PC et iPhone : Toi (sexe, année de naissance, taille, poids, niveau d'activité), Objectif (muscle, force, recomposition, perte de gras, maintien, et rythme en % du poids par semaine, de −1 % à +0,5 %), Expérience, Disponibilité (séances par semaine, durée, jours), Matériel, Priorités (silhouettes avant et arrière : 2 muscles à prioriser, 4 à éviter, mouvements douloureux), Split proposé selon ta fréquence, Résultat (première séance et cibles du jour). Chaque question est ignorable, le brouillon est enregistré à chaque changement.
- **Dépense de départ** : estimation Mifflin-St Jeor selon ton sexe, ton âge, ta taille, ton poids et ton niveau d'activité déclaré, présentée comme un point de départ recalculé après 2 semaines de données ; tu peux la modifier ou rétablir l'estimation.
- **Quand il s'ouvre** : au premier lancement sur une base vide seulement. Une installation qui contient déjà des données ne le voit jamais tout seul ; Plus › Profil et poids › « Revoir mes réglages » le rouvre, prérempli.
- **Ta routine n'est jamais remplacée** : le programme proposé s'ajoute comme une nouvelle routine, ou pas du tout si tu l'écartes.
- **Pas encore branchés** : les muscles prioritaires ou évités, les mouvements douloureux et la variété sont enregistrés mais ne pilotent pas encore la séance proposée (ticket Entraînement à venir).
- Retiré : l'ancien assistant de bienvenue hérité de CircleTasks (écrans, textes, réglage d'étape).

## 0.14.0

**Schéma 13 : mettre à jour le PC et l'iPhone le même jour, avant toute saisie.** La mise à jour ajoute deux colonnes (additif) aux séries d'une séance ; aucune donnée saisie n'est modifiée.

- **Circuits (I6-03)** : dans la séance active, « Grouper en circuit » relie deux exercices ou plus (superset, triset, circuit : un seul mécanisme) avec un nombre de tours, un repos entre exercices (nul = aucun minuteur) et un repos de fin de tour. Les séries s'enchaînent une à une (A1 B1 A2 B2…), l'exercice et le tour suivants sont dits en texte, « Défaire le groupe » garde les séries faites. La décote de position (D-87) ne s'applique pas entre exercices de muscles différents d'un même circuit. Les groupes ne sont pas encore proposés par les routines ni par la génération de séance.
- **Rejouer une séance** : depuis le Journal, « Rejouer cette séance » crée une nouvelle séance avec les mêmes exercices et les mêmes groupes ; les charges et les répétitions de la séance passée deviennent les cibles, rien n'est copié comme déjà fait.
- **Export complet** : Plus › Export et import › « Export complet (CSV et JSON) » : une archive zip avec un CSV par table (UTF-8 avec BOM, séparateur point-virgule, dates ISO, nombres à point décimal), le JSON complet et un fichier décrivant chaque colonne (docs/export-complet.md). Les photos de progression ne sont jamais exportées. L'archive complète est aussi une archive d'import valide.
- **Sauvegarde / synchro** : les groupes sont dans l'archive, la restauration et la synchro (publiés avec la séance close).

## 0.13.0

**Schéma 12 : mettre à jour le PC et l'iPhone le même jour, avant toute saisie.** La mise à jour ajoute trois tables (additif) ; aucune donnée saisie n'est modifiée.

- **Corps (I6-02)** : Progrès › Corps, sur PC et iPhone. **Mensurations** en centimètres (cou, épaules, poitrine, taille, hanches, bras, cuisses, mollets) : une mesure par jour et par zone, valeurs plausibles seulement, écart entre les deux dernières mesures, synchronisées entre les deux appareils.
- **Photos de progression** : copie réduite gardée sur l'appareil, jamais envoyée, ni synchronisée, ni exportée ; seule la date (la fiche) passe d'un appareil à l'autre, l'autre appareil dit « photo prise sur un autre appareil ». Deux photos côte à côte ; supprimer une photo efface le fichier et la fiche. La synchro iCloud des photos n'est pas faite (D-99).
- **Sauvegarde / export / synchro** : mensurations et fiches de photos sont dans l'archive (jamais les images), dans la restauration et dans la synchro.
- À constater sur iPhone : le sélecteur de photo (H-27).

## 0.12.0

**Schéma 11 : mettre à jour le PC et l'iPhone le même jour, avant toute saisie.** La mise à jour ajoute une table (additif) ; aucune donnée saisie n'est modifiée.

- **Journal de facteurs (I6-01)** : sur Aujourd'hui (PC et iPhone), cases à cocher le matin pour la journée de la veille (alcool, caféine après 16 h, repas tardif, stress, courbatures, maladie, voyage, entraînement tardif) ou « Rien de particulier » en un tap ; modifiable dans la journée, synchronisé entre les deux appareils, jamais envoyé à un tiers. Progrès › Récupération : après 30 jours renseignés et au moins 5 jours avec un facteur, l'écart moyen de Recovery du lendemain avec et sans ce facteur, dit comme une association observée, pas une cause.
- **Valeurs inhabituelles** : deux nuits de suite avec une HRV nettement sous ta base (au moins 2 σ) ou une fréquence cardiaque au repos nettement au-dessus : carte « repos conseillé » sur Aujourd'hui. Estimation, pas un avis médical ; aucune notification.
- **Sauvegarde / export / synchro** : le journal est dans l'archive, dans la restauration et dans la synchro (les deux appareils l'écrivent).

## 0.11.5

Correctifs (FIX-0115). **Pas de mise à jour de la base** (reste en version 10).

- **Onglets défilants** (Entraînement, Nutrition) : un fondu sur le bord signale les onglets cachés, à droite à l’ouverture puis à gauche une fois défilé ; l’onglet actif reste entièrement visible.
- **Plus › Apple Santé** : la ligne dit « via Raccourcis · dernier import HH:MM » au lieu de « non disponible ».
- **Sommeil** : événement de diagnostic dans le journal (compteurs de nuits retenues et écartées par raison ; aucun chiffre de santé).
- Test d’onglets de la CI rendu fiable (il mesurait un onglet pas encore affiché).

## 0.11.4

Correctif du sommeil et du dossier sante (constat du 11 nov.). **Pas de mise à jour de la base** (reste en version 10).

- **Sommeil** : les blocs « Au lit » de l’après-midi ne comptent plus ni comme du sommeil ni comme des nuits ; la dette et le besoin ne sont plus gonflés. Les résumés des 30 derniers jours sont recalculés une fois, à l’import suivant.
- **Dossier sante** : un dossier dont le nom a une espace ou un caractère invisible est lu ; si le nom est refusé, l’écran dit « illisible (nom du dossier) » et le journal en donne la raison en code.
- **Guide** : taper « sante » à la main, sans les suggestions du clavier.

## 0.11.3

Correctif de la lecture automatique du dossier sante (constat du 11 nov. sur l'iPhone). **Pas de mise à jour de la base** (reste en version 10) ; aucune donnée saisie n'est modifiée.

- **Dossier sante reconnu** : un dossier iCloud encore « dans le nuage » (présenté comme un fichier) est maintenant téléchargé puis lu ; les noms à espace ou caractère invisible sont acceptés. Un dossier pas encore téléchargé est dit « à télécharger », jamais « absent ». Cause exacte non prouvée sans l'appareil (docs/I5-05.md).
- **Diagnostic** : Plus › Logs décrit chaque entrée du dossier lié par des codes (dossier, nuage, égal à devices, égal à sante), sans aucun nom ; la taille d'un fichier lu par « Choisir les fichiers » est la vraie.
- **Journal exporté complet** : sur l'iPhone, l'export de Logs contient les événements de l'app et ceux de la synchro (ils étaient écrits dans deux dossiers différents).
- **Sommeil** : une nuit est le plus long épisode (segments séparés de moins de 60 min) qui se termine le jour du réveil ; les siestes ne comptent plus comme des nuits (dette, baseline, régularité, heure de lever).
- **Phrase d'état** : après un import réussi, « Non trouvé à la lecture du dossier de HH:MM » remplace « Fichier absent » au-dessus des comptes.

## 0.11.2

Correctif de l'import Raccourcis (constat du 10 nov. sur l'iPhone). **Pas de mise à jour de la base** (reste en version 10) ; aucune donnée saisie n'est modifiée.

- **Plus jamais de silence** : chaque appui sur « Importer maintenant » ou « Choisir les fichiers » affiche une phrase près du bouton (fichiers lus et lignes ajoutées, aucun fichier trouvé dans iCloud Drive › Spartiate › sante, dossier non lié, lecture déjà faite…) et laisse une trace dans Plus › Logs. « Importer maintenant » n'est jamais freiné par l'intervalle de 30 minutes.
- **Diagnostic du dossier sante** : Plus › Logs note, sans aucune valeur, si le dossier lié est atteint, si `sante` et `devices` y sont, et pour chaque fichier son état (absent, présent, à télécharger, illisible) et sa taille. La lecture retrouve aussi `sante` et les quatre fichiers sous une autre casse ou un accent (« Santé », « HRV.csv »).
- **Valeurs à nombreuses décimales** : le raccourci écrit des valeurs comme 33,7171717171717 ; elles sont lues (jusqu'à 15 décimales, point ou virgule). HRV et FC au repos sont arrondies au dixième, les pesées au centième.

## 0.11.1

Import automatique des fichiers Raccourcis et réglages de la récupération. **Pas de mise à jour de la base** (reste en version 10) ; aucune donnée saisie n'est modifiée.

- **Import automatique** : le raccourci « Spartiate — récupération » écrit désormais dans `iCloud Drive › Spartiate › sante` (**nouveau chemin : change le sous-chemin de l'action « Enregistrer le fichier »**, guide mis à jour). Spartiate lit ces quatre fichiers tout seul à l'ouverture et au retour au premier plan (au plus une fois toutes les 30 minutes) ; « Importer maintenant » relit le dossier ; « Choisir les fichiers » reste en secours. Lecture seule : la synchro ne regarde jamais ce dossier. À constater sur ton iPhone (H-26).
- **Exertion** : une séance lourde compte enfin. Échelle de la musculation de 20 : 6 t → 3,3 ; 12 t → 5,5 ; 20 t → 7,4 (choix prudent, révisable). La zone cible et le supplément de sommeil jouent à partir d'environ 12 t.
- **Journée rouge** : accepter le bandeau maintient les charges (aucune hausse, jamais de baisse automatique) ; ignorer garde la proposition normale.

## 0.11.0

Les écrans de la récupération. **Pas de mise à jour de la base** (reste en version 10) ; aucune donnée saisie n'est modifiée.

- **Aujourd'hui** : cadrans Recovery, Exertion et Sommeil (valeur, ou « en apprentissage J+x/14 », qualité, contributeurs, « estimation, pas un avis médical »), tuile Pas (iPhone). La carte « Arrive ensuite » disparaît. Même affichage sur le PC, à partir des résumés reçus.
- **Séance** : si ta Recovery est ≤ 33 au lancement, bandeau « Journée rouge : maintien des charges proposé » (Accepter ou Ignorer ; jamais imposé, la phrase de la proposition le dit). Récupération par muscle visible sur la séance proposée et la séance active.
- **Sommeil** : heure de coucher proposée (besoin de sommeil moins ton heure de lever habituelle). Notifications du coucher (30 min avant) et du matin (une par jour, texte sans chiffre), **désactivées par défaut**, iPhone seulement : Plus → Apple Santé.

## 0.10.0

**Schéma 10 : mettre à jour le PC et l'iPhone le même jour, avant toute saisie.** La mise à jour ajoute des tables (additif) ; aucune donnée saisie n'est modifiée.

- **Récupération (I5-01)** : l'iPhone importe les fichiers de l'app Raccourcis (variabilité cardiaque, fréquence cardiaque au repos, sommeil, pas), calcule la récupération (estimation, pas un avis médical) et publie des résumés quotidiens vers le PC. Plus → Apple Santé → Raccourcis : « Importer maintenant » (choix des fichiers), dernière date par type, lignes lues et refusées par raison, sans aucune valeur. Guide : un seul raccourci « Spartiate — récupération ». Les cadrans arrivent en 0.11.0.
- **Sauvegarde / export** : les résumés de récupération sont dans l'archive (les échantillons importés non) ; sur le PC, l'import ne les écrit pas.
- **Restauration** : référentiel des déclencheurs prouvé identique à une base migrée à chaque version.

## 0.9.4

**Pas de mise à jour de la base** (reste en version 9) ; aucune donnée saisie n'est modifiée.

- **Charges** : pour les exercices lestés (traction, dips, pompe lestés) la décote de position (2ᵉ exercice −7 %, 3ᵉ −12 %) se calcule sur la charge totale, poids de corps compris, comme le 1RM ; le lest affiché en est déduit. En traction assistée, l'assistance augmente. Sans pesée connue : comme avant.
- **Restauration** : un fichier de base dont le journal `-wal` voisin annonce une autre taille de page est refusé, avec un message en français. Réduit un risque connu du moteur de base embarqué (D-84, DEP-01) ; le moteur lui-même ne change pas.

## 0.9.3

Correctifs de la relecture du 9 novembre, et prise en compte du poids de ton corps. **Pas de mise à jour de la base** (reste en version 9) ; aucune donnée saisie n'est modifiée ni perdue.

- **Sauvegarde (Export)** : l'archive contient maintenant ta séance en cours et ses séries. À l'import, elle reste en cours et n'est publiée qu'à sa clôture ; si une autre séance est déjà en cours ici, la tienne est gardée et l'importée est close à sa dernière série validée.
- **« Remplacer »** avec une archive récente dont les tables sont vides vide bien ces tables ; une archive plus ancienne ne supprime toujours rien.
- **Cible nutritionnelle** : l'ordre de tes décisions est conservé dans l'archive ; la cible en vigueur est la même après export puis import, en remplacement comme en fusion.
- **Nutrition** : si une relecture échoue, les dernières valeurs restent affichées avec « peut-être périmées », un message et « Réessayer ».
- **Charges** : le 2ᵉ exercice d'un même muscle dans la séance est proposé 7 % plus bas (3ᵉ : 12 %), la phrase le dit ; une décote déjà comprise dans ta dernière séance n'est pas comptée deux fois.
- **Poids du corps** : pour les tractions et pompes lestées, le 1RM estimé et les écarts de charge comptent ton poids de corps (dernière tendance de poids) ; la charge saisie reste le lest. Sans pesée, comportement d'avant, avec une phrase qui le dit.
- **Recettes** : un ingrédient copié d'un aliment au nom très long est rogné à 120 caractères au lieu de bloquer l'enregistrement.
- **Pesées Raccourcis** : une pesée est rangée au jour local de l'appareil, pour le dédoublonnage comme pour l'enregistrement (deux pesées de jours différents ne sont plus fusionnées).

## 0.9.2

Onglets de l’Entraînement et de la Nutrition, et bibliothèque plus complète. **Pas de mise à jour de la base** (reste en version 9).

- **Onglets écrasés sur le PC** : sur Entraînement, les onglets Routines, Bibliothèque, Matériel, Journal et Cycle se réduisaient à une bande de quelques pixels quand l’écran était long (Bibliothèque). Ils gardent maintenant leur hauteur (44 px au moins), sur le PC comme sur l’iPhone.
- **Bibliothèque** : 46 exercices de plus (196 au total), dont l’extension triceps prise supination à la poulie ; la recherche sans accent et le filtre « Compatibles avec mon matériel » les prennent en compte. « Rowing T-bar » et « Barre au front à la barre EZ » retrouvent les exercices existants par leur nom anglais.

## 0.9.1

Correctifs du moteur, avant ta première séance réelle. **Pas de mise à jour de la base** (reste en version 9).

- **Fatigue** : après avoir choisi « −2 reps », la séance suivante n’est plus comparée à celle d’avant la décote ; la progression reprend normalement.
- **Reprise après inactivité** : la phrase annonce l’écart réel (« −2 kg (−10 %) »), jamais un « −1 % » pour un passage de 20 à 18 kg ; une décote de moins d’un demi-cran de matériel donne « Charge maintenue ».
- **Recalibrage « Facile »** : plus de « +0 kg » ni de 1RM relevé quand la charge ne bouge pas.
- **Cycle** : le RIR de la semaine, affiché sur la séance proposée, est enregistré avec elle ; le deload du cycle ne s’active que sur une séance issue de la routine du cycle (ni séance libre, ni autre routine).
- Une décision de progression illisible est ignorée (et journalisée) au lieu de faire échouer l’écran de séance.
- **Dépense mesurée** : sans pesée récente (moins de 7 jours) aux deux bouts de la fenêtre, elle n’est plus calculée : retour à la formule déclarée et « Pèse-toi pour que la dépense mesurée reprenne ». Une cible acceptée au check-in s’applique même après une cible fixée à la main plus tôt dans la semaine (départage par horloge de synchro). Réglages par défaut proposés (D-82), révisables.

## 0.9.0

**Schéma 9 : mets à jour le PC et l’iPhone le même jour, avant toute saisie.** Un appareil resté en 0.8.x garde de côté les recettes et les déclarations reçues (rien n’est perdu, tout revient après sa mise à jour), lit la prise d’une recette mais ne peut ni la modifier ni la copier, seulement la supprimer. PC : bannière de mise à jour dans l’app ; iPhone : SideStore.

- **Journée complète déclarée** (Nutrition → Journal) : pour le jour affiché, « Non déclarée » (l’app déduit : au moins 3 prises sur 8 h), « Complète » ou « Incomplète ». Ta déclaration prime sur la déduction ; le Dashboard, la couverture, la dépense mesurée et le check-in l’utilisent. Un jour sans prise reste « inconnu », jamais zéro, même déclaré complet. Elle passe d’un appareil à l’autre ; en cas de désaccord, la dernière écriture gagne.
- **Recettes** (Nutrition → Recettes) : un nom, des ingrédients (tes fiches, Ciqual ou Open Food Facts, en grammes), un poids cuit facultatif et un nombre de portions. Un nutriment inconnu dans un ingrédient rend le total de ce nutriment inconnu (« — »), jamais une somme partielle. Ajout au journal par portions ou par grammes ; la prise garde un instantané : modifier la recette ensuite ne change pas le passé. Suppression avec confirmation. Les recettes apparaissent dans la recherche, avec le badge « Recette ». Elles passent d’un appareil à l’autre.
- Archive d’export : les nouvelles tables y entrent ; une archive plus ancienne s’importe sans rien supprimer de ce côté. Réglages par défaut proposés cette nuit (D-80, D-81), révisables.

## 0.8.1

- **Favoris** (Nutrition → Rechercher un aliment) : une étoile sur la fiche d’un aliment (Ciqual, Open Food Facts ou perso) l’ajoute aux favoris, qui s’affichent en tête de la recherche, avant les récents. **Les favoris restent sur l’appareil où tu les as posés** (ni synchro, ni export) : réglage par défaut proposé cette nuit (D-79), révisable. Un favori dont l’aliment n’existe plus disparaît sans message.
- **Restauration d’une sauvegarde** : correctif de fond. Les déclencheurs qui alimentent la synchro (repas, séances, cycle…) sont recréés après une restauration ; sans eux, ce que tu saisissais ensuite ne partait pas vers l’autre appareil.
- Ménage : règle du premier check-in déplacée dans le domaine, mesure de démarrage conservée par la CI. Pas de mise à jour de la base (reste en version 8).

## 0.8.0

- **Open Food Facts et scan de code-barres** (Nutrition → Journal → Rechercher un aliment). **Scanner** (iPhone) lit EAN-13, EAN-8 et UPC ; un champ **Code-barres** permet de saisir le code à la main (PC et iPhone). **Chercher en ligne** interroge Open Food Facts, seulement quand tu appuies dessus (jamais à la frappe).
- Ce qui part sur le réseau : seulement le code-barres ou le texte cherché, en HTTPS, sans aucun identifiant ni donnée personnelle. Recherche en ligne limitée à 10 par minute. Une fiche choisie est gardée 90 jours dans l’appareil : le même scan se relit sans réseau.
- Cas dégradés en français : hors ligne ou délai dépassé (la recherche Ciqual reste là), produit inconnu (fiche perso pré-remplie avec le code), fiche incomplète (valeurs manquantes inconnues, jamais 0), refus de la caméra (chemin Réglages). Chaque fiche issue d’Open Food Facts porte la mention « Open Food Facts » (licence ODbL, voir docs/licences.md).
- Pas encore : recettes, favoris, photo de repas (IA). Réglages par défaut proposés cette nuit (D-77, D-78), révisables. **Pas de mise à jour de la base** (reste en version 8).

## 0.7.1

Correctifs de mise en page et de cohérence, vus sur l’iPhone en 0.7.0. Pas de mise à jour de la base.

- **Nutrition, fiche d’ajout d’un aliment** : plus aucun débordement à droite (Quantité et Heure se partagent la largeur de la carte), marge intérieure comme les autres cartes ; le bas de la fiche (« Choisir un autre aliment », « Annuler ») reste atteignable au-dessus de la barre d’onglets et du clavier.
- **Cartes sans marge** : « Séance » et « Nutrition » d’Aujourd’hui et « Séance » d’Entraînement ont la marge intérieure de la carte « Poids » (une seule cause corrigée).
- **Onglets** d’Entraînement (Routines, Bibliothèque, Matériel, Journal, Cycle) et de Nutrition : une seule ligne, qui défile si besoin ; l’onglet actif reste visible.
- **Bibliothèque** : filtres compacts les uns sous les autres, la liste se voit sans défiler.
- **Poids de tendance** : une seule règle pour Aujourd’hui et le Dashboard. Tant que la tendance apprend (moins de 14 pesées), le Dashboard montre la dernière pesée et « en apprentissage », pas un chiffre de tendance.
- **Graphique de tendance** : avec peu de données, l’axe couvre au moins 7 jours finissant aujourd’hui ; l’échelle englobe toutes les pesées avec une marge.
- **Check-in** : avant la première donnée saisie, l’écran dit « Premier check-in : lundi 9 novembre » avec ce qu’il faut d’ici là, au lieu d’un check-in suspendu sur une semaine vide. La règle de décision ne change pas.
- **Dates** : « 1er novembre » au lieu de « 1 novembre », partout.
- **Aujourd’hui, « Arrive ensuite »** : ne garde que la Récupération (Séance et Nutrition sont livrées).

## 0.7.0

- **Nutrition** (nouvel onglet) : Journal du jour (couverture et incertitude sans faux zéro, provenance de chaque aliment, ajout, correction, suppression avec confirmation), recherche locale (récents, tes fiches, table Ciqual ; grammes ou portions), Ajout rapide de macros, tableau de bord (tendance du poids, balance sur 7 jours, dépense, confiance), Stratégie et cibles, et check-in hebdomadaire (accepter, personnaliser ou refuser, relançable ; jamais sous 1 200 kcal sans ta confirmation, jamais sous 800). Sur Aujourd’hui, une carte montre les cibles restantes.
- Pas encore : scan de code-barres, Open Food Facts, recettes, favoris, photo de repas (IA) — rien n’est envoyé nulle part. Réglages par défaut proposés cette nuit (D-74, D-76), révisables : activité déclarée puis dépense mesurée après 28 jours, jours hauts / bas désactivés.
- Pas de mise à jour de la base (reste en version 8).

## 0.6.0

- Nutrition, en coulisse (I4) : l’app sait maintenant calculer tendance de poids, dépense et cibles (activité déclarée sédentaire / légère / modérée / active, dépense mesurée après 28 jours de données), et garde en mémoire le catalogue d’aliments (table Ciqual de l’Anses, 3 484 aliments, chargée à la demande), le journal des repas et les cibles. **Rien n’est encore affiché** : l’écran Nutrition arrive ensuite. Réglages par défaut proposés cette nuit (D-74), révisables : jours hauts / bas désactivés.
- Mise à jour de la base (version 8) : quatre tables ajoutées, qui passent d’un appareil à l’autre. **Mets à jour le PC et l’iPhone le même jour** : un appareil resté en 0.5.0 garde de côté ce qui vient de la 0.6.0 (rien n’est perdu), mais refuse une sauvegarde ou un export fait en 0.6.0. PC : bannière de mise à jour dans l’app ; iPhone : SideStore.

## 0.5.0

- **Cycle** (Entraînement → section Cycle) : un mésocycle de 5 semaines par défaut (4 à 7 au choix), dernière semaine en deload ; l’option « illimité » enchaîne des blocs de 5 semaines avec un deload à la fin de chaque bloc. Séries −1 / 0 / 0 / +1 et RIR 3 / 2 / 1 / 1 sur les semaines de travail : jamais de RIR 0. « Proposer une séance » suit la semaine du cycle ; en semaine de deload, l’option « Deload » est cochée d’office dans la proposition (tu peux la décocher).
- Deload anticipé : l’app peut te le proposer, jamais l’imposer. **Pause** : le cycle se fige et se décale d’autant, sans jours manqués ni notifications ; après plus de 21 jours d’arrêt, une semaine allégée est proposée à la reprise. Bilan de fin de cycle : répéter, régénérer, changer ou terminer.
- Ce sont des réglages par défaut (D-73), révisables : dis-moi ce que tu veux changer.
- **Mise à jour de la base (version 7)** : une table de cycle est ajoutée et passe d’un appareil à l’autre. **Mets à jour le PC et l’iPhone le même jour** : un appareil resté en 0.4.0 garde de côté le cycle reçu (rien n’est perdu, tout revient après sa mise à jour), mais refuse une sauvegarde ou un export fait en 0.5.0. PC : bannière de mise à jour dans l’app ; iPhone : SideStore.

## 0.4.0

- **Séance proposée** (Entraînement → Nouvelle séance → Séance proposée) : l’app compose une séance à partir de ta routine, avec trois modes. **Guidé** : l’app propose tout ; **Libre** : tu choisis les exercices, elle propose les charges (rien n’est remplacé sans toi, un remplaçant est seulement suggéré) ; **Maison** : comme Guidé, limité au matériel maison. Tu peux régler le temps disponible (« J’ai 35 min »), les priorités et les douleurs ; le matériel et les douleurs sont toujours respectés, un mouvement sans remplaçant compatible est simplement omis.
- Rien n’est écrit avant « Commencer cette séance », et ta routine n’est jamais modifiée. Le style (droites, pyramide, inversée) est une consigne d’ordre, non enregistrée. Ce sont des réglages par défaut proposés cette nuit (D-73) : ils sont révisables, dis-moi ce que tu veux changer. Pas de mise à jour de la base.

## 0.3.4

- Séance : **échauffement**. Sous la proposition d’un exercice, quand tu l’acceptes ou la modifies, l’app ajoute une rampe de séries d’échauffement légères (40 % × 8, 60 % × 5, 80 % × 2 de la charge de travail), calées sur les charges que ton matériel permet vraiment (paire d’haltères de 9 kg comprise). Une rampe par groupe de mouvement, sur le premier exercice composé ; rien n’est ajouté après un refus, pour un exercice « à saisir », ou si tu as déjà commencé l’exercice. Une rampe ne passe jamais avant une série que tu as déjà validée. Pas de mise à jour de la base.

## 0.3.3

- Séance : la phrase de la Proposition te prévient quand les charges reposent sur du matériel marqué « à vérifier » dans ton profil (barre EZ, machine…), et quand ta dernière séance, avec moins de la moitié des séries faites, n’est pas prise en compte. La proposition elle-même ne change pas.
- Profil de matériel Fitness Park copié avant la 0.3.0 : la paire d’haltères de 9 kg est de nouveau proposée, sans rien modifier dans ton profil. Pas de mise à jour de la base.

## 0.3.2

- Correctifs du moteur après relecture à froid : une charge très au-dessus de ton historique (faute de frappe possible) n’est jamais augmentée tant qu’une seconde séance ne la confirme pas, et la phrase te demande de vérifier ta saisie ; la charge de référence est celle de la majorité de tes séries, plus un seul top set ; au haut de la fourchette, un « Facile » ne remplace plus le cran de matériel.
- **Apple Santé, pesées via Raccourcis** (Plus → Apple Santé → Importer) : tu importes le fichier écrit par le raccourci « Spartiate — poids » (guide : docs/guide-raccourcis-sante.md). Une pesée par jour, la plus récente ; une pesée que tu as supprimée ne revient pas à l’import suivant ; ta saisie manuelle du jour est conservée. Le format réel du fichier reste à confirmer sur ton iPhone (hypothèse H-21).
- PC : les erreurs de fichier iCloud verrouillé qui restaient muettes dans le journal portent maintenant leur cause (fichier utilisé, accès refusé, suppression en attente, autre), sans chemin ni contenu.
- Séance : la **Proposition** tient compte de ta forme du moment, toujours pour maintenir ou alléger, jamais pour ajouter. Une phrase dit pourquoi, et les autres signaux s’affichent en texte juste en dessous.
- **Fatigue** : si tu as fait plus de 20 % de répétitions en moins qu’à la dernière séance à la même charge (20 % pile ne compte pas), la proposition garde ta charge et tes répétitions, sans hausse. Deux **choix facultatifs** s’affichent : « −5 % de charge » ou « 2 répétitions de moins par série ». Aucun n’est appliqué tout seul : « Choisir » remplit les séries à faire, « Accepter » garde la proposition, « Refuser » ne remplit rien.
- **3 séances sans progrès** : trois pistes facultatives : essayer une variante de l’exercice, changer de plage de répétitions dans la routine, ou un mini-deload à −10 % (le seul des trois qu’on peut choisir d’un geste).
- **Pause** : à partir de 3 semaines sans travailler l’exercice, la charge baisse de 1 % par semaine au-delà de 2 semaines, jusqu’à −10 % au plus. Une séance manquée n’est pas comptée comme un recul. Pour l’instant la pause se mesure sur l’exercice lui-même, pas encore sur le muscle travaillé par d’autres exercices.
- **Deload pour cette séance** (bouton facultatif sous la proposition) : moitié des séries arrondie en dessous (au moins une), charge × 0,8, au moins 4 répétitions en réserve. Une fois retenue, la séance reste dans ton historique, mais ne compte pas pour les propositions suivantes.
- Récupération (Recovery, sommeil, FC de repos) : le moteur sait la prendre en compte (−5 % de charge et une série de moins sur un exercice d’isolation si elle est basse), mais rien ne l’alimente encore. Elle arrivera avec Apple Santé (I5) ; d’ici là, aucune valeur n’est inventée.
- Ta saisie l’emporte toujours, et chaque choix est enregistré avec la séance (accepté, modifié, choix facultatif ou refus). Pas de mise à jour de la base ; mets quand même à jour le PC et l’iPhone le même jour : un appareil resté en 0.3.1 compterait une séance de deload comme une séance normale. PC : bannière de mise à jour dans l’app ; iPhone : SideStore.

## 0.3.1

- Séance : chaque exercice affiche maintenant une **Proposition** — charge et répétitions pour chaque série (ex. « 62,5 kg × 8 · 8 · 8 »), une phrase qui dit pourquoi (ex. « +2,5 kg : 3 × 10 atteint la dernière fois. ») et la confiance (« Confiance 50 % (moyenne) »). Un exercice jamais fait affiche « À saisir » : aucune charge n’est inventée. Les exercices au poids du corps ou chronométrés n’ont pas de proposition.
- Rien n’est rempli sans toi : **Accepter** remplit les séries à faire encore vides (tu peux encore les changer avant de valider), **Modifier** te laisse saisir ta charge et tes répétitions (Entrée pour enregistrer, Échap pour annuler), **Refuser** ne remplit rien. Ton choix est enregistré (accepté, modifié ou refusé) et part sur l’autre appareil avec la séance terminée ; une séance abandonnée n’en garde rien, et la séance suivante repart de ce que tu as réellement fait.
- Sous la proposition, **Ressenti de l’exercice** : Facile, Juste ou Dur (facultatif ; un second appui efface). « Dur » empêche la hausse de charge à la séance suivante ; « Facile » avec une confiance sous 60 % recale l’estimation de +5 % quand tu termines la séance (au plus une fois par mois et par exercice ; une séance abandonnée ne compte pas).
- Synchro : tes ressentis, tes choix et le suivi par exercice passent maintenant d’un appareil à l’autre, avec les séances terminées. Export et import les incluent ; un export fait en 0.3.0 reste importable.
- Mise à jour de la base (version 6). **Mets à jour le PC et l’iPhone le même jour** : un appareil resté en 0.3.0 garde de côté ce qui vient de la 0.3.1 (rien n’est perdu, tout revient après sa mise à jour), mais refuse une sauvegarde ou un export fait en 0.3.1. PC : bannière de mise à jour dans l’app ; iPhone : SideStore.

## 0.3.0

- Moteur de charges (I2), en coulisse : l’app sait maintenant calculer la prochaine charge et les prochaines répétitions de chaque exercice à partir de tes séances terminées, mais ne l’affiche pas encore (ce sera la 0.3.1). Rien ne change à l’écran.
- Règles validées le 7 nov. : jamais de charge inventée (un exercice jamais fait reste « à saisir ») ; une répétition de plus sur une seule série tant que le haut de la plage n’est pas atteint partout (8-7-6 → 8-8-6 → 8-8-7 → 8-8-8), puis un cran de matériel ; hausse plafonnée à +10 % ; arrondi à la charge disponible juste en dessous, avec une répétition de plus si l’écart dépasse 3 % ; « Dur » bloque la hausse ; ta valeur l’emporte toujours. Les arrondis suivent ton profil de matériel (par défaut Fitness Park).
- Mise à jour de la base (version 5) : deux tables vides ajoutées pour le suivi par exercice et tes choix (accepté ou modifié). Elles restent sur l’appareil pour l’instant ; leur synchro arrive avec l’affichage.
- Mise à jour : mets à jour le PC et l’iPhone le même jour. Une app restée en 0.2.x affiche « version plus récente » et refuse une sauvegarde ou un export fait en 0.3.0, même si rien n’y est illisible pour elle.

## 0.2.4

- Journal technique plus parlant : la synchro note ce qui se passe (lignes reçues et appareil d’origine, enregistrements publiés, fichiers que l’iCloud n’a pas encore téléchargés), seulement quand il se passe quelque chose. Les échecs disent l’étape où ils sont survenus ; sur PC, une erreur de fichier dit si le fichier est verrouillé, refusé ou en cours de suppression. Les erreurs imprévues de l’app sont notées aussi. Aucun titre, aucune note, aucune valeur : des codes, des compteurs et des noms de tables.
- Plus → Logs → Exporter : le fichier commence par un bilan (version, appareils connus et leur dernière synchro, entrées en attente d’envoi, lignes mises de côté, conflits, nombre de lignes par table). Le fichier garde jusqu’à 2 000 entrées au lieu de 500.
- Synchro plus réactive : quand un fichier d’iCloud n’est pas encore là, un nouveau passage a lieu 10 secondes plus tard (trois fois au plus), au lieu d’attendre. Le Journal d’entraînement du PC se relit dès qu’une séance arrive, même s’il est déjà ouvert.
- Séance : si tu fermes l’app pendant le résumé de fin, « Mettre à jour la routine ? » t’est reproposée à la réouverture.

## 0.2.3

- Export / import : l’archive contient maintenant tes routines, tes exercices personnalisés, tes profils de matériel et tes séances terminées avec leurs séries, en plus du profil et des pesées. Une séance en cours n’est jamais exportée. « Remplacer » ne supprime tes séances que si l’archive contient des données d’entraînement (une archive d’avant la 0.2.3 n’en supprime aucune).
- Routines : « Enregistrer la routine » revient à la liste avec une confirmation courte.
- Séance : types de série renommés (« Normale » par défaut, Échauffement, Dégressive, Partielle), avec une aide d’une ligne ; un repos nul n’affiche plus « repos 0 s ».
- Notifications : la fin du repos et le minuteur de test ont chacun leur notification (lancer l’un n’annule plus l’autre).
- PC : la ligne « Tester le minuteur » ne parle plus de Live Activity ni de Dynamic Island.

## 0.2.2

- Séance : « Terminer la séance » clôt la séance en une seule opération (rien n’est écrit à moitié), arrête le repos et la Live Activity, puis affiche le résumé de fin : durée, séries validées, volume (séries dégressives, partielles et chronométrées exclues du tonnage) et records. « Mettre à jour la routine ? » propose « Oui » ou « Cette fois seulement » quand la séance diffère de la routine ; la routine n’est modifiée qu’après « Oui ».
- Journal : nouvelle section « Journal » dans l’onglet Entraînement (et depuis la carte Séance d’Aujourd’hui) : liste des séances terminées, détail par exercice (un exercice supprimé garde son nom), correction d’une série (charge, répétitions, durée, RIR, type, repérée « corrigée »), suppression d’une séance avec confirmation. La copie d’une séance passée lit ce journal.
- Synchronisation : une séance terminée part sur l’autre appareil avec toutes ses séries, d’un seul bloc ; une séance en cours n’est jamais envoyée, ni dans les journaux, ni dans les instantanés. Corrections et suppressions se synchronisent. Migration 0004 ; une séance est limitée à 200 séries ; les séances abandonnées depuis plus de 30 jours sont effacées de l’appareil sans rien envoyer.
- Mise à jour : mets à jour le PC et l’iPhone le même jour, et ne fais ni réinitialisation ni « Appliquer partout » depuis un appareil resté en 0.2.1 ou avant.

## 0.2.1

- Séance active : démarre une séance vide, depuis un jour de routine ou en copiant une séance passée (carte « Séance » dans Aujourd’hui et dans l’onglet Entraînement). Chaque série validée est enregistrée tout de suite ; la séance se reprend à l’identique après verrouillage, fermeture forcée ou redémarrage. Ajout, retrait et annulation de séries, échauffement (jamais compté comme série de travail), exercices chronométrés, abandon avec confirmation. La clôture et le journal arrivent avec la 0.2.2.
- Minuteur de repos : il démarre seul à la validation d’une série de travail, durée réglable (« Repos par défaut »), boutons « +30 s » et « Passer ». Le temps restant est toujours recalculé depuis la date de fin enregistrée. Sur iPhone : Live Activity « Repos » (sinon minuteur dans l’app avec une phrase qui explique pourquoi) et notification « Repos terminé » sans doublon ; sur PC : minuteur dans l’app seulement.
- Live Activity : texte clair sur le fond de la charte (plus de texte noir illisible sur l’écran verrouillé), heure de fin toujours lisible, état final « Terminé » et fin programmée de l’activité ; à constater sur l’iPhone.
- Données : migration 0003 (séances et séries, locales tant qu’elles ne sont pas closes : rien n’est publié par la synchro).

## 0.2.0

- Entraînement : l’onglet Entraînement s’ouvre sur trois sections, Routines, Bibliothèque et Matériel (chargées à la demande, le démarrage de l’app ne grossit pas).
- Bibliothèque : 150 exercices (recherche en français ou par alias anglais, filtre par groupe musculaire, bascule « compatibles avec mon matériel », fiche avec muscles, matériel, consignes, repos et alternatives, sans image) et exercices personnalisés (création, modification, suppression ; un exercice supprimé reste affiché par son nom dans les routines et l’historique).
- Matériel : profil « Fitness Park » utilisé par défaut, trois autres profils de départ, duplication d’un profil pour le modifier ; le profil actif reste propre à l’appareil.
- Routines : les 4 programmes de départ (Haut / Bas 4 j, Full Body 3 j, PPL 6 j, Maison haltères 3 j) s’ajoutent en une fois et se modifient (jours, exercices, séries, plages de répétitions, repos, RIR, ordre) ; un exercice incompatible avec le matériel actif est signalé sans bloquer.
- Données : migration 0002 (exercices personnalisés, profils de matériel, routines) ; ces tables se synchronisent entre le PC et l’iPhone, les exercices embarqués restent hors de la base. Les sauvegardes du PC acceptent le schéma 2. Le contenu des exercices et des programmes est à relire par Ali (docs/i1-01-contenu-a-relire.md).
- Mise à jour : mets à jour le PC et l’iPhone le même jour, sans restauration ni nouvel appairage entre les deux.

## 0.1.6

- Apple Santé : quand l’entitlement manque (compte Apple gratuit), la phrase « Spartiate lit ton poids et tes pas… » ne s’affiche plus, l’état est gardé à la réouverture de l’écran, et la ligne d’Apple Santé dans Plus dit « non disponible » au lieu de « lecture seule ».
- Textes : « Repartir de zéro » dit « Tes données ne sont pas supprimées ». Les restes de l’ancien projet (tâches, rappels, routines…) sont retirés des textes affichés, et un test les interdit dans les catalogues des écrans livrés.
- Live Activity : à l’échéance, l’activité n’est plus figée à 0:00 si l’app est fermée : le widget affiche lui-même « Terminé » (date de fin = péremption) et l’activité est fermée dès l’ouverture de l’app, sans activité orpheline.
- Minuteur de test : la notification de fin sonne à la seconde de l’échéance (arrondie à la seconde supérieure, jamais jusqu’à 59 s plus tôt), avec le même identifiant à la reprise.
- Documentation : preuves d’Ali du 2026-11-06 reportées dans la matrice des capacités, dossier go / no-go d’I0 (docs/gate-i0.md), mémoire de reprise réécrite.

## 0.1.5

- Live Activity (SPA-007, H-4) : un compteur de test de 60 s dans Plus › À propos (« Tester le minuteur (60 s) »). Sur iPhone il s’affiche sur l’écran verrouillé et dans la Dynamic Island (extension WidgetKit SpartiateLiveActivity, décompte avancé par le système, aucun push, aucun App Group, aucun mode d’arrière-plan, aucun nouvel entitlement). Si la Live Activity est indisponible, le minuteur reste dans l’app avec une notification à l’échéance et une phrase qui explique pourquoi.
- Le temps restant est toujours recalculé depuis la date de fin enregistrée (jamais depuis un compteur), la notification n’est jamais en double après une reprise, « Arrêter » ferme l’activité sans la laisser orpheline. Notifications refusées : l’app le dit et ne promet rien. Sur PC : minuteur dans l’app seulement.
- Build iPhone : l’extension est ajoutée au projet généré (script idempotent), signée avant l’app, et l’IPA finale est contrôlée (extension présente, deux signatures strictes, plist de l’extension). H-4 reste à prouver sur l’iPhone.
- Projet : la chaîne de livraison (fusion, tags, publication) est confiée à Claude Code (D-70).

## 0.1.4

- iPhone : toucher un champ (Poids, Taille…) ne zoome plus la page. Le texte des champs de saisie fait au moins 16 px sur iOS ; le zoom de l’utilisateur reste libre.
- Synchronisation : Profil et poids et Aujourd’hui se rechargent tout seuls quand la synchro applique des données reçues de l’autre appareil, sans changer d’onglet ; un champ que tu es en train de modifier n’est pas écrasé.
- Journal des conflits : « Profil : expérience », « Pesée du 5 nov. », valeurs traduites (« Intermédiaire », « Perte de poids », « Homme »…), nombres au format français avec leur unité (« 82,25 kg », « 178 cm »). Plus aucune clé technique ni mot anglais.
- Synchronisation : « PC : Jamais lu » à tort sur l’iPhone corrigé. Après une reprise depuis un instantané ou un changement d’époque, la dernière modification lue ne dépendait que du dernier enregistrement de journal lu, donc restait vide tant que l’autre appareil n’avait rien écrit de nouveau ; un curseur arrivé à la tête annoncée de l’autre appareil vaut désormais lecture jusqu’à cette tête.
- Synchronisation : les copies de conflit créées par iCloud (« state 2.spx ») sont ignorées à la lecture, jamais supprimées, et signalées une seule fois dans le journal technique. Une seule synchro tourne à la fois sur chaque appareil (minuteur, retour au premier plan, bouton, écriture différée), vérifié par un test.
- Apple Santé : quand Santé répond « Missing com.apple.developer.healthkit entitlement » (app installée par SideStore avec un compte Apple gratuit), l’écran dit que Santé n’est pas accessible dans ce cas et que l’import passera par l’app Raccourcis dans une prochaine version ; « Autoriser l’accès » est masqué, « Détail technique » est conservé. Accès direct HealthKit BLOCKED dans la matrice des capacités (D-69).
- Profil et poids : l’aide « en centimètres, ex. 178 » sous Taille est supprimée, le libellé « Taille (cm) » suffit.
- iPhone : l’icône de l’app est celle de Spartiate et non l’icône Tauri par défaut. Le build copie src-tauri/icons/ios dans l’AppIcon du projet généré (échec si une taille manque) et contrôle sur l’IPA finale, par hash, que l’icône Spartiate y est.

## 0.1.3

- Diagnostic d’Apple Santé : quand la demande d’accès échoue, l’erreur native (domaine, code, description) n’est plus perdue. Elle s’affiche sous « Détail technique » (repliable) avec la présence du texte d’usage Santé dans l’Info.plist et la disponibilité de Santé, et s’écrit dans le journal technique pour être partagée. Aucune donnée de santé n’y figure.
- iPhone : la flèche de retour et le haut du contenu ne chevauchent plus la barre d’état (marge du haut comptée une seule fois : le plus grand de la zone de sécurité et d’un plancher de 59 px).
- iPhone : les cartes de Profil et poids ne dépassent plus le bord droit (marge de 20 px à gauche et à droite, aucune largeur ne dépasse la colonne) ; vérifié par la géométrie à 440 × 956 en CI.
- Synchronisation : une pesée ou un profil enregistré arrive sur l’autre appareil en moins de 60 s. Cycle 3 s après une écriture locale (regroupées), toutes les 25 s tant que l’app est visible au premier plan, et au retour au premier plan ; toujours rien en arrière-plan.

## 0.1.2

- Écrans I0 alignés sur les planches : Aujourd’hui, Profil et poids, Plus (cartes, groupes, contraste).
- Apple Santé en lecture seule (iPhone) : ligne dans Plus, demande d’accès, poids et pas du jour avec leur source, états vide, refusé et indisponible distincts ; « Utiliser cette pesée » enregistre la pesée sans écraser la saisie manuelle. Aucune écriture dans Santé.
- Corrections constatées sur l’iPhone : entrée « Verrouillage Face ID » masquée (D-37), grand espace au-dessus des titres supprimé (marge de l’encoche comptée une seule fois), alerte des notifications en jaune d’avertissement.
- Tous les textes de l’app tutoient.

## 0.1.1

- Correctif de démarrage iPhone : écran « Démarrage bloqué : <étape> » avec « Réessayer » et « Partager le journal » au-delà de 8 secondes sur une étape ; étapes de démarrage chronométrées au journal technique.
- Les sections sans écran le disent au lieu d’une zone blanche ; onglets inactifs lisibles sur la barre.
- Journal technique visible dans l’app Fichiers de l’iPhone (Documents/Journal).

## 0.1.0

- Première version de Spartiate pour Windows : identité `fr.spartiate.app`, dépôt de versions `spartiate-releases` (D-58).
- Base neuve (schéma 1) ; profil et poids synchronisés entre appareils.
- Mises à jour signées : l'app vérifie `latest.json` et propose la bannière « Installer et redémarrer ».
