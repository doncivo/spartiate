import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { DEFAULT_GENERATION_CONFIG } from '../../domain/training/config';
import { declareInjury } from '../../domain/training/injuries';
import { createMesocycleSpec } from '../../domain/training/mesocycle';
import type { RoutineInput } from '../../domain/training';
import type { Contributor, RecoveryDayOutput, RecoveryDaySummary } from '../../domain/recovery';
import type { DeviceId, LocalDate, LocalTime } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { t } from '../../i18n';
import { formatTodayEyebrow, tToday } from '../../i18n/todayText';
import { tInjuries } from '../../i18n/injuriesText';
import { tNutrition } from '../../i18n/nutritionText';
import { tRecovery } from '../../i18n/recoveryText';
import { tRecoveryFactors } from '../../i18n/recoveryFactorsText';
import { tSupplements } from '../../i18n/supplementsText';
import { tTodayPc } from '../../i18n/todayPcText';
import { tTraining } from '../../i18n/trainingText';
import { tTracking } from '../../i18n/trackingText';
import { PC_MEDIA_QUERY } from '../../ui';
import { tDisclosure } from '../../i18n/uiDisclosureText';
import { openPath } from '../../ui/testing/openPath';
import { createUser } from '../../ui/testing/user';
import { quickAddDraft, saveManualTarget } from '../nutrition/useCases';
import type { SyncEngineService } from '../../platform/sync/types';
import type { BackupService } from '../../platform/backup';
import { AppContainerProvider } from './AppContainerContext';
import { AppStatusBanner } from './AppStatusBanner';
import { createAppContainer } from './container';
import { lazyScreen } from './lazyScreens';
import { PcTopBar, SidebarSyncCard } from './ShellChrome';
import { INITIAL_NAVIGATION, TABS, useNavigationStore } from './navigation';
import { SHORTCUTS } from './shortcuts';
import { useAppStatusStore } from './appStatus';
import { TodayScreen } from './TodayScreen';
import { preloadTodayBlocks } from './todayTestPreload';
import { TrainingProgress } from '../progress/TrainingProgress';

/**
 * TODAY-0321 (D-1012, D-1013, D-1020, D-1030) : garde DOM « rien ne disparaît » d'Aujourd'hui. Pour chacun des éléments de
 * docs/refonte/inventaire/aujourdhui.json, sur iPhone (disposition mobile, os ios) et sur PC (disposition pc), le test rend le nouvel écran
 * sur une base SQLite réelle, ouvre le chemin ›, ⓘ ou ⋯ de l'élément (`openPath`) et vérifie sa présence :
 *  - élément de texte : le texte du catalogue (`cle` de l'inventaire, paramètres remplacés par « n'importe quoi ») est dans le DOM ;
 *  - autre élément (`cle` nulle) : sonde écrite ici ;
 *  - élément déplacé hors d'Aujourd'hui (Constance, Pas) : présence vérifiée à la cible (Progrès, bloc « Check-in du matin ») ;
 *  - cible pas encore livrée (Progrès › Force, Plus › État de l'app, Constance en calendrier : PROG-0322, PLUS-0324) : l'élément reste
 *    accessible derrière « Semaine, records et état » sur PC, jusqu'à la livraison de sa cible (aucune donnée ne disparaît entre-temps).
 * Chaque élément de l'inventaire doit avoir une sonde : un élément sans sonde fait échouer le test.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003b1' as DeviceId;
const NOW = '2026-11-10T09:00:00.000Z'; // mardi 10 novembre 2026
const TODAY = '2026-11-10' as LocalDate;
const u = (n: number): string => `7d3c2b00-0000-4000-8000-${String(n).padStart(12, '0')}`;

type Layout = 'mobile' | 'pc';
type ScenarioId = 'full' | 'deload' | 'empty' | 'learning' | 'abstain' | 'rest' | 'done' | 'nocycle' | 'open' | 'stale' | 'oldSummary' | 'phoneNoSummary' | 'overtarget' | 'failedProfile' | 'failedCards' | 'startFails' | 'trouble' | 'ackFails' | 'takeFails' | 'targetOnly' | 'injuryFails' | 'injuryWorse' | 'factorFails' | 'stepsPending' | 'recoveryPending' | 'stepsFails' | 'recordsFail';

interface InventoryElement {
  readonly id: string;
  readonly cle: string | readonly string[] | null;
  readonly plateforme: 'les-deux' | 'iphone' | 'pc';
  readonly cible: string;
}
const inventory = JSON.parse(readFileSync(resolve(__dirname, '../../../docs/refonte/inventaire/aujourdhui.json'), 'utf8')) as { readonly elements: readonly InventoryElement[] };

// --- Textes : résolution des clés `<module>#<chemin>` de l'inventaire en regex (paramètres remplacés par « n'importe quoi »). ---
const modules = import.meta.glob('../../i18n/fr*.ts', { eager: true }) as Record<string, Record<string, unknown>>;
function lookup(module: string, path: string): string | null {
  const mod = modules[`../../i18n/${module}.ts`];
  if (mod === undefined) return null;
  for (const value of Object.values(mod)) {
    if (typeof value !== 'object' || value === null) continue;
    const direct = (value as Record<string, unknown>)[path];
    if (typeof direct === 'string') return direct;
    let node: unknown = value;
    for (const part of path.split('.')) node = typeof node === 'object' && node !== null ? (node as Record<string, unknown>)[part] : undefined;
    if (typeof node === 'string') return node;
  }
  return null;
}
const SPACES = /[\u00A0\u202F\u2009]/g;
const norm = (text: string): string => text.replace(SPACES, ' ').replace(/\s+/g, ' ').trim();
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function templateRegex(template: string): RegExp {
  const parts = norm(template).split(/\{\w+\}/);
  return new RegExp(parts.map(escapeRe).join('[^]*?'));
}
/** Variantes singulier / pluriel d'une clé (`xOne`) : le scénario peut rendre l'une ou l'autre. */
function keyRegexes(cle: string): RegExp[] {
  const [module, path] = cle.split('#') as [string, string];
  const out: RegExp[] = [];
  // Clés composées par tonalité (`hrv_up`) : le scénario peut rendre l'une des trois.
  const paths = /_(up|flat|down)$/.test(path) ? ['up', 'flat', 'down'].map((x) => path.replace(/_(up|flat|down)$/, `_${x}`)) : [path];
  for (const variant of paths.flatMap((p) => [p, p.endsWith('One') ? p.slice(0, -3) : `${p}One`])) {
    const text = lookup(module, variant);
    if (text !== null && norm(text) !== '') out.push(templateRegex(text));
  }
  return out;
}
const keysOf = (e: InventoryElement): string[] => (e.cle === null ? [] : Array.isArray(e.cle) ? [...e.cle] : [e.cle as string]);

