import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { createMemoryFiles, type MemoryFiles } from '../../platform/files';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { ExportImportScreen } from './ExportImportScreen';

/**
 * CSV-0340 (BL-227, D-1055 ; D-1190 à D-1193, réponses A d'Ali du 15/12) : Plus › Export et import, bouton secondaire « Exporter les
 * séances (CSV) » sous l'export complet, avec la phrase validée ; fichier `spartiate-series-AAAA-MM-JJ.csv` (jour local), une ligne par
 * série cochée des séances terminées, « ; », virgule décimale, UTF-8 avec BOM ; enregistrement par `saveFile` (annulation sans message,
 * échec dit). Base SQLite réelle, données inventées (D-38).
 */
const DEVICE = '60000000-0000-4000-8000-0000000003e1' as DeviceId;
const W = '7e2d1c3a-0000-4000-8000-0000000003e1';
const OPEN = '7e2d1c3a-0000-4000-8000-0000000003e2';
const NAME = 'Exporter les séances (CSV)';

describe('CSV-0340 : Plus › Export et import › Exporter les séances (CSV)', () => {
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
    await Promise.all([import('../../sync/meta'), import('../../db/repositories/sql/exportImportRepository'), import('../../domain/exportImport/setsCsv')]);
  }, 60_000);
  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-12-01T17:05:00.000Z');
    files = createMemoryFiles();
  });
  afterEach(async () => {
    cleanup();
    await db.close();
  });

  async function seed(): Promise<void> {
    const r = await db.data.repos.workouts();
    await r.start({ source: 'empty', id: W, name: 'Haut A' });
    const added = await r.addExercise(W, { exerciseId: 'bench-press-barbell', exerciseName: 'Développé couché', sets: 3 });
    const sets = added.sets.filter((s) => s.exerciseId === 'bench-press-barbell');
    const [first, second] = sets;
    if (first === undefined || second === undefined) throw new Error('séries attendues');
    await r.validateSet(first.id, { reps: 8, loadKg: 82.5 });
    await r.validateSet(second.id, { reps: 6, loadKg: 85 });
    db.clock.advance(60_000);
    await db.data.transaction(async (repos) => (await repos.workouts()).close(W));
    db.clock.advance(60_000);
    await r.start({ source: 'empty', id: OPEN, name: 'En cours' });
  }

  it('bouton secondaire sous l’export complet, avec sa phrase', async () => {
    open();
    const button = await screen.findByRole('button', { name: NAME });
    const full = screen.getByRole('button', { name: 'Export complet (CSV et JSON)' });
    expect(full.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Une ligne par série de tes séances terminées, à ouvrir dans un tableur.')).toBeInTheDocument();
  });

  it('enregistre le fichier des séries (nom, type, BOM, en-tête, une ligne par série cochée, séance en cours absente) et l’annonce', async () => {
    await seed();
    open();
    fireEvent.click(await screen.findByRole('button', { name: NAME }));
    expect(await screen.findByRole('status')).toHaveTextContent('Fichier des séances enregistré');
    expect(files.saved).toHaveLength(1);
    const saved = files.saved[0];
    if (saved === undefined) throw new Error('fichier attendu');
    expect(saved.suggestedName).toBe('spartiate-series-2026-12-01.csv');
    expect(saved.mime).toBe('text/csv');
    const bytes = saved.data;
    expect([bytes[0], bytes[1], bytes[2]]).toEqual([0xef, 0xbb, 0xbf]);
    const lines = new TextDecoder().decode(bytes.slice(3)).split('\r\n');
    expect(lines).toEqual([
      'date;heure;séance;exercice;série;type;répétitions;charge (kg);durée (s);distance (m);RIR;technique;côté',
      '2026-12-01;18:05;Haut A;Développé couché;1;travail;8;82,5;;;;;',
      '2026-12-01;18:05;Haut A;Développé couché;2;travail;6;85;;;;;',
      '',
    ]);
  });

  it('annulation : aucun message, rien d’enregistré', async () => {
    files.cancelNext();
    open();
    fireEvent.click(await screen.findByRole('button', { name: NAME }));
    await waitFor(() => expect(screen.getByRole('button', { name: NAME })).not.toBeDisabled());
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(files.saved).toHaveLength(0);
  });

  it('échec d’écriture : dit que le fichier n’a pas été enregistré', async () => {
    files.failNext('write-failed');
    open();
    fireEvent.click(await screen.findByRole('button', { name: NAME }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Le fichier des séances n’a pas pu être enregistré. Rien n’a été modifié.');
  });
});
