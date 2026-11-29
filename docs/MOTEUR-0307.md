# MOTEUR-0307 — distance au moteur et à l'écran, réglages du moteur par exercice (lot MOTEUR-A, 0.30.7)

Origine : docs/plan-fait-en-partie.md (lot MOTEUR-A) ; lignes BL-112 (D-385, D-570, DATA-0293) et § 11 (D-569, DATA-0293). Chapitres : 11 (moteur
de progression), 12 (mésocycle, deload), 13 (séance active), 14 (fiche d'exercice). Budget M.

## Critères

- Given un exercice de distance (marche du fermier) et une séance close 20 kg × 30 · 30 · 30 m, plage 20 à 40 m, When la séance suivante
  s'ouvre, Then la proposition est 20 kg × 33 · 30 · 30 m (« +3 m sur la série 1 »), sans 1RM.
- Given 20 kg × 20 m partout, plage 20 m, Then 22 kg × 20 m (« +2 kg et retour au bas de la plage ») ; Given 10 kg × 20 m (12 kg ferait +20 %
  de travail), Then 10 kg × 22 m partout (plafond de 10 %) ; maximum du matériel ou aucune grille : pas de mètres, raison dite.
- Given Dur, deload, pause de 3 semaines, séance partielle : mêmes valeurs ; moitié des séries et charge × 0,8 vers le bas ; mêmes valeurs ;
  séance ignorée. Une série d'avant sans distance compte ses répétitions comme des mètres.
- Given une série de distance à faire, When elle s'affiche, Then le champ « Distance (m) » remplace les répétitions (pré-rempli par une
  cible unique) ; When Ali la valide, Then la distance est écrite dans la même transaction ; vide : « Indique la distance en mètres avant de
  valider. » ; validée : « 24 kg · 20 m » (séance et historique). La distance n'est jamais changée sur une séance close.
- Given la fiche d'un exercice, When « Réglages du moteur » s'ouvre, Then un champ par constante ajustable (valeur par défaut et bornes
  dites) ; Enregistrer écrit la surcharge (pourcentage → fraction), hors bornes : refus nommé, rien d'écrit ; « Revenir aux valeurs par
  défaut » efface tout. La séance et la carte « Séance du jour » passent ces surcharges au moteur.

## Passes

- product-owner : critères ci-dessus ; décisions D-900 (règle de la distance, choix prudent : le PRD § 11 ne la fixe pas), D-901
  (`ENGINE_VERSION` 7), D-902 (écran et passage des surcharges) ; aucune hypothèse H-n.
- training (agent du module) : `prescribeUnloaded` en mode distance (`distanceStepM`, grille de la charge tenue, plafond du travail) ;
  `explainPrescription` (trois phrases) ; `SetEntry.distanceM` et `validateSetEntry` ; repository : `validateSet` / `updateSet` écrivent
  `distance_m` (séance ouverte seulement), `history` la lit ; `SetRow` (mode distance), `ExerciseProgression` (valeur et écriture en mètres),
  `HistorySetRow` ; `configOverridesOf` (séance et carte) ; `ProgressionTuning` à la demande dans la fiche (`LibraryView`), catalogue
  `fr.trainingTuning.ts` chargé avec lui ; module pur `tuning.ts`. Aucune migration : `workout_set.distance_m` (0023) et
  `progression_profile.config_overrides` (0023, déclencheur propre) suffisent ; aucun champ publié nouveau, aucun changement du moment de
  publication.
- Fichiers des PR ouvertes : `ActiveSession.tsx` (SEANCE-0307) touché d'UNE ligne (prop `distance` de `SetRow`), nécessaire pour la saisie ;
  `TodaySessionCard`, `ExerciseSheetStats` et le cardio non touchés.
- qa-test : rouge 5cd42f42, vert ecc91221 (vecteurs distance, saisie, repository, `SetRow`, réglages ; épinglages de version) ; vert ensuite ; test de
  l'historique ajouté après coup, vu rouge en retirant le changement de `HistorySetRow` puis vert. Locaux : domaine training, repository,
  session, bibliothèque, i18n ; `programImport.qa.test.ts` expire à 5 s sur ce poste, aussi sur main sans ce ticket (connu).
- code-reviewer : relecture : voir la PR.

## Reste

- BL-112 : corriger la distance d'une série d'une séance close (historique) demande un déclencheur propre pour `distance_m` (migration,
  relecture sync-icloud), non fait ; le contrôle de charge aberrante ne s'applique pas aux séries de distance (lu sur les répétitions).
- BL-112 : `valued()` prend toute ancienne valeur de répétitions ≥ 1 comme des mètres ; une valeur de remplissage (1, 8) fausserait la proposition :
  constat d'Ali (ouvrir un exercice de port, vérifier la distance proposée, la corriger en séance au besoin).
- Constats d'Ali : docs/constats-ali.md, 0.30.7 (iPhone : distance en séance, ancienne valeur de répétitions ; PC : réglages du moteur).
- Relecture (PR #277) : approuvée ; suggestions appliquées (assertion « hors du départ » de `ProgressionTuning.tsx`, constat ci-dessus).
