import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ArchiveError, EXPORT_SV, IMPORT_ZIP_LIMITS, TRAINING_EXPORT_TABLES, buildExportArchive, parseExportArchive, type ExportData } from '../../domain/exportImport/archive';
import * as fullExport from '../../domain/exportImport/fullExport';
import { readZip } from '../../domain/exportImport/zip';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { exportImportFr } from '../../i18n/fr.exportImport';
import { createMemoryFiles, type MemoryFiles } from '../../platform/files';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { ExportImportScreen } from './ExportImportScreen';

/**
 * AUDIT-SYNC, DA-5 : l'archive est relue par les règles de l'import avant d'être enregistrée ; une ligne qu'elles refusent est nommée, rien
 * n'est enregistré, sauf l'export complet, enregistré avec un avertissement (SUITES-0347b, D-1429, Q-242 B). UB-6 : les textes nomment toutes les familles de l'archive. Données synthétiques.
 */
const DEVICE = '60000000-0000-4000-8000-0000000003d5' as DeviceId;
/** Acceptée par la base (CHECK de la migration 0029), refusée par le domaine (espace dans l'adresse). */
const BAD_URL = 'https://exemple.test/une video';
const FULL = 'Export complet (CSV et JSON)';

describe('DA-5 : export relu avant d’être enregistré', () => {
  let db: TestDb;
  let files: MemoryFiles;
  // Chargements à la demande de l'export : à froid, ils dépassent l'attente d'un `findBy`.
  beforeAll(async () => {
    await Promise.all([import('../../sync/meta'), import('../../db/repositories/sql/exportImportRepository'), import('../sync/carryReportText')]);
  });
  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-10-05T08:00:00.000Z');
    files = createMemoryFiles();
  });
  afterEach(async () => {
    cleanup();
    await db.close();
  });
  const link = (url: string) =>
    db.driver.execute(
      `INSERT INTO exercise_video_link (id, exercise_id, url, created_at, updated_at, device_id, hlc) VALUES ('video|bench-press-barbell', 'bench-press-barbell', ?, '2026-10-05T08:00:00.000Z', '2026-10-05T08:00:00.000Z', ?, ?)`,
      [url, DEVICE, `001759651200000-0000-${DEVICE}`],
    );
  const open = () => {
    const container = createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, files });
    render(
      <AppContainerProvider container={container}>
        <ExportImportScreen />
      </AppContainerProvider>,
    );
  };

  it('« Exporter mes données » : ligne que l’import refuserait : donnée nommée, rien d’enregistré', async () => {
    await link(BAD_URL);
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Exporter mes données' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Lien vidéo');
    expect(alert).toHaveTextContent('Rien n’a été enregistré.');
    expect(files.saved).toHaveLength(0);
  });

  it('D-1429 : « Export complet », même ligne : enregistré et lisible, avec l’avertissement (pas réimportable, donnée nommée), jamais le message de succès', async () => {
    await link(BAD_URL);
    open();
    fireEvent.click(await screen.findByRole('button', { name: FULL }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Archive complète enregistrée, mais elle ne pourra pas être réimportée');
    expect(alert).toHaveTextContent('type : Lien vidéo');
    expect(screen.queryByRole('status')).toBeNull();
    expect(files.saved).toHaveLength(1);
    const csv = readZip(files.saved[0]?.data as Uint8Array, IMPORT_ZIP_LIMITS).find((f) => f.name === 'csv/exercise_video_link.csv');
    expect(new TextDecoder().decode(csv?.data)).toContain(BAD_URL);
  });

  it('D-1429 : donnée refusée et enregistrement annulé ou en échec : rien n’est dit enregistré', async () => {
    await link(BAD_URL);
    const save = vi.spyOn(files, 'save').mockResolvedValueOnce({ saved: false });
    open();
    const button = await screen.findByRole('button', { name: FULL });
    fireEvent.click(button);
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(button).toBeEnabled());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    files.failNext('write-failed');
    fireEvent.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent('n’a pas pu être enregistrée');
    expect(screen.queryByText(/Archive complète enregistrée/)).toBeNull();
  });

  it('D-1429 : archive complète illisible (et non une donnée refusée) : toujours refusée', async () => {
    const broken = vi.spyOn(fullExport, 'buildFullExport').mockResolvedValueOnce({ fileName: 'x.zip', bytes: new Uint8Array([1, 2, 3]) } as never);
    open();
    fireEvent.click(await screen.findByRole('button', { name: FULL }));
    expect(await screen.findByRole('alert')).toHaveTextContent('n’a pas réussi à relire l’archive');
    expect(files.saved).toHaveLength(0);
    broken.mockRestore();
  });

  it('ligne valide : archive enregistrée, relisible', async () => {
    await link('https://exemple.test/video');
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Exporter mes données' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Archive enregistrée');
    expect(files.saved).toHaveLength(1);
  });

  it('le refus porte la table fautive (tables d’entraînement, pesées, profil)', async () => {
    const refusal = async (data: ExportData): Promise<unknown> => {
      const { bytes } = await buildExportArchive(data, { date: '2026-10-05T08:00:00.000Z', sv: EXPORT_SV });
      return parseExportArchive(bytes, { currentSv: EXPORT_SV, currentYear: 2026 }).then(() => null, (e: unknown) => (e instanceof ArchiveError ? [e.code, e.table] : e));
    };
    const empty: ExportData = { profile: null, weights: [], settings: {} };
    expect(await refusal({ ...empty, training: { exercise_video_link: [{ id: 'video|x', values: { exercise_id: 'x', url: BAD_URL } }] } })).toEqual(['invalid-data', 'exercise_video_link']);
    expect(await refusal({ ...empty, weights: [{ id: 'weight|2026-10-04|manual', date: '2026-10-04', kg: -1, source: 'manual', timezone: 'Europe/Paris', healthUuid: null, measuredAt: null }] })).toEqual(['invalid-data', 'body_weight']);
    expect(await refusal({ ...empty, profile: { id: 'profile|singleton', sex: 'male', birthYear: 1700, heightCm: 181, goal: null, experience: null, units: 'metric' } })).toEqual(['invalid-data', 'profile']);
  });
});

