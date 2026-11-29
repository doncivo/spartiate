import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../../domain/hlc';
import type { DeviceId } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../../app/navigation';
import { TrainingScreen } from '../TrainingScreen';

/**
 * SEANCE-0307 (§ 14.2 a, D-394 : SVG maison, sans Recharts) : le graphique « 8 semaines » de la fiche d'exercice n'est plus décoratif. Axes
 * lisibles (charges mini et maxi à gauche, dates de la première et de la dernière séance en bas), image nommée par une phrase qui dit le
 * mouvement, et alternative accessible : un tableau (date, 1RM estimé) lu par VoiceOver, masqué à l'œil.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003a8' as DeviceId;
const BENCH = 'Développé couché à la barre';
let db: TestDb;
const DAY_MS = 86_400_000;

async function closeBench(sets: readonly (readonly [number, number])[]): Promise<void> {
  await db.data.transaction(async (r) => {
    const repo = await r.workouts();
    const w = await repo.start({ source: 'empty', name: 'Haut' });
    const next = await repo.addExercise(w.id, { exerciseId: 'bench-press-barbell', exerciseName: BENCH, sets: sets.length, targetRepsMin: 6, targetRepsMax: 10 });
    for (const [i, [loadKg, reps]] of sets.entries()) {
      const set = next.sets[i];
      if (!set) throw new Error('série absente');
      await repo.validateSet(set.id, { loadKg, reps, durationSec: null, rir: null });
    }
    await repo.close(w.id);
  });
  db.clock.advance(7 * DAY_MS);
}

beforeAll(async () => {
  await import('../media/ExerciseMedia');
});
beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  db = await openBaseDb(DEVICE, '2026-10-20T17:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  await db.close();
});

describe('§ 14.2 a : graphique de la fiche, axes et alternative accessible', () => {
  it('trois séances : axes chiffrés et datés, image nommée, tableau des valeurs', async () => {
    await closeBench([[60, 8], [60, 8]]);
    await closeBench([[62.5, 8], [62.5, 8]]);
    await closeBench([[65, 8], [65, 8]]);
    act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: 'library' } as Route));
    render(
      <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os: 'other' } })}>
        <TrainingScreen />
      </AppContainerProvider>,
    );
    fireEvent.change(await screen.findByLabelText('Rechercher un exercice'), { target: { value: BENCH } });
    fireEvent.click(screen.getAllByRole('button', { name: BENCH })[0] as HTMLElement);
    const sheet = await screen.findByRole('article', { name: BENCH });
    const chart = await within(sheet).findByRole('img', { name: /^1RM estimé \(nombre de séances : 3\) : de \d+ kg \(.+\) à \d+ kg \(.+\)\.$/ });
    expect(chart).not.toHaveAttribute('aria-hidden');
    // Axe des charges : deux repères en kg ; axe du temps : première et dernière séance.
    const yTicks = [...chart.querySelectorAll('.ct-sheet__axis--y text')].map((t) => t.textContent);
    expect(yTicks).toHaveLength(2);
    for (const tick of yTicks) expect(tick).toMatch(/^\d+ kg$/);
    expect(Number.parseInt(yTicks[0] ?? '', 10)).toBeGreaterThan(Number.parseInt(yTicks[1] ?? '', 10));
    const xTicks = [...chart.querySelectorAll('.ct-sheet__axis--x text')].map((t) => t.textContent ?? '');
    expect(xTicks).toHaveLength(2);
    expect(xTicks[0]).not.toBe(xTicks[1]);
    // Alternative : tableau date / 1RM, une ligne par séance, de la plus ancienne à la plus récente.
    const table = within(sheet).getByRole('table', { name: 'Évolution du 1RM estimé sur 8 semaines' });
    expect(table).toHaveClass('ct-visually-hidden');
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(4);
    expect(within(rows[0] as HTMLElement).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Séance', '1RM estimé']);
    expect(within(rows[1] as HTMLElement).getAllByRole('cell')[0]).toHaveTextContent(xTicks[0] ?? '');
    for (const row of rows.slice(1)) expect(within(row).getAllByRole('cell')[1]).toHaveTextContent(/^\d+(,\d)? kg$/);
  });
});
