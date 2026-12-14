import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId, LocalDate } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { reviewLastWeekTitle, reviewWeekLabel, tWeeklyReview } from '../../i18n/weeklyReviewText';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { shareReviewText } from './reviewExport';
import { WeeklyReview } from './WeeklyReview';

/** BILAN-029 : Progrès › Bilan de la semaine (C-4, C-5, C-6). Base de test, valeurs synthétiques. */

const DEVICE = '60000000-0000-4000-8000-0000000000b9' as DeviceId;
const NOW = '2026-11-18T18:00:00.000Z';
const u = (n: number): string => `b11a0290-0000-4000-8000-${String(n).padStart(12, '0')}`;
let db: TestDb;
let next = 100;

const mount = (props: Parameters<typeof WeeklyReview>[0] = {}) =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os: 'other' } })}>
      <WeeklyReview {...props} />
    </AppContainerProvider>,
  );

async function sessionAt(at: string, loadKg = 60): Promise<void> {
  db.clock.set(at);
  const r = await db.data.repos.workouts();
  const id = u((next += 1));
  await r.start({ source: 'empty', id, name: 'Séance' });
  const w = await r.addExercise(id, { exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché à la barre', sets: 1 });
  await r.validateSet((w.sets[0] as { id: string }).id, { loadKg, reps: 8 });
  await db.data.transaction(async (repos) => (await repos.workouts()).close(id));
}

beforeEach(async () => {
  db = await openBaseDb(DEVICE, '2026-10-01T08:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  await db.close();
});

// FIX-0323 (BL-235) : le titre nomme la semaine affichée (« Semaine dernière (jj/mm – jj/mm) » ou « Semaine du … ») ; plus de h3 répété.
const region = () => screen.findByRole('region', { name: /^Semaine (dernière|du) / });
/** PROG-0322 : explications derrière ⓘ, semaines précédentes et export derrière « › ». */
const info = async (subject: string) => fireEvent.click(await screen.findByRole('button', { name: `Explication : ${subject}` }));
const more = async () => fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${tWeeklyReview('previousTitle')}`) }));

describe('Progrès › Bilan de la semaine', () => {
  it('base vide : semaine passée affichée, chaque thème « pas assez de données », jamais 0', async () => {
    db.clock.set(NOW);
    mount();
    const card = await region();
    expect(await within(card).findByText(reviewLastWeekTitle('2026-11-09' as LocalDate, '2026-11-15' as LocalDate), { selector: 'h2' })).toBeInTheDocument();
    // PROG-0322 (D-1030) : une ligne « Pas assez de données : <thèmes> », le détail de chaque thème derrière ⓘ.
    expect(within(card).getByText(/^Pas assez de données : séances, records, volume, poids, nutrition/)).toBeInTheDocument();
    await info(tWeeklyReview('insufficientSubject'));
    for (const key of ['insufficientSessions', 'insufficientRecords', 'insufficientVolume', 'insufficientWeight', 'insufficientNutrition'] as const) {
      expect(screen.getByText(tWeeklyReview(key), { exact: false })).toBeInTheDocument();
    }
    expect(within(card).queryByText(/^0 /)).toBeNull();
  });

  it('séances de la semaine passée : phrase avec sa source lisible, record compté ; semaine en cours exclue', async () => {
    await sessionAt('2026-11-03T08:00:00.000Z', 60);
    await sessionAt('2026-11-10T08:00:00.000Z', 70);
    await sessionAt('2026-11-12T08:00:00.000Z', 72.5);
    await sessionAt('2026-11-17T08:00:00.000Z', 80);
    db.clock.set(NOW);
    mount();
    const card = await region();
    expect(await within(card).findByText('2 séances closes')).toBeInTheDocument();
    expect(within(card).getByText(/^4 records : Développé couché à la barre$/)).toBeInTheDocument();
    // PROG-0322 : chaque phrase garde sa source, lisible derrière ⓘ.
    await info(reviewLastWeekTitle('2026-11-09' as LocalDate, '2026-11-15' as LocalDate));
    expect(screen.getByText(/2 séances closes · source : séances closes/)).toBeInTheDocument();
    expect(screen.getByText(/4 records : Développé couché à la barre · source : records des séances closes/)).toBeInTheDocument();
    expect(screen.getByText(/source : séries de travail validées/)).toBeInTheDocument();
  });

  it('BL-125 : base vide, trois thèmes de recommandation sans recommandation (pas assez de données)', async () => {
    db.clock.set(NOW);
    mount();
    const card = await region();
    // PROG-0322 (D-1013) : thème sans recommandation masqué ; aucun thème : une seule ligne.
    expect(await within(card).findByText(tWeeklyReview('recNone'))).toBeInTheDocument();
    expect(within(card).queryByRole('list', { name: tWeeklyReview('recommendationsTitle') })).toBeNull();
    for (const theme of ['recThemeTraining', 'recThemeNutrition', 'recThemeRecovery'] as const) {
      expect(within(card).queryByText(tWeeklyReview('recLine', { theme: tWeeklyReview(theme), text: tWeeklyReview('recNone') }))).toBeNull();
    }
  });

  it('BL-125 : séances de la semaine passée, recommandation d’entraînement avec sa règle ; exportée', async () => {
    await sessionAt('2026-11-10T08:00:00.000Z');
    await sessionAt('2026-11-12T08:00:00.000Z');
    db.clock.set(NOW);
    const share = vi.fn(async () => 'downloaded' as const);
    mount({ share });
    const card = await region();
    const list = await within(card).findByRole('list', { name: tWeeklyReview('recommendationsTitle') });
    const line = within(list).getByText(/^Entraînement : Pectoraux : volume de 2 sur la semaine du bilan, sous la plage de 10 à 20 /);
    const rule = tWeeklyReview('ruleLabel', { rule: tWeeklyReview('ruleSetRange') });
    // PROG-0322 : la règle est dite derrière ⓘ ; l'export garde la ligne complète.
    await info(tWeeklyReview('recommendationsTitle'));
    expect(screen.getAllByText((content) => content.includes(rule)).length).toBeGreaterThan(0);
    await more();
    fireEvent.click(within(card).getByRole('button', { name: tWeeklyReview('export') }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    const [text] = share.mock.calls[0] as unknown as [string, string];
    expect(text).toContain(`### ${tWeeklyReview('recommendationsTitle')}`);
    expect(text).toContain(`- ${line.textContent ?? ''} · ${rule}`);
  });

  it('semaines précédentes : 6 boutons ≥ 44 pt ; en choisir une l’affiche', async () => {
    await sessionAt('2026-11-03T08:00:00.000Z');
    db.clock.set(NOW);
    mount();
    const card = await region();
    await more();
    const list = await within(card).findByRole('list', { name: tWeeklyReview('previousTitle') });
    const buttons = within(list).getAllByRole('button');
    expect(buttons).toHaveLength(6);
    for (const b of buttons) expect(b.className).toContain('ct-review__week');
    fireEvent.click(within(list).getByRole('button', { name: reviewWeekLabel('2026-11-02' as LocalDate, '2026-11-08' as LocalDate) }));
    expect(await within(card).findByText(reviewWeekLabel('2026-11-02' as LocalDate, '2026-11-08' as LocalDate), { selector: 'h2' })).toBeInTheDocument();
    expect(within(card).getByText('1 séance close')).toBeInTheDocument();
  });

  it('début de semaine au dimanche : semaine du 8 au 14', async () => {
    db.clock.set(NOW);
    mount({ firstWeekday: 'sunday' });
    const card = await region();
    expect(await within(card).findByText(reviewLastWeekTitle('2026-11-08' as LocalDate, '2026-11-14' as LocalDate), { selector: 'h2' })).toBeInTheDocument();
  });

  it('« Exporter » : fichier Markdown de la semaine affichée, statut dit', async () => {
    await sessionAt('2026-11-10T08:00:00.000Z');
    db.clock.set(NOW);
    const share = vi.fn(async () => 'downloaded' as const);
    mount({ share });
    const card = await region();
    await within(card).findByText('1 séance close');
    await more();
    fireEvent.click(within(card).getByRole('button', { name: tWeeklyReview('export') }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    const [text, fileName] = share.mock.calls[0] as unknown as [string, string];
    expect(fileName).toBe('spartiate-bilan-2026-11-09.md');
    expect(text).toContain('- 1 séance close · source : séances closes');
    expect(await within(card).findByText(tWeeklyReview('exportDownloaded'))).toBeInTheDocument();
  });

  it('échec de lecture : message et « Réessayer »', async () => {
    db.clock.set(NOW);
    const failing = { ...db.data, repos: { ...db.data.repos, workouts: () => Promise.reject(new Error('lecture')) } };
    render(
      <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: failing as typeof db.data, platform: { runtime: 'web', os: 'other' } })}>
        <WeeklyReview />
      </AppContainerProvider>,
    );
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(tWeeklyReview('loadFailed'))).toBeInTheDocument();
    expect(within(alert).getByRole('button', { name: tWeeklyReview('retry') })).toBeInTheDocument();
  });
});

describe('BILAN-029 : partage du fichier texte (C-6, sans réseau)', () => {
  it('feuille du système si elle accepte le fichier ; annulation ; sinon téléchargement', async () => {
    const share = vi.fn(async () => undefined);
    const download = vi.fn();
    expect(await shareReviewText('# bilan', 'b.md', { nav: { share, canShare: () => true }, download })).toBe('shared');
    expect(download).not.toHaveBeenCalled();
    const abort = vi.fn(async () => Promise.reject(new DOMException('annulé', 'AbortError')));
    expect(await shareReviewText('# bilan', 'b.md', { nav: { share: abort, canShare: () => true }, download })).toBe('cancelled');
    expect(await shareReviewText('# bilan', 'b.md', { nav: {}, download })).toBe('downloaded');
    expect(download).toHaveBeenCalledTimes(1);
    const blob = (download.mock.calls[0] as unknown as [Blob, string])[0];
    expect(blob.type).toBe('text/markdown;charset=utf-8');
    expect(await blob.text()).toBe('# bilan');
  });
});
