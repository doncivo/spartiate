import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { DEFAULT_GENERATION_CONFIG } from '../../domain/training/config';
import { changeNextWeeks, createMesocycleSpec, type MesocycleSpec } from '../../domain/training/mesocycle';
import type { RoutineInput } from '../../domain/training';
import type { DeviceId, LocalDate } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import type { DataAccess } from '../../db/repositories';
import { tCardio } from '../../i18n/cardioText';
import { tTraining } from '../../i18n/trainingText';
import { PC_MEDIA_QUERY } from '../../ui';
import { expectTabsFit } from '../../ui/testing/expectTabsFit';
import { openPath } from '../../ui/testing/openPath';
import { createUser } from '../../ui/testing/user';
import { setGeolocation, type GeoEvent, type Geolocation } from '../../platform/geolocation';
import { GPS_DRAFT_KEY, writeGpsDraft } from '../cardio/gpsDraft';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { INITIAL_NAVIGATION, useNavigationStore, type Route } from '../app/navigation';
import { TrainingScreen } from './TrainingScreen';
import { GYM_PROFILE } from '../../../tests/fixtures/training';
import { input as progressionInput, session as progressionSession } from '../../../tests/fixtures/training/progression';
import { prescribe } from '../../domain/training/prescribe';
import { tImport } from '../../i18n/programImportText';

/**
 * TRAIN-0323 (D-1012, D-1013, D-1030, D-1040) : garde DOM « rien ne disparaît » d'Entraînement. Pour chaque élément de
 * docs/refonte/inventaire/entrainement.json hors écran de séance (SEANCE-0323), sur iPhone (os ios, disposition mobile) et sur PC (os other,
 * disposition pc), le test rend le NOUVEL écran (4 onglets) sur une base SQLite réelle, suit le chemin de l'élément (onglet, ›, ⓘ, geste)
 * et vérifie sa présence. Sonde = TOUTES les conditions suivantes (« ET ») :
 *  - le contrôle réel de l'élément selon son type (action : contrôle nommé par le texte du catalogue ; onglet : radio ; titre : titre) ou,
 *    pour un texte, le texte du catalogue (paramètres libres) ;
 *  - `all` : valeurs réelles attendues (chacune doit être à l'écran) ;
 *  - `check` : vérification propre (ordre, état coché, absence de l'ancien).
 * Un élément sans clé et sans `all` ni `check` n'a pas de sonde : le test échoue. Aucun motif « OU », aucune exception.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003c1' as DeviceId;
const NOW = '2026-11-10T09:00:00.000Z'; // mardi 10 novembre 2026, 10:00 à Paris
const u = (n: number): string => `7d3c2c00-0000-4000-8000-${String(n).padStart(12, '0')}`;
const CUSTOM_EX = '7f3a1c2e-0000-4000-8000-0000000003c2';
const CUSTOM_PROFILE = '7f3a1c2e-0000-4000-8000-0000000003c3';

type Layout = 'mobile' | 'pc';
interface InventoryElement {
  readonly id: string;
  readonly type: string;
  readonly onglet_actuel: string;
  readonly cle: string | readonly string[] | null;
  readonly plateforme: 'les-deux' | 'iphone' | 'pc';
}
const inventory = JSON.parse(readFileSync(resolve(__dirname, '../../../docs/refonte/inventaire/entrainement.json'), 'utf8')) as { readonly elements: readonly InventoryElement[] };
/** Écran de séance active : inchangé par ce ticket, gardé par SEANCE-0323. */
const SESSION_SCREEN = 'Séance (écran plein, hors sections)';
const ELEMENTS = inventory.elements.filter((e) => e.onglet_actuel !== SESSION_SCREEN);

// --- Textes : clés `<module>#<chemin>` de l'inventaire résolues en regex (paramètres remplacés par « n'importe quoi »). ---
const modules = import.meta.glob('../../i18n/fr*.ts', { eager: true }) as Record<string, Record<string, unknown>>;
function lookup(module: string, path: string): string | null {
  const mod = modules[`../../i18n/${module}.ts`];
  if (mod === undefined) return null;
  for (const value of Object.values(mod)) {
    if (typeof value !== 'object' || value === null) continue;
    const direct = (value as Record<string, unknown>)[path];
    if (typeof direct === 'string') return direct;
  }
  return null;
}
const SPACES = /[\u00A0\u202F\u2009]/g;
const norm = (text: string): string => text.replace(SPACES, ' ').replace(/\s+/g, ' ').trim();
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const templateRegex = (template: string): RegExp => new RegExp(norm(template).split(/\{\w+\}/).map(escapeRe).join('[^]*?'));
function keyRegex(cle: string): RegExp {
  const [module, path] = cle.split('#') as [string, string];
  const text = lookup(module, path);
  if (text === null || norm(text) === '') throw new Error(`clé introuvable : ${cle}`);
  return templateRegex(text);
}
const keysOf = (e: InventoryElement): string[] => (e.cle === null ? [] : Array.isArray(e.cle) ? [...e.cle] : [e.cle as string]);

function domText(): string {
  const labels = Array.from(document.body.querySelectorAll('[aria-label]')).map((n) => n.getAttribute('aria-label') ?? '');
  return norm(`${document.body.textContent ?? ''} ${labels.join(' ')}`);
}
const textHas = (p: RegExp | string): boolean => (typeof p === 'string' ? domText().includes(norm(p)) : p.test(domText()));
const CONTROL_ROLES = ['button', 'radio', 'textbox', 'combobox', 'switch', 'checkbox', 'menuitem', 'spinbutton', 'searchbox', 'link', 'radiogroup', 'group', 'listbox'] as const;
const controlNamed = (name: RegExp): boolean => CONTROL_ROLES.some((role) => screen.queryAllByRole(role, { name }).length > 0);
const headingNamed = (name: RegExp): boolean => screen.queryAllByRole('heading', { name }).length > 0;
async function eventually(test: () => boolean | Promise<boolean>, timeout = 4000): Promise<boolean> {
  try {
    await waitFor(
      async () => {
        if (!(await test())) throw new Error('absent');
      },
      { timeout },
    );
    return true;
  } catch {
    return false;
  }
}

