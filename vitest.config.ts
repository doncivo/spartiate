import { defineConfig, mergeConfig } from 'vitest/config';
import { resolve } from 'node:path';
import viteConfig from './vite.config.ts';

// C-178 : fuseau fixé avant le démarrage des workers (hérité par eux) : mêmes résultats sur le poste d'Ali (Paris) et sur les runners (UTC).
process.env['TZ'] = 'Europe/Paris';

// PERF-1512 : GitHub Actions pose CI=true sur tous ses runners (tests.yml n'a rien à ajouter).
const IN_CI = process.env['CI'] === 'true';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      // Plafond mémoire (consigne d'Ali) : 2 workers, ou CT_TEST_WORKERS=1 pour la relance de secours.
      maxWorkers: Number(process.env['CT_TEST_WORKERS'] ?? 2),
      // D-1262 : cache disque des modules transformés, réutilisé d'un lancement à l'autre (Vitest 5, `fsModuleCache`). Hors CI seulement
      // (runners neufs, CI inchangée) ; rangé sous .codex-tmp/ du dépôt ou du worktree (ignoré par git), jamais hors de C:\Dev\spartiate.
      fsModuleCache: !IN_CI,
      fsModuleCachePath: resolve(import.meta.dirname, '.codex-tmp', 'vitest-cache'),
      // Deux projets : logique pure en Node (domain, db, sync, i18n), composants React en jsdom.
      projects: [
        {
          extends: true,
          test: {
            name: 'node',
            environment: 'node',
            include: ['src/**/*.test.ts', 'tests/unit/**/*.test.ts', 'scripts/release/**/*.test.ts', 'scripts/ios/**/*.test.ts', 'scripts/content/**/*.test.ts'],
            // Mesures de performance : hors de `npm run test` (script `test:perf`).
            exclude: ['**/*.perf.test.ts', '**/node_modules/**'],
            // D-1317 (Q-143 B) : sans isolation entre fichiers (vitest doctor : -79 % sur src/domain/nutrition, PERF-1512).
            isolate: false,
            // Essai exigé par Q-143 B : toute la suite node en CI, fichiers dans un ordre mélangé (graine affichée par Vitest).
            sequence: { shuffle: { files: true, tests: false } },
          },
        },
        {
          extends: true,
          test: {
            name: 'dom',
            environment: 'jsdom',
            include: ['src/**/*.test.tsx'],
            setupFiles: ['tests/setup/dom.ts'],
            // Plusieurs agents et workers tournent en parallèle sur la machine : marge pour les écrans qui ouvrent une base en mémoire.
            testTimeout: 15_000,
          },
        },
      ],
      coverage: {
        // D-1261 : couverture en CI (tranches et fusion de tests.yml, seuils inchangés) et par `npm run test:coverage` (--coverage.enabled=true) ;
        // coupée pour les lancements des agents (`npx vitest related <fichiers modifiés> --run --maxWorkers=1`).
        enabled: IN_CI,
        provider: 'v8',
        // SHELL-0295 (BL-044) : json-summary lu par scripts/release/coverage-by-module.mjs (couverture par module, résumé du job de la CI).
        reporter: ['text-summary', 'html', 'json-summary'],
        include: ['src/**/*.{ts,tsx}'],
        exclude: ['src/**/*.test.{ts,tsx}', 'src/main.tsx', 'src/**/*.d.ts'],
        // CI (tests.yml) : chaque tranche (--shard) ne voit qu'une partie des tests, le seuil n'a de sens que sur le rapport fusionné
        // (--merge-reports) ; CT_COVERAGE_SHARD=1 le retire des tranches seulement, et seulement en CI (CI=true). Sans cette variable, le seuil s'applique toujours.
        ...(process.env['CT_COVERAGE_SHARD'] === '1' && process.env['CI'] === 'true'
          ? {}
          : {
              thresholds: {
                // PRD section 8 : règles métier couvertes à 80 % minimum.
                'src/domain/**': { lines: 80, functions: 80, branches: 80, statements: 80 },
                // PRD § 11.6 (C-170) : training ≥ 90 %. Mesuré le 20/11/2026 sur src/domain/training seul : lignes 97 %, fonctions 98,39 %, branches 91,86 %, instructions 98,69 %.
                'src/domain/training/**': { lines: 90, functions: 90, branches: 90, statements: 90 },
              },
            }),
      },
    },
  }),
);
