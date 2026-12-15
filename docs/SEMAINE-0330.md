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

- src/domain/training/programDay.ts : `plannedWeekdayNotToday(day, today, first = DEFAULT_FIRST_WEEKDAY)` compare les rangs depuis le
  premier jour de semaine (`daysFromWeekStart`, src/domain/week.ts) au lieu des numéros ISO ; défaut lundi, appels existants inchangés.
- src/features/training/session/TodaySessionCard.tsx : passe `getFirstWeekday()` (src/i18n/formatPrefs.ts, déjà au départ, lu au rendu
  comme TodayPcSide). Aucune clé de texte, aucune migration, aucun repository, rien dans src/sync.

## Passe qa-test

- Tests rouges : commit 009c611f5 « SEMAINE-0330 : tests rouges » : src/domain/training/programDay.fix0323.test.ts (bloc « selon le
  début de semaine », 2 rouges sur 3 : dimanche, samedi ; lundi explicite vert, non-régression) et src/features/training/Semaine0330.test.tsx
  (carte, mobile et PC : semaine du dimanche un lundi 16/11/2026, reçu « Dimanche — Haut du corps » ; semaine du lundi verte).
- Vert : commit 8d8345810. Ciblés : programDay*, Semaine0330, Fix0323, TodaySessionCard*, TodayWeekday.prog04 : 7 fichiers, 43 tests
  verts. `npm run typecheck` vert, eslint des 4 fichiers vert. `npm run test:bundle` : 212 / 213, seul échec IMPORT-0303 (pdfjs-dist),
  artefact connu de la jonction node_modules, à confirmer en CI ; aucun module nouveau au départ (programDay.ts reste à la demande,
  week.ts et formatPrefs.ts y étaient déjà).
- Critères 1 à 4 couverts (1 : tests FIX-0323 inchangés et verts ; 2 : dimanche, domaine et carte ; 3 : samedi, domaine ; 4 : signature).

## Passe code-reviewer

- Approuvé. Couches respectées (règle dans src/domain, pure ; la feature lit le réglage). Paramètre par défaut : aucun appelant rompu.
  Les tests remettent le réglage au lundi en `afterEach` (pas de fuite d'état de module). Un changement de réglage réaffiche la coquille
  (`subscribeFormatPrefs`), donc la carte. Point mineur non bloquant : la carte « repos / faite » (`nextWeekday`) dit le prochain jour à
  venir, sans notion de semaine : hors de BL-245.