/** Texte visible du DOM, étiquettes accessibles comprises (cadrans, barres). */
function domText(): string {
  const labels = Array.from(document.body.querySelectorAll('[aria-label]')).map((n) => n.getAttribute('aria-label') ?? '');
  return norm(`${document.body.textContent ?? ''} ${labels.join(' ')}`);
}
async function seen(patterns: readonly (RegExp | string)[], timeout = 4000): Promise<boolean> {
  try {
    await waitFor(
      () => {
        const text = domText();
        if (!patterns.some((p) => (typeof p === 'string' ? text.includes(norm(p)) : p.test(text)))) throw new Error('absent');
      },
      { timeout },
    );
    return true;
  } catch {
    return false;
  }
}

// --- Scénarios : données synthétiques seulement. ---
const GOOD: Contributor[] = [
  { key: 'hrv', value: -2, weight: 0.7, unusual: true } as Contributor,
  { key: 'resting_hr', value: -2, weight: 0.3, unusual: true } as Contributor,
  { key: 'sleep', value: 0.9, weight: null },
];
const summary = (patch: Partial<RecoveryDaySummary> = {}): RecoveryDaySummary => ({
  day: TODAY,
  level: 'C',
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
  learningNights: 10,
  contributors: GOOD,
  explanationKeys: ['exertion_cardio_not_counted', 'sleep_short'],
  computedAt: '2026-11-10T07:00:00.000Z',
  ...patch,
});
const line = (id: number, exerciseId: string, exerciseName: string) => ({ id: u(id), exerciseId, exerciseName, sets: 3, repMin: 8, repMax: 10, rir: null, restSec: 120, position: id % 10 });
const program = (weekdays: (number | null)[]): RoutineInput => ({
  id: u(1),
  name: 'Programme deux jours',
  mode: 'programme',
  days: [
    { id: u(10), name: 'Lundi — Poussée', dayOrder: 1, weekday: weekdays[0] ?? null, exercises: [line(20, 'bench-press-barbell', 'Développé couché à la barre')] },
    { id: u(11), name: 'Mardi — Tirage', dayOrder: 2, weekday: weekdays[1] ?? null, exercises: [line(21, 'bench-press-barbell', 'Développé couché à la barre'), line(22, 'row-barbell', 'Rowing à la barre'), line(23, 'bench-press-barbell', 'Développé couché à la barre'), line(24, 'row-barbell', 'Rowing à la barre')] },
  ] as RoutineInput['days'],
});

let db: TestDb;
const seeds = {
  profile: async () => (await db.data.repos.profile()).save({ sex: 'male', heightCm: 178, birthYear: 1990, goal: 'gain', experience: 'intermediate' }, 2026),
  weights: async (n: number) => {
    const repo = await db.data.repos.bodyWeights();
    for (let i = 0; i < n; i += 1) {
      const day = new Date(Date.UTC(2026, 10, 10 - (n - 1 - i))).toISOString().slice(0, 10) as LocalDate;
      await repo.saveManual({ date: day, kg: 81 + (i % 3) / 10, timezone: 'Europe/Paris' }, TODAY);
    }
  },
  recovery: async (s: RecoveryDaySummary) => {
    const output: RecoveryDayOutput = { summary: s, muscles: [] };
    await (await db.data.repos.recovery()).saveDay(output);
  },
  imported: async (at: string) => (await db.data.repos.recoverySamples()).recordImport({ type: 'hrv', importedAt: at, newestSampleAt: null, added: 1, duplicates: 0, rejected: 0 }),
  steps: async () => {
    const samples = await db.data.repos.recoverySamples();
    const input = (day: string, value: number) => ({ type: 'pas' as const, startAt: `${day}T12:00:00.000Z`, endAt: `${day}T12:00:00.000Z`, value, stage: null, source: 'pas.csv' });
    await samples.upsertTotals([input('2026-11-08', 6000), input('2026-11-10', 8000)], '2026-11-10T08:00:00.000Z');
    await samples.recordImport({ type: 'pas', importedAt: '2026-11-10T08:00:00.000Z', newestSampleAt: '2026-11-10T12:00:00.000Z', added: 2, duplicates: 0, rejected: 0 });
  },
  nutrition: async (kcalEaten: number | null, restPlan: boolean) => {
    // Niveau d'activité renseigné : la dépense (TDEE) est estimée, sa base est affichée.
    await db.data.repos.settings.set('nutrition.prefs', { activity: 'moderate', style: 'collaborative', goal: { kind: 'maintain' }, checkInWeekday: 1 } as never);
    await saveManualTarget(db.data, {
      weekStart: '2026-11-08' as LocalDate,
      target: { kcal: 2400, proteinG: 170, fatG: 75, carbG: 261 },
      lowFloorConfirmed: false,
      ...(restPlan ? { restPlan: { rest: { kcal: 2200, proteinG: 170, fatG: 70, carbG: 220 }, trainingDays: [1, 2, 4, 5, 6] } } : {}),
    } as never);
    await (await db.data.repos.mealEntries()).create(quickAddDraft({ date: TODAY, time: '08:00' as LocalTime, name: 'Petit-déjeuner', kcal: kcalEaten as number, proteinG: 96, fatG: 48, carbG: 150 }));
  },
  supplements: async () => {
    const repo = await db.data.repos.supplements();
    for (const [name, time] of [['Créatine', '08:00'], ['Zinc', '20:00'], ['Oméga 3', '12:00']] as const) await repo.create({ name, dose: 5, unit: 'g', times: [time as LocalTime], days: 127, active: true });
  },
  injury: async () => {
    const r = declareInjury({ v: 1, items: [] }, { id: 'g1', muscleId: 'chest', patterns: [], startedOn: '2026-10-20' as LocalDate, note: null }, '2026-11-10' as LocalDate);
    if (!r.ok) throw new Error(r.issue);
    await db.data.repos.settings.set('training.injuries', r.value);
  },
  notes: async () => {
    await (await db.data.repos.measurements()).save(TODAY, 'note_fatigue', 6);
    await (await db.data.repos.recoveryFactors()).save('2026-11-09' as LocalDate, { factors: ['alcohol'], none: false });
  },
  cycle: async (weekdays: (number | null)[], startDate: string, closeMonday: boolean) => {
    await db.data.transaction(async (r) => (await r.trainingRoutines()).create(program(weekdays)));
    const spec = createMesocycleSpec({ routineId: u(1), startDate: startDate as LocalDate, weeks: 5 }, DEFAULT_GENERATION_CONFIG);
    if (spec === null) throw new Error('spec');
    await db.data.transaction(async (r) => (await r.mesocycles()).start(spec, { today: spec.startDate }));
    if (closeMonday) {
      db.clock.set(Date.parse('2026-11-09T08:00:00.000Z'));
      const repo = await db.data.repos.workouts();
      const w = await repo.start({ source: 'routine', routineId: u(1), dayId: u(10) });
      for (const s of w.sets) await repo.validateSet(s.id, { reps: 8, loadKg: 60 });
      await db.data.transaction(async (r) => (await r.workouts()).close(w.id));
      db.clock.set(Date.parse(NOW));
    }
  },
  /** Séance ouverte sans cycle ; `at` : instant de son début. */
  openWorkout: async (at: string) => {
    await db.data.transaction(async (r) => (await r.trainingRoutines()).create(program([null, null])));
    db.clock.set(Date.parse(at));
    await db.data.transaction(async (r) => (await r.workouts()).start({ source: 'routine', routineId: u(1), dayId: u(10) }));
    db.clock.set(Date.parse(NOW));
  },
  trouble: async () => {
    await db.data.repos.settings.set('notifications.actionTrouble', { v: 1, failed: true, days: [TODAY], lost: true } as never);
  },
  doneToday: async () => {
    const repo = await db.data.repos.workouts();
    const w = await repo.start({ source: 'routine', routineId: u(1), dayId: u(11) });
    for (const s of w.sets) await repo.validateSet(s.id, { reps: 8, loadKg: 60 });
    await db.data.transaction(async (r) => (await r.workouts()).close(w.id));
  },
};

