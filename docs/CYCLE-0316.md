# CYCLE-0316 — Date de début du cycle, durée de pause d'inactivité tirée de la configuration

Ticket M (150k), lot 0.31.6. Chapitres : PRD § 12.2, § 12.5, § 12.6 (mésocycle, pause), § 11.3 et § 11.4 (décote d'inactivité,
explication), § 17.1 (constance). Demandes d'Ali du 06/12 (B1, B2). Décision : D-1010.

## Demandes

- **B1** : « Commencer le cycle » propose une date de début : aujourd'hui par défaut, « lundi prochain » en un geste, jamais dans le passé.
  Avant la date, l'écran dit « Le cycle commence le … » (texte `notStarted` existant) ; aucune séance n'est comptée comme manquée avant.
- **B2** : `detrainStartDays` vaut 14 dans la configuration ; les textes `explainInactivity*` et `alertInactivity*` disaient « 3 semaines »
  en dur. Les aligner sur la configuration (paramètre interpolé), avec un test qui échoue si la configuration change sans le texte.

## Lecture du code (avant)

- Le cycle est démarré dans `src/features/training/cycle/CycleView.tsx` (`startFresh`, `createMesocycleSpec` avec `startDate: today()`).
- La table `mesocycle` (catalogue `src/domain/sync/syncTables.ts`, migration 0007) a déjà la colonne publiée `start_date` ; `mesocycleState`
  rend déjà la phase `not-started` avant elle, et l'écran a déjà la branche `notStarted`. Rien ne pouvait seulement y conduire.
- « Manqué » : `countsAsMissedDay` (`programPause.ts`, règle du streak § 17.1, pauses seulement) ; la constance et l'adhérence
  (`progressStats.ts`) n'appliquent l'objectif du programme qu'à partir de la semaine de `since` = `startDate`.
- Décote : `inactivityCut` ne vaut plus de 0 qu'après **une semaine complète** au-delà de `detrainStartDays` (14 + 7 = 21 jours) : la
  phrase « 3 semaines » était juste par coïncidence, mais écrite en dur (un réglage de `detrainStartDays`, permis de 7 à 60 par exercice,
  la rendait fausse).

## Fait

- Domaine (pur) : `src/domain/training/cycleStart.ts` (`nextMonday`, `cycleStartFor`, `acceptCycleStart` qui refuse une date passée ou
  illisible, `isBeforeCycleStart`) ; `countsAsMissedDay(pauses, date, startDate?)` : jamais manqué avant le début ;
  `inactivityPauseDays(config)` (`constraints.ts`) = premier jour où la décote s'applique ; `explain.ts` émet `pause` (jours, configuration
  ACTIVE de la prescription, réglages par exercice compris) pour les 4 phrases et les 2 alertes d'inactivité.
- Textes : `fr.progression.ts` `{pause}` au lieu de « 3 semaines » (7 clés) ; `pauseWeeksOne/Many`, `pauseDaysOne/Many` ;
  `inactivityPauseText` (`progressionText.ts`) écrit la durée en semaines quand elle tombe juste (21 → « 3 semaines »), sinon en jours.
  `fr.trainingCycle.ts` : `startDateLabel`, `startToday`, `startNextMonday`. Texte `notStarted` réutilisé tel quel.
