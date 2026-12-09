import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { vi } from 'vitest';
import { DEFAULT_GENERATION_CONFIG } from '../../../domain/training/config';
import { createMesocycleSpec } from '../../../domain/training/mesocycle';
import type { RoutineInput } from '../../../domain/training';
import type { DeviceId, LocalDate } from '../../../domain/types';
import type { RecoveryDayOutput } from '../../../domain/recovery';
import { localDayOf } from '../cycle/currentCycle';
import { openBaseDb, type TestDb } from '../../../db/repositories/sql/testSetup';
import { createManualClock } from '../../../domain/clock';
import { createHlcClock, createWriteStamper } from '../../../domain/hlc';
import { SYNC_CATALOGUE } from '../../../domain/sync/syncTables';
import { createDataAccess } from '../../../db/repositories/dataAccess';
import { createSqlRepositoriesFor } from '../../../db/repositories/sql';
import { exportSqliteWasmImage, openSqliteWasmDriver } from '../../../../tests/fixtures/db/sqliteWasmKit';
import type { DataAccess } from '../../../db/repositories';
import type { LiveActivity, LiveActivityStartInput } from '../../../platform/liveActivity';
import type { TimerNotifier } from '../../../platform/notifications/timerNotification';
import { tDisclosure } from '../../../i18n/uiDisclosureText';
import { infoPanelOf } from './sessionTestUtils';
import { PC_MEDIA_QUERY } from '../../../ui';
import { createUser } from '../../../ui/testing/user';
import { AppContainerProvider } from '../../app/AppContainerContext';
import { createAppContainer } from '../../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../../app/navigation';
import { writeExcluded } from '../exclusionsStore';
import { readTrainingData } from '../trainingState';
import { TrainingScreen } from '../TrainingScreen';
import { input as progressionInput, session as progressionSession } from '../../../../tests/fixtures/training/progression';
import { prescribe } from '../../../domain/training/prescribe';

/**
 * Banc commun des deux fichiers de la garde (SessionScreen.inventory.test.tsx, SessionScreen.inventory2.test.tsx), répartis pour tenir sous
 * 120 s en un passage (deux travailleurs). Jamais importé par l'app.
 *
 * SEANCE-0323 (D-1012, D-1013, D-1030) : garde DOM « rien ne disparaît » de l'écran de séance plein (blocs seance, depart, proposee,
 * remplacer, resume de docs/refonte/inventaire/entrainement.json). Un rendu par ÉTAT, partagé entre ses sondes : chaque scénario monte
 * l'écran une fois par disposition (iPhone : os ios, mobile ; PC : os other, pc) sur une base SQLite réelle, puis parcourt ses phases
 * (gestes réels : ⓘ, ⋯, ›, saisies) et évalue les sondes de chaque phase. Une sonde vérifie le contrôle réel par son rôle et son nom, ou la
 * valeur réelle À L'INTÉRIEUR de son bloc (région de l'exercice, menu, feuille ⓘ, région du repos…), sur le texte VISIBLE (sous-arbres
 * `hidden` exclus : un exercice replié ne prouve rien). Motifs en « ET », aucune sonde toujours vraie, aucune exception.
 */

const DEVICE = '60000000-0000-4000-8000-0000000003d2' as DeviceId;
const NOW = '2026-11-10T09:00:00.000Z';
const u = (n: number): string => `5e2b0323-0000-4000-8000-${String(n).padStart(12, '0')}`;
const BENCH = 'Développé couché à la barre';
const ROW = 'Rowing à la barre';
const PUSH = 'Pompe lestée';
const CURL = 'Curl aux haltères';
const CURRENT = u(50);

type Layout = 'mobile' | 'pc';
interface InventoryElement {
  readonly id: string;
  readonly plateforme: 'les-deux' | 'iphone' | 'pc';
}
const inventory = JSON.parse(readFileSync(resolve(__dirname, '../../../../docs/refonte/inventaire/entrainement.json'), 'utf8')) as { readonly elements: readonly InventoryElement[] };
const SESSION_BLOCKS = /^entrainement\.(seance|depart|proposee|remplacer|resume)\./;
export const ELEMENTS = inventory.elements.filter((e) => SESSION_BLOCKS.test(e.id));

// --- Textes du catalogue (paramètres remplacés par « n'importe quoi »). ---
const modules = import.meta.glob('../../../i18n/fr*.ts', { eager: true }) as Record<string, Record<string, unknown>>;
function lookup(module: string, path: string): string {
  const mod = modules[`../../../i18n/${module}.ts`];
  for (const value of Object.values(mod ?? {})) {
    if (typeof value !== 'object' || value === null) continue;
    const direct = (value as Record<string, unknown>)[path];
    if (typeof direct === 'string') return direct;
  }
  throw new Error(`clé introuvable : ${module}#${path}`);
}
const SPACES = /[\u00a0\u202f\u2009]/g;
const norm = (text: string): string => text.replace(SPACES, ' ').replace(/\s+/g, ' ').trim();
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tpl = (template: string): RegExp => new RegExp(norm(template).split(/\{\w+\}/).map(escapeRe).join('[^]*?'));
/** Texte exact (sans paramètre) ou motif (avec paramètres) d'une clé `module#chemin` ; `fr.` implicite. */
const K = (key: string): RegExp => {
  const [module, path] = key.split('#') as [string, string];
  return tpl(lookup(`fr.${module}`, path));
};
const S = (key: string): string => norm(lookup(`fr.${key.split('#')[0] ?? ''}`, key.split('#')[1] ?? ''));
const exact = (text: string): RegExp => new RegExp(`^${escapeRe(norm(text))}$`);

// --- Lectures : contrôle par rôle et nom ; valeur sur le texte VISIBLE d'un bloc. ---
type Scope = () => HTMLElement | null;
const body: Scope = () => document.body;
const region = (name: string): Scope => () => screen.queryAllByRole('region', { name: exact(name) })[0] ?? null;
const roleIn = (role: string, name?: string | RegExp): Scope => () => screen.queryAllByRole(role as never, name === undefined ? {} : { name: typeof name === 'string' ? exact(name) : name })[0] ?? null;
function visibleText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
  if (node instanceof HTMLElement && (node.hidden || node.tagName === 'SCRIPT')) return '';
  let out = '';
  node.childNodes.forEach((c) => {
    out += ` ${visibleText(c)}`;
  });
  return out;
}
type Probe = () => boolean | Promise<boolean>;
/** Contrôle réel (rôle, nom) dans le bloc. */
const has =
  (role: string, name?: RegExp | string, scope: Scope = body, opts: { readonly expanded?: boolean; readonly pressed?: boolean } = {}): Probe =>
  () => {
    const root = scope();
    if (root === null) return false;
    return within(root).queryAllByRole(role as never, { ...(name === undefined ? {} : { name: typeof name === 'string' ? exact(name) : name }), ...opts }).length > 0;
  };
/** Valeurs visibles dans le bloc (toutes, « ET »). */
const text =
  (scope: Scope, ...patterns: (RegExp | string)[]): Probe =>
  () => {
    const root = scope();
    if (root === null) return false;
    const t = norm(visibleText(root));
    return patterns.every((p) => (typeof p === 'string' ? t.includes(norm(p)) : p.test(t)));
  };
/**
 * Région d'annonce (`status`, `alert`) : leur nom ne vient pas du contenu (ARIA) ; la sonde exige un élément de CE rôle, dans le bloc, dont le
 * texte visible porte la valeur (sans motif : un élément du rôle, non vide).
 */
const live =
  (role: 'status' | 'alert', pattern?: RegExp | string, scope: Scope = body): Probe =>
  () => {
    const root = scope();
    if (root === null) return false;
    return within(root)
      .queryAllByRole(role)
      .some((n) => {
        const t = norm(visibleText(n));
        return pattern === undefined ? t !== '' : typeof pattern === 'string' ? t.includes(norm(pattern)) : pattern.test(t);
      });
  };
/** Plafonds des attentes sur signal, inscrits par chaque fichier de garde (waitCeilings) : `timeout` d'une sonde, `ready` de l'écran au montage. */
export interface Ceilings {
  readonly timeout: number;
  readonly ready: number;
}
/** Plafonds du fichier de garde en cours (posés par `runScenario`). */
let ceilings: Ceilings = { timeout: 0, ready: 0 };
/** Sonde attendue sous le plafond du fichier de garde (lecture asynchrone), sans jamais réussir par défaut. */
const eventually =
  (probe: Probe): Probe =>
  async () => {
    try {
      await waitFor(
        async () => {
          if (!(await probe())) throw new Error('absent');
        },
        { timeout: ceilings.timeout },
      );
      return true;
    } catch {
      return false;
    }
  };