type Seed = (phone: boolean) => Promise<void>;
const SCENARIOS: Record<ScenarioId, Seed> = {
  full: async (phone) => {
    await seeds.profile();
    await seeds.weights(15);
    await seeds.recovery(summary({ day: '2026-11-09' as LocalDate, computedAt: '2026-11-09T07:00:00.000Z' }));
    await seeds.recovery(summary());
    await seeds.nutrition(1416, true);
    await seeds.supplements();
    await seeds.injury();
    await seeds.notes();
    await seeds.cycle([1, 2], '2026-11-09', true);
    if (phone) {
      await seeds.imported('2026-11-10T08:00:00.000Z');
      await seeds.steps();
    }
  },
  deload: async () => {
    await seeds.profile();
    await seeds.cycle([1, 2], '2026-10-12', false);
  },
  empty: async () => undefined,
  learning: async () => {
    await seeds.profile();
    await seeds.weights(3);
    await seeds.recovery(summary({ recovery: null, abstainReason: 'baseline_incomplete', learningNights: 3, contributors: [] }));
  },
  abstain: async () => {
    await seeds.profile();
    await seeds.recovery(summary({ recovery: null, abstainReason: 'measure_missing_hrv', sleepMinutes: null, sleepScore: null, hrvMs: null, restingHr: null, exertion: 0, targetZone: null, contributors: [], explanationKeys: [] }));
  },
  rest: async () => {
    await seeds.profile();
    await seeds.cycle([4, 5], '2026-11-09', false);
  },
  done: async () => {
    await seeds.profile();
    await seeds.cycle([1, 2], '2026-11-09', false);
    await seeds.doneToday();
  },
  nocycle: async () => {
    await seeds.profile();
  },
  open: async () => {
    await seeds.profile();
    await seeds.openWorkout('2026-11-10T07:00:00.000Z');
  },
  stale: async () => {
    await seeds.profile();
    await seeds.openWorkout('2026-11-05T07:00:00.000Z');
  },
  oldSummary: async () => {
    await seeds.profile();
    await seeds.recovery(summary({ day: '2026-11-06' as LocalDate, computedAt: '2026-11-06T07:00:00.000Z' }));
    await seeds.imported('2026-11-06T07:00:00.000Z');
  },
  phoneNoSummary: async () => {
    await seeds.profile();
    await seeds.imported('2026-11-10T08:00:00.000Z');
  },
  overtarget: async () => {
    await seeds.profile();
    await seeds.nutrition(3000, false);
  },
  failedProfile: async () => undefined,
  failedCards: async () => {
    await seeds.profile();
  },
  startFails: async () => {
    await seeds.profile();
    await seeds.cycle([1, 2], '2026-11-09', false);
  },
  trouble: async () => {
    await seeds.profile();
    await seeds.supplements();
    await seeds.trouble();
  },
  ackFails: async () => {
    await seeds.profile();
    await seeds.supplements();
    await seeds.trouble();
  },
  targetOnly: async () => {
    await seeds.profile();
    await saveManualTarget(db.data, { weekStart: '2026-11-08' as LocalDate, target: { kcal: 2400, proteinG: 170, fatG: 75, carbG: 261 }, lowFloorConfirmed: false } as never);
  },
  injuryWorse: async () => {
    await seeds.profile();
    await seeds.injury();
  },
  injuryFails: async () => {
    await seeds.profile();
    await seeds.injury();
  },
  factorFails: async () => {
    await seeds.profile();
  },
  stepsPending: async () => {
    await seeds.profile();
  },
  recoveryPending: async () => {
    await seeds.profile();
  },
  stepsFails: async () => {
    await seeds.profile();
  },
  recordsFail: async () => {
    await seeds.profile();
    await seeds.cycle([1, 2], '2026-11-09', true);
  },
  takeFails: async () => {
    await seeds.profile();
    await seeds.supplements();
  },
};

function viewport(layout: Layout): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === PC_MEDIA_QUERY && layout === 'pc', media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}
/** Sauvegardes disponibles, aucune faite : « jamais » (carte État du PC). */
const noBackups = { available: () => true, list: () => Promise.resolve({ versions: [] }) } as unknown as BackupService;
/** Synchro configurée, à jour (ligne d'en-tête de l'iPhone) : fausse source d'état, sans moteur. */
function fakeSync(): SyncEngineService {
  const self = { deviceId: DEVICE, platform: 'ios', self: true, lastReadAt: null, status: 'active' };
  const status = { phase: 'idle', lastSyncAt: '2026-11-10T08:55:00.000Z', folderLabel: null, devices: [self], pendingFiles: [], conflictsThisWeek: 0, progress: null };
  return { status: () => status, subscribe: () => () => undefined } as unknown as SyncEngineService;
}
const containerOf = (layout: Layout, data = db.data, sync?: SyncEngineService, backups?: BackupService) =>
  createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data, platform: { runtime: 'web', os: layout === 'mobile' ? 'ios' : 'other' }, ...(sync ? { sync } : {}), ...(backups ? { backups } : {}) });
const mount = (layout: Layout, data = db.data, sync?: SyncEngineService, backups?: BackupService) =>
  render(
    <AppContainerProvider container={containerOf(layout, data, sync, backups)}>
      <TodayScreen />
    </AppContainerProvider>,
  );

// --- Chemins ›, ⓘ et ⋯ (noms accessibles), écrits avec les textes du catalogue. ---
const info = (subject: string): string => `ⓘ ${subject}`;
const row = (title: string): string => `› ${title}`;
const P = {
  checkin: () => row(tToday('checkinTitle')),
  recoInfo: () => info(tRecovery('title')),
  recoDetails: () => row(tRecovery('detailsTitle')),
  // CARTE-0340 (D-1243) : carte du corps de la récupération, chargée à l'ouverture de « Par muscle ».
  recoMuscles: () => row('Par muscle'),
  sleepInfo: () => info(tRecovery('sleepLabel')),
  unusualInfo: () => info(tRecoveryFactors('unusualTitle')),
  nutriInfo: () => info(tNutrition('cardTitle')),
  nutriDetails: () => row(tNutrition('cardDetails')),
  addMeal: () => row(tNutrition('cardPlusMeal')),
  weightInfo: () => info(tToday('weightEyebrow')),
  weightCurve: () => row(tToday('weightCurveTitle')),
  notesInfo: () => info(tTracking('ratingsTitle')),
  factorsInfo: () => info(tRecoveryFactors('factorsInfoSubject')),
  injuryInfo: () => info(tInjuries('checkinTitle')),
  stepsInfo: () => info(tTracking('stepsGoalTitle')),
  sessionMenu: () => `⋯ ${tTraining('sessionTodayEyebrow')}`,
  pcDetails: () => row(tTodayPc('detailsTitle')),
  welcomeInfo: () => info(tToday('welcomeEyebrow')),
  stepInfo: (k: 'stepProfile' | 'stepWeight' | 'stepPc') => () => info(tToday(k)),
};
type PathFn = () => string;

