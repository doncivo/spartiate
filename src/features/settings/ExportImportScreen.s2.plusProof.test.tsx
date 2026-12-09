import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildExportArchive, type ExportData } from '../../domain/exportImport/archive';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId, LocalDate } from '../../domain/types';
import { createMemoryFiles, type MemoryFiles } from '../../platform/files';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { tExportImport } from '../../i18n/exportImportText';
import { ExportImportScreen } from './ExportImportScreen';

/** PLUS-0324 (lot s2) : bouton d'export complet et titre de la confirmation de remplacement. */
const DEVICE = '60000000-0000-4000-8000-0000000003d3' as DeviceId;
const DATA: ExportData = {
  profile: { id: 'profile|singleton', sex: 'male', birthYear: 1990, heightCm: 181, goal: null, experience: null, units: 'metric' },
  weights: [{ id: 'weight|2026-10-05|manual', date: '2026-10-05', kg: 82.1, source: 'manual', timezone: 'Europe/Paris', healthUuid: null, measuredAt: null }],
  settings: { 'ui.theme': 'light' },
};

describe('Plus › Export et import : lot s2', () => {
  let db: TestDb;
  let files: MemoryFiles;
  const open = () => {
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, files });
    return render(
      <AppContainerProvider container={container}>
        <ExportImportScreen />
      </AppContainerProvider>,
    );
  };
  beforeAll(async () => {
    await Promise.all([import('../../sync/meta'), import('../../sync/dataReset'), import('../../db/repositories/sql/exportImportRepository'), import('../../domain/exportImport/plan')]);
  }, 60_000);
  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-10-05T08:00:00.000Z');
    files = createMemoryFiles();
  });
  afterEach(async () => {
    cleanup();
    await db.close();
  });

  it('plus.export-import.export.exporter-complet : le bouton d’export complet est proposé', async () => {
    open();
    expect(await screen.findByRole('button', { name: tExportImport('exportFullButton') })).toBeInTheDocument();
  });

  it('plus.export-import.import.remplacement-confirmation : « Remplacer » avec une ligne à supprimer demande confirmation, titre avec le compte', async () => {
    await (await db.data.repos.bodyWeights()).saveManual({ date: '2026-09-01' as LocalDate, kg: 90, timezone: 'Europe/Paris' }, '2026-10-05' as LocalDate);
    files.setPickBytes({ name: 'spartiate-export.zip', bytes: (await buildExportArchive(DATA, { date: '2026-10-05T08:00:00.000Z', sv: 1 })).bytes });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Choisir une archive…' }));
    const preview = await screen.findByRole('region', { name: 'Aperçu de l’import' });
    fireEvent.click(within(preview).getByRole('radio', { name: 'Remplacer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer l’import' }));
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(tExportImport('replaceTitle', { n: 1 }));
  });

  it('plus.export-import.export.complet-enregistre : l’export complet enregistre l’archive et l’annonce', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Export complet (CSV et JSON)' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Archive complète enregistrée');
    expect(files.saved).toHaveLength(1);
  });

  it('plus.export-import.export.echec : une écriture qui échoue dit que rien n’a été modifié', async () => {
    files.failNext('write-failed');
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Exporter mes données' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('L’archive n’a pas pu être enregistrée. Rien n’a été modifié.');
  });

  it('plus.export-import.import.aide-fusion, aide-remplacement : l’aperçu explique le mode choisi', async () => {
    files.setPickBytes({ name: 'spartiate-export.zip', bytes: (await buildExportArchive(DATA, { date: '2026-10-05T08:00:00.000Z', sv: 1 })).bytes });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Choisir une archive…' }));
    const preview = await screen.findByRole('region', { name: 'Aperçu de l’import' });
    expect(within(preview).getByText(tExportImport('mergeHint'))).toBeInTheDocument();
    fireEvent.click(within(preview).getByRole('radio', { name: 'Remplacer' }));
    expect(within(preview).getByText(tExportImport('replaceHint'))).toBeInTheDocument();
  });
});
