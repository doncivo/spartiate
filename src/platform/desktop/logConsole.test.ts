import { afterEach, describe, expect, it, vi } from 'vitest';
import { logDesktopFailure } from './log';

/**
 * SHELL-0306 (C-162) : la copie sur la console garde le message des appelants (codes, compteurs, versions : « migration 20 impossible (Error) »)
 * mais masque ce qui ne doit jamais y figurer : chemin, valeur corporelle, adresse, suite hexadécimale ; longueur bornée.
 */
describe('logDesktopFailure : copie console masquée', () => {
  afterEach(() => vi.restoreAllMocks());
  const line = (error: unknown): string => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    logDesktopFailure('backup-now', error);
    const text = String(warn.mock.calls[0]?.[0] ?? '');
    warn.mockRestore();
    return text;
  };

  it('un chemin, une valeur en kg, une adresse et une clé hexadécimale n’arrivent pas sur la console', () => {
    const text = line(new Error('échec sur C:/Users/Prenom/AppData/Roaming/spartiate.db pour 82,4 kg, /home/prenom/x/y.db, a@b.fr, 0123456789abcdef0123'));
    expect(text).toContain('[desktop:backup-now] échec sur');
    for (const secret of ['Prenom', 'prenom', '82,4', 'a@b.fr', '0123456789abcdef']) expect(text).not.toContain(secret);
  });

  it('les messages des appelants (codes, compteurs, versions) restent lisibles', () => {
    expect(line('migration 20 impossible (Error)')).toBe('[desktop:backup-now] migration 20 impossible (Error)');
    expect(line('app-updated 0.2.3 0.3.0')).toBe('[desktop:backup-now] app-updated 0.2.3 0.3.0');
    expect(line(new Error('réseau absent'))).toBe('[desktop:backup-now] réseau absent');
  });

  it('un code d’erreur sûr précède le message ; un code à 4 chiffres ou plus n’est pas imprimé', () => {
    expect(line(Object.assign(new Error('délai dépassé'), { code: 'timeout' }))).toBe('[desktop:backup-now] timeout délai dépassé');
    const unsafe = line(Object.assign(new Error('x'), { code: 'E20261128' }));
    expect(unsafe).not.toContain('E20261128');
  });

  it('un message très long est borné', () => {
    expect(line('a'.repeat(5000)).length).toBeLessThan(400);
  });
});