interface Plan {
  readonly s: ScenarioId;
  readonly path?: readonly PathFn[];
  /** Textes attendus (un seul suffit) ; à défaut, ceux des clés de l'inventaire. */
  readonly has?: readonly (RegExp | string)[];
  readonly layouts?: readonly Layout[];
  /** Geste avant la vérification. */
  readonly act?: (user: ReturnType<typeof createUser>) => Promise<void>;
  /** Vérification propre à l'élément (absence, ordre, composant d'une autre cible). */
  readonly check?: () => Promise<boolean> | boolean;
  /** Vérifié par un test à part (autre écran) : hors de la boucle des scénarios. */
  readonly own?: boolean;
}
const RULES: readonly (readonly [RegExp, Plan])[] = [
  // En-tête, ordre, chargement
  [/^aujourdhui\.ordre\./, { s: 'full', check: () => inOrderEventually([tTraining('sessionTodayEyebrow'), tRecovery('title'), tNutrition('cardTitle'), tSupplements('cardTitle'), tToday('checkinTitle'), tToday('weightEyebrow')]) }],
  [/^aujourdhui\.entete\.(titre)$/, { s: 'full' }],
  [/^aujourdhui\.entete\.date$/, { s: 'full', has: [formatTodayEyebrow(TODAY)] }],
  [/^aujourdhui\.entete\.chargement$/, { s: 'full', check: () => screen.queryByRole('heading', { name: tToday('title') }) !== null }],
  [/^aujourdhui\.entete\.(echec|reessayer)$/, { s: 'failedProfile' }],
  // Premier usage (Bienvenue, trois réglages)
  [/^aujourdhui\.bienvenue\.carte$/, { s: 'nocycle', layouts: ['mobile'], has: [tToday('welcomeEyebrow')] }],
  [/^aujourdhui\.bienvenue\.texte$/, { s: 'nocycle', layouts: ['mobile'], path: [P.welcomeInfo] }],
  [/^aujourdhui\.bienvenue\./, { s: 'nocycle', layouts: ['mobile'] }],
  [/^aujourdhui\.reglages\.profil-aide$/, { s: 'nocycle', layouts: ['mobile'], path: [P.stepInfo('stepProfile')] }],
  [/^aujourdhui\.reglages\.pesee-aide$/, { s: 'nocycle', layouts: ['mobile'], path: [P.stepInfo('stepWeight')] }],
  [/^aujourdhui\.reglages\.pc-aide$/, { s: 'nocycle', layouts: ['mobile'], path: [P.stepInfo('stepPc')] }],
  // Bouton de la prochaine étape : son libellé dépend de la première étape non faite (ici la pesée).
  [/^aujourdhui\.reglages\.action$/, { s: 'nocycle', layouts: ['mobile'], has: [tToday('actionProfile'), tToday('actionWeight'), tToday('actionPc')] }],
  [/^aujourdhui\.reglages\./, { s: 'nocycle', layouts: ['mobile'] }],
  // Séance du jour
  [/^aujourdhui\.seance\.carte$/, { s: 'full', has: [tTraining('sessionTodayEyebrow')] }],
  // Chaque autre élément de la carte est cherché par son propre texte (clé de l'inventaire).
  // « Semaine {week} sur {total} » : les paramètres deviennent des chiffres (pas `[^]*?`, que « Semaine, records et état » du PC suffirait à satisfaire).
  [/^aujourdhui\.seance\.semaine-cycle$/, { s: 'full', has: [/Semaine \d+ sur \d+/] }],
  [/^aujourdhui\.seance\.(meta|exercices-iphone|cible-series|lancer|saisir-ici)$/, { s: 'full' }],
  [/^aujourdhui\.seance\.titre-jour$/, { s: 'full' }],
  [/^aujourdhui\.seance\.nom$/, { s: 'full', has: ['Mardi — Tirage'] }],
  [/^aujourdhui\.seance\.exercices-plus$/, { s: 'full', layouts: ['mobile'], has: [/\+ ?1 exercice|1 autre exercice|et 1/] }],
  [/^aujourdhui\.seance\.tableau-pc$/, { s: 'full', has: ['Rowing à la barre'] }],
  [/^aujourdhui\.seance\.charge$/, { s: 'full', has: [/\d[\d ,]* kg/] }],
  [/^aujourdhui\.seance\.charge-manquante$/, { s: 'full', layouts: ['pc'] }],
  [/^aujourdhui\.seance\.decharge$/, { s: 'deload' }],
  [/^aujourdhui\.seance\.autre$/, { s: 'full', path: [P.sessionMenu], has: [tTraining('sessionOther')] }],
  [/^aujourdhui\.seance\.titre-seance$/, { s: 'nocycle' }],
  [/^aujourdhui\.seance\.commencer$/, { s: 'nocycle' }],
  [/^aujourdhui\.seance\.repos-(titre|prochaine)$/, { s: 'rest' }],
  [/^aujourdhui\.seance\.faite-(titre|prochaine)$/, { s: 'done' }],
  [/^aujourdhui\.seance\.ouverte-nom$/, { s: 'open', has: [tTraining('sessionFree'), 'Lundi — Poussée'] }],
  [/^aujourdhui\.seance\.(titre-en-cours|ouverte-series|reprendre)$/, { s: 'open' }],
  [/^aujourdhui\.seance\.(erreur-demarrage)$/, { s: 'startFails', act: async (user) => user.click(await screen.findByRole('button', { name: /Lancer la séance|Saisir la séance ici/ })) }],
  [/^aujourdhui\.seance\.(echec-lecture|reessayer)$/, { s: 'failedCards' }],
  // Chargement : « rien n'est rendu » tant que la lecture dure, relevé juste après le montage (avant toute lecture).
  [/^aujourdhui\.seance\.chargement$/, { s: 'full', check: () => earlyNoSession }],
  // Constance : déplacée vers Progrès › Séances, vérifiée à part (test « D-1020 »).
  [/^aujourdhui\.constance\./, { s: 'full', own: true }],
  // Nutrition
  [/^aujourdhui\.nutrition\.(carte|kcal|inconnu)$/, { s: 'full' }],
  [/^aujourdhui\.nutrition\.kcal-depasse$/, { s: 'overtarget' }],
  [/^aujourdhui\.nutrition\.(type-jour|etat-journee)$/, { s: 'full', path: [P.nutriInfo] }],
  [/^aujourdhui\.nutrition\.(vide|sans-cible|definir-cible)$/, { s: 'empty' }],
  [/^aujourdhui\.nutrition\.(ajouter|recents|ouvrir-journal)$/, { s: 'full', path: [P.addMeal] }],
  [/^aujourdhui\.nutrition\.chargement-echec$/, { s: 'failedCards', has: [tNutrition('cardLoadFailed')] }],
  [/^aujourdhui\.macros\.barres$/, { s: 'full', path: [P.nutriDetails], check: () => document.querySelector('.ct-today__macro-bar') !== null }],
  [/^aujourdhui\.macros\.(liste|proteines|glucides|lipides)$/, { s: 'full', path: [P.nutriDetails] }],
  // Cible sans entrée : la ligne P / G / L est masquée (D-1013, « — » en liste), l'état vide « Rien de saisi » la remplace.
  [/^aujourdhui\.macros\.inconnu$/, { s: 'targetOnly', check: async () => (await seen([tNutrition('emptyToday')])) && screen.queryByRole('list', { name: tTodayPc('macrosLabel') }) === null }],
  // Base du calcul : formule, transition ou mesurée, selon les pesées et les repas de la base.
  [/^aujourdhui\.depense\.base$/, { s: 'full', path: [P.nutriDetails], has: ['formula', 'blend', 'measured'].flatMap((b) => keyRegexes('fr.nutrition#tdeeBasis' + b[0]?.toUpperCase() + b.slice(1))) }],
  // Sans pesée ni niveau d'activité : « pas encore estimée ».
  [/^aujourdhui\.depense\.manquante$/, { s: 'targetOnly', layouts: ['pc'], path: [P.nutriDetails] }],
  [/^aujourdhui\.(depense)\./, { s: 'full', path: [P.nutriDetails] }],
  // Compléments
  [/^aujourdhui\.complements\.heure$/, { s: 'full', has: ['08:00'] }],
  [/^aujourdhui\.complements\.vide$/, { s: 'empty', check: () => screen.queryByRole('heading', { name: tSupplements('cardTitle') }) === null }],
  [/^aujourdhui\.complements\.(notif-echec|notif-perdue|compris)$/, { s: 'trouble', layouts: ['mobile'] }],
  [/^aujourdhui\.complements\.compris-echec$/, { s: 'ackFails', layouts: ['mobile'], act: async (user) => user.click(await screen.findByRole('button', { name: tSupplements('actionTroubleAck') })) }],
  [/^aujourdhui\.complements\.gerer$/, { s: 'full', has: [tSupplements('manage')] }],
  [/^aujourdhui\.complements\.erreur-ecriture$/, { s: 'takeFails', act: async (user) => user.click((await screen.findAllByRole('checkbox', { name: /Créatine/ }))[0] as HTMLElement) }],
  [/^aujourdhui\.complements\./, { s: 'full' }],
  // Gêne : check-in du matin
  [/^aujourdhui\.gene\.explication$/, { s: 'full', path: [P.checkin, P.injuryInfo] }],
  [/^aujourdhui\.gene\.pire$/, { s: 'injuryWorse', path: [P.checkin], act: async (user) => user.click(await screen.findByRole('button', { name: tInjuries('answerWorse') })) }],
  [/^aujourdhui\.gene\.echec$/, { s: 'injuryFails', path: [P.checkin], act: async (user) => user.click(await screen.findByRole('button', { name: tInjuries('answerBetter') })) }],
  [/^aujourdhui\.gene\./, { s: 'full', path: [P.checkin] }],
  // Poids
  [/^aujourdhui\.poids\.(vide|vide-aide)$/, { s: 'empty', layouts: ['pc'], path: [P.weightInfo], has: [tToday('weightEmpty'), tToday('weightEmptyHint')] }],
  [/^aujourdhui\.poids\.absent-iphone$/, { s: 'empty', layouts: ['mobile'], has: [tToday('weightEmpty')] }],
  [/^aujourdhui\.poids\.compte$/, { s: 'learning', path: [P.weightInfo] }],
  [/^aujourdhui\.poids\.courbe$/, { s: 'full', path: [P.weightCurve], check: () => document.querySelector('.ct-today__chart') !== null }],
  [/^aujourdhui\.poids\.tendance$/, { s: 'full', has: [tToday('trendLearning'), tToday('trendNotComputed')] }],
  [/^aujourdhui\.poids\.(date-source)$/, { s: 'full', path: [P.weightInfo] }],
  [/^aujourdhui\.poids\.(profil)$/, { s: 'full', path: [P.weightCurve] }],
  [/^aujourdhui\.poids\./, { s: 'full' }],
  // Valeurs inhabituelles : alerte en tête de Récupération
  [/^aujourdhui\.inhabituel\.(intro|avertissement)$/, { s: 'full', path: [P.unusualInfo] }],
  [/^aujourdhui\.inhabituel\./, { s: 'full' }],
  // Récupération
  // État de chargement : la lecture de la récupération ne se termine jamais, le texte du chargement est affiché.
  [/^aujourdhui\.recup\.par-muscle$/, { s: 'full' }],
  [/^aujourdhui\.recup\.par-muscle-sans-seance$/, { s: 'full', path: [P.recoMuscles] }],
  [/^aujourdhui\.recup\.chargement$/, { s: 'recoveryPending' }],
  [/^aujourdhui\.recup\.(echec|reessayer)$/, { s: 'failedCards' }],
  [/^aujourdhui\.recup\.(vide-iphone|ouvrir-sante)$/, { s: 'empty', layouts: ['mobile'] }],
  [/^aujourdhui\.recup\.vide-iphone-aide$/, { s: 'empty', layouts: ['mobile'], path: [P.recoInfo] }],
  [/^aujourdhui\.recup\.sans-resume-iphone$/, { s: 'phoneNoSummary', layouts: ['mobile'] }],
  [/^aujourdhui\.recup\.sans-resume-iphone-aide$/, { s: 'phoneNoSummary', layouts: ['mobile'], path: [P.recoInfo] }],
  [/^aujourdhui\.recup\.vide-pc$/, { s: 'empty', layouts: ['pc'] }],
  [/^aujourdhui\.recup\.vide-pc-aide$/, { s: 'empty', layouts: ['pc'], path: [P.recoInfo] }],
  [/^aujourdhui\.recup\.perime$/, { s: 'oldSummary', has: [...keyRegexes('fr.recovery#staleImport'), ...keyRegexes('fr.recovery#staleSummary')] }],
  [/^aujourdhui\.recup\.jour-resume$/, { s: 'oldSummary', path: [P.recoInfo] }],
  [/^aujourdhui\.recup\.(apprentissage)$/, { s: 'learning' }],
  [/^aujourdhui\.recup\.(apprentissage-aide)$/, { s: 'learning', path: [P.recoInfo] }],
  [/^aujourdhui\.recup\.(abstention)$/, { s: 'abstain' }],
  [/^aujourdhui\.recup\.(base-construction|qualite|zone-phrase|explications|avertissement)$/, { s: 'full', path: [P.recoInfo] }],
  [/^aujourdhui\.recup\.(exertion|zone-cible)$/, { s: 'full', path: [P.recoDetails] }],
  [/^aujourdhui\.recup\.exertion-aucune$/, { s: 'abstain', path: [P.recoDetails] }],
  [/^aujourdhui\.recup\.sommeil-besoin$/, { s: 'full', path: [P.sleepInfo] }],
  [/^aujourdhui\.recup\.sommeil-non-mesure$/, { s: 'abstain' }],
  [/^aujourdhui\.recup\.(carte|score|sommeil|sommeil-part|contributeurs-titre|contrib-hrv|contrib-fc|contrib-sommeil)$/, { s: 'full' }],
  // Pas : déplacés vers le check-in du matin (et Progrès › Activité pour la semaine)
  // Moyenne : les pas sont connus sur deux jours seulement, le texte est celui de la moyenne partielle.
  [/^aujourdhui\.recup\.pas-moyenne$/, { s: 'full', layouts: ['mobile'], path: [P.checkin], has: [...keyRegexes('fr.recovery#stepsAverage'), ...keyRegexes('fr.recovery#stepsAveragePartial')] }],
  [/^aujourdhui\.recup\.pas-(titre|jour)$/, { s: 'full', layouts: ['mobile'], path: [P.checkin] }],
  [/^aujourdhui\.recup\.pas-aucun$/, { s: 'phoneNoSummary', layouts: ['mobile'], path: [P.checkin] }],
  [/^aujourdhui\.recup\.pas-pc$/, { s: 'full', layouts: ['pc'], path: [P.checkin] }],
  // Journal d'hier, suivis du jour, notes du matin : check-in du matin
  [/^aujourdhui\.facteurs\.aide$/, { s: 'full', path: [P.checkin, P.factorsInfo] }],
  [/^aujourdhui\.facteurs\.etat$/, { s: 'full' }],
  [/^aujourdhui\.facteurs\.echec$/, { s: 'factorFails', path: [P.checkin], act: async (user) => user.click(await screen.findByRole('checkbox', { name: tRecoveryFactors('factor_alcohol') })) }],
  [/^aujourdhui\.facteurs\./, { s: 'full', path: [P.checkin] }],
  [/^aujourdhui\.suivis\.(carte)$/, { s: 'full', has: [tToday('checkinTitle')] }],
  [/^aujourdhui\.suivis\.chargement$/, { s: 'stepsPending', path: [P.checkin] }],
  [/^aujourdhui\.suivis\.(echec|reessayer)$/, { s: 'stepsFails', path: [P.checkin] }],
  [/^aujourdhui\.suivis\.pas-barre$/, { s: 'full', layouts: ['mobile'], path: [P.checkin], check: () => screen.queryByRole('progressbar') !== null }],
  [/^aujourdhui\.suivis\.pas-inconnu$/, { s: 'phoneNoSummary', layouts: ['mobile'], path: [P.checkin, P.stepsInfo] }],
  [/^aujourdhui\.suivis\.pas-pc$/, { s: 'full', layouts: ['pc'], path: [P.checkin, P.stepsInfo] }],
  [/^aujourdhui\.suivis\.pas-atteint$/, { s: 'full', layouts: ['mobile'], path: [P.checkin] }],
  [/^aujourdhui\.suivis\./, { s: 'full', path: [P.checkin] }],
  [/^aujourdhui\.notes\.(aide|fatigue-echelle|sommeil-echelle)$/, { s: 'full', path: [P.checkin, P.notesInfo] }],
  [/^aujourdhui\.notes\.etat$/, { s: 'full' }],
  [/^aujourdhui\.notes\.(echec-lecture|echec-ecriture)$/, { s: 'failedCards', path: [P.checkin] }],
  [/^aujourdhui\.notes\./, { s: 'full', path: [P.checkin] }],
  // Colonne PC : repartie
  [/^aujourdhui\.pc\.echec-colonne$/, { s: 'failedCards', layouts: ['pc'], has: [tTodayPc('sideFailed'), tNutrition('cardLoadFailed')] }],
  [/^aujourdhui\.pc\.donnee-manquante$/, { s: 'full', layouts: ['pc'], path: [P.pcDetails], has: [tTodayPc('lastExportMissing')] }],
  [/^aujourdhui\.records\.ligne$/, { s: 'full', layouts: ['pc'], path: [P.pcDetails], check: async () => document.querySelector('.ct-today__record') !== null || seen([tTodayPc('recordsMissing')]) }],
  [/^aujourdhui\.semaine\.jours$/, { s: 'full', layouts: ['pc'], path: [P.pcDetails], has: [tTodayPc('weekDone'), tTodayPc('weekNone')] }],
  [/^aujourdhui\.records\.echec$/, { s: 'recordsFail', layouts: ['pc'], path: [P.pcDetails] }],
  [/^aujourdhui\.etat\.jamais$/, { s: 'full', layouts: ['pc'], path: [P.pcDetails], has: [tToday('never')] }],
  [/^aujourdhui\.(semaine|records|etat)\./, { s: 'full', layouts: ['pc'], path: [P.pcDetails] }],
  // Synchro
  [/^aujourdhui\.synchro\.non-configuree$/, { s: 'nocycle', has: [tToday('syncNotConfigured')] }],
  [/^aujourdhui\.synchro\.ligne$/, { s: 'full', layouts: ['mobile'], has: [/À jour|à jour/] }],
];

