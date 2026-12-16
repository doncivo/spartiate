import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { DEFAULT_GENERATION_CONFIG } from '../../domain/training/config';
import { createMesocycleSpec } from '../../domain/training/mesocycle';
import type { RoutineInput } from '../../domain/training';
import type { RecoveryDaySummary } from '../../domain/recovery';
import type { DeviceId, LocalDate } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { PC_MEDIA_QUERY } from '../../ui';
import { tDisclosure } from '../../i18n/uiDisclosureText';
import { openPath } from '../../ui/testing/openPath';
import { expectTabsFit } from '../../ui/testing/expectTabsFit';
import { createUser } from '../../ui/testing/user';
import { AppContainerProvider } from './AppContainerContext';
import { createAppContainer } from './container';
import { DEFAULT_PROGRESS_VIEW, INITIAL_NAVIGATION, useNavigationStore } from './navigation';
import { SectionNotice } from './SectionNotice';

/**
 * PROG-0322 (D-1012, D-1013, D-1030, Q-61) : garde DOM « rien ne disparaît » de Progrès en 4 onglets (Séances, Force, Corps, Récup). Pour
 * chacun des éléments de docs/refonte/inventaire/progres.json, sur iPhone (os ios, disposition mobile) et sur PC, le test monte Progrès sur
 * une base SQLite réelle, ouvre l'onglet (et le sous-onglet de Corps) de l'élément, puis son chemin ›, ⓘ (`openPath`), et vérifie sa présence :
 *  - élément de texte : le texte du catalogue (`cle`, paramètres remplacés par « n'importe quoi ») est dans le DOM (étiquettes comprises) ;
 *  - autre élément : sonde écrite ici (`has`, `check`) ;
 *  - état propre à un bloc inchangé ou à un geste long (saisie refusée, export, photo) : prouvé par le test du bloc, nommé ici (`own`) : le
 *    fichier existe et cite la clé ou son texte.
 * Chaque élément a une sonde ; un élément sans sonde fait échouer le test. Données synthétiques seulement.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003c1' as DeviceId;
const NOW = '2026-11-10T09:00:00.000Z'; // mardi 10 novembre 2026
const TODAY = '2026-11-10' as LocalDate;
const u = (n: number): string => `7d3c2b00-0000-4000-8000-${String(n).padStart(12, '0')}`;
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);

type Layout = 'mobile' | 'pc';
type ScenarioId = 'full' | 'empty' | 'failed' | 'loading' | 'noWeight' | 'partial' | 'readFails';
type Tab = 'Séances' | 'Force' | 'Corps' | 'Récup';
type Body = 'Mesures' | 'Santé' | 'VISBODY' | 'Photos';

interface InventoryElement {
  readonly id: string;
  readonly cle: string | readonly string[] | null;
  readonly plateforme: 'les-deux' | 'iphone' | 'pc';
  readonly cible: string;
  readonly retire_par?: string;
}
const inventory = JSON.parse(readFileSync(resolve(__dirname, '../../../docs/refonte/inventaire/progres.json'), 'utf8')) as { readonly elements: readonly InventoryElement[] };

// --- Textes : clés `<module>#<chemin>` de l'inventaire résolues en regex (paramètres : « n'importe quoi »). ---
const modules = import.meta.glob('../../i18n/fr*.ts', { eager: true }) as Record<string, Record<string, unknown>>;
function lookup(module: string, path: string): string | null {
  const mod = modules[`../../i18n/${module}.ts`];
  if (mod === undefined) return null;
  for (const value of Object.values(mod)) {
    if (typeof value !== 'object' || value === null) continue;
    let node: unknown = value;
    for (const part of path.split('.')) node = typeof node === 'object' && node !== null ? (node as Record<string, unknown>)[part] : undefined;
    if (typeof node === 'string') return node;
  }
  return null;
}
const SPACES = /[\u00A0\u202F\u2009]/g;
const norm = (text: string): string => text.replace(SPACES, ' ').replace(/\s+/g, ' ').trim();
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const templateRegex = (template: string): RegExp => new RegExp(norm(template).split(/\{\w+\}/).map(escapeRe).join('[^]*?'));
const keysOf = (e: InventoryElement): string[] => (e.cle === null ? [] : Array.isArray(e.cle) ? [...e.cle] : [e.cle as string]);
/** Variantes d'une clé : singulier / pluriel (`xOne`), `_one` / `_other`. */
function keyRegexes(cle: string): RegExp[] {
  const [module, path] = cle.split('#') as [string, string];
  const variants = [path, path.endsWith('One') ? path.slice(0, -3) : `${path}One`, `${path}_one`, `${path}_other`];
  return variants.map((p) => lookup(module, p)).filter((t): t is string => t !== null && norm(t) !== '').map(templateRegex);
}
const text = (cle: string): string => {
  const [module, path] = cle.split('#') as [string, string];
  return lookup(module, path) ?? `(clé absente : ${cle})`;
};

function domText(root: ParentNode = document.body): string {
  const labels = Array.from(root.querySelectorAll('[aria-label]')).map((n) => n.getAttribute('aria-label') ?? '');
  return norm(`${(root as Element).textContent ?? ''} ${labels.join(' ')}`);
}
async function seen(patterns: readonly (RegExp | string)[], timeout: number): Promise<boolean> {
  try {
    await waitFor(
      () => {
        const t = domText();
        if (!patterns.some((p) => (typeof p === 'string' ? t.includes(norm(p)) : p.test(t)))) throw new Error('absent');
      },
      { timeout },
    );
    return true;
  } catch {
    return false;
  }
}

// --- Scénarios : données synthétiques seulement. ---
const summary = (day: string, i: number): RecoveryDaySummary => ({
  day: day as LocalDate,
  level: 'C',
  recovery: 60 + (i % 7) * 3,
  abstainReason: null,
  quality: 'good',
  exertion: 3,
  exertionPrevDay: 0,
  sleepMinutes: 420 + (i % 5) * 10,
  sleepNeedMinutes: 450,
  sleepScore: 90,
  bedtimeSigmaMinutes: 20,
  targetZone: { from: 6, to: 8 },
  hrvMs: 55 + (i % 4),
  restingHr: 50 + (i % 3),
  learningNights: 30,
  contributors: [],
  explanationKeys: [],
  computedAt: `${day}T07:00:00.000Z`,
});
const dayBefore = (n: number): string => new Date(Date.parse(`${TODAY}T00:00:00.000Z`) - n * 86_400_000).toISOString().slice(0, 10);
const line = (id: number, exerciseId: string, exerciseName: string) => ({ id: u(id), exerciseId, exerciseName, sets: 3, repMin: 8, repMax: 10, rir: null, restSec: 120, position: id % 10 });
const program: RoutineInput = {
  id: u(1),
  name: 'Programme deux jours',
  mode: 'programme',
  days: [
    { id: u(10), name: 'Lundi — Poussée', dayOrder: 1, weekday: 1, exercises: [line(20, 'bench-press-barbell', 'Développé couché à la barre')] },
    { id: u(11), name: 'Mardi — Tirage', dayOrder: 2, weekday: 2, exercises: [line(21, 'row-barbell', 'Rowing à la barre'), line(22, 'exercice-inconnu-test', 'Exercice inconnu')] },
  ] as RoutineInput['days'],
};