- Écran : `CycleView` ajoute le choix « Début du cycle » (Aujourd'hui / Lundi prochain (date)) au premier cycle ; la date est relue au geste
  et validée par le domaine (date passée : écriture refusée et dite). « Changer de programme » depuis le bilan garde aujourd'hui (inchangé).
  Le refus d'une date passée vit dans `acceptCycleStart`, appelé par « Commencer le cycle » seulement : `createMesocycleSpec` accepte
  encore toute date lisible (ses autres appelants passent aujourd'hui).
- Revue (06/12) : le jour du geste est lu une seule fois ; `MesocycleRepository.start(spec, { today })` (`today` obligatoire, passé aussi
  par le bilan) clôt un cycle actif au jour décidé par le domaine, `stoppedOnFor(début, today)` (`cycleStart.ts`) : ce jour quand le
  nouveau commence plus tard (avant : `ended_on` = début du nouveau, qui pouvait être futur), sinon le début ; appels de test mis à jour par
  script (`today` = début du cycle, comportement d'avant) ; un cycle « pas commencé » s'annule par
  l'arrêt existant « Terminer sans suite » (`closeMesocycle(…, 'stopped', aujourd'hui)`).

## Pourquoi « aucun jour manqué avant le début » tient

- `countsAsMissedDay` n'a **aucun appelant de production** : la garantie réelle vient de `progressStats.ts`, où l'objectif du programme ne
  s'applique qu'à partir de la semaine de `since` = `startDate` (`weeklyTargetFor`, `adherence` saute les semaines antérieures). Le
  paramètre `startDate` de `countsAsMissedDay` garde la règle du domaine cohérente pour un futur appelant.
- Rien ne propose ni ne compte une séance du cycle avant son début : `generationWeekOf` rend `null` hors phase `active`, et
  `GeneratedSession` (« Proposer une séance ») ne passe la semaine du cycle que si la phase est `active` (sinon « Cycle terminé ou pas encore
  commencé : séance proposée selon la routine ») ; le repère d'Aujourd'hui (`cycleWeekMarker`) rend `null` pour `not-started` ; le bilan
  hebdomadaire (`weeklyReview.ts`) aussi. Preuve : `cycleStart.test.ts` « avant la date : ni semaine de génération … ».

## Synchronisation

**La date de début est la colonne `start_date` de la table synchronisée `mesocycle`** (déjà publiée). Aucune migration, aucune colonne
nouvelle, aucun fichier sous `src/sync/**` ni `src/domain/sync/**` touché, aucun changement de ce qui est publié ni du moment de
publication : seule la valeur peut désormais être dans le futur (lundi prochain). Un appareil en 0.31.5 qui reçoit un tel cycle l'affiche
déjà « Le cycle commence le … » (phase `not-started` existante).

Cas préexistant consigné : `ACTIVE_ORDER` (`mesocycleRepository.ts`, `start_date DESC`) fait suivre un cycle futur devant un cycle en cours
si deux cycles actifs viennent de deux appareils hors ligne ; le choix est le même sur les deux appareils (ordre déterministe) et l'écran
dit « Plusieurs cycles sont actifs ».

**Relecture sync-icloud (passe séparée, 06/12) : APPROUVÉE** — aucun chemin sync touché (D-26 ne l'exigeait pas), `start_date` déjà
publiée, la 0.31.5 accepte une date future et affiche `notStarted` ; ses demandes (clôture à la date du jour, annulation d'un cycle pas
commencé, cas `ACTIVE_ORDER` ci-dessus) sont traitées dans cette PR.

## Critères (Given / When / Then)

1. Given aucun cycle, When l'écran Cycle s'ouvre, Then « Début du cycle » propose « Aujourd'hui » (coché) et « Lundi prochain (date) ».
   Test : `CycleView.test.tsx` « aujourd'hui par défaut, « lundi prochain » en un geste ».
2. Given « Lundi prochain » choisi un lundi 9 novembre, When « Commencer le cycle », Then `start_date` = 16 novembre, l'écran dit « Le cycle
   commence le 16 novembre. » jusqu'au 15, puis « Semaine 1 sur 5 » le 16. Test : `CycleView.test.tsx` « lundi prochain : … ».
3. Given une date antérieure à aujourd'hui, When elle est proposée au domaine, Then elle est refusée (`null`). Test : `cycleStart.test.ts`.
4. Given un cycle qui commence lundi prochain, When on calcule les jours manqués, l'adhérence et l'objectif de la semaine, Then aucun jour
   avant le début n'est manqué, l'adhérence est nulle et l'objectif reste celui par défaut. Test : `cycleStart.test.ts`.
5. Given `detrainStartDays` = 14 (ou réglé autrement), When une décote d'inactivité est expliquée, Then la phrase dit la durée tirée de la
   configuration (« 3 semaines » ; 10 → « 17 jours »), jamais une durée en dur. Tests : `inactivityPause.test.ts`,
   `inactivityText.cycle0316.test.ts` (échoue si un texte d'inactivité reprend une durée fixe ou si la configuration change sans le texte).

## Passes

- **product-owner** : périmètre B1 + B2 ; choix prudent « lundi prochain » strictement après aujourd'hui (un lundi propose le lundi
  suivant, aujourd'hui restant le défaut) ; pas de sélecteur de date libre (deux choix suffisent à la demande, la règle « jamais passée »
  est quand même dans le domaine). B2 : la durée dite est celle où la décote commence (21 j), pas le seuil brut (14 j), sinon la phrase
  serait fausse entre 14 et 20 jours ; consigné en D-1010.
- **agent du module (training-engine)** : tests rouges (commit « CYCLE-0316 : tests rouges », 9 échecs), puis vert.
- **qa-test** : nouveaux tests verts ; suites `src/domain/training`, `src/features/training/session`, `src/features/progress`, garde des
  milliers vertes (node : 122 fichiers, 1 489 tests). DOM : sous forte charge locale, des tests attendent au-delà de 1 s (premier rendu à
  froid ; « sans cycle … » et « commencer … » de `CycleView.test.tsx` échouent de même sur origin/main 0.31.5) ; relancés avec
  `--maxWorkers=2`, les 19 fichiers concernés passent (94 tests). Attentes existantes mises à jour pour le nouveau paramètre `pause` (intention
  gardée) : `constraints.test.ts`, `prescribe.i408.test.ts`, `fixAssist.test.ts` (toujours aucun `cut`), rendus figés de
  `progressionText.test.ts` (texte affiché inchangé, « 3 semaines » ; 4 clés de durée ajoutées à `progression-rendus.json`).
- **code-reviewer** : couches respectées (règle dans `src/domain`, écran dans `src/features`, textes dans `src/i18n`) ; `CycleView` reste à
  la demande (aucun module ajouté au départ) ; types des paramètres contrôlés par `ProgressionParamsCovered` (tsc vert) ; aucune
  couleur, aucun texte en dur.
