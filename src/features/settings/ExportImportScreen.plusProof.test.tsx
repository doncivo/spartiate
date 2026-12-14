import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildExportArchive, type ExportData } from '../../domain/exportImport/archive';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId, LocalDate } from '../../domain/types';
import { createMemoryFiles, type MemoryFiles } from '../../platform/files';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { tExportImport } from '../../i18n/exportImportText';
import { ExportImportScreen } from './ExportImportScreen';

/** PLUS-0324 (lot C) : états de l'écran « Export et import » (export trop gros, aperçu, mode, remplacement, résultat, échec). */
const huge = vi.hoisted(() => ({ on: false }));
vi.mock('../../domain/exportImport/archive', async (original) => {
  const real = await original<Record<string, unknown>>() as { buildExportArchive: typeof buildExportArchive };
  return {
    ...real,
    buildExportArchive: (...args: Parameters<typeof buildExportArchive>) =>
      huge.on ? Promise.resolve({ bytes: new Uint8Array(48 * 1024 * 1024 + 1), fileName: 'spartiate-export-2026-10-05.zip', dataSha256: '' }) : real.buildExportArchive(...args),
  };
});

const DEVICE = '60000000-0000-4000-8000-0000000003c6' as DeviceId;
const DATA: ExportData = {
  profile: { id: 'profile|singleton', sex: 'male', birthYear: 1990, heightCm: 181, goal: null, experience: null, units: 'metric' },
  weights: [
    { id: 'weight|2026-10-04|manual', date: '2026-10-04', kg: 82.4, source: 'manual', timezone: 'Europe/Paris', healthUuid: null, measuredAt: null },
    { id: 'weight|2026-10-05|manual', date: '2026-10-05', kg: 82.1, source: 'manual', timezone: 'Europe/Paris', healthUuid: null, measuredAt: null },
  ],
  settings: { 'ui.theme': 'light' },
};

