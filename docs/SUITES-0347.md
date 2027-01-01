# SUITES-0347 — réponses d'Ali du 01/01 sur les PR #375, #377 et #378 (BL-356)

Chapitres : 15 (nutrition), 13 (séance), 16 (récupération), 17 (Progrès). Version visée : 0.34.7. Aucune migration, rien dans la synchro.
D-1403 (Q-217 A) : comportement codé gardé, rien à coder.

## Décisions

| Décision | Ce qui change | Rouge | Vert |
|---|---|---|---|
| D-1404 (Q-218 B) | `proteinRange` : plafond jamais sous le minimum (130 kg dont 55 maigres : 208 à 208 g) ; check-in, personnalisation et accueil | 2a0d22492 | b7b98b3e2 |
| D-1405 (Q-219 B) | `leanMassInForceKg` : mesure de 90 jours au plus, 90e jour compris, 91e exclu, en dates civiles ; ensuite 2,6 g/kg du poids | 2a0d22492 | b7b98b3e2 |
| D-1406 (Q-220 B) | Haut du check-in : « objectif +1,00, limité à +0,40 » quand le moteur limite le rythme | 2a0d22492 | b7b98b3e2 |
| D-1407 (Q-221 B) | Stratégie, sous le champ : « Maximum appliqué au poids de 80 kg : 0,40 kg par semaine. » ; 1 kg toujours accepté | 2a0d22492 | b7b98b3e2 |
| D-1421 (Q-234 B) | Masse maigre illisible : 2,6 g/kg du poids utilisés, « Réimporte-la sur l'iPhone : Plus → Apple Santé. » (check-in et accueil) | 2a0d22492 | b7b98b3e2 |
| D-1410 (Q-224 B) | ⓘ « Type de série » : une ligne par type, mêmes informations ; `InfoTip` rend les retours à la ligne | 073077db9 | c53123230 |
| D-1411 (Q-225 B) | Aide de la plage 10–20 : phrase sur les myo-reps et le rest-pause ajoutée | 073077db9 | c53123230 |
| D-1412 (Q-226 B) | Carte de récupération : ⓘ du score retiré, méthode à la suite de l'ⓘ de l'en-tête (nuit écartée comprise, D-1367) | 073077db9 | c53123230, 0ece62df8 |
| D-1413 (Q-227 B) | Méthode : « en deux à trois jours », sans « logarithme » ; calcul inchangé | 073077db9 | c53123230 |
| D-1431 (Q-250 B) | Plafond relevé au minimum : « Plafond relevé au minimum de 1,6 g/kg : la masse maigre (55 kg) donnerait moins. » à l'accueil, dans « Pourquoi » et « Personnaliser », à la place de « jusqu'à 3,1 g/kg de masse maigre » | 2e9b465af | 5d55ac06e |
| D-1432 (Q-251 B) | En perte : « Masse maigre de plus de 90 jours : plafond calculé sur le poids. » dans « Pourquoi » et à l'accueil ; jamais avec le message d'illisibilité | 2e9b465af | 5d55ac06e |
| D-1433 (Q-252 B) | ⓘ « Type de série » : ligne courte par type, règle commune « Mini-séries (myo-reps et rest-pause) : … » une seule fois, lignes espacées | 2e9b465af | 5d55ac06e |

## Points à connaître

- `NUTRITION_ENGINE_VERSION` passe de 2 à 3 : D-1404 et D-1405 changent un résultat (règle de `config.ts`). Visible dans l'historique des cibles.
- D-1407 : le poids est la tendance à la fin de la semaine du check-in, la même que celle du check-in. Après une première pesée, le maximum
  reste donc absent jusqu'au check-in suivant (le check-in est alors suspendu, et dit pourquoi). En perte, au-dessus de 100 kg, l'app écrit 1,00 kg :
  c'est la limite du champ, pas 1 % du poids.
- D-1410 : `white-space: pre-line` vaut pour toute l'app. Trois bulles du Bilan de la semaine (WeeklyReview : résumé, données manquantes,
  recommandations), dont les textes étaient déjà joints par des retours à la ligne, s'affichent désormais sur plusieurs lignes.
- PRD mis en cohérence avec D-1404 et D-1405 (chapitre 15) et D-1412 (chapitre 16), corrections listées dans prd-v6.3-changes.json.
- Tests qui figeaient l'ancien comportement réécrits : ⓘ « Recovery » et phrase de D-1361 (RecoveryToday), texte d'aide des myo-reps, version 2.

## Questions ouvertes

Aucune. Q-250 à Q-252, posées pendant les relectures, tranchées B par Ali le 01/01 (D-1431 à D-1433, inscrites par DOC-0101b).

## Passes

- product-owner : périmètre tenu aux neuf décisions ; deux choix visibles non couverts laissés en questions.
- Module, qa-test : tests ciblés en local, verts. Nutrition, check-in, Stratégie et accueil : 142 tests (2 attentes de format corrigées, puis
  fichier rejoué vert) ; récupération, séance, Progrès, textes, InfoTip, testMarkers, waitCeilings, backlogCount : 586 ; récupération rejouée
  après le dernier commit de code : 59. Lint et typage verts.
- Bundle : plafond et liste blanche verts en local ; 1 échec sur 222, « pdf.min.mjs absent du manifeste », attribué à `node_modules` en
  jonction dans ce worktree (non prouvé) : la CI de la PR tranche.
- Relecture du diff par l'auteur : faite.
- Relectures du 01/01 sur 9f30f15e9 : nutrition, récupération, coach-sportif et ergonomie, approuvées ; relecture à froid, refusée pour un seul bloquant
  (garde privacy.test.ts rouge en CI, « Vitest node (3/5) »). Corrigé : deux textes reformulés, sens inchangé, garde intacte ; minimum de
  protéines de l'accueil pris au moteur en perte (81,3 kg dont 40 maigres : 131 à 131 g, 130 avant). Rouge 62a22dd00, vert 2acc10e34.
  Ces corrections et D-1431 à D-1433 restent à relire.
- PR #391.
