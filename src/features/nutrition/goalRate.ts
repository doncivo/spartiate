import type { DataAccess } from '../../db/repositories/dataAccess';
import type { Profile } from '../../domain/bodyProfile';
import { parseNutritionPrefs } from '../../domain/nutrition/prefs';
import type { LocalDate } from '../../domain/types';

/**
 * RECUP-0311 (CP-7 B, D-951, D-691) : reprise UNIQUE, par appareil, du rythme de perte ou de prise gardé jusqu'ici dans le réglage local
 * `nutrition.prefs`, vers le profil publié (`profile.goal_rate_kg`) : une seule cible sur le PC et l'iPhone.
 *
 * Règle de conflit, explicite : (1) un rythme DÉJÀ au profil (reçu de l'autre appareil, ou déjà repris) l'emporte, la valeur locale est abandonnée ;
 * (2) sinon la valeur locale est écrite si elle a été choisie pour la même sorte que l'objectif du profil (jamais celui d'une perte pour une prise) ;
 * (3) deux appareils qui reprennent avant de se synchroniser écrivent chacun leur valeur : la fusion champ par champ garde la dernière écriture par
 * hlc, les deux convergent. Profil absent, sans objectif ou en maintien : rien n'est fait et le marqueur n'est pas posé (la reprise se rejoue plus tard). Le marqueur
 * local `nutrition.goalRateShared` est posé après l'écriture : une coupure entre les deux rejoue la reprise, que la règle (1) rend sans effet.
 * Les préférences locales ne sont pas modifiées (l'objectif d'un profil sans objectif y reste lu comme avant).
 */
export async function adoptLocalGoalRate(access: DataAccess, today: LocalDate): Promise<Profile | null> {
  const profiles = await access.repos.profile();
  const profile = await profiles.get();
  if ((await access.repos.settings.get('nutrition.goalRateShared')) === true) return profile;
  // Maintien, objectif absent : rien à reprendre ; le marqueur reste non posé jusqu'à une perte ou une prise (la reprise se rejoue alors).
  if (profile === null || (profile.goal !== 'loss' && profile.goal !== 'gain')) return profile;
  let result = profile;
  if (profile.goalRateKg === null) {
    const local = parseNutritionPrefs(await access.repos.settings.get('nutrition.prefs')).goal;
    if (local.kind === profile.goal) result = await profiles.save({ goalRateKg: local.weeklyRateKg }, Number(today.slice(0, 4)));
  }
  await access.repos.settings.set('nutrition.goalRateShared', true);
  return result;
}