describe('Plus › Export et import : états (lot C)', () => {
  let db: TestDb;
  let files: MemoryFiles;
  const open = (data = db.data) => {
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data, files });
    return render(
      <AppContainerProvider container={container}>
        <ExportImportScreen />
      </AppContainerProvider>,
    );
  };
  const archive = async (): Promise<Uint8Array> => (await buildExportArchive(DATA, { date: '2026-10-05T08:00:00.000Z', sv: 1 })).bytes;
  const pick = async (): Promise<HTMLElement> => {
    fireEvent.click(await screen.findByRole('button', { name: 'Choisir une archive…' }));
    return screen.findByRole('region', { name: 'Aperçu de l’import' });
  };

  // Chargements à la demande de l'export (horizon de remise à zéro) : à froid, ils dépassent l'attente d'un `findBy`.
  beforeAll(async () => {
    await Promise.all([import('../../sync/meta'), import('../../sync/dataReset'), import('../../db/repositories/sql/exportImportRepository'), import('../../domain/exportImport/plan')]);
  }, 60_000);
  beforeEach(async () => {
    huge.on = false;
    db = await openBaseDb(DEVICE, '2026-10-05T08:00:00.000Z');
    files = createMemoryFiles();
  });
  afterEach(async () => {
    cleanup();
    await db.close();
  });

  it('plus.export-import.export.non-reimportable : archive de plus de 48 Mio, refus dit en toutes lettres, rien d’enregistré', async () => {
    huge.on = true;
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Exporter mes données' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('L’archive dépasse 48 Mio : Spartiate ne saurait pas la réimporter. Rien n’a été enregistré.');
    expect(files.saved).toHaveLength(0);
  });

  it('plus.export-import.export.trop-gros : le service de fichiers refuse (too-large), message dédié', async () => {
    files.failNext('too-large');
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Exporter mes données' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('L’archive est trop volumineuse pour être enregistrée.');
  });

  it('plus.export-import.import.apercu-fichier, .mode, .mode-fusion : l’aperçu nomme le fichier et propose Fusionner / Remplacer (Fusionner par défaut)', async () => {
    files.setPickBytes({ name: 'ma-sauvegarde.zip', bytes: await archive() });
    open();
    const preview = await pick();
    expect(within(preview).getByText('Fichier : ma-sauvegarde.zip')).toBeInTheDocument();
    const group = within(preview).getByRole('radiogroup', { name: 'Mode d’import' });
    expect(within(group).getByRole('radio', { name: 'Fusionner' })).toBeChecked();
    expect(within(group).getByRole('radio', { name: 'Remplacer' })).not.toBeChecked();
  });

  it('plus.export-import.import.importe : après l’import, le résultat donne les trois compteurs', async () => {
    files.setPickBytes({ name: 'spartiate-export.zip', bytes: await archive() });
    open();
    await pick();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer l’import' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Import terminé. Ajouts : 4 ; modifications : 0 ; suppressions : 0.');
  });

  it('plus.export-import.import.compte-inchanges : une archive déjà importée compte ses lignes comme inchangées', async () => {
    files.setPickBytes({ name: 'spartiate-export.zip', bytes: await archive() });
    open();
    await pick();
    expect(within(screen.getByRole('region', { name: 'Aperçu de l’import' })).getByText('Inchangé : 0')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer l’import' }));
    await screen.findByRole('status');
    const again = await pick();
    expect(within(again).getByText('Inchangé : 4')).toBeInTheDocument();
    expect(within(again).getByText('Ajouts : 0')).toBeInTheDocument();
  });

  it('plus.export-import.import.remplacement-texte : la confirmation de « Remplacer » rappelle d’exporter avant', async () => {
    await (await db.data.repos.bodyWeights()).saveManual({ date: '2026-09-01' as LocalDate, kg: 90, timezone: 'Europe/Paris' }, '2026-10-05' as LocalDate);
    files.setPickBytes({ name: 'spartiate-export.zip', bytes: await archive() });
    open();
    const preview = await pick();
    fireEvent.click(within(preview).getByRole('radio', { name: 'Remplacer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer l’import' }));
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Pense à exporter tes données avant : cette suppression ne se défait pas.');
  });

  it('plus.export-import.import.import-echec : une écriture qui échoue dit que rien n’a été modifié', async () => {
    files.setPickBytes({ name: 'spartiate-export.zip', bytes: await archive() });
    open({ ...db.data, transaction: () => Promise.reject(new Error('boom')) } as unknown as typeof db.data);
    await pick();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer l’import' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('L’import a échoué : rien n’a été modifié.');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Choisir une archive…' })).not.toBeDisabled());
    expect(await db.driver.select('SELECT 1 FROM body_weight')).toEqual([]);
  });

  const horizon = (iso: string): string => `${String(Date.parse(iso)).padStart(15, '0')}-0000-${DEVICE}`;

  it('plus.export-import.export.indisponible : le service de fichiers répond « indisponible », l’export le dit', async () => {
    files.failNext('unavailable');
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Exporter mes données' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(tExportImport('exportUnavailable'));
  });

  it('plus.export-import.import.refuse-avant-reset : archive d’avant « Repartir de zéro », refus avant l’aperçu', async () => {
    const { META } = await import('../../sync/meta');
    await db.data.repos.sync.setMeta(META.dataResetApplied, horizon('2026-12-01T00:00:00.000Z'));
    files.setPickBytes({ name: 'spartiate-export.zip', bytes: await archive() });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Choisir une archive…' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Archive refusée : elle date d’avant « Repartir de zéro ». Rien n’a été modifié.');
  });

  it('plus.export-import.import.refuse-non-prouve : archive sans preuve que son appareil avait appliqué la remise à zéro', async () => {
    const { META } = await import('../../sync/meta');
    await db.data.repos.sync.setMeta(META.dataResetApplied, horizon('2026-09-01T00:00:00.000Z'));
    files.setPickBytes({ name: 'spartiate-export.zip', bytes: await archive() });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Choisir une archive…' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(tExportImport('refusedUnproven'));
  });
});