let db: TestDb;
const seeds = {
  profile: async () => (await db.data.repos.profile()).save({ sex: 'male', heightCm: 178, birthYear: 1990, goal: 'gain', experience: 'intermediate' }, 2026),
  weights: async () => {
    const repo = await db.data.repos.bodyWeights();
    for (let i = 14; i >= 0; i -= 1) await repo.saveManual({ date: dayBefore(i) as LocalDate, kg: 81 + (i % 3) / 10, timezone: 'Europe/Paris' }, TODAY);
  },
  recovery: async () => {
    const repo = await db.data.repos.recovery();
    const factors = await db.data.repos.recoveryFactors();
    for (let i = 40; i >= 0; i -= 1) {
      await repo.saveDay({ summary: summary(dayBefore(i), i), muscles: [] });
      if (i >= 1) await factors.save(dayBefore(i) as LocalDate, i % 4 === 0 ? { factors: ['alcohol'], none: false } : { factors: [], none: true });
    }
  },
  /** Recovery seule mesurée (HRV, FC repos, sommeil jamais) ; journal sans facteur : assez de jours, rien à comparer. */
  partialRecovery: async () => {
    const repo = await db.data.repos.recovery();
    const factors = await db.data.repos.recoveryFactors();
    for (let i = 40; i >= 0; i -= 1) {
      await repo.saveDay({ summary: { ...summary(dayBefore(i), i), hrvMs: null, restingHr: null, sleepMinutes: null }, muscles: [] });
      if (i >= 1) await factors.save(dayBefore(i) as LocalDate, { factors: [], none: true });
    }
  },
  /** Recovery jamais calculée, HRV mesurée ; journal de 5 jours (apprentissage). */
  noRecoveryScore: async () => {
    const repo = await db.data.repos.recovery();
    const factors = await db.data.repos.recoveryFactors();
    for (let i = 10; i >= 0; i -= 1) await repo.saveDay({ summary: { ...summary(dayBefore(i), i), recovery: null, abstainReason: 'baseline_incomplete' }, muscles: [] });
    for (let i = 5; i >= 1; i -= 1) await factors.save(dayBefore(i) as LocalDate, { factors: ['alcohol'], none: false });
  },
  /** Programme commencé aujourd'hui : aucune semaine complète à compter. */
  programToday: async () => {
    await db.data.transaction(async (r) => (await r.trainingRoutines()).create(program));
    const spec = createMesocycleSpec({ routineId: u(1), startDate: TODAY, weeks: 5 }, DEFAULT_GENERATION_CONFIG);
    if (spec === null) throw new Error('spec');
    await db.data.transaction(async (r) => (await r.mesocycles()).start(spec, { today: spec.startDate }));
  },
  cardio: async () => {
    const repo = await db.data.repos.cardio();
    await repo.add({ kind: 'run', startedAt: '2026-11-04T07:00:00.000Z', durationSec: 1800, distanceM: 5000, avgHr: 120, rpe: 6, notes: '', source: 'manual' });
    await repo.add({ kind: 'run', startedAt: '2026-11-05T07:00:00.000Z', durationSec: 1200, distanceM: null, avgHr: null, rpe: 5, notes: '', source: 'manual' });
    await repo.add({ kind: 'run', startedAt: '2026-11-06T07:00:00.000Z', durationSec: 9000, distanceM: 20000, avgHr: 120, rpe: 5, notes: '', source: 'manual' });
    // Semaine précédente : séance sans distance seulement (« distance non saisie »).
    await repo.add({ kind: 'run', startedAt: '2026-10-28T07:00:00.000Z', durationSec: 1200, distanceM: null, avgHr: 120, rpe: 5, notes: '', source: 'manual' });
  },
  notes: async () => {
    const repo = await db.data.repos.measurements();
    await repo.save(TODAY, 'note_fatigue', 6);
    await repo.save(dayBefore(1) as LocalDate, 'note_fatigue', 7);
  },
  steps: async () => {
    const samples = await db.data.repos.recoverySamples();
    const input = (day: string, value: number) => ({ type: 'pas' as const, startAt: `${day}T12:00:00.000Z`, endAt: `${day}T12:00:00.000Z`, value, stage: null, source: 'pas.csv' });
    await samples.upsertTotals([input('2026-11-03', 6000), input('2026-11-09', 8000)], '2026-11-10T08:00:00.000Z');
    await samples.recordImport({ type: 'pas', importedAt: '2026-11-10T08:00:00.000Z', newestSampleAt: '2026-11-09T12:00:00.000Z', added: 2, duplicates: 0, rejected: 0 });
  },
  training: async () => {
    await db.data.transaction(async (r) => (await r.trainingRoutines()).create(program));
    const spec = createMesocycleSpec({ routineId: u(1), startDate: '2026-10-19' as LocalDate, weeks: 5 }, DEFAULT_GENERATION_CONFIG);
    if (spec === null) throw new Error('spec');
    await db.data.transaction(async (r) => (await r.mesocycles()).start(spec, { today: spec.startDate }));
    const days: readonly (readonly [string, string])[] = [
      ['2026-10-19T08:00:00.000Z', u(10)],
      ['2026-10-20T08:00:00.000Z', u(11)],
      ['2026-10-26T08:00:00.000Z', u(10)],
      ['2026-10-27T08:00:00.000Z', u(11)],
      ['2026-11-02T08:00:00.000Z', u(10)],
      ['2026-11-03T08:00:00.000Z', u(11)],
      ['2026-11-09T08:00:00.000Z', u(10)],
    ];
    for (const [at, dayId] of days) {
      db.clock.set(Date.parse(at));
      const repo = await db.data.repos.workouts();
      const w = await repo.start({ source: 'routine', routineId: u(1), dayId });
      for (const s of w.sets) await repo.validateSet(s.id, { reps: 8, loadKg: 60 });
      await db.data.transaction(async (r) => (await r.workouts()).close(w.id));
    }
    db.clock.set(Date.parse(NOW));
  },
  body: async () => {
    const measures = await db.data.repos.measurements();
    await measures.save('2026-10-07' as LocalDate, 'waist', 85.5);
    await measures.save('2026-11-04' as LocalDate, 'waist', 84);
    await measures.save('2026-11-02' as LocalDate, 'health_body_fat_pct', 18.5);
    const photos = await db.data.repos.progressPhotos();
    await photos.add('2026-10-10' as LocalDate, JPEG);
    await photos.add('2026-11-03' as LocalDate, JPEG);
  },
};
const SCENARIOS: Record<ScenarioId, (phone: boolean) => Promise<void>> = {
  full: async (phone) => {
    await seeds.profile();
    await seeds.weights();
    await seeds.recovery();
    await seeds.cardio();
    await seeds.notes();
    await seeds.training();
    await seeds.body();
    if (phone) await seeds.steps();
  },
  empty: async () => undefined,
  failed: async () => undefined,
  loading: async () => undefined,
  noWeight: async () => {
    await seeds.profile();
    await seeds.noRecoveryScore();
    await seeds.programToday();
  },
  partial: async () => {
    await seeds.partialRecovery();
  },
  readFails: async () => {
    await seeds.profile();
  },
};

function dataFor(s: ScenarioId): TestDb['data'] {
  if (s === 'failed') {
    const failing: unknown = new Proxy(() => undefined, { get: () => failing, apply: () => Promise.reject(new Error('lecture impossible (test)')) });
    return { ...db.data, repos: failing as TestDb['data']['repos'] };
  }
  if (s === 'loading') {
    const pending: unknown = new Proxy(() => undefined, { get: () => pending, apply: () => new Promise(() => undefined) });
    return { ...db.data, repos: pending as TestDb['data']['repos'] };
  }
  if (s === 'readFails') {
    // Pas, séances cardio et notes illisibles ; enregistrement des objectifs refusé.
    for (const name of ['recoverySamples', 'cardio', 'measurements'] as const) vi.spyOn(db.data.repos, name).mockRejectedValue(new Error('lecture impossible (test)'));
    vi.spyOn(db.data.repos.settings, 'set').mockRejectedValue(new Error('écriture refusée (test)'));
  }
  return db.data;
}

function viewport(layout: Layout): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === PC_MEDIA_QUERY && layout === 'pc', media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}
const mount = (layout: Layout, data: TestDb['data']) =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data, platform: { runtime: 'web', os: layout === 'mobile' ? 'ios' : 'other' } })}>
      <SectionNotice tab="progress" />
    </AppContainerProvider>,
  );

