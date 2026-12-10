import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { asEntityId, type DeviceId } from '../../domain/types';
import { utcToLocal } from '../../domain/timeZone';
import { tHealth } from '../../i18n/healthText';
import { detectTimeZone } from '../../platform/timeZone';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import type { RecoverySampleRepository } from '../../db/repositories/recoverySampleRepository';
import type { ShortcutFileRead, ShortcutFilesReader } from '../../platform/shortcutFiles';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { RecoveryImportSection } from './RecoveryImportSection';
import { SLEEP_RULES_VERSION } from './recoveryImport/service';

/** PLUS-0324 (lot C) : section « Récupération depuis Raccourcis » montée seule (iPhone). Échantillons synthétiques, aucune valeur réelle. */
vi.mock('../../platform/desktop/log', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), logFailure: vi.fn() }));

const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003c5');
const HRV = '2026-10-01T03:12:00+01:00;48,5;ms\n';
const reads = (hrv: ShortcutFileRead): ShortcutFileRead[] => [hrv, { name: 'fc-repos.csv', state: 'absent' }, { name: 'sommeil.csv', state: 'absent' }, { name: 'pas.csv', state: 'absent' }];
const folder = (plan: () => ShortcutFileRead[] | null): ShortcutFilesReader => ({ kind: 'folder', automatic: true, read: async () => plan() });
const idle: ShortcutFilesReader = { kind: 'picker', automatic: false, read: async () => null };

describe('PLUS-0324 lot C : RecoveryImportSection', () => {
  let db: TestDb;
  let container: AppContainer;
  const mount = (reader: ShortcutFilesReader) =>
    render(
      <AppContainerProvider container={container}>
        <RecoveryImportSection reader={reader} fallback={idle} />
      </AppContainerProvider>,
    );
  const section = async () => within(await screen.findByRole('region', { name: 'Récupération depuis Raccourcis' }));

  beforeAll(async () => {
    await import('../training/content').then((m) => m.loadTrainingContent());
    await import('../notifications');
  });
  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-10-01T10:00:00.000Z');
    await db.data.repos.settings.set('recovery.sleepRulesVersion', SLEEP_RULES_VERSION);
    container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'tauri', os: 'ios' } });
  });
  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    await db.close();
  });

  it('plus.apple-sante-recuperation.import.aide, plus.apple-sante-recuperation.import.aide-choix, plus.apple-sante-recuperation.import.type-hrv, plus.apple-sante-recuperation.import.type-fc, plus.apple-sante-recuperation.import.type-sommeil, plus.apple-sante-recuperation.import.type-pas, plus.apple-sante-recuperation.import.guide : iPhone, rien d’importé', async () => {
    mount(folder(() => null));
    const s = await section();
    expect(
      s.getByText('Le raccourci « Spartiate — récupération » écrit hrv.csv, fc-repos.csv, sommeil.csv et pas.csv dans iCloud Drive › Spartiate › sante. Spartiate les lit seul à l’ouverture (au plus toutes les 30 minutes) et quand tu touches « Importer maintenant ». Aucune donnée n’est envoyée à un service tiers ; les résumés passent par ta synchro chiffrée.',
      ),
    ).toBeInTheDocument();
    expect(
      s.getByText('Si le dossier n’est pas lu, « Choisir les fichiers » ouvre le sélecteur d’iOS : sélectionne les quatre fichiers du dossier sante d’un coup (iOS télécharge ceux qui sont encore dans iCloud).'),
    ).toBeInTheDocument();
    expect(s.getByText('Variabilité cardiaque (hrv.csv)')).toBeInTheDocument();
    expect(s.getByText('FC au repos (fc-repos.csv)')).toBeInTheDocument();
    expect(s.getByText('Sommeil (sommeil.csv)')).toBeInTheDocument();
    expect(s.getByText('Pas (pas.csv)')).toBeInTheDocument();
    expect(s.getByText('Pas de raccourci ? Le guide « Santé par Raccourcis » est dans le dépôt de Spartiate : docs/guide-raccourcis-sante.md.')).toBeInTheDocument();
  });

  it('plus.apple-sante-recuperation.import.dernier : après un import, la date du dernier import est dite', async () => {
    mount(folder(() => reads({ name: 'hrv.csv', state: 'ok', text: HRV })));
    const s = await section();
    fireEvent.click(s.getByRole('button', { name: 'Importer maintenant' }));
    const { time } = utcToLocal('2026-10-01T10:00:00.000Z', detectTimeZone() ?? 'Europe/Paris');
    expect(await s.findByText(tHealth('recLast', { date: '01/10/2026', time }))).toBeInTheDocument();
  });

  it('plus.apple-sante-recuperation.import.illisible : hrv.csv illisible', async () => {
    mount(folder(() => reads({ name: 'hrv.csv', state: 'unreadable' })));
    const s = await section();
    fireEvent.click(s.getByRole('button', { name: 'Importer maintenant' }));
    expect(await s.findByText('Fichier illisible : rien n’a été lu pour ce type.')).toBeInTheDocument();
  });

  it('plus.apple-sante-recuperation.import.inacheve : un fichier sans saut de ligne final est refusé', async () => {
    mount(folder(() => reads({ name: 'hrv.csv', state: 'ok', text: HRV.trimEnd() })));
    const s = await section();
    fireEvent.click(s.getByRole('button', { name: 'Importer maintenant' }));
    expect(
      await s.findByText('Fichier refusé : il ne finit pas par un saut de ligne, sa dernière ligne a peut-être été coupée. Rien n’a été lu pour ce type. Dans le raccourci « Spartiate — récupération », ajoute après « Combiner le texte » une action « Texte » qui contient le texte combiné suivi d’un retour à la ligne, puis enregistre ce texte (guide, partie B.1).',
      ),
    ).toBeInTheDocument();
  });

  it('plus.apple-sante-recuperation.import.echec : l’écriture d’un type échoue', async () => {
    const real = await db.data.repos.recoverySamples();
    const failing = new Proxy(real, {
      get: (target, key, receiver) => {
        if (key === 'insertMany') return async () => Promise.reject(new Error('écriture refusée (test)'));
        const value: unknown = Reflect.get(target, key, receiver);
        return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
      },
    }) as RecoverySampleRepository;
    vi.spyOn(db.data.repos, 'recoverySamples').mockImplementation(async () => failing);
    mount(folder(() => reads({ name: 'hrv.csv', state: 'ok', text: HRV })));
    const s = await section();
    fireEvent.click(s.getByRole('button', { name: 'Importer maintenant' }));
    await waitFor(() =>
      expect(s.getByText('Import impossible pour ce type. Réessaie ; le détail est dans le journal technique (Plus › Journaux sur le PC, Plus › APP › Journaux sur l’iPhone).')).toHaveAttribute('role', 'alert'),
    );
  });
});
