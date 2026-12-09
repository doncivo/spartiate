# TRAIN-0323 — Entraînement en 4 onglets (Programme, Journal, Cardio, Bibliothèque), lot 0.32 « LOT 5 — ENTRAÎNEMENT »

Sources : docs/LOT-0.32.0.md (LOT 5), D-1012, D-1013, D-1020, D-1030, D-1040, inventaire docs/refonte/inventaire/entrainement.json (543 éléments).
Chapitres : 12 (programmes, mésocycle), 13 (séance), 18 (écrans). Aucune migration, aucune table publiée changée, rien dans src/sync,
src/domain/sync, src-tauri/src/sync. Hors périmètre : écran de séance active (SEANCE-0323), Plus (PLUS-0324). Taille M, budget 150 k.

## Passe product-owner : critères

1. **Quatre onglets.** Given l'onglet Entraînement (iPhone ou PC), When il s'ouvre, Then la barre « Sections de l'entraînement » montre
   exactement Programme, Journal, Cardio, Bibliothèque, sans défilement, tenant en 440 px (estimation jsdom, preuve réelle en e2e iphone).
2. **Programme = Routines + Cycle.** Given l'onglet Programme, When il s'ouvre, Then le cycle (état, formulaire, bilan, pause) et les
   routines (liste, programmes de départ, import, éditeur) y sont tous deux ; les anciennes routes `routines` et `cycle` ouvrent Programme.
3. **Matériel ne disparaît pas.** Given que Plus › Matériel n'est pas livré (PLUS-0324), When on ouvre Programme, Then une ligne
   « › Matériel » en bas de Programme ouvre les profils (route `equipment` : ligne ouverte). PLUS-0324 la déplacera dans Plus.
