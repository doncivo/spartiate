// PLUS-0324 (survivants) : Plus › Données › Export et import, textes de l'écran dits en entier, en français littéral.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildExportArchive, type ExportData } from '../../domain/exportImport/archive';
import { createHlcClock } from '../../domain/hlc';
import type { DeviceId, LocalDate } from '../../domain/types';
import { createMemoryFiles, type MemoryFiles } from '../../platform/files';
import { openBaseDb, type TestDb } from '../../db/repositories/sql/testSetup';
import { AppContainerProvider } from '../app/AppContainerContext';
import { createAppContainer } from '../app/container';
import { ExportImportScreen } from './ExportImportScreen';

const DEVICE = '60000000-0000-4000-8000-0000000003f2' as DeviceId;
const DATA: ExportData = {
  profile: { id: 'profile|singleton', sex: 'male', birthYear: 1990, heightCm: 181, goal: null, experience: null, units: 'metric' },
  weights: [{ id: 'weight|2026-10-05|manual', date: '2026-10-05', kg: 82.1, source: 'manual', timezone: 'Europe/Paris', healthUuid: null, measuredAt: null }],
  settings: { 'ui.theme': 'light' },
};

describe('Plus › Export et import : textes de l’écran (survivants)', () => {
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

  it('plus.export-import.entete.retour : le bouton de retour s’appelle « Retour »', async () => {
    open();
    expect(await screen.findByRole('button', { name: 'Retour' })).toBeInTheDocument();
  });

  it('plus.export-import.entete.titre : le titre de l’écran est « Export et import »', async () => {
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Export et import' })).toBeInTheDocument();
  });

  it('plus.export-import.export.titre : la section s’intitule « EXPORT »', async () => {
    open();
    expect(await screen.findByText('EXPORT')).toBeInTheDocument();
  });

  it('plus.export-import.export.aide : l’aide de l’export est dite en entier', async () => {
    open();
    expect(
      await screen.findByText(
        'Une archive zip de toutes tes données : profil, pesées, gênes déclarées et thème ; entraînement (exercices perso, routines, séances et séries, progression, cycles, exercices écartés, liens vidéo) ; nutrition (journal, verres d’eau, aliments perso, recettes, cibles, favoris) ; récupération ; mensurations ; compléments et prises ; séances de cardio. Les photos de progression (leurs fiches y sont) et les tracés GPS n’y sont pas. Un fichier weight.csv des pesées s’y ajoute. Aucune clé, aucun identifiant d’appareil.',
      ),
    ).toBeInTheDocument();
  });

  it('plus.export-import.export.avertissement : l’avertissement de l’export est dit en entier', async () => {
    open();
    expect(
      await screen.findByText('Ce fichier contient des données de santé (poids, gênes, mensurations, récupération, entraînement) en clair, sans mot de passe : ne le partage qu’avec une personne ou un lieu de confiance.'),
    ).toBeInTheDocument();
  });

  it('plus.export-import.export.aide-complet : l’aide de l’export complet est dite en entier', async () => {
    open();
    expect(
      await screen.findByText(
        'Toutes tes données, lisibles sans l’app : un fichier CSV par table (UTF-8, séparateur point-virgule, dates ISO) et le JSON complet. Les photos de progression restent sur l’appareil ; aucune clé, aucun jeton. Le fichier contenu.json décrit chaque colonne.',
      ),
    ).toBeInTheDocument();
  });

  it('plus.export-import.import.titre : la section s’intitule « IMPORT »', async () => {
    open();
    expect(await screen.findByText('IMPORT')).toBeInTheDocument();
  });

  it('plus.export-import.import.aide : l’aide de l’import est dite en entier', async () => {
    open();
    expect(await screen.findByText('Choisis une archive Spartiate : tout est vérifié et décrit avant la moindre écriture.')).toBeInTheDocument();
  });

  it('plus.export-import.import.annuler : l’aperçu de l’import propose « Annuler »', async () => {
    files.setPickBytes({ name: 'spartiate-export.zip', bytes: (await buildExportArchive(DATA, { date: '2026-10-05T08:00:00.000Z', sv: 1 })).bytes });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Choisir une archive…' }));
    const preview = await screen.findByRole('region', { name: 'Aperçu de l’import' });
    expect(within(preview).getByRole('button', { name: 'Annuler' })).toBeInTheDocument();
  });

  it('plus.export-import.import.remplacement-confirmation : la confirmation de « Remplacer » s’intitule exactement avec le compte', async () => {
    await (await db.data.repos.bodyWeights()).saveManual({ date: '2026-09-01' as LocalDate, kg: 90, timezone: 'Europe/Paris' }, '2026-10-05' as LocalDate);
    files.setPickBytes({ name: 'spartiate-export.zip', bytes: (await buildExportArchive(DATA, { date: '2026-10-05T08:00:00.000Z', sv: 1 })).bytes });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Choisir une archive…' }));
    const preview = await screen.findByRole('region', { name: 'Aperçu de l’import' });
    fireEvent.click(within(preview).getByRole('radio', { name: 'Remplacer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer l’import' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Remplacer les données de cet appareil ? 1 ligne(s) seront supprimées ici, puis sur tes autres appareils.' });
    expect(within(dialog).getByRole('heading', { level: 2 })).toHaveTextContent(/^Remplacer les données de cet appareil \? 1 ligne\(s\) seront supprimées ici, puis sur tes autres appareils\.$/);
  });
});