// --- Données synthétiques. ---
const line = (id: number, exerciseId: string, exerciseName: string) => ({ id: u(id), exerciseId, exerciseName, sets: 3, repMin: 8, repMax: 10, rir: null, restSec: 120, position: id % 10 });
const program = (weekdays: (number | null)[]): RoutineInput => ({
  id: u(1),
  name: 'Programme deux jours',
  mode: 'programme',
  days: [
    { id: u(10), name: 'Lundi — Poussée', dayOrder: 1, weekday: weekdays[0] ?? null, exercises: [line(20, 'bench-press-barbell', 'Développé couché à la barre'), line(25, 'zz-exercice-disparu', 'Exercice disparu')] },
    {
      id: u(11),
      name: 'Mardi — Tirage',
      dayOrder: 2,
      weekday: weekdays[1] ?? null,
      exercises: [line(21, 'bench-press-barbell', 'Développé couché à la barre'), line(22, 'row-barbell', 'Rowing à la barre'), line(23, 'bench-press-barbell', 'Développé couché à la barre'), line(24, 'row-barbell', 'Rowing à la barre')],
    },
  ] as RoutineInput['days'],
});
const CONFIG = DEFAULT_GENERATION_CONFIG;
let db: TestDb;
const at = (iso: string): void => db.clock.set(Date.parse(iso));
const seeds = {
  routine: async (weekdays: (number | null)[]) => db.data.transaction(async (r) => void (await (await r.trainingRoutines()).create(program(weekdays)))),
  cycle: async (startDate: string, opts: { weeks?: number; rampUp?: boolean; patch?: (s: MesocycleSpec) => MesocycleSpec } = {}) => {
    const spec = createMesocycleSpec({ routineId: u(1), startDate: startDate as LocalDate, weeks: opts.weeks ?? 5, ...(opts.rampUp ? { rampUp: true } : {}) }, CONFIG);
    if (spec === null) throw new Error('spec');
    const final = opts.patch ? opts.patch(spec) : spec;
    await db.data.transaction(async (r) => void (await (await r.mesocycles()).start(final, { today: startDate as LocalDate })));
  },
  closedWorkout: async (iso: string, dayId = u(10), loadKg = 60) => {
    at(iso);
    const repo = await db.data.repos.workouts();
    const w = await repo.start({ source: 'routine', routineId: u(1), dayId });
    for (const s of w.sets) await repo.validateSet(s.id, { reps: 8, loadKg });
    await db.data.transaction(async (r) => (await r.workouts()).close(w.id));
    at(NOW);
  },
  openWorkout: async (iso: string) => {
    at(iso);
    await db.data.transaction(async (r) => (await r.workouts()).start({ source: 'routine', routineId: u(1), dayId: u(10) }));
    at(NOW);
  },
  cardio: async () => (await db.data.repos.cardio()).add({ kind: 'run', startedAt: '2026-11-08T17:00:00.000Z', durationSec: 2700, distanceM: 7500, avgHr: 152, rpe: 7, notes: 'Footing', source: 'manual' }),
  customExercise: async () =>
    (await db.data.repos.exercises()).create({
      id: CUSTOM_EX,
      nameFr: 'Tirage à la sangle',
      aliasesEn: ['strap row'],
      muscles: [{ id: 'lats', weight: 1 }],
      equipment: ['barbell'],
      pattern: 'pull-horizontal',
      kind: 'compound',
      metric: 'load-reps',
      bodyweightFraction: null,
      defaultRepRange: [8, 12],
      defaultRestSec: 90,
      instructions: { setup: 'Fixer la sangle', execution: 'Tirer', mistakes: ['Dos rond'] },
      media: null,
      strengthStandardKey: null,
    } as never),
  customProfile: async () => (await db.data.repos.equipmentProfiles()).create({ id: CUSTOM_PROFILE, name: 'Garage perso', kind: 'maison', inventory: GYM_PROFILE.inventory, increments: { barbell: 2.5, dumbbell: 2 } } as never),
  /** 51 séances closes : le journal propose « plus anciennes ». */
  many: async () => {
    const repo = await db.data.repos.workouts();
    for (let i = 0; i < 51; i += 1) {
      at(new Date(Date.parse('2026-09-01T17:00:00.000Z') + i * 86_400_000).toISOString());
      const w = await repo.start({ source: 'routine', routineId: u(1), dayId: u(10) });
      // Une séance close compte au moins une série validée.
      const first = w.sets[0];
      if (first) await repo.validateSet(first.id, { reps: 8, loadKg: 60 });
      await db.data.transaction(async (r) => (await r.workouts()).close(w.id));
    }
    at(NOW);
  },
  /** Deux séances du développé couché avec décisions tracées : la fiche propose de revenir à la prescription passée. */
  revert: async () => {
    const base = prescribe(progressionInput({ history: [progressionSession(3, 60, [10, 10, 10])] }));
    const r = await db.data.repos.workouts();
    for (const [i, loadKg] of [60, 62.5].entries()) {
      at(new Date(Date.parse('2026-11-01T17:00:00.000Z') + i * 3 * 86_400_000).toISOString());
      await r.start({ source: 'empty', id: u(70 + i), name: 'A' });
      const w = await r.addExercise(u(70 + i), { exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché à la barre', sets: 3, targetRepsMin: 8, targetRepsMax: 10 });
      await (await db.data.repos.progression()).recordDecision({ exerciseId: 'bench-press-barbell', workoutId: u(70 + i), prescription: base, accepted: false, chosenLoadKg: loadKg, chosenReps: [10, 10, 10] });
      for (const set of w.sets) await r.validateSet(set.id, { reps: 10, loadKg });
      await db.data.transaction(async (repos) => (await repos.workouts()).close(u(70 + i)));
    }
    at(NOW);
  },
  /** Profil perso écrit par une version plus récente : inventaire illisible. */
  unreadableProfile: async () => {
    await seeds.customProfile();
    // Lecture tolérante (champs inconnus ignorés) : seul un champ connu de forme inconnue rend l'inventaire illisible.
    await db.driver.execute('UPDATE equipment_profile SET inventory = ? WHERE id = ?', [JSON.stringify({ available: 'format-futur' }), CUSTOM_PROFILE]);
  },
  duplicates: async () => {
    await seeds.cycle('2026-11-09');
    await db.driver.execute(
      `INSERT INTO mesocycle (id, routine_id, start_date, weeks, unlimited, deload_week, block_origin_week, block_origin_index, rotation_index, pauses, status, outcome, ended_on, created_at, updated_at, device_id, hlc)
       SELECT ?, routine_id, '2026-11-02', weeks, unlimited, deload_week, block_origin_week, block_origin_index, rotation_index, pauses, status, outcome, ended_on, created_at, updated_at, device_id, hlc FROM mesocycle LIMIT 1`,
      [u(90)],
    );
  },
};

// --- Pannes injectées (repository ou transaction), jamais de données réelles. ---
/** `hang` : lecture qui ne répond jamais (état « Chargement » observé tel quel, sans course contre le délai). */
type Fault = { readonly repo: string; readonly method?: string; readonly returns?: null; readonly hang?: true } | 'transaction';
function faulty(data: DataAccess, fault: Fault): DataAccess {
  const boom = fault !== 'transaction' && fault.hang ? () => new Promise<never>(() => undefined) : () => Promise.reject(new Error('panne simulée'));
  if (fault === 'transaction') return { ...data, transaction: boom } as unknown as DataAccess;
  const repos = new Proxy(data.repos, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver) as unknown;
      if (key !== fault.repo || typeof value !== 'function') return value;
      if (fault.method === undefined) return boom;
      const fail = fault.returns === null ? () => Promise.resolve(null) : boom;
      return async () => {
        const repo = (await (value as () => Promise<Record<string, unknown>>).call(target)) as Record<string, unknown>;
        return new Proxy(repo, { get: (t, k) => (k === fault.method ? fail : typeof t[k as string] === 'function' ? (t[k as string] as (...a: unknown[]) => unknown).bind(t) : t[k as string]) });
      };
    },
  });
  return { ...data, repos } as DataAccess;
}

// --- GPS factice (iPhone). ---
interface FakeGps {
  readonly geo: Geolocation;
  emit(event: GeoEvent): void;
}
function fakeGps(permission: 'granted' | 'denied'): FakeGps {
  let listener: ((e: GeoEvent) => void) | null = null;
  return {
    emit: (e) => act(() => listener?.(e)),
    geo: {
      available: true,
      permission: async () => permission,
      request: async () => permission,
      watch: async (cb) => {
        listener = cb;
        return async () => {
          listener = null;
        };
      },
    },
  };
}
let gps: FakeGps | null = null;
const fix = (i: number): GeoEvent => ({ kind: 'fix', fix: { lat: i * 0.001, lon: 0, accuracyM: 5, at: Date.parse(NOW) + i * 30_000 } });

