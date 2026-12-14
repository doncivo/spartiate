import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { WeeklyReview } from './WeeklyReview';

/**
 * FIX-0323 (BL-235, D-1059) : Progrès › Séances nomme la semaine affichée. Le bloc montre la dernière semaine complète : son titre dit
 * « Semaine dernière (jj/mm – jj/mm) », jamais « Cette semaine » ; une semaine plus ancienne choisie se nomme par ses dates. Mercredi
 * 18 novembre 2026 : semaine dernière du lundi 9 au dimanche 15. Base vide, données synthétiques.
 */
const DEVICE = '60000000-0000-4000-8000-000000000325' as DeviceId;
let db: TestDb;

const mount = () =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os: 'other' } })}>
      <WeeklyReview />
    </AppContainerProvider>,
  );

// Le bloc lit le catalogue des exercices par import dynamique (weeklyReviewData.ts) : lu une fois avant les cas, le premier cas ne paie pas
// le chargement à froid (même méthode que NutritionScreen.test.tsx).
beforeAll(async () => {
  await Promise.all([import('../../../content/exercises/exercises.json'), import('../../../content/exercises/muscles.json')]);
});

beforeEach(async () => {
  db = await openBaseDb(DEVICE, '2026-11-18T18:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('BL-235 : semaine affichée nommée', () => {
  it('dernière semaine complète : titre « Semaine dernière (09/11 – 15/11) », ni « Cette semaine » ni dates répétées', async () => {
    mount();
    const card = await screen.findByRole('region', { name: /^Semaine dernière/ });
    const title = await within(card).findByRole('heading', { level: 2, name: 'Semaine dernière (09/11 – 15/11)' });
    expect(card).toHaveAccessibleName('Semaine dernière (09/11 – 15/11)');
    expect(title.textContent).toBe('Semaine dernière (09/11 – 15/11)');
    expect(screen.queryByText('Cette semaine')).toBeNull();
    expect(within(card).queryByText(/^Semaine du 9 au 15 novembre$/)).toBeNull();
  });

  it('semaine plus ancienne choisie : le titre la nomme par ses dates, « Revenir à la semaine passée » ramène « Semaine dernière »', async () => {
    mount();
    const card = await screen.findByRole('region', { name: /^Semaine dernière/ });
    await within(card).findByRole('heading', { level: 2, name: 'Semaine dernière (09/11 – 15/11)' });
    fireEvent.click(await within(card).findByRole('button', { name: /^Semaines précédentes/ }));
    fireEvent.click(within(card).getByRole('button', { name: 'Semaine du 2 au 8 novembre' }));
    const older = await screen.findByRole('region', { name: 'Semaine du 2 au 8 novembre' });
    expect(within(older).getByRole('heading', { level: 2 }).textContent).toBe('Semaine du 2 au 8 novembre');
    fireEvent.click(within(older).getByRole('button', { name: 'Revenir à la semaine passée' }));
    expect(await screen.findByRole('region', { name: 'Semaine dernière (09/11 – 15/11)' })).toBeInTheDocument();
  });
});
