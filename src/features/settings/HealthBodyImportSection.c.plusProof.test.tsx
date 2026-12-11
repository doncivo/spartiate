import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHlcClock } from '../../domain/hlc';
import { BODY_FILE_NAMES, type BodyFileName } from '../../domain/health/bodyShortcutFiles';
import { asEntityId, type DeviceId } from '../../domain/types';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { tHealth } from '../../i18n/healthText';
import type { ShortcutFileRead, ShortcutFilesReader } from '../../platform/shortcutFiles';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer, type AppContainer } from '../app/container';
import { HealthBodyImportSection } from './HealthBodyImportSection';

/** PLUS-0324 (lot C) : section « Corps et nutrition depuis Raccourcis » montée seule. Échantillons synthétiques. */
vi.mock('../../platform/desktop/log', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), logFailure: vi.fn() }));

const DEVICE = asEntityId<DeviceId>('60000000-0000-4000-8000-0000000003c6');
const reads = (texts: Partial<Record<BodyFileName, string>>): ShortcutFileRead[] =>
  BODY_FILE_NAMES.map((name) => (texts[name] === undefined ? { name, state: 'absent' } : { name, state: 'ok', text: texts[name] }) as ShortcutFileRead);
const folder = (plan: () => ShortcutFileRead[] | null): ShortcutFilesReader => ({ kind: 'folder', automatic: true, read: async () => plan() });
const SAMPLE = { 'poids.csv': '2026-11-08T06:50:12+01:00;81,4;kg\n2026-11-08T06:51:12;82;kg\n', 'energie.csv': '2026-11-08T08:00:00+01:00;2300;kcal\n' };

describe('PLUS-0324 lot C : HealthBodyImportSection', () => {
  let db: TestDb;
  let container: AppContainer;
  const build = (platform: AppContainer['platform']): AppContainer => createAppContainer({ clock: db.clock, hlc: createHlcClock({ clock: db.clock, deviceId: DEVICE }), data: db.data, platform });
  const mount = (reader: ShortcutFilesReader) =>
    render(
      <AppContainerProvider container={container}>
        <HealthBodyImportSection reader={reader} fallback={folder(() => null)} />
      </AppContainerProvider>,
    );
  const section = async () => within(await screen.findByRole('region', { name: 'Corps et nutrition depuis Raccourcis' }));

  beforeEach(async () => {
    db = await openBaseDb(DEVICE, '2026-11-08T10:00:00.000Z');
    container = build({ runtime: 'tauri', os: 'ios' });
  });
  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    await db.close();
  });

  it('plus.apple-sante-corps.import.pc-seulement : sur PC, une phrase', async () => {
    container = build({ runtime: 'tauri', os: 'windows' });
    mount(folder(() => null));
    const s = await section();
    expect(s.getByText('Les fichiers Raccourcis (balance Renpho, nutrition) sont lus sur l’iPhone ; le PC reçoit les données par la synchro.')).toBeInTheDocument();
  });

  it('plus.apple-sante-corps.import.aide, plus.apple-sante-corps.import.regle, plus.apple-sante-corps.import.guide : iPhone installé, rien d’importé', async () => {
    mount(folder(() => null));
    const s = await section();
    expect(s.getByText(tHealth('bodyHint'))).toBeInTheDocument();
    expect(s.getByText('Guide et réglages de chaque bloc : docs/guide-raccourcis-sante.md (partie C).')).toBeInTheDocument();
    expect(s.getByText(tHealth('bodyRule'))).toBeInTheDocument();
  });

  it('plus.apple-sante-corps.import.fichier, nutrition : après un import, comptes du fichier et ligne « Nutrition du jour »', async () => {
    mount(folder(() => reads(SAMPLE)));
    const s = await section();
    fireEvent.click(s.getByRole('button', { name: 'Importer maintenant' }));
    expect(await s.findByText('jours lus : 1 · ajoutés : 1 · mis à jour : 0 · inchangés : 0 · refusés : 1.')).toBeInTheDocument();
    expect(s.getByText('Nutrition du jour')).toBeInTheDocument();
  });

  it('plus.apple-sante-corps.import.dernier-echec : le dernier import (stocké) avait échoué', async () => {
    await db.data.repos.settings.set('healthBody.lastImport', { at: '2026-11-08T09:00:00.000Z', failed: true, files: [], nutrition: { created: 0, updated: 0, unchanged: 0, superseded: 0, skippedJournal: 0, skippedDeleted: 0, skippedNoEnergy: 0, skippedOld: 0, refused: 0 } });
    mount(folder(() => null));
    const s = await section();
    expect(await s.findByText(tHealth('bodyFailedLast'))).toHaveAttribute('role', 'alert');
  });

  it('plus.apple-sante-corps.import.echec : l’écriture de l’import échoue, rien n’est écrit', async () => {
    vi.spyOn(db.data, 'transaction').mockRejectedValue(new Error('écriture refusée (test)'));
    mount(folder(() => reads(SAMPLE)));
    const s = await section();
    fireEvent.click(s.getByRole('button', { name: 'Importer maintenant' }));
    expect(await s.findByText(tHealth('bodyFailed'))).toBeInTheDocument();
  });
});
