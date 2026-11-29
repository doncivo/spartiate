// CI-0311c (§ 22 d, Q-54 A, D-987, D-360) : la signature de l'installeur PC passe dans un job `sign` distinct de la compilation.
// Gardes de structure ; la preuve réelle est le prochain tag vX.Y.Z (aucun secret en local).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const workflow = readFileSync(resolve(__dirname, '..', '..', '.github', 'workflows', 'build-windows.yml'), 'utf8');

function jobs(text: string): Record<string, string> {
  const lines = text.split('\n');
  const out: Record<string, string> = {};
  let current = '';
  for (const line of lines.slice(lines.findIndex((l) => l === 'jobs:') + 1)) {
    const m = /^ {2}([a-z0-9-]+):\s*$/.exec(line);
    if (m) {
      current = m[1] ?? '';
      out[current] = '';
    } else if (current) out[current] += `${line}\n`;
  }
  return out;
}
const j = jobs(workflow);
const steps = (text: string): string[] => text.split(/\n(?= {6}- )/);

describe('job de compilation : aucun accès aux secrets de signature', () => {
  it('les jobs garde, windows et publish ne contiennent aucune référence TAURI_SIGNING_PRIVATE_KEY', () => {
    expect(Object.keys(j)).toEqual(['garde', 'windows', 'sign', 'publish']);
    for (const id of ['garde', 'windows', 'publish']) expect(j[id], id).not.toContain('TAURI_SIGNING_PRIVATE_KEY');
    expect(j['windows']).not.toMatch(/secrets\./);
  });
  it('windows compile, ne signe pas, et publie l’installeur NON signé en artefact', () => {
    expect(j['windows']).toContain('npx tauri build --ci --bundles nsis');
    expect(j['windows']).not.toContain('signer sign');
    expect(j['windows']).not.toContain('.sig');
    expect(j['windows']).toContain('name: Spartiate-windows-unsigned');
    expect(j['windows']).toMatch(/needs:\s*garde/);
  });
});

describe('job sign : seul à recevoir la clé', () => {
  const sign = j['sign'] ?? '';
  it('dépend de windows, réservé aux tags, sans compilation', () => {
    expect(sign).toMatch(/needs:\s*windows/);
    expect(sign).toContain("if: github.event_name == 'push' && github.ref_type == 'tag'");
    expect(sign).not.toMatch(/\b(?:tauri build|npm run build|vite build|cargo build)\b/);
    expect(sign).toContain('npm ci --ignore-scripts');
    expect(sign).not.toMatch(/cache:\s*npm|actions\/cache/);
    expect(sign).toMatch(/permissions:\s*\n\s+contents: read/);
  });
  it('télécharge l’artefact non signé, contrôle son SHA-256, signe, revérifie, publie l’artefact signé', () => {
    const s = steps(sign);
    const idx = (needle: string) => s.findIndex((x) => x.includes(needle));
    expect(idx('name: Spartiate-windows-unsigned')).toBeGreaterThan(-1);
    expect(idx('name: Spartiate-windows-unsigned')).toBeLessThan(idx('signer sign --app-version'));
    expect(sign).toContain('needs.windows.outputs.sha256');
    expect(idx('signer sign --app-version')).toBeLessThan(idx('verify-signature.mjs'));
    expect(idx('verify-signature.mjs')).toBeLessThan(idx('name: Spartiate-windows\n'));
    expect(sign).toContain('make-latest-json.mjs');
    expect(sign).toContain('sha256=');
  });
  it('les deux secrets ne sont référencés que par l’étape de signature, avec contrôle d’absence', () => {
    const withSecret = steps(sign).filter((x) => x.includes('secrets.'));
    expect(withSecret).toHaveLength(1);
    const [signing] = withSecret;
    expect(signing).toContain('secrets.TAURI_SIGNING_PRIVATE_KEY');
    expect(signing).toContain('secrets.TAURI_SIGNING_PRIVATE_KEY_PASSWORD');
    expect(signing).toContain('if [ -z "${TAURI_SIGNING_PRIVATE_KEY:-}" ]; then');
    expect(signing).toContain('if [ -z "${TAURI_SIGNING_PRIVATE_KEY_PASSWORD:-}" ]; then');
    expect(signing).not.toMatch(/\bset\s+-x|\b(?:echo|printf)[^\n]*\$(?:\{)?TAURI_SIGNING_PRIVATE_KEY/);
  });
});

describe('publish dépend de sign : si sign échoue, rien n’est publié', () => {
  const publish = j['publish'] ?? '';
  it('needs: sign, artefact signé, SHA-256 de sign, revérification conservée (D-826)', () => {
    expect(publish).toMatch(/needs:\s*sign\b/);
    expect(publish).toContain('name: Spartiate-windows\n');
    expect(publish).toContain('needs.sign.outputs.sha256');
    expect(publish).not.toContain('needs.windows');
    expect(publish).toContain('verify-signature.mjs');
    expect(publish.indexOf('verify-signature.mjs')).toBeLessThan(publish.indexOf('gh release create'));
  });
});