/** Éléments de la coquille (barre, bandeaux, raccourcis) : rendus à part, la coquille étant commune à tous les écrans. */
function isShell(id: string): boolean {
  return /^aujourdhui\.(bandeau|carte|raccourci|coquille)\./.test(id) || id === 'aujourdhui.entete.date-pc';
}
const STATUS_OF: Record<string, readonly [Parameters<ReturnType<typeof useAppStatusStore.getState>['setStatus']>[0], { readonly detail?: string; readonly message?: string; readonly onAction?: () => void; readonly more?: number }]> = {
  'aujourdhui.bandeau.signature': ['signingExpiry', { detail: 'soon' }],
  'aujourdhui.bandeau.synchro-probleme': ['syncTrouble', { more: 1 }],
  'aujourdhui.bandeau.synchro-voir': ['syncTrouble', { onAction: () => undefined }],
  'aujourdhui.bandeau.maj-requise': ['updateRequired', {}],
  'aujourdhui.bandeau.attente-icloud': ['waitingIcloud', {}],
  'aujourdhui.bandeau.synchro-en-cours': ['syncing', {}],
  'aujourdhui.bandeau.hors-ligne': ['offline', {}],
  'aujourdhui.bandeau.region': ['offline', {}],
};

function planFor(e: InventoryElement): Plan | undefined {
  return RULES.find(([re]) => re.test(e.id))?.[1];
}

