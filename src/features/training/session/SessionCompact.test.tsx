import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { RoutineInput } from '../../../domain/training';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import type { LiveActivity } from '../../../platform/liveActivity';
import type { TimerNotifier } from '../../../platform/notifications/timerNotification';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../../app/navigation';
import { TrainingScreen } from '../TrainingScreen';
import { warmTraining } from '../warmTraining';

/**
 * SEANCE-0323 (LOT 5, demande d'Ali) : séance compacte. Dès que la dernière série d'un exercice est validée, l'exercice se replie en un
 * résumé (« 2 séries · 60 kg · fait ✓ ») et l'exercice suivant s'ouvre, l'écran défilant jusqu'à lui ; un exercice terminé se rouvre au
 * toucher ; les exercices pas encore commencés sont repliés. Le repos lancé et les saisies ne se perdent jamais au repli.
 */

const DEVICE = '60000000-0000-4000-8000-0000000003d1' as DeviceId;
const u = (n: number): string => `5e1a0323-0000-4000-8000-${String(n).padStart(12, '0')}`;
const BENCH = 'Développé couché à la barre';
const ROW = 'Rowing à la barre';
const CURL = 'Curl à la barre';
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut',
  mode: 'programme',
  days: [
    {
      id: u(2),
      name: 'Haut A',
      dayOrder: 1,
      exercises: [
        { id: u(3), exerciseId: 'bench-press-barbell', exerciseName: BENCH, sets: 2, repMin: 6, repMax: 10, rir: 2, restSec: 120, position: 0 },
        { id: u(4), exerciseId: 'row-barbell', exerciseName: ROW, sets: 2, repMin: 8, repMax: 12, rir: null, restSec: 90, position: 1 },
        { id: u(5), exerciseId: 'curl-barbell', exerciseName: CURL, sets: 2, repMin: 10, repMax: 12, rir: null, restSec: 60, position: 2 },
      ],
    },
  ],
};

let db: TestDb;
const notifier: TimerNotifier = {
  permission: async () => 'granted',
  requestPermission: async () => 'granted',
  isPending: async () => false,
  schedule: async () => true,
  cancel: async () => undefined,
};
const liveActivity: LiveActivity = {
  isAvailable: async () => ({ available: true }),
  start: async () => ({ started: true }),
  end: async () => ({ ended: true, count: 1 }),
};
function openSession(): void {
  act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: 'session' } as Route));
  const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
  render(
    <AppContainerProvider container={container}>
      <TrainingScreen session={{ os: 'ios', notifier, liveActivity }} />
    </AppContainerProvider>,
  );
}
const norm = (s: string): string => s.replace(/[\u00a0\u202f]/g, ' ');
const region = (name: string) => screen.getByRole('region', { name });
/** Bouton du nom de l'exercice : il replie et rouvre le bloc (`aria-expanded`). */
const toggle = (name: string) => within(region(name)).getByRole('button', { name: (n) => n === name });
const openSets = (name: string) => within(region(name)).queryAllByRole('button', { name: 'Valider la série' });
async function validateNext(name: string, load: string, reps: string): Promise<void> {
  const set = within(region(name))
    .getAllByRole('group', { name: /^Série/ })
    .find((g) => within(g).queryByRole('button', { name: 'Valider la série' }) !== null);
  if (set === undefined) throw new Error(`aucune série à valider : ${name}`);
  fireEvent.change(within(set).getByLabelText('Charge (kg)'), { target: { value: load } });
  fireEvent.change(within(set).getByLabelText('Répétitions'), { target: { value: reps } });
  fireEvent.click(within(set).getByRole('button', { name: 'Valider la série' }));
  await within(set).findByText('Validée');
}
async function start(): Promise<void> {
  openSession();
  // Premier montage : lecture de la base et du contenu embarqué (même plafond que la garde d'inventaire).
  fireEvent.click(await screen.findByRole('button', { name: /^Démarrer « Haut A »/ }));
  await screen.findByRole('heading', { level: 2, name: 'Haut A' });
}

beforeAll(async () => {
  // Blocs à la demande préchargés (écran, proposition, médias…) : aucun import froid dans un test, aucun délai allongé.
  const warm = await openBaseDb(DEVICE);
  try {
    await warmTraining(warm);
  } finally {
    await warm.close();
  }
  // jsdom n'implémente pas le défilement : méthode posée pour être observée.
  if (typeof Element.prototype.scrollIntoView !== 'function') Element.prototype.scrollIntoView = () => undefined;
}, 60_000);
beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, '2026-11-09T17:00:00.000Z');
  await (await db.data.repos.trainingRoutines()).create(ROUTINE);
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await db.close();
});

