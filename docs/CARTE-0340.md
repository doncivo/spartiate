# CARTE-0340 — carte du corps colorée (deux vues) et « Équilibre des mouvements » (lot 0.34, point 4 ; BL-224, D-1052)

Sources : D-1052 (Ali, 10/12), D-1110 (choix d'un agent posé en question avant d'être codé), docs/LOT-0.34.0.md (point 4). Chapitres :
16 (§ 16.3 récupération par muscle), 17 (§ 17.1 volume par muscle face à la plage), 18 (§ 18.4 charte, § 18.6 accessibilité).
Code existant relu : src/domain/recovery/muscleRecovery.ts, src/domain/training/progressStats.ts (`weeklyMuscleVolume`,
`volumeRangeStatus`, `trailingWeeks`), src/domain/training/config.ts (`DEFAULT_PROGRESS_CONFIG.volumeRange` 10–20, D-448 ;
`RECOVERY_SPLIT_CONFIG.spareBelowPercent` 50 ; `splitGroups`), src/features/onboarding/BodyMap.tsx et
src/features/training/library/LibraryBodyMap.tsx (silhouettes face/dos, 11 zones), content/exercises (34 muscles, champ `pattern` des
196 exercices). Taille L, budget 400 k. Lecture seule : aucune table, aucune migration, rien dans src/sync (pas de relecture sync-icloud).

## Passe product-owner : critères (Given / When / Then)

Fixé par D-1052, le PRD ou le code (aucune question) :

1. **Deux vues, lecture seule.** Récupération du jour par muscle sur Aujourd'hui ; volume de la semaine face à la plage cible dans
   Progrès ; bloc « Équilibre des mouvements » (poussée/tirage, haut/bas, 4 semaines). Aucune table nouvelle : la récupération se lit par
   `RecoveryRepository.listMuscles(jour)` et `muscleRecoveryPercentAt` (C-062), le volume par `weeklyMuscleVolume` (séances closes).
2. **Inconnu ≠ récupéré.** Given un muscle sans ligne `muscle_recovery` du jour, Then sa zone n'est jamais dite « 100 % » : elle est
   dite « pas de séance récente » (règle de muscleRecovery.ts : « inconnu ≠ 100 % »). Un identifiant hors catalogue est ignoré, jamais deviné.
3. **Plage cible.** La plage est celle de Progrès : 10 à 20 séries par muscle et par semaine, bornes comprises (D-448, `volumeRange`).
4. **Séries comptées.** Séries validées des types `work` et `timed` (`volumeSetKinds`, § 17.1) ; échauffement, drop et partielle exclus.
5. **Jamais la couleur seule (§ 18.6).** Given la carte affichée, Then chaque zone colorée a une ligne de texte lisible au lecteur
   d'écran (muscle, valeur, palier en mots) ; les silhouettes sont un reflet masqué aux technologies d'assistance (motif D-538 de la
   bibliothèque). Couleurs par tokens (`--ct-color-ok`, `--ct-color-warn`, `--ct-color-danger`, `--ct-color-bronze`), aucune en dur.
6. **À la demande.** Given le premier affichage d'Aujourd'hui, Then aucun module de la carte n'est dans le départ :
   tests/bundle/start-modules.json inchangé, plafond 358 400 octets gzip ; la carte a son hôte et son catalogue de textes.
7. **Rien ne disparaît.** Aujourd'hui et Progrès gardent tous les éléments de docs/refonte/inventaire/aujourdhui.json et progres.json
   (gardes `TodayScreen.inventory.test.tsx`, `SectionNoticeProgress.inventory.test.tsx`).
8. **Calculs purs** dans src/domain, vecteurs inventés ; nombres affichés par `formatLocaleNumber`, textes dans src/i18n.

Non fixé : dessin, paliers, semaine comparée, classement des exercices, fenêtre du rapport, emplacement, textes → questions ci-dessous
(D-1110). Le ticket s'arrête sur ces points ; la PR reste en brouillon.

## Questions pour Ali

