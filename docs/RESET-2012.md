# RESET-2012 — remise à zéro complète du dimanche 20/12/2026 (D-1069)

Décision d'Ali du 14/12 : Plus › « Repartir de zéro » le dimanche 20/12, nouveau départ le lundi 21/12. Aucun changement de code.
Lecture du code de main (v0.32.2) : `src/domain/dataReset.ts` (`RESET_TABLES`, `RESET_SETTINGS`), `src/sync/dataReset.ts` (`resetAllData`,
`enforceDataReset`), `src/db/repositories/sql/dataResetRepository.ts`, `src/features/settings/restoreFlow.ts`, `ExportImportScreen.tsx`,
`src/features/onboarding/OnboardingHost.tsx`, `src/features/training/cycle/CycleView.tsx`, `src/i18n/fr.dataReset.ts` ; D-180 à D-187, D-334, D-466.

## 1. Effacé et gardé

| Donnée | Sort | Tables ou réglages |
| --- | --- | --- |
| Séances, séries | effacé | `workout`, `workout_set` (refus si une séance est ouverte sur l'appareil qui efface) |
| Records, 1RM, progression | effacé | calculés depuis les séries ; `progression_profile`, `recommendation_decision` |
| Liens vidéo choisis | effacé | `exercise_video_link` (VIDEO-0340) ; les liens proposés du contenu restent |
| Cycles | effacé | `mesocycle`, réglages `training.cycleWeeks`, `training.cycleSession`, `training.redDay`, `training.declaredFatigue` |
| Pesées, Renpho | effacé | `body_weight`, réglage `healthBody.lastImport` |
| Mensurations | effacé | `measurement` |
| Photos (fiches et fichiers) | effacé | `progress_photo`, `progress_photo_file`, `bodyProgress.hiddenPhotos` ; **jamais exportées** |
| Nutrition | effacé | `food`, `food_portion`, `meal_entry`, `nutrition_target`, `day_completeness`, `recipe`, `recipe_ingredient`, `food_favorite`, `nutrition.prefs`, `nutrition.favorites`, `nutrition.goalRateShared` |
| Eau (verres, cible, taille du verre) | effacé | `water_intake`, `nutrition.water` (EAU-0330) |
| Compléments et prises | effacé | `supplement`, `supplement_intake` |
| Cardio et tracés | effacé | `cardio_session`, `cardio_track` (tracés jamais exportés) |
| Récupération | effacé | `recovery_day`, `muscle_recovery`, `recovery_factor`, `recovery_sample`, `recovery_import_state`, `recovery.bedtimeProposal` |
| Profil (taille, sexe, année, objectif, activité), onboarding | effacé | `profile`, `onboarding.*`, `today.prefs` ; gênes `injury`, `training.injuries` |
| Matériel | effacé | `equipment_profile`, `training.activeEquipmentProfile` (le profil embarqué par défaut revient) |
| Programmes et routines perso, exercices perso | effacé | `routine`, `routine_day`, `routine_exercise`, `exercise`, `training.routineUpdateAsk` |
| Recherches récentes, autres réglages techniques | effacé | `search.recent` ; liste exacte des réglages : `RESET_SETTINGS` (`src/domain/dataReset.ts`) |
| Programmes de départ, bibliothèque, Ciqual | gardé | contenu embarqué |
| Exercices écartés | gardés : ceux présents sur l'iPhone au moment de **son** effacement | `exercise_exclusion` réinsérés après son horizon (D-466) ; si l'iPhone a reçu l'horizon du PC avant, seuls ceux que le PC lui a republiés y sont encore : noter les écartés de l'iPhone avant l'étape 5 |
| Réglages de l'appareil | gardé | apparence, semaine, heure, notifications, raccourcis, verrou, repos (`training.restSeconds`), rythme des mesures |
| Appairage et clé de synchro | gardé | `sync_*` |
| Conflits, comptes rendus de report | effacé | `conflict_log`, `epoch_carry_report` |
| Journaux techniques | gardé | fichier `logs/spartiate.log` hors base (comptes seulement, aucune valeur) |
| Dossier Santé d'iCloud Drive | gardé | non touché : le prochain import relit les fichiers présents (pesées de Raccourcis comprises) |

## 2. Rôle de la synchro
L'effacement est UNE ligne publiée `data_reset` (horizon H) : l'autre appareil efface tout ce qui date d'avant H à sa prochaine synchro, et
ses réglages effacés le sont **sans condition de date** (`dataResetRepository.ts`). Synchro iPhone → PC non prouvée (BL-218) : effacer sur
les DEUX appareils, **PC d'abord, iPhone ensuite**. Le second horizon (iPhone) est le plus récent : rien d'ultérieur ne peut effacer
l'onboarding fait sur l'iPhone ; l'horizon du PC, s'il arrive plus tard sur l'iPhone, est plus ancien et n'a aucun effet.
Si l'horizon de l'iPhone atteint le PC, le PC efface de nouveau (rien à perdre) ; il rouvre l'onboarding seulement si les données de l'iPhone ne sont pas encore arrivées : le refermer.

## 3. Procédure (dimanche 20/12)
1. Les deux appareils sur la même version, aucune séance ouverte.
2. Export, sur CHAQUE appareil : Plus › Données › Export et import › « Export complet (CSV et JSON) » (lisible sans l'app), puis
   « Exporter mes données » (zip). Copier les deux fichiers hors de Spartiate (PC : un dossier de documents).
3. Vérifier : sur le PC, ouvrir le zip complet ; contenu.json présent ; CSV des séances, séries, pesées et repas non vides.
4. Photos et tracés GPS : aucun export ne les contient ; les garder à part avant, si besoin. Noter la liste des exercices écartés de l'iPhone.
5. PC : Plus › Repartir de zéro (Données en 0.32.2, zone Avancé en 0.32.3), taper EFFACER, « Tout effacer ». Spartiate redémarre et ouvre
   l'onboarding : le **fermer sans le remplir** (la fermeture le marque terminé ; le remplir aussi sur le PC créerait un second profil et
   un second programme).
6. iPhone, aussitôt (idéalement avant sa prochaine synchro) : même geste. Spartiate redémarre sur l'onboarding : le garder ouvert pour la section 4.
7. Contrôle : Aujourd'hui, Progrès et Nutrition vides sur les deux appareils (journal technique : événement `data-reset`, origine `local`).
**Retour arrière : aucun après la confirmation.** Sauvegardes et archives d'avant sont refusées (D-185, D-187, D-334). La seule correction
possible est avant l'étape 5 (ne pas confirmer). L'export sert de relevé pour ressaisir.

## 4. À ressaisir ensuite, sur l'iPhone seulement (avant le 21/12)
Onboarding : Toi (sexe, année, taille, poids), Objectif, Expérience, Disponibilité, Matériel, Priorités, Split (programme proposé),
Résultat, cibles du jour. Charges de départ : estimées prudemment par l'onboarding, recalées dès la 2ᵉ séance (ressenti) ; pas de séance
de calibrage dans l'app. Début du cycle : dans la vue Cycle d'Entraînement, choisir « Lundi prochain (21/12) ». Si le matériel n'est pas
le profil par défaut : Matériel (Entraînement en 0.32.2, Plus en 0.32.3). Exercices écartés manquants (comparer à la liste notée) : les écarter de nouveau sur l'iPhone. Ensuite : vérifier
que le PC reçoit le profil et le programme (Plus › Appareils et synchro) ; sinon, c'est BL-218.
