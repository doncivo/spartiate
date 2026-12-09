# TRAIN-0323 — Entraînement en 4 onglets (Programme, Journal, Cardio, Bibliothèque), lot 0.32 « LOT 5 — ENTRAÎNEMENT »

Sources : docs/LOT-0.32.0.md (LOT 5), D-1012, D-1013, D-1020, D-1030, D-1040, inventaire docs/refonte/inventaire/entrainement.json (543 éléments).
Chapitres : 12 (programmes, mésocycle), 13 (séance), 18 (écrans). Aucune migration, aucune table publiée changée, rien dans src/sync,
src/domain/sync, src-tauri/src/sync. Hors périmètre : écran de séance active (SEANCE-0323), Plus (PLUS-0324). Taille M, budget 150 k.

## Passe product-owner : critères

1. **Quatre onglets.** Given l'onglet Entraînement (iPhone ou PC), When il s'ouvre, Then la barre « Sections de l'entraînement » montre
   exactement Programme, Journal, Cardio, Bibliothèque, sans défilement, tenant en 440 px (estimation jsdom, preuve réelle en e2e iphone).
2. **Programme = Routines + Cycle.** Given l'onglet Programme, When il s'ouvre, Then le cycle (état, formulaire, bilan, pause) et les
   routines (liste, programmes de départ, import, éditeur) y sont tous deux ; les anciennes routes `routines` et `cycle` ouvrent Programme.
3. **Matériel ne disparaît pas.** Given que Plus › Matériel n'est pas livré (PLUS-0324), When on ouvre Programme, Then une ligne
   « › Matériel » en bas de Programme ouvre les profils (route `equipment` : ligne ouverte). PLUS-0324 la déplacera dans Plus.
4. **Journal inchangé ; Bibliothèque inchangée** sauf l'aide des réglages du moteur derrière ⓘ.
5. **Cardio compact.** Ressenti en 10 boutons sur une ligne (un 2e toucher sur le choix l'efface : « — » reste possible) ; aides de
   l'en-tête, du GPS, de la durée et du ressenti derrière ⓘ ; plus d'espace vide entre les champs.
6. **Explications derrière ⓘ** (cibles de l'inventaire) : programmes de départ, import (intro, guide, confidentialités, aperçu), cycle
   (intro, illimité, montée, répéter, régénérer, pause, montée en cours, RIR d'isolation, prochaines semaines, priorité, portée).
7. **D-1040.** Given le bilan d'un cycle, When on touche « Changer de programme », Then le choix « Début du cycle » propose « Aujourd'hui »
   (coché par défaut) ou « Lundi prochain (date) » ; un lundi, « Lundi prochain » est le lundi suivant ; la date est relue au geste et
   une date passée n'est jamais écrite ; l'ancien cycle est clos le jour du geste.
8. **Rien ne disparaît.** Garde DOM `src/features/training/TrainingScreen.inventory.test.tsx` : une sonde par élément hors écran de séance
   (les éléments « Séance (écran plein) » relèvent de SEANCE-0323, écran inchangé ici), iPhone et PC.
9. Plateforme lue sur `container.platform.os`, jamais sur la largeur ; textes dans src/i18n ; couleurs par token ; nouveaux blocs à la
   demande, liste blanche du bundle de départ inchangée.

## Passe agent du module (training) : réalisation

- `TrainingScreen` : barre de 4 onglets (`program`, `history`, `cardio`, `library`) sans défilement ; les routes `routines`, `cycle`,
  `equipment` ouvrent Programme (palette inchangée) ; Programme = région « Cycle » (bloc à la demande) + région « Routines » + ligne
  « › Matériel » (`DisclosureRow`, ouverte par la route `equipment`).
- `CycleView` : un seul ⓘ près du titre pour intro, montée en cours, RIR d'isolation, prochaines semaines, priorité, portée ; ⓘ pour
  illimité, montée, répéter, régénérer, pause. D-1040 : le choix « Début du cycle » est rendu aussi en mode « change », remis sur
  « Aujourd'hui » à l'ouverture ; date relue au geste (`acceptCycleStart`), ancien cycle clos au jour du geste (même lecture du jour).
  Lectures du chargement lancées ensemble (plus de refus orphelin « Base fermée » au démontage, révélé par Programme).
- Cardio : ressenti en 10 boutons `aria-pressed` (2e toucher = effacé), aides en ⓘ (en-tête, GPS, durée, ressenti), écarts réduits.
- Routines (programmes de départ), import (intro + guide + confidentialité, aperçu), PDF (confidentialité), réglages du moteur : ⓘ.
- Aucune clé i18n retirée (`sectionProgram` ajoutée) ; aucune migration ; rien dans src/sync ; PdfReader reste à la demande.
