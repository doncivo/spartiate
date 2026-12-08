import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
// @ts-expect-error module .mjs sans déclaration de types
import { analyse, toMarkdown } from '../ci/unfinished-files.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const workflow = readFileSync(join(root, '.github', 'workflows', 'tests.yml'), 'utf8');

/** Bloc du job `vitest-node` (jusqu'au job suivant). */
const nodeJob = workflow.slice(workflow.indexOf('\n  vitest-node:'), workflow.indexOf('\n  vitest-dom:'));

const line = (e: Record<string, unknown>): string => JSON.stringify(e);

describe('CI-0321 (BL-219) : diagnostic d’une tranche Vitest bloquée', () => {
  it('liste le fichier commencé non terminé et le test en cours, et ignore une ligne tronquée par la mort du processus', () => {
    const log = [
      line({ ms: 0, ev: 'init' }),
      line({ ms: 10, ev: 'file-start', file: 'src/a.test.ts' }),
      line({ ms: 20, ev: 'file-end', file: 'src/a.test.ts', state: 'passed' }),
      line({ ms: 30, ev: 'file-start', file: 'tests/unit/sync/b.test.ts' }),
      line({ ms: 40, ev: 'case-start', file: 'tests/unit/sync/b.test.ts', name: 'B > boucle' }),
      line({ ms: 50, ev: 'case-start', file: 'tests/unit/sync/b.test.ts', name: 'B > autre' }),
      line({ ms: 55, ev: 'case-end', file: 'tests/unit/sync/b.test.ts', name: 'B > autre' }),
      line({ ms: 61_000, ev: 'file-start', file: 'src/c.test.ts' }),
      '{"ms":62000,"ev":"case-sta',
    ].join('\n');
    const r = analyse(log);
    expect(r.runEnded).toBe(false);
    expect(r.unfinished.map((u: { file: string }) => u.file)).toEqual(['tests/unit/sync/b.test.ts', 'src/c.test.ts']);
    expect(r.unfinished[0].openCases).toEqual(['B > boucle']);
    expect(r.unfinished[1].openCases).toEqual([]);
    const md = toMarkdown(r) as string;
    expect(md).toContain('`tests/unit/sync/b.test.ts`');
    expect(md).toContain('« B > boucle »');
    expect(md).toContain('aucun test en cours (chargement ou hook)');
  });

  it('relecture : les deux scripts se chargent sous Node pur (comme dans la CI) et le diagnostic sort vraiment', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ci0321-'));
    try {
      const log = join(dir, 'progress.jsonl');
      writeFileSync(log, [line({ ms: 0, ev: 'init' }), line({ ms: 10, ev: 'file-start', file: 'tests/unit/x.test.ts' })].join('\n'));
      const out = execFileSync(process.execPath, [join(root, 'scripts', 'ci', 'unfinished-files.mjs'), log], { encoding: 'utf8', timeout: 30_000 });
      expect(out).toContain('`tests/unit/x.test.ts`');
      // Le reporter est chargé par Vitest en CI ; importé par Node seul, il doit au moins se charger sans erreur.
      execFileSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(pathToFileURL(join(root, 'scripts', 'ci', 'progress-reporter.mjs')).href)})`], {
        encoding: 'utf8',
        timeout: 30_000,
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('relecture : l’étape des fichiers non terminés échoue si le script échoue (pipefail avant le tee)', () => {
    const step = nodeJob.slice(nodeJob.indexOf('unfinished-files.mjs') - 200, nodeJob.indexOf('unfinished-files.mjs') + 20);
    expect(step).toMatch(/set -o pipefail[\s\S]*unfinished-files\.mjs/);
  });

  it('une tranche terminée sans reste ne liste rien', () => {
    const r = analyse([line({ ms: 1, ev: 'file-start', file: 'a' }), line({ ms: 2, ev: 'file-end', file: 'a', state: 'passed' }), line({ ms: 3, ev: 'run-end' })].join('\n'));
    expect(r.unfinished).toEqual([]);
    expect(r.runEnded).toBe(true);
  });

  it('tests.yml : l’étape Vitest a un délai plus court que la job, un journal en fichier, le reporter de progression et un artefact « always »', () => {
    const job = Number(/timeout-minutes: (\d+)/.exec(nodeJob)?.[1]);
    const step = Number(/name: Vitest projet node[^\n]*\n\s+timeout-minutes: (\d+)/.exec(nodeJob)?.[1]);
    expect(step).toBeGreaterThan(0);
    expect(step).toBeLessThan(job);
    expect(nodeJob).toContain('--reporter=./scripts/ci/progress-reporter.mjs');
    expect(nodeJob).toContain('tee vitest-diag/console.log');
    expect(nodeJob).toContain('set -o pipefail');
    expect(nodeJob).toMatch(/if: always\(\)\n\s+run: \|\n\s+set -o pipefail\n\s+node scripts\/ci\/unfinished-files\.mjs/);
    expect(nodeJob).toMatch(/if: always\(\)\n\s+with:\n\s+name: vitest-diag-node-/);
  });
});