describe('séance compacte : repli et ouverture automatique (SEANCE-0323)', () => {
  it('au départ, seul l’exercice en cours est ouvert ; les exercices pas encore commencés sont repliés, nom, séries et repos visibles', async () => {
    await start();
    expect(toggle(BENCH)).toHaveAttribute('aria-expanded', 'true');
    expect(openSets(BENCH)).toHaveLength(2);
    for (const name of [ROW, CURL]) {
      expect(toggle(name)).toHaveAttribute('aria-expanded', 'false');
      expect(openSets(name)).toHaveLength(0);
    }
    expect(within(region(ROW)).getByText('2 séries · repos 1 min 30 s')).toBeInTheDocument();
  });

  it('dernière série validée : l’exercice se replie en « 2 séries · 60 kg · fait ✓ », le suivant s’ouvre et l’écran défile jusqu’à lui', async () => {
    const scrolled: string[] = [];
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
      scrolled.push(this.getAttribute('aria-label') ?? '');
    });
    await start();
    await validateNext(BENCH, '60', '8');
    // Une série reste : rien ne bouge.
    expect(toggle(BENCH)).toHaveAttribute('aria-expanded', 'true');
    expect(toggle(ROW)).toHaveAttribute('aria-expanded', 'false');
    await validateNext(BENCH, '60', '8');
    await waitFor(() => expect(toggle(BENCH)).toHaveAttribute('aria-expanded', 'false'));
    expect(openSets(BENCH)).toHaveLength(0);
    expect(within(region(BENCH)).getByText((_, node) => node?.tagName === 'P' && norm(node.textContent ?? '') === '2 séries · 60 kg · fait ✓')).toBeInTheDocument();
    expect(toggle(ROW)).toHaveAttribute('aria-expanded', 'true');
    expect(openSets(ROW)).toHaveLength(2);
    // Le suivant s'ouvre avec sa proposition ; le troisième reste replié.
    expect(within(region(ROW)).getByRole('group', { name: 'Proposition' })).toBeInTheDocument();
    expect(toggle(CURL)).toHaveAttribute('aria-expanded', 'false');
    expect(scrolled).toContain(ROW);
  });

  it('le repos lancé par la dernière série reste affiché au repli, sa date de fin persistée inchangée', async () => {
    await start();
    await validateNext(BENCH, '60', '8');
    await validateNext(BENCH, '60', '8');
    await waitFor(() => expect(toggle(BENCH)).toHaveAttribute('aria-expanded', 'false'));
    expect(await screen.findByRole('timer', { name: 'Repos restant' })).toBeInTheDocument();
    const [stored] = await db.driver.select<{ rest_timer_end_at: string | null }>('SELECT rest_timer_end_at FROM workout');
    expect(stored?.rest_timer_end_at).not.toBeNull();
    expect(screen.getByRole('timer', { name: 'Repos restant' })).toHaveTextContent('2:00');
  });

  it('une saisie non validée survit au repli et à la réouverture de l’exercice', async () => {
    await start();
    const [first] = within(region(BENCH)).getAllByRole('group', { name: /^Série/ });
    const input = within(first as HTMLElement).getByLabelText('Charge (kg)');
    fireEvent.change(input, { target: { value: '57,5' } });
    fireEvent.click(toggle(BENCH));
    expect(toggle(BENCH)).toHaveAttribute('aria-expanded', 'false');
    expect(openSets(BENCH)).toHaveLength(0);
    fireEvent.click(toggle(BENCH));
    const [again] = within(region(BENCH)).getAllByRole('group', { name: /^Série/ });
    expect(within(again as HTMLElement).getByLabelText('Charge (kg)')).toHaveValue('57,5');
    // Repli par masquage, jamais par démontage : le champ est le même élément (focus, sélection et brouillon gardés).
    expect(within(again as HTMLElement).getByLabelText('Charge (kg)')).toBe(input);
  });

  it('un exercice terminé se rouvre au toucher pour corriger, puis se replie au second toucher', async () => {
    await start();
    await validateNext(BENCH, '60', '8');
    await validateNext(BENCH, '60', '8');
    await waitFor(() => expect(toggle(BENCH)).toHaveAttribute('aria-expanded', 'false'));
    fireEvent.click(toggle(BENCH));
    expect(toggle(BENCH)).toHaveAttribute('aria-expanded', 'true');
    expect(within(region(BENCH)).getAllByRole('button', { name: 'Annuler la validation' })).toHaveLength(2);
    // Le suivant reste ouvert : corriger n'interrompt pas la séance.
    expect(toggle(ROW)).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(toggle(BENCH));
    expect(toggle(BENCH)).toHaveAttribute('aria-expanded', 'false');
  });

  it('menu ⋯ de l’exercice, visible même replié : + Série, Remplacer, Monter, Descendre, Retirer, Retirer et ne plus proposer, Disques, Réglages du moteur, Courbe de l’exercice', async () => {
    await start();
    fireEvent.click(within(region(ROW)).getByRole('button', { name: `Plus d’actions : ${ROW}` }));
    const menu = await screen.findByRole('menu');
    const labels = within(menu)
      .getAllByRole('menuitem')
      .map((m) => m.textContent);
    expect(labels).toEqual(['Ajouter une série', 'Remplacer', 'Monter', 'Descendre', 'Retirer l’exercice', 'Retirer, ne plus proposer', 'Disques', 'Réglages du moteur', 'Courbe de l’exercice']);
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Ajouter une série' }));
    await waitFor(async () => {
      const [row] = await db.driver.select<{ n: number }>("SELECT COUNT(*) AS n FROM workout_set WHERE exercise_id = 'row-barbell' AND deleted_at IS NULL");
      expect(row?.n).toBe(3);
    });
  });

  it('COURBE-0330 (D-1025) : « Courbe de l’exercice » ouvre la courbe sous l’exercice, puis « Masquer la courbe » la referme', async () => {
    await start();
    fireEvent.click(within(region(ROW)).getByRole('button', { name: `Plus d’actions : ${ROW}` }));
    fireEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Courbe de l’exercice' }));
    const curve = await within(region(ROW)).findByRole('region', { name: 'Courbe de l’exercice' });
    expect(await within(curve).findByText('Aucune séance close de cet exercice.')).toBeInTheDocument();
    expect(toggle(ROW)).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(within(region(ROW)).getByRole('button', { name: `Plus d’actions : ${ROW}` }));
    fireEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Masquer la courbe' }));
    expect(within(region(ROW)).queryByRole('region', { name: 'Courbe de l’exercice' })).toBeNull();
  });
});
