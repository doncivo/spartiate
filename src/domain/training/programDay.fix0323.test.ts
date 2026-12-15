import { describe, expect, it } from 'vitest';
import type { LocalDate } from '../types';
import { plannedWeekdayNotToday } from './programDay';

/**
 * FIX-0323 (BL-236, D-1059) : jour de la semaine prévu d'un jour de routine (champ `weekday`, sinon nom « Mardi — … »), rendu seulement
 * quand ce n'est pas le jour de `today` : la carte Séance d'Aujourd'hui dit alors « Prochaine séance : … (prévue mardi) ».
 */
const THURSDAY = '2026-11-12' as LocalDate;
const TUESDAY = '2026-11-10' as LocalDate;

describe('plannedWeekdayNotToday', () => {
  it('nom « Mardi — Bas du corps » un jeudi : mardi (2)', () => {
    expect(plannedWeekdayNotToday({ name: 'Mardi — Bas du corps' }, THURSDAY)).toBe(2);
    expect(plannedWeekdayNotToday({ name: 'Mardi — Bas du corps', weekday: null }, THURSDAY)).toBe(2);
  });

  it('le champ du jour de la semaine passe avant le nom', () => {
    expect(plannedWeekdayNotToday({ name: 'Mardi — Bas du corps', weekday: 1 }, THURSDAY)).toBe(1);
    expect(plannedWeekdayNotToday({ name: 'Bas du corps', weekday: 3 }, THURSDAY)).toBe(3);
  });

  it('jour prévu = aujourd’hui : null (le nom reste tel quel)', () => {
    expect(plannedWeekdayNotToday({ name: 'Mardi — Bas du corps' }, TUESDAY)).toBeNull();
    expect(plannedWeekdayNotToday({ name: 'Bas du corps', weekday: 4 }, THURSDAY)).toBeNull();
  });

  it('jour prévu à venir dans la semaine (samedi ou dimanche un jeudi) : null, seul un jour passé est dit (D-1059)', () => {
    expect(plannedWeekdayNotToday({ name: 'Bas du corps', weekday: 6 }, THURSDAY)).toBeNull();
    expect(plannedWeekdayNotToday({ name: 'Samedi — Haut du corps' }, THURSDAY)).toBeNull();
    expect(plannedWeekdayNotToday({ name: 'Dimanche — Repos actif' }, THURSDAY)).toBeNull();
  });

  it('aucun jour de la semaine (ni champ ni nom) : null', () => {
    expect(plannedWeekdayNotToday({ name: 'Haut A' }, THURSDAY)).toBeNull();
    expect(plannedWeekdayNotToday({ name: 'Haut A', weekday: 9 }, THURSDAY)).toBeNull();
  });
});

/** SEMAINE-0330 (BL-245) : « passé dans la semaine » suit le réglage « Début de semaine » (lundi, samedi ou dimanche). */
describe('plannedWeekdayNotToday selon le début de semaine', () => {
  const SATURDAY = '2026-11-14' as LocalDate;
  const SUNDAY = '2026-11-15' as LocalDate;
  const MONDAY = '2026-11-16' as LocalDate;

  it('lundi explicite = défaut (BL-236 inchangé)', () => {
    expect(plannedWeekdayNotToday({ name: 'Mardi — Bas du corps' }, THURSDAY, 'monday')).toBe(2);
    expect(plannedWeekdayNotToday({ name: 'Bas du corps', weekday: 7 }, MONDAY, 'monday')).toBeNull();
    expect(plannedWeekdayNotToday({ name: 'Bas du corps', weekday: 6 }, SUNDAY, 'monday')).toBe(6);
  });

  it('dimanche : un dimanche est passé dès le lundi, un samedi est à venir le dimanche', () => {
    expect(plannedWeekdayNotToday({ name: 'Dimanche — Haut du corps' }, MONDAY, 'sunday')).toBe(7);
    expect(plannedWeekdayNotToday({ name: 'Bas du corps', weekday: 6 }, SUNDAY, 'sunday')).toBeNull();
    expect(plannedWeekdayNotToday({ name: 'Mardi — Bas du corps' }, THURSDAY, 'sunday')).toBe(2);
    expect(plannedWeekdayNotToday({ name: 'Dimanche — Haut du corps' }, SUNDAY, 'sunday')).toBeNull();
  });

  it('samedi : un vendredi est à venir le samedi, un samedi est passé le lundi', () => {
    expect(plannedWeekdayNotToday({ name: 'Vendredi — Jambes' }, SATURDAY, 'saturday')).toBeNull();
    expect(plannedWeekdayNotToday({ name: 'Bas du corps', weekday: 6 }, MONDAY, 'saturday')).toBe(6);
    expect(plannedWeekdayNotToday({ name: 'Bas du corps', weekday: 7 }, MONDAY, 'saturday')).toBe(7);
    expect(plannedWeekdayNotToday({ name: 'Bas du corps', weekday: 5 }, MONDAY, 'saturday')).toBeNull();
  });
});
