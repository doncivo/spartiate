# RESUME-0340 — « Copier le résumé de la semaine » (BL-226, D-1054 ; lot 0.34, fonction 6)

Statut : **prêt pour la CI** : Q-RESUME-1 à Q-RESUME-7 tranchées par Ali le 15/12, toutes en A (D-1231 à D-1237 = Q-96 à Q-102,
branche REL-0.34.0) ; le code suivait déjà ces réponses. Branche `RESUME-0340` depuis `origin/main`
`9ef14330a` (0.33.0). Budget S (50k). Chapitres PRD : 17 (progrès et bilans, § 17.3), 22 (sécurité et confidentialité : aucune donnée corporelle
vers une API), 18 (écrans). Passes : product-owner, training (+ domain-logic), qa-test, code-reviewer. Relecture sync-icloud : non (aucune table,
aucune écriture, lecture seule). Décisions techniques : D-1150 à D-1153.

## Passe product-owner : critères

| # | Étant donné / quand / alors | Tests |
| --- | --- | --- |
| 1 | Des séances closes dans la période : le texte liste chaque séance (jour, nom, décharge), puis chaque exercice dans l'ordre de la séance, avec chaque série validée : charge, répétitions, RIR (durée ou distance si saisies) ; puis les records de la séance. | `weekSummary.test.ts`, `weekSummaryText.test.ts` |
| 2 | **Aucune donnée corporelle** : une entrée qui porte poids, HRV, FC, sommeil, mensurations, photos, notes ne laisse passer aucun de ces champs ni de ces mots dans le texte ; le modèle ne recopie que des champs nommés (aucune recopie d'objet). | `weekSummaryText.privacy.test.ts` (mutant M1) |
| 3 | Lest et assistance dits comme tels (« +10 kg », « assistance 20 kg ») : le poids de corps n'est jamais lu ni ajouté. | `weekSummaryText.test.ts` |
| 4 | Séances hors période, séance ouverte, séries non validées ou supprimées, échauffements : absents (recommandation des Q-RESUME-4 et 5). | `weekSummary.test.ts` (mutants M2, M3) |
| 5 | Période sans séance : une phrase le dit, jamais un texte vide. | `weekSummaryText.test.ts` |
| 6 | Bouton : un geste copie le texte dans le presse-papiers ; « Résumé copié » ou l'échec est dit (role=status), jamais silencieux ; aucun appel réseau. | `WeeklyReview.resume0340.test.tsx` |
| 7 | Nombres par `formatLocaleNumber` (virgule décimale), dates par les formateurs `Intl` du catalogue, textes dans `src/i18n/fr.weekSummary.ts`. | `weekSummaryText.test.ts` |
| 8 | Bundle de départ inchangé : le bouton vit dans le bloc du bilan, déjà chargé à la demande ; le catalogue n'est importé que par lui. | CI `test:bundle` |

Hors critères (non demandé par D-1054) : tonnage, durée de séance, notes de séance, conseils du bilan.

## Questions pour Ali (D-1110) — tranchées le 15/12 : toutes en A (D-1231 à D-1237)

Le code suit les recommandations derrière un point unique : `WEEK_SUMMARY_CHOICES` dans `src/domain/review/weekSummary.ts` (période,
échauffements, séance en cours, décharge ; notes jamais lues) ; l'emplacement est le seul montage du bouton dans `src/features/progress/WeeklyReview.tsx`.

- **Q-RESUME-1 : où mettre le bouton ?** A — Progrès › Séances, bloc du bilan de la semaine, visible sous les conseils (sans ouvrir « › ») ;
  B — Entraînement › Journal, en tête de la liste des séances. Recommandation : **A** (le bilan est déjà « la semaine » ; Journal reste une liste).
- **Q-RESUME-2 : quelle semaine ?** A — les 7 derniers jours, aujourd'hui compris (dates écrites en tête) ; B — la semaine en cours selon
  « Début de semaine », jusqu'à aujourd'hui ; C — la dernière semaine complète, celle du bilan affiché. Recommandation : **A** (jamais vide un
  lundi matin, et le dimanche soir elle couvre la semaine qui s'achève, que C ignorerait encore).
- **Q-RESUME-3 : quel format ?** A — texte simple : une ligne par exercice, chaque série écrite une à une (« 80 kg × 8 (RIR 2) ; … ») ; B — séries
  identiques regroupées (« 3 × 8 à 80 kg, RIR 2 / 2 / 1 ») ; C — tableau Markdown, une ligne par série. Recommandation : **A** (aucune perte,
  lisible dans Notes ou Messages comme dans Claude).
- **Q-RESUME-4 : échauffements ?** A — exclus (séries de travail, dégressives, partielles et chronométrées seulement) ; B — inclus, marqués
  « échauffement ». Recommandation : **A**.
- **Q-RESUME-5 : séance en cours ou séries non validées ?** A — séances closes et séries validées seulement ; B — la séance en cours aussi, avec ses
  séries validées. Recommandation : **A** (une séance ouverte peut encore changer).
- **Q-RESUME-6 : séances de décharge ?** A — incluses, marquées « (décharge) » ; B — exclues. Recommandation : **A** (Claude doit savoir pourquoi les
  charges baissent).
- **Q-RESUME-7 : notes de séance ?** A — exclues ; B — incluses. Recommandation : **A** (texte libre : il peut contenir une donnée corporelle,
  interdite par D-1054).

Exemple du texte copié avec les recommandations (données inventées) :

```
Spartiate — mes séances du 9 au 15 décembre 2026
3 séances, 38 séries.

Mercredi 9 décembre — Haut A
- Développé couché : 80 kg × 8 (RIR 2) ; 80 kg × 8 (RIR 2) ; 80 kg × 7 (RIR 1)
- Tractions lestées : +10 kg × 6 (RIR 2) ; +10 kg × 5 (RIR 1)
- Tractions assistées : assistance 20 kg × 10 (RIR 2)
- Gainage : 60 s ; 45 s
Records : Développé couché, charge la plus lourde 82,5 kg (avant 80 kg).

Vendredi 11 décembre — Bas A
- Squat : 100 kg × 6 (RIR 2) ; 100 kg × 6 (RIR 1) ; 90 kg × 8 (dégressive)
- Rameur : 2 000 m en 480 s

Dimanche 13 décembre — Haut B (décharge)
- Développé militaire : 40 kg × 8 (RIR 4) ; 40 kg × 8 (RIR 4)

Séances seules : aucune donnée corporelle (poids, sommeil, HRV, FC, mensurations).
```

## Passe training (+ domain-logic) : conception

- `src/domain/review/weekSummary.ts` (pur) : période (`weekSummaryRange`), modèle `weekSummary(input)` ; recopie champ par champ, jamais d'objet
  entier (D-1150). Charge selon `loadFieldOf` (charge, lest, assistance), sans poids de corps.
- `src/i18n/weekSummaryText.ts` + `fr.weekSummary.ts` : mise en forme du modèle en texte (D-1151 : le texte relève du catalogue, pas du domaine).
- `src/features/progress/weekSummaryData.ts` : lecture seule (séances closes, résumé de séance pour les records, cycles pour la décharge,
  catalogue d'exercices pour le sens de la charge). `src/features/progress/copyText.ts` : `navigator.clipboard.writeText`, repli par
  `execCommand('copy')` sur une zone de texte (même repli que le diagnostic de démarrage), résultat dit (D-1152).
- Texte préparé à l'ouverture du bloc ; le clic copie sans attente (geste utilisateur conservé dans WKWebView, D-1153). Copie dans la WebView de
  l'iPhone : hypothèse non vérifiée (capability-matrix, UNVERIFIED).

## Passe qa-test

- Tests : `src/domain/review/weekSummary.test.ts` (période, ordre, filtres, décharge, sens de la charge, records, pureté),
  `src/i18n/weekSummaryText.test.ts` (texte complet à l'octet, période vide, à cheval sur deux années, « 1er », pluriels, séries),
  `src/i18n/weekSummaryText.privacy.test.ts` (entrée polluée de poids, HRV, FC, sommeil, mensurations, photo, note à tous les niveaux : ni le
  modèle ni le texte n'en gardent une clé ou une valeur ; garde contre le texte vide), `src/features/progress/WeeklyReview.resume0340.test.tsx`
  (un geste copie le texte des 7 derniers jours, séance plus ancienne absente, copie refusée dite, lecture des séances en échec dite avec
  bouton inactif, phrase d'aide affichée, aucune ligne en file de synchro). Garde « rien ne disparaît » de Progrès › Séances
  (`SectionNoticeProgress.refonte.test.tsx`) : 5 éléments `progres.bilan.copier-resume*` à l'inventaire ; bouton et aide sondés dans le DOM, états
  après le geste prouvés par le test du bloc (`own`).
- Mutants (fichier modifié, tests relancés, fichier rendu) : M1 `...w` recopié dans la séance → 2 tests rouges (dont la garde corporelle) ;
  M1b `...s` recopié dans la série → 3 rouges ; M2 échauffements gardés → 1 rouge ; M3 séance ouverte gardée → 1 rouge ; M4 dernier jour exclu
  → 1 rouge ; M5 lecture en échec rendue comme « en cours » (`setSummaryText(null)`) → test de lecture en échec rouge. Aucun mutant survivant.
- Constat hors ticket : `WeeklyReview.test.tsx` « base vide : semaine passée affichée… » tombe aussi en local sur le code d'`origin/main`
  (premier test du fichier, chargement froid > 1 s sur ce PC) ; la CI tranche.
- Bundle : aucun import nouveau dans le départ (bloc du bilan déjà à la demande) ; mesure laissée à la CI (`test:bundle`).

## Passe code-reviewer

- Couches : domaine pur (aucun import React, Tauri, i18n) ; textes dans le catalogue ; lecture par repositories seulement ; aucune écriture.
- § 22 : aucun appel réseau ; aucune table corporelle ouverte par `weekSummaryData.ts` ; notes jamais lues ; recopie champ par champ (D-1150).
- Relevé corrigé : un échec de lecture du résumé laissait le bouton inactif sans le dire → message « Résumé indisponible… » (`loadFailed`).
- Relu après réponse d'Ali : conforme à D-1231 à D-1237 (emplacement, 7 derniers jours, format A, sans échauffement, séances closes,
  décharge marquée, notes exclues) ; fusion de `origin/main` (jamais de rebase), décisions remises dans l'ordre des numéros.
- Textes affichés hors des réponses d'Ali (rédigés par l'agent, libellé du bouton fixé par D-1054) : `copyHint`, `copied`, `copyFailed`,
  `loadFailed` et la dernière ligne du texte copié (`footer`, montrée dans l'exemple tranché) ; signalés dans le rapport (D-1110).
- Gardes : inventaire `progres.json` (+5 éléments, README à jour), `self-computed-tests.mjs --write`, `prudent-review.mjs --write` (section
  générée de decisions-a-prendre.md seulement).
- Verdict : **approuvé**.

## Preuves rouge puis vert

- Rouge : commit « tests rouges » (modules absents, 4 fichiers en échec).
- Vert : fichiers du ticket et tests voisins du bilan verts en local ; lint et typage propres ; la CI tranche (suite complète).