// --- Scénarios. ---
interface Scenario {
  readonly seed?: () => Promise<void>;
  readonly route?: Route;
  readonly fault?: Fault;
  readonly gps?: 'granted' | 'denied';
  readonly draft?: 'running' | 'stopped';
  /** Faux moteur OCR de la façade (`__CT_FAKE_OCR__`) : lignes lues. */
  readonly ocr?: readonly string[];
  /** Bloc du lecteur PDF introuvable (module simulé, écran rechargé). */
  readonly pdfFails?: true;
}
const full = async () => {
  await seeds.routine([1, 2]);
  await seeds.cycle('2026-11-09');
  await seeds.closedWorkout('2026-11-09T17:00:00.000Z');
  await seeds.cardio();
  await seeds.customExercise();
  await seeds.customProfile();
};
const SC = {
  empty: {},
  full: { seed: full },
  /** Deux séances « Lundi — Poussée », la plus récente plus lourde : records au détail. */
  records: { seed: async () => (await seeds.routine([1, 2]), await seeds.closedWorkout('2026-11-02T17:00:00.000Z', u(10), 50), await seeds.closedWorkout('2026-11-09T17:00:00.000Z', u(10), 60)) },
  /** Profil actif « Poids du corps » (embarqué) : barres absentes, exercices et programmes incompatibles signalés. */
  bodyweight: { seed: async () => (await full(), await db.data.repos.settings.set('training.activeEquipmentProfile', 'poids-de-corps')) },
  rest: { seed: async () => (await seeds.routine([4, 5]), await seeds.cycle('2026-11-09')) },
  done: { seed: async () => (await seeds.routine([1, 2]), await seeds.cycle('2026-11-09'), await seeds.closedWorkout('2026-11-10T07:00:00.000Z', u(11))) },
  deload: { seed: async () => (await seeds.routine([1, 2]), await seeds.cycle('2026-10-12')) },
  week2: { seed: async () => (await seeds.routine([1, 2]), await seeds.cycle('2026-11-02')) },
  rampUp: { seed: async () => (await seeds.routine([1, 2]), await seeds.cycle('2026-11-09', { weeks: 4, rampUp: true })) },
  nextWeeks: {
    seed: async () => {
      await seeds.routine([1, 2]);
      await seeds.cycle('2026-11-02', { patch: (s) => changeNextWeeks(s, 6, CONFIG) ?? s });
    },
  },
  paused: { seed: async () => (await seeds.routine([1, 2]), await seeds.cycle('2026-11-02', { patch: (s) => ({ ...s, pauses: [{ from: '2026-11-05' as LocalDate, to: null, lightWeek: false }] }) })) },
  pausedLong: { seed: async () => (await seeds.routine([1, 2]), await seeds.cycle('2026-09-07', { patch: (s) => ({ ...s, pauses: [{ from: '2026-10-01' as LocalDate, to: null, lightWeek: false }] }) })) },
  future: { seed: async () => (await seeds.routine([1, 2]), await seeds.cycle('2026-11-16')) },
  /** Deuxième cycle (un cycle clos avant), 4 semaines, en dernière semaine de travail : RIR des isolations au plan. */
  isolation: { seed: async () => (await seeds.routine([1, 2]), await seeds.cycle('2026-09-07'), await seeds.cycle('2026-10-26', { weeks: 4 })) },
  finished: { seed: async () => (await seeds.routine([1, 2]), await seeds.cycle('2026-10-05')) },
  duplicates: { seed: async () => (await seeds.routine([1, 2]), await seeds.duplicates()) },
  nocycle: { seed: async () => seeds.routine([null, null]) },
  open: { seed: async () => (await seeds.routine([null, null]), await seeds.openWorkout('2026-11-10T08:00:00.000Z')) },
  trainingFails: { fault: { repo: 'exercises' } },
  trainingLoading: { fault: { repo: 'exercises', hang: true } },
  cycleLoading: { seed: full, fault: { repo: 'mesocycles', hang: true } },
  historyLoading: { seed: full, fault: { repo: 'workouts', method: 'closedPage', hang: true } },
  cardFails: { seed: full, fault: { repo: 'workouts', method: 'getOpen' } },
  // Départ écrit dans une transaction (TodaySessionCard.launch) : la panne porte sur la transaction.
  startFails: { seed: async () => (await seeds.routine([1, 2]), await seeds.cycle('2026-11-09')), fault: 'transaction' },
  cycleFails: { seed: full, fault: { repo: 'mesocycles' } },
  writeFails: { seed: async () => (await seeds.routine([1, 2]), await seeds.cycle('2026-11-09')), fault: 'transaction' },
  historyFails: { seed: full, fault: { repo: 'workouts', method: 'closedPage' } },
  detailGone: { seed: full, fault: { repo: 'workouts', method: 'getClosed', returns: null } },
  fullWriteFails: { seed: full, fault: 'transaction' },
  routineOpenFails: { seed: full, fault: { repo: 'trainingRoutines', method: 'get' } },
  many: { seed: async () => (await seeds.routine([null, null]), await seeds.many()) },
  revert: { seed: async () => (await seeds.routine([null, null]), await seeds.revert()) },
  unreadable: { seed: async () => (await seeds.routine([null, null]), await seeds.unreadableProfile()) },
  ocr: { seed: full, ocr: [] },
  pdfFails: { seed: full, pdfFails: true },
  cardioFails: { seed: full, fault: { repo: 'cardio', method: 'list' } },
  sheetFails: { seed: full, fault: { repo: 'progression' } },
  gpsIdle: { gps: 'granted' },
  gpsDenied: { gps: 'denied' },
  gpsRecovered: { gps: 'granted', draft: 'running' },
  gpsStopped: { gps: 'granted', draft: 'stopped' },
} satisfies Record<string, Scenario>;
type ScenarioId = keyof typeof SC;

function viewport(layout: Layout): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === PC_MEDIA_QUERY && layout === 'pc', media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}
/** Écran rendu avec le bloc du lecteur PDF introuvable : modules rechargés après le simulacre (motif de PdfReader.loadFailure.test.tsx). */
async function mountPdfFails(layout: Layout, data: DataAccess): Promise<void> {
  vi.resetModules();
  vi.doMock('./import/PdfReader', () => {
    throw new Error('bloc PdfReader introuvable');
  });
  const [screenMod, ctx, container, navigation] = await Promise.all([import('./TrainingScreen'), import('../app/AppContainerContext'), import('../app/container'), import('../app/navigation')]);
  act(() => navigation.useNavigationStore.getState().navigate({ tab: 'training', screen: 'routines' } as Route));
  render(
    <ctx.AppContainerProvider container={container.createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data, platform: { runtime: 'web', os: layout === 'mobile' ? 'ios' : 'other' } })}>
      <screenMod.TrainingScreen />
    </ctx.AppContainerProvider>,
  );
}
function mount(layout: Layout, data: DataAccess, route: Route = { tab: 'training' } as Route) {
  act(() => useNavigationStore.getState().navigate(route));
  const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data, platform: { runtime: 'web', os: layout === 'mobile' ? 'ios' : 'other' } });
  return render(
    <AppContainerProvider container={container}>
      <TrainingScreen />
    </AppContainerProvider>,
  );
}

// --- Gestes. ---
type User = ReturnType<typeof createUser>;
type Step = (user: User) => Promise<void>;
const L = {
  program: () => tTraining('sectionProgram'),
  journal: () => tTraining('sectionHistory'),
  cardio: () => tTraining('sectionCardio'),
  library: () => tTraining('sectionLibrary'),
};
const tab = (label: () => string): Step => async (user) => user.click(await screen.findByRole('radio', { name: label() }));
const press = (name: string | RegExp, role: 'button' | 'radio' | 'checkbox' | 'switch' = 'button'): Step => async (user) => user.click(await screen.findByRole(role, { name }));
const path = (...steps: string[]): Step => async (user) => openPath(user, screen, steps);
const type = (label: string, text: string): Step => async () => {
  const field = (await screen.findByLabelText(label, { exact: true })) as HTMLInputElement;
  fireEvent.change(field, { target: { value: text } });
};
const info = (subject: string): string => `ⓘ ${subject}`;
const row = (title: string): string => `› ${title}`;
/** TODAY-0321 : menu ⋯ « Séance du jour » de la carte (« Autre séance… »). */
const CARD_MENU: Step = path(`⋯ ${tTraining('sessionTodayEyebrow')}`);
const PROG = tab(L.program);
/** Premier programme de départ de la liste (plusieurs boutons « Ajouter « … » »). */
const ADD_FIRST_PROGRAM: Step = async (user) => user.click((await screen.findAllByRole('button', { name: /^Ajouter « / }))[0] as HTMLElement);
const MATERIEL: Step[] = [PROG, path(row(tTraining('sectionEquipment')))];
const EDITOR: Step[] = [PROG, press(/^Programme deux jours/)];
const IMPORT: Step[] = [PROG, press(tTraining('importProgram'))];
/** Aperçu à trancher : exercice à confirmer, exercice à choisir (« Lancer de pneu »), ligne rejetée ; création bloquée. */
const SAMPLE = 'Séance A\nDéveloppé couché 3×8-10\nSquat 4×6\nLancer de pneu 3x5\nTruc illisible ???';
const PREVIEW: Step[] = [...IMPORT, type('Texte du programme', SAMPLE), press('Analyser le texte')];
/** Aperçu prêt : un seul exercice proposé (« Curl marteau »), création possible. */
const READY: Step[] = [...IMPORT, type('Texte du programme', 'Séance A\nCurl marteau 3×12 RIR 2'), press('Analyser le texte')];
const LIB: Step[] = [tab(L.library)];
const SHEET: Step[] = [...LIB, press(/^Tirage à la sangle/)];
const JOURNAL: Step[] = [tab(L.journal)];
/** iPhone : section Historique de la fiche ; PC : colonne déjà visible. */
const SHEET_HISTORY: Step = async (user) => {
  const tabs = screen.queryByRole('radiogroup', { name: tTraining('sheetSections') });
  if (tabs !== null) await user.click(within(tabs).getByRole('radio', { name: tTraining('sheetTabHistory') }));
};
/** iPhone : section Instructions de la fiche (faits, matériel, alternatives, illustration) ; PC : colonne déjà visible. */
const SHEET_INSTRUCTIONS: Step = async (user) => {
  const tabs = screen.queryByRole('radiogroup', { name: tTraining('sheetSections') });
  if (tabs !== null) await user.click(within(tabs).getByRole('radio', { name: tTraining('sheetTabInstructions') }));
};
const BENCH_SHEET: Step[] = [...LIB, press(/^Développé couché à la barre/)];
/** Réglages du moteur : sous l'historique de la fiche (iPhone), bouton exact (un ⓘ porte le même sujet une fois déplié). */
const TUNING: Step[] = [...SHEET, SHEET_HISTORY, async (user) => user.click(await screen.findByRole('button', { name: lookup('fr.trainingTuning', 'title') ?? '' }))];
/** Détail de la séance « Lundi — Poussée » la plus récente (en tête du journal). */
const DETAIL: Step[] = [...JOURNAL, async (user) => user.click((await screen.findAllByRole('button', { name: /^Lundi — Poussée/ }))[0] as HTMLElement)];
const CARDIO: Step[] = [tab(L.cardio)];

