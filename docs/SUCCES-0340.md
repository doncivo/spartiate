# SUCCES-0340 — Succès (constance, records) et note par exercice expliquée derrière ⓘ (lot 0.34, point 8 ; D-1056, BL-228)

Taille L (400 k). Chapitres : 17 (§ 17.1 indicateurs : records, constance, Strength Score), 11 (§ 11.3 1RM estimé et confiance),
12 (§ 12.2 mésocycle, § 12.6 pauses), 14 (§ 14.2 fiche exercice), 18 (§ 18.2 Progrès), 9 et 20 seulement si les succès sont stockés.
Branche `SUCCES-0340`, PR #360. **État : code écrit, quatre passes consignées ci-dessous ; fusion après CI verte.** Réponses d'Ali du
15/12 : Q-SUCCES-1 à Q-SUCCES-7 = A partout (Q-116 à Q-122, D-1251 à D-1257). D- techniques : D-1200 à D-1202, confirmées par Ali en D-1310 à D-1312 (Q-136 à Q-138 A, 17/12).

## Passe 1 — product-owner (15/12)

### Ce que fixent déjà D-1056, D-1058, le PRD et le code (cité, pas redemandé)

- D-1056 : succès de constance (semaines complètes d'affilée, cycles terminés) et de records (paliers de 1RM, nouveaux niveaux du
  Strength Score) ; une note par exercice (stabilité, amplitude) dont le calcul est expliqué derrière ⓘ.
- D-1058 et PRD § 8 : aucun partage, aucun classement, rien de social. Rien ne sort de l'appareil.
- Constance (§ 17.1, `constancy`, src/domain/training/progressStats.ts) : la « série » compte les semaines consécutives qui
  atteignent l'objectif. L'objectif est celui du programme suivi (jours rattachés, sinon jours garnis, `programWeeklyTarget`), dès la
  semaine de son début. Sans programme, l'objectif est 1 séance (`defaultWeeklyTarget: 1`). Une semaine non atteinte qui contient un
  jour de pause est gelée : ni comptée, ni cassante (§ 12.6). La semaine en cours compte si l'objectif est déjà atteint et ne casse
  jamais la série. Cette série s'affiche dans Progrès › Entraînement et sur Aujourd'hui (`TodayStreak`).
- Cycle (§ 12.2, src/domain/training/mesocycle.ts) : 4 à 7 semaines (5 par défaut), la dernière est le deload. Un cycle se clôt par
  le bilan, avec l'issue `repeat`, `regenerate`, `change` ou `stopped` (`closeMesocycle`). Un cycle illimité avance par blocs
  roulants de `unlimitedBlockWeeks` semaines et n'est jamais terminé seul.
- 1RM estimé (§ 11.3, `analyzeHistory` puis `current1rmFromSessions`, src/domain/training/estimate1rm.ts) : Epley, séries de travail
  seulement ; échauffements, dégressives, partielles, chronos, aberrantes non confirmées et séances de décharge exclus. C'est le
  chiffre de la fiche exercice (`exerciseSheet.ts`) et de la courbe (`exerciseCurve.ts`).
- Records actuels (§ 17.1, `personalRecords`, src/domain/training/closure.ts) : charge la plus lourde et meilleure série en kg ×
  reps, contre les séances closes antérieures, signalés en séance (`recordsOfSet`, SEANCE-0292b) et dans le résumé. **Ils restent
  tels quels** ; les paliers de 1RM sont une famille en plus.
