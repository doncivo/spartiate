import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { RecoveryDayOutput } from '../../../domain/recovery';
import { createHlcClock } from '../../../domain/hlc';
import { DEFAULT_GENERATION_CONFIG } from '../../../domain/training/config';
import { declareInjury } from '../../../domain/training/injuries';
import { createMesocycleSpec } from '../../../domain/training/mesocycle';
import type { RoutineInput } from '../../../domain/training';
import type { DeviceId, LocalDate } from '../../../domain/types';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, setLeaveGuard, useNavigationStore } from '../../app/navigation';
import { saveInjuries } from '../../settings/injuries/injuriesStore';
import { IMPORT_TROUBLE_SIGNAL } from '../../settings/recoveryImport/trackImport';
import { announceLocalChanges } from '../../sync/remoteChanges';
import { localDayOf } from '../cycle/currentCycle';
import { TodaySessionCard } from '../session/TodaySessionCard';
import { loadMaxEffortProposal, startMaxEffort } from './maxEffortData';

/**
 * MAX-0340 (D-1244, D-1245, D-1249, D-1250) : carte « Séance effort maximal » d'Aujourd'hui pendant la fenêtre (cycle de 4 semaines fini, décharge
 * terminée la veille du 9/11, jour du test 12/11). Proposée, jamais imposée : « Saisir la séance ici » (mise en page PC des tests) lance la séance
 * marquée (rampe puis AMRAP) ; « Ignorer » publie le refus sur le cycle et rend la carte d'avant ; récupération basse : reportée. Valeurs inventées.
 */
const DEVICE = '60000000-0000-4000-8000-000000000341' as DeviceId;
const START = new Date(2026, 10, 12, 9, 0, 0).getTime();
const u = (n: number): string => `3b100000-0000-4000-8000-${String(n + 340).padStart(12, '0')}`;
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Haut / Bas',
  mode: 'programme',
  days: [{ id: u(2), name: 'Haut A', dayOrder: 1, exercises: [{ id: u(3), exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché à la barre', sets: 3, repMin: 6, repMax: 10, rir: null, restSec: 150, position: 0 }] }],
};
const TITLE = 'Séance effort maximal';
const MENU = 'Plus d’actions : Séance effort maximal';
let db: TestDb;
const mountCard = () =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data })}>
      <TodaySessionCard />
    </AppContainerProvider>,
  );

async function finishedCycleWithHistory(): Promise<void> {
  await db.data.transaction(async (r) => (await r.trainingRoutines()).create(ROUTINE));
  // Séance ordinaire close : 1RM courant connu (75 × 8 → 95 kg).
  const r = await db.data.repos.workouts();
  const w = await r.start({ source: 'routine', routineId: u(1), dayId: u(2) });
  for (const s of w.sets) await r.validateSet(s.id, { reps: 8, loadKg: 75 });
  await db.data.transaction(async (repos) => (await repos.workouts()).close(w.id));
  const spec = createMesocycleSpec({ routineId: u(1), startDate: '2026-10-12' as LocalDate, weeks: 4 }, DEFAULT_GENERATION_CONFIG);
  if (spec === null) throw new Error('spec');
  await db.data.transaction(async (repos) => (await repos.mesocycles()).start(spec, { today: localDayOf(db.clock.nowMs()) }));
}
async function seedRecovery(recovery: number | null, over: Partial<RecoveryDayOutput['summary']> = {}): Promise<void> {
  const day = over.day ?? localDayOf(db.clock.nowMs());
  const now = new Date(db.clock.nowMs()).toISOString();
  const output: RecoveryDayOutput = {
    summary: {
      day, level: 'C', recovery, abstainReason: null, quality: 'good',
      exertion: 2, exertionPrevDay: 3, sleepMinutes: null, sleepNeedMinutes: 450, sleepScore: null, bedtimeSigmaMinutes: null, targetZone: null, hrvMs: null, restingHr: null,
      learningNights: 14, contributors: [], explanationKeys: [], computedAt: now, ...over,
    },
    muscles: [],
  };
  await (await db.data.repos.recovery()).saveDay(output);
}

