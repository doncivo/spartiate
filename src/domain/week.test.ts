import { describe, expect, it } from 'vitest';
import { asLocalDate } from './types';
import { addWeeks, firstWeekdayIso, isoWeekOf, weekDays, weekdayOrder, weekStartOf } from './week';

const d = asLocalDate;

describe('weekStartOf / weekDays (S-01 critères 1 et 11)', () => {
  it('le lundi est le premier jour, quel que soit le jour de la semaine', () => {
    for (const day of ['2026-09-21', '2026-09-23', '2026-09-27']) expect(weekStartOf(d(day))).toBe('2026-09-21');
    expect(weekStartOf(d('2026-09-28'))).toBe('2026-09-28');
  });

  it('donne sept jours consécutifs du lundi au dimanche', () => {
    expect(weekDays(d('2026-09-21'))).toEqual(['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24', '2026-09-25', '2026-09-26', '2026-09-27']);
  });

  it('traverse un changement de mois et d’année', () => {
    expect(weekDays(d('2026-12-28')).at(-1)).toBe('2027-01-03');
    expect(weekStartOf(d('2027-01-01'))).toBe('2026-12-28');
  });

  it('compte sept jours la semaine du changement d’heure (aucun effet de fuseau)', () => {
    expect(weekDays(d('2026-03-23'))).toEqual(['2026-03-23', '2026-03-24', '2026-03-25', '2026-03-26', '2026-03-27', '2026-03-28', '2026-03-29']);
    expect(weekDays(d('2026-10-26')).at(-1)).toBe('2026-11-01');
  });

  it('addWeeks décale de semaines entières', () => {
    expect(addWeeks(d('2026-09-21'), 1)).toBe('2026-09-28');
    expect(addWeeks(d('2026-09-21'), -3)).toBe('2026-08-31');
  });
});

describe('isoWeekOf (S-01 critère 2)', () => {
  it('le 23 sept. 2026 est en semaine 39', () => {
    expect(isoWeekOf(d('2026-09-23'))).toEqual({ year: 2026, week: 39 });
    expect(isoWeekOf(d('2026-09-21'))).toEqual({ year: 2026, week: 39 });
    expect(isoWeekOf(d('2026-09-27'))).toEqual({ year: 2026, week: 39 });
  });

  it('2026 a 53 semaines : le 28 déc. 2026 est en semaine 53, le 4 janv. 2027 en semaine 1', () => {
    expect(isoWeekOf(d('2026-12-28'))).toEqual({ year: 2026, week: 53 });
    expect(isoWeekOf(d('2027-01-03'))).toEqual({ year: 2026, week: 53 });
    expect(isoWeekOf(d('2027-01-04'))).toEqual({ year: 2027, week: 1 });
  });

  it('le 1er janvier peut appartenir à la dernière semaine de l’année précédente', () => {
    expect(isoWeekOf(d('2021-01-01'))).toEqual({ year: 2020, week: 53 });
    expect(isoWeekOf(d('2024-12-30'))).toEqual({ year: 2025, week: 1 });
    expect(isoWeekOf(d('2025-01-01'))).toEqual({ year: 2025, week: 1 });
  });
});

describe('premier jour de semaine réglable (P-03 critères 1, 2 et 10)', () => {
  it('lundi par défaut, samedi et dimanche au choix', () => {
    // 2026-09-23 est un mercredi.
    expect(weekStartOf(d('2026-09-23'))).toBe('2026-09-21');
    expect(weekStartOf(d('2026-09-23'), 'monday')).toBe('2026-09-21');
    expect(weekStartOf(d('2026-09-23'), 'sunday')).toBe('2026-09-20');
    expect(weekStartOf(d('2026-09-23'), 'saturday')).toBe('2026-09-19');
  });

  it('un jour de départ reste lui-même le premier jour', () => {
    expect(weekStartOf(d('2026-09-20'), 'sunday')).toBe('2026-09-20');
    expect(weekStartOf(d('2026-09-19'), 'saturday')).toBe('2026-09-19');
    expect(weekStartOf(d('2026-09-21'), 'monday')).toBe('2026-09-21');
    expect(weekStartOf(d('2026-09-27'), 'sunday')).toBe('2026-09-27');
    expect(weekStartOf(d('2026-09-26'), 'sunday')).toBe('2026-09-20');
  });

  it('traverse un changement d’année', () => {
    expect(weekStartOf(d('2027-01-01'), 'sunday')).toBe('2026-12-27');
    expect(weekStartOf(d('2027-01-01'), 'saturday')).toBe('2026-12-26');
    expect(weekDays(weekStartOf(d('2027-01-01'), 'sunday')).at(-1)).toBe('2027-01-02');
  });

  it('compte sept jours la semaine du changement d’heure (29 mars 2026), quel que soit le départ', () => {
    for (const first of ['monday', 'saturday', 'sunday'] as const) {
      const start = weekStartOf(d('2026-03-29'), first);
      expect(weekDays(start)).toHaveLength(7);
      expect(weekDays(start)).toContain('2026-03-29');
      expect(weekdayOrder(first)[0]).toBe(firstWeekdayIso(first));
    }
  });

  it('ordre d’affichage des jours : dimanche, 1…6 pour une semaine du dimanche', () => {
    expect(weekdayOrder('monday')).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(weekdayOrder('sunday')).toEqual([7, 1, 2, 3, 4, 5, 6]);
    expect(weekdayOrder('saturday')).toEqual([6, 7, 1, 2, 3, 4, 5]);
  });
});
