// UI-0320 (D-1012, BL-190) : garde statique « rien ne disparaît » de la refonte du lot 0.32. Chaque écran refondu a son inventaire
// (docs/refonte/inventaire/<écran>.json) ; chaque élément a une cible dans le nouvel écran ; chaque clé de texte inventoriée existe
// encore dans un catalogue et reste citée par le code hors tests. Retirer une ligne d'inventaire demande une D- qui la nomme
// (champ `retire_par`). Le test DOM de chaque écran refondu (<écran>.inventory.test.tsx) vérifie ensuite la présence à l'écran.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '..', '..');
const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean);
const read = (f: string): string => readFileSync(resolve(root, f), 'utf8');

const SCREENS = ['aujourdhui', 'progres', 'nutrition', 'entrainement', 'plus'] as const;
const TYPES = new Set(['onglet', 'ecran', 'bloc', 'titre', 'donnee', 'action', 'etat', 'explication', 'navigation', 'reglage']);
const PLATFORMS = new Set(['les-deux', 'iphone', 'pc']);

interface Element {
  readonly id: string;
  readonly bloc: string;
  readonly type: string;
  readonly description: string;
  readonly cle: string | null;
  readonly cle_dynamique?: boolean;
  readonly condition: string;
  readonly plateforme: string;
  readonly fichier: string;
  readonly cible: string;
  readonly a_trancher?: boolean;
  readonly decision?: string;
  readonly retire_par?: string;
}
interface Inventory {
  readonly ecran: string;
  readonly sources: readonly string[];
  readonly elements: readonly Element[];
}

const inventoryPath = (screen: string): string => `docs/refonte/inventaire/${screen}.json`;
const load = (screen: string): Inventory => JSON.parse(read(inventoryPath(screen))) as Inventory;

/** Code hors tests où une clé doit rester citée, et catalogues où elle doit exister. */
const CODE = tracked.filter((f) => /^src\/.+\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) && !/^src\/i18n\/fr(\.[^/]+)?\.ts$/.test(f));
const CATALOGS = tracked.filter((f) => /^src\/i18n\/fr(\.[^/]+)?\.ts$/.test(f));
const codeText = CODE.map(read).join('\n');
const catalogText = CATALOGS.map(read).join('\n');
const quoted = (key: string): RegExp => new RegExp(`['"\`]${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"\`]`);
/** Une clé existe si son dernier segment est une propriété d'un catalogue (clé plate `'a.b':` ou imbriquée `b:`). */
function inCatalog(key: string): boolean {
  const last = key.split('.').at(-1) ?? key;
  const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(['"]${esc(key)}['"]\\s*:)|(^|[\\s{,])(['"]?)${esc(last)}\\3\\s*:`, 'm').test(catalogText);
}

describe('inventaires de la refonte (D-1012)', () => {
  it.each(SCREENS)('%s : inventaire présent, bien formé, sans doublon', (screen) => {
    expect(tracked).toContain(inventoryPath(screen));
    const inv = load(screen);
    expect(inv.ecran).toBe(screen);
    expect(inv.elements.length).toBeGreaterThan(10);
    const problems: string[] = [];
    const seen = new Set<string>();
    for (const e of inv.elements) {
      if (seen.has(e.id)) problems.push(`${e.id} : id en double`);
      seen.add(e.id);
      if (!e.id.startsWith(`${screen}.`)) problems.push(`${e.id} : id hors de l'écran`);
      if (!TYPES.has(e.type)) problems.push(`${e.id} : type inconnu ${e.type}`);
      if (!PLATFORMS.has(e.plateforme)) problems.push(`${e.id} : plateforme inconnue ${e.plateforme}`);
      if (!e.description?.trim()) problems.push(`${e.id} : description vide`);
      if (!e.cible?.trim() && !e.retire_par) problems.push(`${e.id} : aucune cible`);
      if (e.a_trancher && !/^D-\d+$/.test(e.decision ?? '')) problems.push(`${e.id} : à trancher sans décision`);
      if (e.retire_par && !/^D-\d+$/.test(e.retire_par)) problems.push(`${e.id} : retrait sans D-`);
      const file = e.fichier.split(':')[0] ?? '';
      if (!tracked.includes(file)) problems.push(`${e.id} : fichier introuvable ${file}`);
    }
    expect(problems).toEqual([]);
  });

  it.each(SCREENS)('%s : chaque clé de texte existe et reste citée par le code (rien ne disparaît)', (screen) => {
    const missing: string[] = [];
    for (const e of load(screen).elements) {
      if (!e.cle || e.retire_par) continue;
      if (!inCatalog(e.cle)) missing.push(`${e.id} : clé absente des catalogues ${e.cle}`);
      else if (!e.cle_dynamique && !quoted(e.cle).test(codeText)) missing.push(`${e.id} : clé plus citée par le code ${e.cle}`);
    }
    expect(missing).toEqual([]);
  });

  it('chaque retrait cite une D- existante', () => {
    const decisions = read('docs/decisions.md');
    const orphans = SCREENS.flatMap((s) => load(s).elements.filter((e) => e.retire_par && !decisions.includes(`| ${e.retire_par} |`)).map((e) => e.id));
    expect(orphans).toEqual([]);
  });
});
