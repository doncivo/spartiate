/**
 * AUDIT-0.34 (SF-4) : échec durable de l'import Raccourcis de la récupération, gardé dans le réglage LOCAL `recovery.importTrouble` jusqu'à l'import
 * réussi qui le concerne. Chaque cause garde son propre instant. Aucune valeur de santé : des instants, des noms de types et des codes.
 */
export const IMPORT_TROUBLE_TYPES = ['hrv', 'fc-repos', 'sommeil', 'pas'] as const;
export type ImportTroubleType = (typeof IMPORT_TROUBLE_TYPES)[number];

export interface ImportTrouble {
  readonly v: 1;
  /** Aucun fichier lu : dossier inaccessible, essai interrompu, ou (après un tel échec) dossier lisible mais sans aucun fichier. */
  readonly whole: { readonly cause: 'folder' | 'failed' | 'none'; readonly at: string } | null;
  /** Fichiers non importés : présents mais non lus (illisibles, coupés, non enregistrés), ou absents après un tel échec. */
  readonly files: readonly { readonly type: ImportTroubleType; readonly cause: 'unread' | 'absent'; readonly at: string }[];
  /** Fichiers importés, calcul de la récupération en échec : instant de l'échec. */
  readonly recomputeAt: string | null;
}

export interface ImportOutcome {
  readonly status: 'unsupported' | 'needs-pick' | 'busy' | 'throttled' | 'folder-unavailable' | 'cancelled' | 'done' | 'threw';
  readonly files: readonly { readonly type: ImportTroubleType; readonly state: 'imported' | 'absent' | 'unreadable' | 'unterminated' | 'failed' }[];
  readonly recomputedDays: number;
  readonly recomputeFailed: boolean;
}

/**
 * État après un essai. Un échec n'est levé que par un import : le dossier par n'importe quel fichier importé, un type par son propre fichier. Si la
 * cause change (dossier de nouveau lisible mais vide, fichier illisible devenu absent), la cause actuelle remplace l'ancienne. `picked` : fichiers
 * choisis à la main (une annulation n'est pas un échec ; un fichier non choisi ne dit rien de celui du dossier). Un essai non fait ne change rien,
 * sauf le recalcul seul qu'il a pu faire.
 */
export function nextImportTrouble(prev: ImportTrouble | null, outcome: ImportOutcome, picked: boolean, at: string): ImportTrouble | null {
  let whole = prev?.whole ?? null;
  let files = prev?.files ?? [];
  let recomputeAt = prev?.recomputeAt ?? null;
  const imported = outcome.files.some((f) => f.state === 'imported');
  if (outcome.status === 'folder-unavailable') whole = { cause: 'folder', at };
  else if (outcome.status === 'threw' || (outcome.status === 'cancelled' && !picked)) whole = { cause: 'failed', at };
  else if (outcome.status === 'done') {
    const before = files;
    files = IMPORT_TROUBLE_TYPES.flatMap((type) => {
      const state = outcome.files.find((f) => f.type === type)?.state ?? 'absent';
      const kept = before.find((f) => f.type === type);
      if (state === 'imported') return [];
      if (state !== 'absent') return [{ type, cause: 'unread' as const, at }];
      if (kept === undefined) return [];
      return [picked ? kept : { type, cause: 'absent' as const, at }];
    });
    if (imported) whole = null;
    // Dossier de nouveau lisible : la cause actuelle est le fichier non lu (dit dans `files`), sinon l'absence de tout fichier.
    else if (whole !== null && !picked) whole = files.some((f) => f.cause === 'unread') ? null : { cause: 'none', at };
  }
  if (outcome.recomputeFailed) recomputeAt = at;
  else if (imported || outcome.recomputedDays > 0) recomputeAt = null;
  return whole === null && files.length === 0 && recomputeAt === null ? null : { v: 1, whole, files, recomputeAt };
}

const isInstant = (value: unknown): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const record = (value: unknown): Readonly<Record<string, unknown>> => (typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {});

/** Réglage gardé, ou null (jamais en échec, valeur inconnue). */
export function parseImportTrouble(raw: unknown): ImportTrouble | null {
  const value = record(raw);
  if (value['v'] !== 1 || !Array.isArray(value['files'])) return null;
  const w = record(value['whole']);
  const wholeCause = (['folder', 'failed', 'none'] as const).find((cause) => cause === w['cause']);
  const whole = wholeCause !== undefined && isInstant(w['at']) ? { cause: wholeCause, at: w['at'] } : null;
  const list = (value['files'] as readonly unknown[]).map(record);
  const files = IMPORT_TROUBLE_TYPES.flatMap((type) => {
    const f = list.find((item) => item['type'] === type);
    const cause = (['unread', 'absent'] as const).find((c) => c === f?.['cause']);
    const at = f?.['at'];
    return cause !== undefined && isInstant(at) ? [{ type, cause, at }] : [];
  });
  const recomputeAt = isInstant(value['recomputeAt']) ? value['recomputeAt'] : null;
  return whole === null && files.length === 0 && recomputeAt === null ? null : { v: 1, whole, files, recomputeAt };
}
