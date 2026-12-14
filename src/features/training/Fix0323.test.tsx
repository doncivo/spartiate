import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { RoutineInput } from '../../domain/training';
import { DEFAULT_GENERATION_CONFIG } from '../../domain/training/config';
import { createMesocycleSpec } from '../../domain/training/mesocycle';
import type { DeviceId, LocalDate } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tTraining } from '../../i18n/trainingText';
import { PC_MEDIA_QUERY } from '../../ui';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { TodaySessionCard } from './session/TodaySessionCard';
import { TrainingScreen } from './TrainingScreen';

/**
 * FIX-0323 (D-1059) : BL-231 (un seul titre « Entraînement » sur PC) et BL-236 (carte Séance d'Aujourd'hui : « Prochaine séance : … (prévue
 * mardi) » quand le jour prévu n'est pas aujourd'hui, au lieu de « Mardi — Bas du corps » un jeudi). Données synthétiques.
 */
const DEVICE = '60000000-0000-4000-8000-000000000324' as DeviceId;
const u = (n: number): string => `03230000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const line = (n: number) => ({ id: u(n), exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché à la barre', sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 150, position: 0 });
/** Rotation sans jour de la semaine rattaché (ancien cycle) : seuls les noms portent le jour. */
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut / Bas',
  mode: 'programme',
  days: [
    { id: u(2), name: 'Mardi — Bas du corps', dayOrder: 1, exercises: [line(3)] },
    { id: u(4), name: 'Jeudi — Haut du corps', dayOrder: 2, exercises: [line(5)] },
  ],
};
let db: TestDb;

function viewport(layout: 'pc' | 'mobile'): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === PC_MEDIA_QUERY && layout === 'pc', media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}
const container = () => createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
async function follow(): Promise<void> {
  await db.data.transaction(async (r) => (await r.trainingRoutines()).create(ROUTINE));
  const spec = createMesocycleSpec({ routineId: u(1), startDate: '2026-11-09' as LocalDate, weeks: 4 }, DEFAULT_GENERATION_CONFIG);
  if (spec === null) throw new Error('spec');
  await db.data.transaction(async (r) => (await r.mesocycles()).start(spec, { today: spec.startDate }));
}
const mountCard = () =>
  render(
    <AppContainerProvider container={container()}>
      <TodaySessionCard />
    </AppContainerProvider>,
  );

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  await db.close();
});

describe('BL-231 : un seul titre « Entraînement »', () => {
  beforeEach(async () => {
    useNavigationStore.setState(INITIAL_NAVIGATION);
    db = await openBaseDb(DEVICE, '2026-11-12T10:00:00.000Z');
  });
  const mount = () =>
    render(
      <AppContainerProvider container={container()}>
        <TrainingScreen session={{ os: 'other' }} />
      </AppContainerProvider>,
    );

  it('PC : le titre de la page est réservé aux lecteurs d’écran (la barre supérieure le porte déjà)', async () => {
    viewport('pc');
    mount();
    const region = await screen.findByRole('region', { name: tTraining('title') });
    const title = within(region).getByRole('heading', { level: 1, name: tTraining('title') });
    expect(title).toHaveClass('ct-visually-hidden');
    expect(title).not.toHaveClass('ct-training__title');
  });

  it('iPhone : sans barre supérieure, le titre reste visible', async () => {
    viewport('mobile');
    mount();
    const title = await screen.findByRole('heading', { level: 1, name: tTraining('title') });
    expect(title).toHaveClass('ct-training__title');
    expect(title).not.toHaveClass('ct-visually-hidden');
  });
});

describe.each(['mobile', 'pc'] as const)('BL-236 : séance d’un jour prévu passé (%s)', (layout) => {
  it('jeudi, séance « Mardi — Bas du corps » encore à faire : « Prochaine séance : Bas du corps (prévue mardi) »', async () => {
    useNavigationStore.setState(INITIAL_NAVIGATION);
    db = await openBaseDb(DEVICE, '2026-11-12T10:00:00.000Z');
    viewport(layout);
    await follow();
    mountCard();
    const card = await screen.findByRole('region', { name: tTraining('sessionTodayEyebrow') });
    const name = await within(card).findByText((_, el) => el?.classList.contains('ct-session-card__name') ?? false);
    expect(name.textContent).toBe('Prochaine séance : Bas du corps (prévue mardi)');
    expect(within(card).queryByText('Mardi — Bas du corps')).toBeNull();
  });

  it('mardi, même séance : le nom reste « Mardi — Bas du corps »', async () => {
    useNavigationStore.setState(INITIAL_NAVIGATION);
    db = await openBaseDb(DEVICE, '2026-11-10T10:00:00.000Z');
    viewport(layout);
    await follow();
    mountCard();
    const card = await screen.findByRole('region', { name: tTraining('sessionTodayEyebrow') });
    const name = await within(card).findByText((_, el) => el?.classList.contains('ct-session-card__name') ?? false);
    expect(name.textContent).toBe('Mardi — Bas du corps');
  });
});
