import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId, LocalDate } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tMonthlyReport } from '../../i18n/monthlyReportText';
import { createMemoryFiles, createUnavailableFiles, type FileService, type MemoryFiles } from '../../platform/files';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { MonthlyReportExport } from './MonthlyReportExport';

/** PDF-0330 (BL-210, D-1102) : Progrès › Séances › Bilan mensuel. Base de test, valeurs inventées. */

const DEVICE = '60000000-0000-4000-8000-0000000000c3' as DeviceId;
let db: TestDb;
let files: MemoryFiles;

beforeAll(async () => {
  // Bloc du générateur et contenus embarqués chargés une fois avant les tests (l'app les charge au clic) : la première transformation
  // par Vitest n'est pas mesurée dans chaque test.
  await Promise.all([import('./monthlyReport/generate'), import('../../../content/exercises/exercises.json'), import('../../../content/exercises/muscles.json'), import('../../../content/strength/standards.json')]);
});
beforeEach(async () => {
  db = await openBaseDb(DEVICE, '2026-11-02T08:00:00.000Z');
  files = createMemoryFiles();
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await db.close();
});

const mount = (service: FileService = files) =>
  render(
    <AppContainerProvider container={createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform: { runtime: 'web', os: 'other' }, files: service })}>
      <MonthlyReportExport />
    </AppContainerProvider>,
  );

/**
 * Génération réelle sur la base de test (lecture de tous les dépôts, dont les historiques des mouvements de référence, puis écriture du PDF) :
 * la première génération charge les modules de dépôts à la demande (transformés par Vitest) et dépasse le délai d'une seconde de findBy ;
 * borne explicite, comme logsUnavailable.test.tsx pour une première lecture.
 */
const GENERATION = { timeout: 10_000 } as const;

const region = () => screen.findByRole('region', { name: tMonthlyReport('blockTitle') });
const exportButton = () => screen.getByRole('button', { name: tMonthlyReport('export') });

/**
 * Texte du PDF enregistré, lu dans ses flux (octets WinAnsi, proches du Latin-1 pour ces textes) : pdf.js ne lit pas sous jsdom (« unsupported ») ;
 * la relecture par pdf.js réel est faite dans renderPdf.test.ts et writer.test.ts (projet node).
 */
function savedText(): string {
  const saved = files.saved[0];
  if (saved === undefined) throw new Error('aucun fichier enregistré');
  const text = Array.from(saved.data, (b) => String.fromCharCode(b)).join('');
  expect(text.startsWith('%PDF-1.4')).toBe(true);
  return [...text.matchAll(/\((.*?)\) Tj/g)].map((m) => (m[1] ?? '').replace(/\\([()\\])/g, '$1')).join('\n').replace(/\u00a0/g, ' ');
}

describe('Progrès › Séances › Bilan mensuel', () => {
  it('Given le 15/12, Then 12 mois proposés, novembre choisi, bouton « Exporter le PDF »', async () => {
    db.clock.set('2026-12-15T10:00:00.000Z');
    mount();
    const card = await region();
    const select = within(card).getByRole('combobox', { name: tMonthlyReport('monthLabel') });
    expect(within(select).getAllByRole('option')).toHaveLength(12);
    expect((select as HTMLSelectElement).value).toBe('2026-11');
    expect(within(select).getByRole('option', { name: 'Décembre 2026' })).toBeInTheDocument();
    expect(exportButton()).toBeEnabled();
  });

  it('Given une pesée en novembre, When Exporter, Then un PDF nommé spartiate-bilan-2026-11.pdf est enregistré, lisible, et « Bilan enregistré. »', async () => {
    await (await db.data.repos.bodyWeights()).saveManual({ date: '2026-11-10' as LocalDate, kg: 80.4, timezone: 'Europe/Paris' }, '2026-11-10' as LocalDate);
    db.clock.set('2026-12-15T10:00:00.000Z');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    mount();
    await region();
    fireEvent.click(exportButton());
    expect(await screen.findByText(tMonthlyReport('saved'), {}, GENERATION)).toBeInTheDocument();
    expect(files.saved).toHaveLength(1);
    expect(files.saved[0]?.suggestedName).toBe('spartiate-bilan-2026-11.pdf');
    expect(files.saved[0]?.mime).toBe('application/pdf');
    const text = savedText();
    expect(text).toContain('Bilan de Novembre 2026');
    expect(text).toContain('80,4 kg');
    expect(text).toContain(tMonthlyReport('empty'));
    expect(text).not.toMatch(/NaN|undefined/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('Given un autre mois choisi, Then le fichier porte ce mois', async () => {
    db.clock.set('2026-12-15T10:00:00.000Z');
    mount();
    const card = await region();
    fireEvent.change(within(card).getByRole('combobox'), { target: { value: '2026-12' } });
    fireEvent.click(exportButton());
    await screen.findByText(tMonthlyReport('saved'), {}, GENERATION);
    expect(files.saved[0]?.suggestedName).toBe('spartiate-bilan-2026-12.pdf');
    expect(savedText()).toContain('Mois en cours, arrêté au 15 décembre 2026.');
  });

  it('Given l’enregistrement annulé, Then aucun message, aucun fichier', async () => {
    db.clock.set('2026-12-15T10:00:00.000Z');
    files.cancelNext();
    mount();
    await region();
    fireEvent.click(exportButton());
    expect(await screen.findByRole('button', { name: tMonthlyReport('export') }, GENERATION)).toBeEnabled();
    expect(files.saved).toHaveLength(0);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(tMonthlyReport('saved'))).toBeNull();
  });

  it('Given une écriture qui échoue, Then message visible avec le code et « Réessayer » ; Réessayer enregistre', async () => {
    db.clock.set('2026-12-15T10:00:00.000Z');
    files.failNext('write-failed', 'disk-full');
    mount();
    await region();
    fireEvent.click(exportButton());
    const alert = await screen.findByRole('alert', {}, GENERATION);
    expect(within(alert).getByText(tMonthlyReport('failedWrite', { code: 'disk-full' }))).toBeInTheDocument();
    fireEvent.click(within(alert).getByRole('button', { name: tMonthlyReport('retry') }));
    expect(await screen.findByText(tMonthlyReport('saved'), {}, GENERATION)).toBeInTheDocument();
    expect(files.saved).toHaveLength(1);
  });

  it('Given une lecture des données qui échoue, Then message visible (création impossible), rien n’est enregistré', async () => {
    db.clock.set('2026-12-15T10:00:00.000Z');
    vi.spyOn(db.data.repos, 'bodyWeights').mockRejectedValue(Object.assign(new Error('base fermée'), { code: 'db-closed' }));
    mount();
    await region();
    fireEvent.click(exportButton());
    const alert = await screen.findByRole('alert', {}, GENERATION);
    expect(within(alert).getByText(tMonthlyReport('failedRead', { code: 'db-closed' }))).toBeInTheDocument();
    expect(files.saved).toHaveLength(0);
  });

  it('Given un appareil qui ne sait pas enregistrer, Then la raison est dite, pas de bouton', async () => {
    db.clock.set('2026-12-15T10:00:00.000Z');
    mount(createUnavailableFiles());
    const card = await region();
    expect(within(card).getByText(tMonthlyReport('unavailable'))).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: tMonthlyReport('export') })).toBeNull();
  });
});
