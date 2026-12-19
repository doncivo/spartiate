import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tAchievements } from '../../i18n/achievementsText';
import { tTrainingProgress } from '../../i18n/trainingProgressText';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { AchievementsCard } from './AchievementsCard';
import { TrainingProgress } from './TrainingProgress';

/**
 * SUCCES-0340 (D-1251 à D-1257) : bloc « Succès » de Progrès › Entraînement, recalculé depuis l'historique ; garde « rien ne disparaît » des
 * blocs existants. Valeurs SYNTHÉTIQUES : développé couché 60 × 8 (Epley 76 kg), une séance par semaine.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003b1' as DeviceId;
const BENCH = 'Développé couché à la barre';
let db: TestDb;

const mount = (node: ReactNode) =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os: 'other' } })}>
      {node}
    </AppContainerProvider>,
  );

async function benchAt(at: string): Promise<void> {
  db.clock.set(at);
  const r = await db.data.repos.workouts();
  const w = await r.start({ source: 'empty', name: 'Haut' });
  const next = await r.addExercise(w.id, { exerciseId: 'bench-press-barbell', exerciseName: BENCH, sets: 1 });
  await r.validateSet((next.sets[0] as { id: string }).id, { loadKg: 60, reps: 8 });
  await db.data.transaction(async (repos) => (await repos.workouts()).close(w.id));
}

/** FIX-0302b : modules chargés à la demande par la lecture des succès préchauffés avant les attentes (aucun délai allongé). */
beforeAll(async () => {
  await Promise.all([import('../../../content/exercises/exercises.json'), import('../../../content/strength/standards.json'), import('./AchievementsCard'), import('./TrainingProgress')]);
});
beforeEach(async () => {
  db = await openBaseDb(DEVICE, '2026-10-01T08:00:00.000Z');
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('Progrès › Entraînement — Succès', () => {
  it('4 semaines d’affilée, palier de 1RM 70 kg (prochain 80 kg), Strength Score sans profil ; règle derrière ⓘ ; liste complète derrière « › »', async () => {
    for (const at of ['2026-10-27T12:00:00.000Z', '2026-11-03T12:00:00.000Z', '2026-11-10T12:00:00.000Z', '2026-11-17T12:00:00.000Z']) await benchAt(at);
    db.clock.set('2026-11-18T12:00:00.000Z');
    mount(<TrainingProgress afterConstancy={<AchievementsCard />} />);
    const card = await screen.findByRole('region', { name: tAchievements('title') });
    expect(await within(card).findByText('4 semaines · record 4')).toBeInTheDocument();
    expect(within(card).getByText(`17/11/2026 · ${tAchievements('streakNext', { n: 8 })}`)).toBeInTheDocument();
    expect(within(card).getByText(tAchievements('cyclesNone'))).toBeInTheDocument();
    expect(within(card).getByText(BENCH)).toBeInTheDocument();
    expect(within(card).getByText(tAchievements('oneRmLine', { load: '70 kg', date: '27/10/2026', next: '80 kg' }))).toBeInTheDocument();
    expect(within(card).getByText(tAchievements('strengthNone'))).toBeInTheDocument();
    fireEvent.click(within(card).getByRole('button', { name: `Explication : ${tAchievements('title')}` }));
    expect(screen.getByText(tAchievements('info'))).toBeInTheDocument();
    fireEvent.click(within(card).getByRole('button', { name: new RegExp(tAchievements('allTitle', { n: 7 }).replace(/[()]/g, '\\$&')) }));
    expect(within(card).getByText(tAchievements('itemDate', { item: tAchievements('itemOneRm', { name: BENCH, load: '20 kg' }), date: '27/10/2026' }))).toBeInTheDocument();
  });

  it('ligne de constance : série en cours et record (D-1332) ; après une semaine sans séance, la série en cours retombe à 0', async () => {
    for (const at of ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-09', '2026-11-16']) await benchAt(`${at}T12:00:00.000Z`);
    db.clock.set('2026-11-18T12:00:00.000Z');
    mount(<AchievementsCard />);
    const card = await screen.findByRole('region', { name: tAchievements('title') });
    expect(await within(card).findByText('2 semaines · record 4')).toBeInTheDocument();
    expect(within(card).getByText(`26/10/2026 · ${tAchievements('streakNext', { n: 8 })}`)).toBeInTheDocument();
    cleanup();
    db.clock.set('2026-11-30T12:00:00.000Z');
    mount(<AchievementsCard />);
    expect(await within(await screen.findByRole('region', { name: tAchievements('title') })).findByText('0 semaine · record 4')).toBeInTheDocument();
  });

  it('aucune séance : rien d’acquis, premiers paliers dits ; rien ne disparaît (constance, adhérence, volume)', async () => {
    db.clock.set('2026-11-18T12:00:00.000Z');
    mount(<TrainingProgress afterConstancy={<AchievementsCard />} />);
    const card = await screen.findByRole('region', { name: tAchievements('title') });
    expect(await within(card).findByText(tAchievements('streakNone'))).toBeInTheDocument();
    expect(within(card).getByText(tAchievements('streakNext', { n: 4 }))).toBeInTheDocument();
    expect(within(card).getByText(tAchievements('oneRmNone'))).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: /Tous les succès/ })).toBeNull();
    for (const title of ['constancyTitle', 'volumeTitle'] as const) expect(screen.getByRole('region', { name: tTrainingProgress(title) })).toBeInTheDocument();
  });

  it('avec profil (sexe, pesée) : la ligne Strength Score dit le niveau suivant (D-1312)', async () => {
    await (await db.data.repos.profile()).save({ sex: 'male' }, 2026);
    await (await db.data.repos.bodyWeights()).saveManual({ date: '2026-10-20' as never, kg: 80, timezone: 'Europe/Paris' }, '2026-10-20' as never);
    await benchAt('2026-10-27T12:00:00.000Z');
    db.clock.set('2026-11-18T12:00:00.000Z');
    mount(<TrainingProgress afterConstancy={<AchievementsCard />} />);
    const card = await screen.findByRole('region', { name: tAchievements('title') });
    const global = await within(card).findByText(tAchievements('strengthGlobal'));
    const value = global.parentElement?.querySelector('.ct-tprogress__value')?.textContent ?? '';
    // 1RM 76 kg à 80 kg de poids de corps : entre 60 et 80 (seuils homme du développé couché) → Novice.
    expect(value).toBe('Novice le 27/10/2026 · prochain : Intermédiaire');
  });
});
