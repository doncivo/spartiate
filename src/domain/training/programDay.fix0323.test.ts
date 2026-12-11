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
    expect(plannedWeekdayNotToday({ name: 'Bas du corps', weekday: 6 }, THURSDAY)).toBe(6);
  });

  it('jour prévu = aujourd’hui : null (le nom reste tel quel)', () => {
    expect(plannedWeekdayNotToday({ name: 'Mardi — Bas du corps' }, TUESDAY)).toBeNull();
    expect(plannedWeekdayNotToday({ name: 'Bas du corps', weekday: 4 }, THURSDAY)).toBeNull();
  });

  it('aucun jour de la semaine (ni champ ni nom) : null', () => {
    expect(plannedWeekdayNotToday({ name: 'Haut A' }, THURSDAY)).toBeNull();
    expect(plannedWeekdayNotToday({ name: 'Haut A', weekday: 9 }, THURSDAY)).toBeNull();
  });
});
