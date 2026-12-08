import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * SYNC-0321b (BL-218, H-51) : sur iOS, `fsync` ne vide pas le cache du disque ; seul `fcntl(fd, F_FULLFSYNC)` rend les octets
 * durables face à un arrêt brutal. Contrôles statiques du Swift de folder-bookmark (pas de Mac : le Swift ne compile qu'en CI,
 * `build-ios.yml`) ; ils ne valent pas preuve (D-36) : la compilation et le comportement sur l'iPhone restent à constater.
 */
const root = join(__dirname, '..', '..');
const swift = readFileSync(join(root, 'src-tauri/plugins/folder-bookmark/ios/Sources/FolderBookmarkPlugin.swift'), 'utf8')
  .split(/\r?\n/)
  .filter((line) => !line.trim().startsWith('//'))
  .join('\n');
/** Corps d'une fonction Swift : du nom jusqu'à la première accolade fermante à deux espaces d'indentation. */
const body = (signature: string): string => {
  const start = swift.indexOf(signature);
  expect(start, signature).toBeGreaterThan(-1);
  const end = swift.indexOf('\n  }\n', start);
  return swift.slice(start, end === -1 ? undefined : end);
};

describe('SYNC-0321b : F_FULLFSYNC pour les fichiers écrits (ajout de segment, état, instantané)', () => {
  const write = (): string => body('private func writeAll(');

  it('writeAll demande F_FULLFSYNC sur le descripteur écrit, après la boucle d’écriture', () => {
    expect(write()).toContain('fcntl(fd, F_FULLFSYNC)');
    expect(write().indexOf('fcntl(fd, F_FULLFSYNC)')).toBeGreaterThan(write().indexOf('written += n'));
  });

  it('repli sur fsync seulement si F_FULLFSYNC est refusé (ENOTSUP ou EINVAL), toute autre erreur est levée', () => {
    const w = write();
    const full = w.indexOf('fcntl(fd, F_FULLFSYNC)');
    const fallback = w.indexOf('fsync(fd)');
    expect(fallback).toBeGreaterThan(full);
    const between = w.slice(full, fallback);
    // Condition exacte (revue SYNC-0321b) : `&&` entre les deux refus tolérés ; `||` lèverait toujours, mutant détecté ici.
    expect(between).toMatch(/let\s+error\s*=\s*errno\s+if\s+error\s*!=\s*ENOTSUP\s*&&\s*error\s*!=\s*EINVAL\s*\{\s*throw\s+Failure\(code:\s*\.io\)\s*\}/);
    expect(w.slice(fallback - 'if '.length)).toMatch(/^if fsync\(fd\) != 0 \{\s*throw Failure\(code: \.io\)/);
  });

  it('aucun fsync(fd) inconditionnel ne reste avant F_FULLFSYNC (l’ancien chemin seul ne suffit plus)', () => {
    const w = write();
    expect(w.indexOf('fsync(fd)')).toBeGreaterThan(w.indexOf('fcntl(fd, F_FULLFSYNC)'));
  });

  it('l’ajout de segment et le remplacement atomique passent par writeAll', () => {
    expect(body('@objc public func append(')).toContain('try self.writeAll(fd, data)');
    expect(body('@objc public func writeAtomic(')).toContain('try self.writeAll(fd, data)');
  });
});

describe('SYNC-0321b : F_FULLFSYNC pour le dossier après renommage', () => {
  const dir = (): string => body('private func syncDirectory(');

  it('syncDirectory demande F_FULLFSYNC sur le dossier avant le repli fsync', () => {
    expect(dir()).toContain('fcntl(dirFd, F_FULLFSYNC)');
    expect(dir().indexOf('fcntl(dirFd, F_FULLFSYNC)')).toBeLessThan(dir().indexOf('if fsync(dirFd) != 0'));
  });

  it('F_FULLFSYNC refusé sur le dossier : repli sur fsync et sa règle d’avant (H-43), jamais une erreur nouvelle', () => {
    const d = dir();
    const between = d.slice(d.indexOf('fcntl(dirFd, F_FULLFSYNC)'), d.indexOf('if fsync(dirFd) != 0'));
    expect(between).toMatch(/== 0 \{ return \}/);
    expect(between).not.toContain('throw');
    expect(d).toContain('if error == EINVAL || error == ENOTSUP { return }');
  });
});
