// UI-0320 (D-1012, relecture du 07/12) : résolution EXACTE des clés de texte des inventaires de la refonte. Une clé s'écrit
// `<module>#<chemin>` : module = nom du fichier de src/i18n sans `.ts` (`fr` pour le catalogue principal, `fr.today`, `plusText`…),
// chemin = clé telle que le code la passe au traducteur (plate `a.b` ou imbriquée). Plus aucune correspondance par dernier segment.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Chemins de chaque module de textes : `module` → ensemble des clés (feuilles, tableaux et indices compris). */
export type CatalogIndex = ReadonlyMap<string, ReadonlySet<string>>;

function flatten(value: unknown, prefix: string, out: Set<string>): void {
  if (value === null || value === undefined) return;
  if (typeof value === 'string' || typeof value === 'function' || typeof value === 'number') {
    if (prefix) out.add(prefix);
    return;
  }
  if (Array.isArray(value)) {
    if (prefix) out.add(prefix);
    value.forEach((v, i) => flatten(v, prefix ? `${prefix}.${i}` : String(i), out));
    return;
  }
  if (typeof value === 'object') {
    if (prefix) out.add(prefix);
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  }
}

/** Charge chaque module de textes (import réel, sous vitest) et relève les clés de ses objets exportés. */
export async function loadCatalogs(root: string, modules: readonly string[]): Promise<CatalogIndex> {
  const index = new Map<string, Set<string>>();
  for (const file of modules) {
    const name = file.replace(/^src\/i18n\//, '').replace(/\.ts$/, '');
    const mod = (await import(/* @vite-ignore */ resolve(root, file))) as Record<string, unknown>;
    const keys = new Set<string>();
    for (const [exportName, value] of Object.entries(mod)) {
      if (typeof value === 'object' && value !== null) flatten(value, '', keys);
      else if (typeof value === 'string') keys.add(exportName);
    }
    // Catalogue non exporté (objet local passé à un traducteur, ex. plusText.ts) : propriétés relevées dans le source du module seul.
    if (![...Object.values(mod)].some((v) => typeof v === 'object' && v !== null)) {
      for (const m of readFileSync(resolve(root, file), 'utf8').matchAll(/^\s+(['"]?)([\w.-]+)\1\s*:/gm)) keys.add(m[2] as string);
    }
    index.set(name, keys);
  }
  return index;
}

/** Code où une clé peut être citée : sources hors tests, modules d'aide de src/i18n compris, catalogues `fr.ts` et `fr.*.ts` exclus. */
export const isCodeFile = (f: string): boolean =>
  /^src\/.+\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) && !/^src\/i18n\/fr(\.[^/]+)?\.ts$/.test(f);

export interface ParsedKey {
  readonly module: string;
  readonly path: string;
}

export function parseKey(cle: string): ParsedKey | null {
  const m = /^([\w.]+)#(.+)$/.exec(cle);
  return m ? { module: m[1] as string, path: m[2] as string } : null;
}

/** Modules qui importent `module` (enveloppes : `todayText` pour `fr.today`), pour savoir quels imports du code citent ses clés. */
export function wrappersOf(root: string, i18nFiles: readonly string[], module: string): string[] {
  const re = new RegExp(`from ['"]\\./${module.replace(/\./g, '\\.')}['"]`);
  return i18nFiles.filter((f) => re.test(readFileSync(resolve(root, f), 'utf8'))).map((f) => f.replace(/^src\/i18n\//, '').replace(/\.ts$/, ''));
}


/** Relevé d'un fichier de code, fait une fois : citations de littéraux (définitions de catalogue plat déduites), imports, accès de propriété. */
interface FileIndex {
  readonly cited: ReadonlySet<string>;
  readonly imports: ReadonlySet<string>;
  readonly properties: ReadonlySet<string>;
}
export type CodeIndex = ReadonlyMap<string, FileIndex>;

const LITERAL = /['"`]([\w.:-]+)['"`]/g;
const DEFINITION = /(?:^|[{,])\s*['"`]([\w.:-]+)['"`]\s*:/gm;
const IMPORT = /from ['"][^'"]*\/([\w.]+)['"]/g;
const PROPERTY = /\b\w+((?:\.\w+)+)\b(?!\s*\()/g;

export function indexCode(code: ReadonlyMap<string, string>): CodeIndex {
  const out = new Map<string, FileIndex>();
  for (const [file, text] of code) {
    const counts = new Map<string, number>();
    for (const m of text.matchAll(LITERAL)) counts.set(m[1] as string, (counts.get(m[1] as string) ?? 0) + 1);
    // Un littéral n'est cité que s'il apparaît plus souvent qu'il n'est défini (`{ 'clé': …` d'un catalogue plat).
    for (const m of text.matchAll(DEFINITION)) counts.set(m[1] as string, (counts.get(m[1] as string) ?? 0) - 1);
    const properties = new Set<string>();
    for (const m of text.matchAll(PROPERTY)) {
      const chain = (m[1] as string).slice(1).split('.');
      for (let i = 0; i < chain.length; i++) properties.add(chain.slice(i).join('.'));
    }
    out.set(file, {
      cited: new Set([...counts].filter(([, n]) => n > 0).map(([k]) => k)),
      imports: new Set([...text.matchAll(IMPORT)].map((m) => m[1] as string)),
      properties,
    });
  }
  return out;
}

/**
 * Une clé est citée si le littéral exact de son chemin apparaît (hors définition) dans un fichier de code qui importe son module ou une
 * de ses enveloppes ; ou, pour un module autre que `fr`, par un accès de propriété (`licencesFr.back`) dans un fichier qui importe le
 * module lui-même. Pour le catalogue principal `fr` (traducteur `t`), un chemin à points suffit avec le littéral exact.
 */
export function isCited(key: ParsedKey, code: CodeIndex, wrappers: (module: string) => readonly string[]): boolean {
  const names = new Set([key.module, ...wrappers(key.module)]);
  const anyImporter = key.module === 'fr' && key.path.includes('.');
  for (const f of code.values()) {
    if (f.cited.has(key.path) && (anyImporter || [...names].some((n) => f.imports.has(n)))) return true;
    if (key.module !== 'fr' && f.imports.has(key.module) && f.properties.has(key.path)) return true;
  }
  return false;
}
