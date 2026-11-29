import { describe, expect, it } from 'vitest';
// @ts-expect-error -- module JavaScript sans déclaration de types (script de contrôle)
import { scanSyncDeadCode } from './sync-dead-code.mjs';

/**
 * DATA-0311b (C-148) : aucun code sans appelant dans `src-tauri/src/sync/**`, et aucun module `#[cfg(test)]` dans la bibliothèque, où
 * `test = false` (Cargo.toml) l'empêche d'être compilé : ses tests vivent dans `src-tauri/tests/desktop`.
 */
describe('code mort de la synchro Rust (C-148)', () => {
  it('chaque définition de src-tauri/src/sync a au moins un appelant, et aucun test n’y est inerte', () => {
    expect(scanSyncDeadCode(process.cwd())).toEqual([]);
  });
});