interface Plan {
  readonly s: ScenarioId;
  readonly steps?: readonly Step[];
  readonly layouts?: readonly Layout[];
  /** Valeurs réelles : toutes doivent être à l'écran. */
  readonly all?: readonly (RegExp | string)[];
  readonly check?: () => boolean | Promise<boolean>;
  /** Sonde par défaut (contrôle ou texte de la clé) désactivée quand la clé n'est pas le texte rendu (élément composé). */
  readonly noKey?: true;
}
const C = (cle: string) => keyRegex(cle);
const T = (cle: string) => keyRegex(`fr.training#${cle}`);
/** Texte exact du catalogue du cycle (nom exact : un ⓘ « Explication : … » porte le même sujet). */
const tCycleText = (key: string): string => lookup('fr.trainingCycle', key) ?? `clé introuvable : ${key}`;
const radioChecked = (name: string) => () => screen.queryByRole('radio', { name, checked: true }) !== null;
const RULES: readonly (readonly [RegExp, Plan])[] = [
  // Accueil : titre, 4 onglets, états
  [/^accueil\.entete\.titre$/, { s: 'empty' }],
  [/^accueil\.sections\.barre$/, { s: 'empty', check: () => within(screen.getByRole('radiogroup', { name: tTraining('sectionsLabel') })).getAllByRole('radio').map((r) => r.textContent).join('|') === [L.program(), L.journal(), L.cardio(), L.library()].join('|') }],
  [/^accueil\.sections\.routines$/, { s: 'full', noKey: true, all: ['Programme deux jours'], check: radioChecked(tTraining('sectionProgram')) }],
  [/^accueil\.sections\.cycle$/, { s: 'full', noKey: true, all: [/Semaine 1 sur 5/], check: radioChecked(tTraining('sectionProgram')) }],
  [/^accueil\.sections\.materiel$/, { s: 'full', steps: MATERIEL, noKey: true, all: ['Garage perso'] }],
  [/^accueil\.sections\.(journal|cardio|bibliotheque)$/, { s: 'empty' }],
  [/^accueil\.etats\.chargement$/, { s: 'trainingLoading', check: () => screen.queryAllByRole('status').some((n) => n.textContent === tTraining('loading')) }],
  [/^accueil\.etats\.(erreur|reessayer)$/, { s: 'trainingFails' }],
  // Carte Séance au-dessus des onglets
  [/^carte\.erreur\.(titre|message|reessayer)$/, { s: 'cardFails' }],
  [/^carte\.cycle\.semaine$/, { s: 'full', all: [/Semaine 1 sur 5/] }],
  [/^carte\.cycle\.decharge$/, { s: 'deload' }],
  [/^carte\.repos\.(titre|etat|prochaine)$/, { s: 'rest' }],
  // TODAY-0321 : « Autre séance… » est dans le menu ⋯ « Séance du jour ».
  [/^carte\.repos\.autre$/, { s: 'rest', steps: [CARD_MENU] }],
  [/^carte\.jour\.nom$/, { s: 'full', all: ['Mardi — Tirage'] }],
  [/^carte\.jour\.meta$/, { s: 'full', all: [/4 exercices/] }],
  [/^carte\.jour\.(tableau|col-rang|col-exercice|col-cible|col-charge|charge-absente|entrer)$/, { s: 'full', layouts: ['pc'], all: ['Rowing à la barre'] }],
  [/^carte\.jour\.(liste|lancer)$/, { s: 'full', layouts: ['mobile'], all: ['Rowing à la barre'] }],
  // Jour de 4 exercices, 3 montrés : « + 1 exercice » (forme au singulier de la même clé).
  [/^carte\.jour\.plus$/, { s: 'full', layouts: ['mobile'], noKey: true, all: ['Rowing à la barre', T('sessionTodayMoreOne')] }],
  [/^carte\.jour\.erreur-depart$/, { s: 'startFails', steps: [press(/^(Lancer la séance|Saisir la séance ici)$/)] }],
  [/^carte\.jour\.autre$/, { s: 'full', steps: [CARD_MENU] }],
  [/^carte\.ouverte\.(titre|reprendre)$/, { s: 'open' }],
  [/^carte\.ouverte\.nom$/, { s: 'open', noKey: true, all: ['Lundi — Poussée'] }],
  [/^carte\.ouverte\.series$/, { s: 'open', all: [/0\s*\/\s*6/] }],
  [/^carte\.vide\.commencer$/, { s: 'nocycle' }],
  // Programme › Routines
  [/^routines\.actions\./, { s: 'full', steps: [PROG] }],
  [/^routines\.messages\.notice$/, { s: 'full', steps: [PROG, press(tTraining('addProgram')), ADD_FIRST_PROGRAM], all: [/ajouté/] }],
  [/^routines\.messages\.erreur$/, { s: 'routineOpenFails', steps: EDITOR }],
  [/^routines\.programmes\.aide$/, { s: 'full', steps: [PROG, press(tTraining('addProgram')), path(info(tTraining('programsTitle')))] }],
  [/^routines\.programmes\.carte-nom$/, { s: 'full', steps: [PROG, press(tTraining('addProgram'))], check: () => screen.queryAllByRole('button', { name: /^Ajouter « .+ »$/ }).length >= 2 }],
  [/^routines\.programmes\.carte-incompatible$/, { s: 'bodyweight', steps: [PROG, press(tTraining('addProgram'))], noKey: true, all: [/exercices? demandent? du matériel absent/] }],
  [/^routines\.programmes\./, { s: 'full', steps: [PROG, press(tTraining('addProgram'))] }],
  [/^routines\.liste\.titre$/, { s: 'full', steps: [PROG] }],
  [/^routines\.liste\.vide$/, { s: 'empty', steps: [PROG] }],
  [/^routines\.liste\.ligne$/, { s: 'full', steps: [PROG], all: ['Programme deux jours'], noKey: true, check: () => screen.queryAllByRole('button', { name: /Programme deux jours[^]*Programme/ }).length > 0 }],
  [/^routines\.liste\.menu$/, { s: 'full', layouts: ['pc'], steps: [PROG, async () => void fireEvent.contextMenu(await screen.findByRole('button', { name: /^Programme deux jours/ }))], check: () => screen.queryAllByRole('menuitem', { name: tTraining('openItem') }).length > 0, noKey: true }],
  [/^routines\.editeur\.message$/, { s: 'full', steps: [PROG, press(tTraining('addProgram')), ADD_FIRST_PROGRAM], all: [/ajouté/] }],
  [/^routines\.editeur\.erreur$/, { s: 'full', steps: [...EDITOR, type(tTraining('routineName'), ''), press(tTraining('saveRoutine'))] }],
  [/^routines\.editeur\.quitter-dialogue$/, { s: 'full', steps: [...EDITOR, type(tTraining('routineName'), 'Autre nom'), press(tTraining('backToRoutines'))] }],
  [/^routines\.editeur\.retirer-dialogue$/, { s: 'full', steps: [...EDITOR, async (user) => user.click((await screen.findAllByRole('button', { name: tTraining('remove') }))[0] as HTMLElement)] }],
  [/^routines\.editeur\.supprimer-dialogue$/, { s: 'full', steps: [...EDITOR, press(tTraining('deleteRoutine'))] }],
  [/^routines\.editeur\.annonce-ordre$/, { s: 'full', steps: [...EDITOR, async (user) => user.click((await screen.findAllByRole('button', { name: tTraining('moveDown') }))[0] as HTMLElement)] }],
  [/^routines\.(jour|ligne)\.poignee$/, { s: 'full', layouts: ['pc'], steps: EDITOR }],
  [/^routines\.jour\.vide$/, { s: 'full', steps: [...EDITOR, press(tTraining('addDay'))] }],
  [/^routines\.jour\.circuit-form$/, { s: 'full', steps: [...EDITOR, async (user) => user.click((await screen.findAllByRole('button', { name: tTraining('sessionGroup') }))[0] as HTMLElement)] }],
  [
    /^routines\.jour\.circuit-(entete|degrouper)$/,
    {
      s: 'full',
      steps: [
        ...EDITOR,
        async (user) => user.click((await screen.findAllByRole('button', { name: tTraining('sessionGroup') }))[1] as HTMLElement),
        async (user) => {
          for (const box of (await screen.findAllByRole('checkbox')).slice(0, 2)) await user.click(box);
        },
        press(C('fr.circuit#create')),
      ],
    },
  ],
  [/^routines\.ligne\.nom$/, { s: 'full', steps: EDITOR, all: ['Rowing à la barre', 'Développé couché à la barre'] }],
  [/^routines\.ligne\.inconnu$/, { s: 'full', steps: EDITOR }],
  [/^routines\.ligne\.incompatible$/, { s: 'bodyweight', steps: EDITOR }],
  [/^routines\.(editeur|jour|ligne)\./, { s: 'full', steps: EDITOR }],
  [/^routines\.selecteur\./, { s: 'full', steps: [...EDITOR, async (user) => user.click((await screen.findAllByRole('button', { name: tTraining('addExercise') }))[0] as HTMLElement)] }],
  // Programme › Routines › Importer
  [/^import\.entete\.message$/, { s: 'full', steps: [...READY, press('Créer la routine')], all: [C('fr.programImport#created')] }],
  [/^import\.entete\.erreur$/, { s: 'writeFails', steps: [...READY, press('Créer la routine')], all: [C('fr.programImport#createError')], check: () => screen.queryAllByRole('alert').length > 0 }],
  [/^import\.entete\.(retour|titre)$/, { s: 'full', steps: IMPORT }],
  [/^import\.saisie\.(intro|guide|confidentialite)$/, { s: 'full', steps: [...IMPORT, path(info(C('fr.programImport#title').source.replace(/\\/g, '')))] }],
  [/^import\.saisie\.pdf-confidentialite$/, { s: 'full', steps: [...IMPORT, path(info(C('fr.pdfImport#pdf').source.replace(/\\/g, '')))] }],
  // Le bouton « Lire une photo » est l'étiquette du champ fichier : sonde sur le champ réel qu'elle nomme.
  [/^import\.saisie\.photo$/, { s: 'ocr', steps: IMPORT, noKey: true, check: () => screen.queryByLabelText(tImport('photo')) instanceof HTMLInputElement }],
  [/^import\.saisie\.photo-etat$/, { s: 'ocr', steps: [...IMPORT, async () => void fireEvent.change(screen.getByLabelText(tImport('photo')), { target: { files: [new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], 'programme.jpg', { type: 'image/jpeg' })] } })], noKey: true, all: [tImport('photoNone')] }],
  [/^import\.saisie\.pdf-echec$/, { s: 'pdfFails', steps: IMPORT }],
  [/^import\.saisie\./, { s: 'full', steps: IMPORT }],
  [/^import\.apercu\.aide$/, { s: 'full', steps: [...PREVIEW, path(info(C('fr.programImport#previewTitle').source.replace(/\\/g, '')))] }],
  [/^import\.apercu\.rien$/, { s: 'full', steps: [...IMPORT, type('Texte du programme', 'Rien ???'), press('Analyser le texte')] }],
  // Raison du blocage : « n exercices à choisir (ou à retirer) avant la création » (clé blockedMany, même élément), bouton Créer désactivé.
  [/^import\.apercu\.bloque$/, { s: 'full', steps: PREVIEW, noKey: true, all: [C('fr.programImport#blockedMany')], check: () => (screen.queryByRole('button', { name: tImport('create') }) as HTMLButtonElement | null)?.disabled === true }],
  [/^import\.apercu\.exercice$/, { s: 'full', steps: PREVIEW, all: ['Développé couché'] }],
  [/^import\.apercu\.rejetees$/, { s: 'full', steps: PREVIEW, all: ['Truc illisible'] }],
  [/^import\.apercu\./, { s: 'full', steps: PREVIEW }],
  [/^import\.selecteur\.bloc$/, { s: 'full', steps: [...PREVIEW, async (user) => user.click((await screen.findAllByRole('button', { name: /^Choisir/ }))[0] as HTMLElement)] }],
  // Programme › Cycle
  [/^cycle\.entete\.titre$/, { s: 'full', steps: [PROG] }],
  [/^cycle\.entete\.doublons$/, { s: 'duplicates', steps: [PROG] }],
  [/^cycle\.etats\.chargement$/, { s: 'cycleLoading', steps: [PROG], check: () => screen.queryAllByRole('status').some((n) => C('fr.trainingCycle#loading').test(n.textContent ?? '')) }],
  [/^cycle\.etats\.erreur$/, { s: 'cycleFails', steps: [PROG] }],
  [/^cycle\.etats\.ecriture$/, { s: 'writeFails', steps: [PROG, press(C('fr.trainingCycle#pause'))] }],
  [/^cycle\.aucun\.statut$/, { s: 'nocycle', steps: [PROG] }],
  [/^cycle\.aucun\.intro$/, { s: 'nocycle', steps: [PROG, path(info(C('fr.trainingCycle#title').source))] }],
  [/^cycle\.formulaire\.sans-routine$/, { s: 'empty', steps: [PROG] }],
  [/^cycle\.formulaire\.illimite-aide$/, { s: 'nocycle', steps: [PROG, press(C('fr.trainingCycle#unlimited'), 'radio'), path(info(C('fr.trainingCycle#weeksLabel').source))] }],
  [/^cycle\.formulaire\.montee$/, { s: 'nocycle', steps: [PROG, press('4 semaines', 'radio')] }],
  [/^cycle\.formulaire\.montee-aide$/, { s: 'nocycle', steps: [PROG, press('4 semaines', 'radio'), path(info(C('fr.trainingCycle#rampUpLabel').source))] }],
  [/^cycle\.formulaire\.debut$/, { s: 'nocycle', steps: [PROG], all: [C('fr.trainingCycle#startToday'), /Lundi prochain \(16 novembre\)/] }],
  [/^cycle\.formulaire\.retour$/, { s: 'finished', steps: [PROG, press(C('fr.trainingCycle#change'))], all: [/Lundi prochain/] }],
  [/^cycle\.formulaire\./, { s: 'nocycle', steps: [PROG] }],
  [/^cycle\.bilan\.retour$/, { s: 'full', steps: [PROG, press(C('fr.trainingCycle#finish'))] }],
  [/^cycle\.bilan\.repeter-aide$/, { s: 'finished', steps: [PROG, path(info(C('fr.trainingCycle#repeat').source))] }],
  [/^cycle\.bilan\.regenerer-aide$/, { s: 'finished', steps: [PROG, path(info(C('fr.trainingCycle#regenerate').source))] }],
  [/^cycle\.bilan\.texte$/, { s: 'finished', steps: [PROG], all: ['Programme deux jours'] }],
  [/^cycle\.bilan\./, { s: 'finished', steps: [PROG] }],
  [/^cycle\.pause\.aide$/, { s: 'paused', steps: [PROG, path(info(C('fr.trainingCycle#resume').source))] }],
  [/^cycle\.pause\.(semaine-legere|reprendre-leger|reprendre-normal)$/, { s: 'pausedLong', steps: [PROG, press(tCycleText('resume'))] }],
  [/^cycle\.pause\./, { s: 'paused', steps: [PROG], all: [/5 novembre/] }],
  [/^cycle\.avenir\./, { s: 'future', steps: [PROG], all: [/16 novembre/] }],
  [/^cycle\.actif\.semaine$/, { s: 'full', steps: [PROG], noKey: true, all: ['Semaine 1 sur 5 · Programme deux jours'] }],
  [/^cycle\.actif\.plan$/, { s: 'full', steps: [PROG], all: [/répétitions en réserve/] }],
  [/^cycle\.actif\.montee$/, { s: 'rampUp', steps: [PROG, path(info(C('fr.trainingCycle#title').source))] }],
  [/^cycle\.actif\.rir-isolation$/, { s: 'isolation', steps: [PROG, path(info(C('fr.trainingCycle#title').source))] }],
  [/^cycle\.actif\.prochaines-note$/, { s: 'nextWeeks', steps: [PROG, path(info(C('fr.trainingCycle#title').source))], all: [/celui-ci garde 5 semaines/] }],
  [/^cycle\.actif\.(priorite|portee)$/, { s: 'full', steps: [PROG, path(info(C('fr.trainingCycle#title').source))] }],
  [/^cycle\.actif\.semaines-dialogue$/, { s: 'rest', steps: [PROG, press('6 semaines', 'radio')] }],
  [/^cycle\.actif\.anticiper-(texte|confirmer|annuler)$/, { s: 'week2', steps: [PROG, press(C('fr.trainingCycle#anticipate'))] }],
  [/^cycle\.actif\.anticiper$/, { s: 'week2', steps: [PROG] }],
  [/^cycle\.actif\./, { s: 'full', steps: [PROG] }],
  // Journal (inchangé)
  [/^journal\.liste\.notice$/, { s: 'full', steps: [...DETAIL, press(tTraining('historyDelete')), async (user) => user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: tTraining('delete') }))] }],
  [/^journal\.liste\.chargement$/, { s: 'historyLoading', steps: JOURNAL, check: () => screen.queryAllByRole('status').some((n) => n.textContent === tTraining('loading')) }],
  [/^journal\.liste\.erreur$/, { s: 'historyFails', steps: JOURNAL }],
  [/^journal\.liste\.vide$/, { s: 'empty', steps: JOURNAL }],
  [/^journal\.liste\.ligne$/, { s: 'full', steps: JOURNAL, all: ['Lundi — Poussée', /\d+ kg/] }],
  [/^journal\.liste\.menu$/, { s: 'full', layouts: ['pc'], steps: [...JOURNAL, async () => void fireEvent.contextMenu(await screen.findByRole('button', { name: /^Lundi — Poussée/ }))], noKey: true, check: () => screen.queryAllByRole('menuitem', { name: tTraining('openItem') }).length > 0 }],
  [/^journal\.liste\.plus$/, { s: 'many', steps: JOURNAL }],
  [/^journal\.liste\./, { s: 'full', steps: JOURNAL }],
  [/^journal\.detail\.etats$/, { s: 'detailGone', steps: DETAIL }],
  [/^journal\.detail\.date$/, { s: 'full', steps: DETAIL, all: [/9 novembre/] }],
  [/^journal\.detail\.nom$/, { s: 'full', steps: DETAIL, all: ['Lundi — Poussée'] }],
  [/^journal\.detail\.records$/, { s: 'records', steps: DETAIL }],
  [/^journal\.detail\.notice$/, { s: 'full', steps: [...DETAIL, async (user) => user.click((await screen.findAllByRole('button', { name: tTraining('historyCorrect') }))[0] as HTMLElement), type(tTraining('sessionReps'), '9'), press(tTraining('historyCorrectSave'))], all: [/corrig/] }],
  [/^journal\.detail\.erreur$/, { s: 'fullWriteFails', steps: [...DETAIL, async (user) => user.click((await screen.findAllByRole('button', { name: tTraining('historyCorrect') }))[0] as HTMLElement), type(tTraining('sessionReps'), '9'), press(tTraining('historyCorrectSave'))] }],
  [/^journal\.detail\.exercice$/, { s: 'full', steps: DETAIL, all: ['Développé couché à la barre'] }],
  [/^journal\.serie\.ligne$/, { s: 'full', steps: DETAIL, noKey: true, all: [/60/, /8/] }],
  [/^journal\.serie\.correction$/, { s: 'full', steps: [...DETAIL, async (user) => user.click((await screen.findAllByRole('button', { name: tTraining('historyCorrect') }))[0] as HTMLElement)] }],
  [/^journal\.serie\.correction-mention$/, { s: 'full', steps: [...DETAIL, async (user) => user.click((await screen.findAllByRole('button', { name: tTraining('historyCorrect') }))[0] as HTMLElement), type(tTraining('sessionReps'), '9'), press(tTraining('historyCorrectSave'))] }],
  [/^journal\.deroule\.bloc$/, { s: 'full', steps: [...DETAIL, press(tTraining('historyTimeline'))] }],
  [/^journal\.detail\.supprimer-dialogue$/, { s: 'full', steps: [...DETAIL, press(tTraining('historyDelete'))], all: ['Lundi — Poussée'] }],
  [/^journal\.(detail|serie)\./, { s: 'full', steps: DETAIL }],
  // Cardio compact
  [/^cardio\.entete\.aide$/, { s: 'empty', steps: [...CARDIO, path(info(tCardio('formTitle')))] }],
  [/^cardio\.gps\.aide$/, { s: 'gpsIdle', layouts: ['mobile'], steps: [...CARDIO, path(info(tCardio('gpsTitle')))] }],
  [/^cardio\.gps\.(titre|demarrer)$/, { s: 'gpsIdle', layouts: ['mobile'], steps: CARDIO }],
  [/^cardio\.gps\.bloque$/, { s: 'gpsDenied', layouts: ['mobile'], steps: [...CARDIO, press(tCardio('gpsStart'))] }],
  [/^cardio\.gps\.(signal|distance|stats|trace|annonce|abandonner|arreter)$/, { s: 'gpsIdle', layouts: ['mobile'], steps: [...CARDIO, press(tCardio('gpsStart')), async () => { for (const i of [0, 1, 2]) { gps?.emit(fix(i)); db.clock.advance(30_000); } }], all: [/km/] }],
  [/^cardio\.gps\.interrompu$/, { s: 'gpsIdle', layouts: ['mobile'], steps: [...CARDIO, press(tCardio('gpsStart')), async () => gps?.emit(fix(0)), async () => gps?.emit({ kind: 'error', code: 'unavailable' }), async () => void db.clock.advance(120_000), async () => gps?.emit({ kind: 'error', code: 'unavailable' })], noKey: true, all: [C('fr.cardio#gpsLost')] }],
  [/^cardio\.gps\.brouillon$/, { s: 'gpsIdle', layouts: ['mobile'], steps: [...CARDIO, async () => void vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('plein'); }), press(tCardio('gpsStart')), async () => gps?.emit(fix(0))] }],
  [/^cardio\.gps\.(repris|reprendre)$/, { s: 'gpsRecovered', layouts: ['mobile'], steps: CARDIO }],
  [/^cardio\.gps\.en-attente$/, { s: 'gpsStopped', layouts: ['mobile'], steps: [...CARDIO, type(tCardio('notesLabel'), 'note en cours'), press(tCardio('gpsStop'))] }],
  [/^cardio\.formulaire\.titre$/, { s: 'empty', steps: CARDIO }],
  [/^cardio\.formulaire\.duree-aide$/, { s: 'empty', steps: [...CARDIO, path(info(tCardio('durationLabel')))] }],
  [/^cardio\.formulaire\.ressenti$/, { s: 'empty', steps: CARDIO, check: () => { const g = screen.getByRole('group', { name: tCardio('rpeLabel') }); return within(g).getAllByRole('button').map((b) => b.textContent).join(',') === '1,2,3,4,5,6,7,8,9,10'; } }],
  [/^cardio\.formulaire\.ressenti-aide$/, { s: 'empty', steps: [...CARDIO, path(info(tCardio('rpeLabel')))] }],
  [/^cardio\.formulaire\.annuler$/, { s: 'full', steps: [...CARDIO, press(C('fr.cardio#editAria'))] }],
  // Date et heure : champs natifs (sans rôle ARIA) ; sonde sur le champ réel nommé par son étiquette, valeur du jour remplie.
  [/^cardio\.formulaire\.date$/, { s: 'empty', steps: CARDIO, noKey: true, check: () => (screen.queryByLabelText(tCardio('dateLabel')) as HTMLInputElement | null)?.value === '2026-11-10' }],
  [/^cardio\.formulaire\.heure$/, { s: 'empty', steps: CARDIO, noKey: true, check: () => /^\d{2}:\d{2}$/.test((screen.queryByLabelText(tCardio('timeLabel')) as HTMLInputElement | null)?.value ?? '') }],
  [/^cardio\.formulaire\.message$/, { s: 'empty', steps: [...CARDIO, type(tCardio('durationLabel'), '30'), press(/^7$/), press(tCardio('save'))] }],
  [/^cardio\.formulaire\./, { s: 'empty', steps: CARDIO }],
  [/^cardio\.liste\.etats$/, { s: 'cardioFails', steps: CARDIO }],
  [/^cardio\.liste\.vide$/, { s: 'empty', steps: CARDIO }],
  [/^cardio\.liste\.ligne$/, { s: 'full', steps: CARDIO, noKey: true, all: [/45 min/, /7,5 km/, /152/] }],
  [/^cardio\.liste\.dialogue$/, { s: 'full', steps: [...CARDIO, press(C('fr.cardio#removeAria'))] }],
  [/^cardio\.liste\./, { s: 'full', steps: CARDIO }],
  // Bibliothèque
  [/^bibliotheque\.liste\.message$/, { s: 'full', steps: [...SHEET, press(tTraining('delete')), async (user) => user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: tTraining('delete') }))], noKey: true, all: [/supprimé/] }],
  [/^bibliotheque\.liste\.vide$/, { s: 'full', steps: [...LIB, type(tTraining('search'), 'zzzzzz')] }],
  [/^bibliotheque\.liste\.compte$/, { s: 'full', steps: LIB, noKey: true, all: [/\d+ exercices/] }],
  // Ligne : bouton nommé par l'exercice, « Personnalisé » dans sa description (aria-describedby).
  [/^bibliotheque\.liste\.ligne$/, { s: 'full', steps: LIB, noKey: true, all: [T('custom')], check: () => screen.queryByRole('button', { name: 'Tirage à la sangle', description: /Personnalisé/ }) !== null }],
  [/^bibliotheque\.liste\.menu$/, { s: 'full', layouts: ['pc'], steps: [...LIB, async () => void fireEvent.contextMenu(await screen.findByRole('button', { name: /^Tirage à la sangle/ }))], noKey: true, check: () => screen.queryAllByRole('menuitem', { name: tTraining('openItem') }).length > 0 }],
  [/^bibliotheque\.liste\.fiche-vide$/, { s: 'full', layouts: ['pc'], steps: LIB }],
  // Silhouettes décoratives pour les lecteurs d'écran (aria-hidden, le filtre « Groupe musculaire » les double) : libellés et zones réels.
  [/^bibliotheque\.filtres\.carte-corps$/, { s: 'full', steps: LIB, noKey: true, all: [T('bodyMapFront'), T('bodyMapBack')], check: () => document.querySelectorAll('.ct-training__bodymap .ct-training__zone').length >= 2 }],
  [/^bibliotheque\.(liste|filtres)\./, { s: 'full', steps: LIB }],
  [/^bibliotheque\.fiche\.titre$/, { s: 'full', steps: SHEET, noKey: true, check: () => headingNamed(/Tirage à la sangle/) }],
  [/^bibliotheque\.fiche\.(onglets|onglet-infos|onglet-instructions|onglet-historique)$/, { s: 'full', layouts: ['mobile'], steps: SHEET }],
  [/^bibliotheque\.fiche\.colonnes$/, { s: 'full', layouts: ['pc'], steps: SHEET }],
  [/^bibliotheque\.fiche\.instructions$/, { s: 'full', steps: [...SHEET, async (user) => { const t = screen.queryByRole('radio', { name: tTraining('sheetTabInstructions') }) ?? screen.queryByRole('tab', { name: tTraining('sheetTabInstructions') }); if (t) await user.click(t); }], all: ['Fixer la sangle'] }],
  [/^bibliotheque\.fiche\.(media|alternatives)$/, { s: 'full', steps: [...BENCH_SHEET, SHEET_INSTRUCTIONS] }],
  [/^bibliotheque\.fiche\.(faits|materiel)$/, { s: 'full', steps: [...SHEET, SHEET_INSTRUCTIONS] }],
  // Muscles : « Muscles sollicités » sur iPhone, « Muscles » sur PC (même bloc) ; liste réelle nommée.
  [/^bibliotheque\.fiche\.muscles$/, { s: 'full', steps: SHEET, noKey: true, check: () => screen.queryAllByRole('list', { name: /^Muscles( sollicités)?$/ }).some((l) => within(l).queryAllByRole('listitem').length > 0) }],
  [/^bibliotheque\.fiche\.(modifier|supprimer)$/, { s: 'full', steps: SHEET }],
  [/^bibliotheque\.chiffres\.erreur$/, { s: 'sheetFails', steps: SHEET }],
  [/^bibliotheque\.chiffres\.un-rm$/, { s: 'full', steps: [...LIB, press(/^Développé couché à la barre/)] }],
  [/^bibliotheque\.chiffres\.(record|tendance|seances)$/, { s: 'full', steps: [...LIB, press(/^Développé couché à la barre/)], noKey: true, all: [/60/] }],
  [/^bibliotheque\.retour-arriere\.bloc$/, { s: 'full', steps: [...LIB, press(/^Développé couché à la barre/), SHEET_HISTORY], noKey: true, all: [T('revertTitle'), T('revertNone')] }],
  [/^bibliotheque\.retour-arriere\.bouton$/, { s: 'revert', steps: [...LIB, press(/^Développé couché à la barre/), SHEET_HISTORY] }],
  [/^bibliotheque\.moteur\.titre$/, { s: 'full', steps: [...SHEET, SHEET_HISTORY] }],
  [/^bibliotheque\.moteur\.aide$/, { s: 'full', steps: [...TUNING, path(info(C('fr.trainingTuning#title').source))] }],
  [/^bibliotheque\.moteur\.message$/, { s: 'full', steps: [...TUNING, press(C('fr.trainingTuning#save'))], noKey: true, all: [C('fr.trainingTuning#saved')] }],
  // Champs : la plage par défaut est un texte d'aide du champ (pas un contrôle) ; champs réels présents.
  [/^bibliotheque\.moteur\.champs$/, { s: 'full', steps: TUNING, noKey: true, all: [C('fr.trainingTuning#defaultRange')], check: () => screen.queryAllByLabelText(lookup('fr.trainingTuning', 'deloadLoad') ?? '').length > 0 }],
  [/^bibliotheque\.moteur\./, { s: 'full', steps: TUNING }],
  [/^bibliotheque\.fiche\./, { s: 'full', steps: SHEET }],
  [/^bibliotheque\.formulaire\.erreur$/, { s: 'full', steps: [...LIB, press(tTraining('newExercise')), press(tTraining('saveExercise'))] }],
  [/^bibliotheque\.formulaire\./, { s: 'full', steps: [...LIB, press(tTraining('newExercise'))] }],
  // Matériel : ligne « › Matériel » de Programme jusqu'à PLUS-0324
  [/^materiel\.profils\.aide$/, { s: 'full', steps: MATERIEL }],
  [/^materiel\.profils\.ligne$/, { s: 'full', steps: MATERIEL, all: ['Garage perso'] }],
  [/^materiel\.profils\.titre$/, { s: 'full', steps: MATERIEL }],
  [/^materiel\.profil\.message$/, { s: 'full', steps: [...MATERIEL, press(/^Garage perso/), press(tTraining('activate'))], noKey: true, all: [T('activated')] }],
  [/^materiel\.profil\.titre$/, { s: 'full', steps: [...MATERIEL, press(/^Garage perso/)], noKey: true, check: () => headingNamed(/Garage perso/) }],
  [/^materiel\.profil\.(activer|modifier|supprimer)$/, { s: 'full', steps: [...MATERIEL, press(/^Garage perso/)] }],
  [/^materiel\.profil\.illisible$/, { s: 'unreadable', steps: [...MATERIEL, press(/^Garage perso/)] }],
  [/^materiel\.profil\.lecture-seule$/, { s: 'full', steps: MATERIEL }],
  [/^materiel\.(profil|inventaire)\./, { s: 'full', steps: MATERIEL }],
  [/^materiel\.formulaire\.erreur$/, { s: 'full', steps: [...MATERIEL, press(/^Garage perso/), press(tTraining('editProfile')), type(tTraining('profileName'), ''), press(tTraining('saveProfile'))], noKey: true, all: [T('errorProfileName')], check: () => screen.queryAllByRole('alert').length > 0 }],
  [/^materiel\.formulaire\./, { s: 'full', steps: [...MATERIEL, press(/^Garage perso/), press(tTraining('editProfile'))] }],
];

