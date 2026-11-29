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
 * C-162 : la console ne reçoit jamais le message brut (chemin, valeur corporelle, jeton), seulement un code d'erreur de forme sûre (`error.code`, sinon premier mot du message ou du texte s'il a la forme d'un code, sinon `error.name`, sinon `unknown`). Le détail assaini va au journal persistant (`codeAndDetailOf`, chargé avec lui) ; ce petit contrôle reste ici
 * pour que `sanitize.ts` n'entre pas dans le bundle de départ.
 */
const SAFE_CODE = /^[A-Za-z][A-Za-z0-9._:-]{0,63}$/;
/** Forme d'un code porté par un message : minuscules, chiffres, tirets, points, deux-points ; jamais 4 chiffres de suite ni une suite hexadécimale. */
const MESSAGE_CODE = /^[a-z][a-z0-9._:-]{0,63}$/;
const isSafe = (value: string): boolean => !/[0-9]{4,}|[0-9a-f]{16,}/i.test(value);
function consoleCode(error: unknown): string {
  const candidate = typeof error === 'object' && error !== null ? (error as { code?: unknown; name?: unknown; message?: unknown }) : null;
  if (typeof candidate?.code === 'string') return SAFE_CODE.test(candidate.code) && isSafe(candidate.code) ? candidate.code : 'unknown';
  const text = (typeof error === 'string' ? error : typeof candidate?.message === 'string' ? candidate.message : '').trim();
  const first = text.split(/\s/, 1)[0] ?? '';
  if (MESSAGE_CODE.test(first) && isSafe(first)) return first;
  const name = typeof candidate?.name === 'string' ? candidate.name.toLowerCase() : '';
  return MESSAGE_CODE.test(name) && isSafe(name) ? name : 'unknown';
}

export function logDesktopFailure(scope: string, error: unknown): void {
  // eslint-disable-next-line no-console -- journal technique unique, voir le commentaire du fichier
  console.warn(`[desktop:${scope}] ${consoleCode(error)}`);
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
