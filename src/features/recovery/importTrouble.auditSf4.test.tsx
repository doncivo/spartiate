import { readFileSync } from 'node:fs';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { RecoveryDayOutput, RecoveryDaySummary } from '../../domain/recovery';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { ShortcutFolderError, type ShortcutFileRead, type ShortcutFilesReader } from '../../platform/shortcutFiles';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { HealthBodyImportSection } from '../settings/HealthBodyImportSection';
import { healthBodyImportFor } from '../settings/healthBodyImport';
import { RecoveryImportSection } from '../settings/RecoveryImportSection';
import { shortcutImportFor } from '../settings/recoveryImport';
import { onSyncedDataApplied } from '../sync/remoteChanges';
import { RecoveryToday } from './RecoveryToday';

vi.mock('../../platform/desktop/log', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), logFailure: vi.fn() }));

/** AUDIT-0.34 (SF-4 et UI-3) : import automatique Raccourcis, son échec est gardé et dit ; son succès met à jour l'écran ouvert. Données synthétiques. */
const DEVICE = '60000000-0000-4000-8000-0000000003f4' as DeviceId;
const NOW = '2026-11-08T10:00:00.000Z';
const sleepCsv = readFileSync('tests/fixtures/recovery/sommeil.csv', 'utf8');
const FOLDER = /Dernier import en échec \(.*8 nov.*11:00\) : dossier iCloud inaccessible\./;

let db: TestDb;
let container: AppContainer;
/** Dossier dont chaque fichier est absent, illisible ou un texte ; `null` : dossier inaccessible. */
let files: Partial<Record<string, string | 'unreadable'>> | null;
const reader: ShortcutFilesReader = {
  kind: 'folder',
  automatic: true,
  read: async (names) => {
    const now = files;
    if (now === null) throw new ShortcutFolderError('not-configured');
    return names.map((name) => {
      const text = now[name];
      return (text === undefined ? { name, state: 'absent' } : text === 'unreadable' ? { name, state: 'unreadable' } : { name, state: 'ok', text }) as ShortcutFileRead;
    });
  },
};

const summary = (day: string, recovery: number | null, patch: Partial<RecoveryDaySummary> = {}): RecoveryDaySummary => ({
  day,
  level: 'A',
  recovery,
  abstainReason: null,
  quality: 'good',
  exertion: 0,
  exertionPrevDay: 0,
  sleepMinutes: 432,
  sleepNeedMinutes: 450,
  sleepScore: 96,
  bedtimeSigmaMinutes: 20,
  targetZone: null,
  hrvMs: 60,
  restingHr: 50,
  learningNights: 14,
  contributors: [],
  explanationKeys: [],
  computedAt: `${day}T07:00:00.000Z`,
  ...patch,
});
const save = async (s: RecoveryDaySummary): Promise<void> => void (await (await db.data.repos.recovery()).saveDay({ summary: s, muscles: [] } as RecoveryDayOutput));
const imported = async (at: string): Promise<void> =>
  (await db.data.repos.recoverySamples()).recordImport({ type: 'hrv', importedAt: at, newestSampleAt: null, added: 1, duplicates: 0, rejected: 0 });
const show = (ui: JSX.Element) => render(<AppContainerProvider container={container}>{ui}</AppContainerProvider>);
const card = () => screen.findByRole('region', { name: 'Récupération' });

