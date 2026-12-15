# ADR 0021 — Méthodes de progression des programmes connus

- Statut : **accepté pour le schéma de contenu et les règles pures ; branchement du moteur décidé par Ali (Q-PROG-1 A, Q-PROG-8 A :
  D-1223, D-1230), à livrer et à accepter en PROG-0341**.
- Date : 2026-12-15
- Ticket : PROG-0340 (BL-221, D-1049, D-1074 ; lot 0.34, fonction 1). Décisions de l'agent : D-1120 à D-1123.
- Complète : ADR 0001 (couches), PRD § 11 (moteur), § 12.2 et § 12.5 (mésocycle, programmes de départ).

## Contexte

Les 4 programmes de départ (`content/programs`, schéma 1) partagent une périodisation générique de 5 semaines (D-20) et la double
progression du § 11. Les programmes connus de D-1049 ont leurs propres règles : 5/3/1 en cycle de 4 semaines en pourcentage d'une
« training max » (TM) ; 5×5 linéaire (+ charge à chaque réussite, −10 % après 3 échecs) ; GZCLP en niveaux T1, T2, T3 avec paliers ;
nSuns en séries en pourcentage de la TM avec hausse selon une série AMRAP. Le contrat actuel du moteur (`prescribe`, § 11.1) ne porte ni
TM, ni palier, ni compteur d'échecs.

## Décision

1. **Schéma de contenu 2, additif** (D-1120). Un fichier de programme porte `schemaVersion: 1` (inchangé, validé comme avant) ou
   `schemaVersion: 2`. Le schéma 2 ajoute un bloc `progression` (`method` parmi `double-progression`, `wendler-531`, `linear`, `gzclp`,
   `nsuns`, et les constantes publiées de la méthode : semaines du 5/3/1, part de la TM, échecs avant décharge et facteur, paliers GZCLP,
   seuil T3) et, sur chaque ligne, une `prescription` (`double-progression`, `wendler-main`, `wendler-supplemental`, `linear`, `gzclp`,
   `percent-sets`). Les champs du schéma 1 restent tous présents (séries, plages, repos), pour qu'une ligne reste lisible par
   `programToRoutine`. `mesocycleWeeks` vaut 5 (D-20) pour `double-progression`, 4 pour `wendler-531`, `null` sinon.
2. **Règles pures** dans `src/domain/training/programMethods.ts` (D-1121) : aucune lecture d'horloge, aucune constante de calcul non
   fixée ; incréments, tranches nSuns et reprise après le dernier palier GZCLP sont des paramètres dont les valeurs publiées (D-1224,
   D-1225, D-1227) sont portées par le contenu ; les charges de départ sont saisies par Ali (D-1226). Les charges rendues sont brutes ; l'arrondi au matériel reste l'étape 7 du § 11.2.
3. **Rien de branché** (D-1122) : l'app charge toujours les 4 programmes de départ ; les 6 programmes connus sont validés et relus
   (`docs/PROG-0340-programmes.md`) mais ne sont pas proposés avant la réponse à Q-PROG-1.

## Contrat proposé du moteur (à accepter avec Q-PROG-1 = A)

- Routine : colonne additive `progression_method` (texte, `null` = double progression) et prescription par ligne de routine (JSON
  validé à la lecture) ; état par exercice et par routine (TM, palier, échecs consécutifs, dernière charge) dans une table neuve, publiée,
  relue par sync-icloud (D-26).
- `prescribe` reçoit un `MethodContext | null` : la règle de méthode remplace les étapes 3 à 5 du § 11.2 pour la ligne ; les étapes 6
  (contraintes, baisse seulement, si Q-PROG-8 = A), 7 (snap) et 8 (explication) restent. `ENGINE_VERSION` augmente.
- Clôture de séance : mise à jour de l'état de méthode (réussite ou échec, reps de la série AMRAP) dans la même transaction que la
  clôture.

## Conséquences

- Aucune migration, aucune table, aucun écran dans PROG-0340 ; bundle de départ inchangé.
- Le validateur accepte 10 programmes ; le schéma 1 n'est pas relâché.
- Le branchement (ticket suivant) devra amender cet ADR (statut accepté pour le moteur) et le § 11.1 par une D- d'Ali.
