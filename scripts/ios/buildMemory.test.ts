import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * CI-2212 : le build iPhone de la 0.34.5 (run 51072143432) est tombé dans `tsc --noEmit` (beforeBuildCommand), tas V8 plein à 2 038 Mo : Node se
 * limite à 2 Go environ sur la machine macOS de GitHub. L'étape de compilation fixe la limite à 4 Go.
 */
describe('CI-2212 : mémoire de Node pendant la compilation iPhone', () => {
  it('l’étape « Compiler l’IPA sans signature » fixe le tas de Node à 4 Go', () => {
    const lines = readFileSync(resolve('.github/workflows/build-ios.yml'), 'utf8').split(/\r?\n/);
    const start = lines.findIndex((line) => line.trim() === "- name: Compiler l'IPA sans signature");
    expect(start).toBeGreaterThan(-1);
    const rest = lines.slice(start + 1);
    const end = rest.findIndex((line) => /^ {6}(- |#)/.test(line));
    const step = rest.slice(0, end);
    expect(step.map((line) => line.trim())).toContain('NODE_OPTIONS: --max-old-space-size=4096');
    expect(step.some((line) => line.includes('tauri ios build'))).toBe(true);
  });
});
