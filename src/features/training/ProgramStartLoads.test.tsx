import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tTraining } from '../../i18n/trainingText';
import type { LiveActivity } from '../../platform/liveActivity';
import type { TimerNotifier } from '../../platform/notifications/timerNotification';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { useNavigationStore, type Route } from '../app/navigation';
import { TrainingScreen } from './TrainingScreen';

/**
 * PROG-0341 (Q-88 A, Q-130 A, Q-91 B) : un programme connu se montre avec sa méthode ; « Ajouter » ouvre « Charges de départ » (un champ par
 * mouvement à méthode, prérempli par le calcul, modifiable ; vide sans historique), puis « Créer la routine » écrit la routine et ses états dans une
 * seule transaction. Les 4 programmes de départ restent ajoutés directement. Base SQLite réelle (wasm), contenu embarqué réel.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003a1' as DeviceId;
const notifier: TimerNotifier = { permission: async () => 'granted', requestPermission: async () => 'granted', isPending: async () => false, schedule: async () => true, cancel: async () => undefined };
const liveActivity: LiveActivity = { isAvailable: async () => ({ available: true }), start: async () => ({ started: true }), end: async () => ({ ended: true, count: 1 }) };

let db: TestDb;
beforeEach(async () => {
  db = await openBaseDb(DEVICE, '2026-12-16T08:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  await db.close();
});
const mount = () => {
  act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: 'routines' } as Route));
  return render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
      <TrainingScreen session={{ os: 'other', notifier, liveActivity }} />
    </AppContainerProvider>,
  );
};
const openPrograms = async (): Promise<void> => {
  mount();
  fireEvent.click(await screen.findByRole('radio', { name: tTraining('sectionProgram') }));
  fireEvent.click(await screen.findByRole('button', { name: tTraining('addProgram') }));
};
const programCard = async (name: RegExp) => (await screen.findByRole('button', { name })).closest('li') as HTMLElement;

describe('programmes connus : méthode et charges de départ', () => {
  it('carte : « Méthode : 5/3/1 » sur 5/3/1 BBB ; aucun libellé de méthode sur un programme de départ', async () => {
    await openPrograms();
    const bbb = await programCard(/^Ajouter « 5\/3\/1/);
    expect(within(bbb).getByText(tTraining('programMethod', { method: tTraining('methodWendler') }))).toBeInTheDocument();
    const starter = (await screen.findAllByRole('button', { name: /^Ajouter « / }))[0]?.closest('li') as HTMLElement;
    expect(within(starter).queryByText(/^Méthode : /)).toBeNull();
  });

  it('StrongLifts : « Charges de départ » sans historique : départ prudent prérempli (Q-146 A), saisie, routine et états créés', async () => {
    await openPrograms();
    fireEvent.click(await screen.findByRole('button', { name: /^Ajouter « StrongLifts/ }));
    expect(await screen.findByRole('heading', { name: tTraining('startLoadsTitle') })).toBeInTheDocument();
    const squat = await screen.findByRole('textbox', { name: /Squat/ });
    // Sans profil : seuils femme, 80 kg, débutant : 1RM 40,5 × 0,9 = 36,45 ; 5RM = 36,45 / (1 + 5/30) ; charge linéaire × 0,9 = 28,1 → 27,5 au matériel.
    expect(squat).toHaveValue('27,5');
    fireEvent.change(squat, { target: { value: '60' } });
    fireEvent.click(screen.getByRole('button', { name: tTraining('startLoadsCreate') }));
    await screen.findByText(/ajouté/);
    const routineId = (await db.driver.select<{ id: string }>('SELECT id FROM routine'))[0]?.id ?? '';
    const { states } = await (await db.data.repos.programMethods()).states(routineId);
    // Saisie d'Ali gardée pour le squat ; les autres mouvements gardent leur départ prudent (un état chargé par mouvement, aucun « à saisir »).
    expect(states.find((st) => st.exerciseId === 'squat-barbell')).toMatchObject({ slot: 'linear', loadKg: 60 });
    expect(states.filter((st) => st.loadKg !== null)).toHaveLength(5);
    expect(await db.driver.select('SELECT progression_method AS m FROM routine')).toEqual([{ m: 'linear' }]);
  });

  it('saisie invalide : message, rien n’est créé ; Annuler revient à la liste', async () => {
    await openPrograms();
    fireEvent.click(await screen.findByRole('button', { name: /^Ajouter « StrongLifts/ }));
    fireEvent.change(await screen.findByRole('textbox', { name: /Squat/ }), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: tTraining('startLoadsCreate') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(tTraining('startLoadsInvalid'));
    expect(await db.driver.select('SELECT 1 FROM routine')).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: tTraining('cancel') }));
    expect(await screen.findByRole('button', { name: /^Ajouter « StrongLifts/ })).toBeInTheDocument();
  });
});
