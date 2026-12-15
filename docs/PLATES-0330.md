# PLATES-0330 — Calculateur de disques (lot 0.33, BL-206, D-1024, taille M, budget 150k)

Chapitres : § 13.2 (séance : « Charge : tap → calculateur de disques »), § 14.3 (profils de matériel : barres, disques par côté), § 18.4 (charte).
Existant : `src/domain/training/plates.ts` (SESS-01c, recherche exacte par côté, reste rendu) et `PlateCalculator` dans les extras de la séance
(menu ⋯ « Disques », barres `barbell` / `ez-bar` / `trap-bar` du profil, sinon 20 kg).

## Passe 1 — product-owner : critères Given / When / Then

1. Given une barre du profil actif (olympique, EZ, hexagonale, droite), When le calculateur s'ouvre pour un exercice à cette barre, Then la masse
   de la barre du profil est utilisée ; Given aucune barre de ce type dans le profil, Then une masse par défaut est utilisée ET dite
   (« Barre EZ : 10 kg par défaut, absente du profil »).
2. Given des disques déclarés (masse et nombre par côté), Then le calcul ne dépasse jamais ce nombre ; Given aucun disque déclaré, Then le jeu
   standard est utilisé et dit.
3. Given 82,5 kg, une barre de 20 kg et des disques de 20, 15, 10, 5, 2,5 et 1,25 kg, When on calcule, Then « Par côté : 20 kg + 10 kg + 1,25 kg ».
4. Given une charge impossible avec le matériel, Then la plus grande charge atteignable en dessous est rendue et dite (« Au plus près : … kg »),
   avec ses disques ; jamais la charge impossible annoncée comme faite.
5. Given un exercice à la barre guidée Smith et un poids à vide renseigné dans le profil, Then il sert de barre ; Given aucun poids à vide,
   Then « Poids à vide de la barre guidée : à vérifier en salle » et aucun disque annoncé comme exact (aucun calcul rendu).
6. Given une barre ou des disques marqués « à vérifier en salle » dans le profil, Then le résultat est rendu avec la mention « à vérifier en
   salle » (jamais présenté comme exact).
7. Given la série en cours d'un exercice à la barre (ou Smith), When on touche sa charge cible, Then le calculateur s'ouvre sur la charge saisie de
   cette série.
8. Given la fiche d'un exercice à la barre (Bibliothèque), When on touche « Disques », Then le calculateur s'ouvre (charge à saisir).
9. Given une proposition de charge (bloc Proposition de la séance), When on touche « Disques », Then le calculateur s'ouvre sur la charge proposée.
10. Given un exercice sans barre (haltères, poulie, machine non Smith), Then aucun accès au calculateur.
11. Le calculateur et ses textes sont à la demande (hors du départ) ; aucune migration, aucune table publiée modifiée ; aucune couleur en dur.

Hors périmètre : saisie du poids à vide dans l'éditeur de profil (le champ « barres » existant suffit : barre au matériel `smith-machine`).

## Passe 2 — training (mise en œuvre)

À remplir.

## Passe 3 — qa-test

À remplir.

## Passe 4 — code-reviewer

À remplir.