// --- Aides de vérification ---
function inOrder(titles: readonly string[]): boolean {
  const headings = Array.from(document.querySelectorAll('h2, h3, [role="heading"], button')).map((n) => norm(n.textContent ?? ''));
  let from = 0;
  for (const title of titles) {
    const at = headings.findIndex((h, i) => i >= from && h.startsWith(norm(title)));
    if (at < 0) return false;
    from = at + 1;
  }
  return true;
}
/** Ordre des blocs : les blocs à la demande arrivent l'un après l'autre, l'ordre est jugé une fois tous là. */
async function inOrderEventually(titles: readonly string[]): Promise<boolean> {
  try {
    await waitFor(
      () => {
        if (!inOrder(titles)) throw new Error('ordre');
      },
      { timeout: 4000 },
    );
    return true;
  } catch {
    return false;
  }
}
async function progressConstancy(): Promise<boolean> {
  cleanup();
  render(
    <AppContainerProvider container={containerOf('pc')}>
      <TrainingProgress />
    </AppContainerProvider>,
  );
  return seen([/Constance/]);
}
/** Relevé juste après le montage : aucune carte Séance avant la fin de sa lecture. */
let earlyNoSession = false;
async function reset(user: ReturnType<typeof createUser>): Promise<void> {
  for (const close of screen.queryAllByRole('button', { name: tDisclosure('close') })) await user.click(close);
  const active = document.activeElement;
  if (active instanceof HTMLElement) await act(async () => void active.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
}

beforeAll(() => preloadTodayBlocks(NOW, false), 60_000);
beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, NOW);
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  for (const kind of ['offline', 'syncing', 'waitingIcloud', 'syncTrouble', 'signingExpiry', 'updateRequired'] as const) useAppStatusStore.getState().setStatus(kind, null);
  await db.close();
});

