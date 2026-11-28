import { afterEach, describe, expect, it, vi } from 'vitest';
import { logDesktopFailure } from './log';

/** SHELL-0306 (C-162) : la copie sur la console ne porte jamais le message brut, seulement un code d’erreur de forme sûre (ADR 0014 §3 pour le détail, gardé au journal). */
describe('logDesktopFailure : copie console assainie', () => {
  afterEach(() => vi.restoreAllMocks());

  it('un message avec un chemin, une valeur corporelle ou un jeton n’arrive pas sur la console', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    logDesktopFailure('backup-now', new Error('échec sur C:/Users/Prenom/AppData/Roaming/spartiate.db pour 82,4 kg'));
    const line = String(warn.mock.calls[0]?.[0] ?? '');
    expect(line).toContain('[desktop:backup-now]');
    expect(line).not.toContain('Prenom');
    expect(line).not.toContain('82,4');
  });

  it('un code d’erreur reste lisible', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    logDesktopFailure('updater-check', Object.assign(new Error('délai dépassé'), { code: 'timeout' }));
    expect(String(warn.mock.calls[0]?.[0])).toContain('timeout');
  });

  it('un code portant 4 chiffres ou plus (date, identifiant) devient « unknown »', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    logDesktopFailure('backup-now', Object.assign(new Error('x'), { code: 'E20261128' }));
    expect(String(warn.mock.calls[0]?.[0])).toBe('[desktop:backup-now] unknown');
  });
});
