import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fr } from './fr';

/** SHELL-0306 (C-106) : `fr.capture.ts` (capture rapide et dictée, héritées du projet d’origine) n'est plus au départ : ni fichier, ni branche de l'arbre `fr`. */
describe('catalogue hérité de la capture rapide (C-106)', () => {
  it('fr.capture.ts est supprimé et `fr` ne porte plus de branche capture', () => {
    expect(existsSync(new URL('./fr.capture.ts', import.meta.url))).toBe(false);
    expect('capture' in fr).toBe(false);
  });
});