- Strength Score (§ 17.1, src/domain/training/strengthScore.ts, D-675, D-741, D-742, D-744) : 8 groupes, 5 niveaux (Débutant,
  Novice, Intermédiaire, Avancé, Élite ; repères 20, 40, 60, 80, 100), score global = moyenne des groupes connus, figé en décharge.
  Il demande déjà le sexe et une pesée (calcul local, rien n'est envoyé). Sans eux : aucun score.
- Confiance du 1RM (§ 11.3, src/domain/training/confidence.ts) : elle contient déjà une « dispersion », le coefficient de variation
  des 1RM des 3 dernières séances valides. C'est la seule mesure de stabilité qui existe aujourd'hui.
- **Amplitude : aucune donnée n'existe.** La table `workout_set` porte reps, charge, durée, distance, RIR, difficulté, et le type
  de série (`warmup`, `work`, `drop`, `partial`, `timed`). Aucune colonne ne dit l'amplitude du mouvement. Le seul indice est le
  type « Partielle », choisi à la main. Il faut donc définir l'amplitude autrement, ou ajouter une saisie (Q-SUCCES-6).
- Composant ⓘ existant : `InfoTip` (src/ui/InfoTip), déjà utilisé par le Strength Score et Progrès.
- Synchro : si rien n'est stocké, aucune table n'est publiée et la relecture sync-icloud est inutile (LOT-0.34.0, ligne 8). Si les
  succès sont stockés, la migration prend un numéro après 0030 et la PR est relue par sync-icloud (D-26).

### Questions pour Ali

**Q-SUCCES-1 : qu'est-ce qu'une « semaine complète » et un « cycle terminé » ?**
A — semaine complète : la règle de la série actuelle (objectif du programme suivi, 1 séance sans programme ; une semaine avec pause
est gelée). Cycle terminé : cycle clos par le bilan avec « répéter », « régénérer » ou « changer » (pas « arrêté »). Un cycle
illimité compte un cycle par bloc arrivé au bout de son deload ;
B — même semaine complète. Cycle terminé : seulement un cycle dont toutes les semaines ont été complètes (plus strict) ;
C — semaine complète plus stricte : toutes les séances prévues faites **et** toutes les séries proposées faites.
Recommandation : A. C'est le chiffre qu'Ali voit déjà dans Progrès et sur Aujourd'hui, donc succès et série ne se contredisent pas.

**Q-SUCCES-2 : quels paliers de constance ?**
A — semaines d'affilée : 4, 8, 12, 26, 52, puis toutes les 52. Cycles terminés : 1, 3, 5, 10, puis tous les 10. Un succès obtenu
reste acquis, même si la série casse ensuite (on retient la meilleure série de l'historique) ;
B — un palier toutes les 4 semaines sans fin (4, 8, 12, 16…) et un succès par cycle terminé ;
C — les paliers de A, mais un succès de série se perd quand la série casse (seule la série en cours compte).
Recommandation : A. Peu de succès, espacés, et jamais retirés pour une semaine manquée.

**Q-SUCCES-3 : quels paliers de 1RM ?**
A — paliers en kg sur chaque exercice à charge : chaque multiple de 10 kg du 1RM estimé de la fiche, dès 20 kg. Haltères : charge
d'un haltère (D-261), multiples de 5 kg. Exercices au poids du corps et lestés exclus (leur 1RM contient le poids du corps) ;
B — paliers ronds sur les seuls mouvements de référence du Strength Score (par exemple 60, 80, 100, 120, 140 kg au développé couché),
selon une liste fixe relue par Ali ;
C — multiples du poids de corps (1×, 1,5×, 2×). Il faut une pesée, qui est une donnée corporelle. Déconseillé.
Recommandation : A. Aucune donnée corporelle, et chaque exercice suivi peut donner des succès.

**Q-SUCCES-4 : quels succès pour le Strength Score ?**
A — un succès la première fois que le niveau global monte (Novice, Intermédiaire, Avancé, Élite), et un la première fois qu'un des
8 groupes monte de niveau. Le succès reste acquis si le niveau redescend ensuite (pesée plus lourde, par exemple) ;
B — niveau global seulement (4 succès au plus) ;
C — A, plus un palier tous les 10 points du score global.
Recommandation : A. Les groupes donnent des succès plus fréquents que le global seul. Le score reste figé en décharge (D-742).
Sans sexe ni pesée, il n'y a aucun score, donc aucun succès de cette famille, et l'écran le dit.

**Q-SUCCES-5 : faut-il stocker les succès, et comment les annoncer ?**
A — aucun stockage : ils sont recalculés depuis l'historique à chaque lecture. Pas de table, pas de synchro ; les mêmes succès
apparaissent sur le PC et l'iPhone dès que les séances sont synchronisées. Date d'obtention = séance ou semaine qui a franchi le palier.
Annonce : une ligne dans le résumé de fin de séance (« Nouveau succès : 8 semaines d'affilée »), aucune notification, rien pendant
les séries ;
B — même calcul que A, avec en plus une annonce en séance dès la série qui franchit un palier de 1RM (comme les records actuels) ;
C — stockés dans une table publiée (migration après 0030, synchro, relecture sync-icloud). Un succès resterait acquis même si on
corrige ou supprime la séance ensuite.
Recommandation : A. Rien de neuf à synchroniser. Le prix à payer : si on corrige ou supprime une séance, un succès peut
disparaître, et l'ⓘ le dit.

**Q-SUCCES-6 : comment calculer la note par exercice (stabilité, amplitude) ?** Aucune donnée d'amplitude du mouvement n'existe
aujourd'hui (voir plus haut).
A — l'amplitude devient la **progression** du 1RM estimé. Note sur 10 (au dixième) = stabilité sur 5 + progression sur 5.
Stabilité = 5 × (1 − CV / 0,2), bornée de 0 à 5, où CV est le coefficient de variation des 1RM des séances valides des
12 dernières semaines. Progression = 2,5 + 2,5 × (variation du 1RM sur 12 semaines / 10 %), bornée de 0 à 5. Il faut au moins
3 séances valides ; sinon « Pas assez de séances » ;
B — l'amplitude est celle du mouvement réel. On ajoute une saisie « amplitude complète / partielle » par série : migration, synchro,
un geste de plus en séance. La note attend des données et reste vide pour tout l'historique passé ;
C — l'amplitude est la part des séries complètes (tout sauf « Partielle ») dans les séries de l'exercice sur 12 semaines, la seule
donnée existante liée à l'amplitude du mouvement. Stabilité comme en A.
Recommandation : A. Aucune saisie en plus, tout l'historique compte, et ce sont les données du moteur (mêmes exclusions que le 1RM).

**Q-SUCCES-7 : où afficher les succès et la note, et avec quels textes derrière ⓘ ?**
A — succès : un bloc « Succès » dans Progrès › Entraînement, sous la constance. On y voit les succès acquis avec leur date et le
prochain palier de chaque famille, plus un ⓘ. Note : sur la fiche exercice, à côté du 1RM estimé, avec un ⓘ. Textes proposés :
ⓘ des succès : « Calculés depuis votre historique de séances. Corriger ou supprimer une séance peut retirer un succès. Rien n'est
partagé ni comparé. » ;
ⓘ de la note : « Note sur 10. Moitié stabilité : vos 1RM estimés des 12 dernières semaines varient peu d'une séance à l'autre.
Moitié progression : +10 % de 1RM en 12 semaines donne le maximum, −10 % donne zéro. Il faut au moins 3 séances, hors échauffements,
dégressives, partielles et décharges. » (texte ajusté à la réponse de Q-SUCCES-6) ;
B — comme A, avec en plus une ligne « dernier succès » sur Aujourd'hui, sous la série de semaines ;
C — un écran « Succès » à part dans Progrès (ouvert à la demande), et la note seulement sur la courbe de l'exercice.
Recommandation : A. Rien n'est ajouté à Aujourd'hui (bundle de départ intact), et les textes sont dans src/i18n, chargés à la
demande avec leur bloc.

### Réponses d'Ali (15/12)

Toutes en A : D-1251 (semaine complète, cycle terminé), D-1252 (paliers de constance), D-1253 (paliers de 1RM), D-1254 (Strength
Score), D-1255 (aucun stockage, une ligne dans le résumé), D-1256 (note), D-1257 (affichage, textes ⓘ).

### Plan suivi

1. domain-logic : `src/domain/training/achievements.ts` (pur, à la demande, hors de l'index du domaine), avec des vecteurs inventés.
   Il réutilise `constancy`, `analyzeHistory` / `current1rmFromSessions` et `strengthScore`, sans aucune règle copiée.
   `exerciseRating.ts` calcule la note. Test rouge puis code, avec un mutant par règle.
2. training / ui : bloc « Succès » et note de la fiche, `InfoTip`, catalogue i18n chargé avec le bloc, assertion « hors du départ »,
   garde « rien ne disparaît » pour Progrès et la fiche.
3. Q-SUCCES-5 = A : aucune migration, aucune table, aucune synchro ; relecture sync-icloud sans objet (rien sous src/sync ni
   src/domain/sync).
4. qa-test, puis code-reviewer, consignés ici.

## Passe 2 — agent du module (domain-logic, training, ui ; 15-16/12)

- `src/domain/training/achievements.ts` (pur) : `streakAchievements` évalue `constancy` au jour de chaque séance (même règle que la série
  affichée) ; `cycleCompletions` lit `mesocycleState` pour les blocs illimités ; `oneRmAchievements` recalcule le 1RM de la fiche après
  chaque séance ; `strengthAchievements` rejoue `strengthScore` à la fin de chaque séance d'un mouvement de référence (pesées antérieures
  seulement). `newAchievements` / `withoutWorkout` / `condense` font l'annonce du résumé.
- `src/domain/training/exerciseRating.ts` (pur) : formule de D-1256 sur les 1RM de séance d'`analyzeHistory`.
- `src/features/progress/achievementsData.ts` : lecture (constance, cycles, historiques, profil, pesées). `AchievementsCard.tsx` :
  bloc à la demande à part, monté par l'hôte sous la constance (le module de Progrès › Entraînement sert aussi la carte d'Aujourd'hui :
  rien n'y est ajouté). `SummaryAchievements.tsx` : la ligne du résumé. Note sous le 1RM de la fiche (`ExerciseSheetStats.tsx`).
- Catalogue `src/i18n/fr.achievements.ts` (à la demande) ; textes de la note dans `fr.training.ts` (à la demande) ; CSS avec tokens.
- D- techniques : D-1200 (1RM arrondi au kg comme à l'écran), D-1201 (affichage de la note), D-1202 (annonce condensée, cycles non
  annoncés au résumé, forme du bloc) ; prudent-review.mjs --write passé.

## Preuves rouge puis vert

- Domaine : rouge 66a08e287 (modules absents), vert 323254191.
- Écrans : rouge 19011d0cf (bloc, note, résumé, `withoutWorkout`/`condense`, marqueurs « hors du départ »), vert : commit suivant.

## Passe 3 — qa-test (16/12)

- Tests du module, verts en local : achievements (19), achievements.withoutWorkout (2), exerciseRating (7), AchievementsCard (2, dont la
  garde « rien ne disparaît » : Constance et Volume par muscle toujours là), ExerciseSheetRating (2, garde : 1RM, record, 8 semaines),
  SummaryAchievements (2), SummaryGap, TrainingProgress.constancy. Gardes : plural.test.ts (pluriels « semaine » ajoutés),
  hardcodedUnits (séparateur par `SEP`), prudentReview ; self-computed-tests --write sans changement. Bundle : marqueurs « hors du
  départ » ajoutés à startBundle.test.ts, jugés par la CI (build non lancé sur ce poste chargé).
- Préchauffage (FIX-0302b) des JSON du contenu et des dépôts lus par les succès dans les tests du bloc et du résumé : sans lui, une
  attente `findBy*` dépassait une seconde sur ce poste chargé ; aucun délai allongé.
- Sur ce poste, plusieurs sessions en parallèle : timeFormat.arch et thousandsSeparator dépassent leurs 5 s par lenteur de la machine
  (aucune assertion en échec) ; la CI tranche.
- Mutants (`.codex-tmp/mutants.cjs`, 16/12), un à la fois, sur achievements.test.ts, achievements.withoutWorkout.test.ts et
  exerciseRating.test.ts (`--maxWorkers=1`) : 20 lancés.
  - ROUGE (16) : paliers de semaines, prolongation tous les 52, tous les 10 cycles, premier palier 20 kg, « arrêté » exclu, date de fin
    de bloc, montée depuis le niveau précédent, pesées postérieures ignorées, `withoutWorkout`, `condense`, CV / 0,2, variation / 10 %,
    3 séances minimum, fenêtre de 84 jours, séance future ignorée, bornes 0 à 5.
  - Survivant puis ROUGE : arrondi du 1RM (`Math.round` → `Math.floor`) : test ajouté (74,7 × 10 → 99,6, affiché 100, palier 100 ;
    rouge sous le mutant, vert avec le code).
  - Survivant : constante `STRENGTH_ACHIEVEMENT_LEVELS` jamais lue : retirée (code mort) ; mutant remplacé par « Débutant compté »
    (niveau de départ −1), ROUGE.
  - Survivants équivalents (2), sans test à ajouter : `sorted[i + 1] === today` (n'évalue qu'une fois par jour : optimisation, même
    résultat) et `streak <= best` → `<` (une série égale n'ajoute aucun palier).

## Passe 4 — code-reviewer (16/12, relecture à froid du diff)

- Couches : règles dans src/domain (pur, sans Tauri ni React) ; lecture par les repositories ; textes dans src/i18n ; couleurs par tokens.
- Aucun stockage, aucune table, rien sous src/sync ni src/domain/sync : relecture sync-icloud sans objet (D-1255).
- Le bloc « Succès » est un bloc à la demande à part, monté par l'hôte sous la constance : le module de Progrès › Entraînement, qui
  sert aussi la carte d'Aujourd'hui, n'importe rien de nouveau (premier affichage d'Aujourd'hui inchangé).
- Point relevé et corrigé : séparateur « · » écrit en dur dans un gabarit (garde C-076) ; pluriels sans variante au singulier.
- Choix visibles de l'agent soumis à Ali par le relevé des choix prudents : D-1200 (arrondi du 1RM, paliers dès la 1re séance),
  D-1201 (forme de la note), D-1202 (annonce condensée, cycles non annoncés au résumé).
- Verdict : **approuvé**, sous réserve de la CI verte (suite complète, bundle et e2e).

## Relecture à froid de #360 (18/12) : refusée, corrigée

CI rouge sur 349196d5a (run 49908911665) : tutoiement (2 textes) et compte du registre de docs/reprise.md. Corrections :

1. Tutoiement : « depuis ton historique », « tes 1RM estimés » ; rouge : run 49908911665 (tutoiement.test.ts) et marqueur
   « hors du départ » tutoyé dans 31fef4bca.
2. Fusion de main, relevé des choix prudents régénéré, compte du registre recalé (BL-228) ; D-1200 à D-1202 citent D-1310 à D-1312.
3. Strength Score : chaque ligne dit le niveau suivant, rien à Élite (D-1312) ; rouge 31fef4bca (`strengthRowText`, test avec profil).
4. Pesées : toutes lues (le score est rejoué depuis la première séance), plus seulement les 400 dernières ; rouge 31fef4bca
   (450 pesées).
5. Charges des paliers par `formatLocaleNumber` ; rouge 31fef4bca.

Non modifiés en attendant Ali (Q-153 à Q-155) : Débutant non compté, ligne de constance = meilleure série, note sur les valeurs brutes ;
`SummaryAchievements.tsx` inchangé.

## Réponses d'Ali du 18/12 (Q-153 à Q-155, D-1331 à D-1333, PR #371)

- D-1331 (Q-153 A) : Débutant non compté ; comportement codé gardé, rien changé.
- D-1332 (Q-154 B) : ligne de constance du bloc Succès = série en cours et record (« 3 semaines · record 8 », accord par `tPlural`) ;
  `achievements().streak.current` = série de `constancy` au jour `today`, retombée à 0 après une semaine sans séance.
  Rouge c7eec2ed7 (achievements.test.ts, AchievementsCard.test.tsx), vert au commit suivant.
- D-1333 (Q-155 A) : note = stabilité arrondie + progression arrondie (dixièmes entiers, aucun résidu flottant) ; chiffres par
  `formatLocaleNumber`. Rouge 80de66802 (exerciseRating.test.ts : 4,3 + 2,2 = 6,5 au lieu de 6,4 ; ExerciseSheetRating.test.tsx), vert b0eb97e29.
