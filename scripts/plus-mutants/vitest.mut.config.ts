import { defineConfig, mergeConfig } from 'vitest/config';
import base from '../../vitest.config.ts';

// PLUS-0324, méthode 7 (le mutant est le seul juge). Mutant EN MÉMOIRE : aucun fichier de production n'est modifié.
//   MUT_FILE   : fin du chemin du fichier à muter ; MUT_PAIRS : JSON [[de, vers], ...] ; une chaîne absente du fichier fait échouer
//                le chargement (« MUTANT ABSENT »), ce qui n'est jamais compté comme un mutant tué.
//   MUT_TESTS  : JSON, fichiers de test à jouer (sélection par le graphe d'import, scripts/plus-mutants/graph.mjs).
//   TRACE_SPECS: JSON [{ mut, lits: [littéral entre guillemets, ...] }] ; mode « trace » (sans mutation) : chaque appel `f('clé'`
//                est enveloppé pour noter dans TRACE_OUT quel fichier de test l'exécute (sélection dynamique, voir run-all.mjs).
const norm = (id: string): string => id.split(String.fromCharCode(92)).join('/');
// État courant du mutant : `globalThis.__plusMut` (instance Vitest persistante, run-persistent.mjs : la config est chargée dans le
// processus principal, qui est aussi celui qui transforme les modules) ; à défaut, les variables d'environnement (run-one.mjs).
type Mut = { file: string; pairs: [string, string][] };
const envMut: Mut = { file: process.env['MUT_FILE'] ?? '', pairs: JSON.parse(process.env['MUT_PAIRS'] ?? '[]') as [string, string][] };
const current = (): Mut => (globalThis as { __plusMut?: Mut }).__plusMut ?? envMut;
const only = process.env['MUT_TESTS'] === undefined ? null : (JSON.parse(process.env['MUT_TESTS']) as string[]);
const trace = process.env['TRACE_SPECS'] === undefined ? null : (JSON.parse(process.env['TRACE_SPECS']) as { mut: string; lits: string[] }[]);

const helper =
  'const __plusHit = (g, s) => { try { const w = globalThis.__vitest_worker__; const k = g + "|" + (w && w.filepath); const seen = (globalThis.__plusSeen ??= new Set()); if (!seen.has(k)) { seen.add(k); process.getBuiltinModule("node:fs").appendFileSync(process.env.TRACE_OUT, JSON.stringify([g, w && w.filepath]) + "\\n"); } } catch (e) {} return s; };\n';
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const projects = (base as { test: { projects: { test: { include: string[] } }[] } }).test.projects.map((p) => ({
  ...p,
  test: { ...p.test, include: only === null ? p.test.include : only.filter((f) => (p.test.include.some((g) => g.endsWith('.tsx')) ? f.endsWith('.tsx') : f.endsWith('.ts'))) },
}));

export default mergeConfig(
  { ...base, test: { ...(base as { test: object }).test, projects: undefined } },
  defineConfig({
    root: process.cwd(),
    test: { projects: projects as never },
    plugins: [
      {
        name: 'plus-mutant',
        enforce: 'pre',
        transform(code: string, rawId: string) {
          const id = norm(rawId);
          if (trace !== null) {
            const spec = trace.find((s) => id.endsWith(s.mut));
            if (spec === undefined) return null;
            let out = code;
            for (const lit of spec.lits) out = out.replace(new RegExp(`(\\w\\(\\s*)${esc(lit)}`, 'g'), (_m, pre: string) => `${pre}__plusHit(${JSON.stringify(`${spec.mut}|${lit}`)}, ${lit})`);
            return { code: helper + out, map: null };
          }
          const { file: mutFile, pairs } = current();
          if (mutFile === '' || !id.endsWith(mutFile)) return null;
          let out = code;
          for (const [a, b] of pairs) {
            if (!out.includes(a)) throw new Error(`MUTANT ABSENT : ${a}`);
            out = out.split(a).join(b);
          }
          return { code: out, map: null };
        },
      },
    ],
  }),
);
