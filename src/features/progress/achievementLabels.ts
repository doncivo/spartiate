import type { Achievement, StrengthScope } from '../../domain/training/achievements';
import { STRENGTH_LEVELS, type StrengthLevel } from '../../domain/training/config';
import type { LocalDate } from '../../domain/types';
import { formatAchievementLoad, tAchievements } from '../../i18n/achievementsText';
import { tPlural } from '../../i18n/plural';
import { tStrength, type StrengthPlainKey } from '../../i18n/strengthText';
import { localDayOf } from './constancyData';

/** SUCCES-0340 : libellés des succès, partagés par le bloc « Succès » et l'annonce du résumé de fin de séance (modules à la demande). */

const GROUP_KEY: Readonly<Record<Exclude<StrengthScope, 'global'>, StrengthPlainKey>> = {
  chest: 'groupChest',
  back: 'groupBack',
  shoulders: 'groupShoulders',
  biceps: 'groupBiceps',
  triceps: 'groupTriceps',
  quads: 'groupQuads',
  hamstrings: 'groupHamstrings',
  glutes: 'groupGlutes',
};
const LEVEL_KEY: Readonly<Record<StrengthLevel, StrengthPlainKey>> = {
  beginner: 'levelBeginner',
  novice: 'levelNovice',
  intermediate: 'levelIntermediate',
  advanced: 'levelAdvanced',
  elite: 'levelElite',
};

/** Nom d'un niveau du Strength Score (catalogue de Progrès › Force). */
export const levelText = (level: StrengthLevel): string => tStrength(LEVEL_KEY[level]);
/** Ligne d'une portée du Strength Score : niveau atteint, date, puis niveau suivant (aucun à Élite, D-1312). */
export function strengthRowText(level: StrengthLevel, date: string): string {
  const next = STRENGTH_LEVELS[STRENGTH_LEVELS.indexOf(level) + 1];
  return next === undefined ? tAchievements('strengthLine', { level: levelText(level), date }) : tAchievements('strengthLineNext', { level: levelText(level), date, next: levelText(next) });
}

export const scopeText = (scope: StrengthScope): string => (scope === 'global' ? tAchievements('strengthGlobal') : tStrength(GROUP_KEY[scope]));
/** Jour local d'un succès : jour tel quel (constance, cycles), jour local de l'appareil pour un instant (séance). */
export const achievementDay = (a: Achievement): LocalDate => (a.kind === 'streak' || a.kind === 'cycles' ? a.on : localDayOf(Date.parse(a.on)));

/** Libellé d'un succès (liste et annonce du résumé). */
export function achievementText(a: Achievement, pairs: ReadonlySet<string>): string {
  switch (a.kind) {
    case 'streak':
      return tPlural(tAchievements, a.weeks, 'itemStreakOne', 'itemStreak');
    case 'cycles':
      return tPlural(tAchievements, a.count, 'itemCyclesOne', 'itemCycles');
    case 'oneRm':
      return tAchievements('itemOneRm', { name: a.nameFr, load: formatAchievementLoad(a.kg, pairs.has(a.exerciseId)) });
    case 'strength':
      return tAchievements('itemStrength', { scope: scopeText(a.scope), level: levelText(a.level) });
  }
}

