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

/** CLEAN-0311 (BL-004, C-132, D-915) : les catalogues hérités de CircleTasks encore liés à `fr.ts` (rappels, notifications de tâches, événements, import CSV) sont retirés. */
describe('catalogues hérités retirés de l’arbre `fr` (BL-004, C-132)', () => {
  it('ni fichier ni branche pour rappels, notifications de tâches, événements et import CSV', () => {
    for (const file of ['fr.notifications.ts', 'fr.events.ts', 'fr.importCsv.ts']) expect(existsSync(new URL(`./${file}`, import.meta.url)), file).toBe(false);
    for (const group of ['reminders', 'notifications', 'events', 'importCsv']) expect(group in fr, group).toBe(false);
  });
});