describe('UB-6 : les textes nomment toutes les familles de l’archive', () => {
  /** Mot clé qui nomme chaque table d'entraînement : une table nouvelle sans mot clé fait échouer le test. */
  const ENTRAINEMENT = /entraînement/;
  const NUTRITION = /nutrition/;
  const RECUPERATION = /récupération/;
  const WORDS: Readonly<Record<(typeof TRAINING_EXPORT_TABLES)[number], RegExp>> = {
    exercise: ENTRAINEMENT, equipment_profile: ENTRAINEMENT, routine: ENTRAINEMENT, routine_day: ENTRAINEMENT, routine_exercise: ENTRAINEMENT, workout: ENTRAINEMENT, workout_set: ENTRAINEMENT,
    progression_profile: ENTRAINEMENT, recommendation_decision: ENTRAINEMENT, mesocycle: ENTRAINEMENT,
    food: NUTRITION, food_portion: NUTRITION, meal_entry: NUTRITION, nutrition_target: NUTRITION, day_completeness: NUTRITION, recipe: NUTRITION, recipe_ingredient: NUTRITION, food_favorite: NUTRITION,
    recovery_day: RECUPERATION, muscle_recovery: RECUPERATION, recovery_factor: RECUPERATION,
    measurement: /mensurations/, progress_photo: /photos de progression/i, supplement: /compléments/, supplement_intake: /compléments/, cardio_session: /cardio/,
    injury: /gênes déclarées/, water_intake: /verres d’eau/, exercise_exclusion: /exercices écartés/, exercise_video_link: /liens vidéo/,
  };
  it.each(['exportHint', 'mergeHint', 'replaceHint'] as const)('%s', (key) => {
    for (const table of TRAINING_EXPORT_TABLES) expect(exportImportFr[key], table).toMatch(WORDS[table]);
  });
  it('l’avertissement de l’export cite les gênes parmi les données de santé', () => {
    expect(exportImportFr.exportWarning).toMatch(/gênes/);
  });
});
