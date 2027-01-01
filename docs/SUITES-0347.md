# SUITES-0347 — réponses d'Ali du 01/01 sur les PR #375, #377 et #378 (BL-356)

Chapitres : 15 (nutrition), 13 (séance), 16 (récupération), 17 (Progrès). Version visée : 0.34.7. Aucune migration, rien dans la synchro.
D-1403 (Q-217 A) : comportement codé gardé, rien à coder.

## Décisions

| Décision | Ce qui change | Rouge | Vert |
|---|---|---|---|
| D-1404 (Q-218 B) | `proteinRange` : plafond jamais sous le minimum (130 kg dont 55 maigres : 208 à 208 g) ; check-in, personnalisation et accueil | 2a0d22492 | b7b98b3e2 |
| D-1405 (Q-219 B) | `leanMassInForceKg` : mesure de 90 jours au plus, 90e jour compris, 91e exclu, en dates civiles ; ensuite 2,6 g/kg du poids | 2a0d22492 | b7b98b3e2 |
| D-1406 (Q-220 B) | Haut du check-in : « objectif +1,00, limité à +0,40 » quand le moteur limite le rythme | 2a0d22492 | b7b98b3e2 |
| D-1407 (Q-221 B) | Stratégie, sous le champ : « Maximum appliqué à ton poids (80 kg) : 0,40 kg par semaine. » ; 1 kg toujours accepté | 2a0d22492 | b7b98b3e2 |
| D-1421 (Q-234 B) | Masse maigre illisible : 2,6 g/kg du poids utilisés, « Réimporte-la sur l'iPhone : Plus → Apple Santé. » (check-in et accueil) | 2a0d22492 | b7b98b3e2 |
| D-1410 (Q-224 B) | ⓘ « Type de série » : une ligne par type, mêmes informations ; `InfoTip` rend les retours à la ligne | 073077db9 | c53123230 |
| D-1411 (Q-225 B) | Aide de la plage 10–20 : phrase sur les myo-reps et le rest-pause ajoutée | 073077db9 | c53123230 |
| D-1412 (Q-226 B) | Carte de récupération : ⓘ du score retiré, méthode à la suite de l'ⓘ de l'en-tête (nuit écartée comprise, D-1367) | 073077db9 | c53123230, 0ece62df8 |
| D-1413 (Q-227 B) | Méthode : « en deux à trois jours », sans « logarithme » ; calcul inchangé | 073077db9 | c53123230 |

## Points à connaître

- `NUTRITION_ENGINE_VERSION` passe de 2 à 3 : D-1404 et D-1405 changent un résultat (règle de `config.ts`). Visible dans l'historique des cibles.
- D-1407 : le poids est la tendance à la fin de la semaine du check-in, la même que celle du check-in. Sans pesée, aucun maximum n'est écrit
  (le check-in est alors suspendu, et dit pourquoi). Au-dessus de 100 kg en perte, le maximum écrit reste 1 kg, celui du champ.
- Tests qui figeaient l'ancien comportement réécrits : ⓘ « Recovery » et phrase de D-1361 (RecoveryToday), texte d'aide des myo-reps, version 2.
- PR voisines : #389 modifie aussi `RecoveryToday.tsx` et `fr.recovery.ts`, à d'autres lignes.

## Questions ouvertes (non codées, D-1110 ; numéros Q- à attribuer)

1. **Plafond égal au minimum, texte d'explication (suite de D-1404).** Quand la masse maigre donnerait moins que le minimum, l'app écrit
   « Protéines : 208 à 208 g » mais l'explication dit encore « jusqu'à 3,1 g/kg de masse maigre (55 kg) », soit 170 g.
   - A (codé) : garder. Ce que ça change pour toi : la règle dite ne donne pas le nombre affiché, seulement dans ce cas rare.
   - B : dire « plafond relevé au minimum de 1,6 g/kg ». Ce que ça change pour toi : tu comprends pourquoi les deux nombres sont égaux.
   - Recommandation : B.
2. **Masse maigre de plus de 90 jours (suite de D-1405).** Le plafond revient au poids et l'explication dit 2,6 g/kg, sans dire que ta mesure est
   trop ancienne.
   - A (codé) : garder. Ce que ça change pour toi : le plafond peut changer d'un jour à l'autre sans raison écrite.
   - B : ajouter « Masse maigre de plus de 90 jours : plafond calculé sur ton poids. » Ce que ça change pour toi : tu sais quand remesurer.
   - Recommandation : B.

## Passes

- product-owner : périmètre tenu aux neuf décisions ; deux choix visibles non couverts laissés en questions.
- Module, qa-test : tests ciblés en local, verts. Nutrition, check-in, Stratégie et accueil : 142 tests (2 attentes de format corrigées, puis
  fichier rejoué vert) ; récupération, séance, Progrès, textes, InfoTip, testMarkers, waitCeilings, backlogCount : 586 ; récupération rejouée
  après le dernier commit de code : 59. Lint et typage verts.
- Bundle : plafond et liste blanche verts en local ; 1 échec sur 222, « pdf.min.mjs absent du manifeste », attribué à `node_modules` en
  jonction dans ce worktree (non prouvé) : la CI de la PR tranche.
- Relecture du diff par l'auteur : faite. À venir, séparément : relecture à froid, nutrition, récupération, coach-sportif, ergonomie.
- PR #391.