function failing(s: ScenarioId): typeof db.data {
  if (s === 'failedProfile') {
    vi.spyOn(db.data.repos, 'profile').mockRejectedValue(new Error('base illisible'));
    return db.data;
  }
  if (s === 'failedCards') {
    for (const name of ['workouts', 'recovery', 'mealEntries', 'supplements', 'measurements', 'recoveryFactors', 'bodyWeights'] as const) {
      if (name === 'bodyWeights') continue;
      vi.spyOn(db.data.repos, name).mockRejectedValue(new Error('base illisible'));
    }
    return db.data;
  }
  if (s === 'startFails' || s === 'ackFails') return { ...db.data, transaction: () => Promise.reject(new Error('écriture refusée')) } as typeof db.data;
  const wrap = <K extends Exclude<keyof typeof db.data.repos, 'settings'>>(name: K, method: string): void => {
    const real = (db.data.repos[name] as unknown as () => Promise<object>).bind(db.data.repos);
    vi.spyOn(db.data.repos as unknown as Record<string, () => Promise<object>>, name as string).mockImplementation((async () => new Proxy(await real(), { get: (target, key, receiver) => (key === method ? () => Promise.reject(new Error('écriture refusée')) : Reflect.get(target, key, receiver) as unknown) })) as never);
  };
  if (s === 'injuryFails') wrap('injuries', 'save');
  if (s === 'factorFails') wrap('recoveryFactors', 'save');
  if (s === 'recordsFail') wrap('workouts', 'summary');
  if (s === 'recoveryPending') {
    vi.spyOn(db.data.repos, 'recovery').mockImplementation(() => new Promise(() => undefined));
    return db.data;
  }
  if (s === 'stepsFails' || s === 'stepsPending') {
    const settings = db.data.repos.settings as unknown as { get: (key: string) => Promise<unknown> };
    const real = settings.get.bind(settings);
    vi.spyOn(settings, 'get').mockImplementation((key: string) => (key === 'today.prefs' ? (s === 'stepsFails' ? Promise.reject(new Error('base illisible')) : new Promise(() => undefined)) : real(key)));
  }
  if (s === 'takeFails') {
    const real = db.data.repos.supplements.bind(db.data.repos);
    vi.spyOn(db.data.repos, 'supplements').mockImplementation(async () => {
      const repo = await real();
      return new Proxy(repo, { get: (target, key) => (key === 'setTaken' ? () => Promise.reject(new Error('écriture refusée')) : Reflect.get(target, key)) });
    });
  }
  return db.data;
}