async function openTab(tab: Tab, body?: Body): Promise<void> {
  fireEvent.click(within(await screen.findByRole('tablist', { name: 'Progrès' })).getByRole('tab', { name: tab }));
  if (body === undefined) return;
  fireEvent.click(within(await screen.findByRole('tablist', { name: 'Corps' })).getByRole('tab', { name: body }));
}

// --- Chemins ›, ⓘ (noms accessibles). ---
const info = (subject: string): string => `ⓘ ${subject}`;
const row = (title: string): string => `› ${title}`;
const P = {
  review: info('Semaine dernière (02/11 – 08/11)'), // FIX-0323 (BL-235) : le titre nomme la semaine affichée.
  insufficient: info('Pas assez de données'),
  recommendations: info('Recommandations'),
  previous: row('Semaines précédentes'),
  constancy: info('Constance'),
  calendar: row('Calendrier de'),
  adherence: info('Adhérence'),
  prescriptions: info('Prescriptions respectées'),
  adherenceDetail: row('Détail de l’adhérence'),
  volume: info('Volume par muscle'),
  volumeMore: row('Tous les muscles'),
  strength: info('Strength Score'),
  unknownGroups: row('Groupes inconnus'),
  lifts: row('Détail par mouvement'),
  method: row('Méthode'),
  trends: info('Tendances sur 30 jours'),
  trendCase: (metric: string) => row(metric),
  activity: info('Activité'),
  zone2: info('Cardio en zone 2'),
  cardio: info('Cardio'),
  factors: info('Ce qui change ta Recovery'),
  factor: row('Alcool'),
  notes: row('Notes du matin (30 jours)'),
};

interface Plan {
  readonly s: ScenarioId;
  readonly tab: Tab;
  readonly body?: Body;
  readonly path?: readonly string[];
  /** Textes attendus (un seul suffit) ; à défaut, ceux des clés de l'inventaire. */
  readonly has?: readonly (RegExp | string)[];
  readonly layouts?: readonly Layout[];
  /** Vérification propre (absence d'une valeur masquée, rôle, comportement). */
  readonly check?: () => Promise<boolean> | boolean;
  /** Geste avant la vérification (saisie, export). */
  readonly act?: () => Promise<void>;
  /** Prouvé par le test de son bloc : fichiers qui citent la clé (ou son texte). */
  readonly own?: readonly string[];
}

const BODY_TESTS = ['src/features/bodyProgress/BodyProgress.test.tsx', 'src/features/bodyProgress/BodyProgress0292.test.tsx', 'src/features/bodyProgress/BodyProgressErgo02.test.tsx', 'src/features/bodyProgress/BodyProgressMeasures0301c.test.tsx', 'src/features/bodyProgress/ZoneList.test.tsx', 'src/features/bodyProgress/VisbodySection.test.tsx'];
const RHYTHM_TESTS = ['src/features/settings/measurementRhythm/MeasurementRhythmSettings.test.tsx'];
/**
 * Corps est inchangé par PROG-0322 : ses états à geste ou à panne (saisie refusée, saisie guidée, rappel, photo, comparaison) restent prouvés
 * comme avant par la garde statique (clé citée par le code du bloc) ; aucune sonde DOM neuve ici.
 */
const CORPS_SOURCES = ['src/features/bodyProgress/BodyProgress.tsx', 'src/features/bodyProgress/MeasureInsights.tsx', 'src/features/bodyProgress/GuidedEntry.tsx', 'src/features/bodyProgress/VisbodySection.tsx', 'src/features/bodyProgress/BodyZones.tsx', 'src/features/settings/measurementRhythm/MeasurementRhythmSettings.tsx'];
const absent = (needle: RegExp, root = (): ParentNode => document.body) => async (): Promise<boolean> => {
  await act(async () => undefined);
  return !needle.test(domText(root()));
};
const region = (name: string) => (): ParentNode => screen.queryByRole('region', { name }) ?? document.body;
const roleCheck = (role: string, name: string | RegExp) => async (): Promise<boolean> => (await screen.findAllByRole(role as 'region', { name }).catch(() => [])).length > 0;
/** Texte attendu dans la région nommée (jamais un simple titre de bloc, relecture PROG-0322). */
const inRegion = (name: string, needle: RegExp) => async (): Promise<boolean> => {
  const root = await screen.findByRole('region', { name }).catch(() => null);
  return root !== null && needle.test(domText(root));
};
/** Contrôle nommé dans la région (bouton, champ, groupe radio). */
const controlIn = (name: string, role: string, control: string | RegExp) => async (): Promise<boolean> => {
  const root = await screen.findByRole('region', { name }).catch(() => null);
  return root !== null && within(root as HTMLElement).queryAllByRole(role as 'button', { name: control }).length > 0;
};
/** Texte présent n'importe où (contenu d'un bloc, en plus de son titre). */
const textCheck = (needle: RegExp) => async (): Promise<boolean> => {
  await act(async () => undefined);
  return needle.test(domText());
};
const all = (...checks: readonly (() => Promise<boolean> | boolean)[]) => async (): Promise<boolean> => {
  for (const c of checks) if (!(await c())) return false;
  return true;
};
/** PC : ↓ sur la liste des zones change la zone choisie, ↑ la remet. */
const zoneArrows = async (): Promise<boolean> => {
  const group = document.querySelector<HTMLElement>('.ct-bodyprogress__zones [role="radiogroup"]');
  if (group === null) return false;
  const checked = (): string | null => group.querySelector('[aria-checked="true"]')?.getAttribute('aria-label') ?? null;
  const before = checked();
  fireEvent.keyDown(group, { key: 'ArrowDown' });
  const after = checked();
  fireEvent.keyDown(group, { key: 'ArrowUp' });
  return before !== null && after !== null && after !== before && checked() === before;
};

/** Objectif de pas saisi puis enregistré. */
const fillSteps = (value: string) => async (): Promise<void> => {
  fireEvent.change(await screen.findByLabelText(text('fr.tracking#goalSteps')), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: text('fr.tracking#goalsSave') }));
};
/** Export par la feuille de partage du système (acceptée ou fermée). */
const exportWith = (share: () => Promise<void>) => async (): Promise<void> => {
  Object.defineProperty(navigator, 'share', { value: share, configurable: true });
  Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
  fireEvent.click(await screen.findByRole('button', { name: text('fr.weeklyReview#export') }));
};
const caseValue = (value: string) => (): boolean => Array.from(document.querySelectorAll('.ct-pblock__case-value')).some((n) => n.textContent === value);
/** Corps est inchangé : éléments visibles sans geste, relevés dans le DOM (les états à geste sont prouvés par les tests du bloc). */
const corpsDom = (ids: readonly string[]): RegExp => new RegExp(`^progres\\.corps\\.(${ids.map(escapeRe).join('|')})$`);

