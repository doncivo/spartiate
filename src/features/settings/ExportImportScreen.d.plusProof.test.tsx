import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { createMemoryFiles, type MemoryFiles } from '../../platform/files';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { tExportImport } from '../../i18n/exportImportText';
import { ExportImportScreen } from './ExportImportScreen';

/** PLUS-0324 (lot D) : Plus › Données › Export et import, états d'échec de l'export (enregistrement indisponible) et de l'import (archive refusée). */
const DEVICE = '60000000-0000-4000-8000-0000000003d6' as DeviceId;

describe('Plus › Export et import : échecs (lot D)', () => {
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

  it('plus.export-import.export.indisponible : l’enregistrement de fichiers est indisponible, le message est dit en entier', async () => {
    files.failNext('unavailable');
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Exporter mes données' }));
    expect(await screen.findByText(tExportImport('exportUnavailable'))).toHaveAttribute('role', 'alert');
    expect(screen.getByText('L’enregistrement de fichiers n’est pas disponible ici.')).toBeInTheDocument();
  });

  it('plus.export-import.import.refuse : un fichier qui n’est pas une archive est refusé avec sa raison, rien n’est modifié', async () => {
    files.setPickBytes({ name: 'x.txt', bytes: new TextEncoder().encode('ce n’est pas une archive') });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Choisir une archive…' }));
    expect(await screen.findByText(tExportImport('refused', { reason: tExportImport('reasonNotZip') }))).toHaveAttribute('role', 'alert');
    expect(screen.getByText('Archive refusée : ce fichier n’est pas une archive Spartiate. Rien n’a été modifié.')).toBeInTheDocument();
  });
});
