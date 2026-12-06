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

/** SYNC-0316 : champs courts du fichier attendu pour le journal technique. */
export interface AwaitedFileFields {
  /** Appareil sur 8 caractères hexadécimaux, sinon `other`. */
  readonly from: string;
  /** Époque abrégée `eNNNN-` + 8 caractères (14 en tout), sinon `other` ; absente pour un fichier de la racine de l'appareil. */
  readonly epoch?: string;
  /** Nom strict (`j-NNNNNNNN.spj`, `s-NNNNNNNN.sps`, `snapshot`, `state.spx`, `state.next.spx`), sinon `other` ; absent pour un marqueur d'époque. */
  readonly name?: string;
}

const SHORT_DEVICE = /^[0-9a-f]{8}$/i;
const EPOCH_DIR = /^(e\d{4}-[0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STRICT_NAME = /^(?:j-\d{8}\.spj|s-\d{8}\.sps|snapshot|state\.spx|state\.next\.spx)$/;

/**
 * SYNC-0316 (constat d'Ali du 06/12 : « sync cloud-pending [masqué] ») : le nom technique `<appareil 8>/<époque>/<fichier>` contient des `/`
 * et l'époque (41 caractères) passe pour un jeton : le journal masque la ligne entière. Il est donc journalisé en champs courts, sans `/`,
 * sans suite de 24 caractères ; tout morceau d'une autre forme devient `other` (jamais un nom arbitraire dans le journal).
 */
export function awaitedFileFields(path: string): AwaitedFileFields {
  const [device = '', ...rest] = path.split('/');
  const from = SHORT_DEVICE.test(device) ? device : 'other';
  const shortEpoch = (part: string): string => EPOCH_DIR.exec(part)?.[1] ?? 'other';
  const strictName = (part: string): string => (STRICT_NAME.test(part) ? part : 'other');
  if (rest.length === 0) return { from };
  if (rest.length === 1) {
    const only = rest[0] ?? '';
    return /^e\d{4}-/.test(only) ? { from, epoch: shortEpoch(only) } : { from, name: strictName(only) };
  }
  return { from, epoch: shortEpoch(rest[0] ?? ''), name: strictName(rest.slice(1).join('/')) };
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