describe('TODAY-0321 : chaque élément de l’inventaire d’Aujourd’hui reste accessible (D-1012)', () => {
  it('chaque élément de l’inventaire a une sonde (aucun oublié) et chaque sonde a un texte ou une vérification', () => {
    const missing = inventory.elements.filter((e) => !isShell(e.id) && planFor(e) === undefined).map((e) => e.id);
    expect(missing).toEqual([]);
    const blind = inventory.elements.filter((e) => {
      if (isShell(e.id)) return false;
      const plan = planFor(e);
      return plan !== undefined && plan.own !== true && plan.has === undefined && plan.check === undefined && keysOf(e).flatMap(keyRegexes).length === 0;
    });
    expect(blind.map((e) => e.id)).toEqual([]);
  });

  const scenarios = Array.from(new Set(RULES.filter(([, plan]) => plan.own !== true).map(([, plan]) => plan.s)));
  /** Éléments d'un scénario, regroupés par chemin : chaque chemin est ouvert une seule fois, ses éléments relevés ensemble. */
  const concerned = (s: ScenarioId, layout: Layout): InventoryElement[] =>
    inventory.elements.filter((e) => {
      if (isShell(e.id)) return false;
      const plan = planFor(e);
      if (plan === undefined || plan.own === true || plan.s !== s) return false;
      if (plan.layouts !== undefined && !plan.layouts.includes(layout)) return false;
      return e.plateforme === 'les-deux' || (e.plateforme === 'iphone') === (layout === 'mobile');
    });
  describe.each(['mobile', 'pc'] as const)('%s', (layout) => {
    it.each(scenarios)('scénario %s : chaque élément concerné est trouvé au bout de son chemin', async (s) => {
      const elements = concerned(s, layout);
      if (elements.length === 0) return;
      viewport(layout);
      await SCENARIOS[s](layout === 'mobile');
      const user = createUser();
      const data = failing(s);
      // Un seul rendu par scénario.
      mount(layout, data, layout === 'mobile' && s === 'full' ? fakeSync() : undefined, layout === 'pc' && s === 'full' ? noBackups : undefined);
      earlyNoSession = screen.queryByRole('region', { name: tTraining('sessionTodayEyebrow') }) === null;
      expect(await screen.findByRole('heading', { name: tToday('title') })).toBeInTheDocument();
      const failures: string[] = [];
      // Attente bornée par chemin ouvert : au-delà, un élément absent est relevé sans attendre.
      let budget = 0;
      const look = async (patterns: readonly (RegExp | string)[]): Promise<boolean> => {
        const started = Date.now();
        const ok = await seen(patterns, Math.max(budget, 1));
        budget = Math.max(0, budget - (Date.now() - started));
        return ok;
      };
      const groups = new Map<string, InventoryElement[]>();
      for (const e of elements) {
        const plan = planFor(e) as Plan;
        const key = (plan.path ?? []).map((p) => p()).join(' | ');
        groups.set(key, [...(groups.get(key) ?? []), e]);
      }
      const opened = new Set<string>();
      const broken = new Map<string, string>();
      for (const [key, group] of groups) {
        // Chaque chemin ouvert laisse 1,5 s aux blocs à la demande qu'il charge ; au-delà, l'élément est absent.
        budget = 1500;
        const steps = key === '' ? [] : key.split(' | ');
        let stepError: string | null = null;
        for (const step of steps) {
          const known = broken.get(step);
          if (known !== undefined) {
            stepError = known;
            break;
          }
          if (opened.has(step)) continue;
          try {
            await openPath(user, screen, [step]);
            opened.add(step);
          } catch (error) {
            const message = (error as Error).message.split('\n')[0] ?? '';
            broken.set(step, message);
            stepError = message;
            break;
          }
        }
        for (const e of group) {
          const plan = planFor(e) as Plan;
          if (stepError !== null) {
            failures.push(e.id + ' : ' + stepError);
            continue;
          }
          try {
            if (plan.act) await plan.act(user);
            const patterns = plan.has ?? keysOf(e).flatMap(keyRegexes);
            const ok = plan.check ? await plan.check() : await look(patterns);
            if (!ok || (plan.check !== undefined && plan.has !== undefined && !(await look(plan.has)))) failures.push(e.id + ' : introuvable (' + key + ')');
          } catch (error) {
            failures.push(e.id + ' : ' + ((error as Error).message.split('\n')[0] ?? ''));
          }
        }
        await reset(user);
        for (const step of steps) if (/^ⓘ|^⋯/u.test(step)) opened.delete(step);
      }
      expect(failures).toEqual([]);
    }, 30_000);
  });

  describe('coquille (commune aux écrans) : bandeaux A-09, barre PC, carte appareil, raccourci Ctrl+1', () => {
    it.each(Object.keys(STATUS_OF))('%s', async (id) => {
      const element = inventory.elements.find((e) => e.id === id) as InventoryElement;
      const [kind, source] = STATUS_OF[id] as NonNullable<(typeof STATUS_OF)[string]>;
      useAppStatusStore.getState().setStatus(kind, source);
      render(<AppStatusBanner />);
      const patterns = keysOf(element).flatMap(keyRegexes);
      // Élément sans texte propre (la région) : la région vivante polie est montée.
      if (patterns.length === 0) expect(document.querySelector('[aria-live="polite"]')).not.toBeNull();
      else expect(await seen(patterns)).toBe(true);
    });

    it('barre PC (date du jour), carte appareil, raccourci Ctrl+1 d’Aujourd’hui, échec de chargement d’un bloc', async () => {
      viewport('pc');
      render(
        <AppContainerProvider container={containerOf('pc')}>
          <PcTopBar labelKey="nav.tabs.today" date="mardi 10 novembre" />
          <SidebarSyncCard />
        </AppContainerProvider>,
      );
      expect(screen.getByText(t('nav.tabs.today'))).toBeInTheDocument();
      expect(screen.getByText('mardi 10 novembre')).toBeInTheDocument();
      expect(screen.getByText(t('nav.deviceCard.device'))).toBeInTheDocument();
      expect(TABS[0]).toMatchObject({ id: 'today', shortcut: 'app.tab.today' });
      expect(SHORTCUTS['app.tab.today']).toBeDefined();
      cleanup();
      // Rejet voulu : React le relaie en erreur de fenêtre, que jsdom imprimerait (« Error: import impossible ») ; on l'annule ici, sans rien taire d'autre.
      const mute = (event: ErrorEvent): void => {
        if (event.message.includes('import impossible')) event.preventDefault();
      };
      window.addEventListener('error', mute);
      const Broken = lazyScreen<object>(() => Promise.reject(new Error('import impossible')), undefined, { onDemand: true });
      render(<Broken />);
      expect(await screen.findByText(t('app.screenError'))).toBeInTheDocument();
      expect(screen.getByRole('button', { name: t('app.screenRetry') })).toBeInTheDocument();
      const banner = await import('../updater/UpdateBanner');
      expect(typeof banner.UpdateBanner).toBe('function');
      window.removeEventListener('error', mute);
    });
  });

  it('D-1020 : Constance et Pas ne sont plus sur Aujourd’hui, ils restent dans Progrès et dans le check-in', async () => {
    viewport('pc');
    await SCENARIOS.full(false);
    mount('pc');
    await screen.findByRole('heading', { name: tToday('title') });
    await screen.findByRole('heading', { name: tTraining('sessionTodayEyebrow') });
    expect(screen.queryByRole('heading', { name: 'Constance' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Pas' })).toBeNull();
    cleanup();
    // Chaque élément « Constance » de l'inventaire est présent à sa cible (Progrès › Séances).
    const constancy = inventory.elements.filter((e) => e.id.startsWith('aujourdhui.constance.'));
    expect(constancy.length).toBeGreaterThan(0);
    expect(await progressConstancy()).toBe(true);
    // Séries et calendrier : base remplie, puis base vide (état « aucune séance close »).
    const filled = domText();
    cleanup();
    let missing: string[];
    const blank = await openBaseDb('60000000-0000-4000-8000-0000000003b2' as DeviceId, NOW);
    try {
      render(
        <AppContainerProvider container={containerOf('pc', blank.data)}>
          <TrainingProgress />
        </AppContainerProvider>,
      );
      expect(await seen([/Constance/])).toBe(true);
      const both = `${filled} ${domText()}`;
      missing = constancy.filter((e) => keysOf(e).flatMap(keyRegexes).length > 0 && !keysOf(e).flatMap(keyRegexes).some((re) => re.test(both))).map((e) => e.id);
    } finally {
      cleanup();
      await blank.close();
    }
    expect(missing).toEqual([]);
  });

  it('D-1013 : aucune consigne PC sur l’iPhone, aucune consigne iPhone sur le PC', async () => {
    viewport('mobile');
    await SCENARIOS.full(true);
    mount('mobile');
    await screen.findByRole('heading', { name: tToday('title') });
    expect(await seen([tToday('checkinTitle')])).toBe(true);
    expect(domText()).not.toMatch(/Ctrl|Maj\+|clavier|souris|PC seulement/);
    cleanup();
    viewport('pc');
    mount('pc');
    await screen.findByRole('heading', { name: tToday('title') });
    expect(await seen([tToday('checkinTitle')])).toBe(true);
    expect(domText()).not.toMatch(/Apple Santé : ouvre|glisse|balaie|Face ID/);
  });

  it('D-1013 : aucun « — » ni 0 isolé en liste (cases HRV, FC et Sommeil masquées quand tout est vide)', async () => {
    viewport('mobile');
    await SCENARIOS.abstain(true);
    mount('mobile');
    await screen.findByRole('heading', { name: tToday('title') });
    expect(await seen([tRecovery('abstain_measure_missing_hrv')])).toBe(true);
    expect(screen.queryByRole('list', { name: tRecovery('contributors') })).toBeNull();
  });
});
