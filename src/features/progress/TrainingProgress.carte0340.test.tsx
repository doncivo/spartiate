import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { TrainingProgress } from './TrainingProgress';

/**
 * CARTE-0340 (D-1052, D-1238, D-1240 à D-1243) : Progrès › Séances, carte en tête de « Volume par muscle » (dernière semaine complète face à la
 * plage 10–20, zone = muscle le plus travaillé) et bloc « Équilibre des mouvements » (4 dernières semaines complètes). Valeurs inventées.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003c2' as DeviceId;
const NOW = '2026-11-18T18:00:00.000Z'; // mercredi ; semaine en cours : 16/11 ; fenêtre de l'équilibre : 19/10 → 15/11
const W = '5e5a0501-0000-4000-8000-0000000003c2';
let db: TestDb;

const mount = () =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os: 'other' } })}>
      <TrainingProgress />
    </AppContainerProvider>,
  );

/** Séance close le 10/11 : développé couché 12 séries, rowing 6, squat 4, toutes validées. */
async function seed(): Promise<void> {
  db.clock.set('2026-11-10T08:00:00.000Z');
  const r = await db.data.repos.workouts();
  await r.start({ source: 'empty', id: W, name: 'Complet' });
  for (const [exerciseId, exerciseName, sets] of [
    ['bench-press-barbell', 'Développé couché à la barre', 12],
    ['row-barbell', 'Rowing à la barre', 6],
    ['squat-barbell', 'Squat à la barre', 4],
  ] as const) {
    const w = await r.addExercise(W, { exerciseId, exerciseName, sets });
    for (const s of w.sets) await r.validateSet(s.id, { loadKg: 60, reps: 8 });
  }
  await db.data.transaction(async (repos) => (await repos.workouts()).close(W));
}

// Modules lus à la demande par l'écran (catalogues embarqués, dépôts) importés une fois avant les tests : le coût du premier import à froid
// de Vite n'entre pas dans l'attente des sondes. Aucun délai ajouté, aucune attente allongée.
beforeAll(async () => {
  const warm = await openBaseDb(DEVICE, '2026-11-09T08:00:00.000Z');
  const { repos } = warm.data;
  await Promise.all([import('../../../content/exercises/exercises.json'), import('../../../content/exercises/muscles.json'), repos.exercises(), repos.workouts(), repos.mesocycles(), repos.trainingRoutines()]);
  await warm.close();
});
beforeEach(async () => {
  db = await openBaseDb(DEVICE, '2026-11-09T08:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('CARTE-0340 : carte du volume dans « Volume par muscle »', () => {
  it('une ligne par zone : séries de la dernière semaine complète, palier en mots, plage dite', async () => {
    await seed();
    db.clock.set(NOW);
    mount();
    const region = await screen.findByRole('region', { name: 'Volume par muscle' });
    const list = within(region).getByRole('list', { name: 'Carte du volume' });
    const lines = within(list).getAllByRole('listitem').map((li) => li.textContent);
    expect(lines).toHaveLength(11);
    expect(lines).toContain('Pectoraux : 12 séries, dans la plage (10 à 20)');
    expect(lines).toContain('Dos : 6 séries, sous la plage (10 à 20)');
    expect(lines).toContain('Triceps : 6 séries, sous la plage (10 à 20)');
    expect(lines).toContain('Quadriceps : 4 séries, sous la plage (10 à 20)');
    expect(lines).toContain('Mollets : aucune série');
    const map = region.querySelector('.ct-bodymap') as HTMLElement;
    expect(map).toHaveAttribute('aria-hidden', 'true');
    expect(map.querySelector('[data-zone="chest"]')).toHaveAttribute('data-tier', 'within');
    expect(map.querySelector('[data-zone="back"]')).toHaveAttribute('data-tier', 'below');
    expect(map.querySelector('[data-zone="calves"]')).toHaveAttribute('data-tier', 'none');
    // La carte est en tête du bloc, avant la liste des muscles existante (rien ne disparaît).
    expect(within(region).getByRole('listitem', { name: 'Pectoraux' })).toBeInTheDocument();
    expect(list.compareDocumentPosition(within(region).getByRole('listitem', { name: 'Pectoraux' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('aucune séance : pas de carte, le vide existant est dit', async () => {
    db.clock.set(NOW);
    mount();
    const region = await screen.findByRole('region', { name: 'Volume par muscle' });
    expect(within(region).queryByRole('list', { name: 'Carte du volume' })).toBeNull();
  });
});

describe('CARTE-0340 : Équilibre des mouvements', () => {
  it('poussée / tirage et haut / bas sur 4 semaines complètes, chiffres et parts', async () => {
    await seed();
    db.clock.set(NOW);
    mount();
    const region = await screen.findByRole('region', { name: 'Équilibre des mouvements' });
    expect(within(region).getByText('Poussée 12 séries · Tirage 6 séries (67 % / 33 %)')).toBeInTheDocument();
    expect(within(region).getByText('Haut 18 séries · Bas 4 séries (82 % / 18 %)')).toBeInTheDocument();
  });

  it('séries de la semaine en cours hors fenêtre ; moins de 10 séries classées : pas de rapport', async () => {
    db.clock.set('2026-11-17T08:00:00.000Z');
    const r = await db.data.repos.workouts();
    await r.start({ source: 'empty', id: W, name: 'Haut' });
    const w = await r.addExercise(W, { exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché à la barre', sets: 12 });
    for (const s of w.sets) await r.validateSet(s.id, { loadKg: 60, reps: 8 });
    await db.data.transaction(async (repos) => (await repos.workouts()).close(W));
    db.clock.set(NOW);
    mount();
    const region = await screen.findByRole('region', { name: 'Équilibre des mouvements' });
    expect(within(region).getByText('Poussée / tirage : pas assez de séances pour un rapport')).toBeInTheDocument();
    expect(within(region).getByText('Haut / bas : pas assez de séances pour un rapport')).toBeInTheDocument();
  });
});