beforeEach(async () => {
  files = {};
  db = await openBaseDb(DEVICE, NOW);
  container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'tauri', os: 'ios' } });
  shortcutImportFor(container, reader);
  healthBodyImportFor(container, reader);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe('SF-4 : échec de l’import automatique', () => {
  it('dossier inaccessible ce matin, résumé d’hier : la carte déjà ouverte le dit, et encore après un redémarrage', async () => {
    await save(summary('2026-11-07', 72));
    await imported('2026-11-07T07:00:00.000Z');
    const first = show(<RecoveryToday />);
    expect(within(await card()).queryByText(FOLDER)).toBeNull();
    files = null;
    await act(async () => void (await shortcutImportFor(container).run('open')));
    expect(await within(await card()).findByText(FOLDER)).toHaveAttribute('role', 'alert');
    first.unmount();
    show(<RecoveryToday />);
    expect(await within(await card()).findByText(FOLDER)).toBeInTheDocument();
  });

  it('Apple Santé le dit aussi ; l’import suivant réussi l’efface', async () => {
    files = null;
    await shortcutImportFor(container).run('open');
    const first = show(<RecoveryImportSection />);
    expect(await screen.findByText(FOLDER)).toHaveAttribute('role', 'alert');
    first.unmount();
    files = { 'sommeil.csv': sleepCsv };
    await shortcutImportFor(container).run('manual');
    show(<RecoveryImportSection />);
    await screen.findByText(/Dernier import : 08\/11\/2026/);
    expect(screen.queryByText(/Dernier import en échec/)).toBeNull();
  });

  it('un seul fichier illisible : il est nommé, et la carte ne dit plus « Pas de HRV mesurée »', async () => {
    await imported('2026-11-08T07:00:00.000Z');
    files = { 'hrv.csv': 'unreadable', 'sommeil.csv': sleepCsv };
    await shortcutImportFor(container).run('open');
    await save(summary('2026-11-08', null, { abstainReason: 'measure_missing_hrv', hrvMs: null }));
    show(<RecoveryToday />);
    const region = await card();
    expect(within(region).getByText(/Dernier import incomplet \(.*\)\. Non lu : HRV\./)).toBeInTheDocument();
    expect(within(region).getByText('HRV non lue au dernier import : aucun score calculé.')).toBeInTheDocument();
    expect(within(region).queryByText(/Pas de HRV mesurée/)).toBeNull();
  });

  it('fichiers importés mais calcul en échec : dit, puis effacé au calcul réussi', async () => {
    await save(summary('2026-11-07', 72));
    const recovery = await db.data.repos.recovery();
    const broken = createAppContainer({
      clock: db.clock,
      hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }),
      data: { ...db.data, repos: { ...db.data.repos, recovery: async () => ({ ...recovery, saveDay: () => Promise.reject(new Error('écriture impossible')) }) } },
      platform: { runtime: 'tauri', os: 'ios' },
    });
    files = { 'sommeil.csv': sleepCsv };
    expect(await shortcutImportFor(broken, reader).run('open')).toMatchObject({ status: 'done', recomputeFailed: true });
    const first = show(<RecoveryToday />);
    expect(await within(await card()).findByText(/Import fait, mais le calcul de la récupération a échoué/)).toHaveAttribute('role', 'alert');
    first.unmount();
    await shortcutImportFor(container).run('manual');
    show(<RecoveryToday />);
    expect(within(await card()).queryByText(/le calcul de la récupération a échoué/)).toBeNull();
  });

  it('import corps et nutrition : dossier inaccessible gardé et dit, sans effacer le dernier import réussi', async () => {
    files = { 'poids.csv': '2026-11-08T06:50:12+01:00;80;kg\n' };
    await healthBodyImportFor(container).run('manual');
    files = null;
    await healthBodyImportFor(container).run('manual');
    // Redémarrage simulé : un autre conteneur, sans résultat de session.
    container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'tauri', os: 'ios' } });
    show(<HealthBodyImportSection reader={reader} />);
    expect(await screen.findByText(/Le dossier iCloud Drive › Spartiate n’a pas pu être lu/)).toHaveAttribute('role', 'alert');
    expect(screen.getByText(/jours lus : 1 · ajoutés : 1/)).toBeInTheDocument();
  });
});

