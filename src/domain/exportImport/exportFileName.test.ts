import { describe, expect, it } from 'vitest';
import { buildExportArchive, EXPORT_SV, exportArchiveFileName, type ExportData } from './archive';
import { buildFullExport } from './fullExport';

/**
 * DATA-0305 (C-127, § 21.3 b) : le nom du fichier d'export porte le jour civil LOCAL de l'instant d'export (fuseau de l'appareil ; les
 * tests tournent en Europe/Paris, vitest.config.ts), pas le jour UTC : un export de 0 h 30 à Paris (23 h 30 UTC la veille) est daté du jour.
 * Le manifeste garde l'instant UTC exact.
 */
const DATA: ExportData = { profile: null, weights: [], settings: {} };

describe('DATA-0305 C-127 : jour local dans le nom de fichier d’export', () => {
  it('règle pure : jour local de l’instant ; instant illisible : les dix premiers caractères (aucune exception)', () => {
    expect(exportArchiveFileName('simple', '2026-11-28T23:30:00.000Z')).toBe('spartiate-export-2026-11-29.zip');
    expect(exportArchiveFileName('full', '2026-11-28T23:30:00.000Z')).toBe('spartiate-export-complet-2026-11-29.zip');
    expect(exportArchiveFileName('simple', '2026-11-28T10:00:00.000Z')).toBe('spartiate-export-2026-11-28.zip');
    // Été (UTC+2) : 22 h 30 UTC = 0 h 30 le lendemain.
    expect(exportArchiveFileName('simple', '2026-07-14T22:30:00.000Z')).toBe('spartiate-export-2026-07-15.zip');
    expect(exportArchiveFileName('simple', 'pas-une-date')).toBe('spartiate-export-pas-une-da.zip');
  });

  it('export habituel : 23 h 30 UTC le 28 = 29 à Paris ; manifeste inchangé (instant UTC)', async () => {
    const built = await buildExportArchive(DATA, { date: '2026-11-28T23:30:00.000Z', sv: EXPORT_SV });
    expect(built.fileName).toBe('spartiate-export-2026-11-29.zip');
  });

  it('export complet : même règle', async () => {
    const built = await buildFullExport(DATA, { date: '2026-11-28T23:30:00.000Z', sv: EXPORT_SV, appVersion: '0.30.5' });
    expect(built.fileName).toBe('spartiate-export-complet-2026-11-29.zip');
  });
});
