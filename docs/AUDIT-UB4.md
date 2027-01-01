# AUDIT-UB4 — Apple Santé : le blocage « compte gratuit » n'est plus définitif (BL-348)

Budget S. Décisions : D-1370, D-1437. Constat UB-4 du rapport d'audit 0.34 (D-1370), destiné à la 0.34.7. PR #392. Ni migration, ni synchro, ni Swift, ni texte nouveau.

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
- Revue à froid du diff : le blocage n'est levé que par une demande terminée sans erreur ; aucune demande dans un effet ; import Raccourcis non touché. Approuvée.

## Limites

- UNVERIFIED (D-36) : la réponse d'iOS après une signature avec un compte développeur n'a jamais été observée. Les tests utilisent une façade simulée.
- iOS ne dit pas si la lecture est accordée : blocage levé veut dire « la demande aboutit », pas « accès accordé ».

## Q-253, tranchée B par Ali le 02/01 (D-1437)

Une fois l'accès direct débloqué, la carte « Pesées depuis Raccourcis » reste utilisable et la ligne de Plus garde la date du dernier import.

- Carte : affichée dès que Santé est disponible ou que son état est illisible, bloqué ou non. Elle apparaît donc aussi sur un iPhone qui n'a jamais fait la demande : le réglage ne distingue pas « jamais bloqué » de « débloqué ».
- Ligne de Plus : « via Raccourcis · dernier import … » dès qu'il y a un import, bloqué ou non ; « lecture seule » seulement sans import. Comme avant, cette date est celle des imports de récupération, pas des pesées.
- Pesée venue des deux voies : une seule ligne par jour (`weight|date|health`, `saveHealth`), la plus récente gagne à l'import, une pesée supprimée ne revient pas par un import. Aucune règle ajoutée ; un test le vérifie.
- Risque signalé, non corrigé : l'identité de l'échantillon diffère selon la voie (`uuid` de Santé, `raccourcis:<instant>`). À instant égal, l'import réécrit donc la même pesée une fois après « Utiliser cette pesée » : une écriture de synchro de plus, sans doublon.

## Relectures de 075e91c1d

Approuvée, avec quatre points traités ici (rouge 36510f62e, vert b719e89ec) :

- L'oubli du blocage est écrit à chaque demande aboutie, même si le réglage était illisible ou lu après.
- Après une autre erreur, le message SideStore ne revient pas pendant la nouvelle demande.
- Double appui avec une demande en attente : une seule demande. Test vert dès l'écriture : le bouton était déjà inactif.
- Fiche : Q-253 et D-1437.

Le mutant `apple-sante-valeur` suit la nouvelle écriture de la ligne ; rejoué, rouge.

## Relectures de cc885cd66 (02/01)

- À froid et ergonomie : approuvées, aucun bloquant. Ni doublon ni perte de pesée entre les deux voies, pas de boucle de synchro.
- Mineur corrigé : après deux autres erreurs de suite, le message SideStore revenait un instant pendant la lecture du diagnostic (test rouge, puis vert).
- Noté, non changé : la carte d'import apparaît aussi sur un iPhone qui n'a jamais fait la demande (import utilisable sans autorisation).