describe('SF-4 : l’échec du dossier (corps et nutrition) reste dit jusqu’au succès', () => {
  const picker = (texts: Partial<Record<string, string>> | null): ShortcutFilesReader => ({
    kind: 'picker',
    automatic: false,
    read: async (names) => (texts === null ? null : names.map((name) => (texts[name] === undefined ? { name, state: 'absent' } : { name, state: 'ok', text: texts[name] }) as ShortcutFileRead)),
  });

  it.each([
    ['sélecteur annulé', null],
    ['aucun fichier reconnu dans le choix', {}],
  ])('%s : l’échec reste affiché et gardé ; un fichier importé l’efface', async (_name, texts) => {
    files = null;
    await healthBodyImportFor(container).run('manual');
    const first = show(<HealthBodyImportSection reader={reader} fallback={picker(texts)} />);
    await screen.findByText(/Le dossier iCloud Drive › Spartiate n’a pas pu être lu/);
    await act(async () => screen.getByRole('button', { name: 'Choisir les fichiers' }).click());
    await screen.findByRole('status');
    expect(screen.getByRole('alert')).toHaveTextContent(/Le dossier iCloud Drive › Spartiate n’a pas pu être lu/);
    first.unmount();
    await healthBodyImportFor(container, reader, picker({ 'poids.csv': '2026-11-08T06:50:12+01:00;80;kg\n' })).run('pick');
    show(<HealthBodyImportSection />);
    await screen.findByText(/jours lus : 1 · ajoutés : 1/);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('SF-4, relecture à froid : seul un import réussi lève l’échec', () => {
  const picker: ShortcutFilesReader = { kind: 'picker', automatic: false, read: async () => null };

  it('dossier de nouveau lisible mais vide : la carte garde l’échec et dit la cause actuelle', async () => {
    await save(summary('2026-11-07', 72));
    await imported('2026-11-07T07:00:00.000Z');
    files = null;
    await shortcutImportFor(container).run('open');
    files = {};
    await shortcutImportFor(container).run('reread');
    show(<RecoveryToday />);
    expect(await within(await card()).findByText(/Dernier import en échec \(.*8 nov.*\) : aucun fichier trouvé/)).toHaveAttribute('role', 'alert');
  });

  it('fichier illisible devenu absent : il reste nommé', async () => {
    await imported('2026-11-07T07:00:00.000Z');
    files = { 'hrv.csv': 'unreadable', 'sommeil.csv': sleepCsv };
    await shortcutImportFor(container).run('open');
    files = { 'sommeil.csv': sleepCsv };
    await shortcutImportFor(container).run('reread');
    show(<RecoveryToday />);
    expect(await within(await card()).findByText(/Dernier import incomplet \(.*\)\. Non trouvé : HRV\./)).toBeInTheDocument();
  });

  it('chaque cause est dite avec sa date ; « Dernier import » seulement pour la plus récente', async () => {
    await save(summary('2026-11-07', 72));
    await db.data.repos.settings.set('recovery.importTrouble', { v: 1, whole: { cause: 'folder', at: NOW }, files: [{ type: 'hrv', cause: 'unread', at: '2026-11-07T07:00:00.000Z' }], recomputeAt: null });
    show(<RecoveryToday />);
    const region = await card();
    expect(within(region).getByText(FOLDER)).toBeInTheDocument();
    expect(within(region).getByText(/^Import incomplet \(.*7 nov.*08:00\)\. Non lu : HRV\./)).toBeInTheDocument();
  });

  it('corps et nutrition, dossier de nouveau lisible mais vide : l’échec reste, avec sa cause ; un fichier importé l’efface', async () => {
    files = null;
    await healthBodyImportFor(container).run('manual');
    files = {};
    await healthBodyImportFor(container).run('manual');
    const first = show(<HealthBodyImportSection />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Aucun des dix fichiers n’a été trouvé/);
    first.unmount();
    files = { 'poids.csv': '2026-11-08T06:50:12+01:00;80;kg\n' };
    await healthBodyImportFor(container).run('manual');
    show(<HealthBodyImportSection />);
    await screen.findByText(/jours lus : 1 · ajoutés : 1/);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('corps et nutrition, écriture en échec puis dossier vide : l’échec reste dit', async () => {
    await db.data.repos.settings.set('healthBody.lastImport', { at: '2026-11-07T07:00:00.000Z', failed: true, files: [], nutrition: {} });
    await healthBodyImportFor(container).run('manual');
    show(<HealthBodyImportSection />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Le dernier import a échoué/);
  });

  it('corps et nutrition, écran ouvert depuis le début : échec du dossier puis sélecteur annulé, la phrase reste', async () => {
    files = null;
    show(<HealthBodyImportSection reader={reader} fallback={picker} />);
    await act(async () => screen.getByRole('button', { name: 'Importer maintenant' }).click());
    await screen.findByText(/Spartiate n’a pas pu être lu/);
    await act(async () => screen.getByRole('button', { name: 'Choisir les fichiers' }).click());
    await screen.findByText('Aucun fichier choisi.');
    expect(screen.getByRole('alert')).toHaveTextContent(/Spartiate n’a pas pu être lu/);
  });
});

describe('UI-3 : Apple Santé ouvert pendant un import automatique', () => {
  it('« Dernier import » suit l’import, et l’échec disparaît', async () => {
    await (await db.data.repos.recoverySamples()).recordImport({ type: 'sommeil', importedAt: '2026-11-07T07:00:00.000Z', newestSampleAt: null, added: 1, duplicates: 0, rejected: 0 });
    show(<RecoveryImportSection />);
    await screen.findByText(/Dernier import : 07\/11\/2026/);
    files = { 'sommeil.csv': sleepCsv };
    await act(async () => void (await shortcutImportFor(container).run('open')));
    expect(await screen.findByText(/Dernier import : 08\/11\/2026/)).toBeInTheDocument();
    expect(screen.queryByText(/Dernier import : 07\/11\/2026/)).toBeNull();
  });
});

describe('UI-3 : l’import met à jour l’écran déjà ouvert', () => {
  it('le résumé calculé par l’import remplace celui d’hier sans changer d’onglet', async () => {
    await save(summary('2026-11-07', 72));
    show(<RecoveryToday />);
    expect(await screen.findByRole('img', { name: /72 sur 100|72/ })).toBeInTheDocument();
    files = { 'sommeil.csv': sleepCsv };
    await act(async () => void (await shortcutImportFor(container).run('open')));
    await waitFor(() => expect(screen.queryByRole('img', { name: /72/ })).toBeNull());
  });

  it('annonce les tables écrites seulement ; une relecture sans rien de nouveau n’annonce ni pesée ni repas', async () => {
    const seen: string[][] = [];
    const stop = onSyncedDataApplied((tables) => void seen.push([...tables].sort()));
    files = { 'poids.csv': '2026-11-08T06:50:12+01:00;80;kg\n', 'energie.csv': '2026-11-08T08:00:00+01:00;2300;kcal\n', 'tour-taille.csv': '2026-11-08T06:50:12+01:00;85;cm\n' };
    await healthBodyImportFor(container).run('manual');
    expect(seen).toEqual([['body_weight', 'meal_entry', 'measurement']]);
    await healthBodyImportFor(container).run('manual');
    expect(seen).toHaveLength(1);
    stop();
  });
});
