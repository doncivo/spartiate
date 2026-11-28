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

- product-owner : critères ci-dessus ; décisions D-880 à D-889 (choix prudents) ; aucune hypothèse H-n.
- training-workout : voir « Fait ».
- qa-test : voir « Preuves ».
- code-reviewer : relecture : voir la PR.
