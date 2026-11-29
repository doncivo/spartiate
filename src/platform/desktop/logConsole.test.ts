import { afterEach, describe, expect, it, vi } from 'vitest';
import { logDesktopFailure } from './log';

/**
 * SHELL-0306 (C-162, § 22) : la console est récupérée dans les artefacts de la CI ; elle est donc en LISTE BLANCHE. Ne passent que les mots de forme
 * code (minuscules, chiffres, tirets), les entiers de 1 à 3 chiffres, les versions x.y.z et les noms d'erreur (`Error`, `DbError`) ; tout le reste
 * (nombre, date, nom saisi, UUID, EAN, clé) devient « [masqué] ». Longueur bornée.
 */
describe('logDesktopFailure : console en liste blanche', () => {
  afterEach(() => vi.restoreAllMocks());
  const line = (error: unknown): string => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    logDesktopFailure('backup-now', error);
    const text = String(warn.mock.calls[0]?.[0] ?? '');
    warn.mockRestore();
    return text;
  };

  it('les messages des appelants (codes, compteurs, versions, noms d’erreur) restent lisibles', () => {
    expect(line('migration 20 impossible (Error)')).toBe('[desktop:backup-now] migration 20 impossible (Error)');
    expect(line('migration ? impossible (DbError)')).toBe('[desktop:backup-now] migration ? impossible (DbError)');
    expect(line('app-updated 0.2.3 0.3.0')).toBe('[desktop:backup-now] app-updated 0.2.3 0.3.0');
    expect(line('signing-status-unreadable')).toBe('[desktop:backup-now] signing-status-unreadable');
    expect(line('carry-report-seen-failed {"name":"Error"}')).toBe('[desktop:backup-now] carry-report-seen-failed {"name":"Error"}');
    expect(line(new Error('réseau absent')).includes('réseau')).toBe(false);
  });

  it.each([
    ['nombre à virgule', 'poids 82,5 enregistré', '82,5'],
    ['nombre avec unité collée', 'durée 7h', '7h'],
    ['nombre et mot', 'poids 82,5 kilos', '82,5'],
    ['date', 'jour 2026-11-29 illisible', '2026-11-29'],
    ['nom saisi, majuscule et accent', 'routine Développé couché échouée', 'Développé'],
    ['nom saisi, majuscule', 'produit Nutella lu', 'Nutella'],
    ['EAN', 'code 3017620422003 inconnu', '3017620422003'],
    ['UUID d’appareil', 'appareil 0b6f2a1c-9d3e-4f50-8a71-2c3d4e5f6071 oublié', '0b6f2a1c'],
    ['clé en base64 de 44 caractères', 'clé Zm9vYmFyYmF6cXV4MTIzNDU2Nzg5MGFiY2RlZmdoaWo= refusée', 'Zm9vYmFy'],
    ['chemin', 'échec sur C:/Users/Prenom/AppData/spartiate.db', 'Prenom'],
    ['adresse', 'envoi à a@b.fr', 'a@b.fr'],
  ])('masque : %s', (_name, message, secret) => {
    const text = line(new Error(message));
    expect(text).not.toContain(secret);
    expect(text).toContain('[masqué]');
  });

  it('un code d’erreur sûr précède le message ; un code à 4 chiffres ou plus n’est pas imprimé', () => {
    expect(line(Object.assign(new Error('timeout'), { code: 'timeout' }))).toBe('[desktop:backup-now] timeout timeout');
    expect(line(Object.assign(new Error('x'), { code: 'E20261128' }))).not.toContain('E20261128');
  });

  it('un message très long est borné', () => {
    expect(line('a'.repeat(5000)).length).toBeLessThan(400);
    expect(line('abc '.repeat(500)).length).toBeLessThan(400);
  });
});
