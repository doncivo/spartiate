/**
 * DATA-0311 (C-136, Q-50 C, D-913) : la configuration complète du moteur (`activeConfig`) est recopiée par `recordDecision` dans chaque
 * `prescription` de `recommendation_decision` (environ 0,9 Ko, identique d'une décision à l'autre tant que les réglages ne changent pas).
 * L'archive l'écrit UNE fois (table `engine_configs` de `data.json`, `csv/engine_config.csv` pour le CSV) et chaque prescription porte la
 * référence `"activeConfig":"$cfg:<n>"`. Le texte de la configuration est conservé tel quel (sous-chaîne, jamais relu ni reformaté) : la
 * restauration rend la prescription d'origine à l'octet près. Pur, sans dépendance.
 */

const KEY = '"activeConfig":';
const MARKER = '$cfg:';
const REF = /"activeConfig":"\$cfg:(\d+)"/;

/** Fin (exclue) de l'objet JSON qui commence en `start`, ou -1 : équilibre des accolades en ignorant le contenu des chaînes. */
function objectEnd(text: string, start: number): number {
  if (text[start] !== '{') return -1;
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === '\\') i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return i + 1;
  }
  return -1;
}

export interface CompactedConfigs {
  /** Prescriptions dans le même ordre que l'entrée, configuration remplacée par sa référence quand c'est possible. */
  readonly values: string[];
  /** Textes exacts des configurations, dans l'ordre de première apparition ; la référence `n` désigne `configs[n]`. */
  readonly configs: string[];
}

/** Remplace la configuration de chaque prescription par une référence ; tout ce qui ne se restaure pas exactement reste en clair. */
export function compactEngineConfigs(values: readonly string[]): CompactedConfigs {
  // Un texte qui contient déjà le marqueur rendrait la restauration ambiguë : aucune compaction pour cette archive.
  if (values.some((v) => v.includes(MARKER))) return { values: [...values], configs: [] };
  const configs: string[] = [];
  const index = new Map<string, number>();
  const out = values.map((v) => {
    const at = v.indexOf(KEY);
    if (at < 0 || v.lastIndexOf(KEY) !== at) return v;
    const start = at + KEY.length;
    const end = objectEnd(v, start);
    if (end < 0) return v;
    const text = v.slice(start, end);
    let n = index.get(text);
    const first = n === undefined;
    if (n === undefined) n = configs.length;
    const compact = `${v.slice(0, start)}"${MARKER}${String(n)}"${v.slice(end)}`;
    // Garde de l'aller-retour exact : jamais de perte, même pour une forme imprévue.
    if (compact.replace(REF, (_m, d: string) => `${KEY}${d === String(n) ? text : ''}`) !== v) return v;
    if (first) {
      index.set(text, n);
      configs.push(text);
    }
    return compact;
  });
  return { values: out, configs };
}

/** Inverse de `compactEngineConfigs` ; une référence hors de la table lève une erreur. */
export function expandEngineConfigs(values: readonly string[], configs: readonly string[]): string[] {
  return values.map((v) =>
    v.replace(REF, (_m, d: string) => {
      const text = configs[Number(d)];
      if (text === undefined) throw new Error('configuration du moteur : référence inconnue');
      return `${KEY}${text}`;
    }),
  );
}

/** Numéro des références présentes dans un texte (pour vérifier qu'aucune entrée de la table n'est orpheline). */
export function referencedConfigs(value: string): number | null {
  const m = REF.exec(value);
  return m ? Number(m[1]) : null;
}