const and =
  (...probes: Probe[]): Probe =>
  async () => {
    for (const p of probes) if (!(await p())) return false;
    return true;
  };

// --- Données synthétiques. ---
const line = (id: number, exerciseId: string, exerciseName: string, sets: number, repMin: number, repMax: number, restSec: number, rir: number | null = null) => ({ id: u(id), exerciseId, exerciseName, sets, repMin, repMax, rir, restSec, position: id % 10 });
const ROUTINE: RoutineInput = {
  id: u(1),
  name: 'Programme quatre jours',
  mode: 'programme',
  days: [
    {
      id: u(10),
      name: 'Lundi — Poussée',
      dayOrder: 1,
      exercises: [line(20, 'bench-press-barbell', BENCH, 3, 6, 10, 120, 2), line(21, 'row-barbell', ROW, 2, 8, 12, 90), line(22, 'push-up-weighted', PUSH, 2, 8, 12, 90), line(23, 'curl-dumbbell', CURL, 2, 10, 12, 60)],
    },
    { id: u(11), name: 'Mardi — Tirage', dayOrder: 2, exercises: [line(30, 'row-barbell', ROW, 3, 8, 12, 90), line(31, 'zz-exercice-disparu', 'Exercice disparu', 2, 8, 10, 90)] },
    { id: u(12), name: 'Jeudi — Disparu', dayOrder: 3, exercises: [line(40, 'zz-exercice-disparu', 'Exercice disparu', 2, 8, 10, 90)] },
  ] as RoutineInput['days'],
};
let db: TestDb;
const at = (iso: string): void => db.clock.set(Date.parse(iso));
const seeds = {
  routine: async () => db.data.transaction(async (r) => void (await (await r.trainingRoutines()).create(ROUTINE))),
  /** Séance close de développé couché, une série par valeur de `reps`, `days` jours avant NOW. */
  past: async (id: number, loadKg: number, reps: readonly number[], days: number) => {
    at(new Date(Date.parse(NOW) - days * 86_400_000).toISOString());
    const r = await db.data.repos.workouts();
    await r.start({ source: 'empty', id: u(id), name: 'Haut A' });
    const w = await r.addExercise(u(id), { exerciseId: 'bench-press-barbell', exerciseName: BENCH, sets: reps.length, targetRepsMin: 6, targetRepsMax: 10 });
    for (const [i, s] of w.sets.entries()) await r.validateSet(s.id, { reps: reps[i] ?? 0, loadKg });
    await db.data.transaction(async (repos) => (await repos.workouts()).close(u(id)));
    at(NOW);
  },
  /** Séance ouverte du jour « Lundi — Poussée », première série du développé couché validée (100 kg × 8, RIR 2). */
  open: async (validateFirst = true) => {
    at(new Date(Date.parse(NOW) - 20 * 60_000).toISOString());
    const r = await db.data.repos.workouts();
    const w = await r.start({ source: 'routine', routineId: u(1), dayId: u(10), id: CURRENT } );
    const first = w.sets.find((s) => s.exerciseId === 'bench-press-barbell');
    if (validateFirst && first) await r.validateSet(first.id, { reps: 8, loadKg: 100, rir: 2 });
    at(NOW);
  },
  cycle: async (startDate: string) => {
    const spec = createMesocycleSpec({ routineId: u(1), startDate: startDate as LocalDate, weeks: 5 }, DEFAULT_GENERATION_CONFIG);
    if (spec === null) throw new Error('spec');
    await db.data.transaction(async (r) => void (await (await r.mesocycles()).start(spec, { today: startDate as LocalDate })));
  },
  recovery: async (recovery: number, muscles: readonly { readonly muscleId: string; readonly percent: number }[]) => {
    const day = localDayOf(db.clock.nowMs());
    const output: RecoveryDayOutput = {
      summary: {
        day, level: 'C', recovery, abstainReason: null, quality: 'good', exertion: 2, exertionPrevDay: 3, sleepMinutes: null, sleepNeedMinutes: 450, sleepScore: null, bedtimeSigmaMinutes: null,
        targetZone: null, hrvMs: null, restingHr: null, learningNights: 14, contributors: [], explanationKeys: [], computedAt: NOW,
      },
      muscles: muscles.map((m) => ({ day, muscleId: m.muscleId, group: 'Torse', percent: m.percent, hours: 72, lastWorkedAt: NOW, readyAt: NOW })),
    } as RecoveryDayOutput;
    await (await db.data.repos.recovery()).saveDay(output);
  },
  injury: async () =>
    (await db.data.repos.injuries()).save({ id: u(80), muscleId: null, patterns: ['push-horizontal'], startedOn: '2026-11-01' as LocalDate, note: null, status: 'active', healedOn: null, checkins: [] }),
  /** Deux séances du développé couché avec décisions tracées : la proposition offre de revenir à la prescription passée. */
  revert: async () => {
    const base = prescribe(progressionInput({ history: [progressionSession(3, 60, [10, 10, 10])] }));
    const r = await db.data.repos.workouts();
    for (const [i, loadKg] of [60, 62.5].entries()) {
      at(new Date(Date.parse('2026-11-01T17:00:00.000Z') + i * 3 * 86_400_000).toISOString());
      await r.start({ source: 'empty', id: u(70 + i), name: 'A' });
      const w = await r.addExercise(u(70 + i), { exerciseId: 'bench-press-barbell', exerciseName: BENCH, sets: 3, targetRepsMin: 8, targetRepsMax: 10 });
      await (await db.data.repos.progression()).recordDecision({ exerciseId: 'bench-press-barbell', workoutId: u(70 + i), prescription: base, accepted: false, chosenLoadKg: loadKg, chosenReps: [10, 10, 10] });
      for (const set of w.sets) await r.validateSet(set.id, { reps: 10, loadKg });
      await db.data.transaction(async (repos) => (await repos.workouts()).close(u(70 + i)));
    }
    at(NOW);
  },
  /** Séance ouverte entièrement faite (records battus), un exercice ajouté (écart à la routine), une décision tracée (écart à la proposition). */
  finished: async () => {
    const r = await db.data.repos.workouts();
    at(new Date(Date.parse(NOW) - 50 * 60_000).toISOString());
    await r.start({ source: 'routine', routineId: u(1), dayId: u(10), id: CURRENT });
    const all = await r.addExercise(CURRENT, { exerciseId: 'curl-barbell', exerciseName: 'Curl à la barre', sets: 1, targetRepsMin: 10, targetRepsMax: 12 });
    const base = prescribe(progressionInput({ history: [progressionSession(3, 100, [10, 10, 10])] }));
    await (await db.data.repos.progression()).recordDecision({ exerciseId: 'bench-press-barbell', workoutId: CURRENT, prescription: base, accepted: true, chosenLoadKg: 102.5, chosenReps: [10, 10, 10] });
    // Développé couché à 105 kg × 10 (record), les autres à 20 kg × 10.
    for (const s of all.sets) await r.validateSet(s.id, { reps: 10, loadKg: s.exerciseId === 'bench-press-barbell' ? 105 : 20 });
    at(NOW);
  },
};

// --- Pannes commutables : la base reste saine pour le montage, la panne s'allume au geste voulu. ---
type FaultKind = 'transaction' | 'workouts.getOpen' | 'workouts.getOpen.hang' | 'mesocycles.hang' | 'progression' | 'progression.hang' | 'recovery' | 'injuries' | 'settings.set';
const faults = new Set<FaultKind>();
const boom = (): Promise<never> => Promise.reject(new Error('panne simulée'));
const hang = (): Promise<never> => new Promise<never>(() => undefined);
function faulty(data: DataAccess): DataAccess {
  const wrapRepo = (name: string, value: () => Promise<Record<string, unknown>>) => async () => {
    if (faults.has(`${name}.hang` as FaultKind)) return hang();
    if (faults.has(name as FaultKind)) return boom();
    const repo = await value();
    return new Proxy(repo, {
      get: (t, k) => {
        if (name === 'workouts' && k === 'getOpen') {
          if (faults.has('workouts.getOpen.hang')) return hang;
          if (faults.has('workouts.getOpen')) return boom;
        }
        const v = t[k as string];
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
      },
    });
  };
  const repos = new Proxy(data.repos, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver) as unknown;
      if (key === 'settings') {
        const settings = value as DataAccess['repos']['settings'];
        return { ...settings, get: settings.get.bind(settings), set: (...a: Parameters<typeof settings.set>) => (faults.has('settings.set') ? boom() : settings.set(...a)) };
      }
      if (typeof value !== 'function') return value;
      return wrapRepo(String(key), (value as () => Promise<Record<string, unknown>>).bind(target));
    },
  });
  return { ...data, repos, transaction: (work: never) => (faults.has('transaction') ? boom() : data.transaction(work)) } as DataAccess;
}

