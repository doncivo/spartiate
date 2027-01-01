# AUDIT-UB4 — Apple Santé : le blocage « compte gratuit » n'est plus définitif (BL-348)

Budget S. Constat UB-4 du rapport d'audit 0.34 (D-1370), destiné à la 0.34.7. PR #392. Ni migration, ni synchro, ni Swift, ni texte nouveau.

## Constat (reproduit)

`healthkit.entitlementMissing` passait à `true` au premier refus « capacité absente » (D-69) et rien ne le remettait à `false` ; l'écran Apple Santé retirait alors « Autoriser l'accès », seul chemin qui refait l'essai. Après une re-signature avec un compte développeur, l'écran aurait annoncé Santé inaccessible pour toujours.

## Critères

- Blocage gardé, écran ouvert : message, « Réessayer », import Raccourcis ; aucune demande d'accès ni lecture sans geste.
- « Réessayer », demande acceptée : une seule demande, poids et pas du jour lus, blocage oublié (écran rouvert et ligne de Plus).
- « Réessayer », capacité toujours absente : même message, détail technique, blocage gardé, nouvel essai possible.
- « Réessayer », autre erreur : « La demande d'accès à Santé a échoué. Réessaie. » ; rien ne prouve l'accès, le blocage est gardé.

## Correction

Première des deux voies du rapport : un bouton « Réessayer » (texte existant) sous le message, quand Santé est disponible ; il relance la demande existante. L'autre voie (oublier le blocage quand la version ou la signature change) est écartée : elle ferait revenir « Autoriser l'accès » à chaque mise à jour tant que le compte est gratuit.

## Preuves

- Rouge : 669b39c68 (4 tests en échec, bouton « Réessayer » introuvable). Vert : 070e40953.
- Un cinquième test (oubli impossible à enregistrer : consigné au journal technique) est écrit avec le code : pas de preuve rouge.
- `AppleHealthScreen.test.tsx` : 31 tests verts ; avec les autres tests d'Apple Santé, de la ligne de Plus, de l'inventaire et de la façade healthkit : aucun échec.

- Gardes `scripts/release` et `waitCeilings` : 398 verts sur 400. `privacy.test.ts` et `purge.test.ts` (parcours de tous les fichiers suivis) dépassent leur délai de 5 s sur ce PC chargé, deux fois de suite ; délai non touché, non vérifiés en local : la CI tranche.
- Lint et typage verts. Bundle de départ non mesuré en local (écran à la demande, aucun import ajouté) : CI.

## Passes (même agent, passes séparées)

- Product-owner : critères ci-dessus ; rien au-delà du rapport.
- Module : correction dans `AppleHealthScreen.tsx` seulement.
- QA : tests ciblés, gardes de tests, lint, typage. Suite complète, bundle et visuel : CI.
- Revue à froid du diff : le blocage n'est levé que par une demande terminée sans erreur ; aucune demande dans un effet ; import Raccourcis non touché. Approuvée. Pas de relecture par un autre agent.

## Limites

- UNVERIFIED (D-36) : la réponse d'iOS après une signature avec un compte développeur n'a jamais été observée. Les tests utilisent une façade simulée.
- iOS ne dit pas si la lecture est accordée : blocage levé veut dire « la demande aboutit », pas « accès accordé ».

## Question fermée pour Ali (non codée, D-1110 ; numéro Q- à attribuer)

Une fois l'accès direct débloqué, le comportement d'avant la 0.34.7 s'applique : la carte « Pesées depuis Raccourcis » disparaît et la ligne de Plus dit « lecture seule » au lieu de la date du dernier import Raccourcis. Les deux autres imports Raccourcis (récupération ; corps et nutrition, qui lit aussi `poids.csv`) restent.

- **A** : garder ainsi.
- **B** : garder aussi la carte et la date du dernier import tant que des imports Raccourcis existent.

Recommandation : B, car l'accès direct ne lit que le poids et les pas du jour ; à décider seulement si le compte développeur est pris.
