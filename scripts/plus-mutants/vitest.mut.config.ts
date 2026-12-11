import { mergeConfig, defineConfig } from 'vitest/config';
import base from '../../vitest.config';

// PLUS-0324 : mutant EN MÉMOIRE (aucun fichier de production modifié). MUT_FILE = fin du chemin du fichier à muter,
// MUT_PAIRS = JSON [[de, vers], ...] ; une chaîne absente du fichier fait échouer le chargement (« MUTANT ABSENT »).
const file = process.env['MUT_FILE'] ?? '';
const pairs = JSON.parse(process.env['MUT_PAIRS'] ?? '[]') as [string, string][];
export default mergeConfig(
  base,
  defineConfig({
    root: process.cwd(),
    plugins: [
      {
        name: 'plus-mutant',
        enforce: 'pre',
        transform(code: string, id: string) {
          if (file === '' || !id.split(String.fromCharCode(92)).join('/').endsWith(file)) return null;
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
