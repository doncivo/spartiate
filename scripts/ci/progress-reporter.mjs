// CI-0321 (BL-219) : reporter Vitest qui journalise, une ligne JSON par événement et en écriture synchrone, la prise en charge, le
// chargement et la fin de chaque fichier, le début et la fin de chaque test. Si la tranche est tuée (délai de l'étape), le fichier garde
// tout ce qui a été écrit : scripts/ci/unfinished-files.mjs en déduit les fichiers et le test commencés mais non terminés.
// Il porte aussi le délai par fichier : un fichier qui dépasse VITEST_FILE_BUDGET_S (défaut 300 s) est nommé sur la sortie d'erreur et
// la tranche est annulée (cancelCurrentRun), au lieu d'attendre le délai de la job. Le reporter tourne dans le processus principal :
// sa minuterie part même quand le fichier boucle sans rendre la main dans son worker.
//   npx vitest run ... --reporter=./scripts/ci/progress-reporter.mjs   (journal : VITEST_PROGRESS_FILE, défaut vitest-progress.jsonl)
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { console } from 'node:console';
import process from 'node:process';
import { clearTimeout, setTimeout } from 'node:timers';

export default class ProgressReporter {
  constructor() {
    this.file = process.env['VITEST_PROGRESS_FILE'] ?? 'vitest-progress.jsonl';
    this.budgetMs = Number(process.env['VITEST_FILE_BUDGET_S'] ?? 300) * 1000;
    this.origin = Date.now();
    this.timers = new Map();
  }

  write(event) {
    appendFileSync(this.file, `${JSON.stringify({ ms: Date.now() - this.origin, ...event })}\n`);
  }

  onInit(vitest) {
    this.vitest = vitest;
    this.root = vitest.config.root.replaceAll('\\', '/');
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, '');
    this.write({ ev: 'init' });
  }

  rel(path) {
    const normalized = String(path).replaceAll('\\', '/');
    return normalized.startsWith(`${this.root}/`) ? normalized.slice(this.root.length + 1) : normalized;
  }

  // « Queued » : un worker prend le fichier, avant son chargement (un blocage à l'import est donc visible).
  onTestModuleQueued(module) {
    const file = this.rel(module.moduleId);
    this.write({ ev: 'file-start', file });
    if (!(this.budgetMs > 0)) return;
    const timer = setTimeout(() => {
      this.write({ ev: 'file-budget', file, budget_s: this.budgetMs / 1000 });
      console.error(`\n[CI-0321] Le fichier de test ${file} dépasse son délai de ${this.budgetMs / 1000} s : tranche annulée (voir vitest-diag/progress.jsonl pour le test en cours).`);
      void this.vitest.cancelCurrentRun('file-budget');
      // Un worker qui boucle de façon synchrone ne répond pas à l'annulation : sortie forcée après un délai de grâce (code 1, jamais un succès).
      setTimeout(() => process.exit(1), 15_000).unref();
    }, this.budgetMs);
    timer.unref();
    this.timers.set(file, timer);
  }

  onTestModuleCollected(module) {
    this.write({ ev: 'file-collected', file: this.rel(module.moduleId) });
  }

  onTestModuleEnd(module) {
    const file = this.rel(module.moduleId);
    clearTimeout(this.timers.get(file));
    this.timers.delete(file);
    this.write({ ev: 'file-end', file, state: module.state(), ms_file: module.diagnostic().duration });
  }

  onTestCaseReady(test) {
    this.write({ ev: 'case-start', file: this.rel(test.module.moduleId), name: test.fullName });
  }

  onTestCaseResult(test) {
    this.write({ ev: 'case-end', file: this.rel(test.module.moduleId), name: test.fullName, state: test.result().state, ms_case: test.diagnostic()?.duration });
  }

  onTestRunEnd() {
    this.write({ ev: 'run-end' });
  }
}
