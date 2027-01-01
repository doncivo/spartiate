import { nextImportTrouble, parseImportTrouble, type ImportOutcome } from '../../../domain/recovery/importTrouble';
import type { ShortcutImportService } from './service';

/** Signal local (jamais une table publiée) : l'échec gardé de l'import a changé, les écrans qui le disent se relisent. */
export const IMPORT_TROUBLE_SIGNAL = 'recovery-import';

export interface TrackImportDeps {
  /** Réglage local `recovery.importTrouble`. */
  readonly trouble: { readonly get: () => Promise<unknown>; readonly set: (value: ReturnType<typeof nextImportTrouble>) => Promise<void> };
  readonly nowIso: () => string;
  /** Prévient les écrans ouverts (`announceLocalChanges`). */
  readonly announce: (tables: readonly string[]) => void;
  readonly log: (code: string) => void;
}

/**
 * AUDIT-0.34 : suite d'un import de la récupération, quel que soit son déclencheur. SF-4 : l'échec est gardé jusqu'au succès (un journal ne suffit
 * pas). UI-3 : une fois le calcul fini, les écrans ouverts relisent `recovery_day` et `muscle_recovery`.
 */
export function trackImport(service: ShortcutImportService, deps: TrackImportDeps): ShortcutImportService {
  async function note(outcome: ImportOutcome, picked: boolean): Promise<void> {
    const tables = outcome.recomputedDays > 0 || outcome.files.some((f) => f.state === 'imported') ? ['recovery_day', 'muscle_recovery'] : [];
    try {
      const prev = parseImportTrouble(await deps.trouble.get());
      const next = nextImportTrouble(prev, outcome, picked, deps.nowIso());
      if (JSON.stringify(next) !== JSON.stringify(prev)) {
        await deps.trouble.set(next);
        tables.push(IMPORT_TROUBLE_SIGNAL);
      }
    } catch {
      // Base illisible ou non écrite : les écrans disent déjà leur propre échec de lecture ; l'essai suivant notera l'état.
      deps.log('recovery-import-trouble-not-kept');
    }
    if (tables.length > 0) deps.announce(tables);
  }
  return {
    lastRun: () => service.lastRun(),
    async run(trigger) {
      try {
        const result = await service.run(trigger);
        if (result.status !== 'unsupported') await note(result, trigger === 'pick');
        return result;
      } catch (error) {
        await note({ status: 'threw', files: [], recomputedDays: 0, recomputeFailed: false }, trigger === 'pick');
        throw error;
      }
    },
  };
}
