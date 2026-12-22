# AUDIT-CI — publication et contrôles (audit 0.34, D-1370)

Budget M. Rôle : ci-release. Constats : CI-1, CI-2, CI-3, TE-3 corrigés ; CI-4 préparé (réglages à faire par Ali : `docs/AUDIT-CI-reglages.md`).
Les cinq constats se reproduisent. Aucun workflow lancé, aucun réglage GitHub modifié.

## Preuves rouge puis vert

| Constat | Rouge | Vert | Tests |
| --- | --- | --- | --- |
| CI-2, tag hors de `main` accepté | e37a34684 | 5a428f0e3 | `scripts/release/auditCi2.test.ts` |
| CI-1, relance qui reprend « latest » | 86c9639a6 | 33314f26a | `scripts/release/auditCi1.test.ts` |
| CI-3, formes de skip et ignorés | a16402493 | 7a3658399 | `scripts/release/auditCi3.test.ts` |
| TE-3, délais en argument et valeurs | 1554b711b | 01a7493ce | `scripts/release/auditTe3.test.ts` |
| CI-4, job `sign` sous environnement | 82cb219bc | dc53c5494 | `scripts/release/auditCi4.test.ts` |
| TE-3, complément de relecture | 1772f95c5 | 78138248d | `scripts/release/auditTe3.test.ts` |

Documentation de `docs/release-pc.md` pour CI-1 et CI-2 : f82ef7bf8.

## Points de passe

- CI-2 : appartenance à `main` lue par `compare/<sha>...main` (aucun historique local) ; en réel, 255105ae1 répond `ahead`, ec23a48e6 (tête de #379) `diverged`.
- CI-3 : plafonds `ignoresMax` relevés sur le run tests.yml 51081622035.
- TE-3 : `tests/test-markers.json` fige la valeur de chaque plafond ; aucun délai modifié. `testMarkers.test.ts` fait le relevé une fois au chargement.
  Limite : une constante définie hors des tests reste figée par son nom, pas par sa valeur.
- Local : typage et lint verts ; `scripts/release` et `scripts/ios` 579/582 à dc53c5494, les trois échecs étant des délais de 5 s sur un PC chargé
  (les deux de docs-paths et privacy repassés verts à 60 s en ligne de commande, inventaire vert au rejeu). La CI complète reste à passer.

## Relecture

Relecture à froid de dc53c5494 : **approuvée**, à compléter avant fusion (produits et constantes en minuscules pour TE-3, concurrence de
`publish` et relance d'anciens tags, en-tête de `check-suite-verte.mjs`, trois précisions des réglages). Compléments faits dans les commits qui suivent.

## Dépendances de Chromium (22/12)

Étape bloquée deux fois le même jour (20 et 18 min). Limite de 4 min par essai, second essai après avoir libéré apt, échec rouge ensuite. Test : `scripts/release/chromiumDeps.test.ts`, rouge avec le workflow de 4603487a5 (rejoué en local), vert avec 6caa4252f ; le premier emplacement du test (scripts/ci) n’était pas lu par Vitest.
