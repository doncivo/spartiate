import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { RoutineInput } from '../../domain/training';
import { DEFAULT_GENERATION_CONFIG } from '../../domain/training/config';
import { createMesocycleSpec } from '../../domain/training/mesocycle';
import type { DeviceId, LocalDate } from '../../domain/types';
import type { FirstWeekday } from '../../domain/week';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { setFormatPrefs } from '../../i18n/formatPrefs';
import { tTraining } from '../../i18n/trainingText';
import { PC_MEDIA_QUERY } from '../../ui';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore } from '../app/navigation';
import { TodaySessionCard } from './session/TodaySessionCard';

/**
 * SEMAINE-0330 (BL-245) : la carte Séance d'Aujourd'hui dit « (prévue dimanche) » selon le réglage « Début de semaine ». Un lundi, avec
 * une semaine du dimanche, la séance « Dimanche — Haut du corps » encore proposée est d'un jour passé ; avec une semaine du lundi, elle est
 * à venir (nom tel quel). Données synthétiques.
 */
const DEVICE = '60000000-0000-4000-8000-000000000330' as DeviceId;
const u = (n: number): string => `03300000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const line = (n: number) => ({ id: u(n), exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché à la barre', sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 150, position: 0 });
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut / Bas',
  mode: 'programme',
  days: [
    { id: u(2), name: 'Dimanche — Haut du corps', dayOrder: 1, exercises: [line(3)] },
    { id: u(4), name: 'Mercredi — Bas du corps', dayOrder: 2, exercises: [line(5)] },
  ],
};
let db: TestDb;

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  setFormatPrefs({ firstWeekday: 'monday' });
  await db.close();
});

async function cardName(layout: 'pc' | 'mobile', first: FirstWeekday): Promise<string | null> {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  setFormatPrefs({ firstWeekday: first });
  db = await openBaseDb(DEVICE, '2026-11-16T10:00:00.000Z');
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === PC_MEDIA_QUERY && layout === 'pc', media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  await db.data.transaction(async (r) => (await r.trainingRoutines()).create(ROUTINE));
  const spec = createMesocycleSpec({ routineId: u(1), startDate: '2026-11-09' as LocalDate, weeks: 4 }, DEFAULT_GENERATION_CONFIG);
  if (spec === null) throw new Error('spec');
  await db.data.transaction(async (r) => (await r.mesocycles()).start(spec, { today: spec.startDate }));
  const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data });
  render(
    <AppContainerProvider container={container}>
      <TodaySessionCard />
    </AppContainerProvider>,
  );
  const card = await screen.findByRole('region', { name: tTraining('sessionTodayEyebrow') });
  const name = await within(card).findByText((_, el) => el?.classList.contains('ct-session-card__name') ?? false);
  return name.textContent;
}

describe.each(['mobile', 'pc'] as const)('BL-245 : jour prévu selon le début de semaine (%s)', (layout) => {
  it('semaine du dimanche, un lundi : « Prochaine séance : Haut du corps (prévue dimanche) »', async () => {
    expect(await cardName(layout, 'sunday')).toBe('Prochaine séance : Haut du corps (prévue dimanche)');
  });

  it('semaine du lundi, un lundi : le dimanche est à venir, le nom reste « Dimanche — Haut du corps »', async () => {
    expect(await cardName(layout, 'monday')).toBe('Dimanche — Haut du corps');
  });
});
