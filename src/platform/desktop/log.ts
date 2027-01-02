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
 * C-162 (§ 22 b, D-863) : la console est récupérée dans les artefacts de la CI ; elle ne montre que des CODES DÉCLARÉS. `CONSOLE_CODES` est la liste
 * fermée des mots que les appelants écrivent dans leurs messages (relevé par `scripts/cleanup/consoleCodes.mjs`, vérifié par `logConsole.test.ts` :
 * un mot nouveau d'un appelant s'ajoute ici, jamais un mot de donnée). Dans le message, un mot (lettres, chiffres, liaisons `.` et `-`) n'est gardé
 * que s'il est déclaré ou si c'est un nom de classe d'erreur (`Error`, `DbError`) ; un entier de 1 à 3 chiffres ou une version x.y.z n'est gardé
 * que juste après un mot déclaré (ou un nombre gardé) ; tout le reste devient `[masqué]`. Le détail assaini va au journal persistant ;
 * `sanitize.ts` n'entre pas dans le bundle de départ.
 */
export const CONSOLE_CODES = [
  'action-trouble-clear-failed', 'action-trouble-read-failed', 'anciennes', 'app', 'app-downgraded', 'app-updated', 'app-version-unreadable', 'au',
  'autostart-read', 'autostart-set', 'backup', 'backup-daily', 'backup-label-device', 'backup-label-epoch', 'backup-list', 'backup-now',
  'backup-restart', 'backup-restore', 'banner-failed', 'base', 'capture', 'carry-banner-failed', 'carry-report-failure-seen-failed',
  'carry-report-seen-failed', 'champs', 'chargement', 'checkin-read-failed', 'code', 'connexion', 'data-reset', 'data-reset-reload', 'data-reset-sync', 'db',
  'dedup-failures-unreadable', 'des', 'disable-failed', 'démarrage', 'effacée', 'elle', 'erreur', 'error', 'event', 'exclusions-legacy-kept',
  'forget-failed', 'garde', 'haptics', 'health-body-import', 'healthkit', 'healthkit-authorization-failed', 'impossible', 'inconnu', 'inconnus',
  'injuries', 'injuries-legacy-kept', 'invalidée', 'inventaire', 'io', 'join-failed', 'k', 'launch-version-unreadable', 'launch-version-unwritable',
  'lean-mass-read-failed', 'le', 'ligne', 'load-failed', 'logs', 'max-effort-exercises-unreadable', 'message', 'migration', 'name', 'non', 'notifications', 'nutrition', 'nutrition-reload-failed', 'ok',
  'older-inventory-unbased', 'onboarding-complete', 'onboarding-content', 'onboarding-draft', 'onboarding-finish', 'onboarding-health',
  'onboarding-launch', 'onboarding-load', 'open-release', 'outlier-check-failed', 'ouverture', 'own-delete-failed', 'photo-shield-failed',
  'photo-shield-release-failed', 'pour', 'pre-migration-list-unreadable', 'profile-unreadable', 'progression-decision-unreadable', 'quitting', 'read-failed',
  'reason', 'recovery', 'recovery-import', 'recovery-import-run-failed', 'recovery-notifications', 'recovery-set-aside-rejected', 'reload-failed', 'reminders-replan-failed',
  'reminders-toggle-failed', 'remote-reload-failed', 'request-permission-failed', 'reste', 'restore-done', 'restore-failed', 'restore-marker-failed',
  'restore-marker-retry-failed', 'restore-memo-unwritable', 'rollback-failed', 'routine-days-read-failed', 'rows', 'réintégration',
  'schedule-failed', 'schema-newer', 'screen-load', 'screen-preload', 'security', 'setting-unreadable', 'setting-write-failed',
  'settings-open-failed', 'settings-unavailable', 'shortcut-import-failed', 'shown', 'signing', 'signing-alert-failed', 'signing-cancel-failed',
  'signing-pass-failed', 'signing-status-unreadable', 'signing-status-write-failed', 'signing-step-failed', 'startup', 'state-unreadable', 'step',
  'steps-read-failed', 'suivant', 'supplements', 'sync', 'sync-paired', 'timezone', 'today-checkin', 'today-nutrition-details', 'today-read-failed', 'today-records', 'today-side', 'training', 'tray-labels',
  'tray-sync', 'trouble-read-failed', 'trouvée', 'une', 'unknown', 'update-restore-failed', 'update-restore-restart-failed', 'updater-check', 'updater-install',
  'updater-last-check', 'updater-restore', 'v', 'window-title', 'écritures',
] as const;
export type ConsoleCode = (typeof CONSOLE_CODES)[number];
/**
 * Codes porteurs de compteur (relecture SHELL-0311) : seuls ces codes (mot suivi d'interpolations chez les appelants, ou clé d'objet JSON) ouvrent
 * la porte à un nombre, au plus `arité` nombres, séparés par une seule espace (ou `":` pour une clé JSON), sans chaînage. Un mot de liaison, un
 * autre code ou un nom d'erreur ne l'ouvre jamais. Relevé par `scripts/cleanup/consoleCodes.mjs --write`.
 */
export const CONSOLE_COUNTED: Readonly<Record<string, number>> = {
  'app-downgraded': 2, 'app-updated': 2, 'carry-banner-failed': 1, 'dedup-failures-unreadable': 1, 'migration': 1, 'older-inventory-unbased': 1,
  'recovery-set-aside-rejected': 1, 'restore-failed': 1, 'restore-marker-failed': 1, 'restore-marker-retry-failed': 1, 'rows': 1, 'schema-newer': 2,
  'step': 1, 'update-restore-failed': 1, 'update-restore-restart-failed': 1,
};
const DECLARED: ReadonlySet<string> = new Set<string>(CONSOLE_CODES);
const NUMBER_SEPARATORS: readonly string[] = [' ', ' ? ', '":'];
const MASK = '[masqué]';
const CONSOLE_MAX = 200;
const WORD = /[\p{L}\p{N}_]+(?:[.-][\p{L}\p{N}_]+)*/gu;
const COUNTER = /^\d{1,3}$|^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const ERROR_NAME = /^(?:Error|[A-Z][A-Za-z]{0,40}Error)$/;
/** Un compteur suivi de « , », « . » ou « : » puis d'un chiffre est une valeur (82,5 ; 12:30) : masqué en entier. */
const FRACTION_AFTER = /^[.,:]\d/;

function consoleLine(error: unknown): string {
  const candidate = typeof error === 'object' && error !== null ? (error as { code?: unknown; message?: unknown }) : null;
  const message = error instanceof Error ? error.message : typeof candidate?.message === 'string' ? candidate.message : String(error);
  const code = typeof candidate?.code === 'string' && DECLARED.has(candidate.code) ? `${candidate.code} ` : '';
  let remaining = 0;
  let previousEnd = -1;
  const masked = message.replace(WORD, (word, offset: number) => {
    let out = MASK;
    if (DECLARED.has(word) || ERROR_NAME.test(word)) {
      out = word;
      remaining = DECLARED.has(word) ? (CONSOLE_COUNTED[word] ?? 0) : 0;
    } else if (remaining > 0 && COUNTER.test(word) && NUMBER_SEPARATORS.includes(message.slice(previousEnd, offset)) && !FRACTION_AFTER.test(message.slice(offset + word.length))) {
      out = word;
      remaining -= 1;
    } else {
      remaining = 0;
    }
    previousEnd = offset + word.length;
    return out;
  });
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
