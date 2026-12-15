import { normalizeVideoLink } from '../../domain/training/videoLink';
import { detectOs, detectRuntime, type OsFamily, type Runtime } from '../runtime';

/**
 * VIDEO-0340 (D-1050, D-1131) : **un seul point d'appel** pour ouvrir le lien vidéo d'un exercice dans le navigateur du système (aucune vidéo
 * copiée dans l'app, réseau requis). PC Tauri : plugin opener (`openUrl`, chargé à la demande) ; la permission `opener:allow-open-url` reste
 * limitée au dépôt des versions tant que Q-VIDEO-3 (adresses acceptées) n'est pas tranchée : un lien hors périmètre est refusé et dit.
 * iPhone : aucun ouvreur tant que le plugin opener n'y est pas enregistré (D-1131), donc aucun bouton. Navigateur de développement : nouvel
 * onglet `noopener`.
 */
export interface VideoLinkOpener {
  /** Ouvre l'adresse ; rejette `VideoLinkError` (`video-link-invalid`, `video-link-open-failed`), jamais un bouton muet. */
  open(url: string): Promise<void>;
}

export class VideoLinkError extends Error {
  readonly code: 'video-link-invalid' | 'video-link-open-failed';
  constructor(code: VideoLinkError['code'], cause?: unknown) {
    super(`Ouverture du lien vidéo impossible (${code})`, { cause });
    this.name = 'VideoLinkError';
    this.code = code;
  }
}

function guarded(openValid: (url: string) => Promise<void>): VideoLinkOpener {
  return {
    async open(raw) {
      const url = normalizeVideoLink(raw);
      if (url === null) throw new VideoLinkError('video-link-invalid');
      try {
        await openValid(url);
      } catch (cause) {
        throw cause instanceof VideoLinkError ? cause : new VideoLinkError('video-link-open-failed', cause);
      }
    },
  };
}

/** Ouvreur du système (plugin opener du PC, injecté pour les tests). */
export function createOpenerVideoLink(openUrl: (url: string) => Promise<unknown>): VideoLinkOpener {
  return guarded(async (url) => {
    await openUrl(url);
  });
}

/** Navigateur de développement : nouvel onglet sans accès à la page d'origine ; fenêtre refusée (bloqueur) : échec dit. */
export function createWindowVideoLink(openWindow: (url: string, target: string, features: string) => unknown = (u, t, f) => globalThis.open?.(u, t, f) ?? null): VideoLinkOpener {
  return guarded(async (url) => {
    if (openWindow(url, '_blank', 'noopener,noreferrer') === null) throw new VideoLinkError('video-link-open-failed');
  });
}

/** Résolveur par environnement ; `null` : aucun bouton vidéo. */
export function resolveVideoLinkOpener(runtime: Runtime, os: OsFamily): VideoLinkOpener | null {
  if (runtime === 'web') return createWindowVideoLink();
  if (os === 'ios') return null;
  return createOpenerVideoLink(async (url) => (await import('@tauri-apps/plugin-opener')).openUrl(url));
}

let injected: VideoLinkOpener | null | undefined;

/** Ouvreur courant : celui injecté (tests), sinon celui de l'environnement. */
export function getVideoLinkOpener(): VideoLinkOpener | null {
  return injected !== undefined ? injected : resolveVideoLinkOpener(detectRuntime(), detectOs());
}

/** Injecte un ouvreur (tests) ; `null` retire le bouton ; `undefined` revient au résolveur. */
export function setVideoLinkOpener(opener: VideoLinkOpener | null | undefined): void {
  injected = opener;
}
