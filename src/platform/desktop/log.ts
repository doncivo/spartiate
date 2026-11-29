import type { LogJournal } from '../logs/types';

/**
 * Journal technique de l'app (D-03, I-04, ADR 0014 §3). `logFailure` est le **seul point d'entrée** : copie sur la console (seul point
 * d'écriture console de l'app), puis entrée du journal persistant installé au démarrage (`installLogJournal`) ; avant l'installation, les
 * entrées attendent ici (500 au plus) et y sont versées dès qu'il existe. Les messages ne s'affichent jamais tels quels à l'utilisateur :
 * l'écran Logs (Réglages › À propos) montre le scope, le code et le détail assaini.
 *
 * Règle pour les appelants : ne passer que des codes, compteurs et identifiants techniques — jamais un titre, une note, un nom de projet,
 * une valeur de champ, un chemin, une clé ou un jeton.
 */
let journal: LogJournal | null = null;
const early: (readonly [string, unknown])[] = [];
const EARLY_MAX = 500;
let announce: ((journal: LogJournal) => void) | null = null;
const ready = new Promise<LogJournal>((resolve) => {
  announce = resolve;
});

/**
 * C-162 : la console garde le message des appelants (codes, compteurs, versions) mais masque chemins, valeurs corporelles, adresses, URL et suites
 * hexadécimales, et borne la longueur. Le détail complet assaini va au journal persistant (`codeAndDetailOf`, chargé avec lui) ; ce petit masque reste
 * ici pour que `sanitize.ts` (15 Ko) n'entre pas dans le bundle de départ.
 */
const MASK = '[masqué]';
const CONSOLE_MAX = 200;
const SAFE_CODE = /^[A-Za-z][A-Za-z0-9._:-]{0,63}$/;
const SECRETS: readonly RegExp[] = [
  /https?:\/\/\S+/gi,
  /[A-Za-z]:[\\/][^\s'")]*/g,
  /\\\\[^\s'")]+/g,
  /(?:\/[\w.@-]+){2,}\/?/g,
  /[\w.+-]+@[\w-]+\.[\w.-]+/g,
  /\d+(?:[.,]\d+)?\s?(?:kg|lbs?|bpm|kcal|cm|%)(?![\p{L}\d])/giu,
  /[0-9a-f]{16,}/gi,
];
function consoleLine(error: unknown): string {
  const candidate = typeof error === 'object' && error !== null ? (error as { code?: unknown; message?: unknown }) : null;
  const message = error instanceof Error ? error.message : typeof candidate?.message === 'string' ? candidate.message : String(error);
  const code = typeof candidate?.code === 'string' && SAFE_CODE.test(candidate.code) && !/[0-9]{4,}/.test(candidate.code) ? `${candidate.code} ` : '';
  const masked = SECRETS.reduce((text, pattern) => text.replace(pattern, MASK), message);
  return `${code}${masked.length > CONSOLE_MAX ? `${masked.slice(0, CONSOLE_MAX)}…` : masked}`;
}

export function logDesktopFailure(scope: string, error: unknown): void {
  // eslint-disable-next-line no-console -- journal technique unique, voir le commentaire du fichier
  console.warn(`[desktop:${scope}] ${consoleLine(error)}`);
  if (journal) {
    journal.record(scope, error);
    return;
  }
  early.push([scope, error]);
  if (early.length > EARLY_MAX) early.shift();
}

/** Même journal pour les échecs hors intégration PC (écrans, dates, catalogues) : même implémentation, nom neutre. */
export const logFailure = logDesktopFailure;

/** Installe le journal de la fenêtre (une fois, au démarrage) et y verse les entrées notées avant. */
export function installLogJournal(next: LogJournal): void {
  journal = next;
  for (const [scope, error] of early.splice(0)) next.record(scope, error);
  announce?.(next);
}

/** Journal installé, dès qu'il existe (écran Logs, ligne « Logs » de Réglages). */
export function whenLogJournal(): Promise<LogJournal> {
  return ready;
}

/** Journal installé, ou null avant l'installation. */
export function currentLogJournal(): LogJournal | null {
  return journal;
}