Q-CARTE-1 : Dessin de la carte et muscles affichés. A — reprendre la silhouette face/dos déjà dans l'app (onboarding, bibliothèque) :
11 zones (pectoraux, dos, épaules, biceps, triceps, avant-bras, abdominaux, quadriceps, ischio-jambiers, fessiers, mollets) ; chaque
muscle du catalogue rattaché à une zone (grand dorsal, trapèzes, érecteurs, lombaires → dos ; les 6 « deltoïdes / coiffe / épaules » →
épaules ; brachial → biceps ; brachio-radial, fléchisseurs → avant-bras ; adducteurs → quadriceps ; moyen et petit fessier → fessiers ;
gastrocnémien, soléaire, tibial antérieur, extenseurs des orteils → mollets ; obliques, carré des lombes, fléchisseurs de hanche →
abdominaux) ; la liste en texte sous la carte reste par muscle (le détail n'est pas perdu) ; B — nouveau dessin plus fin, une zone par
muscle principal (environ 20 : deltoïdes avant / arrière séparés, trapèzes, lombaires, adducteurs, obliques…), à dessiner et à relire
avant intégration ; Recommandation : A (dessin déjà validé, cohérent avec la bibliothèque, liste détaillée dessous).

Q-CARTE-2 : Récupération du jour (Aujourd'hui) : couleur d'une zone et paliers. A — la zone prend le muscle le MOINS récupéré de la zone
(même règle que « la moins récupérée l'emporte » de § 16.3) ; trois paliers : moins de 50 % « à ménager » (rouge, seuil déjà utilisé
par la Recovery Split, `spareBelowPercent` 50), 50 à 99 % « en récupération » (bronze), 100 % « récupéré » (vert) ; zone sans ligne :
« pas de séance récente » (neutre) ; texte par muscle : « Pectoraux : 61 %, en récupération, 100 % jeudi 14:00 » ; B — même règle de
zone, quatre paliers : 0–49 % / 50–79 % / 80–99 % / 100 % (« à ménager », « en récupération », « presque prêt », « récupéré ») ;
Recommandation : A (aucun seuil nouveau, même seuil que la séance).

Q-CARTE-3 : Volume (Progrès) : semaine comparée à la plage 10–20 et valeur d'une zone. A — dernière semaine COMPLÈTE, comme la ligne
de plage déjà affichée sous « Volume par muscle » (D-455) ; trois paliers « sous la plage » (bronze), « dans la plage » (vert),
« au-dessus de la plage » (rouge) ; zone = son muscle le plus travaillé (pas la somme : un développé militaire ne compte pas deux fois
pour deltoïdes antérieurs et moyens) ; zone sans série : « aucune série » (neutre) ; texte : « Pectoraux : 12 séries, dans la plage
(10 à 20) » ; B — semaine EN COURS (le lundi, presque tout est « sous la plage »), mêmes paliers et même valeur de zone ; Recommandation :
A (la carte et la ligne de plage du même écran disent la même chose).

Q-CARTE-4 : « Équilibre des mouvements » : classement des exercices et unité. A — par le champ `pattern` du contenu, une série validée
(travail, chrono) compte 1 : poussée = push-horizontal, push-vertical ; tirage = pull-horizontal, pull-vertical ; haut = push-*, pull-*
et isolation des groupes du haut (pectoraux, dos, épaules, biceps, triceps, avant-bras) ; bas = squat, lunge, hinge et isolation des
groupes du bas (quadriceps, ischio-jambiers, fessiers, mollets) ; hors des deux rapports : core et carry (abdominaux, portés) ; les
isolations (curl, extension, élévation latérale) restent hors de poussée/tirage ; B — comme A, mais les isolations rangées par groupe
dans poussée/tirage (pectoraux, triceps → poussée ; dos, biceps → tirage ; épaules et avant-bras hors) ; C — comme A, en tonnage
(charge × répétitions) au lieu des séries ; Recommandation : A (règle lisible, déjà portée par le contenu, même unité que le volume).

Q-CARTE-5 : « Équilibre des mouvements » : fenêtre et lecture. A — les 4 dernières semaines complètes (comme l'adhérence,
`adherenceWeeks` 4) ; deux lignes chiffrées sans jugement : « Poussée 42 séries · Tirage 38 séries (53 % / 47 %) », « Haut 80 séries ·
Bas 46 séries (63 % / 37 %) » ; moins de 10 séries classées : « pas assez de séances pour un rapport » ; B — mêmes 4 semaines, plus une
mention « écart marqué » quand un côté dépasse 60 % (seuil à poser en H- non prouvée) ; C — 4 semaines glissantes, semaine en cours
comprise, lecture A ; Recommandation : A (aucun seuil non prouvé, semaines comparables entre elles).

Q-CARTE-6 : Emplacements. A — Aujourd'hui : dans la carte Récupération, une ligne repliable « Par muscle » qui charge la carte à
l'ouverture (rien de plus au premier affichage) ; Progrès › Séances : la carte en tête du bloc « Volume par muscle » (liste actuelle
gardée dessous, elle sert de texte accessible), puis le bloc « Équilibre des mouvements » juste après ; mêmes places sur PC et iPhone ;
B — Aujourd'hui : bloc propre « Carte du corps » sous Récupération, replié ; Progrès : sous-onglet nouveau « Carte » (carte, volume et
équilibre) ; Recommandation : A (aucun bloc nouveau sur Aujourd'hui, chargement à l'ouverture, Progrès sans onglet de plus).

