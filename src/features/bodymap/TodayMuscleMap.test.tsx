import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { MuscleRecoveryRow, RecoveryDaySummary } from '../../domain/recovery';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { RecoveryToday } from '../recovery/RecoveryToday';

/**
 * CARTE-0340 (D-1052, D-1238, D-1239, D-1243) : Aujourd'hui › Récupération › « Par muscle », carte chargée à l'ouverture. Chaque zone colorée
 * est dite en texte (§ 18.6) ; la silhouette est masquée aux technologies d'assistance. Valeurs inventées ; heure de Paris (vitest.config.ts).
 */
const DEVICE = '60000000-0000-4000-8000-0000000003c1' as DeviceId;
const NOW = '2026-11-10T09:00:00.000Z'; // mardi 10 novembre 2026, 10:00 à Paris
let db: TestDb;

const summary: RecoveryDaySummary = {
  day: '2026-11-10',
  level: 'A',
  recovery: 72,
  abstainReason: null,
  quality: 'good',
  exertion: 3.46,
  exertionPrevDay: 0,
  sleepMinutes: 432,
  sleepNeedMinutes: 450,
  sleepScore: 96,
  bedtimeSigmaMinutes: 20,
  targetZone: { from: 6, to: 8 },
  hrvMs: 60,
  restingHr: 50,
  learningNights: 14,
  contributors: [],
  explanationKeys: [],
  computedAt: '2026-11-10T07:00:00.000Z',
};
const muscle = (muscleId: string, group: string, percent: number, hours: number, lastWorkedAt: string): MuscleRecoveryRow & { readonly day: string } => ({
  day: '2026-11-10',
  muscleId,
  group,
  percent,
  hours,
  lastWorkedAt,
  readyAt: new Date(Date.parse(lastWorkedAt) + hours * 3_600_000).toISOString(),
});

const mount = () =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os: 'ios' } })}>
      <RecoveryToday />
    </AppContainerProvider>,
  );

// Module de la carte et catalogue des muscles transformés une fois avant les tests : le premier import à froid de Vite n'entre pas dans
// l'attente des sondes (même bloc à la demande, déjà en cache ensuite ; aucun délai ajouté).
beforeAll(async () => {
  await Promise.all([import('./TodayMuscleMap'), import('../../../content/exercises/muscles.json')]);
});
beforeEach(async () => {
  db = await openBaseDb(DEVICE, NOW);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('CARTE-0340 : Aujourd’hui › Récupération › Par muscle', () => {
  it('ligne repliable « Par muscle » ; la carte n’est lue qu’à l’ouverture', async () => {
    await (await db.data.repos.recovery()).saveDay({ summary, muscles: [] });
    mount();
    const row = await screen.findByRole('button', { name: /^Par muscle/ });
    expect(row).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list', { name: 'Par muscle' })).toBeNull();
    expect(document.querySelector('.ct-bodymap')).toBeNull();
  });

  it('un muscle par ligne : valeur, palier en mots et heure du 100 % ; zone sans séance dite « pas de séance récente »', async () => {
    await (await db.data.repos.recovery()).saveDay({
      summary,
      muscles: [
        muscle('chest', 'chest', 50, 48, '2026-11-09T09:00:00.000Z'),
        muscle('rear-delts', 'shoulders', 6, 48, '2026-11-10T06:00:00.000Z'),
        muscle('quads', 'legs', 100, 96, '2026-11-05T09:00:00.000Z'),
      ],
    });
    mount();
    fireEvent.click(await screen.findByRole('button', { name: /^Par muscle/ }));
    const list = await screen.findByRole('list', { name: 'Par muscle' });
    const lines = within(list).getAllByRole('listitem').map((li) => li.textContent);
    expect(lines).toContain('Pectoraux : 50 %, en récupération, 100 % mercredi 10:00');
    expect(lines).toContain('Deltoïdes postérieurs : 6 %, à ménager, 100 % jeudi 07:00');
    expect(lines).toContain('Quadriceps : 100 %, récupéré');
    expect(lines).toContain('Mollets : pas de séance récente');
    expect(lines).toContain('Fessiers : pas de séance récente');
    // 11 zones : 3 avec un muscle, 8 sans séance.
    expect(lines).toHaveLength(11);
  });

  it('couleur jamais seule : zones par palier, silhouette masquée aux technologies d’assistance', async () => {
    await (await db.data.repos.recovery()).saveDay({ summary, muscles: [muscle('chest', 'chest', 50, 48, '2026-11-09T09:00:00.000Z'), muscle('rear-delts', 'shoulders', 6, 48, '2026-11-10T06:00:00.000Z')] });
    mount();
    fireEvent.click(await screen.findByRole('button', { name: /^Par muscle/ }));
    await screen.findByRole('list', { name: 'Par muscle' });
    const map = document.querySelector('.ct-bodymap') as HTMLElement;
    expect(map).toHaveAttribute('aria-hidden', 'true');
    const tiers = (zone: string): string[] => Array.from(map.querySelectorAll(`[data-zone="${zone}"]`)).map((n) => n.getAttribute('data-tier') ?? '');
    expect(tiers('chest')).toEqual(['recovering']);
    expect(tiers('shoulders')).toEqual(['spare', 'spare', 'spare', 'spare']);
    expect(new Set(tiers('calves'))).toEqual(new Set(['none']));
  });

  it('pourcentage relu à l’heure (C-062) : une ligne enregistrée à 20 % vaut 50 % 24 h après sur 48 h', async () => {
    await (await db.data.repos.recovery()).saveDay({ summary, muscles: [muscle('chest', 'chest', 20, 48, '2026-11-09T09:00:00.000Z')] });
    mount();
    fireEvent.click(await screen.findByRole('button', { name: /^Par muscle/ }));
    const list = await screen.findByRole('list', { name: 'Par muscle' });
    expect(within(list).getByText('Pectoraux : 50 %, en récupération, 100 % mercredi 10:00')).toBeInTheDocument();
  });
});
