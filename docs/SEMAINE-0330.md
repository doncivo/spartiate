# SEMAINE-0330 — « Prochaine séance : … (prévue {weekday}) » suit le début de semaine (BL-245)

Sources : registre BL-245 (relecture de PLUS-0324), BL-236 (FIX-0323, #333, D-1059), D-1073 (non bloquant pour la 0.33.0). Chapitres :
12 (programme, jours de la semaine), 18 (Aujourd'hui). Hors périmètre : synchro, migrations, repositories, textes (aucune clé nouvelle).
Taille S, budget 50 k.

## Passe product-owner : critères (Given / When / Then)

Cause : `plannedWeekdayNotToday` (src/domain/training/programDay.ts) dit « passé dans la semaine » en comparant les jours ISO
(lundi = 1 … dimanche = 7), donc toujours avec une semaine du lundi, quel que soit le réglage « Début de semaine » (lundi, samedi ou
dimanche, `FirstWeekday`, src/domain/week.ts) que le reste d'Aujourd'hui (semaine du PC, série) respecte.

1. **Lundi (défaut), inchangé.** Given le début de semaine au lundi, Then le comportement de BL-236 est intact (jeudi, « Mardi — Bas du
   corps » : « (prévue mardi) » ; samedi ou dimanche à venir un jeudi : nom tel quel).
2. **Dimanche.** Given le début de semaine au dimanche, When la rotation propose « Dimanche — Haut du corps » un lundi, Then la carte dit
   « Prochaine séance : Haut du corps (prévue dimanche) » (le dimanche est passé dans la semaine). When la rotation propose « Samedi — … »
   un dimanche, Then le nom reste tel quel (samedi est le dernier jour, à venir).
3. **Samedi.** Given le début de semaine au samedi, When la rotation propose un vendredi un samedi, Then le nom reste tel quel (vendredi
   à venir) ; un samedi proposé un lundi est passé (« prévue samedi »).
4. **Règle pure.** Le calcul reste dans `plannedWeekdayNotToday`, avec un paramètre `first: FirstWeekday` (défaut lundi), via
   `daysFromWeekStart` ; la carte passe `getFirstWeekday()` (déjà au départ). Rien de nouveau dans le bundle de départ.

## Passe training

(à compléter)

## Passe qa-test

(à compléter)

## Passe code-reviewer

(à compléter)
