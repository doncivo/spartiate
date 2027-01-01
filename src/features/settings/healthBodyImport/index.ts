import { logFailure } from '../../../platform/desktop/log';
import { openShortcutFiles, openShortcutPicker, type ShortcutFilesReader } from '../../../platform/shortcutFiles';
import { detectTimeZone } from '../../../platform/timeZone';
import type { AppContainer } from '../../app/container';
import { announceLocalChanges } from '../../sync/remoteChanges';
import { createHealthBodyImportService, type BodyFileOutcome, type BodyImportLog, type BodyImportResult, type BodyImportSummary, type HealthBodyImportService } from './service';

export * from './service';

/** Journal de l'import : événement fixe en code, comptes en message (`clé=entier`), jamais une valeur corporelle. */
export const bodyImportLog: BodyImportLog = (event, counts) =>
  logFailure('health-body-import', { code: event, message: Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(' ') || 'ok' });

/** AUDIT-0.34 (UI-3) : tables où cet import a écrit ; vide quand rien n'a changé (aucun écran n'est relu pour rien). */
export function writtenTables(result: BodyImportResult): readonly string[] {
  if (result.status !== 'done') return [];
  const changed = (match: (f: BodyFileOutcome) => boolean): boolean => result.files.some((f) => match(f) && f.added + f.updated > 0);
  const n = result.nutrition;
  const meals = n.created + n.updated + n.superseded > 0;
  return [
    ...(changed((f) => f.metric === 'weight') ? ['body_weight'] : []),
    // Les fibres du jour sont des mesures, écrites ou retirées avec le total du jour.
    ...(meals || changed((f) => f.metric !== 'weight') ? ['measurement'] : []),
    ...(meals ? ['meal_entry'] : []),
  ];
}

const services = new WeakMap<AppContainer, HealthBodyImportService>();

/** Service d'import du conteneur (un seul par conteneur : « un import à la fois » vaut pour l'écran comme pour l'ouverture). */
export function healthBodyImportFor(container: AppContainer, reader?: ShortcutFilesReader, fallback?: ShortcutFilesReader): HealthBodyImportService {
  const existing = services.get(container);
  if (existing !== undefined && reader === undefined && fallback === undefined) return existing;
  const { runtime, os } = container.platform;
  const importer = createHealthBodyImportService({
    reader: reader ?? openShortcutFiles(runtime, os),
    fallback: fallback ?? openShortcutPicker(runtime, os),
    transaction: (work) => container.data.transaction(async (repos) => work({ weights: await repos.bodyWeights(), measurements: await repos.measurements(), meals: await repos.mealEntries() })),
    clock: container.clock,
    timeZone: detectTimeZone() ?? 'Europe/Paris',
    log: bodyImportLog,
    state: {
      get: () => container.data.repos.settings.get('healthBody.lastImport'),
      set: (summary) => container.data.repos.settings.set('healthBody.lastImport', summary),
    },
  });
  const service: HealthBodyImportService = {
    lastRun: () => importer.lastRun(),
    async run(trigger) {
      const result = await importer.run(trigger);
      const tables = writtenTables(result);
      if (tables.length > 0) announceLocalChanges(tables);
      return result;
    },
  };
  services.set(container, service);
  return service;
}

/** Résumé gardé du dernier import (comptes seulement), ou null (jamais importé, valeur illisible). */
export function parseBodyImportSummary(raw: unknown): BodyImportSummary | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const value = raw as { at?: unknown; files?: unknown; nutrition?: unknown };
  if (typeof value.at !== 'string' || !Array.isArray(value.files) || typeof value.nutrition !== 'object' || value.nutrition === null) return null;
  return raw as BodyImportSummary;
}
