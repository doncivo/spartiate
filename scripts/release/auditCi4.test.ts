// AUDIT-CI, constat CI-4 : la clé de signature est lue sous l'environnement « signing » (à limiter aux tags v* dans GitHub,
// docs/AUDIT-CI-reglages.md), le jeton de publication sous « releases ». Le réglage lui-même n'est pas vérifiable d'ici.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const workflow = readFileSync(resolve(__dirname, '..', '..', '.github', 'workflows', 'build-windows.yml'), 'utf8');
const sign = workflow.slice(workflow.indexOf('\n  sign:'), workflow.indexOf('\n  publish:'));

describe('CI-4 : secrets de signature sous un environnement', () => {
  it('le job sign est rattaché à l’environnement signing, et lui seul', () => {
    expect(sign).toMatch(/\n {4}environment: signing\n/);
    expect(workflow.match(/environment: signing/g)).toHaveLength(1);
  });
  it('les deux secrets ne sont lus que dans ce job', () => {
    expect(workflow.replace(sign, '')).not.toContain('secrets.TAURI_SIGNING_PRIVATE_KEY');
  });
});
