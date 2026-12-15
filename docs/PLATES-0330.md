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

Décision : D-1075 (types de barre, masses par défaut 20 / 10 / 25 / 10 kg, Smith, mentions, départage inchangé, accès). Aucune migration, aucune
table publiée, aucun fichier de synchro touché.
- Domaine pur : `src/domain/training/plates.ts` (`barKindOf`, `barOptions`, `planPlates` ; `platesPerSide` inchangé), `config.ts`
  (`BarKind`, `DEFAULT_BAR_KG`).
- Vue : `src/features/training/plates/PlateCalculator.tsx` (`PlateCalculator`, `PlatesDisclosure`, `hasPlates`) et `Plates.css` (tokens seulement),
  catalogue `src/i18n/fr.trainingPlates.ts` (`tPlates`) ; l'ancien calculateur de `ExerciseExtras.tsx` et ses 13 clés de `fr.trainingSession`
  sont retirés (clé d'inventaire `fr.trainingSession#platesTitle` → `fr.trainingPlates#title`, même texte).
- Accès : `SetRow` (bouton « Disques pour … kg » de la série en cours, charge saisie), `ActiveSession` (menu ⋯ « Disques » étendu à la Smith,
  calculateur remonté sur la charge touchée), `ExerciseProgression` (« Disques » sous la proposition, charge proposée), `LibraryView` (section
  Matériel de la fiche, une insertion de 5 lignes) ; tous par `lazy()`, préchargés par `warmTraining`.
- Écart assumé : l'exemple 82,5 kg → 20 + 10 + 1,25 est prouvé avec un jeu déclaré sans disque de 25 kg ; avec le jeu standard, même nombre de
  disques, le départage existant (plus lourds d'abord) rend 25 + 5 + 1,25 (D-1075 (4)).

## Passe 3 — qa-test

Preuve rouge : commit `dff292e0b` (tests seuls : 3 fichiers en échec, 15 tests rouges, modules et fonctions absents). Preuve verte : commit de code
cité dans la PR (même branche, commit suivant).
Tests par critère :
- 1, 2, 3, 4, 5, 6 : `src/domain/training/plates.plates0330.test.ts` (15 cas : types, masses par défaut, alternatives, Smith connue ou non, à
  vérifier, exemple 82,5 kg, nombre de disques, au plus près, jeu standard, sous la barre, déterminisme) et
  `src/features/training/plates/PlateCalculator.plates0330.test.tsx` (textes rendus : défaut dit, standard dit, « Au plus près », Smith, mention).
- 7, 9, 8 : `src/features/training/plates/PlatesAccess.plates0330.test.tsx` (séance : charge saisie de la série en cours, aucune autre série ;
  proposition 62,5 kg → 20 + 1,25 ; fiche de Bibliothèque, onglet Instructions).
- 10 : `PlatesDisclosure` vide pour un exercice aux haltères ; `barOptions` vide pour haltères et poulie.
- 11 : `npm run test:bundle` (garde `start-modules.json` et plafond) ; inventaire de la séance (`SessionScreen.inventory*.test.tsx`) vert avec la
  clé déplacée ; `warmTraining.test.ts` vert (nouvel `import()` préchargé).
- Non-régression : `SessionExtras.test.tsx` adapté aux clés déplacées (mêmes valeurs : 100 kg → 30 + 10 ; barre de 8 kg → 30 + 15, 98 kg dits).
Constat local : un premier passage du test « série en cours » a échoué (attente `findBy` d'une seconde) pendant que lint et une autre suite
tournaient en même temps sur ce PC ; seul, deux passages verts. Cause : charge du poste, pas le code ; aucun délai ajouté.
e2e et captures (`visual`) : en CI seulement ; aucune maquette ne montre le calculateur (motif des sections de la fiche suivi).

## Passe 4 — code-reviewer

Relecture du diff à froid (domaine, vue, quatre hôtes, catalogues). Approuvée, avec ces constats :
- Couches respectées : calcul et types de barre dans `src/domain/training` (pur) ; la vue ne fait que choisir la barre et formater.
- Jamais une charge impossible annoncée comme faite : `nearest` dit la charge atteignable et la cible ; Smith inconnue sans calcul ; barre ou
  disques à vérifier toujours suivis de la mention.
- Accès série en cours : bouton seulement sur la série en cours, charge saisie > 0, exercice chargé en disques ; le calculateur est remonté
  (`key`) sur la charge touchée. Cible tactile ≥ 44 pt (`ct-training__link`, `ct-plates__toggle`), chiffres tabulaires, tokens seulement.
- Fiche de Bibliothèque : une insertion isolée (5 lignes) dans la section Matériel, pour limiter les conflits avec COURBE-0330.
- Clé morte révélée : `fr.nutrition.ts:plateItem` n'avait aucun appelant ; elle passait pour vivante par le jeton `'plateItem'` de l'ancien
  calculateur (garde `unusedKeys`) ; retirée.
- Hors ticket, constaté en local : `programImport.qa.test.ts` (IMPORT-029) dépasse 5 s sur ce PC avec ou sans ce diff (vérifié sur l'état
  d'origine) ; la CI tranche.
- Aucun fichier de synchro, de migration ni de workflow touché : pas de remise à jour avec main requise (D-1036).
