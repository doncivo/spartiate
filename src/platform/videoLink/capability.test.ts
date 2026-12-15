import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// VIDEO-0340 (D-1196, D-1132) : l'ouverture des liens vidéo passe par le plugin officiel opener, sur le PC ET sur l'iPhone, limitée aux adresses https
// par une capability dédiée ; la capability du PC garde son périmètre du dépôt des versions.
const ROOT = resolve(__dirname, '..', '..', '..');
const read = (path: string) => readFileSync(resolve(ROOT, path), 'utf8');

describe('capability des liens vidéo (VIDEO-0340)', () => {
  it('video-links.json : fenêtre principale, PC et iPhone, une seule permission opener:allow-open-url limitée à https', () => {
    const capability = JSON.parse(read('src-tauri/capabilities/video-links.json')) as { windows: string[]; platforms: string[]; permissions: unknown[] };
    expect(capability.windows).toEqual(['main']);
    expect([...capability.platforms].sort()).toEqual(['iOS', 'windows']);
    expect(capability.permissions).toEqual([{ identifier: 'opener:allow-open-url', allow: [{ url: 'https://*' }] }]);
  });

  it('plugin opener : dépendance commune (PC et iPhone), enregistré dans le bloc iOS ; la CI iOS ne le refuse plus comme plugin PC', () => {
    const cargo = read('src-tauri/Cargo.toml');
    const pcOnly = cargo.slice(cargo.indexOf("[target.'cfg(not(any(target_os = \"android\", target_os = \"ios\")))'.dependencies]"));
    const pcSection = pcOnly.slice(0, pcOnly.indexOf('\n[', 1));
    expect(pcSection).not.toMatch(/^tauri-plugin-opener\b/m);
    expect(cargo.slice(0, cargo.indexOf('[target.'))).toMatch(/^tauri-plugin-opener = "2"$/m);
    const lib = read('src-tauri/src/lib.rs');
    expect(lib).toMatch(/#\[cfg\(target_os = "ios"\)\]\s*let builder = builder\s*\.plugin\(tauri_plugin_opener::init\(\)\)/);
    const workflow = read('.github/workflows/build-ios.yml');
    const pcList = /for pc in ([^;]+); do/.exec(workflow)?.[1] ?? '';
    expect(pcList.split(/\s+/)).not.toContain('tauri-plugin-opener');
    expect(workflow).toContain("grep -q '^tauri-plugin-opener ' <<<\"$ios\"");
  });
});
