import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { RoutineInput } from '../../domain/training';
import type { DeviceId, LocalDate, LocalTime } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { quickAddDraft, saveManualTarget } from '../nutrition/useCases';
import { setFormatPrefs } from '../../i18n/formatPrefs';
import { PC_MEDIA_QUERY } from '../../ui';
import { openPath } from '../../ui/testing/openPath';
import { createUser } from '../../ui/testing/user';
import { AppContainerProvider } from './AppContainerContext';
import { AppStatusBanner } from './AppStatusBanner';
import { createAppContainer } from './container';
import { INITIAL_NAVIGATION, useNavigationStore } from './navigation';
import { useAppStatusStore } from './appStatus';
import { TodayScreen } from './TodayScreen';
import { preloadTodayBlocks } from './todayTestPreload';

/**
 * ERGO-02 (PC-Aujourdhui-apres.dc.html, Degrades-apres.dc.html) : Aujourd'hui PC réaligné (colonne droite : nutrition et macros, poids et
 * dépense, semaine, derniers records ; carte « État » petite, en dernier), tiret et raison pour une donnée manquante, bandeaux fins teintés.
 */
const DEVICE = '60000000-0000-4000-8000-0000000000f5' as DeviceId;
const u = (n: number): string => `6e4d3c00-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut',
  mode: 'programme',
  days: [{ id: u(2), name: 'Haut A', dayOrder: 1, exercises: [{ id: u(3), exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché barre', sets: 3, repMin: 6, repMax: 10, rir: 2, restSec: 150, position: 0 }] }],
};
let db: TestDb;
const set = useAppStatusStore.getState().setStatus;

function viewport(): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === PC_MEDIA_QUERY, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}
const open = () =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
      <TodayScreen />
    </AppContainerProvider>,
  );
/** TODAY-0321 (D-1031) : semaine, records et carte État sont derrière › « Semaine, records et état » ; macros et dépense derrière › « Macros et dépense ». */
const openDetails = (...steps: ('pc' | 'nutrition')[]): Promise<void> => openPath(createUser(), screen, steps.map((x) => (x === 'pc' ? '› Semaine, records et état' : '› Macros et dépense')));
async function closeWith(loadKg: number): Promise<void> {
  const repo = await db.data.repos.workouts();
  const w = await repo.start({ source: 'routine', routineId: u(1), dayId: u(2) });
  for (const s of w.sets) await repo.validateSet(s.id, { reps: 8, loadKg });
  await db.data.transaction(async (repos) => (await repos.workouts()).close(w.id));
}

beforeAll(() => preloadTodayBlocks('2026-11-10T07:00:00.000Z'), 30_000);
beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  viewport();
  db = await openBaseDb(DEVICE, '2026-11-10T07:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  setFormatPrefs({ firstWeekday: 'monday' });
  vi.unstubAllGlobals();
  for (const kind of ['offline', 'syncing', 'waitingIcloud', 'syncTrouble', 'signingExpiry'] as const) set(kind, null);
  await db.close();
});

describe('ERGO-02b (critère 4) : la semaine d’Aujourd’hui PC suit « Début de semaine »', () => {
  const labels = async (): Promise<string[]> => {
    await openDetails('pc');
    const week = await screen.findByRole('region', { name: 'Cette semaine' });
    return within(week)
      .getAllByRole('listitem')
      .map((li) => (li.getAttribute('aria-label') ?? '').split(' : ')[0] ?? '');
  };

  it('lundi (défaut) : lundi à dimanche', async () => {
    open();
    expect(await labels()).toEqual(['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']);
  });

  it('dimanche : la semaine du mardi 10/11 va du dimanche 08/11 au samedi 14/11', async () => {
    setFormatPrefs({ firstWeekday: 'sunday' });
    open();
    expect(await labels()).toEqual(['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']);
  });

  it('dimanche : une séance close le dimanche 08/11 compte dans la semaine du mardi 10/11', async () => {
    setFormatPrefs({ firstWeekday: 'sunday' });
    await db.close();
    db = await openBaseDb(DEVICE, '2026-11-08T09:00:00.000Z');
    await db.data.transaction(async (repos) => (await repos.trainingRoutines()).create(ROUTINE));
    await closeWith(80);
    db.clock.advance(46 * 3_600_000); // mardi 10/11, 07 h
    open();
    await openDetails('pc');
    const week = await screen.findByRole('region', { name: 'Cette semaine' });
    expect(await within(week).findByLabelText('dimanche : séance faite')).toBeInTheDocument();
  });
});

describe('ERGO-02 : Aujourd’hui sur PC, colonne droite', () => {
  it('données vides : semaine et records sans faux zéro, dépense et records en « — » avec leur raison', async () => {
    open();
    await openDetails('pc', 'nutrition');
    const week = await screen.findByRole('region', { name: 'Cette semaine' });
    expect(within(week).getAllByRole('listitem')).toHaveLength(7);
    const records = screen.getByRole('region', { name: 'Derniers records' });
    expect(within(records).getByText('pas encore de record')).toBeInTheDocument();
    expect(within(records).getByText('—')).toBeInTheDocument();
    const spend = screen.getByRole('region', { name: 'Dépense' });
    expect(within(spend).getByText('—')).toBeInTheDocument();
    expect(document.body.textContent ?? '').not.toMatch(/\b0\b/);
  });

  it('macros du jour (protéines, glucides, lipides : pris sur cible), semaine (jour de la séance marqué) et derniers records', async () => {
    await saveManualTarget(db.data, { weekStart: '2026-11-08' as LocalDate, target: { kcal: 2400, proteinG: 170, fatG: 75, carbG: 261 }, lowFloorConfirmed: false });
    await (await db.data.repos.mealEntries()).create(quickAddDraft({ date: '2026-11-10' as LocalDate, time: '08:00' as LocalTime, name: 'Petit-déjeuner', kcal: 1416, proteinG: 96, fatG: 48, carbG: 150 }));
    await db.data.transaction(async (repos) => (await repos.trainingRoutines()).create(ROUTINE));
    await closeWith(80);
    db.clock.advance(60_000);
    await closeWith(85);
    open();
    await openDetails('nutrition', 'pc');
    const macros = await screen.findByRole('list', { name: 'Macros du jour' });
    const text = (macros.textContent ?? '').replace(/\s/g, ' ');
    expect(text).toContain('Protéines 96 / 170 g');
    expect(text).toContain('Glucides 150 / 261 g');
    expect(text).toContain('Lipides 48 / 75 g');
    const week = screen.getByRole('region', { name: 'Cette semaine' });
    expect(await within(week).findByLabelText('mardi : séance faite')).toBeInTheDocument();
    expect(within(week).queryByLabelText('lundi : séance faite')).toBeNull();
    const records = screen.getByRole('region', { name: 'Derniers records' });
    expect(await within(records).findByText('Développé couché barre')).toBeInTheDocument();
    expect(within(records).getByText('85 kg')).toBeInTheDocument();
  });

  it('derniers records : les mêmes que le résumé de séance, comparés à tout l’historique (un record plus ancien que les 10 dernières séances compte)', async () => {
    await db.data.transaction(async (repos) => (await repos.trainingRoutines()).create(ROUTINE));
    await closeWith(100);
    for (let i = 0; i < 11; i += 1) {
      db.clock.advance(60_000);
      await closeWith(60);
    }
    db.clock.advance(60_000);
    await closeWith(80);
    open();
    await openDetails('pc');
    const records = await screen.findByRole('region', { name: 'Derniers records' });
    await within(records).findByText('pas encore de record', { exact: false });
    expect(within(records).queryByText('80 kg')).toBeNull();
  });

  it('lecture des records impossible : dite comme une erreur, jamais « pas encore de record »', async () => {
    await db.data.transaction(async (repos) => (await repos.trainingRoutines()).create(ROUTINE));
    await closeWith(80);
    const real = await db.data.repos.workouts();
    vi.spyOn(db.data.repos, 'workouts').mockResolvedValue({ ...real, summary: () => Promise.reject(new Error('base illisible')) });
    open();
    await openDetails('pc');
    const records = await screen.findByRole('region', { name: 'Derniers records' });
    expect(await within(records).findByText(/lecture impossible/i)).toBeInTheDocument();
    expect(within(records).queryByText(/pas encore de record/)).toBeNull();
  });

  it('lecture de la colonne droite impossible : une erreur est affichée à la place de la nutrition, de la semaine et des records', async () => {
    const real = await db.data.repos.workouts();
    vi.spyOn(db.data.repos, 'workouts').mockResolvedValue({ ...real, listClosed: () => Promise.reject(new Error('base illisible')) });
    open();
    await openDetails('pc');
    expect(await screen.findByText(/Lecture impossible : nutrition, semaine et records/i)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Cette semaine' })).toBeNull();
    expect(screen.getByRole('region', { name: 'État' })).toBeInTheDocument();
  });

  it('ordre du détail « Semaine, records et état » : semaine, records ; carte « État » en dernier', async () => {
    const { container } = open();
    await openDetails('pc');
    await screen.findByRole('region', { name: 'Cette semaine' });
    const details = container.querySelector('.ct-disclosure__content');
    const names = [...(details?.querySelectorAll(':scope > section') ?? [])].map((s) => s.getAttribute('aria-label') ?? s.querySelector('h2, h3')?.textContent);
    expect(names.slice(-3)).toEqual(['Cette semaine', 'Derniers records', 'État']);
    expect(details?.querySelector('section.ct-today__state')).not.toBeNull();
  });

  it('TODAY-0321 : une seule colonne, la séance du jour d’abord, puis Récupération', async () => {
    const { container } = open();
    await screen.findByText('Aucun résumé de récupération reçu de l’iPhone.');
    const column = container.querySelector('.ct-today__col');
    const headings = [...(column?.querySelectorAll('h2') ?? [])].map((h) => h.textContent ?? '');
    expect(headings.findIndex((h) => /^Séance/.test(h))).toBeGreaterThanOrEqual(0);
    expect(headings.findIndex((h) => /^Séance/.test(h))).toBeLessThan(headings.indexOf('Récupération'));
    expect(column?.querySelector('aside')).toBeNull();
  });
});

describe('ERGO-02 : bandeaux d’état, présentation seule', () => {
  it('mêmes textes ; teinte d’information (hors ligne, synchro, iCloud) ou d’avertissement (signature, synchro en échec)', () => {
    render(<AppStatusBanner />);
    const cases = [
      ['offline', {}, 'Hors ligne', 'info'],
      ['waitingIcloud', {}, 'En attente d’iCloud', 'info'],
      ['signingExpiry', { detail: 'soon' }, 'Spartiate expire bientôt', 'warn'],
    ] as const;
    for (const [kind, source, text, tone] of cases) {
      for (const other of ['offline', 'waitingIcloud', 'signingExpiry'] as const) set(other, null);
      act(() => set(kind, source));
      const banner = document.querySelector('.ct-status-banner');
      expect(banner).toHaveClass(`ct-status-banner--${tone}`);
      expect(banner?.textContent ?? '').toContain(text.slice(0, 12));
    }
  });
});
