# SHELL-0311 — lot SHELL-B : console, plugin Speech, couches des tests, plafonds, recensement, e2e de Réglages (0.31.2)

Origine : docs/plan-fait-en-partie.md (« Plan du 29/11 », SHELL-B, lignes C-162, § 22 b, C-141, § 22 a, BL-145, A-004, C-176, BL-136 ; C-085 et C-084 : passe suivante). Chapitres : 18 (coquille), 19 (plugins, iOS), 22 (sécurité, journaux), 23 (CI). Budget M × 2. Décisions D-925 à D-930. Essais antérieurs : docs/SHELL-0306.md (C-162 retiré, D-863).

## Critères (Given / When / Then)

- C-162 / § 22 b : Given une erreur dont le message est « poids 82 kg », un UUID sans 4 chiffres de suite, un chemin ou une URL, When `logDesktopFailure` la note, Then la console ne montre que des mots de la liste fermée `CONSOLE_CODES` (déclarés par les appelants) et des noms de classe d'erreur ; un nombre n'est gardé que juste après un mot déclaré ; le reste devient `[masqué]` ; les codes portés par le message (`schema-newer 5 4`, `restore-marker-failed unknown`) restent lisibles.
- C-141 / § 22 a : Given le dépôt, When on cherche le plugin Speech, Then il n'y a plus de dossier, de crate, de commande, de permission, de clé `NSMicrophoneUsageDescription` ou `NSSpeechRecognitionUsageDescription`, de façade ni de contrat ; Given l'écran qui propose d'ouvrir Réglages iOS, When la commande `app_settings_open` est appelée, Then elle répond comme avant (module `app_settings.rs`, méthode Swift `openAppSettings` du plugin vision, délai et code `settings-open-failed` inchangés).
- BL-145 : Given un test de `src/features` qui importe `db/drivers` ou `platform/tauri`, When `tests/unit/testLayers.test.ts` tourne, Then il échoue ; Given les 10 tests concernés, Then ils ouvrent leur base par le kit `tests/fixtures/db/sqliteWasmKit.ts`.
- A-004 : Given une pause à durée fixe non nulle dans un test unitaire, When `tests/unit/waitCeilings.test.ts` tourne, Then elle doit être inscrite avec son motif (aucun signal à attendre) ; Given un plafond de délai (`timeout`, `test.setTimeout`, `expect.poll`), Then son fichier est inscrit avec ce qu'il borne ; aucun délai n'est allongé.
- C-176 : Given une assertion dont l'attendu appelle la fonction testée, When `scripts/release/self-computed-tests.mjs` relève le dépôt, Then le relevé est identique à `tests/self-computed-tests.json` ; trois attendus sont écrits en dur.
- BL-136 : Given le PC à 150 % (837 × 393 et 895 × 425 px CSS), When on ouvre Corps, Export et import, Journaux, Then ni le document ni la zone centrale ne débordent ; Given l'iPhone avec l'agent utilisateur iPhone, When on ouvre Profil et poids et Export et import depuis Plus, Then le document ne déborde pas.

## Passes