const RULES: readonly (readonly [RegExp, Plan])[] = [
  // Écran, onglets, navigation
  [/^progres\.global\.ecran\.titre$/, { s: 'full', tab: 'Séances' }],
  [/^progres\.global\.onglets\.(barre|defilement)$/, { s: 'full', tab: 'Séances', check: async () => {
    const list = await screen.findByRole('tablist', { name: 'Progrès' });
    const labels = within(list).getAllByRole('tab').map((t) => t.textContent);
    return JSON.stringify(labels) === JSON.stringify(['Séances', 'Force', 'Corps', 'Récup']) && expectTabsFit(list.parentElement ?? list, 440) !== undefined;
  } }],
  [/^progres\.global\.onglets\.(recup|seances|force|corps)$/, { s: 'full', tab: 'Séances' }],
  // Bilan et Activité ne sont plus des onglets : leur contenu est un bloc de Séances et de Récup.
  [/^progres\.global\.onglets\.bilan$/, { s: 'full', tab: 'Séances', check: async () => (await roleCheck('region', /^Semaine dernière \(02\/11 – 08\/11\)$/)()) && screen.queryByRole('tab', { name: 'Bilan' }) === null }],
  [/^progres\.global\.onglets\.activite$/, { s: 'full', tab: 'Récup', check: async () => (await roleCheck('region', 'Activité')()) && screen.queryByRole('tab', { name: 'Activité' }) === null }],
  [/^progres\.global\.onglets\.clavier$/, { s: 'full', tab: 'Séances', check: async () => {
    const tab = await screen.findByRole('tab', { name: 'Séances' });
    fireEvent.keyDown(tab, { key: 'ArrowRight' });
    const ok = (await screen.findByRole('tab', { name: 'Force' })).getAttribute('aria-selected') === 'true';
    fireEvent.click(screen.getByRole('tab', { name: 'Séances' }));
    return ok;
  } }],
  // Q-61 : Séances, premier onglet, ouvert par défaut et au réappui.
  [/^progres\.global\.onglets\.defaut$/, { s: 'full', tab: 'Séances', check: () => DEFAULT_PROGRESS_VIEW.tab === 'sessions' && DEFAULT_PROGRESS_VIEW.body === 'measures' }],
  [/^progres\.global\.onglets\.reappui$/, { s: 'full', tab: 'Séances', check: () => {
    const store = useNavigationStore.getState();
    store.goToTab('progress');
    store.setProgressView({ tab: 'recovery' });
    useNavigationStore.getState().goToTab('progress');
    const back = useNavigationStore.getState().progressView.tab === 'sessions';
    return back;
  } }],
  [/^progres\.global\.onglets\.memoire$/, { s: 'full', tab: 'Séances', own: ['src/features/app/navigation.progress.test.ts'], has: ['retenus'] }],
  [/^progres\.global\.raccourci\.ctrl4$/, { s: 'full', tab: 'Séances', own: ['src/features/app/navigation.progress.test.ts'], has: ['Ctrl+4'] }],
  [/^progres\.global\.notification\.mesures$/, { s: 'full', tab: 'Séances', own: ['src/features/notifications/notificationOpen.test.ts'], has: ['measures'] }],
  [/^progres\.global\.erreur\./, { s: 'full', tab: 'Séances', own: ['src/features/app/SectionNoticeProgress.failure.test.tsx'], has: ['Impossible d’afficher cet écran.', 'Réessayer', 'Recharger', 'screenRetry'] }],

  // Récup › Tendances sur 30 jours : 4 cases, courbe au toucher.
  [/^progres\.recup\.tendances\.bloc$/, { s: 'full', tab: 'Récup', check: roleCheck('region', 'Tendances sur 30 jours') }],
  [/^progres\.recup\.tendances\.vide$/, { s: 'empty', tab: 'Récup' }],
  // BL-213 : l'échec n'est plus silencieux, une ligne le dit.
  [/^progres\.recup\.tendances\.silence$/, { s: 'failed', tab: 'Récup', has: ['Tendances illisibles pour l’instant.'] }],
  [/^progres\.recup\.tendances\.explication$/, { s: 'full', tab: 'Récup', path: [P.trends] }],
  [/^progres\.recup\.tendances\.recovery\.(courbe|moyennes|jours)$/, { s: 'full', tab: 'Récup', path: [P.trendCase('Recovery')] }],
  [/^progres\.recup\.tendances\.hrv\.(courbe|moyennes|jours)$/, { s: 'full', tab: 'Récup', path: [P.trendCase('HRV')] }],
  [/^progres\.recup\.tendances\.fc-repos\.(courbe|moyennes|jours)$/, { s: 'full', tab: 'Récup', path: [P.trendCase('FC repos')] }],
  [/^progres\.recup\.tendances\.sommeil\.(courbe|moyennes|jours)$/, { s: 'full', tab: 'Récup', path: [P.trendCase('Sommeil')] }],
  // Mesure jamais relevée sur 30 jours : sa case affiche « — », la ligne « aucune mesure » au toucher.
  [/^progres\.recup\.tendances\.recovery\.aucune$/, { s: 'noWeight', tab: 'Récup', path: [P.trendCase('Recovery')] }],
  [/^progres\.recup\.tendances\.hrv\.aucune$/, { s: 'partial', tab: 'Récup', path: [P.trendCase('HRV')] }],
  [/^progres\.recup\.tendances\.fc-repos\.aucune$/, { s: 'partial', tab: 'Récup', path: [P.trendCase('FC repos')] }],
  [/^progres\.recup\.tendances\.sommeil\.aucune$/, { s: 'partial', tab: 'Récup', path: [P.trendCase('Sommeil')] }],
  [/^progres\.recup\.tendances\.valeur-absente$/, { s: 'partial', tab: 'Récup', check: caseValue('—') }],
  [/^progres\.recup\.tendances\./, { s: 'full', tab: 'Récup' }],
  // Récup › Ce qui change ta Recovery
  [/^progres\.recup\.facteurs\.bloc$/, { s: 'full', tab: 'Récup', check: roleCheck('region', 'Ce qui change ta Recovery') }],
  [/^progres\.recup\.facteurs\.chargement$/, { s: 'loading', tab: 'Récup' }],
  [/^progres\.recup\.facteurs\.(echec|reessayer)$/, { s: 'failed', tab: 'Récup' }],
  [/^progres\.recup\.facteurs\.vide$/, { s: 'empty', tab: 'Récup' }],
  [/^progres\.recup\.facteurs\.apprentissage$/, { s: 'noWeight', tab: 'Récup' }],
  [/^progres\.recup\.facteurs\.aucune-paire$/, { s: 'partial', tab: 'Récup' }],
  [/^progres\.recup\.facteurs\.facteur\.nom$/, { s: 'full', tab: 'Récup', has: ['Alcool'] }],
  [/^progres\.recup\.facteurs\.facteur\.(avec|sans)$/, { s: 'full', tab: 'Récup', path: [P.factor] }],
  [/^progres\.recup\.facteurs\.avertissement$/, { s: 'full', tab: 'Récup', path: [P.factors] }],
  [/^progres\.recup\.facteurs\./, { s: 'full', tab: 'Récup' }],
  // Récup › Activité › Cardio sur 4 semaines
  [/^progres\.activite\.cardio\.bloc$/, { s: 'full', tab: 'Récup', check: roleCheck('region', 'Cardio') }],
  [/^progres\.activite\.cardio\.chargement$/, { s: 'loading', tab: 'Récup' }],
  [/^progres\.activite\.cardio\.(echec|reessayer)$/, { s: 'failed', tab: 'Récup' }],
  [/^progres\.activite\.cardio\.vide$/, { s: 'empty', tab: 'Récup' }],
  [/^progres\.activite\.cardio\.explication$/, { s: 'full', tab: 'Récup', path: [P.cardio] }],
  // Semaine à 0 séance : masquée (D-1013).
  [/^progres\.activite\.cardio\.semaine\.aucune$/, { s: 'full', tab: 'Récup', check: absent(/aucune séance/, region('Cardio')) }],
  [/^progres\.activite\.cardio\./, { s: 'full', tab: 'Récup' }],
  // Récup › Activité (suivis)
  [/^progres\.activite\.suivis\.bloc$/, { s: 'full', tab: 'Récup', check: roleCheck('region', 'Activité') }],
  [/^progres\.activite\.suivis\.explication$/, { s: 'full', tab: 'Récup', path: [P.activity] }],
  [/^progres\.activite\.suivis\.chargement$/, { s: 'loading', tab: 'Récup' }],
  [/^progres\.activite\.suivis\.(echec|reessayer)$/, { s: 'failed', tab: 'Récup' }],
  [/^progres\.activite\.suivis\./, { s: 'full', tab: 'Récup' }],
  [/^progres\.activite\.objectifs\.bloc$/, { s: 'full', tab: 'Récup', check: roleCheck('region', 'Objectifs') }],
  [/^progres\.activite\.objectifs\.erreur-vide$/, { s: 'full', tab: 'Récup', act: fillSteps('') }],
  [/^progres\.activite\.objectifs\.erreur-format$/, { s: 'full', tab: 'Récup', act: fillSteps('abc') }],
  [/^progres\.activite\.objectifs\.erreur-plage$/, { s: 'full', tab: 'Récup', act: fillSteps('1') }],
  [/^progres\.activite\.objectifs\.enregistres$/, { s: 'full', tab: 'Récup', act: fillSteps('8000') }],
  [/^progres\.activite\.objectifs\.echec$/, { s: 'readFails', tab: 'Récup', act: fillSteps('8000') }],
  [/^progres\.activite\.objectifs\./, { s: 'full', tab: 'Récup' }],
  [/^progres\.activite\.pas\.bloc$/, { s: 'full', tab: 'Récup', check: roleCheck('region', 'Pas par semaine') }],
  [/^progres\.activite\.pas\.raison-pc$/, { s: 'full', tab: 'Récup', layouts: ['pc'] }],
  [/^progres\.activite\.pas\.echec$/, { s: 'readFails', tab: 'Récup', layouts: ['mobile'] }],
  [/^progres\.activite\.pas\.jamais-lu$/, { s: 'empty', tab: 'Récup', layouts: ['mobile'] }],
  // Semaine sans pas : masquée (D-1013).
  [/^progres\.activite\.pas\.semaine\.absente$/, { s: 'full', tab: 'Récup', layouts: ['mobile'], check: absent(/—/, region('Pas par semaine')) }],
  [/^progres\.activite\.pas\./, { s: 'full', tab: 'Récup', layouts: ['mobile'] }],
  [/^progres\.activite\.zone2\.bloc$/, { s: 'full', tab: 'Récup', check: roleCheck('region', 'Cardio en zone 2') }],
  // Sans FC max : une ligne, sans « — » isolé.
  [/^progres\.activite\.zone2\.sans-fcmax\.valeur$/, { s: 'empty', tab: 'Récup', check: async () => (await seen([text('fr.tracking#zone2NoHrMax')], 1500)) && !/—/.test(domText(region('Cardio en zone 2')())) }],
  [/^progres\.activite\.zone2\.sans-fcmax\.consigne$/, { s: 'empty', tab: 'Récup' }],
  [/^progres\.activite\.zone2\.(fcmax-saisie)$/, { s: 'full', tab: 'Récup', own: ['src/features/tracking/TrackingZone2.test.tsx'] }],
  [/^progres\.activite\.zone2\.(fcmax-age|plage|regle|avertissement)$/, { s: 'full', tab: 'Récup', path: [P.zone2] }],
  [/^progres\.activite\.zone2\.echec$/, { s: 'readFails', tab: 'Récup' }],
  [/^progres\.activite\.zone2\.semaine\.sans-fc$/, { s: 'full', tab: 'Récup' }],
  [/^progres\.activite\.zone2\./, { s: 'full', tab: 'Récup' }],
  // Récup › › Notes du matin
  [/^progres\.activite\.notes\.bloc$/, { s: 'full', tab: 'Récup', path: [P.notes], check: roleCheck('region', 'Notes du matin (30 jours)') }],
  [/^progres\.activite\.notes\.titre$/, { s: 'full', tab: 'Récup' }],
  [/^progres\.activite\.notes\.echec$/, { s: 'readFails', tab: 'Récup', path: [P.notes] }],
  [/^progres\.activite\.notes\./, { s: 'full', tab: 'Récup', path: [P.notes] }],

  // Séances › états
  [/^progres\.seances\.chargement$/, { s: 'loading', tab: 'Séances' }],
  [/^progres\.seances\.(echec|reessayer)$/, { s: 'failed', tab: 'Séances' }],
  // Séances › Constance
  [/^progres\.seances\.constance\.bloc$/, { s: 'full', tab: 'Séances', check: roleCheck('region', 'Constance') }],
  [/^progres\.seances\.constance\.vide$/, { s: 'empty', tab: 'Séances' }],
  [/^progres\.seances\.constance\.regle-programme$/, { s: 'full', tab: 'Séances', path: [P.constancy] }],
  [/^progres\.seances\.constance\.regle-defaut$/, { s: 'empty', tab: 'Séances', path: [P.constancy] }],
  [/^progres\.seances\.constance\.calendrier\.titre$/, { s: 'full', tab: 'Séances' }],
  [/^progres\.seances\.constance\.calendrier\.jours-semaine$/, { s: 'full', tab: 'Séances', path: [P.calendar], check: () => document.querySelector('.ct-tprogress__weekday') !== null }],
  [/^progres\.seances\.constance\.calendrier\.jour$/, { s: 'full', tab: 'Séances', path: [P.calendar] }],
  [/^progres\.seances\.constance\./, { s: 'full', tab: 'Séances' }],
  // Séances › Adhérence et Prescriptions respectées (4 cases)
  [/^progres\.seances\.adherence\.bloc$/, { s: 'full', tab: 'Séances', check: async () => (await roleCheck('region', 'Adhérence')()) && document.querySelectorAll('.ct-tprogress__case').length === 4 }],
  [/^progres\.seances\.adherence\.(detail|valeur)$/, { s: 'full', tab: 'Séances', path: [P.adherenceDetail] }],
  [/^progres\.seances\.adherence\.regle$/, { s: 'full', tab: 'Séances', path: [P.adherence] }],
  [/^progres\.seances\.adherence\.sans-programme$/, { s: 'empty', tab: 'Séances' }],
  [/^progres\.seances\.adherence\.attente$/, { s: 'noWeight', tab: 'Séances' }],
  [/^progres\.seances\.adherence\./, { s: 'full', tab: 'Séances' }],
  [/^progres\.seances\.prescriptions\.titre$/, { s: 'full', tab: 'Séances' }],
  [/^progres\.seances\.prescriptions\.vide$/, { s: 'empty', tab: 'Séances', path: [P.prescriptions] }],
  [/^progres\.seances\.prescriptions\.charges$/, { s: 'full', tab: 'Séances', path: [P.adherenceDetail], has: ['Charges tenues :'] }],
  [/^progres\.seances\.prescriptions\.(series|ajoutees-retirees|sans-charge)$/, { s: 'full', tab: 'Séances', path: [P.adherenceDetail] }],
  [/^progres\.seances\.prescriptions\.regle$/, { s: 'full', tab: 'Séances', path: [P.prescriptions] }],
  // Séances › Volume par muscle (5 lignes ; les autres muscles et la moyenne derrière ›)
  [/^progres\.seances\.volume\.bloc$/, { s: 'full', tab: 'Séances', check: roleCheck('region', 'Volume par muscle') }],
  [/^progres\.seances\.volume\.(sous-titre|regle)$/, { s: 'full', tab: 'Séances', path: [P.volume] }],
  [/^progres\.seances\.volume\.vide$/, { s: 'empty', tab: 'Séances' }],
  [/^progres\.seances\.volume\.muscle\.nom$/, { s: 'full', tab: 'Séances', has: ['Pectoraux', 'Grand pectoral', 'Dorsaux', 'Grand dorsal'], check: () => document.querySelectorAll('.ct-tprogress__top .ct-tprogress__row').length <= 5 }],
  // Valeur réelle dans la région du bloc : « Cette semaine » seul est aussi le titre du bloc voisin (relecture PROG-0322).
  [/^progres\.seances\.volume\.muscle\.semaine$/, { s: 'full', tab: 'Séances', check: inRegion('Volume par muscle', /Cette semaine : \d/) }],
  [/^progres\.seances\.volume\.muscle\.(barres|moyenne)$/, { s: 'full', tab: 'Séances', path: [P.volumeMore] }],
  [/^progres\.seances\.volume\.muscle\.plage$/, { s: 'full', tab: 'Séances' }],
  [/^progres\.seances\.volume\.inconnus$/, { s: 'full', tab: 'Séances', path: [P.volumeMore] }],
  [/^progres\.seances\.volume\./, { s: 'full', tab: 'Séances' }],
  // CARTE-0340 (D-1243) : « Équilibre des mouvements » juste après « Volume par muscle ».
  [/^progres\.seances\.equilibre\./, { s: 'full', tab: 'Séances' }],
  // Séances › Cette semaine (ancien Bilan)
  [/^progres\.bilan\.bloc$/, { s: 'full', tab: 'Séances', check: roleCheck('region', /^Semaine dernière \(02\/11 – 08\/11\)$/) }],
  // FIX-0323 (BL-235, D-1059) : la semaine affichée est nommée par le titre du bloc (« Semaine dernière (jj/mm – jj/mm) ») ; « Semaine du … au … » reste le nom d'une semaine plus ancienne.
  [/^progres\.bilan\.semaine$/, { s: 'full', tab: 'Séances', check: roleCheck('heading', /^Semaine dernière \(02\/11 – 08\/11\)$/) }],
  [/^progres\.bilan\.chargement$/, { s: 'loading', tab: 'Séances' }],
  [/^progres\.bilan\.(echec|reessayer)$/, { s: 'failed', tab: 'Séances' }],
  [/^progres\.bilan\.explication$/, { s: 'full', tab: 'Séances', path: [P.review] }],
  [/^progres\.bilan\.faits\.[a-z]+\.source$/, { s: 'full', tab: 'Séances', path: [P.review] }],
  // Thème sans données : une ligne « Pas assez de données : <thèmes> », le détail derrière ⓘ.
  // La règle ne produit jamais « Cycle : pas assez de données » (aucune donnée de cycle donne « aucun cycle ») : texte rendu par reviewText.
  [/^progres\.bilan\.faits\.cycle\.insuffisant$/, { s: 'empty', tab: 'Séances', own: ['src/i18n/weeklyReviewText.ts'] }],
  [/^progres\.bilan\.faits\.[a-z]+\.insuffisant$/, { s: 'empty', tab: 'Séances', path: [P.insufficient] }],
  [/^progres\.bilan\.faits\.(seances|records|volume|poids|cycle)$/, { s: 'full', tab: 'Séances' }],
  [/^progres\.bilan\.faits\.(nutrition|sommeil)$/, { s: 'full', tab: 'Séances', own: ['src/features/progress/WeeklyReview.test.tsx', 'src/i18n/weeklyReviewText.test.ts', 'src/domain/review/weeklyReview.test.ts'] }],
  [/^progres\.bilan\.conseil\.explication$/, { s: 'full', tab: 'Séances', path: [P.recommendations] }],
  [/^progres\.bilan\.conseil\.regle$/, { s: 'full', tab: 'Séances', path: [P.recommendations] }],
  [/^progres\.bilan\.conseil\.(entrainement|nutrition|recuperation)$/, { s: 'full', tab: 'Séances', own: ['src/features/progress/WeeklyReview.test.tsx'] }],
  // Thème sans conseil : masqué ; tous sans conseil : une ligne.
  [/^progres\.bilan\.conseil\.aucune$/, { s: 'empty', tab: 'Séances', check: async () => (await seen([text('fr.weeklyReview#recNone')], 1500)) && !/Nutrition : aucune recommandation/.test(domText()) }],
  [/^progres\.bilan\.conseil\./, { s: 'full', tab: 'Séances' }],
  [/^progres\.bilan\.exporter\.partage$/, { s: 'full', tab: 'Séances', path: [P.previous], act: exportWith(() => Promise.resolve()) }],
  [/^progres\.bilan\.exporter\.annule$/, { s: 'full', tab: 'Séances', path: [P.previous], act: exportWith(() => Promise.reject(new DOMException('fermée', 'AbortError'))) }],
  [/^progres\.bilan\.exporter\.(contenu|telecharge|echec)$/, { s: 'full', tab: 'Séances', own: ['src/features/progress/WeeklyReview.test.tsx', 'src/features/progress/WeeklyReview.qa.test.tsx', 'src/i18n/weeklyReviewText.test.ts'] }],
  [/^progres\.bilan\.exporter$/, { s: 'full', tab: 'Séances', path: [P.previous] }],
  // RESUME-0340 : états après le geste (copie, refus, lecture en échec) prouvés par le test du bloc.
  [/^progres\.bilan\.copier-resume\.(copie|echec|lecture-echec)$/, { s: 'full', tab: 'Séances', own: ['src/features/progress/WeeklyReview.resume0340.test.tsx'] }],
  [/^progres\.bilan\.precedentes\.retour$/, { s: 'full', tab: 'Séances', own: ['src/features/progress/WeeklyReview.qa.test.tsx'] }],
  [/^progres\.bilan\.precedentes\.titre$/, { s: 'full', tab: 'Séances' }],
  [/^progres\.bilan\.precedentes\.semaine$/, { s: 'full', tab: 'Séances', path: [P.previous], check: async () => (await screen.findAllByRole('button', { name: /^Semaine du / }).catch(() => [])).length >= 2 }],
  [/^progres\.bilan\./, { s: 'full', tab: 'Séances' }],

  // Force › Strength Score
  [/^progres\.force\.bloc$/, { s: 'full', tab: 'Force', check: roleCheck('region', 'Strength Score') }],
  [/^progres\.force\.sous-titre$/, { s: 'full', tab: 'Force', path: [P.strength] }],
  [/^progres\.force\.chargement$/, { s: 'loading', tab: 'Force' }],
  [/^progres\.force\.(echec|reessayer)$/, { s: 'failed', tab: 'Force' }],
  [/^progres\.force\.sans-sexe$/, { s: 'empty', tab: 'Force' }],
  [/^progres\.force\.sans-sexe\.consigne$/, { s: 'empty', tab: 'Force', path: [P.strength] }],
  [/^progres\.force\.sans-poids$/, { s: 'noWeight', tab: 'Force' }],
  [/^progres\.force\.sans-poids\.consigne$/, { s: 'noWeight', tab: 'Force', path: [P.strength] }],
  [/^progres\.force\.global\.valeur$/, { s: 'full', tab: 'Force', check: () => document.querySelector('.ct-strength__global-value') !== null }],
  [/^progres\.force\.contexte$/, { s: 'full', tab: 'Force', path: [P.strength] }],
  [/^progres\.force\.(fige|fige-sans-pesee)$/, { s: 'full', tab: 'Force', own: ['src/features/strength/StrengthScore.test.tsx'] }],
  // Relecture PROG-0322 : nom, barre et score ont chacun leur sonde (le nom du groupe ne prouve ni la barre ni le score).
  [/^progres\.force\.groupe\.nom$/, { s: 'full', tab: 'Force', check: () => Array.from(document.querySelectorAll('.ct-strength__name')).some((n) => n.textContent === 'Pectoraux') }],
  [/^progres\.force\.groupe\.barre$/, { s: 'full', tab: 'Force', check: () => document.querySelector('.ct-strength__fill') !== null }],
  [/^progres\.force\.groupe\.score$/, { s: 'full', tab: 'Force', check: () => Array.from(document.querySelectorAll('.ct-strength__value')).some((n) => /^\d+$/.test(n.textContent ?? '')) }],
  [/^progres\.force\.groupe\.inconnu$/, { s: 'full', tab: 'Force', path: [P.unknownGroups] }],
  [/^progres\.force\.groupe\.raison-(seance|catalogue|reference)$/, { s: 'full', tab: 'Force', path: [P.unknownGroups], has: [/Aucune séance de|Aucun mouvement de référence/] }],
  [/^progres\.force\.groupe\.raison-sexe$/, { s: 'empty', tab: 'Force', path: [P.unknownGroups] }],
  [/^progres\.force\.groupe\.raison-poids$/, { s: 'noWeight', tab: 'Force', path: [P.unknownGroups] }],
  [/^progres\.force\.mouvements\./, { s: 'full', tab: 'Force', path: [P.lifts], has: [/e1RM|Aucun mouvement de référence chiffré/] }],
  [/^progres\.force\.methode\./, { s: 'full', tab: 'Force', path: [P.method] }],
  [/^progres\.force\./, { s: 'full', tab: 'Force' }],

  // Corps : inchangé (Mesures, Santé, VISBODY, Photos).
  [/^progres\.corps\.sous-onglets\./, { s: 'full', tab: 'Corps', body: 'Mesures' }],
  [/^progres\.corps\.titre$/, { s: 'full', tab: 'Corps', body: 'Mesures' }],
  [/^progres\.corps\.chargement$/, { s: 'loading', tab: 'Corps', body: 'Mesures' }],
  [/^progres\.corps\.(echec|reessayer)$/, { s: 'failed', tab: 'Corps', body: 'Mesures' }],
  // Relecture PROG-0322 : le titre « Zones · dernière · 4 sem. » ne prouve que le bloc ; zones, tendance et clavier ont leur propre sonde.
  [corpsDom(['mesures.zones.bloc']), { s: 'full', tab: 'Corps', body: 'Mesures', layouts: ['pc'], has: ['Zones · dernière · 4 sem.'], check: () => document.querySelectorAll('.ct-bodyprogress__zones [role="radio"]').length === 11 }],
  [corpsDom(['mesures.zones.zone']), { s: 'full', tab: 'Corps', body: 'Mesures', layouts: ['pc'], check: () => document.querySelectorAll('.ct-bodyprogress__zones [role="radio"]').length === 11 }],
  [corpsDom(['mesures.zones.tendance']), { s: 'full', tab: 'Corps', body: 'Mesures', layouts: ['pc'], check: () => Array.from(document.querySelectorAll('.ct-bodyprogress__zones .ct-bodyprogress__zonetrend')).some((n) => /\p{L}/u.test(n.textContent ?? '')) }],
  [corpsDom(['mesures.zones.clavier']), { s: 'full', tab: 'Corps', body: 'Mesures', layouts: ['pc'], check: zoneArrows }],
  [corpsDom(['mesures.saisie.clavier']), { s: 'full', tab: 'Corps', body: 'Mesures', layouts: ['pc'] }],
  [corpsDom(['mesures.pastilles']), { s: 'full', tab: 'Corps', body: 'Mesures', layouts: ['mobile'], has: ['Mollet D'] }],
  [corpsDom(['mesures.zone-nom']), { s: 'full', tab: 'Corps', body: 'Mesures', has: ['Tour de taille'] }],
  [corpsDom(['mesures.ratios.bloc']), { s: 'full', tab: 'Corps', body: 'Mesures', has: ['Ratios'], check: textCheck(/Taille \/ hauteur[^]*Poitrine \/ taille/) }],
  [corpsDom(['mesures.symetrie.bloc']), { s: 'full', tab: 'Corps', body: 'Mesures', has: ['Symétrie gauche / droite'], check: textCheck(/Bras[^]*Cuisses[^]*Mollets/) }],
  [corpsDom(['mesures.courbe', 'mesures.releves.explication', 'mesures.releves.liste', 'mesures.releves.supprimer', 'mesures.ratios.explication', 'mesures.symetrie.explication']), { s: 'full', tab: 'Corps', body: 'Mesures' }],
  [corpsDom(['mesures.ratios.repere']), { s: 'full', tab: 'Corps', body: 'Mesures', own: CORPS_SOURCES, has: ['referenceText'] }],
  [corpsDom(['mesures.guidee.intro', 'mesures.guidee.valeur', 'mesures.saisie.echec', 'mesures.rythme.rappel-aide', 'mesures.rythme.rappel-refuse', 'mesures.rythme.enregistrement-echec']), { s: 'full', tab: 'Corps', body: 'Mesures', own: CORPS_SOURCES }],
  [corpsDom(['sante.vide']), { s: 'empty', tab: 'Corps', body: 'Santé' }],
  [corpsDom(['sante.explication']), { s: 'full', tab: 'Corps', body: 'Santé' }],
  [corpsDom(['visbody.echec-lecture']), { s: 'failed', tab: 'Corps', body: 'VISBODY' }],
  [corpsDom(['visbody.echec-enregistrement']), { s: 'full', tab: 'Corps', body: 'VISBODY', own: CORPS_SOURCES }],
  [corpsDom(['visbody.explication', 'visbody.champs', 'visbody.segmentaires', 'visbody.mesure.derniere']), { s: 'full', tab: 'Corps', body: 'VISBODY' }],
  [corpsDom(['photos.photo.date']), { s: 'full', tab: 'Corps', body: 'Photos', has: [/10 oct|3 nov/] }],
  [corpsDom(['photos.message', 'photos.comparaison.fermer']), { s: 'full', tab: 'Corps', body: 'Photos', own: CORPS_SOURCES }],
  [corpsDom(['photos.photo.supprimer']), { s: 'full', tab: 'Corps', body: 'Photos' }],
  [/^progres\.corps\.mesures\.zones\./, { s: 'full', tab: 'Corps', body: 'Mesures', layouts: ['pc'], own: BODY_TESTS }],
  [/^progres\.corps\.mesures\.rythme\./, { s: 'full', tab: 'Corps', body: 'Mesures', own: RHYTHM_TESTS }],
  // Relecture PROG-0322 : chaque élément de Mensurations est cherché dans la section (valeur, date, période, saisie), plus par son seul titre.
  [/^progres\.corps\.mesures\.bloc$/, { s: 'full', tab: 'Corps', body: 'Mesures', check: roleCheck('region', 'Mensurations') }],
  [/^progres\.corps\.mesures\.titre$/, { s: 'full', tab: 'Corps', body: 'Mesures', check: roleCheck('heading', 'Mensurations') }],
  [/^progres\.corps\.mesures\.valeur$/, { s: 'full', tab: 'Corps', body: 'Mesures', check: all(inRegion('Mensurations', /cm/), () => /^\d+(,\d)?$/.test(norm(document.querySelector('.ct-bodyprogress__hero .ct-hero__num')?.textContent ?? ''))) }],
  [/^progres\.corps\.mesures\.date$/, { s: 'full', tab: 'Corps', body: 'Mesures', check: inRegion('Mensurations', /dernière mesure le \d/) }],
  [/^progres\.corps\.mesures\.periode$/, { s: 'full', tab: 'Corps', body: 'Mesures', check: async () => (await controlIn('Mensurations', 'radiogroup', 'Période de la courbe')()) && (await inRegion('Mensurations', /4 sem\.[^]*3 mois[^]*6 mois[^]*Tout/)()) }],
  [/^progres\.corps\.mesures\.saisie\.date$/, { s: 'full', tab: 'Corps', body: 'Mesures', check: async () => (await inRegion('Mensurations', /Date/)()) && document.querySelector('.ct-bodyprogress__entry input[type="date"]') !== null }],
  [/^progres\.corps\.mesures\.saisie\.valeur$/, { s: 'full', tab: 'Corps', body: 'Mesures', check: controlIn('Mensurations', 'textbox', 'Mesure (cm)') }],
  [/^progres\.corps\.mesures\.saisie\.enregistrer$/, { s: 'full', tab: 'Corps', body: 'Mesures', check: controlIn('Mensurations', 'button', 'Enregistrer') }],
  [/^progres\.corps\.mesures\.guidee\.ouvrir$/, { s: 'full', tab: 'Corps', body: 'Mesures', check: controlIn('Mensurations', 'button', 'Saisie guidée des 11 zones') }],
  [/^progres\.corps\.mesures\./, { s: 'full', tab: 'Corps', body: 'Mesures', own: BODY_TESTS }],
  // Relecture PROG-0322 : le titre seul prouve `titre` ; `bloc` exige aussi un contenu (valeur importée, saisie, photo datée).
  [/^progres\.corps\.sante\.titre$/, { s: 'full', tab: 'Corps', body: 'Santé', has: ['Importé de Santé (Renpho)'] }],
  [/^progres\.corps\.sante\.bloc$/, { s: 'full', tab: 'Corps', body: 'Santé', has: ['Importé de Santé (Renpho)'], check: textCheck(/18,5/) }],
  [/^progres\.corps\.sante\./, { s: 'full', tab: 'Corps', body: 'Santé', own: BODY_TESTS }],
  [/^progres\.corps\.visbody\.titre$/, { s: 'full', tab: 'Corps', body: 'VISBODY', has: ['Bilans VISBODY'] }],
  [/^progres\.corps\.visbody\.bloc$/, { s: 'full', tab: 'Corps', body: 'VISBODY', has: ['Bilans VISBODY'], check: () => screen.queryAllByRole('button', { name: 'Enregistrer le bilan' }).length > 0 }],
  [/^progres\.corps\.visbody\./, { s: 'full', tab: 'Corps', body: 'VISBODY', own: BODY_TESTS }],
  [/^progres\.corps\.photos\.titre$/, { s: 'full', tab: 'Corps', body: 'Photos', has: ['Photos de progression'] }],
  [/^progres\.corps\.photos\.bloc$/, { s: 'full', tab: 'Corps', body: 'Photos', has: ['Photos de progression'], check: textCheck(/10 oct[^]*3 nov|3 nov[^]*10 oct/) }],
  [/^progres\.corps\.photos\./, { s: 'full', tab: 'Corps', body: 'Photos', own: BODY_TESTS }],
];