function planFor(e: InventoryElement): Plan | null {
  const id = e.id.replace(/^entrainement\./, '');
  for (const [re, plan] of RULES) if (re.test(id)) return plan;
  return null;
}
const layoutsOf = (e: InventoryElement, p: Plan): Layout[] => {
  const base: Layout[] = e.plateforme === 'iphone' ? ['mobile'] : e.plateforme === 'pc' ? ['pc'] : ['mobile', 'pc'];
  return base.filter((l) => p.layouts === undefined || p.layouts.includes(l));
};
/** Sonde par défaut, selon le type d'élément : le contrôle réel, le titre réel, ou le texte rendu. */
function keyProbe(e: InventoryElement): (() => boolean) | null {
  const regs = keysOf(e).map(keyRegex);
  if (regs.length === 0) return null;
  if (e.type === 'action') return () => regs.every((r) => controlNamed(r));
  if (e.type === 'onglet') return () => regs.every((r) => screen.queryAllByRole('radio', { name: r }).length > 0 || screen.queryAllByRole('tab', { name: r }).length > 0);
  if (e.type === 'titre') return () => regs.every((r) => headingNamed(r) || textHas(r));
  if (e.type === 'navigation') return () => regs.every((r) => controlNamed(r));
  return () => regs.every((r) => textHas(r));
}

