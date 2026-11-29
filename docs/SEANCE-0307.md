# SEANCE-0307 — séance et moteur, lot SEANCE-A (0.30.7)

Origine : docs/plan-fait-en-partie.md, lot SEANCE-A (six lignes). Chapitres : 11 (moteur, config), 12 (Recovery Split, cycle), 13 (séance), 14 (bibliothèque, fiche), 18 (états dégradés). Budget M.

## Critères

- C-009 — Given `config.ts`, When on lit le commentaire de `RECOVERY_SPLIT_CONFIG`, Then il cite le seuil de 50 % décidé par Ali (D-318 (4)) et ne le dit plus « à confirmer ».
- C-075 — Given la lecture de la carte Séance qui échoue (Aujourd'hui ou accueil de l'Entraînement), When la carte s'affiche, Then « La séance du jour n'a pas pu être lue. » est dit (`role="alert"`) avec « Réessayer » ; une relecture réussie rend la carte et retire le message.
- C-074 — Given un écran Entraînement ouvert (carte Séance, section Cycle) avant minuit, When l'app revient au premier plan après minuit (ou que minuit passe, même crochet `useLocalDay` qu'Aujourd'hui, D-607), Then le jour est relu sans rouvrir l'écran (la semaine du cycle passe de 1 à 2). Nutrition : déjà relu par `useCurrentDay` (C-096) ; rien n'y est touché.
- C-079 — Given un rejet dans les écrans d'entraînement (relecture après « Créer le groupe », reprise d'une séance ouverte illisible au départ, routine illisible à l'ouverture, relecture des données après une écriture de Bibliothèque ou Matériel), Then il est dit à l'écran ou journalisé (`training`), jamais perdu.
- § 14.2 a — Given au moins deux séances en 8 semaines, When la fiche d'exercice s'ouvre, Then le graphique a deux axes lisibles (charges en kg, dates de la première et de la dernière séance), une image nommée par une phrase, et un tableau des valeurs (séance, 1RM estimé) pour VoiceOver ; SVG maison (D-394).
- C-067 — Given un suivi GPS en cours, When l'app est fermée de force puis rouverte, Then le suivi est retrouvé (distance, durée jusqu'au dernier instant gardé) avec « Reprendre le suivi », « Arrêter et reporter » et « Abandonner le suivi » ; un suivi reporté mais pas encore enregistré est retrouvé aussi ; l'enregistrement ou l'abandon l'efface ; stockage indisponible : dit à l'écran ; brouillon illisible : effacé. Aucune position publiée, exportée, journalisée ni envoyée.

## Passes

- product-owner : critères ci-dessus ; décisions D-880 à D-887 (choix prudents) ; question Q-51 (brouillon GPS et sauvegarde iCloud de l’iPhone) ; aucune hypothèse H-n.
- training-workout : `config.ts` (commentaire, D-884) ; `TodaySessionCard` (échec dit avec « Réessayer », D-880 ; jour par `useLocalDay`, D-881) ; `CycleView` (relecture au changement de jour) ; `ActiveSession`, `StartSession`, `RoutinesView`, `trainingState` (rejets dits ou journalisés, D-882) ; `exerciseSheet.ts` (`SheetTrend.points`) et `ExerciseSheetStats` (axes, image nommée, tableau, D-883) ; `cardio/gpsDraft.ts`, `CardioGps`, `CardioView` (brouillon local du suivi GPS, D-885, D-886). Nutrition : aucun fichier touché (jour déjà relu par `useCurrentDay`, C-096), pour ne pas croiser NUTRI-0307. Textes dans `fr.training.ts` et `fr.cardio.ts` ; aucun module nouveau au départ.
- qa-test : rouge 5830a882 (17 cas dans 5 fichiers neufs, tous rouges pour la bonne raison, dont 3 rejets non gérés). Vert : les mêmes, plus les suites training, cardio, app, domain/training et geolocation ; lint et typage propres. Hygiène : `CardioGps.test.tsx` et `Ergo02Screens.test.tsx` effacent le brouillon GPS après chaque cas (un suivi laissé en cours le garde désormais) ; `exerciseSheet.test.ts` attend aussi `points`. Aucune attente allongée ni test retiré.
- code-reviewer : relecture : voir la PR. Relecture de confidentialité : bloquant corrigé (brouillon GPS effacé par « Repartir de zéro », fait ici ou reçu, D-887 ; rouge 42863a1d) ; D-885 et gpsDraft.ts corrigés (stockage WebKit dans la sauvegarde iCloud de l’iPhone : Q-51) ; suggestions appliquées (variable masquée renommée dans TodaySessionCard, brouillon effacé à l’enregistrement seulement s’il est arrêté, réécriture au rythme du minuteur pendant une perte de signal).

## Preuves

- C-009 : `src/domain/training/config.seance0307.test.ts`.
- C-075, C-074 : `src/features/training/session/TodaySessionCard.seance0307.test.tsx` (carte, section Cycle ; le minuteur de minuit est celui de `useLocalDay.test.tsx`).
- C-079 : `src/features/training/seance0307.errors.test.tsx`.
- § 14.2 a : `src/features/training/library/ExerciseSheetChart.seance0307.test.tsx`.
- C-067 : `src/features/cardio/CardioGps.seance0307.test.tsx` ; `geolocationGuard.test.ts` vert (aucun réseau ni journal dans les modules de position).

## Reste

- Constats d'Ali (docs/constats-ali.md, 0.30.7) : C-074 à minuit sur les deux appareils ; C-067 après une fermeture forcée sur l'iPhone (persistance du stockage local de la WebView prouvée en jsdom seulement, D-36).
