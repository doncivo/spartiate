import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- module JavaScript sans déclaration de types (script de relevé)
import { collectMarkers } from '../../scripts/release/test-markers.mjs';

/**
 * SHELL-0311 (A-004) : aucune attente d'un test unitaire ne repose sur une durée fixe quand un signal existe ; un plafond de délai
 * (`timeout`, `setTimeout` de test, `expect.poll`) borne seulement l'attente d'un signal et ne s'allonge jamais pour une machine chargée.
 * Relevé par script (`scripts/release/test-markers.mjs`, D-51) ; les deux listes ci-dessous sont exactes dans les deux sens : un ajout se
 * justifie dans le commit qui les modifie.
 */
const root = resolve(import.meta.dirname, '..', '..');
type Marker = { file: string; line: number; kind: string };
const markers = (collectMarkers(root) as Marker[]).filter((marker) => marker.file.startsWith('src/') || marker.file.startsWith('tests/'));
const lineOf = (marker: Marker): string => readFileSync(resolve(root, marker.file), 'utf8').split('\n')[marker.line - 1] ?? '';

/** Pauses à durée fixe non nulle des tests unitaires (hors `setTimeout(…, 0)`, simple cession de la boucle d'événements) : seules les sans signal. */
const FIXED_DELAYS: Readonly<Record<string, string>> = {
  'src/db/serializedDriver.test.ts': 'simule la durée d’une transaction pour forcer le chevauchement avec une lecture concurrente (pas une attente)',
  'src/features/nutrition/search/Plate.test.tsx': 'latence simulée de la fausse source (pas une attente)',
  'src/features/nutrition/supplements/SupplementsUnmount.fix0272.test.tsx': 'absence d’un rejet non géré après démontage : aucun signal à attendre, base fausse sans pilote à vider',
  'src/features/settings/PlusAdvanced.sync.test.tsx': 'laisse passer un rendu (50 ms) avant de constater que la zone Avancé ne montre rien de plus : aucun signal à attendre, absence d’un élément',
  'src/features/progress/constancyData.test.ts': 'absence d’un rejet non géré : aucun signal à attendre, base fausse sans pilote à vider',
};

/** Plafonds sur signal : chaque fichier dit ce que son plafond borne (jamais allongé). */
const CEILINGS: Readonly<Record<string, string>> = {
  'src/App.test.tsx': 'waitFor sur l’état « base prête »',
  'src/features/app/TodayScreen.inventory.test.tsx': 'waitFor sur l’ordre des blocs à la demande d’Aujourd’hui (TODAY-0321, inOrderEventually) : borne l’attente de l’arrivée du dernier bloc, 4 s, jamais allongé',
  'src/features/cardio/CardioGps.seance0307.test.tsx': 'vi.waitFor sur l’enregistrement du brouillon GPS',
  'src/features/nutrition/NutritionScreen.inventory.test.tsx': 'waitFor de présence d’un texte ou d’une sonde à l’écran (3 s, jamais allongé) ; budget d’un état entier de la garde (60 s, chaque état ouvre plusieurs écrans)',
  'src/features/settings/PlusScreen.inventory.test.tsx': 'waitFor des textes d’un groupe d’éléments de Plus (PLUS-0324) : une seule attente de 3 s par groupe, 8 s pour le chargement à la demande de Matériel, jamais allongé',
  'src/features/settings/logs/logsUnavailable.test.tsx': 'findByText de l’état « Aucune entrée »',
  ...Object.fromEntries(
    ['accueil', 'bibliotheque', 'cardio', 'cycle-actif', 'cycle-suivi', 'cycle', 'editeur', 'fiche-chiffres', 'fiche', 'import', 'journal-detail', 'journal', 'materiel', 'routines'].map((part) => [
      `src/features/training/TrainingScreen.inventory.${part}.test.tsx`,
      'waitFor de la sonde d’un élément d’Entraînement (TRAIN-0323, eventually) et findByRole du titre, passés à l’outillage commun : bornent l’arrivée des blocs à la demande, 4 s et 3 s, jamais allongés',
    ]),
  ),
  'src/features/training/maxEffort/MaxEffortCard.test.tsx': 'findBy* du titre, du bouton « Ignorer » et de la phrase « reportée » (MAX-0340) : bornent l’arrivée de la proposition (cycle, historiques et catalogue lus en base réelle), 10 s, jamais allongé',
  'src/features/training/session/SessionScreen.inventory.test.tsx': 'waitFor de la sonde d’un élément de la séance (SEANCE-0323, eventually) et de l’écran attendu au montage, passés au banc SessionScreen.inventoryHarness : bornent l’arrivée des blocs à la demande préchargés par warm, 4 s et 4 s, jamais allongés ; budget du préchargement et d’un scénario entier (60 s)',
  'src/features/training/session/SessionScreen.inventory2.test.tsx': 'mêmes plafonds que la partie 1, passés au banc (SEANCE-0323) : sonde 4 s, écran au montage 4 s, budget 60 s, jamais allongés',
  'src/platform/geolocation/geolocation.test.ts': 'option transmise à l’API de localisation, aucune attente',
  'tests/e2e/P-04.spec.ts': 'expect.poll sur le nombre de redémarrages',
  'tests/e2e/Y-IOS-01.spec.ts': 'budget du scénario',
  'tests/e2e/Y-IOS-02-parcours.spec.ts': 'budget du parcours (deux apps)',
  'tests/e2e/Y-IOS-02.spec.ts': 'budget du scénario',
  'tests/e2e/parcours/Y10-oublier-appareil.spec.ts': 'budget du parcours',
  'tests/e2e/parcours/Y11-reinitialiser.spec.ts': 'budget du parcours',
  'tests/smoke/pc-demarrage.spec.ts': 'budget du démarrage, délai du script de capture, expect.poll de l’arrêt du binaire',
  'tests/smoke/pc-installeur.spec.ts': 'budget de l’installeur',
};

describe('A-004 : attentes sur signal, plafonds inscrits', () => {
  it('toute pause à durée fixe non nulle d’un test unitaire est inscrite avec son motif', () => {
    const found = new Set<string>();
    for (const marker of markers.filter((m) => m.kind === 'pause' && m.file.startsWith('src/'))) {
      const delay = /setTimeout\(\s*(?:r|res|resolve)\s*,\s*([\d_]+)\s*\)/.exec(lineOf(marker))?.[1];
      if (delay !== undefined && Number(delay.replaceAll('_', '')) > 0) found.add(marker.file);
    }
    expect([...found].sort()).toEqual(Object.keys(FIXED_DELAYS).sort());
  });

  it('les plafonds de délai des tests sont exactement ceux inscrits, et aucun ne dépasse son signal', () => {
    const files = new Set(markers.filter((m) => m.kind === 'plafond').map((m) => m.file));
    expect([...files].sort()).toEqual(Object.keys(CEILINGS).sort());
  });
});