// --- Plateforme du minuteur (iPhone) : Live Activity relevée. ---
const liveStarts: LiveActivityStartInput[] = [];
const notifier: TimerNotifier = { permission: async () => 'granted', requestPermission: async () => 'granted', isPending: async () => false, schedule: async () => true, cancel: async () => undefined };
const liveActivity: LiveActivity = {
  isAvailable: async () => ({ available: true }),
  start: async (input) => (liveStarts.push(input), { started: true }),
  end: async () => ({ ended: true, count: 1 }),
};

function viewport(layout: Layout): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: (query === PC_MEDIA_QUERY && layout === 'pc') || false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}
function mount(layout: Layout, data: DataAccess): void {
  act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: 'session' } as Route));
  const os = layout === 'mobile' ? 'ios' : 'other';
  const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data, platform: { runtime: 'web', os } });
  render(
    <AppContainerProvider container={container}>
      <TrainingScreen session={{ os, notifier, liveActivity }} />
    </AppContainerProvider>,
  );
}

// --- Gestes. ---
type User = ReturnType<typeof createUser>;
type Step = (user: User) => Promise<void>;
const click =
  (role: string, name: string | RegExp, scope: Scope = body): Step =>
  async (user) => {
    let el: HTMLElement | undefined;
    await waitFor(() => {
      const root = scope();
      el = root === null ? undefined : within(root).queryAllByRole(role as never, { name: typeof name === 'string' ? exact(name) : name })[0];
      if (el === undefined) throw new Error(`${role} « ${String(name)} » introuvable`);
    });
    await user.click(el as HTMLElement);
  };
const button = (name: string | RegExp, scope?: Scope): Step => click('button', name, scope);
const typeIn =
  (label: string | RegExp, value: string, scope: Scope): Step =>
  async () => {
    const root = scope();
    if (root === null) throw new Error('bloc absent');
    fireEvent.change(within(root).getAllByLabelText(label)[0] as HTMLElement, { target: { value } });
  };
const escape: Step = async (user) => user.keyboard('{Escape}');
const wait =
  (probe: Probe): Step =>
  async () => {
    // Même plafond que les sondes (\`ceilings.timeout\`) : une étape \`wait\` attend le même signal qu'une sonde \`eventually\`, elle suit donc le même plafond inscrit.
    await waitFor(
      async () => {
        if (!(await probe())) throw new Error('attente');
      },
      { timeout: ceilings.timeout },
    );
  };
/** ⓘ du bloc : ouvert, le texte lu DANS l'explication (bulle PC ou feuille iPhone), refermé. */
const info = (scope: Scope, subject: string, ...patterns: (RegExp | string)[]): Probe => infoWithout(scope, subject, patterns, []);
/** ⓘ lu dans la bulle liée au bouton cliqué (`aria-controls`, PC) ou la feuille nommée par le sujet (iPhone) : `patterns` présents, `absent` absents. */
const infoWithout =
  (scope: Scope, subject: string, patterns: readonly (RegExp | string)[], absent: readonly (RegExp | string)[]): Probe =>
  async () => {
    const root = scope();
    const trigger = root === null ? undefined : within(root).queryAllByRole('button', { name: tDisclosure('infoLabel', { subject }) })[0];
    if (trigger === undefined) return false;
    fireEvent.click(trigger);
    const panel = infoPanelOf(trigger) ?? screen.queryAllByRole('dialog', { name: tDisclosure('infoLabel', { subject }) })[0] ?? null;
    const ok = panel !== null && text(() => panel, ...patterns)() && !absent.some((p) => text(() => panel, p)());
    const close = panel === null ? undefined : within(panel).queryAllByRole('button', { name: tDisclosure('close') })[0];
    if (close) fireEvent.click(close);
    return ok;
  };