beforeAll(async () => {
  // Blocs à la demande préchargés : un import froid dans jsdom dépasse le délai d'une sonde.
  await Promise.all([import('./cycle/CycleView'), import('./history/HistoryView'), import('../cardio/CardioView'), import('./import/ProgramImportView')]);
}, 60_000);
beforeEach(() => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  setGeolocation(null);
  gps = null;
  localStorage.removeItem(GPS_DRAFT_KEY);
  (globalThis as Record<string, unknown>)['__CT_FAKE_OCR__'] = undefined;
  await db?.close();
});

async function prepare(s: ScenarioId, layout: Layout): Promise<DataAccess> {
  db = await openBaseDb(DEVICE, NOW);
  viewport(layout);
  const sc: Scenario = SC[s];
  if (sc.gps) {
    gps = fakeGps(sc.gps);
    setGeolocation(gps.geo);
  }
  if (sc.draft) {
    const start = Date.parse(NOW) - 600_000;
    // Brouillon écrit par l'écrivain réel (tracé encodé comme l'app l'écrit) : relu au montage comme après une fermeture.
    expect(writeGpsDraft({ startMs: start, savedMs: start + 300_000, stoppedMs: sc.draft === 'stopped' ? start + 300_000 : null, distanceM: 1200, truncated: false, points: [] })).toBe(true);
  }
  if (sc.ocr) {
    // Faux moteur « Vision » de la façade : moteur principal présent (sans `vision`, aucun moteur et le bouton n'est pas rendu).
    (globalThis as Record<string, unknown>)['__CT_FAKE_OCR__'] = { vision: { lines: sc.ocr.map((text) => ({ text })) } };
    // jsdom n'a pas de décodeur d'image : la réduction est sautée.
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('jsdom')));
  }
  await sc.seed?.();
  at(NOW);
  return sc.fault ? faulty(db.data, sc.fault) : db.data;
}

