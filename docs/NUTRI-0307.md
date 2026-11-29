# NUTRI-0307 — nutrition et récupération, lot NUTRI-A (0.30.7)

Chapitres : 15 (nutrition), 16 (récupération), 19 (plugins, notifications), 18 (clavier, états). Lignes : C-068, § 18.6 c, BL-101, BL-105, § 19.1 a, § 15.3 a et b (BL-117), C-105.

## Critères

- Given le journal des facteurs, When une case est cochée au clavier et que l'enregistré est relu, Then la même case garde le focus (la carte n'est pas remontée) (C-068, D-890).
- Given une proposition de check-in sous 1 200 kcal, When « Accepter » est touché sans la case, Then rien n'est écrit et le message le dit ; la case cochée, la décision acceptée est écrite (BL-101, D-893).
- Given la vue Compléments démontée avant le chargement du module des notifications, Then `readPrefs` et `replan` ne sont jamais appelés (BL-105, D-893).
- Given un sélecteur de photo dont `cancel` n'arrive pas, When « Ajouter une photo » est retouché, Then le sélecteur est relancé, l'ancien est clos par « annulé » (C-105, D-891).
- § 19.1 a : le PRD ne décrit pas la notification (heure, texte) ; non implémentée, décision d'Ali (D-892).
- § 15.3 a et b : déjà livrés (NUTRI-0292, D-560, D-668) ; registre clos (D-894).

## Passes

- product-owner : critères ci-dessus ; D-890 à D-894 ; aucune nouvelle hypothèse H-n (H-27 inchangée).
- nutrition et récupération : correctifs dans `FactorJournalCard.tsx`, `RecoveryToday.tsx`, `picker.ts`, `BodyProgress.tsx`.
- qa-test : rouges 19e29df2 (C-068) et 620fcc96 (C-105), verts fd4bd684 et 8110f4d6 ; tests BL-101 et BL-105 ajoutés verts (BL-105 : rouge vérifié par retrait de la garde) ; constats d'Ali C-068 (PC) et C-105 (iPhone) dans docs/constats-ali.md.
- code-reviewer : voir la PR.
