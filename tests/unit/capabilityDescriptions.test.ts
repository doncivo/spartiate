import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * SHELL-0306 (C-149) : les descriptions des capabilities disent vrai. Chaque nombre de commandes annoncé égale le nombre de permissions
 * `allow-*` de l'app ; aucune description ne nomme une fenêtre qui n'existe plus (capture, focus : héritées du projet d'origine).
 */
const DIR = resolve(import.meta.dirname, '..', '..', 'src-tauri', 'capabilities');
const WORDS: Readonly<Record<string, number>> = { une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8 };

interface Capability {
  readonly description: string;
  readonly permissions: readonly unknown[];
}
const capabilities = readdirSync(DIR)
  .filter((name) => name.endsWith('.json'))
  .map((name) => ({ name, json: JSON.parse(readFileSync(join(DIR, name), 'utf8')) as Capability }));
const appCommands = (c: Capability): number => c.permissions.filter((p) => typeof p === 'string' && p.startsWith('allow-')).length;

describe('descriptions des capabilities (C-149)', () => {
  it('le nombre de commandes annoncé égale le nombre de permissions allow-* de l’app', () => {
    const wrong: string[] = [];
    let checked = 0;
    for (const { name, json } of capabilities) {
      for (const m of json.description.matchAll(/\b(?:Les |les )?(Une|Deux|Trois|Quatre|Cinq|Six|Sept|Huit|\d+) (?:seule )?commandes?(?: Rust| sync_\*| de l'app)?/g)) {
        // « les 25 moins les trois de la fenêtre pairing » : seul le nombre final compte, repéré par « Les N commandes sync_* ».
        const said = WORDS[(m[1] ?? '').toLowerCase()] ?? Number(m[1]);
        if (/^\d+$/.test(m[1] ?? '') && !/sync_\*/.test(m[0])) continue;
        if (/^\d+$/.test(m[1] ?? '') && /^Les|^les/.test(m[0]) === false) continue;
        checked += 1;
        if (said !== appCommands(json)) wrong.push(`${name} : « ${m[0]} » pour ${appCommands(json)} permissions`);
      }
    }
    expect(checked).toBeGreaterThanOrEqual(8);
    expect(wrong).toEqual([]);
  });

  it('les deux synchros disent « les 25 moins les trois de la fenêtre pairing » (25 commandes sync_* dans build.rs)', () => {
    const build = readFileSync(resolve(DIR, '..', 'build.rs'), 'utf8');
    const total = new Set(build.match(/"sync_[a-z_]+"/g)).size;
    for (const name of ['sync.json', 'sync-ios.json']) {
      const description = capabilities.find((c) => c.name === name)?.json.description ?? '';
      expect(description, name).toContain(`les ${total} moins les trois`);
    }
  });

  it('aucune description ne nomme les fenêtres capture et focus, qui n’existent plus', () => {
    for (const { name, json } of capabilities) expect(json.description, name).not.toMatch(/capture ni focus|fenêtres? (capture|focus)/i);
  });
});
