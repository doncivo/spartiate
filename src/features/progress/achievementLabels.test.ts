import { describe, expect, it } from 'vitest';
import { formatAchievementLoad } from '../../i18n/achievementsText';
import { formatLocaleNumber } from '../../i18n/units';
import { strengthRowText } from './achievementLabels';

/** SUCCES-0340 (relecture de #360) : ligne Strength Score avec le niveau suivant (rien à Élite, D-1312) ; charges au format français. */
describe('libellés des succès', () => {
  it('niveau atteint, date, puis niveau suivant ; Élite : aucun suivant', () => {
    expect(strengthRowText('novice', '01/10/2026')).toBe('Novice le 01/10/2026 · prochain : Intermédiaire');
    expect(strengthRowText('advanced', '02/11/2026')).toBe('Avancé le 02/11/2026 · prochain : Élite');
    expect(strengthRowText('elite', '03/12/2026')).toBe('Élite le 03/12/2026');
  });

  it('charge par le formateur commun (milliers, virgule)', () => {
    expect(formatAchievementLoad(22.5, false)).toBe(`${formatLocaleNumber(22.5)} kg`);
    expect(formatAchievementLoad(1000, false)).toBe(`${formatLocaleNumber(1000)} kg`);
    expect(formatAchievementLoad(1000, true)).toBe(`2 × ${formatLocaleNumber(1000)} kg`);
  });
});