/** Glissement d'un doigt sous le seuil de suppression : la série suit le doigt (gestionnaire réel attaché), puis l'annulation la remet en place. */
const swipeMoves =
  (scope: Scope): Probe =>
  () => {
    const row = scope();
    if (row === null) return false;
    const finger = (type: 'pointerDown' | 'pointerMove' | 'pointerCancel', x: number): void =>
      void fireEvent[type](row, { pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, clientX: x, clientY: 50 });
    finger('pointerDown', 300);
    finger('pointerMove', 280);
    finger('pointerMove', 240);
    const moved = /translateX\(-\d/.test(row.style.transform) && row.classList.contains('ct-session__set--swiping');
    finger('pointerCancel', 240);
    return moved && row.style.transform === '' && scope() === row;
  };
const menuButton = (exercise: string) => tDisclosure('moreActionsLabel', { subject: exercise });
const openMenu = (exercise: string): Step => button(menuButton(exercise), region(exercise));
const menuItem = (label: string): Step => click('menuitem', label);
const menu: Scope = () => screen.queryAllByRole('menu')[0] ?? null;
/** Ouvre le bloc d'un exercice replié (bouton du nom). */
const openExercise =
  (name: string): Step =>
  async (user) => {
    const toggle = within(region(name)() as HTMLElement).getByRole('button', { name: exact(name) });
    if (toggle.getAttribute('aria-expanded') !== 'true') await user.click(toggle);
  };
const proposal = (exercise = BENCH): Scope => () => {
  const r = region(exercise)();
  return r === null ? null : (within(r).queryAllByRole('group', { name: 'Proposition' })[0] ?? null);
};
const set = (exercise: string, n: number): Scope => () => {
  const r = region(exercise)();
  return r === null ? null : (within(r).queryAllByRole('group', { name: `Série ${n}` })[0] ?? null);
};
const advance =
  (ms: number): Step =>
  async () => {
    db.clock.advance(ms);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
  };

// --- Scénarios : un rendu par disposition ; phases = gestes puis sondes (clé : id de l'inventaire sans « entrainement. »). ---
interface Phase {
  readonly steps?: readonly Step[];
  readonly layouts?: readonly Layout[];
  readonly probes: Readonly<Record<string, Probe>>;
}
interface Scenario {
  readonly seed?: () => Promise<void>;
  /** Pannes allumées dès le montage. */
  readonly faults?: readonly FaultKind[];
  /** Écran attendu au montage. */
  readonly ready: Probe;
  /** Montage direct d'un bloc (état inatteignable par l'écran : garde défensive). */
  readonly direct?: (layout: Layout, data: DataAccess) => Promise<void>;
  readonly phases: readonly Phase[];
}
const STARTED = has('heading', 'Lundi — Poussée');
const START = has('heading', S('training#sessionStartTitle'));
const fault =
  (...kinds: FaultKind[]): Step =>
  async () => {
    for (const k of kinds) faults.add(k);
  };
const heal: Step = async () => faults.clear();
const repos = region(S('training#restEyebrow'));
const head: Scope = () => document.querySelector<HTMLElement>('.ct-session__head');
const picker = region(S('training#sessionPickerTitle'));
const generated: Scope = () => document.querySelector<HTMLElement>('.ct-generated');
const summary = region(S('training#summaryRegion'));
const recovery = region(S('trainingRecovery#splitTitle'));
const strip = roleIn('list', S('trainingSession#stripLabel'));
const replaceRegion = region(`Remplacer « ${BENCH} »`);

export const SC: Record<string, Scenario> = {
  /** Aucune routine, aucune séance : départ vide, puis séance vide (aucun exercice, Terminer refusé, sélecteur). */
  start: {
    ready: START,
    phases: [
      {
        steps: [wait(has('heading', S('training#sessionCopy')))],
        probes: {
          'seance.coquille.surtitre': has('heading', S('training#sessionEyebrow')),
          'seance.coquille.retour': has('button', S('training#sessionBack')),
          'depart.entete.titre': has('heading', S('training#sessionStartTitle')),
          'depart.vide.bouton': has('button', S('training#sessionEmpty')),
          'depart.vide.aide': text(body, S('training#sessionEmptyHint')),
          'depart.routine.titre': has('heading', S('training#sessionFromRoutine')),
          'depart.routine.vide': text(body, S('training#sessionNoRoutine')),
          'depart.copie.titre': has('heading', S('training#sessionCopy')),
          'depart.copie.vide': text(body, S('training#sessionNoHistory')),
        },
      },
      {
        steps: [button(S('training#sessionEmpty')), wait(has('heading', S('training#sessionFree')))],
        probes: {
          'seance.entete.nom': has('heading', S('training#sessionFree')),
          'seance.etats.aucun-exercice': text(body, S('training#sessionNoExercise')),
        },
      },
      {
        steps: [button(S('training#sessionFinish'))],
        probes: { 'seance.erreurs.finir-sans-serie': live('alert', K('training#sessionFinishNone')) },
      },
      {
        steps: [button(S('training#sessionAddExercise')), wait(() => picker() !== null)],
        probes: {
          'seance.selecteur.region': has('region', S('training#sessionPickerTitle')),
          'seance.selecteur.annuler': has('button', S('training#cancel'), picker),
          'seance.selecteur.aide': info(picker, S('training#sessionPickerTitle'), S('training#pickerHint')),
          'seance.selecteur.liste': async () => (picker() === null ? false : within(picker() as HTMLElement).queryAllByRole('button', { name: new RegExp(BENCH) }).length > 0),
        },
      },
    ],
  },
  /** Routine (3 jours garnis), séance close passée, cycle suivi : départ, puis séance proposée (jours, réglages, aperçu, omis, vide, problèmes). */
  startFull: {
    seed: async () => (await seeds.routine(), await seeds.past(60, 100, [10, 10, 10], 3), await seeds.cycle('2026-11-09')),
    ready: START,
    phases: [
      {
        steps: [wait(has('button', /^Démarrer « Lundi — Poussée »/))],
        probes: {
          'depart.routine.jour': has('button', /^Démarrer « Lundi — Poussée »/),
          'depart.routine.proposer': has('button', S('training#sessionPropose')),
          'depart.routine.proposer-aide': text(body, S('training#sessionProposeHint')),
          'depart.copie.aide': text(body, S('training#sessionCopyHint')),
          'depart.copie.ligne': has('button', /^Copier « Haut A »/),
        },
      },
      {
        steps: [button(S('training#sessionPropose')), wait(has('heading', S('trainingGeneration#title')))],
        probes: {
          'proposee.entete.titre': has('heading', S('trainingGeneration#title')),
          'proposee.entete.fermer': has('button', S('trainingGeneration#close'), generated),
          'proposee.reglages.jour': has('radiogroup', S('trainingGeneration#dayLabel'), generated),
          'proposee.reglages.cycle': text(generated, K('trainingGeneration#cycleWork')),
          'proposee.reglages.mode': has('radiogroup', S('trainingGeneration#modeLabel'), generated),
          'proposee.reglages.mode-aide': text(generated, S('trainingGeneration#modeHintGuide')),
          'proposee.reglages.split': has('radiogroup', S('trainingGeneration#splitLabel'), generated),
          'proposee.reglages.variete': has('radiogroup', S('trainingGeneration#varietyLabel'), generated),
          'proposee.reglages.style': has('radiogroup', S('trainingGeneration#styleLabel'), generated),
          'proposee.reglages.budget': has('radiogroup', S('trainingGeneration#budgetLabel'), generated),
          'proposee.reglages.priorite': has('group', S('trainingGeneration#priorityLabel'), generated),
          'proposee.reglages.douleur': has('group', S('trainingGeneration#painLabel'), generated),
          'proposee.apercu.liste': and(has('list', S('trainingGeneration#listLabel'), generated), text(roleIn('list', S('trainingGeneration#listLabel')), BENCH)),
          'proposee.apercu.duree': text(generated, K('trainingGeneration#duration')),
          'proposee.apercu.recuperation': has('region', S('trainingRecovery#splitTitle'), generated),
          'proposee.apercu.commencer': has('button', S('trainingGeneration#start'), generated),
          'proposee.apercu.commencer-aide': text(generated, S('trainingGeneration#startHint')),
        },
      },
      {
        steps: [click('radio', 'Mardi — Tirage', generated)],
        probes: { 'proposee.apercu.omis': and(has('list', S('trainingGeneration#omittedLabel'), generated), text(roleIn('list', S('trainingGeneration#omittedLabel')), 'Exercice disparu')) },
      },
      { steps: [click('radio', 'Jeudi — Disparu', generated)], probes: { 'proposee.apercu.vide': text(generated, S('trainingGeneration#empty')) } },
      {
        steps: [click('radio', 'Lundi — Poussée', generated), click('radio', S('trainingGeneration#splitPpl'), generated)],
        probes: { 'proposee.apercu.problemes': live('alert', K('trainingGeneration#issueSplitDays'), roleIn('list', S('trainingGeneration#listLabel'))) },
      },
      {
        steps: [click('radio', S('trainingGeneration#splitCustom'), generated)],
        probes: { 'proposee.reglages.groupes': has('group', S('trainingGeneration#customGroupsLabel'), generated) },
      },
    ],
  },
  /** Lecture du cycle suspendue : la proposition attend. */
  proposeLoading: {
    seed: seeds.routine,
    ready: START,
    phases: [{ steps: [fault('mesocycles.hang'), button(S('training#sessionPropose'))], probes: { 'proposee.entete.chargement': live('status', S('trainingGeneration#loading')) } }],
  },
  /** Écritures en panne : départ vide refusé, proposition non créée. */
  startFails: {
    seed: seeds.routine,
    ready: START,
    phases: [
      { steps: [fault('transaction'), button(S('training#sessionEmpty'))], probes: { 'depart.entete.erreur': live('alert', S('training#sessionStartError')) } },
      {
        steps: [button(S('training#sessionPropose')), button(S('trainingGeneration#start'), generated)],
        probes: { 'proposee.apercu.erreur': live('alert', S('trainingGeneration#startError'), generated) },
      },
    ],
  },
  loadError: {
    faults: ['workouts.getOpen'],
    ready: live('alert'),
    phases: [{ probes: { 'seance.coquille.etats': and(live('alert'), text(roleIn('alert'), S('training#loadError'))) } }],
  },
  loading: {
    faults: ['workouts.getOpen.hang'],
    ready: has('heading', S('training#sessionEyebrow')),
    phases: [{ probes: { 'seance.coquille.etats-lecture': live('status', S('training#loading')) } }],
  },
  /** Aucune routine : la proposition le dit (bloc monté seul, l'écran de départ ne propose rien sans jour garni). */
  noRoutine: {
    ready: has('heading', S('trainingGeneration#title')),
    direct: async (layout, data) => {
      const { GeneratedSession } = await import('./GeneratedSession');
      const training = await readTrainingData(data);
      const os = layout === 'mobile' ? 'ios' : 'other';
      render(
        <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data, platform: { runtime: 'web', os } })}>
          <GeneratedSession access={data} data={training} routines={[]} onStarted={() => undefined} onClose={() => undefined} />
        </AppContainerProvider>,
      );
    },
    phases: [{ probes: { 'proposee.entete.sans-routine': text(generated, S('trainingGeneration#noRoutine')) } }],
  },
  /** Séance de routine ouverte, première série faite : en-tête, exercices, séries, proposition, menus, repos, pause, pannes. */
  active: {
    seed: async () => (await seeds.routine(), await seeds.past(60, 100, [10, 10, 10], 3), await seeds.open()),
    ready: STARTED,
    phases: [
      {
        steps: [wait(has('button', S('progression#accept'), proposal()))],
        probes: {
          'seance.entete.nom': has('heading', 'Lundi — Poussée'),
          'seance.entete.chrono': and(has('timer', S('training#sessionElapsed'), head), text(head, /20:\d\d/)),
          'seance.entete.compteur': text(head, '1 / 9 séries validées'),
          'seance.entete.position': text(head, 'Exercice 1 sur 4'),
          'seance.entete.pause': has('button', S('trainingSession#pause'), head),
          'seance.entete.repos-defaut': has('combobox', S('training#restDefault'), head),
          'seance.entete.repos-exercice': has('option', S('training#restDefaultExercise'), roleIn('combobox', S('training#restDefault'))),
          'seance.entete.repos-choix': async () => within(roleIn('combobox', S('training#restDefault'))() as HTMLElement).queryAllByRole('option').length >= 4,
          'seance.forme.groupe': has('group', S('trainingSession#fatigueLabel')),
          'seance.forme.frais': has('button', S('trainingSession#fatigueFresh'), roleIn('group', S('trainingSession#fatigueLabel'))),
          'seance.forme.normal': has('button', S('trainingSession#fatigueNormal'), roleIn('group', S('trainingSession#fatigueLabel'))),
          'seance.forme.fatigue': has('button', S('trainingSession#fatigueTired'), roleIn('group', S('trainingSession#fatigueLabel'))),
          'seance.ordre.vignettes': and(has('list', S('trainingSession#stripLabel')), text(strip, BENCH, ROW, PUSH, CURL)),
          'seance.ordre.glisser': async () => (strip()?.querySelectorAll('button[data-unit-index]').length ?? 0) === 4,
          'seance.exercice.nom': and(has('region', BENCH), has('heading', BENCH, region(BENCH))),
          'seance.exercice.meta': and(text(region(BENCH), '3 séries · repos 2 min'), text(region(ROW), '2 séries · repos 1 min 30')),
          'seance.exercice.repli': and(has('button', BENCH, region(BENCH), { expanded: true }), has('button', ROW, region(ROW), { expanded: false }), has('button', CURL, region(CURL), { expanded: false })),
          'seance.media.photo': has('img', `Illustration : ${BENCH}`, region(BENCH)),
          'seance.media.licence': text(region(BENCH), /CC BY-SA 4\.0/),
          'seance.notes.replie': text(region(BENCH), S('trainingSession#notes')),
          'seance.proposition.titre': has('group', 'Proposition', region(BENCH)),
          'seance.proposition.valeur': text(proposal(), /102,5 kg × \d+ · \d+ · \d+/),
          'seance.proposition.ok': has('button', S('progression#accept'), proposal()),
          'seance.proposition.modifier': has('button', S('progression#modify'), proposal()),
          'seance.proposition.refuser': has('button', S('progression#refuse'), proposal()),
          'seance.proposition.deload': has('button', S('progression#deloadToggle'), proposal()),
          'seance.ressenti.groupe': has('group', S('progression#difficultyTitle'), region(BENCH)),
          'seance.ressenti.facile': has('button', S('progression#easy'), roleIn('group', S('progression#difficultyTitle'))),
          'seance.ressenti.juste': has('button', S('progression#ok'), roleIn('group', S('progression#difficultyTitle'))),
          'seance.ressenti.dur': has('button', S('progression#hard'), roleIn('group', S('progression#difficultyTitle'))),
          'seance.ressenti.etat': live('status', S('progression#difficultyNone'), region(BENCH)),
          'seance.serie.groupe': and(has('group', 'Série 1', region(BENCH)), has('group', 'Série 3', region(BENCH))),
          'seance.serie.en-cours': text(set(BENCH, 2), S('training#sessionCurrentSet')),
          'seance.serie.numero': and(text(set(BENCH, 1), /^1 /), text(set(BENCH, 3), /^3 /)),
          'seance.serie.cible': text(set(BENCH, 3), 'Cible : 6 à 10 répétitions'),
          'seance.serie.etat': text(set(BENCH, 1), S('training#sessionDone')),
          'seance.serie.faite-valeur': text(set(BENCH, 1), '100 kg × 8'),
          'seance.serie.faite-rir': text(set(BENCH, 1), 'RIR 2'),
          'seance.serie.devalider': has('button', S('training#sessionUnvalidate'), set(BENCH, 1)),
          'seance.serie.kg': has('textbox', S('training#sessionLoad'), set(BENCH, 2)),
          'seance.serie.kg-moins': has('button', S('training#sessionLoadDown'), set(BENCH, 2)),
          'seance.serie.kg-plus': has('button', S('training#sessionLoadUp'), set(BENCH, 2)),
          'seance.serie.reps': has('textbox', S('training#sessionReps'), set(BENCH, 2)),
          'seance.serie.reps-moins': has('button', S('training#sessionRepsDown'), set(BENCH, 2)),
          'seance.serie.reps-plus': has('button', S('training#sessionRepsUp'), set(BENCH, 2)),
          'seance.serie.rir': has('textbox', S('training#sessionRir'), set(BENCH, 2)),
          'seance.serie.valider': has('button', S('training#sessionValidate'), set(BENCH, 2)),
          'seance.serie.type': has('combobox', S('training#sessionSetKind'), set(BENCH, 2)),
          'seance.serie.type-normale': has('option', S('training#kindWork'), roleIn('combobox', S('training#sessionSetKind'))),
          'seance.serie.type-echec': has('option', S('trainingSession#kindFailure'), roleIn('combobox', S('training#sessionSetKind'))),
          'seance.serie.type-echauffement': has('option', S('training#kindWarmup'), roleIn('combobox', S('training#sessionSetKind'))),
          'seance.serie.type-degressive': has('option', S('training#kindDrop'), roleIn('combobox', S('training#sessionSetKind'))),
          'seance.serie.type-partielle': has('option', S('training#kindPartial'), roleIn('combobox', S('training#sessionSetKind'))),
          'seance.serie.supprimer': has('button', S('training#sessionRemoveSet'), set(BENCH, 2)),
          'seance.bas.ajouter-exercice': has('button', S('training#sessionAddExercise')),
          'seance.bas.circuit': has('button', S('training#sessionGroup')),
          'seance.bas.abandonner': has('button', S('training#sessionAbandon')),
          'seance.bas.terminer': has('button', S('training#sessionFinish')),
        },
      },
      {
        steps: [async () => void fireEvent.error(within(region(BENCH)() as HTMLElement).getByRole('img', { name: `Illustration : ${BENCH}` }))],
        probes: { 'seance.media.indisponible': eventually(text(region(BENCH), S('trainingMedia#mediaUnavailable'))) },
      },
      { layouts: ['mobile'], probes: { 'seance.ordre.appui-long': async () => document.querySelector('[data-gestures="on"]') !== null && region(BENCH)()?.querySelector('[data-reorder-handle]') !== null } },
      { layouts: ['mobile'], probes: { 'seance.serie.glisser': swipeMoves(set(BENCH, 2)) } },
      {
        probes: {
          'seance.entete.repos-aide': info(head, S('training#restDefault'), S('training#restDefaultHint')),
          'seance.forme.aide': info(body, S('trainingSession#fatigueLabel'), S('trainingSession#fatigueHint')),
          'seance.proposition.raison': info(proposal(), 'Proposition', '+2,5 kg : 3 × 10 atteint la dernière fois.'),
          'seance.proposition.confiance': info(proposal(), 'Proposition', K('progression#confidence')),
          'seance.proposition.accord': info(proposal(), 'Proposition', S('progression#decisionHint')),
          'seance.serie.type-aide': info(region(BENCH), S('training#sessionSetKind'), S('training#sessionKindHelp')),
          'seance.ressenti.aide': info(region(BENCH), S('progression#difficultyTitle'), S('progression#difficultyHint')),
        },
      },
      { layouts: ['mobile'], probes: { 'seance.ordre.aide-iphone': infoWithout(body, S('trainingSession#stripLabel'), [S('trainingSession#stripHintTouch')], [S('trainingSession#stripHint'), /Alt/]) } },
      { layouts: ['pc'], probes: { 'seance.ordre.aide-pc': info(body, S('trainingSession#stripLabel'), S('trainingSession#stripHint')) } },
      {
        steps: [button(S('trainingRecovery#splitTitle'), recovery)],
        probes: {
          'seance.recuperation.titre': and(has('region', S('trainingRecovery#splitTitle')), has('button', S('trainingRecovery#splitTitle'), recovery, { expanded: true })),
          'seance.recuperation.muscles': text(recovery, /Pectoraux/),
          'seance.recuperation.note': info(recovery, S('trainingRecovery#splitTitle'), S('trainingRecovery#splitNote')),
        },
      },
      {
        steps: [async (user) => user.click(within(region(BENCH)() as HTMLElement).getByText(S('trainingSession#notes')))],
        probes: {
          'seance.notes.installation': text(region(BENCH), S('trainingSession#notesSetup')),
          'seance.notes.execution': text(region(BENCH), S('trainingSession#notesExecution')),
          'seance.notes.erreurs': text(region(BENCH), S('trainingSession#notesMistakes')),
        },
      },
      {
        steps: [openMenu(BENCH)],
        probes: {
          'seance.exercice-actions.ajouter-serie': has('menuitem', S('training#sessionAddSet'), menu),
          'seance.exercice-actions.remplacer': has('menuitem', S('trainingSession#replace'), menu),
          'seance.exercice-actions.sauter': has('menuitem', S('trainingSession#skip'), menu),
          'seance.exercice-actions.retirer': has('menuitem', S('training#sessionRemoveExercise'), menu),
          'seance.exercice-actions.retirer-exclure': has('menuitem', S('trainingSession#removeExclude'), menu),
          'seance.exercice-actions.disques': has('menuitem', S('trainingSession#plates'), menu),
          'seance.exercice-actions.reglages-moteur': has('menuitem', S('trainingTuning#title'), menu),
        },
      },
      { steps: [menuItem(S('trainingSession#plates'))], probes: { 'seance.disques.bloc': has('group', S('trainingSession#platesTitle'), region(BENCH)) } },
      { steps: [openMenu(BENCH), menuItem(S('training#sessionRemoveExercise'))], probes: { 'seance.dialogues.retirer': has('alertdialog', `Retirer « ${BENCH} » de la séance ?`) } },
      { steps: [button(S('training#cancel')), openMenu(BENCH), menuItem(S('trainingSession#removeExclude'))], probes: { 'seance.dialogues.exclure': has('alertdialog', `Retirer « ${BENCH} » et ne plus le proposer ?`) } },
      {
        steps: [button(S('training#cancel')), openMenu(ROW)],
        probes: {
          'seance.exercice-actions.monter': has('menuitem', S('trainingSession#moveUp'), menu),
          'seance.exercice-actions.descendre': has('menuitem', S('trainingSession#moveDown'), menu),
        },
      },
      { steps: [escape, openExercise(PUSH)], probes: { 'seance.serie.lest-aide': info(region(PUSH), S('training#sessionLoadBallast'), S('training#sessionLoadBallastHint')) } },
      {
        steps: [wait(has('img', /^Pictogramme : Pompe lestée/, region(PUSH)))],
        probes: {
          'seance.media.pictogramme': has('img', /^Pictogramme : Pompe lestée, position de départ puis position d’arrivée$/, region(PUSH)),
          'seance.media.pictogramme-legende': text(region(PUSH), S('trainingMedia#pictogramLabel')),
        },
      },
      { steps: [openExercise(CURL), typeIn(S('training#sessionLoadPerDumbbell'), '12', set(CURL, 1))], probes: { 'seance.serie.paire': and(live('status', undefined, set(CURL, 1)), text(set(CURL, 1), '2 × 12 kg')) } },
      {
        steps: [button(S('progression#modify'), proposal())],
        probes: {
          'seance.proposition.edition-charge': has('textbox', S('progression#editLoad'), proposal()),
          'seance.proposition.edition-reps': has('textbox', S('progression#editReps'), proposal()),
          'seance.proposition.edition-enregistrer': has('button', S('progression#save'), proposal()),
          'seance.proposition.edition-annuler': has('button', S('progression#cancel'), proposal()),
        },
      },
      {
        steps: [typeIn(S('progression#editLoad'), 'abc', proposal()), button(S('progression#save'), proposal())],
        probes: { 'seance.proposition.erreurs': live('alert', S('progression#editInvalid'), region(BENCH)) },
      },
      {
        steps: [button(S('progression#cancel'), proposal()), button(S('progression#deloadToggle'), proposal())],
        probes: { 'seance.proposition.deload-etat': and(has('button', S('progression#deloadToggle'), proposal(), { pressed: true }), text(proposal(), S('progression#deloadOn'))) },
      },
      {
        steps: [button(S('progression#deloadToggle'), proposal()), typeIn(S('training#sessionLoad'), 'abc', set(BENCH, 2)), button(S('training#sessionValidate'), set(BENCH, 2))],
        probes: { 'seance.serie.erreur-saisie': live('alert', S('training#sessionErrorValues'), set(BENCH, 2)) },
      },
      {
        steps: [typeIn(S('training#sessionLoad'), '300', set(BENCH, 2)), typeIn(S('training#sessionReps'), '8', set(BENCH, 2)), button(S('training#sessionValidate'), set(BENCH, 2))],
        probes: {
          'seance.serie.aberrante': live('alert', K('training#sessionOutlierAsk'), set(BENCH, 2)),
          'seance.serie.aberrante-confirmer': has('button', S('training#sessionOutlierConfirm'), set(BENCH, 2)),
          'seance.serie.aberrante-corriger': has('button', S('training#sessionOutlierCorrect'), set(BENCH, 2)),
        },
      },
      {
        steps: [button(S('training#sessionOutlierCorrect'), set(BENCH, 2)), typeIn(S('training#sessionLoad'), '57', set(BENCH, 3)), button(S('training#sessionRemoveSet'), set(BENCH, 3))],
        probes: { 'seance.serie.supprimer-dialogue': has('alertdialog', S('training#sessionRemoveSetTitle')) },
      },
      { steps: [button(S('training#cancel'))], probes: {} },
      // Série 2 validée au-dessus du record (110 kg × 10) : record annoncé, repos lancé (PC : touche Entrée ; iPhone : bouton).
      {
        layouts: ['pc'],
        steps: [typeIn(S('training#sessionLoad'), '110', set(BENCH, 2)), typeIn(S('training#sessionReps'), '10', set(BENCH, 2)), async (user) => (within(set(BENCH, 2)() as HTMLElement).getByLabelText(S('training#sessionReps')).focus(), user.keyboard('{Enter}'))],
        probes: { 'seance.serie.entree': eventually(text(set(BENCH, 2), S('training#sessionDone'))) },
      },
      {
        layouts: ['mobile'],
        steps: [typeIn(S('training#sessionLoad'), '110', set(BENCH, 2)), typeIn(S('training#sessionReps'), '10', set(BENCH, 2)), button(S('training#sessionValidate'), set(BENCH, 2))],
        probes: {},
      },
      {
        steps: [wait(() => repos() !== null)],
        probes: {
          'seance.record.annonce': live('status', /^Record · Développé couché à la barre/),
          'seance.repos.region': has('region', S('training#restEyebrow')),
          'seance.repos.barre': has('progressbar', S('training#restEyebrow'), repos),
          'seance.repos.restant': and(has('timer', S('training#restRemaining'), repos), text(repos, /2:00|1:59/)),
          'seance.repos.prolonger': has('button', S('training#restExtend'), repos),
          'seance.repos.passer': has('button', S('training#restSkip'), repos),
        },
      },
      {
        layouts: ['mobile'],
        probes: {
          'seance.repos.notification': info(repos, S('training#restEyebrow'), S('training#restNotificationScheduled')),
          'seance.repos.live-activity': async () => liveStarts.some((s) => JSON.stringify(s).includes(S('training#restLiveLabel'))),
        },
      },
      { steps: [advance(130_000), wait(live('status', S('training#restFinished'), repos))], probes: { 'seance.repos.fini': live('status', S('training#restFinished'), repos) } },
      { steps: [button(S('training#sessionFinish'))], probes: { 'seance.bas.terminer-dialogue': has('alertdialog', S('training#sessionFinishTitle')) } },
      { steps: [button(S('training#sessionFinishContinue')), button(S('training#sessionAbandon'))], probes: { 'seance.bas.abandonner-dialogue': has('alertdialog', S('training#sessionAbandonTitle')) } },
      {
        steps: [button(S('training#cancel')), button(S('trainingSession#pause'), head), wait(live('status', S('trainingSession#paused'), head))],
        probes: {
          'seance.entete.en-pause': live('status', S('trainingSession#paused'), head),
          'seance.entete.pause-aide': info(head, S('trainingSession#paused'), S('trainingSession#pausedHint')),
        },
      },
      { steps: [button(S('trainingSession#pauseResume'), head), fault('transaction'), button(S('trainingSession#pause'), head)], probes: { 'seance.entete.pause-erreur': live('alert', S('trainingSession#pauseError')) } },
      { steps: [typeIn(S('training#sessionLoad'), '100', set(BENCH, 3)), typeIn(S('training#sessionReps'), '8', set(BENCH, 3)), button(S('training#sessionValidate'), set(BENCH, 3))], probes: { 'seance.erreurs.ligne': live('alert', S('training#sessionWriteError')) } },
      { steps: [heal, fault('settings.set'), button(S('trainingSession#fatigueFresh'))], probes: { 'seance.forme.erreur': live('alert', S('trainingSession#fatigueError')) } },
      { steps: [heal, openMenu(ROW), menuItem(S('trainingSession#moveDown'))], probes: { 'seance.ordre.annonce': eventually(text(body, K('trainingSession#reorderDone'))) } },
      // Série 3 en échauffement : marque « É ».
      { steps: [async () => void fireEvent.change(within(set(BENCH, 3)() as HTMLElement).getByRole('combobox', { name: S('training#sessionSetKind') }), { target: { value: 'warmup' } })], probes: { 'seance.serie.numero': eventually(text(region(BENCH), S('training#sessionWarmupMark'))) } },
      {
        layouts: ['pc'],
        steps: [async () => void fireEvent.keyDown(within(strip() as HTMLElement).getAllByRole('button')[0] as HTMLElement, { key: 'ArrowRight', altKey: true })],
        probes: { 'seance.ordre.alt-fleche': eventually(async () => (within(strip() as HTMLElement).getAllByRole('button')[0]?.textContent ?? '').includes(PUSH)) },
      },
    ],
  },
  /** Réglages du moteur ouverts depuis le menu ⋯ de l'exercice. */
  tuning: {
    seed: async () => (await seeds.routine(), await seeds.open()),
    ready: STARTED,
    phases: [{ steps: [openMenu(BENCH), menuItem(S('trainingTuning#title'))], probes: { 'seance.exercice-actions.reglages-moteur': eventually(has('heading', S('trainingTuning#title'), region(BENCH))) } }],
  },
  /** Journée rouge (Recovery 20, pectoraux à 30 %), dernière séance il y a 30 jours : bandeau, suggestion, alertes de la proposition. */
  redDay: {
    seed: async () => (await seeds.routine(), await seeds.past(60, 100, [10, 10, 10], 30), await seeds.recovery(20, [{ muscleId: 'chest', percent: 30 }]), await seeds.open(false)),
    ready: STARTED,
    phases: [
      {
        steps: [wait(has('region', S('trainingRecovery#redDayRegion')))],
        probes: {
          'seance.jour-rouge.region': has('region', S('trainingRecovery#redDayRegion')),
          'seance.jour-rouge.titre': text(region(S('trainingRecovery#redDayRegion')), S('trainingRecovery#redDayTitle')),
          'seance.jour-rouge.aide': text(region(S('trainingRecovery#redDayRegion')), K('trainingRecovery#redDayHint')),
          'seance.jour-rouge.accepter': has('button', S('trainingRecovery#redDayAccept'), region(S('trainingRecovery#redDayRegion'))),
          'seance.jour-rouge.ignorer': has('button', S('trainingRecovery#redDayIgnore'), region(S('trainingRecovery#redDayRegion'))),
        },
      },
      { steps: [button(S('trainingRecovery#splitTitle'), recovery)], probes: { 'seance.recuperation.suggestion': text(recovery, K('trainingRecovery#splitSuggestion')) } },
      { steps: [fault('settings.set', 'transaction'), button(S('trainingRecovery#redDayAccept'))], probes: { 'seance.jour-rouge.erreur': live('alert', S('trainingRecovery#redDayWriteError')) } },
      { steps: [heal, button(S('trainingRecovery#redDayAccept'))], probes: { 'seance.jour-rouge.etat': eventually(live('status', S('trainingRecovery#redDayAccepted'))) } },
      { probes: { 'seance.proposition.alertes': eventually(and(has('list', S('progression#alertsLabel'), proposal()), text(roleIn('list', S('progression#alertsLabel')), /\S/))) } },
    ],
  },
  /** Profil « Poids du corps » et gêne « poussée horizontale » : aucun remplaçant compatible, des candidats écartés par la gêne. */
  replaceNone: {
    seed: async () => (await seeds.routine(), await seeds.injury(), await db.data.repos.settings.set('training.activeEquipmentProfile', 'poids-de-corps'), await seeds.open(false)),
    ready: STARTED,
    phases: [
      {
        steps: [openMenu(BENCH), menuItem(S('trainingSession#replace')), wait(() => replaceRegion() !== null)],
        probes: {
          'remplacer.candidats.aucun': text(replaceRegion, S('trainingSession#replaceNone')),
          'remplacer.candidats.evites': text(replaceRegion, K('trainingSession#replaceAvoidedOne')),
        },
      },
    ],
  },
  /** Lectures du moteur, de la récupération et des gênes en panne : la séance continue. */
  readsFail: {
    seed: async () => (await seeds.routine(), await seeds.open()),
    faults: ['progression', 'recovery', 'injuries'],
    ready: STARTED,
    phases: [
      {
        probes: {
          'seance.proposition.erreur-lecture': eventually(text(proposal(), S('progression#loadError'))),
          'seance.recuperation.erreur': eventually(text(recovery, S('trainingRecovery#splitError'))),
        },
      },
      { steps: [openMenu(BENCH), menuItem(S('trainingSession#replace'))], probes: { 'remplacer.candidats.blessures-illisibles': eventually(live('status', S('trainingSession#replaceInjuriesUnread'), replaceRegion)) } },
    ],
  },
  progLoading: {
    seed: async () => (await seeds.routine(), await seeds.open()),
    faults: ['progression.hang'],
    ready: STARTED,
    phases: [{ probes: { 'seance.proposition.chargement': live('status', S('progression#loading'), proposal()) } }],
  },
  /** Fatigue d'une séance à l'autre (100 × 10 puis 100 × 7) : alertes et choix facultatifs. */
  options: {
    seed: async () => (await seeds.routine(), await seeds.past(60, 100, [10, 10, 10], 6), await seeds.past(61, 100, [7, 7, 7], 3), await seeds.open(false)),
    ready: STARTED,
    phases: [
      {
        steps: [wait(has('group', S('progression#optionsTitle'), proposal()))],
        probes: {
          'seance.proposition.options': has('group', S('progression#optionsTitle'), proposal()),
          'seance.proposition.options-choisir': has('button', /^Choisir/, roleIn('group', S('progression#optionsTitle'))),
          'seance.proposition.options-aide': info(proposal(), S('progression#optionsTitle'), S('progression#optionsHint')),
        },
      },
      { steps: [button(S('progression#accept'), proposal())], probes: { 'seance.proposition.etat-decision': eventually(live('status', S('progression#accepted'), proposal())) } },
    ],
  },
  revert: {
    seed: async () => (await seeds.revert(), await seeds.routine(), await seeds.cycle('2026-11-09')),
    ready: START,
    phases: [
      {
        // Séance proposée depuis la routine du cycle suivi (lien écrit) : RIR cible de la semaine dans l'explication.
        steps: [button(S('training#sessionPropose')), button(S('trainingGeneration#start'), generated), wait(STARTED), wait(has('button', S('progression#revertButton'), proposal()))],
        probes: {
          'seance.proposition.retour-arriere': text(proposal(), K('progression#revertFrom')),
          'seance.proposition.rir-cible': info(proposal(), 'Proposition', K('progression#rirTargetMany')),
          'seance.proposition.retour-arriere-bouton': has('button', S('progression#revertButton'), proposal()),
          'seance.proposition.retour-arriere-aide': info(proposal(), S('progression#revertSubject'), S('progression#revertHint')),
          'seance.proposition.echauffement': text(proposal(), K('progression#warmupPreview')),
          'seance.proposition.echauffement-aide': info(proposal(), S('training#kindWarmup'), S('progression#warmupHint')),
        },
      },
    ],
  },
  /** Semaine 5 (deload) du cycle suivi : deload proposé par défaut, dit dans l'explication. */
  cycleDeload: {
    seed: async () => (await seeds.routine(), await seeds.past(60, 100, [10, 10, 10], 3), await seeds.cycle('2026-10-12'), await seeds.open(false)),
    ready: STARTED,
    phases: [{ steps: [wait(has('button', S('progression#deloadToggle'), proposal(), { pressed: true }))], probes: { 'seance.proposition.deload-cycle': info(proposal(), 'Proposition', S('progression#cycleDeloadNote')) } }],
  },
  /** « Grouper en circuit » : formulaire, refus, groupe créé (en-tête, repos, suivant, défaire). */
  circuit: {
    seed: async () => (await seeds.routine(), await seeds.open(false)),
    ready: STARTED,
    phases: [
      {
        steps: [button(S('training#sessionGroup')), wait(has('region', S('circuit#formTitle')))],
        probes: {
          'seance.circuit.form-titre': has('region', S('circuit#formTitle')),
          'seance.circuit.form-aide': text(region(S('circuit#formTitle')), S('circuit#formHint')),
          'seance.circuit.form-choix': has('group', S('circuit#pickLegend'), region(S('circuit#formTitle'))),
          'seance.circuit.form-tours': has('textbox', S('circuit#roundsLabel'), region(S('circuit#formTitle'))),
          'seance.circuit.form-repos-entre': has('textbox', S('circuit#restBetweenLabel'), region(S('circuit#formTitle'))),
          'seance.circuit.form-repos-tour': has('textbox', S('circuit#restRoundLabel'), region(S('circuit#formTitle'))),
          'seance.circuit.form-creer': has('button', S('circuit#create'), region(S('circuit#formTitle'))),
          'seance.circuit.form-annuler': has('button', S('circuit#cancel'), region(S('circuit#formTitle'))),
        },
      },
      { steps: [button(S('circuit#create'), region(S('circuit#formTitle')))], probes: { 'seance.circuit.form-erreur': live('alert', S('circuit#errorFew'), region(S('circuit#formTitle'))) } },
      {
        steps: [
          async (user) => {
            for (const box of within(region(S('circuit#formTitle'))() as HTMLElement).getAllByRole('checkbox').slice(0, 2)) await user.click(box);
          },
          button(S('circuit#create'), region(S('circuit#formTitle'))),
          wait(has('region', 'Groupe : Superset')),
        ],
        probes: {
          'seance.circuit.entete': and(has('region', 'Groupe : Superset'), has('heading', 'Superset · 2 exercices · 3 tours', region('Groupe : Superset'))),
          'seance.circuit.repos': text(region('Groupe : Superset'), K('circuit#rests')),
          'seance.circuit.suivant': live('status', /^Suivant : Développé couché à la barre \(tour 1 sur 3\)$/, region('Groupe : Superset')),
          'seance.circuit.degrouper': has('button', S('circuit#ungroup'), region('Groupe : Superset')),
        },
      },
    ],
  },
  /** Remplacement du développé couché (alternatives de la fiche, même groupe, exercice écarté, estimation depuis l'historique). */
  replace: {
    seed: async () => (await seeds.routine(), await seeds.past(60, 100, [10, 10, 10], 3), await writeExcluded(db.data.repos, 'dips', true), await seeds.open()),
    ready: STARTED,
    phases: [
      {
        steps: [openMenu(BENCH), menuItem(S('trainingSession#replace')), wait(() => replaceRegion() !== null)],
        probes: {
          'remplacer.entete.titre': has('heading', `Remplacer « ${BENCH} »`),
          'remplacer.entete.aide': text(replaceRegion, S('trainingSession#replaceHint')),
          'remplacer.candidats.alternatives': has('heading', S('trainingSession#replaceAlternatives'), replaceRegion),
          'remplacer.candidats.similaires': has('heading', S('trainingSession#replaceSimilar'), replaceRegion),
          'remplacer.candidats.chercher': has('button', S('trainingSession#replaceSearch'), replaceRegion),
          'remplacer.exclus.titre': has('heading', S('trainingSession#excludedTitle'), replaceRegion),
          'remplacer.actions.annuler': has('button', S('trainingSession#replaceCancel'), replaceRegion),
        },
      },
      {
        steps: [button(/Développé couché aux haltères/, replaceRegion), wait(has('group', /^Remplacé par « Développé couché aux haltères »|Développé couché aux haltères/, replaceRegion))],
        probes: {
          'remplacer.choix.nom': text(replaceRegion, K('trainingSession#replaceChosen')),
          'remplacer.choix.estimation': eventually(text(replaceRegion, K('trainingSession#replaceEstimate'))),
          'remplacer.choix.routine': has('checkbox', S('trainingSession#replaceRoutine'), replaceRegion),
          'remplacer.actions.confirmer': has('button', S('trainingSession#replaceConfirm'), replaceRegion),
        },
      },
      { steps: [fault('transaction'), button(S('trainingSession#replaceConfirm'), replaceRegion)], probes: { 'remplacer.entete.erreur': live('alert', S('trainingSession#replaceError'), replaceRegion) } },
    ],
  },
  /** Séance faite, terminée : résumé (chiffres, écart, prochaine séance, records, question de routine, partage). */
  summary: {
    seed: async () => (await seeds.routine(), await seeds.past(60, 100, [10, 10, 10], 3), await seeds.finished()),
    ready: STARTED,
    phases: [
      {
        steps: [button(S('training#sessionFinish')), async (user) => {
          const dialog = screen.queryAllByRole('alertdialog')[0];
          if (dialog) await user.click(within(dialog).getByRole('button', { name: S('training#sessionFinishConfirm') }));
        }, wait(() => summary() !== null)],
        probes: {
          'resume.entete.region': has('region', S('training#summaryRegion')),
          'resume.entete.titre': has('heading', 'Lundi — Poussée terminée', summary),
          'resume.entete.records-pastille': text(summary, K('training#summaryRecords')),
          'resume.chiffres.duree': text(summary, S('training#summaryDuration'), /50:\d\d/),
          'resume.chiffres.series': text(summary, S('training#summarySets')),
          'resume.chiffres.volume': text(summary, S('training#summaryVolume')),
          'resume.chiffres.aide': text(summary, S('training#summarySetsHint')),
          'resume.ecart.titre': eventually(has('heading', S('trainingSession#gapTitle'), summary)),
          'resume.suite.prochaine': live('status', 'Prochaine séance : Mardi — Tirage', summary),
          'resume.records.liste': has('heading', S('training#summaryRecordsTitle'), summary),
          'resume.routine.question': has('heading', S('training#routineQuestion'), summary),
          'resume.routine.aide': text(summary, S('training#routineQuestionHint')),
          'resume.routine.differences': text(summary, /Curl à la barre/),
          'resume.routine.oui': has('button', S('training#routineYes'), summary),
          'resume.routine.cette-fois': has('button', S('training#routineThisTime'), summary),
          'resume.partage.bouton': has('button', S('trainingSession#shareImage'), summary),
          'resume.partage.aide': text(summary, S('trainingSession#shareHint')),
          'resume.actions.journal': has('button', S('training#summaryJournal'), summary),
          'resume.actions.fermer': has('button', S('training#summaryClose'), summary),
        },
      },
      { steps: [button(S('trainingSession#shareImage'), summary)], probes: { 'resume.partage.etat': eventually(live('status', S('trainingSession#shareDone'), summary)) } },
      { steps: [button(S('training#routineYes'), summary)], probes: { 'resume.routine.etat': eventually(live('status', S('training#routineUpdated'), summary)) } },
    ],
  },
  summaryGapFails: {
    seed: async () => (await seeds.routine(), await seeds.finished()),
    ready: STARTED,
    phases: [
      {
        steps: [fault('progression'), button(S('training#sessionFinish')), async (user) => {
          const dialog = screen.queryAllByRole('alertdialog')[0];
          if (dialog) await user.click(within(dialog).getByRole('button', { name: S('training#sessionFinishConfirm') }));
        }, wait(() => summary() !== null)],
        probes: { 'resume.ecart.erreur': eventually(text(summary, S('trainingSession#gapError'))) },
      },
    ],
  },
};

