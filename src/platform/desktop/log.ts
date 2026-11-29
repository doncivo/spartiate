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
 * C-162 (§ 22) : la console est récupérée dans les artefacts de la CI, elle est donc en LISTE BLANCHE. Chaque mot du message (suite de lettres, chiffres et
 * liaisons `. , : / + = @ -`) n'est gardé que s'il est : un mot de forme code (minuscules, chiffres, `._:-`, 64 signes au plus, sans 4 chiffres de suite ni
 * suite hexadécimale de 16), un entier de 1 à 3 chiffres (compteur, numéro de migration), une version x.y.z, ou un nom d'erreur (`Error`, `DbError`).
 * Tout le reste (nombre à virgule, date, nom saisi, UUID, code-barres, clé, chemin, adresse) devient `[masqué]`. Longueur bornée. Le détail assaini va
 * au journal persistant (`codeAndDetailOf`, chargé avec lui) ; `sanitize.ts` (15 Ko) n'entre pas dans le bundle de départ.
 */
const MASK = '[masqué]';
const CONSOLE_MAX = 200;
const SAFE_CODE = /^[A-Za-z][A-Za-z0-9._:-]{0,63}$/;
const WORD = /[\p{L}\p{N}_]+(?:[.,:/+=@-][\p{L}\p{N}_]+)*/gu;
const CODE_WORD = /^[a-z][a-z0-9._:-]{0,63}$/;
const COUNTER = /^\d{1,3}$/;
const SEMVER = /^\d{1,3}\.\d{1,3}\.\d{1,3}(?:-[a-z0-9.]+)?$/;
const ERROR_NAME = /^(?:Error|[A-Z][A-Za-z]{0,40}Error)$/;
function keepWord(word: string): boolean {
  if (COUNTER.test(word) || SEMVER.test(word) || ERROR_NAME.test(word)) return true;
  return CODE_WORD.test(word) && !/[0-9]{4,}|[0-9a-f]{16,}/.test(word);
}
function consoleLine(error: unknown): string {
  const candidate = typeof error === 'object' && error !== null ? (error as { code?: unknown; message?: unknown }) : null;
  const message = error instanceof Error ? error.message : typeof candidate?.message === 'string' ? candidate.message : String(error);
  const code = typeof candidate?.code === 'string' && SAFE_CODE.test(candidate.code) && !/[0-9]{4,}/.test(candidate.code) ? `${candidate.code} ` : '';
  const masked = message.replace(WORD, (word) => (keepWord(word) ? word : MASK));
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