## Réponses d'Ali (15/12) : tout en A

Q-CARTE-1 à 6 = Q-103 à Q-108, tranchées A : D-1238 (dessin, 11 zones, table de rattachement), D-1239 (récupération : muscle le moins
récupéré, < 50 / 50–99 / 100, « pas de séance récente »), D-1240 (volume : dernière semaine complète, muscle le plus travaillé, plage 10–20),
D-1241 (classement par `pattern`), D-1242 (4 semaines complètes, parts sans jugement, < 10 séries = « pas assez de séances »), D-1243
(emplacements). Lectures de l'agent, sans texte ni calcul nouveau : « pas assez de séances » est dit par rapport, précédé de son nom
(« Poussée / tirage : … », « Haut / bas : … ») ; l'heure du 100 % est dite par le jour de la semaine (au plus 6 jours plus tard, 96 h × 1,5) ;
une isolation d'exercice personnalisé (sans groupe) reste hors du haut / bas ; étiquette d'accessibilité de la liste du volume : « Carte du
volume » (non affichée).

## Passe agent du module (training, recovery) : ce qui ne dépend pas des réponses

- src/domain/training/bodyMap.ts : les 11 zones de la silhouette existante (`BODY_ZONES`), `groupByZone` (répartit des lignes par
  muscle dans les zones selon une table donnée, garde chaque muscle pour le texte, met à part les muscles sans zone, jamais devinés),
  `tierOf` (palier d'une valeur selon des seuils croissants donnés). La table de rattachement et les seuils attendent Q-CARTE-1 à 3.
- src/domain/training/movementBalance.ts : `movementBalance` (séries validées des types comptés sur une plage de jours [from, to), par
  catégorie donnée par l'appelant : poussée / tirage, haut / bas ; séries sans catégorie et d'exercices introuvables comptées à part) et
  `sharePercent` (parts entières dont la somme fait 100, `null` sans série). Le classement attend Q-CARTE-4, la fenêtre Q-CARTE-5.
- Aucun écran branché avant les réponses (D-1110) : aucun texte, aucune couleur, aucun module au départ, inventaires inchangés.
- D-1140 (technique) : calculs de la carte et de l'équilibre dans src/domain/training, règles passées en paramètre.

## Passe qa-test

- Tests rouges : commit « CARTE-0340 : tests rouges » (src/domain/training/bodyMap.test.ts, movementBalance.test.ts ; modules absents).
- Rouge : commit 60b648286 (2 fichiers en échec, modules absents). Vert : commit « CARTE-0340 : calculs purs de la carte et de
  l'équilibre » : 2 fichiers, 14 tests verts ; eslint des 4 fichiers et `npm run typecheck` verts ; gardes prudentReview,
  selfComputedTests (aucun recalcul nouveau : attendus écrits en dur), docs-paths vertes.
- Mutants (script, fichier restauré après chacun) : 7 sur 7 tués — `!set.done` retiré ; borne `to` incluse ; `unknownSets` non compté ;
  `sharePercent` sans garde du zéro ; `tierOf` en `>` au lieu de `>=` ; muscle sans zone non mis à part ; tri des muscles d'une zone retiré.
- Bundle : aucun module importé par le départ ni par un écran (les deux modules ne sont importés que par leurs tests) ;
  start-modules.json inchangé. `npm run test:bundle` : 217 / 218, seul échec IMPORT-0303 (pdfjs-dist), artefact connu de la jonction
  node_modules (déjà noté en SEMAINE-0330), laissé à la CI. Inventaires Aujourd'hui et Progrès inchangés (aucun écran touché).

## Passe agent du module, second tour : écrans (après les réponses)

- Domaine : `MUSCLE_ZONE`, `zoneOfMuscle`, `recoveryTier`, `recoveryZones`, `volumeZones` (bodyMap.ts) ; `movementCategoryOf`,
  `balanceWindow`, `balanceRatio` (movementBalance.ts).
- Aujourd'hui : ligne « Par muscle » dans la carte Récupération (RecoveryToday.tsx), dont le contenu `TodayMuscleMap` est un bloc à la
  demande (import dynamique à l'ouverture, catalogue fr.bodyMap avec lui) ; lignes du jour du résumé affiché, relues à l'heure (C-062).
- Progrès › Séances : carte en tête de « Volume par muscle » (une ligne par zone) et bloc « Équilibre des mouvements » juste après.
- Silhouette : src/features/bodymap/BodyMapFigure.tsx (masquée aux technologies d'assistance), couleurs par tokens (bodyMap.css :
  `--ct-color-danger`, `--ct-color-bronze`, `--ct-color-ok`, `--ct-color-surface-raised`).
- Inventaires : aujourdhui.json (+2), progres.json (+3), planchers relevés (210, 366), sondes DOM ajoutées.

## Passe qa-test, second tour

- Rouge : ddaeb792e (20 tests rouges : 13 du domaine, 7 DOM ; inventaires et garde du départ). Vert : commit de code (sauvegarde 8e29b4775
  après l'arrêt du PC du 15/12, vérifiée : contenu identique à l'index d'avant l'arrêt), puis commit de reprise.
- Ciblés verts : bodyMap, movementBalance (27), TodayMuscleMap (4), TrainingProgress.carte0340 (4), RecoveryToday, TrainingProgress.volume ;
  plural, thousandsSeparator, hardcodedUnits verts ; inventaires DOM d'Aujourd'hui et de Progrès (TodayScreen.inventory,
  SectionNoticeProgress.refonte et .inventory) verts ; inventory.test.ts : formes d'aujourdhui et progres vertes, autres cas en dépassement
  de 5 s sur ce PC chargé (lecture de tout le dépôt), comme timeFormat.arch : laissés à la CI.
- Correctif de test (avant tout code) : les lignes `muscle_recovery` du test ne portaient pas de `day` (refusées par le dépôt) ; premiers
  imports à froid (bloc de la carte, catalogues, dépôts) faits en `beforeAll`, sans délai ni attente allongée.
- Mutants (un à la fois, fichier restauré et vérifié) : 7 sur 7 tués au domaine (moins récupéré → plus récupéré, plus travaillé → moins,
  zone à 0 série colorée, adducteurs → fessiers, charnière hors du bas, minimum de 10 retiré, fenêtre jusqu'à aujourd'hui) ; 5 sur 5 aux
  écrans (ligne « pas de séance récente » retirée, `aria-hidden` retiré, bloc Équilibre retiré, fenêtre de l'équilibre sans fin, ligne
  « Par muscle » ouverte au départ). Incident : deux séries de mutants concurrentes le 15/12 ont écrasé RecoveryToday.tsx ; restauré depuis
  l'index et vérifié par diff (une série à la fois depuis).
- Garde unusedKeys (CI run 49904775743, rouge : 17 clés construites de fr.bodyMap) : familles `zone_*`, `recovery_*`, `volume_*` déclarées dans sa WHITELIST comme les autres catalogues (appels typés par `keyof typeof bodyMapFr`) ; vert en local.
- Départ : TodayMuscleMap.tsx ajouté à la garde « bloc à la demande, hors du départ » ; start-modules.json inchangé.

## Passe code-reviewer

- Relecture à froid du diff (domaine seul) : approuvé pour la partie livrée. Pur (aucun import React, Tauri, db), couches respectées,
  entrées non modifiées, aucun texte ni couleur. `groupByZone` ne remplit pas les zones vides (une zone sans ligne reste « inconnue »,
  conforme au critère 2).
- Second tour, relecture à froid du diff complet : **approuvé**. Couches : calculs dans src/domain (bodyMap.ts, movementBalance.ts), lecture par
  les dépôts existants, aucune table. Règles conformes à D-1238 à D-1243 (seuil 50 tiré de `RECOVERY_SPLIT_CONFIG`, plage de
  `DEFAULT_PROGRESS_CONFIG`, aucune constante recopiée dans l'écran). § 18.6 : silhouette masquée, chaque zone dite en mots. Nombres par
  `formatLocaleNumber` / `formatTenth`, heures par `formatTime`, textes dans fr.bodyMap / fr.recovery / fr.trainingProgress, couleurs
  par tokens. Lecture rafraîchie à la synchro (`muscle_recovery`). Points non bloquants : tracé de la silhouette copié une troisième fois
  (onboarding, bibliothèque, carte) pour garder les blocs séparés ; renvois fichier:ligne anciens de RecoveryToday décalés de 4 lignes.
