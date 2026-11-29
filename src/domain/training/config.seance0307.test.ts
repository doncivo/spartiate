import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RECOVERY_SPLIT_CONFIG } from './config';

/** SEANCE-0307 (C-009) : seuil du Recovery Split décidé par Ali (D-318 (4)) ; le commentaire ne le dit plus « à confirmer ». */
describe('Recovery Split : seuil décidé (C-009)', () => {
  it('50 %, et le commentaire cite la décision au lieu de la dire en attente', () => {
    expect(RECOVERY_SPLIT_CONFIG.spareBelowPercent).toBe(50);
    const source = readFileSync(resolve(__dirname, 'config.ts'), 'utf8');
    const doc = /\/\*\*((?:(?!\*\/)[\s\S])*)\*\/\s*export const RECOVERY_SPLIT_CONFIG/.exec(source)?.[1] ?? '';
    expect(doc).toContain('D-318 (4)');
    expect(doc).not.toMatch(/à confirmer|ne fixe pas le seuil/);
  });
});
