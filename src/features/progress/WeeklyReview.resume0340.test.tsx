import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tWeekSummary } from '../../i18n/weekSummaryText';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { WeeklyReview, type WeeklyReviewProps } from './WeeklyReview';

/** RESUME-0340 (BL-226, D-1054) : « Copier le résumé de la semaine » dans le bloc du bilan (Q-RESUME-1 A). Valeurs synthétiques. */

const DEVICE = '60000000-0000-4000-8000-0000000003a0' as DeviceId;
let db: TestDb;
let next = 0;
const u = (n: number): string => `30000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const mount = (props: WeeklyReviewProps = {}) =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os: 'other' } })}>
      <WeeklyReview {...props} />
    </AppContainerProvider>,
  );

async function sessionAt(at: string, loadKg: number, name = 'Haut A'): Promise<void> {
  db.clock.set(at);
  const r = await db.data.repos.workouts();
  const id = u((next += 1));
  await r.start({ source: 'empty', id, name });
  const w = await r.addExercise(id, { exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché à la barre', sets: 2 });
  await r.validateSet((w.sets[0] as { id: string }).id, { loadKg, reps: 8, rir: 2 });
  await r.validateSet((w.sets[1] as { id: string }).id, { loadKg, reps: 7, rir: 1 });
  await db.data.transaction(async (repos) => (await repos.workouts()).close(id));
}

beforeEach(async () => {
  db = await openBaseDb(DEVICE, '2026-10-01T08:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  await db.close();
});

const button = async () => within(await screen.findByRole('region', { name: /^Semaine dernière/ })).findByRole('button', { name: tWeekSummary('copy') });

describe('RESUME-0340 : copier le résumé de la semaine', () => {
  it('un geste copie le texte des séances des 7 derniers jours et le dit', async () => {
    await sessionAt('2026-11-10T08:00:00.000Z', 70, 'Trop ancienne');
    await sessionAt('2026-11-17T08:00:00.000Z', 82.5);
    db.clock.set('2026-11-18T18:00:00.000Z');
    const copy = vi.fn(async (_text: string) => true);
    mount({ copy });
    const action = await button();
    await vi.waitFor(() => expect(action).toBeEnabled());
    fireEvent.click(action);
    expect(copy).toHaveBeenCalledTimes(1);
    const text = copy.mock.calls[0]?.[0] ?? '';
    expect(text).toContain('Spartiate — mes séances du 12 au 18 novembre 2026');
    expect(text).toContain('Mardi 17 novembre — Haut A');
    expect(text).toContain('- Développé couché à la barre : 82,5 kg × 8 (RIR 2) ; 82,5 kg × 7 (RIR 1)');
    expect(text).not.toContain('Trop ancienne');
    expect(await screen.findByText(tWeekSummary('copied'))).toBeInTheDocument();
  });

  it('copie refusée par le système : l’échec est dit, jamais silencieux', async () => {
    db.clock.set('2026-11-18T18:00:00.000Z');
    mount({ copy: vi.fn(async () => false) });
    const action = await button();
    await vi.waitFor(() => expect(action).toBeEnabled());
    fireEvent.click(action);
    expect(await screen.findByText(tWeekSummary('copyFailed'))).toBeInTheDocument();
  });

  it('lecture des séances du résumé en échec : bouton inactif, l’échec est dit', async () => {
    db.clock.set('2026-11-18T18:00:00.000Z');
    const copy = vi.fn(async (_text: string) => true);
    mount({ copy, loadSummary: () => Promise.reject(new Error('lecture')) });
    expect(await screen.findByText(tWeekSummary('loadFailed'))).toBeInTheDocument();
    const action = await button();
    expect(action).toBeDisabled();
    fireEvent.click(action);
    expect(copy).not.toHaveBeenCalled();
  });

  it('avant le geste : la phrase d’aide dit « séances seules, rien n’est envoyé »', async () => {
    db.clock.set('2026-11-18T18:00:00.000Z');
    mount({ copy: vi.fn(async (_text: string) => true) });
    expect(await screen.findByText(tWeekSummary('copyHint'))).toBeInTheDocument();
  });

  it('lecture seule : aucune ligne en file de synchro', async () => {
    await sessionAt('2026-11-17T08:00:00.000Z', 80);
    db.clock.set('2026-11-18T18:00:00.000Z');
    const before = await db.driver.select<{ n: number }>('SELECT COUNT(*) AS n FROM sync_outbox');
    mount({ copy: vi.fn(async () => true) });
    const action = await button();
    await vi.waitFor(() => expect(action).toBeEnabled());
    fireEvent.click(action);
    await screen.findByText(tWeekSummary('copied'));
    expect(await db.driver.select<{ n: number }>('SELECT COUNT(*) AS n FROM sync_outbox')).toEqual(before);
  });
});