beforeAll(async () => {
  await import('./MaxEffortCard');
  await import('../session/todaySessionPreview');
  // Contenu embarqué (catalogue) chargé une fois : aucun chargement froid dans un test.
  await (await import('../content')).loadTrainingContent();
}, 60_000);
beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, START);
  await finishedCycleWithHistory();
}, 30_000);
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('MAX-0340 : carte « Séance effort maximal »', () => {
  it('fenêtre ouverte : titre, consigne facultative, mouvement testé ; rien ne démarre sans geste ; « Saisir la séance ici » lance la séance marquée', async () => {
    mountCard();
    expect(await screen.findByRole('heading', { name: TITLE }, { timeout: 10_000 })).toBeInTheDocument();
    expect(screen.getByText(/Fin de cycle : séries progressives puis une série au maximum de répétitions par mouvement principal\. Facultatif\./)).toBeInTheDocument();
    expect(screen.getByText('Développé couché à la barre')).toBeInTheDocument();
    expect(await (await db.data.repos.workouts()).getOpen()).toBeNull();
    // Q-229 B (D-1416) : charge du test sur la ligne du mouvement ; 85 % de 95 kg, arrondi vers le bas : 80 kg.
    expect(screen.getByText('Développé couché à la barre').closest('li')).toHaveTextContent('80 kg');
    // Q-229 B : un seul bouton pleine largeur ; les choix secondaires dans le menu ⋯, rien ne disparaît.
    expect(screen.queryByRole('button', { name: 'Ignorer' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Commencer une séance' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: MENU }));
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Commencer une séance', 'Ignorer']);
    fireEvent.click(screen.getByRole('button', { name: 'Saisir la séance ici' }));
    await waitFor(async () => expect((await (await db.data.repos.workouts()).getOpen())?.maxEffort).toBe(true));
    const open = await (await db.data.repos.workouts()).getOpen();
    const work = open?.sets.filter((s) => s.setKind === 'work') ?? [];
    expect(work).toHaveLength(1);
    // 85 % de 95 kg = 80,75 kg, arrondi vers le bas sur la grille de la barre.
    expect(work[0]?.targetLoadKg ?? 0).toBeLessThanOrEqual(80.75);
    expect(work[0]?.targetLoadKg ?? 0).toBeGreaterThan(75);
    expect(open?.sets.some((s) => s.setKind === 'warmup')).toBe(true);
  }, 30_000);

  it('travail non enregistré (UI-6) : la question précède le lancement ; refus : rien n’est écrit ; accord : séance lancée, une seule question', async () => {
    mountCard();
    await screen.findByRole('heading', { name: TITLE });
    const before = useNavigationStore.getState().route;
    const asked: (() => void)[] = [];
    const release = setLeaveGuard((leave) => void asked.push(leave));
    try {
      const launch = screen.getByRole('button', { name: 'Saisir la séance ici' });
      fireEvent.click(launch);
      await waitFor(() => expect(asked).toHaveLength(1));
      // Refus : la question est posée avant toute écriture, rien n'est lancé et le bouton reste utilisable.
      expect(await (await db.data.repos.workouts()).getOpen()).toBeNull();
      expect(useNavigationStore.getState().route).toEqual(before);
      expect(launch).toBeEnabled();
      fireEvent.click(launch);
      await waitFor(() => expect(asked).toHaveLength(2));
      act(() => asked[1]?.());
      await waitFor(() => expect(useNavigationStore.getState().route).toMatchObject({ tab: 'training', screen: 'session' }));
      expect((await (await db.data.repos.workouts()).getOpen())?.maxEffort).toBe(true);
      // Accord donné : la navigation qui suit l'écriture ne redemande rien.
      expect(asked).toHaveLength(2);
    } finally {
      release();
    }
  });

  it('« Commencer une séance » : la question est posée une fois, un refus garde l’écran', async () => {
    mountCard();
    fireEvent.click(await screen.findByRole('button', { name: MENU }));
    const before = useNavigationStore.getState().route;
    const asked: (() => void)[] = [];
    const release = setLeaveGuard((leave) => void asked.push(leave));
    try {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Commencer une séance' }));
      expect(asked).toHaveLength(1);
      expect(useNavigationStore.getState().route).toEqual(before);
    } finally {
      release();
    }
  });

  it('« Ignorer » : refus publié sur le cycle (bloc 0), la carte d\'avant revient', async () => {
    mountCard();
    fireEvent.click(await screen.findByRole('button', { name: MENU }, { timeout: 10_000 }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Ignorer' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: TITLE })).toBeNull());
    expect(await db.driver.select('SELECT max_effort_ignored_block FROM mesocycle')).toEqual([{ max_effort_ignored_block: 0 }]);
    expect(await (await db.data.repos.workouts()).getOpen()).toBeNull();
  }, 30_000);

  it('récupération basse : reportée (ⓘ avec le score et le seuil), aucun bouton de séance effort maximal ni « Alléger »', async () => {
    await seedRecovery(20);
    mountCard();
    expect(await screen.findByText(/Séance effort maximal reportée : récupération basse/, {}, { timeout: 10_000 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Alléger la séance' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Explication : Séance effort maximal reportée/ }));
    expect(await screen.findByText(/Recovery du jour : 20 ; seuil : 33/)).toBeInTheDocument();
  }, 30_000);

  it('Q-228 B (D-1414) : nuit de 5 h 10 au score normal : reportée, durée et seuil dans l’ⓘ', async () => {
    await seedRecovery(60, { sleepMinutes: 310 });
    mountCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Explication : Séance effort maximal reportée : sommeil sous 6 h' }, { timeout: 10_000 }));
    expect(await screen.findByText(/Sommeil de la nuit : 5 h 10 ; seuil : 6 h\. Elle sera reproposée demain\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Saisir la séance ici' })).toBeNull();
  }, 30_000);

  it('Q-228 B (D-1414) : FC de repos 55 pour une base de 50 : reportée, écart et seuil dans l’ⓘ', async () => {
    for (let d = 5; d <= 11; d += 1) await seedRecovery(60, { day: `2026-11-${String(d).padStart(2, '0')}`, sleepMinutes: 450, restingHr: 50 });
    await seedRecovery(60, { sleepMinutes: 450, restingHr: 55 });
    mountCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Explication : Séance effort maximal reportée : FC de repos élevée' }, { timeout: 10_000 }));
    expect(await screen.findByText(/FC de repos : 55 bpm, 10 % au-dessus de ta base \(50 bpm\) ; seuil : 8 %\./)).toBeInTheDocument();
  }, 30_000);

  it('Q-228 bis B (D-1415) : récupération illisible : non proposée, l’app dit pourquoi, « Commencer une séance » reste', async () => {
    await db.driver.execute('DROP TABLE recovery_day');
    mountCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Explication : Séance effort maximal non proposée : récupération illisible' }, { timeout: 10_000 }));
    expect(await screen.findByText(/Ta récupération n’a pas pu être lue/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Saisir la séance ici' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Commencer une séance' })).toBeInTheDocument();
  }, 30_000);

  it.each([
    ['récupération basse', async () => seedRecovery(20), /reportée : récupération basse/],
    ['récupération illisible', async () => void (await db.driver.execute('DROP TABLE recovery_day')), /récupération illisible/],
    [
      'import en échec',
      async () => {
        await seedRecovery(60);
        await db.data.repos.settings.set('recovery.importTrouble', { v: 1, whole: null, files: [{ type: 'sommeil', cause: 'unread', at: '2026-11-12T06:00:00.000Z' }], recomputeAt: null });
      },
      /import Santé en échec/,
    ],
  ])('D-1440 : %s : « Ignorer » reste dans le menu ⋯ et rend la carte d’avant', async (_label, seed, title) => {
    await seed();
    mountCard();
    await screen.findByText(title);
    fireEvent.click(screen.getByRole('button', { name: MENU }));
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Ignorer']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Ignorer' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: TITLE })).toBeNull());
    expect(await db.driver.select('SELECT max_effort_ignored_block FROM mesocycle')).toEqual([{ max_effort_ignored_block: 0 }]);
  });

  it('récupération devenue basse pendant que la carte est ouverte : rien ne démarre, la carte dit la raison', async () => {
    mountCard();
    const launch = await screen.findByRole('button', { name: 'Saisir la séance ici' }, { timeout: 10_000 });
    await seedRecovery(20);
    fireEvent.click(launch);
    expect(await screen.findByText(/Séance effort maximal reportée : récupération basse/, {}, { timeout: 10_000 })).toBeInTheDocument();
    expect(await (await db.data.repos.workouts()).getOpen()).toBeNull();
  }, 30_000);

  it('gêne déclarée sur l’autre appareil : la carte ouverte se relit, le mouvement évité disparaît', async () => {
    mountCard();
    await screen.findByText('Développé couché à la barre', {}, { timeout: 10_000 });
    const before = await (await db.data.repos.injuries()).read();
    const today = localDayOf(db.clock.nowMs());
    const declared = declareInjury(before, { id: u(90), muscleId: null, patterns: ['push-horizontal'], startedOn: today, note: null }, today);
    if (!declared.ok) throw new Error(declared.issue);
    await saveInjuries(db.data.repos, before, declared.value);
    act(() => announceLocalChanges(['injury']));
    await waitFor(() => expect(screen.queryByRole('heading', { name: TITLE })).toBeNull());
  }, 30_000);

  it('import Santé en échec pendant que la carte est ouverte (D-1436) : raison dite ; lu ensuite : proposée', async () => {
    await seedRecovery(60);
    mountCard();
    await screen.findByRole('button', { name: 'Saisir la séance ici' }, { timeout: 10_000 });
    await db.data.repos.settings.set('recovery.importTrouble', { v: 1, whole: null, files: [{ type: 'sommeil', cause: 'unread', at: '2026-11-12T06:00:00.000Z' }], recomputeAt: null });
    act(() => announceLocalChanges([IMPORT_TROUBLE_SIGNAL]));
    fireEvent.click(await screen.findByRole('button', { name: 'Explication : Séance effort maximal non proposée : import Santé en échec' }));
    expect(await screen.findByText(/ta nuit n’a pas pu être vérifiée/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Saisir la séance ici' })).toBeNull();
    await db.data.repos.settings.set('recovery.importTrouble', null);
    act(() => announceLocalChanges([IMPORT_TROUBLE_SIGNAL]));
    expect(await screen.findByRole('button', { name: 'Saisir la séance ici' })).toBeInTheDocument();
  }, 30_000);

  it.each([
    ['sommeil, FC de repos et score lus', {}, 'offer'],
    ['sommeil manquant', { sleepMinutes: null }, 'importFailed'],
    ['FC de repos manquante', { restingHr: null }, 'importFailed'],
    ['score manquant', { recovery: null, abstainReason: 'baseline_incomplete' }, 'importFailed'],
    ['résumé de la veille seulement', { day: '2026-11-11' }, 'importFailed'],
  ] as const)('D-1447 : import en échec, %s', async (_label, over, kind) => {
    await seedRecovery(80, { sleepMinutes: 450, restingHr: 50, ...over });
    await db.data.repos.settings.set('recovery.importTrouble', { v: 1, whole: { cause: 'folder', at: '2026-11-12T12:00:00.000Z' }, files: [], recomputeAt: null });
    const cycle = await (await db.data.repos.mesocycles()).current();
    if (cycle === null) throw new Error('cycle');
    const proposal = await loadMaxEffortProposal(db.data, cycle, localDayOf(db.clock.nowMs()));
    expect(proposal?.kind).toBe(kind);
    expect(await startMaxEffort(db.data, proposal as NonNullable<typeof proposal>, localDayOf(db.clock.nowMs()))).toBe(kind === 'offer' ? 'started' : 'gone');
  });

  it.each([
    ['lancer', 'La séance effort maximal n’a pas pu être lancée. Réessaie.'],
    ['ignorer', 'La séance effort maximal n’a pas pu être ignorée. Réessaie.'],
  ])('échec d’écriture en voulant %s : le texte nomme ce geste', async (gesture, text) => {
    mountCard();
    const launch = await screen.findByRole('button', { name: 'Saisir la séance ici' });
    await db.driver.execute("CREATE TRIGGER essai_panne_w BEFORE INSERT ON workout BEGIN SELECT RAISE(ABORT, 'panne'); END");
    await db.driver.execute("CREATE TRIGGER essai_panne_c BEFORE UPDATE ON mesocycle BEGIN SELECT RAISE(ABORT, 'panne'); END");
    if (gesture === 'lancer') fireEvent.click(launch);
    else {
      fireEvent.click(screen.getByRole('button', { name: MENU }));
      fireEvent.click(screen.getByRole('menuitem', { name: 'Ignorer' }));
    }
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
  });

  it('charge du test changée depuis l’affichage : rien ne démarre, c’est dit, la carte montre la nouvelle charge et se relance', async () => {
    mountCard();
    const launch = await screen.findByRole('button', { name: 'Saisir la séance ici' }, { timeout: 10_000 });
    await db.driver.execute("UPDATE workout_set SET reps = 2 WHERE set_kind = 'work'");
    fireEvent.click(launch);
    expect(await screen.findByText('La séance effort maximal a changé depuis l’affichage : rien n’a été lancé. Tu peux la relancer.')).toBeInTheDocument();
    expect(await (await db.data.repos.workouts()).getOpen()).toBeNull();
    // 75 × 2 : 1RM 80 kg, 85 % = 68 kg, vers le bas 67,5 kg.
    await waitFor(() => expect(screen.getByText('Développé couché à la barre').closest('li')).toHaveTextContent('67,5 kg'));
    fireEvent.click(screen.getByRole('button', { name: 'Saisir la séance ici' }));
    await waitFor(async () => expect((await (await db.data.repos.workouts()).getOpen())?.sets.find((s) => s.setKind === 'work')?.targetLoadKg).toBe(67.5));
  }, 30_000);
});
