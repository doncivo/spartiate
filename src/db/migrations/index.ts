import type { Migration } from '../migrator';
import { migration0001SpartiateInit } from './0001_spartiate_init';
import { migration0002Training } from './0002_training';
import { migration0003Workout } from './0003_workout';
import { migration0004WorkoutSync } from './0004_workout_sync';
import { migration0005Progression } from './0005_progression';
import { migration0006ProgressionSync } from './0006_progression_sync';
import { migration0007Mesocycle } from './0007_mesocycle';
import { migration0008Nutrition } from './0008_nutrition';
import { migration0009Recipes } from './0009_recipes';
import { migration0010Recovery } from './0010_recovery';
import { migration0011RecoveryFactor } from './0011_recovery_factor';
import { migration0012BodyProgress } from './0012_body_progress';
import { migration0013WorkoutCircuit } from './0013_workout_circuit';
import { migration0014RoutineCircuit } from './0014_routine_circuit';
import { migration0015FoodFavorite } from './0015_food_favorite';
import { migration0016DataReset } from './0016_data_reset';
import { migration0017Supplement } from './0017_supplement';
import { migration0018Cardio } from './0018_cardio';
import { migration0019ProgramRestDay } from './0019_program_rest_day';
import { migration0020RoutineWeekday } from './0020_routine_weekday';
import { migration0021ExclusionInjury } from './0021_exclusion_injury';
import { migration0022DefaultProfileRename } from './0022_default_profile_rename';
import { migration0023Data0293 } from './0023_data_0293';
import { migration0024WorkoutPause } from './0024_workout_pause';
import { migration0025EquipmentVest } from './0025_equipment_vest';
import { migration0026ProfileGoalRate } from './0026_profile_goal_rate';
import { migration0027WorkoutSetDistance } from './0027_workout_set_distance';
import { migration0028WaterIntake } from './0028_water_intake';
import { migration0029ExerciseVideoLink } from './0029_exercise_video_link';
import { migration0030SetTechniqueSides } from './0030_set_technique_sides';
import { migration0031MaxEffort } from './0031_max_effort';

/**
 * Registre ordonné des migrations de l'app. Ajouter chaque nouveau fichier
 * `NNNN_titre.ts` ici, à la fin, sans jamais modifier une entrée publiée.
 * Base neuve Spartiate (SPA-001b, D-23) : 0001 (I0) puis une migration par
 * itération (0002 : bibliothèque, matériel et routines, I1-01 ; 0003 : séance
 * active locale, I1-02 ; 0004 : publication des séances closes, I1-03 ; 0005 : profil de progression et décisions, locales, I2-01 ; 0006 : difficulté et publication de la progression, I2-01 PR 2/2 ; 0007 : mésocycle publié, I3-02 ; 0008 : fiches, portions, journal et cibles de nutrition publiés, I4-02 ; 0009 : journée déclarée, recettes et ingrédients publiés, I4-07 ; 0010 : récupération publiée et échantillons importés locaux, I5-01 ; 0011 : journal de facteurs publié, I6-01 ; 0012 : mensurations et fiches de photos publiées, fichiers de photos locaux, I6-02 ; 0013 : groupes de circuit publiés sur les séries, I6-03 ; 0014 : groupes de circuit publiés sur les lignes de routine, I6-03b ; 0015 : favoris de la recherche d'aliments publiés, FIX-0181 ; 0016 : remises à zéro des données publiées, RESET-01 ; 0017 : compléments et prises publiés, I6-05 ; 0018 : séances cardio publiées et tracés GPS locaux, I6-06 ; 0019 : durée du prochain mésocycle, semaine de reprise et cible des jours de repos publiées, PROG-01 ; 0020 : jour de la semaine des jours de routine publié, PROG-04 ; 0021 : exercices écartés et gênes publiés, SYNC-0291 ; 0022 : identifiant du profil de matériel par défaut renommé, réglages locaux, DATA-0292 ; 0023 : décalage des mesures, distance, séries ajoutées, valeur d'avant correction et surcharges par exercice, DATA-0293 ; 0024 : pause de séance publiée avec la séance close, SESS-0302 ; 0025 : poids du gilet lesté au profil de matériel publié, EQUIP-0302 ; 0026 : rythme de perte ou de prise publié avec le profil, RECUP-0311 ; 0027 : déclencheur propre de la distance d'une série d'une séance close, MOTEUR-0311 ; 0028 : verres d'eau publiés, EAU-0330 ; 0029 : liens vidéo choisis publiés, VIDEO-0340 ; 0030 : myo-reps, rest-pause et gauche/droite publiés avec la séance close, MYO-0340 ; 0031 : refus et repère de la séance effort maximal publiés, séance marquée, MAX-0340) ; aucune des dix-neuf migrations CircleTasks n'est reprise.
 */
export const migrations: readonly Migration[] = [migration0001SpartiateInit, migration0002Training, migration0003Workout, migration0004WorkoutSync, migration0005Progression, migration0006ProgressionSync, migration0007Mesocycle, migration0008Nutrition, migration0009Recipes, migration0010Recovery, migration0011RecoveryFactor, migration0012BodyProgress, migration0013WorkoutCircuit, migration0014RoutineCircuit, migration0015FoodFavorite, migration0016DataReset, migration0017Supplement, migration0018Cardio, migration0019ProgramRestDay, migration0020RoutineWeekday, migration0021ExclusionInjury, migration0022DefaultProfileRename, migration0023Data0293, migration0024WorkoutPause, migration0025EquipmentVest, migration0026ProfileGoalRate, migration0027WorkoutSetDistance, migration0028WaterIntake, migration0029ExerciseVideoLink, migration0030SetTechniqueSides, migration0031MaxEffort];