4. **Journal inchangé ; Bibliothèque inchangée** sauf l'aide des réglages du moteur derrière ⓘ.
5. **Cardio compact.** Ressenti en 10 boutons sur une ligne (un 2e toucher sur le choix l'efface : « — » reste possible) ; aides de
   l'en-tête, du GPS, de la durée et du ressenti derrière ⓘ ; plus d'espace vide entre les champs.
6. **Explications derrière ⓘ** (cibles de l'inventaire) : programmes de départ, import (intro, guide, confidentialités, aperçu), cycle
   (intro, illimité, montée, répéter, régénérer, pause, montée en cours, RIR d'isolation, prochaines semaines, priorité, portée).
7. **D-1040.** Given le bilan d'un cycle, When on touche « Changer de programme », Then le choix « Début du cycle » propose « Aujourd'hui »
   (coché par défaut) ou « Lundi prochain (date) » ; un lundi, « Lundi prochain » est le lundi suivant ; la date est relue au geste et
   une date passée n'est jamais écrite ; l'ancien cycle est clos le jour du geste.
8. **Rien ne disparaît.** Garde DOM `src/features/training/TrainingScreen.inventory.<partie>.test.tsx` (14 fichiers, reprise du 09/12) : une sonde par élément hors écran de séance
   (les éléments « Séance (écran plein) » relèvent de SEANCE-0323, écran inchangé ici), iPhone et PC.
9. Plateforme lue sur `container.platform.os`, jamais sur la largeur ; textes dans src/i18n ; couleurs par token ; nouveaux blocs à la
   demande, liste blanche du bundle de départ inchangée.

## Passe agent du module (training) : réalisation

- `TrainingScreen` : barre de 4 onglets (`program`, `history`, `cardio`, `library`) sans défilement ; les routes `routines`, `cycle`,
  `equipment` ouvrent Programme (palette inchangée) ; Programme = région « Cycle » (bloc à la demande) + région « Routines » + ligne
  « › Matériel » (`DisclosureRow`, ouverte par la route `equipment`).
- `CycleView` : un seul ⓘ près du titre pour intro, montée en cours, RIR d'isolation, prochaines semaines, priorité, portée ; ⓘ pour
  illimité, montée, répéter, régénérer, pause. D-1040 : le choix « Début du cycle » est rendu aussi en mode « change », remis sur
  « Aujourd'hui » à l'ouverture ; date relue au geste (`acceptCycleStart`), ancien cycle clos au jour du geste (même lecture du jour).
  Lectures du chargement lancées ensemble (plus de refus orphelin « Base fermée » au démontage, révélé par Programme).
- Cardio : ressenti en 10 boutons `aria-pressed` (2e toucher = effacé), aides en ⓘ (en-tête, GPS, durée, ressenti), écarts réduits.
- Routines (programmes de départ), import (intro + guide + confidentialité, aperçu), PDF (confidentialité), réglages du moteur : ⓘ.
- Aucune clé i18n retirée (`sectionProgram` ajoutée) ; aucune migration ; rien dans src/sync ; PdfReader reste à la demande.

## Passe qa-test

- Commit rouge (3d8353fcf) : la garde échouait sur l'absence de l'onglet Programme (`sectionProgram`) et des ⓘ ; D-1040 échouait sur
  l'absence du choix « Début du cycle » en mode « change » (bonne raison). Le 3e test D-1040 (date relue au geste) protège la relecture
  du jour, déjà juste avant : non-régression, pas un rouge.
- Garde (première version, un fichier) : 569 cas (301 éléments hors écran de séance plein × plateformes), verts par tranches
  `-t` (accueil/carte 71, routines 101, import 50, cycle 96, journal 57, cardio 60, bibliothèque 87, matériel 46, reste 1) : un seul
  passage dépasse `timeout 900`. Sondes corrigées à la reprise : contrôle réel (champ fichier, date, heure, liste des muscles, bouton
  décrit « Personnalisé »), scénarios réels (profil « Poids du corps », 2e cycle de 4 semaines, séances closes avec série, brouillon GPS
  écrit par `writeGpsDraft`, inventaire illisible réel, panne de transaction au départ), états de chargement observés par une lecture
  suspendue (plus de sonde « titre présent » toujours vraie), motifs « OU » remplacés par le texte du catalogue, noms exacts quand un
  ⓘ porte le même sujet. Exclusion vérifiée : seuls les blocs seance, depart, proposee, remplacer, resume (écran plein, SEANCE-0323).
- Mutants (code remis ensuite) : M1 bloc retiré (ligne « › Matériel ») → materiel.profils.ligne rouge (iPhone, PC) ; M2 état retiré
  (ⓘ des notes du cycle) → cycle.aucun.intro et cycle.actif.priorite rouges ; M3 D-1040 annulé (`mode !== 'change'`) → 2 tests D-1040
  rouges.
- Tests migrés sans affaiblissement : statuts des routines lus dans la région « Routines » (Programme montre aussi le cycle), blocs à
  la demande préchargés (motif I6-07), ressenti par boutons ; e2e FIX-092, V0-7-1 (plus de fondu : aucun onglet caché), I6-03b, I6-06,
  capture visuelle « Matériel » par la ligne ›. Plafond de la garde inscrit (waitCeilings), relevé des marqueurs réécrit.
- Défaut trouvé et corrigé : `CycleView.fetchCycle` laissait des refus orphelins (« Base fermée ») au démontage (révélé par Programme).

## Passe code-reviewer

- Couches respectées (aucune règle hors src/domain, DB par repositories) ; aucune migration ; rien dans src/sync ; textes dans
  src/i18n (une clé ajoutée, aucune retirée) ; couleurs par tokens ; plateforme par `container.platform.os` / `useLayout` inchangés.
- Bundle : CycleView, CardioView, HistoryView restent `lazy` ; PdfReader reste à la demande (test IMPORT-0303 vert) ; liste blanche
  inchangée. `InfoTip` et `DisclosureRow` sont importés par des blocs déjà dans `TrainingScreen` (à la demande).
- Point d'attention : un seul ⓘ « Cycle d'entraînement » réunit jusqu'à cinq notes (lecture plus longue, mais plus de paragraphes
  permanents) ; Matériel reste ici jusqu'à PLUS-0324.
- Budget : M (150 k pour la reprise) dépassé (environ 230 k), consigné ; sous le double.

## Reprise après relecture refusée (PR #325, 09/12)

- **CI rouge, e2e iphone V0-7-1 (écart 48 px, onglets sur deux lignes).** Barre placée dans un hôte `ct-training__sections`
  (TrainingScreen.css) : `flex-wrap: nowrap`, rembourrage `var(--ct-space-2)`, `white-space: nowrap` ; taille de texte, cible de 44 pt
  (contrôle de base) et libellés entiers inchangés. La garde jsdom ne mesure plus un faux bloc : elle lit la vraie barre rendue (classes,
  pas de `data-scroll` ni `data-columns`, hôte réel) et les règles CSS réelles qui l'imposent sur une ligne (sans troncature, sans hauteur
  ni taille de texte changées), plus l'estimation par libellés réels ; la preuve réelle reste à e2e iphone et visual (lus, non lancés).
- **Titres en « OU ».** Un titre ou en-tête de colonne est sondé par `selecteur.role` et `selecteur.nom` de l'inventaire (nom entier) ;
  le texte (aria-label compris) ne sert que sans sélecteur.
- **Sondes non discriminantes.** Record, tendance et dernières séances : valeurs lues DANS le bloc de leur titre du catalogue
  (`sheetRecord` : « 60 kg × 8 » et la date ; `sheetTrend` : courbe nommée `sheetTrendChartLabel` et hausse `sheetTrendUp`, scénario de
  deux séances ; `sheetRecent` : liste nommée, séance du 9 nov. et ses séries). Ligne de série : groupe « Série 1 » contenant type, « Validée »
  et « 60 kg × 8 ».
- **Durée.** Un rendu par ensemble (scénario, disposition, gestes ; gestes nommés), toutes les sondes de ses éléments sur ce rendu :
  569 cas → 249 rendus. Garde découpée en 14 fichiers `TrainingScreen.inventory.<partie>.test.tsx`, chacun mesuré seul en local
  (`--maxWorkers=2`, poste chargé, durée du fichier) : accueil 90 s, routines 57 s, editeur 99 s, import 98 s, cycle 89 s, cycle-suivi
  51 s, cycle-actif 67 s, materiel 53 s, journal 51 s, journal-detail 71 s, cardio 88 s, bibliotheque 59 s, fiche 59 s, fiche-chiffres
  98 s (tous < 120 s). Outillage commun `tests/fixtures/training/inventoryHarness.tsx` (hors
  src : pas de code d'app, garde warmTraining intacte) ; chaque élément dans exactement une partie (test de couverture). Préchauffage
  `warmTraining` en `beforeAll`. Plafonds (4 s, 3 s) inscrits par fichier (waitCeilings, test-markers réécrit).
- **CycleView à froid.** `beforeAll` préchauffe par `warmTraining` (blocs, JSON du contenu, dépôts), délai inchangé.
- **Mutants (code remis ensuite)** : M4 h3 du cycle retiré → `cycle.entete.titre` rouge (iPhone, PC) ; M5 courbe retirée →
  `bibliotheque.chiffres.tendance` rouge ; M6 dernières séances retirées → `bibliotheque.chiffres.seances` rouge (seul, record reste vert) ;
  M7 `flex-wrap: wrap` remis sur la barre → test des 4 onglets rouge (iPhone, PC).

## Contrôles finaux (local, 09/12)

- Verts : garde (569 cas par tranches), CycleView (dont D-1040), TrainingScreen, Cardio (View, GPS, seance0292), PdfReader
  (IMPORT-0303), RoutineCircuit, RoutineReorder, 63 fichiers rendant Entraînement par lots de 6 ; inventory.test.ts,
  hardcodedUnits, waitCeilings, testMarkers, noDeadCatalogs ; typecheck ; eslint des fichiers touchés.
- Hors ticket, constaté aussi sur la base f925fd406 (TrainingScreen d'origine) : premiers tests à froid de l'écran de séance plein
  (ExerciseProgression, SessionScreen, FixAberr*, RedDay, SessionOrder…) instables sur ce poste chargé, différents d'un passage à
  l'autre ; la CI juge. Aucun n'emprunte Programme.
- Reprise du 09/12 : garde (14 fichiers verts, durées ci-dessus), CycleView, TrainingScreen, trainingNavigation, warmTraining ;
  inventory.test.ts, hardcodedUnits, waitCeilings, testMarkers, noDeadCatalogs, testIsolation ; typecheck ; eslint des fichiers touchés.
  e2e V0-7-1 et visual lus seulement (CI). Budget de la reprise : M (120 k), environ 120 k consommés.
