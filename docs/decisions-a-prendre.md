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

Q-72 à Q-80 tranchées par Ali le 15/12 : A partout sauf Q-77 B (D-1190 à D-1198).

Q-81 à Q-123 tranchées par Ali le 15/12 : A partout sauf Q-87 A et a, Q-89 (valeurs publiées vérifiées sur les sources), Q-91 B, Q-92 B (D-1216 à D-1258).

Q-124 à Q-134 (textes du résumé, lien vidéo, programmes) tranchées par Ali le 15/12 : A partout (D-1280 à D-1290) ; Q-127 : source d’origine du PPL en archive.

Q-135 (semaine 1 après la séance effort maximal) tranchée par Ali le 16/12 : A (D-1296).

Q-136 à Q-149 (succès, myo-reps, vidéos, productivité des tests, programmes connus) tranchées par Ali le 17/12 : A partout sauf Q-142 B, Q-143 B, Q-145 B (D-1310 à D-1323).

Q-150 à Q-152 (départ prudent, saisie G/D, mini-séries sur la fiche) tranchées par Ali le 18/12 : A, A, A (D-1325 à D-1327).

Q-153 à Q-169 (succès, récupération, nutrition, entraînement) tranchées par Ali le 18/12 : A, B, A, B, B, B, B, B, B, B, B, B, C, A, B, A, B (D-1331 à D-1347).

Q-170 à Q-175 et Q-177 à Q-182 tranchées par Ali le 22/12 : C (nouveau choix), A, A, B, B, A, A, B, A, A, A, B (D-1350 à D-1361). Q-176 (deux séances effort maximal rapprochées) retirée le 19/12 avant d'être posée : couverte par D-1343.

Q-183 et Q-213 à Q-216 tranchées par Ali le 22/12 : B partout (D-1364 à D-1368 ; Q-213 à Q-216 posées dans la session).

## Questions ouvertes (22/12)

Réponse attendue sous la forme « Q-184 : A » (Q-184 et suivantes). Rien n'est codé tant qu'elle n'est pas tranchée (D-1110).

### Relecture d’ergonomie (22/12, docs/ERGO-2212.md)

Q-184 à Q-212. Aucune ne bloque une publication (D-1363).

**Q-184 — Affichage d'une série pendant la séance (LOT 5, D-191, D-244, D-1021).** Aujourd'hui, les − / + des répétitions s'affichent sous la charge, et chaque série à venir garde tous ses champs. Le LOT 5 du 07/12 demandait une ligne par série ; ce point n'a pas été livré, alors que BL-202 est noté « fait ».
- **A (codé)** : rien ne change. Ce que ça change pour toi : risque de changer les répétitions en croyant changer la charge ; 4 séries dépassent un écran.
- **B** : la série en cours reste en grand, avec « − charge + » sur une ligne et « − répétitions + » sur la suivante ; RIR et type en petit dessous ; les autres séries sur une ligne (n°, cible, valeurs), à toucher pour les ouvrir. Ce que ça change pour toi : tout l'exercice tient à l'écran, un seul bouton rouge ; noter une série à l'avance demande un tap de plus.
- **C** : le LOT 5 à la lettre : toutes les séries sur une ligne avec ✓, − / + sur la série en cours, type par appui long. Ce que ça change pour toi : le plus compact ; champs plus étroits à 440 px, et l'appui long se devine moins.
- Recommandation : **B** (gros chiffres lisibles entre deux séries, et le bon bouton au bon endroit). Si tu gardes A, le mauvais placement des − / + reste à corriger comme un défaut.

