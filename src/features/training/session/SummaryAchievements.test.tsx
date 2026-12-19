import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { readAchievements } from '../../progress/achievementsData';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import type { ClosedWorkout } from '../../../db/repositories/workoutRepository';
import { tAchievements } from '../../../i18n/achievementsText';
import { WorkoutSummary } from './WorkoutSummary';

/**
 * SUCCES-0340 (D-1255) : une ligne « Nouveau succès » dans le résumé de fin de séance (le plus haut palier de chaque famille), rien quand la
 * séance n'apporte aucun succès. Valeurs SYNTHÉTIQUES : développé couché 60 × 8 (Epley 76 kg), une séance par semaine.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003b2' as DeviceId;
const BENCH = 'Développé couché à la barre';
let db: TestDb;

async function benchAt(at: string, loadKg = 60): Promise<ClosedWorkout> {
  db.clock.set(at);
  const r = await db.data.repos.workouts();
  const w = await r.start({ source: 'empty', name: 'Haut' });
  const next = await r.addExercise(w.id, { exerciseId: 'bench-press-barbell', exerciseName: BENCH, sets: 1 });
  await r.validateSet((next.sets[0] as { id: string }).id, { loadKg, reps: 8 });
  return db.data.transaction(async (repos) => (await repos.workouts()).close(w.id));
}

const summary = (closed: ClosedWorkout) => render(<WorkoutSummary access={db.data} closed={closed} onClose={vi.fn()} onJournal={vi.fn()} />);

/** FIX-0302b : modules chargés à la demande par la lecture des succès préchauffés avant les attentes (aucun délai allongé). */
beforeAll(async () => {
  await Promise.all([import('../../../../content/exercises/exercises.json'), import('../../../../content/strength/standards.json'), import('./SummaryAchievements')]);
});
beforeEach(async () => {
  db = await openBaseDb(DEVICE, '2026-10-01T08:00:00.000Z');
  // FIX-0302b : dépôts lus par les succès préchauffés (fabriques à la demande) avant les attentes.
  await readAchievements(db.data, '2026-10-01' as LocalDate, 'monday');
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('résumé de fin — nouveaux succès', () => {
  it('première séance : le plus haut palier de 1RM atteint (70 kg)', async () => {
    summary(await benchAt('2026-10-27T12:00:00.000Z'));
    expect(await screen.findByText(tAchievements('summaryOne', { list: tAchievements('itemOneRm', { name: BENCH, load: '70 kg' }) }))).toBeInTheDocument();
  });

  it('4e semaine d’affilée : « Nouveau succès : 4 semaines d’affilée » (palier de 1RM déjà acquis : non redit)', async () => {
    for (const at of ['2026-10-27T12:00:00.000Z', '2026-11-03T12:00:00.000Z', '2026-11-10T12:00:00.000Z']) await benchAt(at);
    summary(await benchAt('2026-11-17T12:00:00.000Z'));
    expect(await screen.findByText(tAchievements('summaryOne', { list: tAchievements('itemStreak', { n: 4 }) }))).toBeInTheDocument();
  });
});
