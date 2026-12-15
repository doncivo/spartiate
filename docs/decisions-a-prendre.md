# Décisions à prendre par Ali

Questions fermées ouvertes pendant les lots 0.29.2 et suivants (prompt du 24/11, docs/LOT-0.29.2.md) et lignes « à trancher par Ali »
du registre (docs/backlog.md) restées sans réponse au 24/11. Chaque question : 2 à 4 options, une recommandation, les conséquences.
Le lot continue sans la réponse : le comportement actuel reste en place tant qu'une option n'est pas choisie. Réponse attendue sous la
forme « Q-n : option ». Une question tranchée devient une D- dans docs/decisions.md et sort de ce fichier.


Q-60 et Q-61 tranchées par Ali le 08/12 : D-1032 (seuil de « Alléger la séance » = 33 ; Progrès s'ouvre sur Séances) ; Q-62 tranchée par Ali le 08/12 : A (0.32.1 = correctif de synchro BL-218, 0.32.2 = refonte, planning validé, D-1034) ; Q-1 à Q-10 tranchées par Ali le 24/11 : D-496 à D-505 ; Q-32 à Q-39 tranchées le 26/11 : D-647 à D-654 ; Q-11 à Q-31 et Q-40 tranchées le 26/11 : D-657 à D-678 (docs/decisions.md ; D-655 et D-656 sont prises par TECH-0298). Q-42 tranchée le 26/11 : D-744 ; Q-43 à Q-49 (plan docs/plan-fait-en-partie.md) tranchées le 28/11 : D-808 à D-815 ; Q-41 tranchée le 26/11 : D-745 (PROG-0301b) ; Q-50 à Q-52 tranchées le 29/11 : D-913 à D-915 ; Q-53 à Q-56 tranchées le 29/11 : D-986 à D-989 ; Q-57 à Q-59 tranchées le 30/11 : D-1002 à D-1004. Questions ouvertes : Q-60 et Q-61 (lots 0.32 et 0.33, 07/12). La revue par thème des choix prudents (D-490, BL-149) est
en fin de fichier, générée par `node scripts/release/prudent-review.mjs --write` (sections « séance et moteur », « nutrition »,
« récupération », « synchro et données », « écrans », « CI et outillage »).

Q-63 tranchée par Ali le 10/12 : B (D-1063, essai de laboratoire).

Q-64 à Q-66 tranchées par Ali le 11/12 : A, A, B (D-1064 à D-1066).

Q-67 tranchée par Ali le 11/12 : A (D-1068, seuils du soulevé de terre roumain validés).

Q-68 à Q-71 tranchées par Ali le 15/12 : B, A, A, A (D-1112 à D-1115).

**Myo-reps, rest-pause et gauche/droite (MYO-0340, BL-223, D-1051, PR #354 en brouillon, fiche docs/MYO-0340.md).** Règles déjà fixées et citées : § 11.3 (dégressives et partielles hors tonnage et 1RM), § 11.2 (5) (RIR ≤ 1 bloque la hausse), 1RM, records et tonnage sur les séries de travail. Sans réponse : rien n'est codé.

**Q-81 (MYO-0340) : saisie d'une série myo-reps ou rest-pause.** A — une ligne d'activation (ou initiale), puis une ligne cochable par mini-série, charge pré-remplie, nombre de mini-séries libre ; B — une seule ligne avec la liste « 15 + 5 + 5 + 4 » ; C — activation plus un champ « répétitions des mini-séries au total ». Recommandation : A.

**Q-82 (MYO-0340) : repos entre mini-séries.** A — fixe, 20 s en myo-reps et 15 s en rest-pause, « +30 s » et « Passer » gardés, repos normal après la dernière ; B — réglable en séance ; C — aucun minuteur. Recommandation : A.

**Q-83 (MYO-0340) : 1RM et records.** A — seule l'activation (ou la série initiale) compte, mini-séries exclues ; B — la série entière compte avec le total des répétitions (Epley surestime) ; C — rien ne compte, comme une dégressive. Recommandation : A.

**Q-84 (MYO-0340) : volume.** A — une série myo-reps ou rest-pause entière vaut 1 série ; B — activation 1 et chaque mini-série ⅓ ; C — chaque ligne vaut 1. Dans les trois cas, tous les kg soulevés comptent au tonnage. Recommandation : A.

**Q-85 (MYO-0340) : moteur de progression.** A — l'activation est lue comme une série normale, son RIR ≤ 1 ne bloque pas la hausse, mini-séries hors progression et hors fatigue, type choisi en séance seulement ; B — la charge monte quand le total des répétitions atteint une cible (ex. 30), type choisissable aussi dans la routine ; C — hors moteur. Recommandation : A.

**Q-86 (MYO-0340) : gauche/droite, exercices et saisie.** A — les 43 exercices unilatéraux du contenu sauf la marche du fermier, deux champs G et D sur une ligne, même charge, une coche ; B — deux lignes par série ; C — un interrupteur par exercice. Exercices personnels hors ticket. Recommandation : A.

**Q-87 (MYO-0340) : gauche/droite, calculs.** A — le côté le plus faible sert au 1RM, aux records et à la progression ; B — la moyenne des deux ; C — un 1RM par côté. Et pour les kg soulevés : a — charge × (G + D) ; b — charge × côté faible. Recommandation : A et b.

Q-72 à Q-80 tranchées par Ali le 15/12 : A partout sauf Q-77 B (D-1190 à D-1198).

**Programmes connus (PROG-0340, BL-221, D-1049, PR #355).** Six programmes au schéma 2 livrés en contenu, pas encore proposés dans l'app (D-1122) ; résumé à relire par Ali : docs/PROG-0340-programmes.md (structures et pourcentages repris de mémoire des sources publiées, à vérifier). Sans réponse : rien n'est visible.

**Q-88 (PROG-0340) : entrée des programmes dans l'app.** A — ticket suivant PROG-0341 : migration additive (méthode portée par la routine ; état par exercice : TM, palier, échecs), moteur branché par méthode (ADR 0021), programmes visibles avec leur méthode ; B — chargés tout de suite comme routines ordinaires en double progression (D-20), la méthode n'étant qu'un texte. Recommandation : A.

**Q-89 (PROG-0340) : hausse à chaque réussite.** A — valeurs publiées en kg : +2,5 kg haut du corps, +5 kg squat et soulevé de terre (5×5 et PPL par séance, 5/3/1 par cycle, GZCLP T1/T2 par séance, T3 +1 cran) ; B — +1 cran du matériel partout, 2 crans pour squat et soulevé de terre. Recommandation : A.

**Q-90 (PROG-0340) : nSuns, hausse de la TM selon les répétitions de la série 1+.** A — 0–1 : +0 ; 2–3 : +2,5 kg ; 4–5 : +2,5 kg haut / +5 kg bas ; 6 et plus : +5 kg haut / +7,5 kg bas ; B — 0–1 : +0 ; 2–3 : +2,5 kg ; 4 et plus : +5 kg partout. Recommandation : A.

**Q-91 (PROG-0340) : charges de départ.** A — calculées depuis le 1RM estimé (TM 90 % ; GZCLP T1 85 % et T2 65 % du 5RM ; 5×5 et PPL : 5RM × 0,9), sinon départ prudent du § 11.3 ; B — saisies par Ali au chargement, préremplies par A ; C — barre vide (20 kg) pour le 5×5, A pour les autres. Recommandation : B.

**Q-92 (PROG-0340) : GZCLP, échec au dernier palier.** A — retour au palier 1 à 85 % de la charge courante ; B — test du 5RM proposé, puis T1 = 85 % et T2 = 65 % du 5RM. Recommandation : A.

**Q-93 (PROG-0340) : 5/3/1, assistance.** A — Boring But Big (5×10 à 50 % de la TM) + 1 accessoire (contenu écrit ainsi, D-1123) ; B — 5/3/1 seul + 2 accessoires en double progression. Recommandation : A.

**Q-94 (PROG-0340) : « PPL hypertrophie » et « Haut/Bas hypertrophie ».** A — PPL de Reddit (Metallicadpa) et PHUL (contenu écrit ainsi, D-1123) ; B — deux versions hypertrophie maison en double progression (D-20). Recommandation : A.

**Q-95 (PROG-0340) : contraintes du § 11 après la méthode.** A — oui, en baisse seulement (journée rouge, allègement, inactivité, pause, arrondi au matériel), la méthode remplaçant double progression et stagnation ; B — non, la méthode seule. Recommandation : A.

**« Copier le résumé de la semaine » (RESUME-0340, BL-226, D-1054, PR #356 en brouillon).** Exemple complet (données inventées) dans docs/RESUME-0340.md : « Spartiate — mes séances du 9 au 15 décembre 2026 / 3 séances, 38 séries. / Mercredi 9 décembre — Haut A / - Développé couché : 80 kg × 8 (RIR 2) ; 80 kg × 7 (RIR 1) / … / Records : … / Séances seules : aucune donnée corporelle (poids, sommeil, HRV, FC, mensurations). » Sans réponse : rien n'est publié.

**Q-96 (RESUME-0340) : emplacement du bouton.** A — Progrès › Séances, bloc du bilan, sous les conseils ; B — Entraînement › Journal, en tête de liste. Recommandation : A.

**Q-97 (RESUME-0340) : quelle semaine.** A — les 7 derniers jours, aujourd'hui compris (jamais vide le lundi) ; B — la semaine en cours selon « Début de semaine », jusqu'à aujourd'hui ; C — la dernière semaine complète, celle du bilan. Recommandation : A.

**Q-98 (RESUME-0340) : format.** A — texte simple, une ligne par exercice, chaque série écrite une à une ; B — séries identiques regroupées (« 3 × 8 à 80 kg ») ; C — tableau Markdown, une ligne par série. Recommandation : A.

**Q-99 (RESUME-0340) : échauffements.** A — exclus ; B — inclus, marqués. Recommandation : A.

**Q-100 (RESUME-0340) : séance en cours et séries non validées.** A — séances closes et séries validées seulement ; B — la séance en cours aussi. Recommandation : A.

**Q-101 (RESUME-0340) : séances de décharge.** A — incluses, marquées « (décharge) » ; B — exclues. Recommandation : A.

**Q-102 (RESUME-0340) : notes de séance.** A — exclues (texte libre, peut contenir une donnée corporelle) ; B — incluses. Recommandation : A.

**Carte du corps et Équilibre des mouvements (CARTE-0340, BL-224, D-1052, PR #357 en brouillon, fiche docs/CARTE-0340.md).** Calculs purs livrés, aucun écran. Sans réponse : rien n'est visible.

**Q-103 (CARTE-0340) : dessin.** A — silhouette face/dos existante, 11 zones, chaque muscle de muscles.json rattaché à une zone, liste détaillée par muscle sous la carte ; B — nouveau dessin d'environ 20 zones. Recommandation : A.

**Q-104 (CARTE-0340) : vue récupération.** A — une zone prend son muscle le moins récupéré ; paliers < 50 % « à ménager » (seuil de la Recovery Split), 50–99 % « en récupération », 100 % « récupéré » ; zone sans séance : « pas de séance récente » ; B — même règle en 4 paliers 0–49 / 50–79 / 80–99 / 100. Chaque palier a aussi son texte (jamais la couleur seule). Recommandation : A.

**Q-105 (CARTE-0340) : vue volume face à la plage 10–20 séries (D-448).** A — dernière semaine complète, comme D-455 ; paliers sous / dans / au-dessus de la plage ; une zone prend son muscle le plus travaillé (pas la somme) ; B — semaine en cours. Recommandation : A.

**Q-106 (CARTE-0340) : classement poussée/tirage et haut/bas.** A — par le `pattern` du contenu, 1 série = 1 : poussée = push-*, tirage = pull-* ; haut = poussée, tirage et isolations du haut ; bas = squat, fente, charnière et isolations du bas ; gainage et portés hors des deux ; isolations hors poussée/tirage ; B — isolations rangées par groupe (pectoraux, triceps → poussée ; dos, biceps → tirage) ; C — A, compté en tonnage. Recommandation : A.

**Q-107 (CARTE-0340) : fenêtre et lecture de l'équilibre.** A — 4 dernières semaines complètes, chiffres et parts en %, sans jugement ; moins de 10 séries classées = « pas assez de séances » ; B — A plus « écart marqué » au-delà de 60 % (hypothèse non prouvée) ; C — 4 semaines glissantes, semaine en cours comprise. Recommandation : A.

**Q-108 (CARTE-0340) : emplacements.** A — Aujourd'hui : ligne repliable « Par muscle » dans la carte Récupération, chargée à l'ouverture ; Progrès › Séances : carte en tête de « Volume par muscle », puis « Équilibre des mouvements » ; B — bloc propre sur Aujourd'hui et sous-onglet « Carte » dans Progrès. Recommandation : A.

**Séance effort maximal (MAX-0340, BL-225, D-1053, PR #358 en brouillon, fiche docs/MAX-0340.md).** Règles déjà fixées et citées : mouvement principal = composé ou `kind` absent (`isSecondaryExercise`), Epley et 1RM courant, plafond +10 %, rampe d'échauffement § 13.8. Aucun code avant la réponse.

**Q-109 (MAX-0340) : quand elle est proposée.** A — cycle fini, bilan pas encore fait, au plus 14 jours après la décharge ; cycle illimité : 1re semaine de chaque bloc ; jamais après « Terminer maintenant » ; B — comme A, jamais en cycle illimité ; C — comme A, sans limite de jours. Recommandation : A.

**Q-110 (MAX-0340) : où, et refus.** A — carte Séance du jour (Lancer, Ignorer, ⓘ) et bilan de l'écran Cycle ; refus publié sur le cycle (migration, relecture sync-icloud) ; bilan fait sans la séance = refus ; B — comme A, refus gardé sur l'appareil seulement ; C — bilan de l'écran Cycle seulement, rien à stocker. Recommandation : A.

**Q-111 (MAX-0340) : mouvements.** A — une séance par jour de la routine, réduite au 1er composé chargé de chaque mouvement de base, sans isolations, poids du corps, chrono, distance, assistés ni exercices évités pour une gêne ; B — une seule séance pour toute la routine ; C — comme A, avec les autres exercices aux valeurs de la semaine 1. Recommandation : A.

**Q-112 (MAX-0340) : déroulé.** A — rampe d'échauffement existante (40 % × 8, 60 % × 5, 80 % × 2), puis AMRAP à 85 % du 1RM courant arrondi vers le bas, arrêt à la dernière répétition propre, repos 180 s ; sans 1RM connu : exercice retiré ; B — rampe dédiée 50/65/75/85 %, puis AMRAP à 85 % ; C — AMRAP à la charge de la dernière semaine de travail. Recommandation : A.

**Q-113 (MAX-0340) : recalage du 1RM.** A — Epley de l'AMRAP borné à ± 10 % du 1RM courant, gardé comme repère publié sans réécrire de série ; semaine 1 suivante = 1RM recalé / (1 + (haut de plage + RIR) / 30), arrondi vers le bas ; AMRAP raté ou séance ignorée : rien ne change ; B — séance ordinaire comptée dans la moyenne, rien de stocké, charges du cycle suivant inchangées ; C — comme A, hausse ≤ +5 % et baisse non bornée. Recommandation : A.

**Q-114 (MAX-0340) : récupération.** A — récupération basse ce jour-là : séance non proposée (« reportée : récupération basse », ⓘ), jamais « Alléger », reproposée le lendemain ; jamais en pause ; une séance commencée n'est jamais modifiée ; B — proposée avec avertissement, journée rouge → AMRAP × 0,95 ; C — la récupération ne change rien. Recommandation : A.

**Q-115 (MAX-0340) : statistiques et textes.** A — l'AMRAP compte comme une série de travail (records, volume, constance, 1RM, Strength Score), les séries progressives comme échauffement ; séance marquée « Effort maximal », jamais référence de la double progression ; textes de la fiche ; B — séance entière hors records et volume ; C — comme A, textes à reformuler par Ali. Recommandation : A.

**Succès et note par exercice (SUCCES-0340, BL-228, D-1056, D-1058, PR #360 en brouillon, fiche docs/SUCCES-0340.md).** L'amplitude du mouvement n'est saisie nulle part aujourd'hui (seul indice : le type de série « Partielle »). Aucun code avant la réponse.

**Q-116 (SUCCES-0340) : semaine complète et cycle terminé.** A — semaine complète = la règle de la série actuelle (objectif du programme, 1 séance sans programme, semaine avec pause gelée) ; cycle terminé = clos au bilan (répéter, régénérer ou changer), pas « arrêté » ; un cycle illimité compte un cycle par bloc fini ; B — même semaine ; seul compte un cycle dont toutes les semaines sont complètes ; C — semaine complète = séances prévues et séries proposées toutes faites. Recommandation : A.

**Q-117 (SUCCES-0340) : paliers de constance.** A — 4, 8, 12, 26, 52 semaines d'affilée puis toutes les 52 ; cycles 1, 3, 5, 10 puis tous les 10 ; un succès reste acquis ; B — toutes les 4 semaines, un succès par cycle ; C — paliers de A, perdus quand la série casse. Recommandation : A.

**Q-118 (SUCCES-0340) : paliers de 1RM.** A — chaque multiple de 10 kg du 1RM estimé dès 20 kg (5 kg aux haltères, D-261) ; poids du corps et lestés exclus ; B — paliers ronds sur les seuls mouvements de référence du Strength Score ; C — multiples du poids de corps (donnée corporelle, déconseillé). Recommandation : A.

**Q-119 (SUCCES-0340) : Strength Score.** A — première montée de niveau, au global et dans chacun des 8 groupes ; acquis même si le niveau redescend ; B — global seulement ; C — A, plus un palier tous les 10 points. Recommandation : A.

**Q-120 (SUCCES-0340) : stockage et annonce.** A — recalculés depuis l'historique, sans table ni synchro ; une ligne dans le résumé de fin de séance, aucune notification ; B — A, plus une annonce en séance pour les paliers de 1RM ; C — table publiée (migration, relecture sync-icloud). Recommandation : A.

**Q-121 (SUCCES-0340) : note par exercice.** A — amplitude lue comme la progression du 1RM ; note sur 10 = stabilité 5 × (1 − CV / 0,2) + progression 2,5 + 2,5 × (variation sur 12 semaines / 10 %), chaque partie bornée de 0 à 5, au moins 3 séances valides ; B — vraie amplitude du mouvement : nouvelle saisie par série (migration, synchro) ; C — amplitude = part des séries non « Partielle ». Recommandation : A.

**Q-122 (SUCCES-0340) : affichage et textes ⓘ.** A — bloc « Succès » dans Progrès › Entraînement ; note sur la fiche exercice à côté du 1RM ; textes ⓘ de la fiche ; B — A, plus une ligne sur Aujourd'hui ; C — écran Succès à part, note sur la courbe seulement. Recommandation : A.

Choix prudents : 20 questions CP-1 à CP-20 dans docs/choix-prudents-20.md (D-808, Q-46 A), tranchées par Ali le 29/11 (D-945 à D-964) ; les autres sont acceptés par Ali le 28/11.

<!-- revue-choix-prudents:debut (généré par scripts/release/prudent-review.mjs --write ; ne pas éditer à la main) -->

## Revue par thème des choix prudents (D-490, BL-149)

563 décisions retenues : colonne source « Claude » ou « choix prudent », ou texte « révisable par Ali », hors décisions validées par Ali dans leur colonne source.
Thème, poids et nature sont calculés par mots-clés (scripts/release/prudent-review.mjs) : un tri mécanique, à corriger par Ali s'il se trompe (D-618).
Poids : synchro 3, schéma 3, moteur 2, données effacées 2, chiffre 1, écran 1, longueur jusqu'à 3, « à trancher » 4. Les plus lourdes en tête de chaque thème.
Réponse attendue : « D-n : A » (garder) ou « D-n : B, … » (réviser, avec ce qui change). Aucun comportement ne change tant qu'Ali n'a pas répondu ; une réponse devient une D- nouvelle.

### Les quinze plus lourdes à trancher, tous thèmes

| Poids | D- | Résumé | Ce qu'Ali tranche |
|---|---|---|---|
| 14 | D-76 | Écrans de Nutrition sans IA ni réseau (I4-03, mission de nuit du 2026-11-08). | A garder · B réviser ; effet : moteur, synchro, schéma, données, chiffre, écran |
| 12 | D-110 | I3-07 (0.15.0) : onboarding en 8 écrans, périmètre, déclenchement et stockage SANS migration (la numérotation saute D-105 à D-109 : D-102 à D-104 … | A garder · B réviser ; effet : synchro, schéma, données, chiffre |
| 12 | D-113 | I6-04 (0.16.0) : import Renpho / Santé par Raccourcis, SANS MIGRATION (schéma 13 inchangé). | A garder · B réviser ; effet : synchro, schéma, données, chiffre |
| 12 | D-402 | BLESSURES (0.28.1) : gênes en stockage local (§ 10.2). | A garder · B réviser (déjà marquée « à trancher ») ; effet : synchro, schéma, données |
| 11 | D-618 | SHELL-0294f (BL-149, D-490) : revue par thème des choix prudents, produite par script. | A garder · B réviser ; effet : moteur, synchro, schéma, données |
| 11 | D-645 | CLEAN-0297 (C-085) : 22 traducteurs de plus typés comme catalogText, par leur corps d'origine. | A garder · B réviser ; effet : moteur, synchro, données, chiffre, écran |
| 10 | D-79 | I4-06 favoris : stockage local, non synchronisé, ne passent pas d'un appareil à l'autre (mission de nuit du 2026-11-09). | A garder · B réviser ; effet : synchro, schéma, données, écran |
| 10 | D-116 | CLEAN-01 (0.17.0) : le banc legacy et ce que les gardes citent sont CONSERVÉS. | A garder · B réviser ; effet : moteur, synchro, schéma, écran |
| 10 | D-172 | FIX-0181 : migration 0015 (schéma 15). | A garder · B réviser ; effet : synchro, schéma, données, écran |
| 10 | D-644 | CLEAN-0296 (C-085) : traducteurs à part typés comme catalogText, garde à liste figée. | A garder · B réviser ; effet : synchro, schéma, chiffre, écran |
| 10 | D-691 | NUTRI-0299 (BL-173, D-669) : objectif suivi par Stratégie et le check-in = sorte du profil, rythme des préférences nutrition. | A garder · B réviser ; effet : synchro, schéma, données, chiffre |
| 10 | D-918 | CLEAN-0311 : dépôts hérités gardés, avec raison. | A garder · B réviser ; effet : moteur, synchro, schéma, écran |
| 9 | D-81 | I4-07 « journée complète » : table day_completeness publiée (mission de nuit du 2026-11-09; tranche D-74 point 2 et D-76 point 2). | A garder · B réviser ; effet : synchro, schéma, données |
| 9 | D-85 | REV-01 (0.9.3) : séances ouvertes dans l'archive d'export (constat 1 de la relecture Codex du 9 novembre). | A garder · B réviser ; effet : synchro, schéma, données |
| 9 | D-120 | FIX-0171 (0.17.1) : colonne absente d'une archive ancienne ≠ valeur nulle explicite (relecture Codex du 12/11, constat 1). | A garder · B réviser ; effet : synchro, schéma, données |

### séance et moteur (146 : 95 à trancher, 51 à confirmer seulement)

| Poids | D- | Résumé | Ce qu'Ali tranche |
|---|---|---|---|
| 9 | D-85 | REV-01 (0.9.3) : séances ouvertes dans l'archive d'export (constat 1 de la relecture Codex du 9 novembre). | A garder · B réviser ; effet : synchro, schéma, données |
| 9 | D-510 | SEANCE-0292 (§ 11). | A garder · B réviser ; effet : moteur, synchro, schéma, chiffre |
| 9 | D-539 | SEANCE-0292b (BL-112, amende D-385). | A garder · B réviser ; effet : moteur, synchro, schéma, chiffre |
| 8 | D-305 | PROG-03 (0.26.0) : réordonner les exercices d’un jour et les jours d’une routine sur PC par glisser-déposer et Alt+↑/↓ (§ 18.1, § 18.6 ). | A garder · B réviser ; effet : synchro, schéma, écran |
| 7 | D-111 | I3-07 (0.15.0) : contenu des écrans, calculs et limites. | A garder · B réviser ; effet : moteur, chiffre, écran |
| 7 | D-312 | STR-01 (0.26.0) : calcul du Strength Score. | A garder · B réviser ; effet : moteur, synchro, chiffre |
| 7 | D-323 | FIX-ABERR (0.28.0). | A garder · B réviser ; effet : moteur, schéma, chiffre |
| 7 | D-365 | TESTS-FIGES (0.28.0) : charge d'historique hors de la grille de la salle courante, à trancher par Ali (C-169; BL-106). | A garder · B réviser (déjà marquée « à trancher ») ; effet : moteur, chiffre |
| 7 | D-386 | MOTEUR-0281b (0.28.1) : retour à la prescription d'avant la dernière hausse (§ 11.5). | A garder · B réviser ; effet : moteur, synchro, données |
| 7 | D-409 | REL-0.28.1 : unités configurables (§ 10, tracabilité « absent ») non livrées, écart proposé. | A garder · B réviser (déjà marquée « à trancher ») ; effet : moteur, écran |
| 7 | D-471 | SEANCE-0291 (BL-106, D-365 non tranchée par Ali le 21/11) : charge d'historique hors de la grille du profil courant signalée, jamais changée en … | A garder · B réviser (déjà marquée « à trancher ») ; effet : moteur, chiffre |
| 7 | D-900 | MOTEUR-0307 (BL-112, § 11.3, amende D-570). | A garder · B réviser ; effet : moteur, schéma, chiffre |
| 7 | D-902 | MOTEUR-0307 (§ 11, suite de D-569). | A garder · B réviser ; effet : moteur, schéma, données |
| 6 | D-289 | ERGO-02b (0.25.0) : écarts de charge « par haltère », aperçu illisible, premier cycle. | A garder · B réviser ; effet : moteur, données, chiffre, écran |
| 6 | D-322 | FIX-ASSIST (0.28.0) : exercice assisté, l'assistance est une charge négative (audit Claude 0.27.0, C-001, C-002, C-011; complète D-170 (3), D-273, … | A garder · B réviser ; effet : moteur, chiffre, écran |
| 6 | D-392 | PROGRES-d (0.28.1) : adhérence sur 4 semaines (I2). | A garder · B réviser (déjà marquée « à trancher ») ; effet : moteur |
| 6 | D-743 | STR-0300 (BL-174, D-701 Force). | A garder · B réviser ; effet : moteur, synchro, chiffre |
| 5 | D-73 | Décisions I3 par défaut, révisables par Ali (2026-11-08, mission de nuit sans réponse d'Ali). | A garder · B réviser ; effet : moteur, chiffre |
| 5 | D-102 | I6-03 (0.14.0) : circuits dans la séance. | A garder · B réviser ; effet : moteur, chiffre |
| 5 | D-184 | RESET-01 : séance en cours, ordre et rechargement. | A garder · B réviser ; effet : synchro, données |
| 5 | D-542 | SEANCE-0292b (relecture 1, point B; précédent D-388). | A garder · B réviser ; effet : moteur, synchro |
| 5 | D-599 | SHELL-0294b (§ 13.3 b, BL-108, D-541). | A garder · B réviser ; effet : données, écran |
| 5 | D-681 | SEANCE-0299 (BL-171, D-657; précédent D-542). | A garder · B réviser ; effet : moteur, synchro |
| 4 | D-269 | PROG-01 (0.24.0) : table du mésocycle. | A garder · B réviser ; effet : moteur, écran |
| 4 | D-286 | FIX-0243 (0.25.0) : relecture des cartes après synchro et après clôture (complète D-260 ). | A garder · B réviser ; effet : synchro |
| 4 | D-297 | ERGO-03 (0.26.0) : repère du cycle sur Aujourd'hui. | A garder · B réviser ; effet : moteur, écran |
| 4 | D-530 | SEANCE-0292 (C-006, relecture à froid A, point important). | A garder · B réviser ; effet : moteur, chiffre |
| 4 | D-540 | SEANCE-0292b (§ 17.1 a, C-191). | A garder · B réviser ; effet : moteur, chiffre, écran |
| 4 | D-794 | EQUIP-0302 (D-674, BL-175). | A garder · B réviser ; effet : moteur, données |
| 4 | D-997 | MOTEUR-0311 (Q-56 A) : même chemin que la charge. | A garder · B réviser ; effet : moteur, données |
| 4 | D-1080 | Courbe par exercice (COURBE-0330, BL-209) : sources des valeurs, records, lecture, accès; mise en œuvre de D-1025. | A garder · B réviser ; effet : moteur |
| 3 | D-278 | FIX-0242 (0.25.0) : unité de dose et nouvel essai d'une séance cardio. | A garder · B réviser ; effet : chiffre, écran |
| 3 | D-313 | STR-01 (0.26.0) : écran Progrès › Strength Score. | A garder · B réviser ; effet : moteur |
| 3 | D-338 | FIX-PLANCHER (0.28.0) : check-in relevé au plancher, confirmation en vigueur reprise, case réelle à « Accepter » (C-031 ). | A garder · B réviser ; effet : moteur, chiffre |
| 3 | D-376 | SESS-01 (0.28.1) : charge estimée au remplacement d'un exercice sans historique. | A garder · B réviser ; effet : moteur, chiffre |
| 3 | D-382 | SESS-01 (0.28.1) : Live Activity, exercice suivant et sa charge dans le libellé existant. | A garder · B réviser ; effet : moteur, écran |
| 3 | D-384 | MOTEUR-0281a (0.28.1) : chronométrés progressés en secondes (§ 11.3). | A garder · B réviser ; effet : moteur, chiffre |
| 3 | D-457 | PROGRES-0291 (BL-125) : règles des recommandations du bilan. | A garder · B réviser ; effet : moteur, chiffre |
| 3 | D-518 | SEANCE-0292 (C-071). | A garder · B réviser ; effet : moteur, chiffre |
| 3 | D-543 | SEANCE-0292b (relecture 1, point D; prolonge D-537 et D-496). | A garder · B réviser ; effet : moteur, chiffre |
| 3 | D-682 | SEANCE-0299 (BL-171, D-657). | A garder · B réviser ; effet : moteur, chiffre |
| 3 | D-683 | SEANCE-0299 (BL-176, D-659). | A garder · B réviser ; effet : moteur, chiffre |
| 3 | D-684 | SEANCE-0299 (BL-171, D-657, relecture à froid). | A garder · B réviser ; effet : moteur, écran |
| 3 | D-742 | STR-0300 (BL-174, D-675 point 5). | A garder · B réviser ; effet : moteur |
| 3 | D-797 | GEST-0303 (D-653, BL-169). | A garder · B réviser ; effet : données, chiffre |
| 3 | D-883 | SEANCE-0307 (§ 14.2 a, D-394). | A garder · B réviser ; effet : moteur, chiffre |
| 2 | D-211 | I6-05 : constance, révisable par Ali. | A garder · B réviser ; effet : chiffre, écran |
| 2 | D-273 | PROG-01 (0.24.0) : exercice assisté jamais plus lourd en décharge (constat 6 de Codex, PR #127 ). | A garder · B réviser ; effet : moteur |
| 2 | D-284 | FIX-0243 (0.25.0) : exercice assisté en décharge (complète D-273 ). | A garder · B réviser ; effet : moteur |
| 2 | D-285 | FIX-0243 (0.25.0) : séries de la séance proposée en décharge de cycle. | A garder · B réviser ; effet : moteur |
| 2 | D-298 | ERGO-03 (0.26.0) : Stratégie groupée, une ligne par réglage. | A garder · B réviser ; effet : chiffre |
| 2 | D-300 | MEDIA-02 (0.26.0) : wger examiné image par image, aucune image retenue. | A garder · B réviser ; effet : écran |
| 2 | D-356 | FIX-COQUILLE (0.28.0) : confirmation avant toute perte de saisie, focus après Entrée sur la série suivante (C-067, C-068, C-073, C-094 ). | A garder · B réviser ; effet : données |
| 2 | D-380 | SESS-01 (0.28.1) : fatigue déclarée au démarrage. | A garder · B réviser ; effet : moteur |
| 2 | D-383 | MOTEUR-0281a (0.28.1) : poids du corps, répétitions puis lest (§ 11.3). | A garder · B réviser ; effet : moteur |
| 2 | D-385 | MOTEUR-0281a (0.28.1) : exercices sans charge en deload, pause ou récupération basse. | A garder · B réviser ; effet : moteur |
| 2 | D-387 | MOTEUR-0281c (0.28.1) : filtres de la bibliothèque par muscle et par pattern (§ 14.2). | A garder · B réviser ; effet : moteur |
| 2 | D-388 | MOTEUR-0281 (0.28.1) : ENGINE_VERSION 3 → 4. | A garder · B réviser ; effet : moteur |
| 2 | D-398 | COQUILLE-PC-a (0.28.1) : menu contextuel PC et double-clic (§ 18.1, C-192). | A garder · B réviser ; effet : données |
| 2 | D-403 | BLESSURES-a (0.28.1) : évitement des patterns et muscles déclarés douloureux (§ 10.1 étape 6, § 10.2). | A garder · B réviser ; effet : moteur |
| 2 | D-416 | BILAN-029 (0.29.0) : bilan hebdomadaire par règles, sept thèmes (§ 17.3, D-410). | A garder · B réviser ; effet : moteur |
| 2 | D-422 | IMPORT-029a (0.29.0) : création seulement après confirmation, sans charge. | A garder · B réviser ; effet : moteur |
| 2 | D-456 | PROGRES-0291 (BL-115) : règles de l'adhérence aux prescriptions. | A garder · B réviser ; effet : moteur |
| 2 | D-470 | SEANCE-0291 (BL-092) : résumé de fin, séances passées datées par leur fin et décharges retenues. | A garder · B réviser ; effet : moteur |
| 2 | D-509 | SEANCE-0292 (C-029). | A garder · B réviser ; effet : moteur |
| 2 | D-511 | SEANCE-0292 (C-004). | A garder · B réviser ; effet : moteur |
| 2 | D-517 | SEANCE-0292 (C-081). | A garder · B réviser ; effet : données |
| 2 | D-520 | SEANCE-0292 (C-072). | A garder · B réviser ; effet : moteur |
| 2 | D-537 | SEANCE-0292b (BL-111). | A garder · B réviser ; effet : moteur |
| 2 | D-541 | SEANCE-0292b (§ 13.3 b, non fait). | A garder · B réviser ; effet : écran |
| 2 | D-546 | NUTRI-0292. | A garder · B réviser ; effet : moteur |
| 2 | D-548 | NUTRI-0292. | A garder · B réviser ; effet : données |
| 2 | D-568 | DATA-0293 (BL-135, D-481). | A garder · B réviser ; effet : moteur |
| 2 | D-569 | DATA-0293 (§ 11, D-510). | A garder · B réviser ; effet : moteur |
| 2 | D-570 | DATA-0293 (BL-112, amende D-539). | A garder · B réviser ; effet : moteur |
| 2 | D-582 | DATA-0293. | A garder · B réviser ; effet : moteur |
| 2 | D-588 | CONTENT-0293 (BL-113). | A garder · B réviser ; effet : moteur |
| 2 | D-620 | SHELL-0294f (BL-150) : durée du mésocycle mise en cohérence. | A garder · B réviser ; effet : moteur |
| 2 | D-761 | CORPS-0301d (D-714) : moments de replanification du rappel des mesures. | A garder · B réviser ; effet : écran |
| 2 | D-791 | EQUIP-0302 (D-674, BL-175). | A garder · B réviser ; effet : moteur |
| 2 | D-901 | MOTEUR-0307 : ENGINE_VERSION 6 → 7. | A garder · B réviser ; effet : moteur |
| 2 | D-998 | MOTEUR-0311 : valeur d'avant de la distance dans corrected_from. | A garder · B réviser ; effet : moteur |
| 2 | D-1150 | RESUME-0340 : le modèle du résumé de la semaine recopie chaque valeur champ par champ, jamais un objet (D-1054). | A garder · B réviser ; effet : moteur |
| 1 | D-271 | PROG-01 (0.24.0) : cible des jours de repos. | A garder · B réviser ; effet : chiffre |
| 1 | D-351 | FIX-PROGRAMME (0.28.0) : « Revoir mes réglages » part de la durée réelle du cycle et ne l'écrase plus (C-117, C-064; complète D-315 ). | A garder · B réviser ; effet : écran |
| 1 | D-455 | PROGRES-0291 (BL-114) : plage de séries jugée sur la dernière semaine complète. | A garder · B réviser ; effet : écran |
| 1 | D-516 | SEANCE-0292 (C-066). | A garder · B réviser ; effet : chiffre |
| 1 | D-557 | NUTRI-0292. | A garder · B réviser ; effet : chiffre |
| 1 | D-576 | DATA-0293 (BL-040). | A garder · B réviser ; effet : chiffre |
| 1 | D-602 | SHELL-0294b (C-157). | A garder · B réviser ; effet : écran |
| 1 | D-750 | CORPS-0301c (BL-179, D-709, D-719 point 4) : déroulé de la saisie guidée. | A garder · B réviser ; effet : écran |
| 1 | D-773 | NOTIF-0302 : preuve sur l'iPhone. | A garder · B réviser ; effet : écran |
| 1 | D-781 | SESS-0302 (D-658, BL-110). | A garder · B réviser ; effet : écran |
| 1 | D-798 | GEST-0303 (D-653, BL-169). | A garder · B réviser ; effet : écran |
| 1 | D-799 | GEST-0303 (D-653, BL-169). | A garder · B réviser ; effet : écran |

Gardées sans question (à confirmer seulement) :

| Poids | D- | Résumé | Ce qu'Ali tranche |
|---|---|---|---|
| 9 | D-316 | PROG-04 (0.27.0) : séance du jour selon le jour de la semaine (constat d'Ali du 19/11, AUDIT-USAGE U-5 et U-9; complète D-243, D-270). | à confirmer seulement : citée par D-318 d'Ali (déjà validée ?) |
| 6 | D-315 | PROG-05 (0.27.0) : durée du cycle (constats d'Ali du 19/11, AUDIT-USAGE U-6 et U-7; complète D-267, amende ERGO-02b critère 9). | à confirmer seulement : citée par D-318 d'Ali (déjà validée ?) |
| 4 | D-151 | I6-03b : règle du déroulé série par série (src/domain/training/replay.ts). | à confirmer seulement : citée par D-150 d'Ali (déjà validée ?) |
| 4 | D-310 | STR-01 (0.26.0) : normes du Strength Score, source FitnessVolt Strength Standards. | à confirmer seulement : citée par D-503 d'Ali (déjà validée ?) |
| 3 | D-152 | I6-03b : groupes de circuit dans les routines. | à confirmer seulement : citée par D-150 d'Ali (déjà validée ?) |
| 3 | D-270 | PROG-01 (0.24.0) : type de jour pour la cible calorique. | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-350 | FIX-PROGRAMME (0.28.0) : « Mettre à jour la routine » apparie les séries aux lignes par ordre, sans migration (C-003 ). | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-352 | FIX-PROGRAMME (0.28.0) : unicité du jour de la semaine contrôlée sur le brouillon, jours libérés puis écrits dans la même transaction (C-065; … | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-379 | SESS-01 (0.28.1) : la série « Échec » est une série de travail à RIR 0, sans nouveau type. | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-521 | SEANCE-0292 (C-078). | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-536 | SEANCE-0292b (BL-106, D-496). | à confirmer seulement : citée par D-663 d'Ali (déjà validée ?) |
| 0 | D-232 | I6-07 : budgets de taille des médias, révisables par Ali. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-288 | ERGO-02b (0.25.0) : jours d'entraînement par défaut repris de la routine active. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-339 | FIX-PLANCHER (0.28.0) : confirmation reprise à l'ajout ou au retrait de la cible de repos (C-087 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-349 | FIX-PROGRAMME (0.28.0) : séance du jour faite comptée à la date locale de son début (C-063; complète D-316 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-378 | SESS-01 (0.28.1) : « Sauter » renvoie l'exercice en fin de séance. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-381 | SESS-01 (0.28.1) : image partageable du résumé faite sur l'appareil, sans donnée corporelle. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-389 | PROGRES-a (0.28.1) : volume par muscle et par semaine (§ 17.1). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-391 | PROGRES-b (0.28.1) : série en semaines et calendrier du mois (§ 17.1, § 18.2). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-420 | IMPORT-029a (0.29.0) : règles des lignes libres. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-438 | MEDIA-03 (0.29.0) : une photo sous licence reste prioritaire. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-445 | TECH-01 DEP-01 (0.29.0) : minimatch, eslint et typescript-eslint reportés. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-506 | SEANCE-0292 (C-012, Q-9 option B). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-507 | SEANCE-0292 (C-025). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-512 | SEANCE-0292 (C-030). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-513 | SEANCE-0292 (C-010). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-522 | SEANCE-0292 (C-078). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-525 | SEANCE-0292 (BL-121). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-526 | SEANCE-0292 (§ 10.3). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-527 | SEANCE-0292 (BL-160). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-529 | SEANCE-0292 (§ 14.3 b). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-538 | SEANCE-0292b (BL-111, § 14.2 b). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-553 | NUTRI-0292. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-558 | NUTRI-0292. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-573 | DATA-0293 (BL-095, BL-093). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-577 | DATA-0293 (C-142). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-587 | CONTENT-0293 (BL-127). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-590 | CONTENT-0293 (C-180). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-594 | SHELL-0294a (BL-118). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-621 | SHELL-0294f (BL-150) : § 19.2 sans platform.kind. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-633 | DATA-0295 (C-155) : fsync du dossier contrôlé; download sur la file série gardé. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-638 | SHELL-0295 (C-085) : catalogue hérité fr.routines hors du départ, paramètres typés pour les catalogues à part. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-764 | CORPS-0301d (D-713, D-714) : réglage sur le PC et emplacement. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-778 | SESS-0302 (D-658, BL-110). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-779 | SESS-0302 (D-658, BL-110). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-792 | EQUIP-0302 (D-674, BL-175). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-800 | GEST-0303 (D-653, BL-169). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-880 | SEANCE-0307 (C-075). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-881 | SEANCE-0307 (C-074). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-882 | SEANCE-0307 (C-079). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-891 | NUTRI-0307 (C-105, H-27). | à confirmer seulement (aucun effet visible repéré) |

### nutrition (30 : 19 à trancher, 11 à confirmer seulement)

| Poids | D- | Résumé | Ce qu'Ali tranche |
|---|---|---|---|
| 14 | D-76 | Écrans de Nutrition sans IA ni réseau (I4-03, mission de nuit du 2026-11-08). | A garder · B réviser ; effet : moteur, synchro, schéma, données, chiffre, écran |
| 10 | D-691 | NUTRI-0299 (BL-173, D-669) : objectif suivi par Stratégie et le check-in = sorte du profil, rythme des préférences nutrition. | A garder · B réviser ; effet : synchro, schéma, données, chiffre |
| 8 | D-78 | I4-05 : Open Food Facts et scan, choix prudents de l'agent (mission de nuit du 2026-11-09), révisables par Ali. | A garder · B réviser ; effet : schéma, chiffre, écran |
| 8 | D-80 | I4-07 recettes : deux tables publiées, aucun changement de meal_entry ni de food (mission de nuit du 2026-11-09). | A garder · B réviser ; effet : synchro, schéma, chiffre |
| 7 | D-124 | FIX-0171 (constat 6) : onboarding, brouillon inachevé et assistant terminé séparés. | A garder · B réviser ; effet : schéma, données |
| 5 | D-1096 | Cible d’eau et taille du verre : réglage local nutrition.water. | A garder · B réviser ; effet : synchro, données |
| 4 | D-114 | I6-04 : règle nutrition « les deux selon les jours », détails prudents révisables par Ali. | A garder · B réviser ; effet : données |
| 4 | D-212 | I6-05 : rappels de compléments, révisable par Ali. | A garder · B réviser ; effet : synchro, écran |
| 3 | D-214 | I6-05 : entrées, révisable par Ali. | A garder · B réviser ; effet : données, écran |
| 2 | D-426 | REPAS-029b (0.29.0) : dépense du jour ajustée aux pas, affichage seul (§ 15.2). | A garder · B réviser ; effet : chiffre, écran |
| 1 | D-272 | PROG-01 (0.24.0) : check-in avec deux cibles. | A garder · B réviser ; effet : chiffre |
| 1 | D-337 | FIX-PLANCHER (0.28.0) : plancher de 1 200 kcal contrôlé sur la plus basse des deux cibles, par une seule fonction de domaine (C-031, C-086 ). | A garder · B réviser ; effet : chiffre |
| 1 | D-342 | FIX-SAISIE-NUTRI (0.28.0) : Open Food Facts, kcal contredit par le kJ remplacé et signalé (C-033 ). | A garder · B réviser ; effet : chiffre |
| 1 | D-343 | FIX-SAISIE-NUTRI (0.28.0) : Quick Add borné sur les macros et cohérent avec l'énergie (C-034 ). | A garder · B réviser ; effet : chiffre |
| 1 | D-550 | NUTRI-0292. | A garder · B réviser ; effet : chiffre |
| 1 | D-563 | NUTRI-0292. | A garder · B réviser ; effet : chiffre |
| 1 | D-733 | PROG-0301b (D-706, D-718) : évolution du poids sur la période. | A garder · B réviser ; effet : chiffre |
| 1 | D-771 | NOTIF-0302 (D-765, ADR 0012 avenant N-03) : mécanisme de l'appui simple. | A garder · B réviser ; effet : écran |
| 1 | D-892 | NUTRI-0307 (§ 19.1 a). | A garder · B réviser ; effet : écran |

Gardées sans question (à confirmer seulement) :

| Poids | D- | Résumé | Ce qu'Ali tranche |
|---|---|---|---|
| 3 | D-425 | REPAS-029a (0.29.0) : repas favoris enregistrés comme recettes d'une portion. | à confirmer seulement (aucun effet visible repéré) |
| 1 | D-140 | FIX-0173 (constat 9 de la relecture Codex du 12/11) : les fibres Renpho vivent avec l'entrée « Renpho — total du jour ». | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-396 | NUTRI-c (0.28.1) : « assiette » = composition de plusieurs aliments (§ 15.3, C-194). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-424 | REPAS-029a (0.29.0) : un « repas » est un jour et un moment. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-547 | NUTRI-0292. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-555 | NUTRI-0292. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-556 | NUTRI-0292. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-560 | NUTRI-0292. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-580 | DATA-0293 (C-040, dépôt). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-585 | CONTENT-0293 (C-042). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-894 | NUTRI-0307 (§ 15.3 a et b, BL-117). | à confirmer seulement (aucun effet visible repéré) |

### récupération (50 : 20 à trancher, 30 à confirmer seulement)

| Poids | D- | Résumé | Ce qu'Ali tranche |
|---|---|---|---|
| 8 | D-697 | REL-0.29.8 (D-696) : les documents de suivi ne comptent pas comme « même fichier » entre PR parallèles. | A garder · B réviser ; effet : moteur, synchro, schéma |
| 7 | D-427 | SUIVIS-029a (0.29.0) : objectif de pas (PROG-02). | A garder · B réviser ; effet : moteur, synchro, données |
| 6 | D-345 | FIX-RECUP (0.28.0) : exclusion des valeurs aberrantes de la baseline contre la moyenne et le σ des autres nuits (C-049 ). | A garder · B réviser (déjà marquée « à trancher ») ; effet : chiffre |
| 4 | D-96 | I6-01 (0.12.0) : journal de facteurs (§ 16.7). | A garder · B réviser ; effet : données, chiffre |
| 3 | D-94 | I5-05 (0.11.3) : lecture du dossier sante et journal unique, décisions de l'agent. | A garder · B réviser ; effet : chiffre |
| 3 | D-741 | STR-0300 (BL-174, D-675 point 4). | A garder · B réviser ; effet : chiffre, écran |
| 3 | D-839 | DATA-0305 (C-155, H-43) : validation d'instantané idempotente après un renommage réussi. | A garder · B réviser ; effet : données |
| 2 | D-393 | PROGRES-c (0.28.1) : tendances de récupération sur 30 jours et zone cible affichée (§ 17.1, § 16.3). | A garder · B réviser ; effet : chiffre, écran |
| 2 | D-857 | SHELL-0306 (D-809, C-084). | A garder · B réviser ; effet : moteur |
| 2 | D-969 | RECUP-0311 (CP-16 B, D-960, réalise la proposition de D-345) : SLEEP_RULES_VERSION passe de 3 à 4. | A garder · B réviser ; effet : moteur |
| 1 | D-132 | FIX-0172 : stades de sommeil de l'Apple Watch. | A garder · B réviser ; effet : écran |
| 1 | D-213 | I6-05 : pas d'action « Pris » dans la notification, révisable par Ali. | A garder · B réviser ; effet : écran |
| 1 | D-283 | FIX-0241 (0.25.0) : « 4 sem. : — » pour les lecteurs d'écran. | A garder · B réviser ; effet : écran |
| 1 | D-364 | TESTS-FIGES (0.28.0) : cardio importé sans test ni fixture de récupération par muscle tant qu'Ali n'a pas tranché (C-169, D-88 ). | A garder · B réviser ; effet : chiffre |
| 1 | D-428 | SUIVIS-029b (0.29.0) : minutes en zone 2 (PROG-02). | A garder · B réviser ; effet : chiffre |
| 1 | D-551 | NUTRI-0292. | A garder · B réviser ; effet : chiffre |
| 1 | D-552 | NUTRI-0292. | A garder · B réviser ; effet : écran |
| 1 | D-603 | SHELL-0294b (BL-162, BL-163). | A garder · B réviser ; effet : écran |
| 1 | D-762 | CORPS-0301d (D-714) : appui sur le rappel des mesures. | A garder · B réviser ; effet : écran |
| 1 | D-772 | NOTIF-0302 : appuis multiples, rejoués ou sans cible. | A garder · B réviser ; effet : écran |

Gardées sans question (à confirmer seulement) :

| Poids | D- | Résumé | Ce qu'Ali tranche |
|---|---|---|---|
| 9 | D-93 | I5-02 (0.11.0) : défauts de la récupération en séance et des notifications, décisions de l'agent révisables par Ali. | à confirmer seulement : citée par D-318 d'Ali (déjà validée ?) |
| 3 | D-95 | I6-01 (0.12.0) : valeurs inhabituelles (§ 16.7). | à confirmer seulement : citée par D-134 d'Ali (déjà validée ?) |
| 3 | D-357 | FIX-SAISIE-NUTRI (0.28.0) : dépense mesurée lissée sur 7 jours comme le dit § 15.1, recalculée à la lecture (C-036 ). | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-575 | DATA-0293 (BL-099). | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-616 | SHELL-0294e (C-163). | à confirmer seulement (aucun effet visible repéré) |
| 1 | D-88 | I5-01 : Exertion de récupération = musculation seule, cardio compté à zéro, dit dans l'explication (clé exertion_cardio_not_counted). | à confirmer seulement : citée par D-238, D-505 d'Ali (déjà validée ?) |
| 1 | D-131 | FIX-0172 : épisodes de sommeil définis par les segments endormis (constat 7 de la relecture Codex du 12 nov.). | à confirmer seulement (aucun effet visible repéré) |
| 1 | D-133 | FIX-0172 : recalcul unique d'une nouvelle règle du sommeil (constat 2 de la relecture Codex). | à confirmer seulement : citée par D-134 d'Ali (déjà validée ?) |
| 1 | D-220 | I6-06 (0.21.0) : l'Exertion compte le cardio saisi, règle « minutes × ressenti »; met à jour D-88 (ligne non réécrite). | à confirmer seulement : citée par D-238, D-505 d'Ali (déjà validée ?) |
| 1 | D-348 | FIX-RECUP (0.28.0) : fichiers Raccourcis lus par leurs 10 000 dernières lignes, jour le plus ancien des pas jamais réécrit (C-052 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-224 | I6-06 : saisie d'une séance cardio. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-277 | FIX-0242 (0.25.0) : libellé de la qualité des données de récupération. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-332 | FIX-CONFID-IOS (0.28.0) : journal Rust borné (C-140 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-346 | FIX-RECUP (0.28.0) : minimum de 7 nuits compté sur les nuits valides, avant exclusion (C-049 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-347 | FIX-RECUP (0.28.0) : dette de la proposition de coucher sur les seules nuits valides (C-050 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-397 | NUTRI-a (0.28.1) : lissage EMA de 7 jours (§ 15.1, C-036) déjà fait (D-357). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-429 | SUIVIS-029c (0.29.0) : notes du matin sur 10 sans effet sur la récupération. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-433 | IOS-029a (0.29.0) : aucun verrou sur le PC. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-514 | SEANCE-0292 (C-008). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-562 | NUTRI-0292. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-565 | DATA-0293 (C-058, D-478). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-581 | DATA-0293. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-586 | CONTENT-0293 (BL-128). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-680 | DEC-0299 (D-664, C-056) : le saut de ligne final est exigé des fichiers du raccourci « Spartiate — récupération ». | à confirmer seulement : citée par D-695 d'Ali (déjà validée ?) |
| 0 | D-690 | NUTRI-0299 (BL-172, D-664, D-680) : un fichier du raccourci « Spartiate — récupération » sans saut de ligne final est refusé en entier, sans rien … | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-712 | DEC-0301 (D-700, D-701) : « Notes du matin (30 jours) » reste dans Activité › Suivis, en dernier sous-bloc. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-820 | CLOS-0305 (lot CLOS du plan docs/plan-fait-en-partie.md) : six lignes closes, deux réécrites. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-851 | SHELL-0306 (C-164). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-860 | SHELL-0306 (D-810, C-188). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-886 | SEANCE-0307 (C-067). | à confirmer seulement (aucun effet visible repéré) |

### synchro et données (148 : 87 à trancher, 61 à confirmer seulement)

| Poids | D- | Résumé | Ce qu'Ali tranche |
|---|---|---|---|
| 12 | D-110 | I3-07 (0.15.0) : onboarding en 8 écrans, périmètre, déclenchement et stockage SANS migration (la numérotation saute D-105 à D-109 : D-102 à D-104 … | A garder · B réviser ; effet : synchro, schéma, données, chiffre |
| 12 | D-113 | I6-04 (0.16.0) : import Renpho / Santé par Raccourcis, SANS MIGRATION (schéma 13 inchangé). | A garder · B réviser ; effet : synchro, schéma, données, chiffre |
| 12 | D-402 | BLESSURES (0.28.1) : gênes en stockage local (§ 10.2). | A garder · B réviser (déjà marquée « à trancher ») ; effet : synchro, schéma, données |
| 10 | D-79 | I4-06 favoris : stockage local, non synchronisé, ne passent pas d'un appareil à l'autre (mission de nuit du 2026-11-09). | A garder · B réviser ; effet : synchro, schéma, données, écran |
| 10 | D-116 | CLEAN-01 (0.17.0) : le banc legacy et ce que les gardes citent sont CONSERVÉS. | A garder · B réviser ; effet : moteur, synchro, schéma, écran |
| 10 | D-172 | FIX-0181 : migration 0015 (schéma 15). | A garder · B réviser ; effet : synchro, schéma, données, écran |
| 10 | D-644 | CLEAN-0296 (C-085) : traducteurs à part typés comme catalogText, garde à liste figée. | A garder · B réviser ; effet : synchro, schéma, chiffre, écran |
| 10 | D-918 | CLEAN-0311 : dépôts hérités gardés, avec raison. | A garder · B réviser ; effet : moteur, synchro, schéma, écran |
| 9 | D-81 | I4-07 « journée complète » : table day_completeness publiée (mission de nuit du 2026-11-09; tranche D-74 point 2 et D-76 point 2). | A garder · B réviser ; effet : synchro, schéma, données |
| 9 | D-120 | FIX-0171 (0.17.1) : colonne absente d'une archive ancienne ≠ valeur nulle explicite (relecture Codex du 12/11, constat 1). | A garder · B réviser ; effet : synchro, schéma, données |
| 9 | D-221 | I6-06 : modèle des séances cardio (migration 0018, schéma 18, après la 0017 des compléments, I6-05). | A garder · B réviser ; effet : synchro, schéma, données |
| 9 | D-816 | SYNC-0305 (BL-189, trou 1), avenant 40 de l'ADR 0011 (point 5). | A garder · B réviser ; effet : synchro, schéma, données |
| 9 | D-966 | RECUP-0311 (CP-7 B, D-951, complète D-691) : le rythme de perte ou de prise vit dans le profil publié, colonne profile.goal_rate_kg (migration 0026, … | A garder · B réviser ; effet : synchro, schéma, données |
| 9 | D-967 | RECUP-0311 (D-951) : reprise du rythme local à la mise à jour, règle de conflit. | A garder · B réviser ; effet : synchro, schéma, données |
| 9 | D-996 | MOTEUR-0311 (BL-112, Q-56 A, D-989, amende D-570 et D-900) : déclencheur propre de workout_set.distance_m, migration 0027 (schéma 27). | A garder · B réviser ; effet : moteur, synchro, schéma |
| 9 | D-999 | SYNC-0312 (BL-189, trou 1) : arbitrage de l'architecte sur l'avenant 41 de l'ADR 0011, accepté et restreint. | A garder · B réviser ; effet : synchro, schéma, données |
| 8 | D-103 | I6-03 (0.14.0) : migration 0013 (schéma 13), colonnes publiées sans déclencheur. | A garder · B réviser ; effet : synchro, schéma, écran |
| 8 | D-123 | FIX-0171 (constat 3) : photo, fiche et capture de synchro dans une seule transaction, choix de mise en œuvre révisable par Ali. | A garder · B réviser ; effet : synchro, schéma, données |
| 8 | D-210 | I6-05 (0.20.0) : modèle des compléments. | A garder · B réviser ; effet : synchro, schéma, écran |
| 8 | D-430 | SUIVIS-029d (0.29.0) : bilans VISBODY en genres nouveaux de measurement, sans migration. | A garder · B réviser ; effet : synchro, schéma, chiffre, écran |
| 8 | D-561 | NUTRI-0292. | A garder · B réviser ; effet : moteur, synchro, schéma |
| 8 | D-630 | DATA-0295 (BL-003) : réparations de l'ancien schéma sorties de SyncRepository. | A garder · B réviser ; effet : moteur, synchro, schéma |
| 8 | D-760 | CORPS-0301d (D-713) : clés et effacement du rythme des mesures. | A garder · B réviser ; effet : synchro, schéma, données |
| 8 | D-774 | SYNC-0302 (D-673, BL-039). | A garder · B réviser ; effet : synchro, schéma, données |
| 7 | D-75 | Catalogue alimentaire et journal persistant (I4-02, mission de nuit du 2026-11-08). | A garder · B réviser ; effet : synchro, schéma |
| 7 | D-100 | I6-02 (0.13.0) : mensurations et migration 0012 (schéma 12). | A garder · B réviser ; effet : schéma, données, écran |
| 7 | D-275 | PROG-01 (0.24.0) : limite connue de la synchro entre schémas, consignée (relecture sync-icloud du 14/11 ). | A garder · B réviser ; effet : synchro, schéma |
| 7 | D-613 | SHELL-0294d (Quitter, effacement, réglages). | A garder · B réviser ; effet : synchro, données, écran |
| 7 | D-713 | DEC-0301 (D-710) : le rythme des mesures est un réglage local de la table settings, sans migration. | A garder · B réviser ; effet : synchro, schéma |
| 6 | D-187 | RESET-01 : règle de ligne et export. | A garder · B réviser ; effet : schéma, données |
| 6 | D-442 | TECH-01 CLEAN-03 (0.29.0) : migration des tests de synchro hérités par lots, schéma choisi fichier par fichier. | A garder · B réviser ; effet : synchro, schéma |
| 6 | D-462 | TECH-0291 (BL-133) : 29 fichiers de tests de synchro de plus sur le schéma Spartiate (lots D à G), le reste inventorié. | A garder · B réviser ; effet : synchro, schéma |
| 6 | D-464 | SYNC-0291 | A garder · B réviser ; effet : synchro, données, écran |
| 6 | D-468 | SYNC-0291 | A garder · B réviser ; effet : synchro, données |
| 6 | D-532 | DATA-0292 (BL-138). | A garder · B réviser ; effet : synchro, schéma |
| 6 | D-566 | DATA-0293 (migration 0023). | A garder · B réviser ; effet : synchro, schéma |
| 6 | D-574 | DATA-0293 (BL-098). | A garder · B réviser ; effet : synchro, schéma |
| 6 | D-795 | EQUIP-0302 (D-674, BL-175). | A garder · B réviser ; effet : synchro, schéma |
| 6 | D-836 | DATA-0305 (C-136, § 21.3 a) : export d'une base synthétique de 12 mois mesuré. | A garder · B réviser ; effet : moteur, données, chiffre |
| 6 | D-841 | DATA-0305 (BL-030) : correctif de la double panne reporté au ticket suivant. | A garder · B réviser ; effet : synchro, schéma |
| 6 | D-846 | DATA-0305b (BL-030, suite de D-628) : double panne de réintégration gardée en mémoire pour la session. | A garder · B réviser ; effet : synchro, chiffre, écran |
| 6 | D-979 | DATA-0311b (BL-189, trou 1) : avenant 41 de l'ADR 0011 proposé, non codé. | A garder · B réviser ; effet : synchro, schéma |
| 6 | D-1095 | Verres d’eau : table publiée water_intake (EAU-0330, BL-208, D-1026; migration 0028, schéma 28). | A garder · B réviser ; effet : synchro, schéma |
| 5 | D-82 | I4-08 (0.9.1, sans migration) : dépense mesurée et cible en vigueur. | A garder · B réviser ; effet : schéma, écran |
| 5 | D-328 | FIX-A009b (0.28.0) : réintégration d'un champ gardé contre l'horloge de ce champ (perte du jour de la semaine trouvée en relecture de FIX-A009; suite … | A garder · B réviser ; effet : synchro, données |
| 5 | D-847 | DATA-0305b (C-129) : promesses de la synchro et du bandeau de récupération relues. | A garder · B réviser ; effet : synchro, chiffre, écran |
| 5 | D-1000 | SYNC-0312 : limites et repli de D-999. | A garder · B réviser ; effet : synchro, données |
| 5 | D-1097 | Verres d’eau : remise à zéro, export, import. | A garder · B réviser ; effet : schéma, données |
| 4 | D-143 | FIX-0173 (constat 10) : la base vide se juge sur toutes les données de l'utilisateur. | A garder · B réviser ; effet : moteur, données |
| 4 | D-276 | FIX-0242 (0.25.0) : revue de l'onboarding face à une synchro reçue pendant la revue. | A garder · B réviser ; effet : synchro |
| 4 | D-326 | FIX-A008 (0.28.0) : pilote SQLite en échec fermé quand l'annulation d'une transaction ne peut pas être établie (audit Codex 0.26.0, A-008, bloquant; … | A garder · B réviser ; effet : schéma |
| 4 | D-327 | FIX-A009 (0.28.0) : colonnes inconnues d'une table connue gardées à la réception d'un instantané (audit Codex 0.26.0, A-009, bloquant; avenant 38 de … | A garder · B réviser ; effet : schéma |
| 4 | D-583 | DATA-0293. | A garder · B réviser ; effet : synchro, écran |
| 4 | D-627 | SHELL-0294f (BL-166) : intention d'ajout d'une époque passée jamais publiée comme tête. | A garder · B réviser ; effet : synchro |
| 4 | D-763 | CORPS-0301d (D-713) : autorisation des notifications pour le rappel des mesures. | A garder · B réviser ; effet : synchro, écran |
| 4 | D-776 | SYNC-0302 (D-673, BL-039). | A garder · B réviser ; effet : synchro, écran |
| 4 | D-796 | EQUIP-0302 (D-674, BL-175), réécrite après la relecture sync-icloud. | A garder · B réviser ; effet : synchro |
| 4 | D-833 | H18-0305. | A garder · B réviser ; effet : synchro |
| 4 | D-834 | H18-0305. | A garder · B réviser ; effet : synchro, chiffre |
| 4 | D-840 | DATA-0305 (C-148) : copies de la clé en String dans src-tauri/src/sync/ | A garder · B réviser ; effet : moteur, données |
| 4 | D-912 | CLEAN-0310 : le reste du banc legacy (117 fichiers) est gardé, BL-003 laissé. | A garder · B réviser ; effet : schéma, écran |
| 4 | D-976 | DATA-0311b (C-150) : fsync du dossier des sauvegardes après chaque copie. | A garder · B réviser ; effet : synchro |
| 4 | D-1160 | CSV-0340 (BL-227, D-1055) : mise en forme de l'export CSV des séries dans src/domain/exportImport/setsCsv.ts, pure et indépendante de l'export … | A garder · B réviser ; effet : données, écran |
| 3 | D-469 | SYNC-0291 | A garder · B réviser ; effet : données |
| 3 | D-885 | SEANCE-0307 (C-067, D-222). | A garder · B réviser ; effet : données |
| 3 | D-1006 | SYNC-0315 : dossier « en ligne seulement » (constat d'Ali du 30/11, lot 0.31.4). | A garder · B réviser ; effet : moteur |
| 2 | D-141 | FIX-0173 (constat 4) : unité de measurement.value dans l'export complet selon le genre. | A garder · B réviser ; effet : chiffre |
| 2 | D-334 | FIX-EXPORT (0.28.0) : horizon de remise à zéro dans le manifeste d'export, refus d'une archive qui ramènerait des données effacées (C-109; complète … | A garder · B réviser ; effet : données |
| 2 | D-406 | SYNC-0281a (0.28.1) : ADR 0018 M3, limite acceptée (reprise depuis l'instantané gaspillée). | A garder · B réviser ; effet : données |
| 2 | D-407 | SYNC-0281a (0.28.1) : ADR 0018 M4, limite acceptée (parties gardées par la 0.24.0). | A garder · B réviser ; effet : données |
| 2 | D-408 | SYNC-0281b (0.28.1) : e2e § 9.2 « séance iPhone → PC → édition PC → iPhone » en Vitest node. | A garder · B réviser ; effet : moteur |
| 2 | D-423 | IMPORT-029b (0.29.0) : lecture d'une photo par la façade OCR existante. | A garder · B réviser ; effet : moteur |
| 2 | D-431 | SUIVIS-029 (0.29.0) : export d'une 0.28.1 qui a reçu ces genres. | A garder · B réviser ; effet : données |
| 2 | D-466 | SYNC-0291 | A garder · B réviser ; effet : données |
| 2 | D-467 | SYNC-0291 | A garder · B réviser ; effet : données |
| 2 | D-609 | SHELL-0294c (C-127). | A garder · B réviser ; effet : données |
| 2 | D-632 | DATA-0295 (C-154) : aucune écriture à côté d'un fichier évincé. | A garder · B réviser ; effet : données |
| 2 | D-777 | SYNC-0302 (D-673, BL-039). | A garder · B réviser ; effet : moteur |
| 2 | D-838 | DATA-0305 (C-130, § 21.4) : aucune sauvegarde à l'effacement « Repartir de zéro », ni avant ni après. | A garder · B réviser ; effet : données |
| 2 | D-887 | SEANCE-0307 (C-067, relecture de confidentialité). | A garder · B réviser ; effet : données |
| 1 | D-281 | FIX-0241 (0.25.0) : plafond de 560 px des notices levé sur PC dans Corps. | A garder · B réviser ; effet : chiffre |
| 1 | D-335 | FIX-EXPORT (0.28.0) : plafond d'import des archives aligné sur 24 Mio, export refusé au-delà (C-136 ). | A garder · B réviser ; effet : chiffre |
| 1 | D-421 | IMPORT-029a (0.29.0) : rapprochement des noms avec la bibliothèque. | A garder · B réviser ; effet : chiffre |
| 1 | D-789 | IMPORT-0303 : chargement à la demande. | A garder · B réviser ; effet : chiffre |
| 1 | D-793 | EQUIP-0302 (D-674, BL-175). | A garder · B réviser ; effet : chiffre |
| 1 | D-873 | WIN-0306 (C-145, temporaire). | A garder · B réviser ; effet : chiffre |
| 1 | D-930 | SHELL-0311 (BL-136) : e2e des autres sous-écrans de Réglages et agent utilisateur iPhone par spec. | A garder · B réviser ; effet : chiffre |

Gardées sans question (à confirmer seulement) :

| Poids | D- | Résumé | Ce qu'Ali tranche |
|---|---|---|---|
| 12 | D-99 | I6-02 (0.13.0) : photos de progression. | à confirmer seulement : citée par D-130 d'Ali (déjà validée ?) |
| 11 | D-314 | FIX-0271 (0.27.0) : prise d'effet d'une cible nutritionnelle; une cible prévue n'est jamais battue par une décision prise avant sa date (constat … | à confirmer seulement : citée par D-318 d'Ali (déjà validée ?) |
| 9 | D-104 | I6-03 (0.14.0) : rejeu de séance et export complet. | à confirmer seulement : citée par D-150 d'Ali (déjà validée ?) |
| 8 | D-153 | I6-03b : migration 0014 (schéma 14). | à confirmer seulement : citée par D-150 d'Ali (déjà validée ?) |
| 7 | D-317 | PROG-04 (0.27.0) : rattachement automatique par le nom du jour. | à confirmer seulement : citée par D-318 d'Ali (déjà validée ?) |
| 7 | D-567 | DATA-0293 (C-072, Q-13 option B appliquée, recommandation sans risque : colonne additive, publiée, sans effet sur les lectures d'avant). | à confirmer seulement : citée par D-659 d'Ali (déjà validée ?) |
| 3 | D-215 | I6-05 : sauvegardes de l'ancien projet au schéma 17, révisable par Ali. | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-226 | I6-06 : sauvegardes de l'ancien projet sans déclencheur, au schéma 18 (complète D-215 d'I6-05, ligne non réécrite), révisable par Ali. | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-353 | FIX-COQUILLE (0.28.0) : dernière frontière d'erreur de la coquille, sans relance pendant une migration ni sur pilote empoisonné (C-114, C-115; D-326 … | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-354 | FIX-COQUILLE (0.28.0) : délai de 120 s pour les étapes de base au démarrage, sans « Réessayer » ni rechargement pendant ces étapes (C-115 ). | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-366 | SAUV-RUST (0.28.0) : la sauvegarde créée par une rotation ou une récupération n'est jamais purgée (C-137 ). | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-377 | SESS-01 (0.28.1) : « Retirer, ne plus proposer » propre à chaque appareil. | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-405 | SYNC-0281a (0.28.1) : ADR 0018 M2 corrigé, écrivain d'une ligne gardée noté à la lecture. | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-463 | SYNC-0291 | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-465 | SYNC-0291 | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-519 | SEANCE-0292 (C-072, § 13.4). | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-571 | DATA-0293 (§ 21.2 a). | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-584 | DATA-0293. | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-619 | SHELL-0294f (BL-150) : D-16 et § 21.2 mis en cohérence. | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-631 | DATA-0295 (C-153) : un seul accès de sécurité ouvert pour la racine de synchro. | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-637 | DATA-0295 (réserves de la relecture sync-icloud de la PR #223) : C-154 et C-153 resserrés. | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-642 | REL-0.29.5 (H-43, C-155) : un dossier sans synchro de dossier ne bloque pas la publication. | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-780 | SESS-0302 (D-658, BL-110). | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-805 | SYNC-0304 (BL-187, suite de D-796), avenant 40 de l'ADR 0011. | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-806 | SYNC-0304 (BL-187). | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-807 | SYNC-0304 (BL-187). | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-817 | SYNC-0305 (BL-189, trou 2). | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-819 | SYNC-0305 (BL-189). | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-862 | SHELL-0306 (C-149). | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-968 | RECUP-0311 (D-951) : un appareil resté au schéma 25 garde le rythme dans sync_unknown et le reprend à sa mise à jour; banc v25 ajouté. | à confirmer seulement (aucun effet visible repéré) |
| 1 | D-135 | FIX-0172 : relecture de sante après l'ouverture (automatisation « Lorsque Spartiate est ouverte »). | à confirmer seulement (aucun effet visible repéré) |
| 1 | D-919 | CLEAN-0311 : aucune table héritée dans le catalogue de production, comportement d'un journal distant ancien prouvé. | à confirmer seulement (aucun effet visible repéré) |
| 1 | D-977 | DATA-0311b (C-150) : vérification d'une sauvegarde ouverte immutable=1. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-280 | FIX-0241 (0.25.0) : colonnes de Progrès › Corps selon la largeur. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-329 | FIX-CONFID-IOS (0.28.0) : base, sauvegardes locales et journal exclus de la sauvegarde iCloud de l'iPhone (audit Claude C-152, C-147; applique D-99 … | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-336 | FIX-EXPORT (0.28.0) : textes de l'export, de l'import et de « Repartir de zéro » vrais et testés contre le code (C-107, C-108 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-355 | FIX-COQUILLE (0.28.0) : échec de chargement du bloc de signature seulement journalisé (C-116 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-367 | SAUV-RUST (0.28.0) : exclusion mutuelle des sauvegardes, restaurations, récupérations et mise de côté, refus « busy » sans attente (C-138, A-008, … | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-368 | SAUV-RUST (0.28.0) : l'échange et le retour arrière ne remplacent jamais une base présente (lien dur, repli sur renommage contrôlé) (C-138 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-369 | SAUV-RUST (0.28.0) : verrou par chemin de base et texte « busy » commun (C-138 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-394 | PROGRES (0.28.1) : graphiques en SVG accessibles, Recharts non importé. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-417 | BILAN-029 (0.29.0) : bilans archivés par recalcul, sans table. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-418 | BILAN-029 (0.29.0) : export Markdown du bilan. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-419 | IMPORT-029a (0.29.0) : format du bloc collé (§ 17.4). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-554 | NUTRI-0292. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-572 | DATA-0293 (BL-094, BL-031, BL-030). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-687 | SHELL-0299 (D-649, BL-168) : le fichier exporté s'appelle spartiate-journaux-AAAAMMJJ-HHMM.txt. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-715 | DEC-0301 (D-707) : la hauteur des ratios est celle du profil; à défaut, la dernière hauteur importée de Santé. | à confirmer seulement : citée par D-707 d'Ali (déjà validée ?) |
| 0 | D-720 | PROG-0301a (D-701, D-719) : le sous-onglet Corps › Santé dit qu'aucune valeur n'est importée. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-775 | SYNC-0302 (D-673, BL-039). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-784 | SESS-0302 (D-658, BL-110). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-785 | SESS-0302 (D-658, BL-110). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-786 | IMPORT-0303 (D-676, avis de l'architecte) : dépendance et chargement de pdf.js. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-787 | IMPORT-0303 : limites et refus. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-788 | IMPORT-0303 : reconstruction des lignes. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-790 | IMPORT-0303 : preuve sur l'appareil. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-818 | SYNC-0305 (BL-189, retouche de la revue de SYNC-0304). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-835 | H18-0305. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-837 | DATA-0305 (C-127, § 21.3 b) : nom du fichier d'export au jour local. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-871 | WIN-0306 (C-143). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-890 | NUTRI-0307 (C-068, § 18.6 c). | à confirmer seulement (aucun effet visible repéré) |

### écrans (86 : 43 à trancher, 43 à confirmer seulement)

| Poids | D- | Résumé | Ce qu'Ali tranche |
|---|---|---|---|
| 11 | D-645 | CLEAN-0297 (C-085) : 22 traducteurs de plus typés comme catalogText, par leur corps d'origine. | A garder · B réviser ; effet : moteur, synchro, données, chiffre, écran |
| 8 | D-1030 | Places des 185 éléments sans place évidente dans la spec du 07/12 (inventaires UI-0320, champ decision). | A garder · B réviser ; effet : moteur, synchro, écran |
| 8 | D-1075 | Calculateur de disques (PLATES-0330, BL-206, met en œuvre D-1024). | A garder · B réviser ; effet : moteur, schéma, chiffre, écran |
| 6 | D-223 | I6-06 : écrans du cardio (sans maquette : motifs de Progrès › Corps, AGENTS.md). | A garder · B réviser ; effet : schéma, données |
| 5 | D-144 | FIX-0173 : petites suites. | A garder · B réviser ; effet : synchro, écran |
| 5 | D-390 | PROGRES-a (0.28.1) : volume affiché sans plage cible (§ 17.1 « vs plage »). | A garder · B réviser (déjà marquée « à trancher ») ; effet : écran |
| 4 | D-101 | I6-02 (0.13.0) : écran Corps et sélecteur d'image. | A garder · B réviser ; effet : synchro |
| 4 | D-279 | FIX-0242 (0.25.0) : échec de l'action « Pris » durable et visible. | A garder · B réviser ; effet : données, écran |
| 4 | D-716 | DEC-0301 (D-705) : tendance d'une zone, seuil « stable » de 0,5 cm, au moins 2 mesures sur 14 jours, sens par objectif. | A garder · B réviser ; effet : données, chiffre |
| 4 | D-970 | SHELL-0311b (C-085) : tProgression typé de bout en bout. | A garder · B réviser ; effet : moteur, chiffre |
| 4 | D-978 | DATA-0311b (C-134) : couleurs fixes de l'appairage en jetons de tokens.css; secrets effacés quand le dessin du QR échoue. | A garder · B réviser ; effet : données, écran |
| 3 | D-341 | FIX-SAISIE-NUTRI (0.28.0) : correction des grammes d'une entrée sans perte de précision (C-032 ). | A garder · B réviser ; effet : données, écran |
| 3 | D-508 | SEANCE-0292 (C-007). | A garder · B réviser ; effet : moteur, chiffre |
| 3 | D-612 | SHELL-0294d (journal, diagnostic, marqueur). | A garder · B réviser ; effet : moteur |
| 3 | D-972 | SHELL-0311b relecture : un champ de saisie ne se préremplit jamais par un formateur d'affichage à milliers. | A garder · B réviser ; effet : moteur, écran |
| 2 | D-395 | NUTRI-b (0.28.1) : imputation affichée avec son incertitude (§ 15.1, C-194). | A garder · B réviser ; effet : chiffre, écran |
| 2 | D-404 | BLESSURES-b (0.28.1) : check-in tous les 14 jours (§ 10.2). | A garder · B réviser ; effet : chiffre, écran |
| 2 | D-593 | SHELL-0294a (C-135, § 18.5 b, D-480, BL-161). | A garder · B réviser ; effet : chiffre, écran |
| 2 | D-601 | SHELL-0294b (C-156, C-146). | A garder · B réviser ; effet : écran |
| 2 | D-608 | SHELL-0294c (C-126, § 18.3 a). | A garder · B réviser ; effet : écran |
| 2 | D-639 | SHELL-0295 (C-076) : unités, locale et séparateurs par src/i18n/units.ts. | A garder · B réviser ; effet : écran |
| 2 | D-718 | DEC-0301 (D-706, D-707, D-708) : calculs de symétrie, de rythme par mois, de poids et de période. | A garder · B réviser ; effet : chiffre |
| 2 | D-719 | DEC-0301 (D-701, D-702, D-709) : onglet retenu, plateformes de Corps › Mesures et saisie guidée. | A garder · B réviser ; effet : écran |
| 2 | D-730 | PROG-0301b (D-711, D-716, D-718) : entrées et arrondis des calculs de Corps › Mesures. | A garder · B réviser ; effet : chiffre |
| 2 | D-855 | SHELL-0306 (C-106). | A garder · B réviser ; effet : données |
| 1 | D-340 | FIX-PLANCHER (0.28.0) : cible du jour (dayTargetFor, D-270) au tableau de bord et au graphique (C-088 ). | A garder · B réviser ; effet : écran |
| 1 | D-399 | COQUILLE-PC-b (0.28.1) : barre latérale PC rétractable, repli non persisté (§ 18.1). | A garder · B réviser ; effet : écran |
| 1 | D-459 | COQUILLE-0291 (BL-119) : disposition PC décidée par le système, fenêtre minimale 800 × 360. | A garder · B réviser ; effet : chiffre |
| 1 | D-515 | SEANCE-0292 (C-022). | A garder · B réviser ; effet : chiffre |
| 1 | D-523 | SEANCE-0292 (C-082). | A garder · B réviser ; effet : écran |
| 1 | D-533 | DATA-0292 (BL-138). | A garder · B réviser ; effet : écran |
| 1 | D-559 | NUTRI-0292. | A garder · B réviser ; effet : écran |
| 1 | D-606 | SHELL-0294c (C-120, C-121, C-122). | A garder · B réviser ; effet : écran |
| 1 | D-714 | DEC-0301 (D-710) : le rappel des mesures est une famille de notification iPhone neuve, « measurement », sur le modèle du rappel des blessures. | A garder · B réviser ; effet : écran |
| 1 | D-721 | PROG-0301a (D-121, D-701) : le bouclier des photos suit le sous-onglet Photos. | A garder · B réviser ; effet : écran |
| 1 | D-770 | NOTIF-0302 (D-765) : écran ouvert par chaque notification. | A garder · B réviser ; effet : écran |
| 1 | D-783 | SESS-0302 (D-658, BL-110). | A garder · B réviser ; effet : écran |
| 1 | D-853 | SHELL-0306 (C-120, C-121). | A garder · B réviser ; effet : écran |
| 1 | D-872 | WIN-0306 (C-145, lecteur). | A garder · B réviser ; effet : écran |
| 1 | D-884 | SEANCE-0307 (C-009). | A garder · B réviser ; effet : chiffre |
| 1 | D-920 | CLEAN-0311 (BL-004, C-132) : catalogues de textes hérités retirés de fr.ts. | A garder · B réviser ; effet : écran |
| 1 | D-1099 | Eau : affichage. | A garder · B réviser ; effet : écran |
| 1 | D-1153 | RESUME-0340 : texte préparé à l'ouverture du bloc, copié sans attente dans le clic. | A garder · B réviser ; effet : écran |

Gardées sans question (à confirmer seulement) :

| Poids | D- | Résumé | Ce qu'Ali tranche |
|---|---|---|---|
| 13 | D-296 | ERGO-03 (0.26.0) : « Fixer ma cible » replié, vide, et confirmation devant une cible future. | à confirmer seulement : citée par D-502 d'Ali (déjà validée ?) |
| 5 | D-1001 | SYNC-0314 : une seule phrase complète d'attente prolongée par écran. | à confirmer seulement : citée par D-1005 d'Ali (déjà validée ?) |
| 3 | D-595 | SHELL-0294a (BL-136). | à confirmer seulement (aucun effet visible repéré) |
| 2 | D-331 | FIX-CONFID-IOS (0.28.0) : masquage des valeurs corporelles dans le journal technique, TS et Rust (C-151, C-140; § 22 ). | à confirmer seulement (aucun effet visible repéré) |
| 1 | D-295 | ERGO-03 (0.26.0) : cible à venir dans Stratégie. | à confirmer seulement : citée par D-501 d'Ali (déjà validée ?) |
| 1 | D-592 | SHELL-0294a (C-135, § 18.1 b, D-480). | à confirmer seulement (aucun effet visible repéré) |
| 1 | D-596 | SHELL-0294a (bundle de départ, règle « le départ ne grossit jamais »). | à confirmer seulement (aucun effet visible repéré) |
| 1 | D-605 | SHELL-0294c (C-119, § 18.2 c, C-131 en partie). | à confirmer seulement (aucun effet visible repéré) |
| 1 | D-751 | CORPS-0301c (BL-179, D-704, D-705, D-706, D-719) : disposition de Corps › Mesures. | à confirmer seulement (aucun effet visible repéré) |
| 1 | D-753 | CORPS-0301c (BL-179, D-706, D-707, D-745) : textes des repères, du poids et du pointillé. | à confirmer seulement (aucun effet visible repéré) |
| 1 | D-874 | WIN-0306 (C-146, revue). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-330 | FIX-CONFID-IOS (0.28.0) : suppression sûre des photos et texte exact (C-089 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-344 | FIX-SAISIE-NUTRI (0.28.0) : saisie des nombres en français, jour courant relu, formulaire protégé (C-095 à C-098 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-371 | A11Y (0.28.0) : bordure des contrôles contrastée; interrupteur éteint clair porté à 3:1 (C-112; consigne d'Ali du 21/11). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-432 | IOS-029a (0.29.0) : verrou Face ID / code activable sur l'iPhone (§ 10.2, § 22, H-17; lève l'activation différée de D-37 pour l'iPhone, lot 0.29.0 … | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-434 | IOS-029a (0.29.0) : texte d'usage Face ID réécrit. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-435 | IOS-029b (0.29.0) : essai Apple Intelligence par un plugin séparé apple-intelligence (spike sans engagement). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-439 | MEDIA-03 (0.29.0) : mention « pictogramme » et texte alternatif. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-440 | MEDIA-03 (0.29.0) : pictogrammes validés par liste blanche (revue à froid). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-443 | TECH-01 CLEAN-03 (0.29.0) : scénarios à texte long sur workout.notes. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-524 | SEANCE-0292 (C-080). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-528 | SEANCE-0292 (C-083). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-534 | DATA-0292 (BL-138). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-545 | NUTRI-0292. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-549 | NUTRI-0292. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-578 | DATA-0293 (C-118). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-600 | SHELL-0294b (C-159, H-32). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-607 | SHELL-0294c (C-074, C-075, C-124). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-614 | SHELL-0294e (BL-116). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-626 | SHELL-0294f (§ 18.4 b, C-194) : icônes de l'app générées par script depuis content/brand/spartiate.svg. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-686 | SHELL-0299 (D-649, BL-168) : les cinq renvois « Plus › Logs » de src/i18n/fr.health.ts restent jusqu'à la PR du module santé. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-692 | NUTRI-0299 (D-649) : les renvois des textes de Santé au journal technique donnent les deux chemins. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-731 | PROG-0301b (D-706, D-718) : bornes des périodes de la courbe. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-732 | PROG-0301b (D-707, D-715, D-718) : valeur et évolution d'un ratio. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-734 | PROG-0301b (D-713) : lecture du rythme et dates après aujourd'hui. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-752 | CORPS-0301c (BL-179, D-704, D-705, D-716) : silhouette, pastilles et couleurs. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-754 | CORPS-0301c (BL-179, D-709) : conseils de placement du mètre de la saisie guidée. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-801 | GEST-0303 (D-653, BL-169). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-804 | FIX-0304 (BL-188). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-859 | SHELL-0306 (D-810, C-188). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-1019 | Maquettes validées par Ali. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-1151 | RESUME-0340 : texte du résumé rendu dans src/i18n/weekSummaryText.ts, modèle pur dans src/domain. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-1152 | RESUME-0340 : copie par navigator.clipboard.writeText, repli par execCommand('copy') sur une zone de texte hors écran … | à confirmer seulement (aucun effet visible repéré) |

### CI et outillage (103 : 48 à trancher, 55 à confirmer seulement)

| Poids | D- | Résumé | Ce qu'Ali tranche |
|---|---|---|---|
| 11 | D-618 | SHELL-0294f (BL-149, D-490) : revue par thème des choix prudents, produite par script. | A garder · B réviser ; effet : moteur, synchro, schéma, données |
| 9 | D-635 | DATA-0295 (§ 23.1 c, H-18) : tests de parité Wasm / plugin natif. | A garder · B réviser ; effet : moteur, synchro, schéma |
| 7 | D-740 | STR-0300 (BL-174, D-675, D-679). | A garder · B réviser ; effet : moteur, schéma, chiffre |
| 7 | D-832 | H18-0305 (§ 23.1 c, H-18; réponse d'Ali à Q-47, ex-Q-5). | A garder · B réviser ; effet : synchro, schéma, chiffre |
| 6 | D-222 | I6-06 : GPS sur l'iPhone par le plugin OFFICIEL Tauri geolocation, au premier plan seulement (passe architect, décision de l'agent révisable par Ali). | A garder · B réviser ; effet : synchro, écran |
| 6 | D-598 | SHELL-0294b (C-158, BL-129, § 19.3 a, § 19.4 a). | A garder · B réviser ; effet : synchro, données |
| 6 | D-848 | DATA-0305b (BL-122) : écrivain noté au changement d'époque, tests de non-régression. | A garder · B réviser ; effet : synchro, schéma |
| 6 | D-910 | CLEAN-0310 (CLEAN-03, D-813) : suppression du code mort hérité sans importeur de production, avec ses tests. | A garder · B réviser ; effet : schéma, données |
| 6 | D-917 | CLEAN-0311 (D-915, CLEAN-03, BL-133) : dépôts hérités goals et spaces retirés de Repositories. | A garder · B réviser ; effet : schéma, données, chiffre |
| 5 | D-77 | Client Open Food Facts en Rust (I4-05, mission de nuit du 2026-11-08). | A garder · B réviser ; effet : synchro |
| 5 | D-274 | PROG-01 (0.24.0) : exception chiffrée au bundle de départ (choix prudent, révisable par Ali; D-264 (3), D-265). | A garder · B réviser ; effet : schéma, chiffre |
| 5 | D-615 | SHELL-0294e (BL-137, BL-167). | A garder · B réviser ; effet : moteur, schéma |
| 5 | D-624 | SHELL-0294f (BL-148) : matrice et ADR 0014 mises à jour par des constats déjà consignés, jamais par une lecture de code (D-36). | A garder · B réviser ; effet : synchro, écran |
| 5 | D-628 | SHELL-0294f (BL-030) : réintégration en échec au démarrage, vérifiée par test. | A garder · B réviser ; effet : synchro, données |
| 5 | D-655 | TECH-0298 (CLEAN-03, BL-133) : plafond du banc legacy, 6 fichiers de plus sur le schéma Spartiate. | A garder · B réviser ; effet : schéma, chiffre |
| 5 | D-921 | CLEAN-0311 (C-133, BL-042) : modules sans importeur de production retirés ou gardés. | A garder · B réviser ; effet : synchro, données |
| 4 | D-122 | FIX-0171 : mise en œuvre de D-121. | A garder · B réviser ; effet : données, écran |
| 4 | D-287 | ERGO-02b (0.25.0) : préchargement sans polyfill et sans blocs du départ entre eux (passe architect). | A garder · B réviser ; effet : moteur, chiffre |
| 4 | D-321 | DOC-PRIV (0.28.0) : retrait des données réelles d'Ali des fichiers suivis (C-165; applique D-318 (5)). | A garder · B réviser ; effet : données, écran |
| 4 | D-591 | CONTENT-0293 (BL-126). | A garder · B réviser (déjà marquée « à trancher ») ; effet : durée, texte long |
| 4 | D-617 | SHELL-0294e (C-084, BL-145, BL-100, BL-105, BL-042, C-167). | A garder · B réviser ; effet : synchro |
| 4 | D-640 | SHELL-0295 (A-004) : tests sans référence partagée nulle, captures sans pause fixe. | A garder · B réviser ; effet : moteur, chiffre |
| 4 | D-656 | TECH-0298 (CLEAN-03) : kit sans appareil simulé, valeurs littérales gardées. | A garder · B réviser ; effet : schéma |
| 4 | D-852 | SHELL-0306 (C-162, § 22). | A garder · B réviser ; effet : schéma |
| 3 | D-282 | FIX-0241 (0.25.0) : pluriels français des compteurs. | A garder · B réviser ; effet : chiffre, écran |
| 3 | D-611 | SHELL-0294d (BL-002, BL-144, CSP). | A garder · B réviser ; effet : moteur |
| 3 | D-926 | SHELL-0311 (C-141, § 22 a) : plugin Speech retiré, app_settings_open en module neutre. | A garder · B réviser ; effet : données |
| 3 | D-928 | SHELL-0311 (A-004) : pauses des tests sur signal, plafonds inscrits. | A garder · B réviser ; effet : moteur, chiffre |
| 3 | D-971 | SHELL-0311b (C-084, D-809, D-857) : mètres et nombres à milliers. | A garder · B réviser ; effet : moteur, chiffre |
| 2 | D-400 | COQUILLE-PC-c (0.28.1) : Dynamic Type iOS par font: -apple-system-body (§ 18.6, C-113, D-372). | A garder · B réviser ; effet : chiffre, écran |
| 2 | D-401 | COQUILLE-PC (0.28.1) : zoom PC 150 % (§ 18.6) non testé, à examiner par Ali. | A garder · B réviser ; effet : chiffre, écran |
| 2 | D-610 | SHELL-0294c (BL-143, BL-164, BL-033 et bundle de départ). | A garder · B réviser ; effet : chiffre |
| 2 | D-634 | DATA-0295 (BL-005) : cause de la copie de conflit state 2.spx écrite comme hypothèse H-42. | A garder · B réviser ; effet : données |
| 2 | D-636 | DATA-0295 (BL-166) : trois tests de non-régression de resolveInflight, verts d'emblée. | A garder · B réviser ; effet : moteur |
| 2 | D-643 | CLEAN-0296 (§ 18.4 b) : le --check des icônes est lancé par la CI. | A garder · B réviser ; effet : chiffre |
| 2 | D-831 | CI-0305 (BL-161 à BL-163). | A garder · B réviser ; effet : moteur |
| 2 | D-925 | SHELL-0311 (C-162, § 22 b) : la console de logDesktopFailure ne montre que des codes déclarés. | A garder · B réviser ; effet : chiffre |
| 1 | D-105 | CI : projet dom à 2 workers (12/11/2026). | A garder · B réviser ; effet : écran |
| 1 | D-363 | TESTS-FIGES (0.28.0) : seuil de couverture de src/domain/training à 90 % (C-170, § 11.6 ). | A garder · B réviser ; effet : chiffre |
| 1 | D-372 | A11Y (0.28.0) : Dynamic Type iOS reporté en 0.28.1, avec capture CI et constat d'Ali (C-113, H-19a ). | A garder · B réviser ; effet : écran |
| 1 | D-437 | MEDIA-03 (0.29.0) : gabarit unique des pictogrammes (D-413). | A garder · B réviser ; effet : chiffre |
| 1 | D-483 | CI-0292 (BL-104) : erreur de codesign -d affichée; signature de l'installeur PC toujours dans le job de build. | A garder · B réviser ; effet : écran |
| 1 | D-488 | CI-0292 (C-193) : scénarios e2e et scènes visuelles écrits sans exécution locale. | A garder · B réviser ; effet : chiffre |
| 1 | D-641 | SHELL-0295 (BL-044) : relevé des marqueurs de tests et couverture par module, par script. | A garder · B réviser ; effet : chiffre |
| 1 | D-829 | CI-0305 (§ 23.1 e). | A garder · B réviser ; effet : écran |
| 1 | D-863 | SHELL-0306 : C-162 retiré de la 0.30.6, D-852 annulée. | A garder · B réviser ; effet : chiffre |
| 1 | D-893 | NUTRI-0307 (BL-101, BL-105). | A garder · B réviser ; effet : chiffre |
| 1 | D-911 | CLEAN-0310 : faux positifs de l'inventaire du banc legacy écartés un à un. | A garder · B réviser ; effet : chiffre |

Gardées sans question (à confirmer seulement) :

| Poids | D- | Résumé | Ce qu'Ali tranche |
|---|---|---|---|
| 3 | D-484 | CI-0292 (C-161) : le script de préparation A9 (prepare-a9.mjs) retiré. | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-531 | DATA-0292 (BL-138, D-489). | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-535 | DATA-0292 (BL-138, compensation du bundle de départ). | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-564 | REL-0.29.2 (complément d'audit, D-489). | à confirmer seulement (aucun effet visible repéré) |
| 3 | D-856 | SHELL-0306 (BL-145). | à confirmer seulement (aucun effet visible repéré) |
| 1 | D-604 | SHELL-0294b (bundle de départ, règle « le départ ne grossit jamais »). | à confirmer seulement (aucun effet visible repéré) |
| 1 | D-646 | CLEAN-0297 (C-085) : la garde des traducteurs voit un alias de type local. | à confirmer seulement (aucun effet visible repéré) |
| 1 | D-717 | DEC-0301 (D-707, D-678, D-696) : point d'arrêt, les repères des ratios sont validés par Ali avant toute publication. | à confirmer seulement : citée par D-707 d'Ali (déjà validée ?) |
| 1 | D-980 | DATA-0311b (C-148) : code mort de src-tauri/src/sync/ | à confirmer seulement (aucun effet visible repéré) |
| 1 | D-991 | CI-0311c (C-179, Q-53 A = D-986) : le plancher du nombre de tests est un relevé versionné, scripts/ci/test-counts-baseline.json, pas la comparaison … | à confirmer seulement (aucun effet visible repéré) |
| 1 | D-993 | CI-0311c (§ 22 d, Q-54 A = D-987, D-360, D-827) : build-windows.yml compte quatre jobs, garde, windows, sign, publish. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-302 | MEDIA-02 : réduction des images web par un script Node sans dépendance (révisable par Ali). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-358 | CI-PUB (0.28.0) : actions des workflows de publication figées par SHA, identiques à tests.yml, test statique (C-166 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-359 | CI-PUB (0.28.0) : job « garde » : aucun build ni signature sur tag sans « suite verte » verte sur le SHA (C-172 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-360 | CI-PUB (0.28.0) : signature de l'installeur dans un job distinct reportée en 0.28.1, trace SHA-256 avant --clobber (C-172 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-361 | CI-PUB (0.28.0) : cargo-audit en version fixée, npm audit du graphe livré, cache iOS en lecture seule sur tag (C-175, C-174 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-362 | TESTS-FIGES (0.28.0) : un test qui fige un défaut non corrigé reste tel quel, listé, et est réécrit par le ticket de correction (C-168 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-370 | A11Y (0.28.0) : anneau de focus unique et contrasté dans les deux thèmes (C-111 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-373 | A11Y (0.28.0) : captures visuelles produites en CI par paires, sans image de référence à régénérer. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-375 | NETTOYAGE (0.28.1) : une source d'image réduite est vérifiée en entier par validate-content (BL-011 ). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-436 | IOS-029b (0.29.0) : preuves à apporter par la CI iOS avant le constat d'Ali. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-441 | MEDIA-03 (0.29.0) : licence des pictogrammes. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-444 | TECH-01 DEP-01 (0.29.0) : mises à jour sûres du lockfile seulement. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-446 | TECH-01 DEP-01 (0.29.0) : cargo audit en CI. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-454 | Lot 0.29.1 : ordre de travail. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-458 | Lot 0.29.1 : statuts du registre remis à jour par un audit en lecture seule. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-460 | TECH-0291 (BL-130) : SDK iOS 26 prouvé en CI. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-461 | TECH-0291 (BL-134) : cargo audit bloquant seulement sur le graphe livré; D-446 corrigée. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-482 | CI-0292 (C-173) : documentation alignée sur le déclenchement réel de tests.yml. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-485 | CI-0292 (C-178) : fuseau des tests fixé à Europe/Paris. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-486 | CI-0292 (BL-043) : avis de licence tiers livrés. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-487 | CI-0292 (A-005) : résumé du job cargo audit à chaque run. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-579 | DATA-0293 (BL-041). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-589 | CONTENT-0293 (BL-010). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-597 | SHELL-0294a (écart de preuve rouge, relecture à froid). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-622 | SHELL-0294f (BL-150) : versions du § 25.2 mises en cohérence avec D-58. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-623 | SHELL-0294f (BL-150) : renvois à docs/PRD.md mis en cohérence avec D-49. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-625 | SHELL-0294f (BL-165) : corps des six anciennes publications réécrits par le workflow. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-679 | DEC-0299 (D-675, relecture à froid) : le contrôle « git grep -i fitnessvolt vide » porte sur le code, le contenu, les tests et docs/licences.md. | à confirmer seulement : citée par D-695 d'Ali (déjà validée ?) |
| 0 | D-824 | CI-0305 (C-160, § 19.4 b). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-825 | CI-0305 (C-160). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-826 | CI-0305 (C-179). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-827 | CI-0305 (§ 22 d, D-360 maintenue). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-828 | CI-0305 (§ 23.1 g, C-167, BL-137). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-830 | CI-0305 (A-004). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-854 | SHELL-0306 (C-131). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-858 | SHELL-0306 (D-810, C-188). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-861 | SHELL-0306 (D-810, C-188). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-875 | WIN-0306 (preuve smoke). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-927 | SHELL-0311 (BL-145) : la garde des couches voit les tests de features qui franchissent db/drivers et platform/tauri. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-929 | SHELL-0311 (C-176) : recensement des tests qui se recalculent. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-931 | SHELL-0311, passe code-reviewer : trois correctifs de relecture. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-992 | CI-0311c : le contrôle est une étape bloquante du job « suite verte » (test-counts.mjs check counts scripts/ci/test-counts-baseline.json), après « … | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-994 | CI-0311c : lancement manuel de build-windows.yml, l'artefact devient Spartiate-windows-unsigned; sign et publish ne tournent jamais hors tag. | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-995 | CI-0311c : la signature en job distinct ne se prouve que par le prochain vrai tag (v0.31.2); retour arrière = annuler le commit « CI-0311c : … | à confirmer seulement (aucun effet visible repéré) |

<!-- revue-choix-prudents:fin -->