const planFor = (e: InventoryElement): Plan | undefined => RULES.find(([re]) => re.test(e.id))?.[1];

/** Preuve portée par le test d'un bloc : un fichier nommé existe et cite la clé (chemin entre guillemets), son texte ou un repère `has`. */
function ownProof(e: InventoryElement, plan: Plan): boolean {
  const needles = [...keysOf(e).map((k) => k.split('#')[1] ?? ''), ...keysOf(e).map((k) => norm(text(k)).split(/\{\w+\}/)[0]?.slice(0, 24) ?? ''), ...(plan.has ?? []).filter((h): h is string => typeof h === 'string')].filter((n) => n.length >= 2);
  return (plan.own ?? []).some((file) => {
    if (!existsSync(file)) return false;
    const body = norm(readFileSync(file, 'utf8'));
    return needles.some((n) => body.includes(n));
  });
}

async function reset(): Promise<void> {
  for (const close of screen.queryAllByRole('button', { name: tDisclosure('close') })) fireEvent.click(close);
  const active = document.activeElement;
  if (active instanceof HTMLElement) await act(async () => void active.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
}

beforeAll(async () => {
  // Import à froid des blocs avant les attentes (FIX-0302b) : aucun délai allongé.
  await Promise.all([
    import('./SectionNoticeProgress'),
    import('../recovery/RecoveryProgress'),
    import('../progress/TrainingProgress'),
    import('../progress/WeeklyReview'),
    import('../strength/StrengthScore'),
    import('../../../content/strength/standards.json'),
    import('../../../content/exercises/exercises.json'),
    import('../../../content/exercises/muscles.json'),
    import('../bodyProgress/BodyProgress'),
    import('../settings/measurementRhythm/MeasurementRhythmSettings'),
    import('../../db/repositories/sql/bodyRepositories'),
    import('../cardio/CardioProgress'),
    import('../tracking/TrackingProgress'),
  ]);
}, 60_000);
beforeEach(async () => {
  useNavigationStore.setState(INITIAL_NAVIGATION);
  db = await openBaseDb(DEVICE, NOW);
});
afterEach(async () => {
  cleanup();
  for (const key of ['share', 'canShare']) Reflect.deleteProperty(navigator, key);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await db.close();
});

describe('PROG-0322 : chaque élément de l’inventaire de Progrès reste accessible dans les 4 onglets (D-1012)', () => {
  it('chaque élément a une sonde ; chaque sonde a un texte, une vérification ou une preuve nommée', () => {
    expect(inventory.elements.filter((e) => planFor(e) === undefined).map((e) => e.id)).toEqual([]);
    const blind = inventory.elements.filter((e) => {
      const plan = planFor(e) as Plan;
      return plan.own === undefined && plan.has === undefined && plan.check === undefined && keysOf(e).flatMap(keyRegexes).length === 0;
    });
    expect(blind.map((e) => e.id)).toEqual([]);
  });

  it('les éléments prouvés par le test de leur bloc y sont bien cités', () => {
    const missing = inventory.elements.filter((e) => planFor(e)?.own !== undefined && !ownProof(e, planFor(e) as Plan)).map((e) => e.id);
    expect(missing).toEqual([]);
  });

  const scenarios = Array.from(new Set(RULES.filter(([, p]) => p.own === undefined).map(([, p]) => p.s)));
  const concerned = (s: ScenarioId, layout: Layout): InventoryElement[] =>
    inventory.elements.filter((e) => {
      const plan = planFor(e);
      if (plan === undefined || plan.own !== undefined || plan.s !== s) return false;
      if (plan.layouts !== undefined && !plan.layouts.includes(layout)) return false;
      return e.plateforme === 'les-deux' || (e.plateforme === 'iphone') === (layout === 'mobile');
    });

  describe.each(['mobile', 'pc'] as const)('%s', (layout) => {
    it.each(scenarios)('scénario %s : chaque élément concerné est trouvé dans son onglet, au bout de son chemin', async (s) => {
      const elements = concerned(s, layout);
      if (elements.length === 0) return;
      viewport(layout);
      await SCENARIOS[s](layout === 'mobile');
      const user = createUser();
      mount(layout, dataFor(s));
      expect(await screen.findByRole('tablist', { name: 'Progrès' })).toBeInTheDocument();
      const failures: string[] = [];
      const groups = new Map<string, InventoryElement[]>();
      for (const e of elements) {
        const plan = planFor(e) as Plan;
        const key = [plan.tab, plan.body ?? '', ...(plan.path ?? [])].join(' | ');
        groups.set(key, [...(groups.get(key) ?? []), e]);
      }
      for (const [key, group] of groups) {
        const first = planFor(group[0] as InventoryElement) as Plan;
        await openTab(first.tab, first.body);
        let stepError: string | null = null;
        try {
          await openPath(user, screen, first.path ?? []);
        } catch (error) {
          stepError = (error as Error).message.split('\n')[0] ?? '';
        }
        let budget = 2500;
        for (const e of group) {
          const plan = planFor(e) as Plan;
          if (stepError !== null) {
            failures.push(`${e.id} : ${stepError}`);
            continue;
          }
          const started = Date.now();
          try {
            if (plan.act) await plan.act();
            const patterns = plan.has ?? keysOf(e).flatMap(keyRegexes);
            const ok = plan.check ? (await seen(plan.has ?? [/./], Math.max(budget, 1))) && (await plan.check()) : await seen(patterns, Math.max(budget, 1));
            if (!ok) failures.push(`${e.id} : introuvable (${key})`);
          } catch (error) {
            failures.push(`${e.id} : ${(error as Error).message.split('\n')[0] ?? ''}`);
          }
          budget = Math.max(0, budget - (Date.now() - started));
        }
        await reset();
      }
      expect(failures).toEqual([]);
    }, 60_000);
  });

  it('D-1013 : aucune consigne PC sur l’iPhone, aucune consigne iPhone sur le PC', async () => {
    viewport('mobile');
    await SCENARIOS.full(true);
    mount('mobile', db.data);
    for (const tab of ['Séances', 'Force', 'Récup'] as const) {
      await openTab(tab);
      await act(async () => undefined);
      expect(domText()).not.toMatch(/Ctrl|Maj\+|clavier|souris|PC seulement/);
    }
    cleanup();
    viewport('pc');
    mount('pc', db.data);
    for (const tab of ['Séances', 'Force', 'Récup'] as const) {
      await openTab(tab);
      await act(async () => undefined);
      expect(domText()).not.toMatch(/glisse|balaie|Face ID|touche l’écran/);
    }
  });
});
