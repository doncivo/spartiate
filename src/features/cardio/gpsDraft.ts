import { decodeTrack, encodeTrack, type TrackPoint } from '../../domain/cardio';

/**
 * SEANCE-0307 (C-067, D-885) : brouillon du suivi GPS en cours, gardé dans le stockage local de la WebView de l'iPhone qui suit (jamais en
 * base : ni publié, ni exporté, ni dans les sauvegardes quotidiennes de l'app ; jamais journalisé ni envoyé, garde geolocationGuard.test.ts).
 * Ce stockage (Library/WebKit) est exclu de la sauvegarde iCloud de l'iPhone au démarrage, comme la base, backups/ et le journal
 * (DATA-0311, Q-51 B, D-914 ; src-tauri/src/backup_exclusion.rs `webkit_dir`) ; effet à constater par Ali (H-38, UNVERIFIED).
 * Une fermeture forcée ou une relance ne perd plus le suivi. Effacé à l'abandon, à l'enregistrement de la séance qui porte le tracé et par
 * « Repartir de zéro » (sur cet appareil, ou reçu de l'autre : brouillon commencé avant l'effacement, D-887).
 */
export const GPS_DRAFT_KEY = 'spartiate.cardio.gpsDraft';
/** Méta locale de l'instant du dernier « Repartir de zéro » appliqué ici (`META.dataResetWipedAt`, src/sync/meta.ts ; égalité gardée par test). */
export const RESET_WIPED_AT_META = 'dataResetWipedAt';

export interface GpsDraft {
  /** Début du suivi (ms). */
  readonly startMs: number;
  /** Dernière écriture du brouillon (ms) : la durée d'un suivi interrompu s'arrête là, jamais à la réouverture. */
  readonly savedMs: number;
  /** Arrêté par « Arrêter et reporter » (ms), séance pas encore enregistrée ; null : suivi en cours. */
  readonly stoppedMs: number | null;
  readonly distanceM: number;
  readonly truncated: boolean;
  readonly points: readonly TrackPoint[];
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Brouillon gardé ; forme inattendue : effacé et null (jamais deviné). */
export function readGpsDraft(): GpsDraft | null {
  const store = storage();
  let text: string | null;
  try {
    text = store?.getItem(GPS_DRAFT_KEY) ?? null;
  } catch {
    return null;
  }
  if (text === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    value = null;
  }
  const v = value as { v?: unknown; startMs?: unknown; savedMs?: unknown; stoppedMs?: unknown; distanceM?: unknown; truncated?: unknown; track?: unknown } | null;
  const points = typeof v?.track === 'string' ? decodeTrack(v.track) : null;
  if (v === null || v.v !== 1 || !finite(v.startMs) || !finite(v.savedMs) || !(v.stoppedMs === null || finite(v.stoppedMs)) || !finite(v.distanceM) || v.distanceM < 0 || typeof v.truncated !== 'boolean' || points === null) {
    clearGpsDraft();
    return null;
  }
  return { startMs: v.startMs, savedMs: v.savedMs, stoppedMs: v.stoppedMs, distanceM: v.distanceM, truncated: v.truncated, points };
}

/** Écrit le brouillon ; false : stockage indisponible ou plein (l'écran le dit). */
export function writeGpsDraft(draft: GpsDraft): boolean {
  const store = storage();
  if (store === null) return false;
  try {
    store.setItem(GPS_DRAFT_KEY, JSON.stringify({ v: 1, startMs: draft.startMs, savedMs: draft.savedMs, stoppedMs: draft.stoppedMs, distanceM: draft.distanceM, truncated: draft.truncated, track: encodeTrack(draft.points) }));
    return true;
  } catch {
    return false;
  }
}

/** Enregistrement d'une séance GPS : efface le brouillon s'il est arrêté (reporté) ; un suivi en cours, démarré depuis, est gardé. */
export function clearStoppedGpsDraft(): void {
  if (readGpsDraft()?.stoppedMs != null) clearGpsDraft();
}

export function clearGpsDraft(): void {
  try {
    storage()?.removeItem(GPS_DRAFT_KEY);
  } catch {
    // Stockage indisponible : rien n'a pu y être écrit non plus.
  }
}