/** Sondes rattachées : id → [scénario, disposition]. */
export function coverage(): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const [name, sc] of Object.entries(SC))
    for (const phase of sc.phases)
      for (const layout of phase.layouts ?? (['mobile', 'pc'] as const))
        for (const id of Object.keys(phase.probes)) {
          const key = `entrainement.${id}`;
          if (!out.has(key)) out.set(key, new Set());
          out.get(key)?.add(`${layout}`);
          void name;
        }
  return out;
}
export const layoutsOf = (e: InventoryElement): Layout[] => (e.plateforme === 'iphone' ? ['mobile'] : e.plateforme === 'pc' ? ['pc'] : ['mobile', 'pc']);

/** Base migrée une fois, recopiée pour chaque scénario (mêmes dépôts et horloges qu'openBaseDb, sans rejouer les migrations). */
let image: Uint8Array | undefined;
async function freshDb(): Promise<TestDb> {
  if (image === undefined) {
    const base = await openBaseDb(DEVICE, NOW);
    image = await exportSqliteWasmImage(base.driver);
    await base.close();
  }
  const driver = await openSqliteWasmDriver({}, image);
  const clock = createManualClock(NOW);
  const hlc = createHlcClock({ clock, deviceId: DEVICE });
  const data = createDataAccess(driver, createWriteStamper(clock, hlc), createSqlRepositoriesFor(SYNC_CATALOGUE, { recoveryWriter: true }));
  return { driver, data, clock, deviceId: DEVICE, close: () => driver.close() };
}

