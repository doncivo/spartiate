import { describe, expect, it } from 'vitest';
import type { LocalDate } from '../types';
import { DEFAULT_GENERATION_CONFIG as CONFIG } from './config';
import { acceptCycleStart, cycleStartFor, isBeforeCycleStart, nextMonday, stoppedOnFor } from './cycleStart';
import { cycleWeekMarker } from './cycleWeek';
import { createMesocycleSpec, generationWeekOf, mesocycleState } from './mesocycle';
import { countsAsMissedDay } from './programPause';
import { adherence, constancy } from './progressStats';

/**
 * CYCLE-0316 (B1, demande d'Ali du 06/12 ; D-1010) : date de début d'un cycle. Aujourd'hui par défaut, « lundi prochain » en un geste,
 * jamais dans le passé ; avant la date, le cycle est « pas commencé » et aucun jour n'est compté comme manqué.
 */

const d = (s: string): LocalDate => s as LocalDate;

describe('CYCLE-0316 : date de début du cycle', () => {
  it('lundi prochain : toujours après aujourd’hui (un lundi donne le lundi suivant)', () => {
    expect(nextMonday(d('2026-11-09'))).toBe('2026-11-16'); // lundi → lundi suivant
    expect(nextMonday(d('2026-11-10'))).toBe('2026-11-16'); // mardi
    expect(nextMonday(d('2026-11-15'))).toBe('2026-11-16'); // dimanche → lendemain
    expect(nextMonday(d('2026-12-31'))).toBe('2027-01-04'); // changement d'année
  });

  it('choix : aujourd’hui par défaut, ou lundi prochain', () => {
    expect(cycleStartFor('today', d('2026-12-06'))).toBe('2026-12-06');
    expect(cycleStartFor('nextMonday', d('2026-12-06'))).toBe('2026-12-07');
  });

  it('date passée refusée ; aujourd’hui et le futur acceptés ; date illisible refusée', () => {
    expect(acceptCycleStart(d('2026-12-05'), d('2026-12-06'))).toBeNull();
    expect(acceptCycleStart(d('2025-01-01'), d('2026-12-06'))).toBeNull();
    expect(acceptCycleStart(d('2026-12-06'), d('2026-12-06'))).toBe('2026-12-06');
    expect(acceptCycleStart(d('2026-12-14'), d('2026-12-06'))).toBe('2026-12-14');
    expect(acceptCycleStart('06/12/2026', d('2026-12-06'))).toBeNull();
    expect(acceptCycleStart(null, d('2026-12-06'))).toBeNull();
  });

  it('cycle actif remplacé : clos au jour du geste si le nouveau commence plus tard, sinon au début du nouveau (jamais une date future)', () => {
    expect(stoppedOnFor(d('2026-12-14'), d('2026-12-06'))).toBe('2026-12-06');
    expect(stoppedOnFor(d('2026-12-06'), d('2026-12-06'))).toBe('2026-12-06');
    expect(stoppedOnFor(d('2026-12-01'), d('2026-12-06'))).toBe('2026-12-01');
    expect(stoppedOnFor(d('2027-01-04'), d('2026-12-31'))).toBe('2026-12-31');
  });

  it('avant la date : « pas commencé », jour jamais manqué ; dès la date : cycle actif, jours comptés', () => {
    const spec = createMesocycleSpec({ routineId: 'r', startDate: d('2026-12-07'), weeks: 5 }, CONFIG);
    if (spec === null) throw new Error('spec');
    expect(mesocycleState(spec, d('2026-12-06'), CONFIG).phase).toBe('not-started');
    expect(isBeforeCycleStart(spec.startDate, d('2026-12-06'))).toBe(true);
    expect(countsAsMissedDay(spec.pauses, d('2026-12-06'), spec.startDate)).toBe(false);
    expect(mesocycleState(spec, d('2026-12-07'), CONFIG).phase).toBe('active');
    expect(isBeforeCycleStart(spec.startDate, d('2026-12-07'))).toBe(false);
    expect(countsAsMissedDay(spec.pauses, d('2026-12-07'), spec.startDate)).toBe(true);
  });

  it('avant la date : ni semaine de génération (« Proposer une séance » suit la routine), ni repère « Semaine N sur M » sur Aujourd’hui', () => {
    const spec = createMesocycleSpec({ routineId: 'r', startDate: d('2026-12-07'), weeks: 5 }, CONFIG);
    if (spec === null) throw new Error('spec');
    const before = mesocycleState(spec, d('2026-12-06'), CONFIG);
    expect(generationWeekOf(before)).toBeNull();
    expect(cycleWeekMarker(before)).toBeNull();
    expect(generationWeekOf(mesocycleState(spec, d('2026-12-07'), CONFIG))).not.toBeNull();
  });

  it('progrès : un cycle qui commence lundi prochain n’impose pas son objectif avant (adhérence nulle, objectif par défaut cette semaine)', () => {
    const target = { perWeek: 4, since: d('2026-12-07') };
    expect(adherence({ days: [], today: d('2026-12-06'), target, pauses: [] })).toBeNull();
    const without = constancy({ days: [], today: d('2026-12-06'), target: null, pauses: [] }).thisWeek.target;
    expect(constancy({ days: [], today: d('2026-12-06'), target, pauses: [] }).thisWeek.target).toBe(without);
  });
});
