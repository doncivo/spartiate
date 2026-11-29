import { afterEach, describe, expect, it, vi } from 'vitest';
import { declaredWords } from '../../../scripts/cleanup/consoleCodes.mjs';
import { BODY_WORDS, BODY_UNITS } from '../logs/sanitize';
import { CONSOLE_CODES, logDesktopFailure } from './log';

/**
 * SHELL-0311 (C-162, § 22 b, D-863) : la copie console est récupérée dans les artefacts de la CI. Elle ne garde que les mots que les
 * appelants déclarent (liste fermée `CONSOLE_CODES`) ; tout le reste devient `[masqué]`. Un nombre n'est gardé que juste après un mot déclaré.
 */
function consoleLine(error: unknown, scope = 'sync'): string {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  logDesktopFailure(scope, error);
  const line = String(warn.mock.calls.at(-1)?.[0]);
  warn.mockRestore();
  return line;
}

afterEach(() => vi.restoreAllMocks());

describe('console de logDesktopFailure : codes déclarés seulement', () => {
  it('« 82 kg » ne passe pas, ni avec un mot devant', () => {
    expect(consoleLine(new Error('82 kg'))).not.toMatch(/82|kg/);
    expect(consoleLine(new Error('poids 82 kg'))).not.toMatch(/82|kg|poids/);
    expect(consoleLine(new Error('82,5 kg le 2026-11-29'))).not.toMatch(/82|kg|2026/);
  });

  it('un UUID, même sans 4 chiffres de suite, est masqué', () => {
    const line = consoleLine(new Error('id deadbeef-cafe-babe-face-feedfacecafe a1b2c3d4-e5f6-47a8-b9c0-d1e2f3a4b5c6'));
    expect(line).not.toMatch(/deadbeef|cafe|a1b2c3d4|e5f6|b9c0/);
    expect(line).toContain('[masqué]');
  });

  it('les codes portés par le message sont gardés', () => {
    expect(consoleLine(new Error('restore-failed restore-marker-failed'))).toBe('[desktop:sync] restore-failed restore-marker-failed');
    expect(consoleLine(new Error('restore-marker-failed unknown'), 'backup')).toBe('[desktop:backup] restore-marker-failed unknown');
    expect(consoleLine(new Error('schema-newer 5 4'), 'db')).toBe('[desktop:db] schema-newer 5 4');
    expect(consoleLine(new Error('app-updated 0.2.3 0.3.0'), 'app')).toBe('[desktop:app] app-updated 0.2.3 0.3.0');
    expect(consoleLine(new Error('migration 12 impossible (DbError)'), 'db')).toBe('[desktop:db] migration 12 impossible (DbError)');
    expect(consoleLine(new Error('carry-banner-failed {"name":"Error"}'))).toBe('[desktop:sync] carry-banner-failed {"name":"Error"}');
  });

  it("un nombre n'est gardé qu'après un code porteur de compteur : jamais après un mot de liaison, un autre mot ou un nom d'erreur (relecture)", () => {
    expect(consoleLine(new Error('poids 82 impossible 7'), 'db')).toBe('[desktop:db] [masqué] [masqué] impossible [masqué]');
    expect(consoleLine(new Error('pour 82,5 kg'))).not.toMatch(/82|kg/);
    expect(consoleLine(new Error('le 29.11.26'))).not.toMatch(/29|26/);
    expect(consoleLine(new Error('au 12:30'))).not.toMatch(/12|30/);
    expect(consoleLine(new Error('nutrition 82 75 60'))).not.toMatch(/82|75|60/);
    expect(consoleLine(new Error('step 3 88 bpm'))).not.toMatch(/88|bpm/);
    expect(consoleLine(new Error('InvalidWeightError 82'))).not.toContain('82');
    // Pas de chaînage au-delà de l'arité du code, séparation par une seule espace.
    expect(consoleLine(new Error('migration 12 13'), 'db')).toBe('[desktop:db] migration 12 [masqué]');
    expect(consoleLine(new Error('migration  12'), 'db')).not.toContain('12');
    // Un compteur est un entier entier : suivi d'une virgule, d'un point ou de deux-points puis d'un chiffre, c'est une valeur (relecture 2).
    expect(consoleLine(new Error('rows 82,5'), 'db')).toBe('[desktop:db] rows [masqué],[masqué]');
    expect(consoleLine(new Error('migration 82,5 kg'), 'db')).not.toMatch(/82|kg/);
    expect(consoleLine(new Error('step 12:30'), 'db')).not.toMatch(/12|30/);
    expect(consoleLine(new Error('rows 3, migration 4'), 'db')).toBe('[desktop:db] rows 3, migration 4');
  });

  it('chemins, URL, adresses, dates, codes-barres, clés et noms saisis sont masqués', () => {
    const line = consoleLine(
      new Error('C:\\Users\\ali\\notes.txt https://exemple.fr/a?b=1 ali@exemple.fr 3017620422003 2026-11-29 sk_live_AbCdEf12 Développé-couché'),
    );
    expect(line).not.toMatch(/Users|ali|exemple|3017620422003|2026|sk_live|Développé|couché/);
  });

  it('une valeur qui n\'est pas une erreur passe par la même règle', () => {
    expect(consoleLine('poids 82 kg')).not.toMatch(/82|kg/);
    expect(consoleLine({ code: 'restore-failed', message: 'x 82 kg' })).not.toMatch(/82|kg/);
  });

  it('la liste est fermée : aucun mot corporel, aucune forme de donnée', () => {
    const body = new Set([...BODY_WORDS, ...BODY_UNITS]);
    expect(CONSOLE_CODES.filter((code) => body.has(code))).toEqual([]);
    expect(CONSOLE_CODES.filter((code) => !/^\p{Ll}[\p{Ll}\p{N}_.-]*$/u.test(code) || /\d{4}/.test(code))).toEqual([]);
  });

  it('chaque mot que les appelants écrivent dans leurs messages est déclaré (la liste ne rouille pas)', () => {
    const declared = new Set<string>(CONSOLE_CODES);
    expect((declaredWords() as string[]).filter((word) => !declared.has(word))).toEqual([]);
  });
});
