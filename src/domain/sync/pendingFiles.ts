/** Un marqueur appareil/époque est un repli : les fichiers détaillés qu'il contient sont comptés à sa place. */
export function pendingFileCount(paths: readonly string[]): number {
  const unique = [...new Set(paths)];
  return unique.filter((path) => !unique.some((other) => other.startsWith(`${path}/`))).length;
}

/** SYNC-0315b : type du fichier attendu, tiré de son nom technique (`<appareil 8>/…`). */
export type AwaitedKind = 'state' | 'state-next' | 'segment' | 'snapshot' | 'epoch' | 'other';

export interface AwaitedSummary {
  readonly files: number;
  /** Premier fichier attendu (ordre des noms), nom technique seulement : `<appareil 8>/<époque>/<fichier>`, jamais de chemin ni de contenu. */
  readonly file: string;
  readonly kind: AwaitedKind;
  /** Cause vue par le lecteur (`absent`, `cloud`, `short`, `state`, `epoch`, `error`), `unknown` si aucune n'a été relevée. */
  readonly why: string;
}

export function awaitedKind(path: string): AwaitedKind {
  const last = path.split('/').slice(1).at(-1) ?? '';
  if (path.split('/').length === 2 && /^e\d{4}-/.test(last)) return 'epoch';
  if (last === 'state.spx') return 'state';
  if (last === 'state.next.spx') return 'state-next';
  if (/^j-\d{8}\.spj$/.test(last)) return 'segment';
  if (/^s-\d{8}\.sps$/.test(last) || last === 'snapshot') return 'snapshot';
  return 'other';
}

/**
 * SYNC-0315b (constat d'Ali du 03/12) : ce que la ligne `cloud-pending` des Journaux dit des fichiers attendus : leur nombre (comme l'écran),
 * le premier par ordre de nom, son type et sa cause. `null` s'il n'y en a aucun.
 */
export function summarizeAwaited(paths: readonly string[], why: ReadonlyMap<string, string>): AwaitedSummary | null {
  const unique = [...new Set(paths)];
  const shown = unique.filter((path) => !unique.some((other) => other.startsWith(`${path}/`))).sort();
  const file = shown[0];
  if (file === undefined) return null;
  return { files: shown.length, file, kind: awaitedKind(file), why: why.get(file) ?? 'unknown' };
}