/** Blocs à la demande préchargés : un import froid dans jsdom dépasse le délai d'une sonde. */
export async function warm(): Promise<void> {
  await Promise.all([
    import('./ExerciseProgression'),
    import('./RecoverySession'),
    import('./CircuitUi'),
    import('./ReplaceExercise'),
    import('../media/ExerciseMedia'),
    import('./ExerciseExtras'),
    import('./WorkoutSummary'),
    import('./GeneratedSession'),
    import('./outlierCheck'),
    import('./redDayState'),
    import('./sessionGestures'),
    import('../library/ProgressionTuning'),
  ]);
}
export function reset(): void {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  faults.clear();
  liveStarts.length = 0;
}
export async function teardown(): Promise<void> {
  cleanup();
  vi.unstubAllGlobals();
  faults.clear();
  await db?.close();
}

/** Monte le scénario une fois pour la disposition, parcourt ses phases ; renvoie les éléments absents (vide : tous présents). */
export async function runScenario(name: string, layout: Layout, limits: Ceilings): Promise<string[]> {
  const sc = SC[name] as Scenario;
  ceilings = limits;
  db = await freshDb();
  viewport(layout);
  await sc.seed?.();
  at(NOW);
  for (const f of sc.faults ?? []) faults.add(f);
  const data = faulty(db.data);
  if (sc.direct) await sc.direct(layout, data);
  else mount(layout, data);
  await waitFor(
    async () => {
      if (!(await sc.ready())) throw new Error('écran attendu absent');
    },
    { timeout: ceilings.ready },
  );
  const user = createUser();
  const failures: string[] = [];
  for (const [index, phase] of sc.phases.entries()) {
    if (phase.layouts !== undefined && !phase.layouts.includes(layout)) continue;
    try {
      for (const step of phase.steps ?? []) await step(user);
    } catch (e) {
      failures.push(`${name} phase ${index} : geste impossible (${(e as Error).message.split('\n')[0] ?? ''}) → ${Object.keys(phase.probes).join(', ')}`);
      break;
    }
    for (const [id, probe] of Object.entries(phase.probes)) {
      const ok = await Promise.resolve().then(probe).catch(() => false);
      if (!ok) failures.push(id);
    }
  }
  return failures;
}
