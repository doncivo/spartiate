import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOpenerVideoLink, createWindowVideoLink, getVideoLinkOpener, resolveVideoLinkOpener, setVideoLinkOpener, VideoLinkError } from './index';

// VIDEO-0340 (D-1050, D-1131) : ouverture d'un lien vidéo dans le navigateur du système, un seul point d'appel ; jamais un bouton muet.

describe('videoLink : ouverture dans le navigateur du système', () => {
  afterEach(() => setVideoLinkOpener(undefined));

  it('PC : le lien est passé une fois à l’ouvreur du système', async () => {
    const openUrl = vi.fn(async () => undefined);
    await expect(createOpenerVideoLink(openUrl).open('https://youtu.be/abc')).resolves.toBeUndefined();
    expect(openUrl).toHaveBeenCalledTimes(1);
    expect(openUrl).toHaveBeenCalledWith('https://youtu.be/abc');
  });

  it('adresse non https : refusée avant tout appel (video-link-invalid)', async () => {
    const openUrl = vi.fn(async () => undefined);
    const error = await createOpenerVideoLink(openUrl).open('javascript:alert(1)').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(VideoLinkError);
    expect((error as VideoLinkError).code).toBe('video-link-invalid');
    expect(openUrl).not.toHaveBeenCalled();
  });

  it('refus de l’ouvreur (permission, système) : video-link-open-failed, jamais avalé', async () => {
    const error = await createOpenerVideoLink(() => Promise.reject(new Error('not allowed'))).open('https://youtu.be/abc').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(VideoLinkError);
    expect((error as VideoLinkError).code).toBe('video-link-open-failed');
  });

  it('navigateur de développement : nouvel onglet sans accès à la page (noopener) ; fenêtre refusée : video-link-open-failed', async () => {
    const open = vi.fn(() => ({}) as Window);
    await createWindowVideoLink(open).open('https://youtu.be/abc');
    expect(open).toHaveBeenCalledWith('https://youtu.be/abc', '_blank', 'noopener,noreferrer');
    const error = await createWindowVideoLink(() => null).open('https://youtu.be/abc').catch((e: unknown) => e);
    expect((error as VideoLinkError).code).toBe('video-link-open-failed');
  });

  it('résolveur : PC Tauri et navigateur ont un ouvreur ; iPhone : aucun tant que l’ouvreur iOS n’est pas branché (D-1131), donc aucun bouton', () => {
    expect(resolveVideoLinkOpener('tauri', 'windows')).not.toBeNull();
    expect(resolveVideoLinkOpener('web', 'other')).not.toBeNull();
    expect(resolveVideoLinkOpener('tauri', 'ios')).toBeNull();
  });

  it('un ouvreur injecté (tests) remplace le résolveur ; null retire le bouton', () => {
    const fake = { open: vi.fn(async () => undefined) };
    setVideoLinkOpener(fake);
    expect(getVideoLinkOpener()).toBe(fake);
    setVideoLinkOpener(null);
    expect(getVideoLinkOpener()).toBeNull();
  });
});
