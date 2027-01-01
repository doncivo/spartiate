/**
 * AUDIT-0.34 (SF-4) : échec durable de l'import Raccourcis de la récupération, gardé dans le réglage LOCAL `recovery.importTrouble` jusqu'au succès.
 * Aucune valeur de santé : un instant, des noms de types et des codes.
 */
export const IMPORT_TROUBLE_TYPES = ['hrv', 'fc-repos', 'sommeil', 'pas'] as const;
export type ImportTroubleType = (typeof IMPORT_TROUBLE_TYPES)[number];

export interface ImportTrouble {
  readonly v: 1;
  /** Dernier essai en échec. */
  readonly at: string;
  /** Aucun fichier lu : dossier inaccessible, ou essai interrompu par une erreur. */
  readonly whole: 'folder' | 'failed' | null;
  /** Fichiers présents mais non lus (illisibles, coupés, non enregistrés). */
  readonly files: readonly ImportTroubleType[];
  /** Fichiers importés, calcul de la récupération en échec. */
  readonly recompute: boolean;
}

export interface ImportOutcome {
  readonly status: 'unsupported' | 'needs-pick' | 'busy' | 'throttled' | 'folder-unavailable' | 'cancelled' | 'done' | 'threw';
  readonly files: readonly { readonly type: ImportTroubleType; readonly state: 'imported' | 'absent' | 'unreadable' | 'unterminated' | 'failed' }[];
  readonly recomputedDays: number;
  readonly recomputeFailed: boolean;
}

/**
 * État après un essai. `picked` : fichiers choisis à la main (une annulation n'est pas un échec ; un fichier non choisi ne prouve rien sur celui du
 * dossier, son échec reste dit). Un essai non fait (30 minutes, import en cours) ne change rien, sauf le recalcul seul qu'il a pu faire.
 */
export function nextImportTrouble(prev: ImportTrouble | null, outcome: ImportOutcome, picked: boolean, at: string): ImportTrouble | null {
  let whole = prev?.whole ?? null;
  let files = prev?.files ?? [];
  let recompute = prev?.recompute ?? false;
  let fresh = false;
  const imported = outcome.files.some((f) => f.state === 'imported');
  if (outcome.status === 'folder-unavailable') {
    whole = 'folder';
    fresh = true;
  } else if (outcome.status === 'threw' || (outcome.status === 'cancelled' && !picked)) {
    whole = 'failed';
    fresh = true;
  } else if (outcome.status === 'done') {
    if (!picked || imported) whole = null;
    const bad = outcome.files.filter((f) => f.state !== 'imported' && f.state !== 'absent').map((f) => f.type);
    const kept = picked ? files.filter((type) => (outcome.files.find((f) => f.type === type)?.state ?? 'absent') === 'absent') : [];
    files = IMPORT_TROUBLE_TYPES.filter((type) => bad.includes(type) || kept.includes(type));
    if (bad.length > 0) fresh = true;
  }
  if (outcome.recomputeFailed) {
    recompute = true;
    fresh = true;
  } else if (imported || outcome.recomputedDays > 0) recompute = false;
  if (whole === null && files.length === 0 && !recompute) return null;
  return { v: 1, at: fresh || prev === null ? at : prev.at, whole, files, recompute };
}

/** Réglage gardé, ou null (jamais en échec, valeur inconnue). */
export function parseImportTrouble(raw: unknown): ImportTrouble | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const value = raw as { v?: unknown; at?: unknown; whole?: unknown; files?: unknown; recompute?: unknown };
  if (value.v !== 1 || typeof value.at !== 'string' || Number.isNaN(Date.parse(value.at)) || !Array.isArray(value.files)) return null;
  const list = value.files as readonly unknown[];
  const whole = value.whole === 'folder' || value.whole === 'failed' ? value.whole : null;
  const files = IMPORT_TROUBLE_TYPES.filter((type) => list.includes(type));
  const recompute = value.recompute === true;
  return whole === null && files.length === 0 && !recompute ? null : { v: 1, at: value.at, whole, files, recompute };
}
