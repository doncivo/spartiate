import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatMeters, tTraining } from '../../src/i18n/trainingText';
import { explanationText } from '../../src/i18n/progressionText';

/**
 * SHELL-0311b (C-084, D-809, D-857) : un nombre qui peut valoir 1 000 ou plus (kcal, pas, mètres, grammes, ml) s'affiche avec le séparateur de
 * milliers français (espace fine insécable U+202F), jamais brut. Garde par script sur les appels `tXxx('clé', { nom: expr })` dont le texte du
 * catalogue écrit `{nom}` avant une unité de ce genre : l'expression doit passer par un formateur de la liste. Les exports CSV et JSON (formats
 * machine, D-103) ne passent pas par ces catalogues. Une exception se nomme ici avec sa raison.
 */
const root = resolve(import.meta.dirname, '..', '..');
const FORMATTERS = /\b(formatLocaleNumber|formatInt|formatCount|formatVolume|formatMeters|formatTenth|formatSigned|progressionNumber|orDash)\(|\bformatMeters\b/;
const UNIT = /\{(\w+)\} ?(kcal|pas|m|g|ml|mL|kJ|mg)(?![\wé])/g;
/** `fichier:clé:paramètre` → raison. */
const EXCEPTIONS: ReadonlyMap<string, string> = new Map([
  ['src/features/onboarding/StepsBasics.tsx:errorWeight:max', 'unité kg, constante bornée (WEIGHT_MAX_KG = 300)'],
]);

const files = execFileSync('git', ['ls-files', 'src'], { cwd: root, encoding: 'utf8' })
  .split('\n')
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !/\/testing/.test(f));

/** Paramètres suivis d'une unité à milliers, par clé de catalogue. */
export function unitParams(catalogText: string): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const m of catalogText.matchAll(/^\s*(?:'([\w.]+)'|(\w+)):\s*(['`"])((?:\.|(?!\3).)*)\3/gm)) {
    const key = m[1] ?? m[2] ?? '';
    for (const u of (m[4] ?? '').matchAll(UNIT)) out.set(key, (out.get(key) ?? new Set<string>()).add(u[1] ?? ''));
  }
  return out;
}

/** Appels `tXxx('clé', { nom: expr })` d'un fichier dont le paramètre porte une unité à milliers sans formateur : `clé:paramètre`. */
export function rawNumberCalls(source: string, units: ReadonlyMap<string, ReadonlySet<string>>): string[] {
  const found: string[] = [];
  for (const m of source.matchAll(/\b(t[A-Z]\w*)\(\s*'([\w.]+)'\s*,\s*\{([^{}]*)\}/g)) {
    const key = m[2] ?? '';
    for (const entry of (m[3] ?? '').split(/,(?![^()]*\))/)) {
      const [rawName = '', ...rest] = entry.split(':');
      const name = rawName.trim();
      const expr = (rest.length ? rest.join(':') : name).trim();
      if (name && units.get(key)?.has(name) && !FORMATTERS.test(expr)) found.push(`${key}:${name}`);
    }
  }
  return found;
}

describe('C-084 : séparateur de milliers français', () => {
  it('le détecteur voit un nombre brut et accepte un formateur', () => {
    const units = unitParams("  gramsValue: '{n} g',\n  total: '{n} kcal · {x} min',");
    expect(rawNumberCalls("tN('gramsValue', { n: grams })", units)).toEqual(['gramsValue:n']);
    expect(rawNumberCalls("tN('gramsValue', { n: formatTenth(grams) })", units)).toEqual([]);
    expect(rawNumberCalls("tN('total', { n, x: 3 })", units)).toEqual(['total:n']);
    expect(rawNumberCalls("tN('total', { n: formatInt(n), x: 3 })", units)).toEqual([]);
  });

  it('aucun nombre brut devant kcal, pas, m, g ou ml dans src (hors exceptions nommées)', () => {
    const units = new Map<string, Set<string>>();
    for (const f of files.filter((f) => /^src\/i18n\/fr[^/]*\.ts$/.test(f))) for (const [k, v] of unitParams(readFileSync(resolve(root, f), 'utf8'))) units.set(k, new Set([...(units.get(k) ?? []), ...v]));
    expect(units.size).toBeGreaterThan(50);
    const found = files
      .filter((f) => !/^src\/i18n\/fr[^/]*\.ts$/.test(f))
      .flatMap((f) => rawNumberCalls(readFileSync(resolve(root, f), 'utf8'), units).map((c) => `${f}:${c}`))
      .filter((c) => !EXCEPTIONS.has(c));
    expect(found).toEqual([]);
  });

  it('distance en mètres : 1 250 m avec l’espace fine insécable (U+202F), sans changement sous 1 000', () => {
    expect(formatMeters(1250)).toBe('1 250');
    expect(formatMeters(20)).toBe('20');
    expect(formatMeters(22.5)).toBe('22,5');
    expect(tTraining('sessionDoneDistance', { n: formatMeters(12000) })).toBe('12 000 m');
  });

  it('phrase du moteur : mètres de distance groupés', () => {
    expect(explanationText({ key: 'distanceIncrease', params: { delta: 50, sets: 3, m: 1500 } }, 1)).toContain('3 × 1 500 m');
    expect(explanationText({ key: 'distanceLadder', params: { delta: 1000, set: 2 } }, 1)).toBe('+1 000 m sur la série 2, les autres inchangées.');
  });
});