**Q-185 — Valider une série sans avoir touché « Accepter » (règle « rien n'est rempli sans ton accord »).** Aujourd'hui, la proposition est affichée mais les champs restent vides ; « Valider la série » est refusé tant que tu n'as pas accepté ou tapé des valeurs.
- **A (codé)** : garder. Ce que ça change pour toi : 4 taps pour 3 séries conformes à la proposition.
- **B** : les champs montrent les valeurs proposées en grisé ; « Valider la série » les enregistre et vaut « Accepter ». « Modifier » et « Refuser » restent. Ce que ça change pour toi : 3 taps au lieu de 4 ; risque de valider une valeur que tu n'as pas faite si tu ne regardes pas.
- **C** : garder la règle, mais dire « Accepte la proposition ou indique tes répétitions. » Ce que ça change pour toi : même nombre de taps, message clair.
- Recommandation : **B**, le grisé montrant que rien n'est encore noté. L'échauffement ajouté par « Accepter » est à préciser dans le ticket ; relecture coach-sportif.

**Q-186 — Séries suivantes quand rien n'est pré-rempli.** Séance libre, proposition refusée ou première fois : après 2 × 17,5 kg × 10, la série 2 est vide.
- **A (codé)** : tout retaper. Ce que ça change pour toi : 3 taps et 3 à 5 touches par série.
- **B** : reprendre la charge et les répétitions de la série que tu viens de valider, dans les seuls champs vides du même exercice (jamais depuis un échauffement). Ce que ça change pour toi : 1 tap si tu refais pareil, 2 pour une répétition de moins ; risque de valider 10 alors que tu as fait 9.
- **C** : reprendre la charge seule. Ce que ça change pour toi : les répétitions restent toujours un chiffre que tu as saisi ; 2 taps et 1 à 2 touches.
- Recommandation : **B**. Affichage de saisie seulement : aucun calcul du moteur ne change ; relecture coach-sportif.

**Q-187 — Moment du ressenti Facile / Juste / Dur (D-474, D-1021).** Aujourd'hui, il est au-dessus des séries, et l'exercice se replie juste après la dernière.
- **A (codé)** : garder. Ce que ça change pour toi : 2 taps et un retour en arrière ; le ressenti est facile à oublier, alors que « Dur » retient la hausse suivante.
- **B** : après la dernière série, poser la question dans la barre de repos (« Développé couché : Facile · Juste · Dur »), sans bloquer ; elle disparaît à la série suivante. Le ressenti reste modifiable dans l'exercice, sous les séries. Ce que ça change pour toi : 1 tap, sous le pouce, pendant le repos.
- **C** : le placer sous les séries et ne replier l'exercice qu'une fois le ressenti donné ou l'exercice suivant touché. Ce que ça change pour toi : 1 tap, mais l'ouverture automatique attend, ce qui modifie D-1021.
- Recommandation : **B** (garde D-1021 intacte).

**Q-188 — Haut de l'écran de séance (LOT 5).** Aujourd'hui, repos par défaut, forme, récupération et vignettes passent avant le premier exercice ; les vignettes répètent la liste des exercices.
- **A (codé)** : garder. Ce que ça change pour toi : du défilement avant la première série ; chrono invisible ensuite.
- **B** : sur iPhone, une ligne fixe en haut (nom, chrono, séries faites, Pause) ; repos par défaut dans un menu ⋯ ; vignettes retirées, car la liste repliée sert déjà à changer d'exercice et l'appui long à les réordonner. PC inchangé. Ce que ça change pour toi : le premier exercice remonte, le chrono reste visible ; la ligne fixe prend environ 50 px.
- **C** : seulement retirer les vignettes sur iPhone. Ce que ça change pour toi : moins de doublon, chrono toujours perdu en défilant.
- Recommandation : **B** (retirer les vignettes demande une D- qui les nomme, D-1012).

**Q-189 — Après « Valider », où va l'écran.** Aujourd'hui, il ne défile qu'au changement d'exercice ; la série suivante peut passer sous la barre de repos.
- **A (codé)** : garder. Ce que ça change pour toi : un défilement de temps en temps, une main sur le téléphone.
- **B** : après chaque validation, amener la série suivante entière juste au-dessus de la barre de repos, sans ouvrir le clavier, et y écrire la suite (« ensuite : série 3, 70 kg »). Ce que ça change pour toi : le bouton « Valider » est toujours au même endroit, sous le pouce ; l'écran bouge seul (sans animation si tu as réduit les animations).
- Recommandation : **B**, après ton constat 1 sur l'iPhone.

**Q-190 — Ajouter un repas et scanner (LOT 2, D-1030).** Aujourd'hui, « + Repas » est une ligne à déplier, le code-barres est dans la recherche, et les mots diffèrent entre Aujourd'hui et le Journal.
- **A (codé)** : garder. Ce que ça change pour toi : 4 taps pour un aliment ou un code-barres depuis Aujourd'hui.
- **B** : un vrai bouton « + Repas » qui ouvre directement la recherche (habituels, récents, favoris) ; en haut, sur une ligne : Scanner (iPhone), Ajout rapide, Repas rapides, Recettes. Même chose pour « + Ajouter » du Journal. Ce que ça change pour toi : 3 taps au lieu de 4 pour un aliment et pour un code-barres ; Ajout rapide reste à 3.
- **C** : garder le menu, y ajouter « Scanner » et utiliser les mêmes mots des deux côtés. Ce que ça change pour toi : code-barres en 3 taps, aliment toujours en 4.
- Recommandation : **B** (la recherche est l'entrée la plus fréquente). Elle remplace le menu du LOT 4 par une ligne de choix.

**Q-191 — Plusieurs aliments d'un même repas (D-396, D-560).** Aujourd'hui, « Ajouter au journal » ferme la recherche ; l'assiette l'évite si tu y penses avant.
- **A (codé)** : garder. Ce que ça change pour toi : 4 taps pour chaque aliment suivant.
- **B** : après « Ajouter au journal », rester dans la recherche, champ vidé, avec « Ajouté : riz, 220 g · Annuler » et un bouton « Terminé ». Ce que ça change pour toi : 2 taps par aliment suivant ; un tap de plus pour sortir quand tu n'ajoutes qu'un aliment.
- **C** : garder la fermeture, ajouter un second bouton « Ajouter et continuer » (Maj + Entrée sur PC, comme la maquette). Ce que ça change pour toi : tu choisis à chaque fois ; un bouton de plus sur la fiche, qui en a déjà quatre.
- Recommandation : **B**. L'assiette reste, pour créer une recette.

**Q-192 — Ordre du Journal et liste des repas (LOT 4, maquette PC-Journal).** Aujourd'hui : restes, état, « Journée complète », + Ajouter, puis les aliments un par un avec deux boutons chacun.
- **A (codé)** : garder. Ce que ça change pour toi : il faut défiler pour voir ce que tu as mangé.
- **B** : restes, + Ajouter, aliments groupés par moment (matin, midi, après-midi, soir) avec le total de chacun, puis « Journée complète » en bas. Toucher un aliment ouvre la correction, où se trouve « Supprimer ». La fiche d'ajout prend la place de la liste. Ce que ça change pour toi : une ligne ou deux par aliment, total par repas visible ; supprimer demande un tap de plus.
- **C** : seulement déplacer « Journée complète » sous la liste. Ce que ça change pour toi : + Ajouter remonte, la liste reste longue.
- Recommandation : **B** (les moments existent déjà pour les repas rapides, aucune donnée nouvelle).

**Q-193 — Champs déjà remplis et quantité de départ.** Aujourd'hui, il faut effacer « 100 » ou l'ancienne charge ; un favori repart toujours à 100 g.
- **A (codé)** : garder. Ce que ça change pour toi : 2 à 4 effacements par saisie.
- **B** : toucher un champ chiffré (quantité, charge, répétitions) sélectionne son contenu, la première touche le remplace ; favoris et résultats reprennent ta dernière quantité si l'aliment est dans tes récents. Ce que ça change pour toi : tu tapes directement « 60 » ; pour corriger un seul chiffre, il faut toucher le champ une seconde fois.
- **C** : la sélection seulement, 100 g restant la valeur de départ. Ce que ça change pour toi : même gain de frappe, quantité à retaper pour les favoris.
- Recommandation : **B** (la sélection automatique est à vérifier sur l'iPhone).

**Q-194 — Séance sur PC (maquette PC-Seance).** Aujourd'hui : une colonne de 900 px, champs très larges, historique dans le menu ⋯.
- **A (codé)** : garder. Ce que ça change pour toi : même écran que sur l'iPhone.
- **B** : deux colonnes : la séance à gauche ; à droite, pour l'exercice en cours, la raison de la charge et les dernières séances. Ce que ça change pour toi : tu compares sans ouvrir de menu.
- **C** : la maquette entière : liste des exercices, tableau de saisie, historique. Ce que ça change pour toi : le plus rapide au clavier ; chantier plus long et un écran différent de l'iPhone à maintenir.
- Recommandation : **B** si tu saisis parfois tes séances sur PC, sinon **A**.

**Q-195 — Journal sur PC (maquette PC-Journal).** Aujourd'hui : une colonne de 900 px ; ouvrir la recherche pousse la liste vers le bas.
- **A (codé)** : garder. Ce que ça change pour toi : tu perds de vue le repas pendant la recherche.
- **B** : deux colonnes : journal et restes à gauche, recherche et fiche à droite, toujours ouvertes, champ actif à l'arrivée. Ce que ça change pour toi : aucun clic pour commencer à taper ; la liste se remplit sous tes yeux.
- Recommandation : **B** (la saisie nutrition au clavier est un rôle principal du PC, § 18.1).

**Q-196 — Poids sur Aujourd'hui (LOT 2).** Aujourd'hui, « + Pesée » ouvre Plus › Profil et poids, et la tendance dit « pas encore calculée » même avec assez de pesées.
- **A (codé)** : garder. Ce que ça change pour toi : 3 taps, plus le retour ; pas de tendance ici.
- **B** : « + Pesée » ouvre le champ dans la carte, à la date du jour ; la carte affiche la tendance déjà calculée par Nutrition. Ce que ça change pour toi : 2 taps sans quitter l'écran, et le même chiffre qu'au Bilan.
- **C** : seulement afficher la tendance. Ce que ça change pour toi : utile si toutes tes pesées viennent d'Apple Santé.
- Recommandation : **B** ; **C** si tu ne pèses jamais à la main. Relecture relecteur-nutrition pour la tendance.

**Q-197 — Bibliothèque : les résultats sous la recherche (440 px).** Aujourd'hui, environ un écran de filtres sépare le champ de recherche du premier exercice, en consultation comme à l'ajout dans une routine.
- **A (codé)** : filtres et silhouette toujours ouverts. Ce que ça change pour toi : rien, tu défiles à chaque recherche.
- **B** : recherche en tête, « Compatibles seulement » à côté, résultats juste dessous ; listes et silhouette repliées derrière « Filtres (n) ». Ce que ça change pour toi : tu tapes un nom et tu vois l'exercice tout de suite ; la silhouette demande 1 tap.
- Recommandation : **B** (rien ne disparaît, D-1012).

**Q-198 — Bibliothèque : retrouver sa place après une fiche.** Sur iPhone, le retour efface recherche et filtres. Sur PC, une fiche ouverte depuis le bas de la liste s'affiche hors de vue.
- **A (codé)** : inchangé. Ce que ça change pour toi : tu refais ta recherche pour comparer deux exercices.
- **B** : recherche, filtres et position gardés au retour ; sur PC, la fiche reste visible pendant que la liste défile. Ce que ça change pour toi : tu passes d'une fiche à l'autre sans rien refaire.
- Recommandation : **B**.

**Q-199 — Routine : lire avant de modifier (maquettes iPhone-Routine et PC-Routine).** Aujourd'hui, ouvrir une routine montre cinq champs par exercice.
- **A (codé)** : éditeur direct. Ce que ça change pour toi : chaque champ est modifiable sans tap de plus, mais la routine ne se lit pas d'un coup d'œil.
- **B** : une ligne par exercice (« Développé couché · 3 × 6–10 · 2 min 30 »), les champs s'ouvrent en touchant la ligne. La liste des routines dit le nombre de jours et laquelle le cycle suit. Ce que ça change pour toi : une routine de 4 jours tient en un écran environ ; modifier demande 1 tap de plus.
- **C** : B, plus la grille jours × exercices de la maquette sur PC. Ce que ça change pour toi : toute la semaine côte à côte sur PC ; ticket plus long.
- Recommandation : **B** d'abord, C ensuite si B te plaît.

**Q-200 — Réordonner les jours d'une routine sur iPhone (complète D-305).** Aujourd'hui, c'est possible sur PC seulement.
- **A (codé)** : PC seulement. Ce que ça change pour toi : rien.
- **B** : flèches monter et descendre sur chaque jour, comme pour les exercices. Ce que ça change pour toi : tu réorganises ta semaine depuis le téléphone ; deux petits boutons de plus par jour.
- Recommandation : **B**.

**Q-201 — Cycle : protéger la fin et alléger le haut de Programme.** « Terminer sans suite » clôt le cycle au premier toucher ; « Durée du prochain cycle » est toujours ouverte.
- **A (codé)** : inchangé. Ce que ça change pour toi : un toucher de trop termine ton cycle.
- **B** : confirmation avant « Terminer sans suite », bouton nommé « Annuler ce cycle » s'il n'a pas commencé, durée du prochain cycle sur une ligne repliée. Ce que ça change pour toi : 1 tap de plus pour ces deux gestes rares ; semaine et séance plus haut dans l'écran.
- Recommandation : **B**. « Mettre en pause » reste sans confirmation, car « Reprendre » l'annule (voir aussi D-1364).

**Q-202 — Check-in en tête du Bilan le jour venu.** Aujourd'hui, il est toujours en dernier, après six blocs.
- **A (codé)** : toujours en bas. Ce que ça change pour toi : tu défiles chaque semaine pour accepter ta cible.
- **B** : à partir du jour du check-in et tant que tu n'as pas répondu, il passe en tête ; ensuite il retourne en bas. Ce que ça change pour toi : la décision de la semaine est la première chose affichée ; l'ordre de l'écran change ce jour-là.
- Recommandation : **B**. Aucun calcul ne change.

**Q-203 — Effacer une pesée.** Aujourd'hui, × l'efface au premier toucher, sur les deux appareils.
- **A (codé)** : effacement immédiat. Ce que ça change pour toi : une erreur t'oblige à ressaisir la valeur, si tu t'en souviens.
- **B** : effacement immédiat, puis « Pesée du … effacée · Annuler ». Ce que ça change pour toi : même nombre de taps, erreur rattrapable.
- **C** : confirmation avant, comme une mensuration (C-094). Ce que ça change pour toi : 1 tap de plus à chaque fois.
- Dans B et C, seules les 5 dernières pesées sont dépliées, le reste derrière « › ».
- Recommandation : **B**.

**Q-204 — Le retour ramène d'où tu viens.** Aujourd'hui, Profil ouvert depuis Nutrition revient à Plus. Sur iPhone, Synchro, Apple Santé ou Journaux sautent leur écran parent. Sur PC, le même écran a deux présentations.
- **A (codé)** : retour à l'accueil de Plus. Ce que ça change pour toi : tu retrouves ton écran à la main.
- **B** : retour à l'écran d'origine, ou au parent si tu viens de Plus ; sur PC, la liste de Plus reste toujours à gauche. Ce que ça change pour toi : une pesée depuis Nutrition te ramène à Nutrition en 1 tap.
- Recommandation : **B**. À traiter avec Q-196 (pesée depuis Aujourd'hui).

**Q-205 — Prévenir avant de perdre une saisie.** « Annuler » efface sans question une recette, un exercice personnel ou un profil de matériel ; la routine, elle, demande.
- **A (codé)** : inchangé. Ce que ça change pour toi : un mauvais toucher perd dix ingrédients.
- **B** : même question que pour la routine, seulement si quelque chose a changé. Ce que ça change pour toi : 1 tap de plus si tu abandonnes vraiment ; aucun si tu n'as rien saisi.
- Recommandation : **B**.

**Q-206 — « Modifier » amène au formulaire (Cardio, Compléments).** Aujourd'hui, le formulaire se remplit ailleurs dans la page.
- **A (codé)** : tu remontes à la main. Ce que ça change pour toi : le bouton semble ne rien faire.
- **B** : l'écran va au formulaire, titré « Modifier … ». Ce que ça change pour toi : tu modifies tout de suite ; tu quittes ta place dans la liste.
- Recommandation : **B**.

**Q-207 — Profil incomplet : un seul bouton, partout.** Bilan et Plan montrent deux boutons vers le même écran ; Force et Récup n'en ont aucun.
- **A (codé)** : inchangé. Ce que ça change pour toi : tu lis deux fois la même consigne ici, et tu cherches le chemin là.
- **B** : une phrase qui dit ce qui manque et un bouton « Compléter mon profil », de la même façon dans Bilan, Plan, Force et Récup. Ce que ça change pour toi : 1 tap depuis chaque écran ; bandeau plus court.
- Recommandation : **B**.

**Q-208 — Progrès sur PC en plusieurs colonnes (maquette PC-Progres).** Aujourd'hui, les blocs sont empilés sur toute la largeur.
- **A (codé)** : une colonne. Ce que ça change pour toi : même ordre que sur l'iPhone, beaucoup de défilement.
- **B** : deux colonnes dans Séances, Force et Récup, dès 1 280 px, avec les mêmes blocs. Ce que ça change pour toi : constance, adhérence et volume visibles ensemble.
- **C** : le tableau de bord complet de la maquette. Ce que ça change pour toi : écran le plus riche ; il faudrait revoir les 4 onglets de D-1042.
- Recommandation : **B**. Corps attend 0.35.x (BL-242).

**Q-209 — Progrès : dire chaque chose une fois.** La série de semaines apparaît deux fois, le volume par muscle trois fois, et les objectifs de Récup restent ouverts.
- **A (codé)** : inchangé. Ce que ça change pour toi : écran plus long, mêmes chiffres répétés.
- **B** : série et record dans Constance seulement ; carte et liste par zone gardées, détail des muscles derrière un seul « › » ; objectifs repliés sur une ligne. Ce que ça change pour toi : les mêmes informations avec moins de défilement ; « tous les muscles » reste à 1 tap.
- Recommandation : **B**. Elle touche D-1332 (série et record dans Succès) et D-1238 (liste sous la carte, gardée). À coder avec la pause déclarée (D-1364), qui change la série.

**Q-210 — Les rappels du coucher et du matin dans Réglages.** Aujourd'hui, ils sont en bas de Plus › Apple Santé.
- **A (codé)** : inchangé. Ce que ça change pour toi : il faut savoir qu'ils sont là.
- **B** : une ligne « Rappels » dans Réglages sur iPhone. Le bloc disparaît du PC, qui n'envoie aucune notification. Ce que ça change pour toi : tu les trouves où tu les cherches ; Apple Santé ne parle plus que d'imports.
- Recommandation : **B**.

**Q-211 — Palette Ctrl+K : les noms actuels.** Aujourd'hui, elle garde les noms d'avant la refonte et ignore plusieurs écrans.
- **A (codé)** : inchangé. Ce que ça change pour toi : tu dois te souvenir de « stratégie » pour ouvrir Plan.
- **B** : noms des onglets actuels, anciens noms toujours reconnus (D-1030 (3) ramenait déjà les commandes de Nutrition aux 3 onglets), écrans manquants et « Ajouter une pesée » ajoutés. Ce que ça change pour toi : tu tapes ce que tu lis à l'écran.
- Recommandation : **B**. La palette ne démarre toujours aucune séance seule (D-647).

**Q-212 — Corriger les défauts relevés par la relecture d’ergonomie (docs/ERGO-2212.md).** Ce sont des erreurs d’affichage ou des écarts à une décision que tu as déjà prise :
1. Séance : les − / + des répétitions s’affichent sous la charge.
2. Plus : « Matériel : Aucun profil » alors qu’un profil est actif.
3. Plus sur PC : valeurs coupées (« A / u. », « Syn / ch… »).
4. Bibliothèque : un vide d’environ 120 px avant « Compatibles seulement ».
5. Matériel encore présent dans Entraînement › Programme (D-1020).
6. Textes périmés (« Routines », « Varied », retour nommé « Réglages » qui mène à Plus).
7. Records absents de Progrès › Force, et bloc « Semaine, records et état » encore sur Aujourd’hui PC (D-1030, D-1031) ; coach-sportif relit.
- **A (codé)** : ne rien corriger. Ce que ça change pour toi : ces erreurs restent.
- **B** : tout corriger dans un seul ticket. Ce que ça change pour toi : écrans justes, aucun geste nouveau ; sur PC, le bloc d’Aujourd’hui disparaît une fois ses éléments retrouvés dans Progrès et Plus.
- **C** : seulement les points 1 à 4 et 6. Ce que ça change pour toi : aucun élément ne change de place.
- Recommandation : **B**.

Choix prudents : 20 questions CP-1 à CP-20 dans docs/choix-prudents-20.md (D-808, Q-46 A), tranchées par Ali le 29/11 (D-945 à D-964) ; les autres sont acceptés par Ali le 28/11.

### Relectures des versions 0.34.6 et suivantes (22/12)

Aucune ne bloque une publication. Q-213 à Q-216 sont tranchées.

**Q-217 — « Nuit courte. » hors du niveau B (D-1337, #378).** D-1337 fixe le seuil à 7 h pour le niveau B (sommeil sans HRV) ; le code affiche la phrase à tous les niveaux, donc aussi à côté d'un score.
- **A (codé)** : sous 7 h, la phrase s'affiche à tous les niveaux. Ce que ça change pour toi : tu vois toujours qu'une nuit a été courte, même avec un bon score.
- **B** : seulement au niveau B. Ce que ça change pour toi : avec un score, plus de phrase ; la durée reste visible dans le détail.
- Recommandation : **A** (information vraie et utile, sans effet sur le score).

**Q-218 — Masse maigre donnant un plafond de protéines sous le minimum (D-1340, #377).** Exemple : 130 kg dont 55 kg maigres, minimum 208 g, plafond 170 g.
- **A (codé)** : garder tel quel. Ce que ça change pour toi : l'accueil écrit « 208 à 170 g », toute saisie est signalée hors plage, et les protéines peuvent osciller d'un check-in à l'autre.
- **B** : le plafond ne descend jamais sous le minimum. Ce que ça change pour toi : protéines stables à 208 g.
- **C** : ignorer alors la masse maigre (2,6 g/kg du poids). Ce que ça change pour toi : plafond à 338 g.
- Recommandation : **B**.

**Q-219 — Âge maximal de la mesure de masse maigre (D-1340, #377).** La dernière mesure importée sert, même vieille d'un an.
- **A (codé)** : sans limite. Ce que ça change pour toi : une ancienne mesure fixe encore ton plafond, sans date affichée.
- **B** : 90 jours, puis 2,6 g/kg du poids. Ce que ça change pour toi : le plafond revient au poids si tu ne mesures plus.
- **C** : 30 jours. Ce que ça change pour toi : il faut mesurer chaque mois.
- Recommandation : **B**.

**Q-220 — Objectif limité dans le haut du check-in (D-1339, #377).** À 80 kg, +1 kg par semaine demandé : le haut affiche « +1,00 », la cible est calculée sur +0,40.
- **A (codé)** : la limite n'est dite que derrière « Pourquoi ». Ce que ça change pour toi : le haut de l'écran annonce un rythme non appliqué.
- **B** : « objectif +1,00, limité à +0,40 ». Ce que ça change pour toi : tu le vois sans toucher l'ⓘ.
- Recommandation : **B**.

**Q-221 — Maximum en kg dans Stratégie (D-1339, #377).** Le champ accepte 1 kg par semaine ; à 80 kg, l'app retient au plus 0,40 en prise et 0,80 en perte.
- **A (codé)** : garder 1 kg. Ce que ça change pour toi : la valeur saisie peut ne pas être appliquée, et rien ne le dit à cet endroit.
- **B** : garder 1 kg et écrire sous le champ le maximum appliqué à ton poids. Ce que ça change pour toi : tu le sais à la saisie.
- **C** : refuser au-delà de ce maximum. Ce que ça change pour toi : la limite du champ change avec ton poids.
- Recommandation : **B**.

**Q-222 — 1RM d'un exercice lesté dans la fiche et la courbe (D-1355, #358).** Q-175 disait que la fiche et la courbe utilisaient déjà la charge totale : c'était inexact, elles n'affichent aucun 1RM. Exemple : corps 80 kg, lest 20 kg × 10.
- **A (codé)** : aucun 1RM ni courbe. Ce que ça change pour toi : rien ; le 1RM n'apparaît que dans la phrase de la semaine 1 et le Strength Score.
- **B** : afficher le 1RM en charge totale, avec le lest équivalent. Ce que ça change pour toi : « 133,3 kg au total, soit 53,3 kg de lest » et une courbe ; sans pesée, aucun 1RM et la raison. Le chiffre bouge aussi avec ton poids.
- Recommandation : **B** (un seul 1RM, visible partout, D-1343).

**Q-223 — Dips et tractions sans lest dans la séance effort maximal (D-1246, D-1355, #358).** Q-175 citait dips et tractions, mais D-1246 exclut le poids du corps : seule « Tractions lestées » est testée. Dans tes programmes de départ, les dips viennent après le développé militaire (même mouvement) : même avec B, ils ne seraient testés que placés avant lui.
- **A (codé)** : dips et tractions simples restent hors de la séance. Ce que ça change pour toi : pour tester ta traction, remplace-la par « Tractions lestées » ; les dips progressent comme aujourd'hui.
- **B** : les inclure si tu as noté un lest à la dernière séance, toujours un seul exercice par mouvement. Ce que ça change pour toi : traction 80 + 20 kg × 10 → test à 33 kg de lest, puis semaine 1 recalée ; sans lest, rien ne change. D-1246 est modifiée.
- Recommandation : **A** (sans lest, le test finit souvent en longue série, où le 1RM estimé est moins sûr).

**Q-224 — ⓘ des séries spéciales pendant la séance (#375).** L'aide enchaîne deux textes en un long bloc.
- **A (codé)** : garder. Ce que ça change pour toi : tout est dit, mais peu lisible entre deux séries.
- **B** : une ligne par type de série. Ce que ça change pour toi : tu trouves la règle d'un coup d'œil ; mêmes informations.
- Recommandation : **B**.

**Q-225 — D'où viennent 1,7 ou 2,3 séries dans Progrès (D-1353, D-1354, #375).** L'aide de la plage 10–20 séries n'explique pas les nombres à virgule.
- **A (codé)** : garder. Ce que ça change pour toi : l'explication n'est que dans l'ⓘ de la séance.
- **B** : ajouter « Myo-reps et rest-pause : 1 série, plus ⅔ par mini-série, 3 au plus. » Ce que ça change pour toi : une phrase de plus dans l'aide.
- Recommandation : **B**.

**Q-226 — Deux ⓘ dans la carte de récupération (#378).** Un dans l'en-tête, un à côté de « Recovery ».
- **A (codé)** : garder les deux. Ce que ça change pour toi : l'explication cherchée peut être derrière l'autre bouton.
- **B** : un seul ⓘ dans l'en-tête, avec la méthode à la suite. Ce que ça change pour toi : une seule aide, un peu plus longue.
- Recommandation : **B**.

**Q-227 — Phrase de méthode du score (D-1361, #378).** Elle dit qu'une fatigue « apparaît en un à deux jours » ; sur un exemple calculé (base 45/55 ms, nuits à 39 ms), la zone basse arrive au 3e jour. Elle contient aussi le mot « logarithme ».
- **A (codé)** : garder la phrase de D-1361. Ce que ça change pour toi : délai un peu optimiste.
- **B** : « en deux à trois jours », sans « logarithme ». Ce que ça change pour toi : délai plus juste, phrase plus simple ; le calcul ne change pas.
- Recommandation : **B**.

**Q-228 — Quand reporter la séance effort maximal (D-1249, #358).** D-1249 dit « récupération basse » ; l'option décrite dans la fiche citait aussi un sommeil sous 6 h et une FC repos à plus de 8 % au-dessus de ta base.
- **A (codé)** : seul le score de récupération bas reporte la séance. Ce que ça change pour toi : après une nuit de 5 h, elle est proposée si le score n'est pas bas.
- **B** : sommeil sous 6 h ou FC repos à plus de 8 % la reportent aussi, avec la raison. Ce que ça change pour toi : test plus souvent repoussé au lendemain, mais jamais après une très mauvaise nuit.
- Recommandation : **B** (un 1RM testé fatigué recale tes charges trop bas).
- Point lié, à répondre à part (« Q-228 bis ») : si l'app n'arrive pas à lire ta récupération, **A (codé)** la séance est proposée quand même, sans le dire ; **B** elle n'est pas proposée, et l'app dit pourquoi. Recommandation : **B** (la protection de D-1249 n'a pas pu être vérifiée).

**Q-229 — Carte de la séance effort maximal (#358).** Elle n'affiche aucune charge et a trois boutons pleine largeur.
- **A (codé)** : garder. Ce que ça change pour toi : tu découvres les charges après avoir commencé.
- **B** : la charge du test par mouvement, et les choix secondaires dans le même menu ⋯ que la carte habituelle. Ce que ça change pour toi : tu sais ce qui t'attend avant de commencer ; « Commencer une séance » demande un tap de plus.
- Recommandation : **B**.

**Q-230 — Consigne de la série au maximum (#358).** Elle s'affiche en tête d'écran dès l'échauffement.
- **A (codé)** : garder. Ce que ça change pour toi : elle est loin de la série quand tu en as besoin.
- **B** : sur la ligne de la série au maximum. Ce que ça change pour toi : tu la lis au bon moment.
- Recommandation : **B**.

**Q-231 — Lancer la séance effort maximal depuis le bilan du cycle (#358).** Le bouton « Séance effort maximal » la démarre en un tap, sans le dire.
- **A (codé)** : garder. Ce que ça change pour toi : un tap pour voir démarre une séance.
- **B** : « Lancer la séance effort maximal ». Ce que ça change pour toi : même tap, mais l'effet est annoncé.
- Recommandation : **B**.

### Moteur d'entraînement (audit DT-5 et DT-8, rédigées par coach-sportif, 22/12)

Q-232 et Q-233 se répondent ensemble et seront codées dans la même version : répondre B à une seule laisse 2 hausses sur 4 bloquées.

Exemple commun : développé couché 3 × 8–10 une fois par semaine, pas de 2,5 kg, 80 kg en semaine 1, tout réussi à 10, RIR noté comme demandé. Calcul à la main depuis le code, moteur non exécuté.

| Réponses | Semaine 2 | Semaine 3 | Semaine 4 | Semaine 1 du cycle suivant |
|---|---|---|---|---|
| Q-232 A, Q-233 A (codé) | 80 | 82,5 | 82,5 | 82,5 |
| Q-232 B seule | 80 | 82,5 | 82,5 | 85 |
| Q-233 B seule | 82,5 | 85 | 85 | 85 |
| Q-232 B et Q-233 B | 82,5 | 85 | 87,5 | 90 |

**Q-232 — RIR 1 demandé par le cycle, puis RIR 1 qui bloque la hausse (audit DT-5, PRD § 11.2 (5) contre § 12.5).** Le cycle de 5 semaines demande RIR 3, 2, 1, 1, puis la décharge ; mais un RIR noté à 1 ou moins bloque la hausse.
- **A (codé)** : RIR 1 ou moins bloque toujours. Ce que ça change pour toi : si tu notes le RIR 1 demandé, la charge reste la même à la séance suivante (hors décharge) ; si tu ne notes rien, elle peut monter.
- **B** : RIR 1 ou moins ne bloque que s'il est sous le RIR demandé à cette séance (borne basse si c'est une plage). Ce que ça change pour toi : RIR 1 demandé et noté, la charge monte ; RIR 0 pour 1 demandé, ou ressenti « Dur », elle reste ; sans RIR demandé connu, comme aujourd'hui.
- **C** : seuls « Dur » et RIR 0 bloquent, quelle que soit la semaine. Ce que ça change pour toi : règle plus simple, mais RIR 1 noté en semaine 1, où 3 est demandé, ne freine plus la hausse.
- Recommandation : **B** (respecter le programme ne doit pas te freiner ; même logique que D-1220 pour les myo-reps). Source : [ACSM 2009](https://pubmed.ncbi.nlm.nih.gov/19204579/), + 2 à 10 % quand on dépasse de 1 à 2 répétitions le nombre visé sur deux séances de suite : un critère de répétitions, sans RIR. Aucune source trouvée pour le seuil RIR 1.
- Dans tous les cas (audit CO-3) : « Même charge : ressenti Dur la dernière fois. » s'affiche aussi quand seul le RIR bloque ; la phrase dira la vraie cause, par exemple « Même charge : 1 répétition en réserve ou moins la dernière fois. »

**Q-233 — Une série de plus que la fois précédente retarde la hausse (audit DT-8).** Le moteur compare tes séries faites au nombre prévu aujourd'hui, et le cycle par défaut ajoute une série en semaines 2 et 4. Exemple : 10-10-10 à 82,5 kg en semaine 3 ; la semaine 4 prévoit 4 séries.
- **A (codé)** : la série qui manque compte comme non réussie. Ce que ça change pour toi : semaine 4 à 82,5 kg en 10-10-10-9, hausse retardée. En plage fixe 5–5, avec 3 séries faites sur 5, l'app propose même 6-5-5-5-5, au-dessus de ta plage.
- **B** : juger sur les séries prévues à la séance de référence, et ne jamais dépasser la plage parce que des séries manquent. Ce que ça change pour toi : semaine 4 à 85 kg, 4 × 8 ; une séance incomplète (3 séries sur 5) ne donne toujours pas de hausse.
- **C** : ajouter la série d'abord, la charge à la séance suivante. Ce que ça change pour toi : semaine 4 à 82,5 kg en 10-10-10-10 ; jamais une série et un cran le même jour, mais une hausse plus tardive.
- Recommandation : **B**, avec Q-232 B. Contrepartie : charge et volume montent la même semaine ; fatigue, récupération basse et ressenti « Dur » freinent toujours. Aucune source publiée trouvée sur ce cas.

**Q-234 — Masse maigre importée illisible (#377).** Le message dit « Masse maigre importée illisible », sans dire quoi faire.
- **A (codé)** : garder. Ce que ça change pour toi : tu sais que le plafond suit ton poids, pas comment y remédier.
- **B** : ajouter ce que l'app utilise à la place et le geste à faire (réimporter depuis Santé). Ce que ça change pour toi : une phrase de plus, seulement dans ce cas rare.
- Recommandation : **B**.

### Saisies en cours (AUDIT-SAISIE, #387, 01/01)

**Q-235 — Assiette en cours quand tu changes d'onglet.** Tu as choisi des aliments sans les avoir encore notés, et tu touches un autre onglet.
- **A (codé)** : l'app demande avant de quitter. Ce que ça change pour toi : rien n'est perdu par erreur, mais tu ne peux pas consulter un autre onglet sans abandonner l'assiette.
- **B** : aucune question ; l'assiette reste en mémoire jusqu'à la fermeture de l'app. Ce que ça change pour toi : tu consultes un autre onglet et retrouves ton assiette ; une fermeture de l'app la perd.
- Recommandation : **B**.

**Q-236 — Quitter l'import de programme, replier « Mes recettes » ou « Matériel ».** « Retour » dans l'import, ou replier la ligne « Mes recettes » ou « Matériel » pendant que tu modifies une recette ou un profil, efface la saisie sans question (vu dans le code, non testé). « Annuler » d'une recette n'est plus dans cette question : il relève de Q-205.
- **A (codé)** : inchangé. Ce que ça change pour toi : un mauvais toucher perd le texte collé, la recette ou le profil.
- **B** : même question que pour la routine, seulement si quelque chose a été saisi. Ce que ça change pour toi : 1 tap de plus si tu abandonnes vraiment ; aucun si tu n'as rien saisi.
- Recommandation : **B** (même règle que Q-205).

<!-- revue-choix-prudents:debut (généré par scripts/release/prudent-review.mjs --write ; ne pas éditer à la main) -->

## Revue par thème des choix prudents (D-490, BL-149)

577 décisions retenues : colonne source « Claude » ou « choix prudent », ou texte « révisable par Ali », hors décisions validées par Ali dans leur colonne source.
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

### séance et moteur (152 : 99 à trancher, 53 à confirmer seulement)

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
| 3 | D-1201 | Note par exercice (SUCCES-0340) : affichage. | A garder · B réviser ; effet : moteur, écran |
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
| 2 | D-1171 | MYO-0340 : moteur et myo-reps (technique). | A garder · B réviser ; effet : moteur |
| 2 | D-1200 | Succès (SUCCES-0340) : palier de 1RM jugé sur le 1RM affiché. | A garder · B réviser ; effet : chiffre, écran |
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
| 1 | D-1140 | CARTE-0340 (lot 0.34, point 4; D-1052) : calculs de la carte du corps et de l’« Équilibre des mouvements » dans src/domain/training, règles passées … | A garder · B réviser ; effet : chiffre |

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
| 3 | D-1173 | MYO-0340 : séries d'un appareil resté au schéma < 30 republiées (technique, invisible; remplace l'exemption de D-1170). | à confirmer seulement (aucun effet visible repéré) |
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
| 0 | D-1172 | MYO-0340 : séance copiée (lecture de D-1220 et D-1219). | à confirmer seulement (aucun effet visible repéré) |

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

### synchro et données (150 : 89 à trancher, 61 à confirmer seulement)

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
| 9 | D-1133 | VIDEO-0340 : stockage publié du lien choisi (D-1195, D-1198). | A garder · B réviser ; effet : synchro, schéma, données |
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
| 7 | D-1170 | MYO-0340 : forme des données des myo-reps, rest-pause et gauche/droite (technique, invisible). | A garder · B réviser ; effet : synchro, schéma |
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

### écrans (89 : 45 à trancher, 44 à confirmer seulement)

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
| 1 | D-1130 | VIDEO-0340 (lot 0.34, point 2) : contrat du lien vidéo (D-1050). | A garder · B réviser ; effet : écran |
| 1 | D-1131 | VIDEO-0340 : ouverture du lien par un seul point d'appel, src/platform/videoLink (ADR 0001). | A garder · B réviser ; effet : écran |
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
| 0 | D-1202 | Succès (SUCCES-0340) : annonce du résumé et bloc de Progrès. | à confirmer seulement (aucun effet visible repéré) |

### CI et outillage (106 : 48 à trancher, 58 à confirmer seulement)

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
| 0 | D-1132 | VIDEO-0340 : ouvreur des liens vidéo sur le PC et l'iPhone (D-1196, amende D-1131 et ADR 0007). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-1134 | VIDEO-0340 : gel des capabilities étendu à video-links.json (D-1132). | à confirmer seulement (aucun effet visible repéré) |
| 0 | D-1135 | VIDEO-0340 : saisie du lien sur la fiche (D-1281, D-1282). | à confirmer seulement (aucun effet visible repéré) |

<!-- revue-choix-prudents:fin -->
