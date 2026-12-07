/**
 * FIX-0320a (BL-192, D-1014) : séance « restée ouverte ». Module pur ; l'heure est toujours passée par l'appelant (`nowMs`), jamais lue ici.
 *
 * - Dernière activité d'une séance : son début, ou la dernière série validée (non supprimée) si elle est plus récente.
 * - Restée ouverte : séance non close dont la dernière activité remonte à PLUS de 24 h (24 h pile : pas encore).
 * - Chrono : arrêté à la dernière activité pour une séance restée ouverte, pauses retirées, jamais plus de 24 h (`overCap` : « plus de 24 h »).
 * - « Terminer » une séance restée ouverte la clôt à l'heure de sa dernière activité (`staleCloseAt`), pas à l'heure du geste.
 */
import { effectiveElapsedMs, type PauseFields } from './pause';

/** Seuil de D-1014 : 24 h. */
export const STALE_SESSION_MS = 24 * 3_600_000;

export interface ActivityFields {
  readonly startedAt: string;
  readonly endedAt?: string | null;
  readonly sets: readonly { readonly done: boolean; readonly doneAt: string | null; readonly deletedAt?: string | null }[];
}

const instant = (value: string | null | undefined): number | null => {
  if (typeof value !== 'string') return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
};

/** Instant (ms) de la dernière activité : début ou dernière série validée ; null si rien n'est lisible. */
export function lastActivityMs(w: ActivityFields): number | null {
  let last = instant(w.startedAt);
  for (const s of w.sets) {
    if (!s.done || (s.deletedAt ?? null) !== null) continue;
    const at = instant(s.doneAt);
    if (at !== null && (last === null || at > last)) last = at;
  }
  return last;
}

/** Séance non close dont la dernière activité remonte à plus de 24 h à `nowMs`. */
export function isStaleSession(w: ActivityFields, nowMs: number): boolean {
  if (instant(w.endedAt) !== null) return false;
  const last = lastActivityMs(w);
  return last !== null && nowMs - last > STALE_SESSION_MS;
}

/** Heure de clôture d'une séance restée ouverte : celle de sa dernière activité (ISO UTC) ; null si rien n'est lisible. */
export function staleCloseAt(w: ActivityFields): string | null {
  const last = lastActivityMs(w);
  return last === null ? null : new Date(last).toISOString();
}

export interface SessionClock {
  /** Durée affichée (ms), au plus 24 h. */
  readonly ms: number;
  /** Vrai si la durée effective dépasse 24 h : le chrono dit « plus de 24 h ». */
  readonly overCap: boolean;
}

/** Chrono d'une séance à `nowMs`, borné (D-1014). Début illisible : null. */
export function sessionClockMs(w: ActivityFields & PauseFields, nowMs: number): SessionClock | null {
  const stale = isStaleSession(w, nowMs);
  const last = lastActivityMs(w);
  const end = stale && last !== null ? last : nowMs;
  const endedAt = instant(w.endedAt) === null ? (stale ? new Date(end).toISOString() : null) : (w.endedAt as string);
  const ms = effectiveElapsedMs({ ...w, endedAt }, end);
  if (ms === null) return null;
  return ms > STALE_SESSION_MS ? { ms: STALE_SESSION_MS, overCap: true } : { ms, overCap: false };
}