- product-owner : critères ci-dessus ; C-085 et C-084 renvoyés à la passe suivante du lot (autre agent en parallèle sur le banc legacy, les dépôts, la synchro et les catalogues i18n).
- agent du module (shell-navigation, ios-mobile, desktop-rust) : console par codes déclarés (liste produite par script, aucune règle de forme) ; retrait de Speech et déplacement d'`app_settings_open` ; garde des couches et kit de test ; pauses sur signal ; recensement ; specs e2e.
- qa-test : rouge puis vert par point (SHA ci-dessous), sauf BL-136 (specs e2e, jamais lancées en local : pas de rouge possible, la CI tranche) et les trois attendus de C-176 passés en dur (test réécrit, vert d'emblée ; la garde du relevé est rouge avant, verte après).
- code-reviewer : relecture : voir la PR.

| Point | Rouge | Vert |
|---|---|---|
| C-162, § 22 b | 05e45ecd | ae091867 |
| C-141, § 22 a | 483d81b5 | 0db0810a |
| BL-145 | ee4181bc | 25f881ce |
| A-004 | 3e7d0549 | 49c9b99d |
| C-176 | ec4a9b8c | c4bc0b26 |
| BL-136 | sans objet (CI) | 5177bea9 |

## Résultats

- C-162 : liste fermée de 155 codes, relevée dans les parties statiques des messages de 61 fichiers ; 8 tests de `logConsole.test.ts`. Trois tests qui lisaient le texte libre d'une erreur en console (`desktop.test.tsx`, `desktopBadge.test.tsx`, `updater.test.ts`) sont réécrits dans le commit vert pour le dire : la console montre `[masqué]` à la place (D-925). Les 41 fichiers de test qui lisent la console ont tourné : un seul autre rouge, `carryReportBanner`, vient de l'ajout manquant d'un code passé par variable (corrigé par le relevé des littéraux `*-failed`).
- C-141 : `cargo clippy --locked -- -D warnings` propre ; `cargo test --locked --features test-hooks --test desktop` : 901 verts (dont les 5 de `app_settings.rs`), après correction d'un test qui interdisait tout `DispatchQueue.main` dans le plugin vision (la seule méthode qui y passe est `openAppSettings`, UIApplication l'exige) ; `cargo fmt --check` propre. Aucune compilation iOS locale (pas de Mac) : le code Swift et la glue `#[cfg(target_os = "ios")]` de `app_settings.rs` ne sont prouvés que par le `build-ios.yml` de fin de lot 0.31.2. Tests de contrat plist, capabilities et plugins (`scripts/ios`, `capture.ios.consistency`, `lotM.consistency`, `purge`) verts. Départ : `tests/bundle/start-modules.json` perd les trois modules de `src/platform/speech`, aucun ajout. `.claude/agents/*.md` (ios-mobile, nutrition, README) citent encore le plugin : fiches de rôle laissées à leur propriétaire.
- BL-145 : 10 tests trouvés (la ligne en annonçait 11), tous dans `src/features/app/` ; `testLayers` rouge sur ces 10 avant, vert après.
- A-004 : cinq pauses (supplementWake, OffSearch, InjuriesSection.muscles, ProgramImportView.review, ExerciseProgression.c080) deviennent `vi.waitFor` ou `settle(db.driver)` ; quatre restent inscrites (serializedDriver, Plate, SupplementsUnmount, constancyData : simulation de durée ou absence d'un rejet non géré) ; 12 fichiers à plafond de délai listés. Les « 13 délais de 5 s et 7 attentes DOM » de l'audit 0.26.0 sont les plafonds par défaut de Vitest (5 s) et de Testing Library (1 s) dépassés sous charge : ils n'ont pas de ligne propre à corriger ; sur ce PC, `scripts/release/purge.test.ts` (2 cas) et `testMarkers.test.ts` (parfois) dépassent encore leurs 5 s quand Cargo compile en parallèle, connus sur main, jamais allongés.
- C-176 : 57 assertions sur 37 fichiers relevées au départ, 53 après les trois corrections (`donePeriod`, `hlc`, `injuryNotificationPlan`) ; 9 sont des déterminismes (même appel deux fois, pureté voulue). Le reste est listé ci-dessous : relations (commutativité, invariance à l'ordre, idempotence) ou recalculs ; elles ne se réécrivent qu'avec leur module (relevé figé, il ne peut que baisser).
- BL-136 : `tests/e2e/BL-136-reglages-sous-ecrans.spec.ts` (PC, 2 tailles × 3 écrans ; iPhone, agent iPhone, 3 cas). L'agent iPhone est posé par spec (D-930), pas sur tout le projet `iphone` : décision de prudence, la détection du système lit l'agent et toutes les specs existantes changeraient de système testé sans preuve locale possible. Jamais lancé en local.

### Assertions qui se recalculent (C-176, relevé du 29/11)

  - db/migrator.test.ts : 108, 110
  - domain/appleReminders.test.ts : 320
  - domain/bodyProgress/weightEvolution.test.ts : 56
  - domain/exportImport/archive.test.ts : 82, 83, 84, 107, 147, 148
  - domain/exportImport/fullExport.test.ts : 90
  - domain/exportImport/zip.test.ts : 25 (déterminisme)
  - domain/notificationActions.test.ts : 44, 45
  - domain/notificationId.test.ts : 53 (déterminisme), 61
  - domain/notificationPlan.test.ts : 547, 556
  - domain/nutrition/checkIn.firstTarget.test.ts : 32
  - domain/nutrition/foodSearch.test.ts : 66
  - domain/nutrition/recipe.test.ts : 150
  - domain/occurrenceDedup.test.ts : 60
  - domain/onboarding/draft.test.ts : 53, 54, 55
  - domain/recovery/bedtimeProposal.test.ts : 61 (déterminisme)
  - domain/recovery/exertion.nutri0292.test.ts : 14, 27
  - domain/recoveryNotificationPlan.test.ts : 77 (déterminisme)
  - domain/sync/format.bounds.test.ts : 246, 352
  - domain/sync/format.test.ts : 239 (déterminisme)
  - domain/sync/limits.test.ts : 95
  - domain/sync/merge.test.ts : 89, 90, 106
  - domain/sync/parse.test.ts : 95
  - domain/training/exerciseSheet.test.ts : 55
  - domain/training/generateSession.sess01.test.ts : 22
  - domain/training/prescribe.property.test.ts : 47
  - domain/training/programImport.test.ts : 198 (déterminisme), 218
  - domain/training/sessionGestures.test.ts : 114 (déterminisme)
  - domain/training/warmup.test.ts : 140
  - domain/week.test.ts : 81
  - i18n/weeklyReviewText.test.ts : 17, 43
  - platform/appVersion.test.ts : 43 (déterminisme)
  - platform/backup/recovery.test.ts : 29
  - tests/bundle/bundleMeasure.test.ts : 56, 73 (déterminisme), 76
  - tests/unit/syncCodec.test.ts : 95

## Limites et suites

- Preuve iOS (Speech retiré, `app_settings.rs`, Swift) : `build-ios.yml` de fin de lot, puis constat d'Ali du bouton « Ouvrir les réglages » (refus de caméra) ; aucun `CONFIRMED` (D-36).
- Preuve CI des specs BL-136 et de la suite complète ; BL-136, C-141, § 22 a et C-176 restent « fait en partie » au registre pour ces raisons.
- Hors de cette passe : C-085 (`tProgression` typé) et C-084 (séparateur de milliers), prévus à la suite du lot.

## Passe code-reviewer (relecture indépendante)

| Défaut | Correctif | Rouge | Vert |
|---|---|---|---|
| C-162 : les mots de liaison de `CONSOLE_CODES` (le, au, pour, des, une, k, v) ouvraient la porte aux nombres et la porte se chaînait : « pour 82,5 kg », « le 29.11.26 », « au 12:30 », « nutrition 82 75 60 », « step 3 88 bpm » (FC), « InvalidWeightError 82 » passaient | `CONSOLE_COUNTED` : sous-liste fermée de codes porteurs de compteur relevée par script, un nombre au plus par unité d'arité, séparé par une espace simple, sans chaînage ; un nom d'erreur n'ouvre jamais ; mots génériques et lettres isolées exclus ; six cas ajoutés à `logConsole.test.ts` | 7cdfc407 | 28503be8, 66139b47 (repli « ? » d'un compteur absent, `firstLaunch`) |
| BL-136 : aucune attente du sous-écran chargé à la demande avant la mesure ; zone centrale absente = mesure à vide ; pas de disposition PC ; Journaux annoncé mais non couvert sur iPhone | titre de niveau 1 attendu avant `overflow()`, `.ct-app-shell__main` exigé (NaN sinon), `data-layout="pc"`, Journaux ajouté sur iPhone | sans objet (e2e, CI) | 2d19eabd |
| BL-145 : une fixture pouvait ré-exporter `db/drivers` ou `platform/tauri` sans être vue | liste exacte des fixtures autorisées (kit seul) dans `testLayers.test.ts`, vérifiée dans les deux sens | 67b31427 | 4681faba |

Contrôles : `logConsole`, `tests/unit/update`, `carryReportBanner`, `desktop.test`, `testLayers`, ESLint et `tsc --noEmit` verts ; e2e non lancés (CI).

### Relecture 2 (code-reviewer : APPROUVÉ, une suggestion appliquée)

C-162 : « rows 82,5 » gardait la partie entière (`rows 82,[masqué]`). Un compteur suivi de « , », « . » ou « : » puis d'un chiffre est maintenant masqué en entier (`FRACTION_AFTER`, src/platform/desktop/log.ts) : rouge 705d7bd1, vert au commit suivant ; `logConsole.test.ts` et `tests/unit/update` 41/41. Suggestions laissées : `exact: true` sur les titres de BL-136, balayage des aides hors `tests/fixtures` et `tests/setup` dans testLayers.
