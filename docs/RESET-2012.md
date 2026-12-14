# RESET-2012 — remise à zéro complète du dimanche 20/12/2026 (D-1069)

Décision d'Ali du 14/12 : Plus › Données › « Repartir de zéro » le dimanche 20/12, nouveau départ le lundi 21/12. Aucun changement de code.
Lecture du code de main (v0.32.2) : `src/domain/dataReset.ts` (`RESET_TABLES`, `RESET_SETTINGS`), `src/sync/dataReset.ts` (`resetAllData`,
`enforceDataReset`), `src/features/settings/restoreFlow.ts`, `ExportImportScreen.tsx`, `src/i18n/fr.dataReset.ts` ; décisions D-180 à D-187, D-334, D-466.

## 1. Effacé et gardé

| Donnée | Sort | Tables ou réglages |
| --- | --- | --- |
| Séances, séries | effacé | `workout`, `workout_set` (refus si une séance est ouverte sur l'appareil qui efface) |
| Records, 1RM, progression | effacé | calculés depuis les séries ; `progression_profile`, `recommendation_decision` |
| Cycles | effacé | `mesocycle`, réglages `training.cycleWeeks`, `training.cycleSession`, `training.redDay`, `training.declaredFatigue` |
| Pesées, Renpho | effacé | `body_weight`, réglage `healthBody.lastImport` |
| Mensurations | effacé | `measurement` |
| Photos (fiches et fichiers) | effacé | `progress_photo`, `progress_photo_file`, `bodyProgress.hiddenPhotos` ; **jamais exportées** |
| Nutrition | effacé | `food`, `food_portion`, `meal_entry`, `nutrition_target`, `day_completeness`, `recipe`, `recipe_ingredient`, `food_favorite`, `nutrition.prefs`, `nutrition.favorites` |
| Compléments et prises | effacé | `supplement`, `supplement_intake` |
| Cardio et tracés | effacé | `cardio_session`, `cardio_track` |
| Récupération | effacé | `recovery_day`, `muscle_recovery`, `recovery_factor`, `recovery_sample`, `recovery_import_state` |
| Profil (taille, sexe, année, objectif, activité), onboarding | effacé | `profile`, `onboarding.*`, `today.prefs` ; gênes `injury` |
| Matériel | effacé | `equipment_profile`, `training.activeEquipmentProfile` (le profil embarqué par défaut revient) |
| Programmes et routines perso, exercices perso | effacé | `routine`, `routine_day`, `routine_exercise`, `exercise` |
| Programmes de départ, bibliothèque, Ciqual | gardé | contenu embarqué |
| Exercices écartés | gardé | `exercise_exclusion` (réinsérés après l'horizon) |
| Réglages de l'appareil | gardé | apparence, semaine, heure, notifications, raccourcis, verrou, repos (`training.restSeconds`), rythme des mesures |
| Appairage et clé de synchro | gardé | `sync_*` |
| Conflits, comptes rendus de report | effacé | `conflict_log`, `epoch_carry_report` |
| Journaux techniques (Plus › Journaux) | gardé | fichier `logs/spartiate.log` hors base (comptes seulement, aucune valeur) |
| Dossier Santé d'iCloud Drive | gardé | non touché : le prochain import relit les fichiers présents (pesées de Raccourcis comprises) |

## 2. Rôle de la synchro
L'effacement est UNE ligne publiée `data_reset` (horizon H) : l'autre appareil efface tout ce qui date d'avant H à sa prochaine synchro.
Synchro iPhone → PC non prouvée depuis BL-218 : faire la remise à zéro sur les DEUX appareils, iPhone d'abord, PC aussitôt après, sans
aucune saisie entre les deux (le second horizon efface tout ce qui a été écrit avant lui, partout).

## 3. Procédure (dimanche 20/12)
1. Les deux appareils sur la même version, aucune séance ouverte.
2. Export, sur CHAQUE appareil : Plus › Données › Export et import › « Export complet (CSV et JSON) » (lisible sans l'app), puis
   « Exporter mes données » (zip). Copier les deux fichiers hors de Spartiate (PC : un dossier de documents).
3. Vérifier : sur le PC, ouvrir le zip complet ; contenu.json présent ; CSV des séances, séries, pesées et repas non vides.
4. Photos : aucun export ne les contient ; les garder à part avant, si besoin.
5. iPhone : Plus › Repartir de zéro (Données en 0.32.2, zone Avancé en 0.32.3), taper EFFACER, « Tout effacer » ; Spartiate redémarre (onboarding effacé, il revient).
6. PC : même geste aussitôt.
7. Contrôle : Aujourd'hui, Progrès et Nutrition vides sur les deux appareils (journal technique : événement `data-reset`, origine `local`).
**Retour arrière : aucun après la confirmation.** Sauvegardes et archives d'avant sont refusées (D-182, D-185, D-187, D-334). La seule
correction possible est avant l'étape 5 (ne pas confirmer). L'export sert de relevé pour ressaisir.

## 4. À ressaisir ensuite (avant le 21/12)
Onboarding (iPhone) : Toi (sexe, année, taille, poids), objectif, expérience, temps, matériel, priorités, semaine (programme proposé),
cibles du jour. Charges de départ : estimées prudemment par l'onboarding, recalées dès la 2ᵉ séance (ressenti) ; pas de séance de calibrage
dans l'app. Début du cycle : « Lundi prochain (21/12) ». Si le matériel n'est pas le profil par défaut : Plus › Matériel. Ensuite : vérifier
que le PC reçoit le profil et le programme (Plus › Appareils et synchro).