describe('Entraînement : chaque élément de l’inventaire se retrouve dans le nouvel écran (TRAIN-0323)', () => {
  it('chaque élément hors écran de séance a une sonde ; seuls les éléments de l’écran de séance (SEANCE-0323) sont hors de cette garde', () => {
    expect(ELEMENTS.filter((e) => planFor(e) === null).map((e) => e.id)).toEqual([]);
    expect(ELEMENTS.filter((e) => keysOf(e).length === 0 && planFor(e)?.all === undefined && planFor(e)?.check === undefined).map((e) => e.id)).toEqual([]);
    // Écran de séance plein (SEANCE-0323) : séance active, départ, séance proposée, remplacement d'exercice, résumé de fin ; rien d'autre.
    const sessionBlocks = /^entrainement\.(seance|depart|proposee|remplacer|resume)\./;
    expect(inventory.elements.length - ELEMENTS.length).toBe(inventory.elements.filter((e) => sessionBlocks.test(e.id)).length);
    expect(inventory.elements.filter((e) => e.onglet_actuel === SESSION_SCREEN && !sessionBlocks.test(e.id)).map((e) => e.id)).toEqual([]);
  });

  const cases = ELEMENTS.flatMap((e) => {
    const plan = planFor(e);
    return plan === null ? [] : layoutsOf(e, plan).map((layout) => [e.id, layout, e, plan] as const);
  }).sort((a, b) => Number(a[3].s === 'pdfFails') - Number(b[3].s === 'pdfFails'));
  it.each(cases)('%s (%s)', async (_id, layout, element, plan) => {
    const data = await prepare(plan.s, layout);
    const user = createUser();
    const sc: Scenario = SC[plan.s];
    if (sc.pdfFails) await mountPdfFails(layout, data);
    else mount(layout, data, sc.route);
    await screen.findByRole('heading', { name: tTraining('title') }, { timeout: 3000 });
    for (const step of plan.steps ?? []) await step(user);
    const probes: (() => boolean | Promise<boolean>)[] = [];
    const key = plan.noKey ? null : keyProbe(element);
    if (key) probes.push(key);
    for (const p of plan.all ?? []) probes.push(() => textHas(p));
    if (plan.check) probes.push(plan.check);
    expect(probes.length).toBeGreaterThan(0);
    const ok = await eventually(async () => {
      for (const probe of probes) if (!(await probe())) return false;
      return true;
    });
    expect(ok, `${element.id} (${layout}) : absent du nouvel écran`).toBe(true);
    if (sc.pdfFails) {
      vi.doUnmock('./import/PdfReader');
      vi.resetModules();
    }
  }, 60_000);
});

describe('Entraînement : quatre onglets, tenant en 440 px, aucune consigne d’une autre plateforme', () => {
  it.each(['mobile', 'pc'] as const)('%s : Programme, Journal, Cardio, Bibliothèque ; anciennes routes routines / cycle / matériel ouvrent Programme', async (layout) => {
    const data = await prepare('full', layout);
    mount(layout, data);
    const bar = await screen.findByRole('radiogroup', { name: tTraining('sectionsLabel') });
    expect(within(bar).getAllByRole('radio').map((r) => r.textContent)).toEqual([L.program(), L.journal(), L.cardio(), L.library()]);
    expect(bar.closest('[data-scroll]')).toBeNull();
    const host = document.createElement('div');
    host.innerHTML = `<div role="tablist">${[L.program(), L.journal(), L.cardio(), L.library()].map((l) => `<span role="tab">${l}</span>`).join('')}</div>`;
    expect(expectTabsFit(host, 440)).toBe('estimated');
    for (const screenId of ['routines', 'cycle', 'equipment'] as const) {
      act(() => useNavigationStore.getState().navigate({ tab: 'training', screen: screenId } as Route));
      expect(screen.getByRole('radio', { name: L.program(), checked: true })).toBeInTheDocument();
    }
    expect(await screen.findByRole('button', { name: new RegExp(`^${tTraining('sectionEquipment')}`), expanded: true })).toBeInTheDocument();
    if (layout === 'mobile') expect(domText()).not.toMatch(/Alt\s*\+|clic droit|double-clic/);
  });
});
