import { tPlural } from '../../../i18n/plural';
import { isFailureSet, setKindChoiceOf, type SetKindChoice } from '../../../domain/training/failureSet';
import { tSession } from '../../../i18n/trainingSessionText';
import { Check, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { defaultEntry, draftEntryPatch, validateSetEntry, type LoadField, type SetEntry, type SetKind, type WorkoutSet, type WorkoutSource } from '../../../domain/training';
import { stepLoad } from '../../../domain/training/loadGrid';
import { isMiniSet, sidedEntry } from '../../../domain/training/setTechnique';
import { formatExerciseLoad, formatMeters, formatNumber, parseNumber, tTraining, type TrainingPlainKey } from '../../../i18n/trainingText';
import { Button, ConfirmDialog, Icon } from '../../../ui';
import { InfoTip } from '../../../ui/InfoTip';
import type { Held } from '../loadDisplay';
import { useKeyboardSelect } from './keyboardSelect';
import type { OutlierAsk } from './outlierCheck';
import type { SessionGestures } from './sessionGestures';

/**
 * Une série de la séance active (§ 13.2, I1-02 critères 2 et 5) : cible rappelée (plage de la routine, ou valeurs de la séance copiée),
 * saisie pré-remplie seulement par des valeurs explicites (jamais une cible inventée), validation en une interaction (bouton ou Entrée),
 * état écrit en toutes lettres (« À faire », « Validée ») et non par la couleur seule. Pavé numérique, police ≥ 16 px (pas de zoom iOS).
 */

interface Draft {
  readonly load: string;
  readonly reps: string;
  readonly duration: string;
  readonly rir: string;
  /** MOTEUR-0307 (BL-112) : distance (m) d'un exercice de distance. */
  readonly distance: string;
  /** MYO-0340 (D-1221) : répétitions (ou secondes) de chaque côté d'un exercice unilatéral. */
  readonly left: string;
  readonly right: string;
}

const text = (n: number | null): string => (n === null ? '' : formatNumber(n));
/**
 * AUDIT-0.34 (UI-1) : champs affichés, seuls comparés. Les autres gardent leur valeur de départ (`initialDraft` remplit aussi les côtés d'une série
 * ordinaire) : les comparer rendrait différentes deux saisies identiques à l'écran.
 */
const shownFields = (timed: boolean, distance: boolean, sides: boolean): readonly (keyof Draft)[] => ['load', 'rir', ...(sides ? (['left', 'right'] as const) : [timed ? 'duration' : distance ? 'distance' : 'reps'] as const)];
const sameText = (shown: readonly (keyof Draft)[], x: Draft, y: Draft): boolean => shown.every((k) => x[k] === y[k]);
/** Mêmes valeurs, quelle que soit l'écriture (« 47,5 », « 47.50 »). */
const sameNumbers = (shown: readonly (keyof Draft)[], x: Draft, y: Draft): boolean => shown.every((k) => x[k] === y[k] || (parseNumber(x[k]) !== null && parseNumber(x[k]) === parseNumber(y[k])));

function initialDraft(set: WorkoutSet, timed: boolean, distance = false): Draft {
  const entry = defaultEntry(set);
  const single = set.targetRepsMin !== null && set.targetRepsMin === set.targetRepsMax ? set.targetRepsMin : null;
  return {
    load: text(entry.loadKg),
    reps: timed || distance ? '' : text(entry.reps),
    // MOTEUR-0307 (BL-112) : exercice de distance, la plage de la routine est en mètres ; une cible unique pré-remplit la distance.
    distance: distance ? text(set.distanceM ?? set.reps ?? single) : '',
    // Exercice chronométré saisi en série de travail : la cible unique est une durée.
    duration: timed ? text(set.durationSec ?? entry.durationSec ?? single) : '',
    rir: text(entry.rir),
    // MYO-0340 (D-1221) : côtés enregistrés, sinon la cible unique (répétitions, ou secondes d'un exercice en durée) des deux côtés.
    left: text(set.sides?.left ?? (timed ? (set.durationSec ?? entry.durationSec ?? single) : entry.reps)),
    right: text(set.sides?.right ?? (timed ? (set.durationSec ?? entry.durationSec ?? single) : entry.reps)),
  };
}

/**
 * Rappel de la cible : « Dernière fois » pour une séance copiée (cible unique), sinon la plage de la routine. ERGO-02 (D-261) : charge de deux
 * haltères en « 2 × 26 kg » (`held` = 2).
 */
export function targetText(set: WorkoutSet, timed: boolean, source: WorkoutSource, held: Held = null, distance = false): string | null {
  const { targetRepsMin: min, targetRepsMax: max, targetLoadKg: load } = set;
  if (source === 'copy' && min !== null && min === max) {
    if (timed) return tTraining('sessionLastDuration', { n: min });
    if (distance) return load === null ? tTraining('sessionLastDistance', { n: formatMeters(min) }) : tTraining('sessionLastLoadDistance', { load: formatExerciseLoad(load, held), n: formatMeters(min) });
    return load === null ? tPlural(tTraining, min, 'sessionLastRepsOne', 'sessionLastReps', { reps: min }) : tTraining('sessionLastLoad', { load: formatExerciseLoad(load, held), reps: min });
  }
  if (min !== null && max !== null) {
    if (timed) return min === max ? tTraining('sessionTargetDuration', { n: min }) : tTraining('sessionTargetDurationRange', { min, max });
    if (distance) return min === max ? tTraining('sessionTargetDistance', { n: formatMeters(min) }) : tTraining('sessionTargetDistanceRange', { min: formatMeters(min), max: formatMeters(max) });
    return min === max ? tPlural(tTraining, min, 'sessionTargetRepsOne', 'sessionTargetReps') : tTraining('sessionTargetRange', { min, max });
  }
  return load === null ? null : tTraining('sessionTargetLoad', { load: formatExerciseLoad(load, held) });
}

function doneText(set: WorkoutSet, held: Held): string {
  // MYO-0340 (D-1221) : « G 10 · D 8 » ; une série d'avant (un seul chiffre) reste affichée telle quelle.
  const sides = set.sides ?? null;
  if (sides !== null) {
    const timed = set.durationSec !== null && set.reps === null;
    const values = { left: sides.left, right: sides.right };
    if (set.loadKg === null) return tSession(timed ? 'doneSidesDuration' : 'doneSides', values);
    return tSession(timed ? 'doneSidesLoadDuration' : 'doneSidesLoad', { load: formatExerciseLoad(set.loadKg, held), ...values });
  }
  const meters = set.distanceM ?? null;
  if (meters !== null && set.reps === null)
    return set.loadKg === null ? tTraining('sessionDoneDistance', { n: formatMeters(meters) }) : tTraining('sessionDoneLoadDistance', { load: formatExerciseLoad(set.loadKg, held), n: formatMeters(meters) });
  if (set.durationSec !== null && set.reps === null)
    return set.loadKg === null ? tTraining('sessionDoneDuration', { n: set.durationSec }) : tTraining('sessionDoneLoadDuration', { load: formatExerciseLoad(set.loadKg, held), n: set.durationSec });
  if (set.loadKg === null) return tPlural(tTraining, set.reps ?? 0, 'sessionDoneRepsOne', 'sessionDoneReps', { reps: set.reps ?? 0 });
  return tTraining('sessionDoneLoad', { load: formatExerciseLoad(set.loadKg, held), reps: set.reps ?? 0 });
}

export interface SetRowProps {
  readonly set: WorkoutSet;
  /** MAX-0340 (Q-230 B, D-1417) : consigne propre à cette série, sous sa cible, tant qu'elle est à faire ; absent : aucune. */
  readonly hint?: string | undefined;
  /** Rang parmi les séries hors échauffement de l'exercice (1, 2…). */
  readonly number: number;
  /** ERGO-01 : série en cours (première à faire de la séance), bloc central mis en avant et annoncé (`aria-current="step"`). */
  readonly current?: boolean;
  /** ERGO-01b P3 : charges disponibles de l'exercice avec le profil de matériel actif (cran du « − / + ») ; null : cran par défaut. */
  readonly loads?: readonly number[] | null;
  /** ERGO-02 (D-261) : haltères tenus (2 : « 2 × 26 kg », saisie « par haltère ») ; null : charge affichée telle quelle. */
  readonly held?: Held;
  /** SEANCE-0292 (C-071) : sens du champ de charge (`loadFieldOf`) ; absent : charge soulevée. */
  readonly loadField?: LoadField;
  readonly timed: boolean;
  /** MOTEUR-0307 (BL-112) : exercice de distance, champ « Distance (m) » à la place des répétitions. */
  readonly distance?: boolean;
  readonly source: WorkoutSource;
  readonly busy: boolean;
  /**
   * FIX-ABERR (C-005, § 11.5) : contrôle d'une charge aberrante AVANT l'écriture ; une question renvoyée suspend la validation jusqu'à
   * « Confirmer » (écrit) ou « Corriger » (rien d'écrit, focus sur la charge). Absent : aucun contrôle relatif.
   */
  readonly checkEntry?: (entry: SetEntry, kind: SetKind) => Promise<OutlierAsk | null>;
  readonly onValidate: (entry: SetEntry) => void;
  /**
   * SEANCE-0292 (C-078) : saisie en cours d'une série à faire, à garder en base (champs lisibles seulement) ; appelée à la sortie d'un champ et
   * une seconde après la dernière frappe. Absent : saisie en mémoire seulement.
   */
  readonly onDraft?: (patch: Partial<SetEntry>) => void;
  readonly onUnvalidate: () => void;
  /** SESS-01c : `failure` = série de travail à RIR 0 (`setKindPatch`). */
  readonly onKind: (kind: SetKindChoice) => void;
  readonly onRemove: () => void;
  /**
   * GEST-0303 (D-653) : gestes de la séance (bloc à la demande) ; null ou absent : aucun geste. Une série À FAIRE glissée vers la gauche
   * appelle `onSwipeRemove` avec la saisie pas encore gardée (null : rien à garder), pour qu'« Annuler » la rende intacte.
   */
  readonly gestures?: SessionGestures | null;
  readonly onSwipeRemove?: (patch: Partial<SetEntry> | null) => void;
  /**
   * PLATES-0330 (D-1024) : série en cours d'un exercice chargé en disques : la charge saisie se touche et ouvre le calculateur sur elle. Absent :
   * aucun accès depuis la série.
   */
  readonly onPlates?: ((kg: number) => void) | undefined;
  /** MYO-0340 (D-1221) : exercice unilatéral suivi par côté : deux champs « Gauche » et « Droite » à la place des répétitions (ou de la durée). */
  readonly sides?: boolean;
  /** MYO-0340 (D-1216) : rang de la mini-série dans son groupe (« Mini-série 2 ») ; absent ou null : série ordinaire ou activation. */
  readonly mini?: number | null;
  /** MYO-0340 (D-1216) : « + mini-série », sur la dernière ligne d'un groupe myo-reps ou rest-pause ; absent : aucun bouton. */
  readonly onAddMini?: (() => void) | undefined;
  /** Q-139 A (D-1313) : nombre de mini-séries de cette activation ; retirer la ligne ou changer son type le demande d'abord. */
  readonly minis?: number;
}

/** Texte de la question avant écriture (FIX-ABERR) : contrôle relatif, ou vraisemblance à la première séance (décision d'Ali du 20/11). */
function outlierText(outlier: OutlierAsk, held: Held): string {
  const load = formatExerciseLoad(outlier.loadKg, held);
  if (outlier.check === 'relative') {
    return tTraining(outlier.assisted ? 'sessionOutlierAskAssisted' : 'sessionOutlierAsk', { load, usual: formatExerciseLoad(outlier.usualKg, held), percent: outlier.percent });
  }
  const assisted = outlier.exerciseClass === 'assisted';
  if (outlier.multiple === null || outlier.bodyweightKg === null) {
    return tTraining(assisted ? 'sessionPlausibleAskAssistedUnknown' : 'sessionPlausibleAskUnknown', { load, cap: formatExerciseLoad(outlier.capKg, held) });
  }
  const body = formatExerciseLoad(outlier.bodyweightKg, null);
  if (assisted) return tTraining('sessionPlausibleAskAssisted', { load, body });
  return tTraining(outlier.perDumbbell ? 'sessionPlausibleAskDumbbell' : 'sessionPlausibleAsk', { load, body, multiple: formatNumber(outlier.multiple) });
}

const LOAD_LABEL: Readonly<Record<LoadField, TrainingPlainKey>> = { load: 'sessionLoad', ballast: 'sessionLoadBallast', assistance: 'sessionLoadAssistance' };

export function SetRow({ set, hint, number, current = false, loads = null, held = null, loadField = 'load', timed, distance = false, source, busy, checkEntry, onValidate, onDraft, onUnvalidate, onKind, onRemove, gestures = null, onSwipeRemove, onPlates, sides = false, mini = null, onAddMini, minis = 0 }: SetRowProps) {
  const shown = shownFields(timed, distance, sides);
  const sameDraft = (x: Draft, y: Draft): boolean => sameText(shown, x, y);
  const [draft, setDraft] = useState<Draft>(() => initialDraft(set, timed, distance));
  const [issue, setIssue] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ readonly entry: SetEntry; readonly outlier: OutlierAsk } | null>(null);
  const [checking, setChecking] = useState(false);
  const loadRef = useRef<HTMLInputElement>(null);
  const rowRef = useRef<HTMLLIElement>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  // C-068 : validée au clavier, la ligne perd ses champs ; le focus passe à la série suivante à faire (sinon à la ligne), jamais à body.
  const refocus = useRef(false);
  useEffect(() => {
    if (!set.done || !refocus.current) return;
    refocus.current = false;
    const row = rowRef.current;
    const after = [...document.querySelectorAll<HTMLElement>('.ct-session__set:not(.ct-session__set--done) .ct-session__input')].find((input) => row !== null && (row.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
    (after ?? row)?.focus();
  }, [set.done]);
  // I2-01 : une proposition acceptée écrit charge et répétitions dans une série à faire ; la saisie repart des valeurs enregistrées (la ligne
  // n'est pas remontée : le focus reste où il est), SAUF si Ali a déjà tapé quelque chose dans cette ligne : sa saisie l'emporte toujours.
  const stored = [set.loadKg, set.reps, set.durationSec, set.rir, set.distanceM ?? null, set.sides?.left ?? null, set.sides?.right ?? null].map(String).join('|');
  const [synced, setSynced] = useState<{ readonly key: string; readonly draft: Draft }>(() => ({ key: stored, draft: draft }));
  // AUDIT-0.34 (UI-1) : saisies gardées en base depuis cette lecture, dans l'ordre ; vide : la base contient encore les valeurs lues.
  const [keptAll, setKeptAll] = useState<readonly Draft[]>([]);
  const kept = keptAll.at(-1) ?? null;
  if (synced.key !== stored) {
    const next = initialDraft(set, timed, distance);
    setSynced({ key: stored, draft: next });
    setKeptAll([]);
    // Relecture partie avant la dernière écriture : elle rapporte une saisie déjà remplacée, jamais remise à l'écran.
    const outdated = keptAll.slice(0, -1).some((d) => sameNumbers(shown, d, next));
    // Une charge remise à sa valeur d'origine après une écriture est une saisie : elle l'emporte sur la valeur annulée relue en base.
    if (!set.done && sameDraft(draft, synced.draft) && !outdated && (kept === null || sameDraft(kept, draft))) setDraft(next);
  }
  // SEANCE-0292 (C-078) : la saisie d'une série à faire est gardée en base (sortie d'un champ, ou une seconde après la dernière frappe).
  // Le rang de lecture (`key`) évite de prendre une saisie gardée avant une relecture pour l'état actuel de la base (UI-1).
  const savedDraft = useRef<{ readonly key: string; readonly draft: Draft }>({ key: stored, draft });
  /** Saisie pas encore gardée en base (champs lisibles seulement), marquée gardée ; null : rien à garder. */
  const takeDraft = (): Partial<SetEntry> | null => {
    if (set.done || (savedDraft.current.key === stored && sameDraft(draft, savedDraft.current.draft)) || sameDraft(draft, kept ?? synced.draft)) return null;
    savedDraft.current = { key: stored, draft };
    setKeptAll((all) => [...all, draft]);
    const read = (t: string): number | null | undefined => (t.trim() === '' ? null : (parseNumber(t) ?? undefined));
    // MYO-0340 (D-1221) : côtés gardés ensemble, avec le plus faible en répétitions (ou en durée), seulement quand les deux sont lisibles.
    const left = read(draft.left);
    const right = read(draft.right);
    const sideValues = sides && typeof left === 'number' && typeof right === 'number' ? sidedEntry({ reps: null, loadKg: null, durationSec: null, rir: null }, { left, right }, timed) : null;
    const patch = draftEntryPatch(
      sides
        ? { loadKg: read(draft.load), rir: read(draft.rir), ...(sideValues === null ? {} : timed ? { durationSec: sideValues.durationSec } : { reps: sideValues.reps }) }
        : timed
          ? { loadKg: read(draft.load), durationSec: read(draft.duration), rir: read(draft.rir) }
          : distance
            ? { loadKg: read(draft.load), distanceM: read(draft.distance), rir: read(draft.rir) }
            : { loadKg: read(draft.load), reps: read(draft.reps), rir: read(draft.rir) },
    );
    const withSides = sideValues !== null && (timed ? patch.durationSec : patch.reps) !== undefined ? { ...patch, sides: sideValues.sides ?? null } : patch;
    return Object.keys(withSides).length > 0 ? withSides : null;
  };
  const flushDraft = (): void => {
    if (onDraft === undefined) return;
    const patch = takeDraft();
    if (patch !== null) onDraft(patch);
  };
  const flushRef = useRef(flushDraft);
  // GEST-0303 : état lu par le geste au moment de l'appui et du relâchement (jamais une valeur figée à l'installation des écouteurs).
  const swipeRef = useRef({ enabled: false, run: (): void => undefined });
  useEffect(() => {
    flushRef.current = flushDraft;
    swipeRef.current = {
      enabled: onSwipeRemove !== undefined && !busy && !set.done && !checking && ask === null && !confirmRemove,
      // Q-139 A (D-1313) : une activation qui a des mini-séries passe par la confirmation (l'annulation ne rendrait pas ses mini-séries).
      run: () => (minis > 0 ? setConfirmRemove(true) : onSwipeRemove?.(takeDraft())),
    };
  });
  useEffect(() => {
    const row = rowRef.current;
    if (gestures === null || row === null) return undefined;
    return gestures.attachSwipeToDelete(row, { enabled: () => swipeRef.current.enabled, onSwipe: () => swipeRef.current.run() });
  }, [gestures]);
  useEffect(() => {
    if (onDraft === undefined || set.done) return;
    const id = setTimeout(() => flushRef.current(), 1000);
    return () => clearTimeout(id);
  }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps -- relance du délai à chaque frappe seulement
  // Relecture B : la ligne démontée (exercice changé, écran quitté) avant la seconde de délai enregistre la saisie au lieu de la perdre.
  useEffect(() => () => flushRef.current(), []);
  // SEANCE-0292 (C-080) : type de série parcouru au clavier écrit une fois (Entrée ou sortie du champ), pas à chaque flèche.
  // Q-139 A (D-1313) : type choisi pour une activation qui a des mini-séries : gardé en attente de la confirmation.
  const [pendingKind, setPendingKind] = useState<SetKindChoice | null>(null);
  const kindSelect = useKeyboardSelect(setKindChoiceOf(set), (next) => (minis > 0 && next !== setKindChoiceOf(set) ? setPendingKind(next as SetKindChoice) : onKind(next as SetKindChoice)));
  const warmup = set.setKind === 'warmup';
  const isMini = isMiniSet(set);
  const target = targetText(set, timed, source, held, distance);
  const label = warmup ? tTraining('sessionWarmupSet') : isMini ? tSession('miniSet', { n: mini ?? 1 }) : tTraining('sessionSet', { n: number });

  async function validate(): Promise<void> {
    if (checking) return;
    const fields = sides ? [draft.load, draft.left, draft.right, draft.rir] : timed ? [draft.load, draft.duration, draft.rir] : distance ? [draft.load, draft.distance, draft.rir] : [draft.load, draft.reps, draft.rir];
    if (fields.some((f) => f.trim() !== '' && parseNumber(f) === null)) {
      setIssue(tTraining('sessionErrorValues'));
      return;
    }
    const left = sides ? parseNumber(draft.left) : null;
    const right = sides ? parseNumber(draft.right) : null;
    if (sides && (left === null || right === null)) {
      setIssue(tSession(timed ? 'errorSidesDuration' : 'errorSides'));
      return;
    }
    const plain: SetEntry = {
      reps: timed || distance || sides ? null : parseNumber(draft.reps),
      loadKg: parseNumber(draft.load),
      durationSec: timed && !sides ? parseNumber(draft.duration) : null,
      rir: parseNumber(draft.rir),
      ...(distance ? { distanceM: parseNumber(draft.distance) } : {}),
    };
    // MYO-0340 (D-1222) : le côté le plus faible devient les répétitions (ou la durée) de la série.
    const entry: SetEntry = sides && left !== null && right !== null ? sidedEntry(plain, { left, right }, timed) : plain;
    const kind = timed ? 'timed' : set.setKind;
    const issues = validateSetEntry(entry, kind);
    if (distance && (entry.distanceM ?? null) === null) {
      setIssue(tTraining('sessionErrorDistance'));
      return;
    }
    if (issues.length > 0) {
      setIssue(tTraining(issues.includes('empty') ? 'sessionErrorEmpty' : issues.length === 1 && issues[0] === 'duration' && entry.durationSec === null ? 'sessionErrorDuration' : 'sessionErrorValues'));
      return;
    }
    setIssue(null);
    // Contrôle relatif lu sur les répétitions (1RM) : sans objet pour une distance.
    if (checkEntry !== undefined && kind === 'work' && !distance) {
      setChecking(true);
      // Contrôle impossible (bloc à la demande non chargé) : la saisie n'est jamais bloquée, bornes absolues seules.
      const outlier = await checkEntry(entry, kind)
        .catch(() => null)
        .finally(() => setChecking(false));
      if (outlier !== null) {
        setAsk({ entry, outlier });
        return;
      }
    }
    refocus.current = rowRef.current?.contains(document.activeElement) ?? false;
    onValidate(entry);
  }

  function confirmAsk(): void {
    if (ask === null) return;
    setAsk(null);
    refocus.current = rowRef.current?.contains(document.activeElement) ?? false;
    onValidate(ask.entry);
  }
  function correctAsk(): void {
    setAsk(null);
    loadRef.current?.focus();
  }

  const onKey = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!busy) void validate();
    }
  };
  /** ERGO-01b P3 : un tap = un cran (charge) ou une répétition ; la saisie au clavier reste possible. */
  function step(key: 'load' | 'reps', dir: 1 | -1): void {
    setDraft((now) => {
      const value = parseNumber(now[key]);
      const next = key === 'load' ? stepLoad(value, loads, dir) : value === null ? (dir === 1 ? 1 : null) : Math.max(0, value + dir);
      return next === null ? now : { ...now, [key]: formatNumber(next) };
    });
  }
  const stepper = (key: 'load' | 'reps', down: TrainingPlainKey, up: TrainingPlainKey) => (
    <div className="ct-session__stepper">
      <button type="button" className="ct-session__step" aria-label={tTraining(down)} disabled={busy} onClick={() => step(key, -1)}>
        {tTraining('sessionStepMinus')}
      </button>
      <button type="button" className="ct-session__step" aria-label={tTraining(up)} disabled={busy} onClick={() => step(key, 1)}>
        {tTraining('sessionStepPlus')}
      </button>
    </div>
  );
  const steps = current && !timed;
  const draftKg = current && onPlates !== undefined ? parseNumber(draft.load) : null;
  const platesKg = draftKg !== null && draftKg > 0 ? draftKg : null;
  // ERGO-02 (D-261) : deux haltères, le libellé « 2 × 26 kg » suit la saisie et le « − / + » ; la valeur saisie reste celle d'un haltère.
  const pairLoad = held === 2 ? parseNumber(draft.load) : null;
  const field = (key: keyof Draft, labelKey: TrainingPlainKey, mode: 'decimal' | 'numeric', ref?: RefObject<HTMLInputElement>, describedBy?: string) => (
    <label className="ct-session__field">
      <span className="ct-training__label">{tTraining(labelKey)}</span>
      <input
        ref={ref}
        className="ct-session__input"
        inputMode={mode}
        enterKeyHint="done"
        autoComplete="off"
        aria-describedby={describedBy}
        value={draft[key]}
        onChange={(e) => {
          setAsk(null);
          setDraft((now) => ({ ...now, [key]: e.target.value }));
        }}
        onKeyDown={onKey}
        onBlur={flushDraft}
      />
    </label>
  );

  /** MYO-0340 (D-1221) : champ d'un côté (répétitions, ou secondes d'un exercice en durée). */
  const sideField = (key: 'left' | 'right', labelKey: 'sideLeft' | 'sideRight' | 'sideLeftSec' | 'sideRightSec') => (
    <label className="ct-session__field">
      <span className="ct-training__label">{tSession(labelKey)}</span>
      <input
        className="ct-session__input"
        inputMode="numeric"
        enterKeyHint="done"
        autoComplete="off"
        value={draft[key]}
        onChange={(e) => {
          setAsk(null);
          setDraft((now) => ({ ...now, [key]: e.target.value }));
        }}
        onKeyDown={onKey}
        onBlur={flushDraft}
      />
    </label>
  );

  return (
    <li
      ref={rowRef}
      tabIndex={-1}
      className={set.done ? 'ct-session__set ct-session__set--done' : current ? 'ct-session__set ct-session__set--current' : 'ct-session__set'}
      role="group"
      aria-label={label}
      aria-current={current ? 'step' : undefined}
    >
      {current ? <span className="ct-session__current">{tTraining('sessionCurrentSet')}</span> : null}
      <div className="ct-session__set-head">
        <span className="ct-session__set-mark ct-session__num" aria-hidden="true">
          {warmup ? tTraining('sessionWarmupMark') : isMini ? tSession('miniMark') : number}
        </span>
        <span className="ct-session__set-target">{isMini ? label : (target ?? '')}</span>
        <span className={set.done ? 'ct-session__state ct-session__state--done' : 'ct-session__state'}>
          {set.done ? <Icon icon={Check} size="sm" /> : null}
          {tTraining(set.done ? 'sessionDone' : 'sessionTodo')}
        </span>
      </div>
      {hint !== undefined && !set.done ? <p className="ct-session__muted">{hint}</p> : null}
      {set.done ? (
        <div className="ct-session__set-body">
          <span className="ct-session__done-value ct-session__num">{doneText(set, held)}</span>
          {isFailureSet(set) ? <span className="ct-session__muted">{tSession('failureDone')}</span> : set.rir !== null ? <span className="ct-session__muted">{tTraining('sessionDoneRir', { n: set.rir })}</span> : null}
          <button type="button" className="ct-training__link" disabled={busy} onClick={onUnvalidate}>
            {tTraining('sessionUnvalidate')}
          </button>
        </div>
      ) : (
        <>
          <div className="ct-session__fields">
            {field('load', held === 2 ? 'sessionLoadPerDumbbell' : LOAD_LABEL[loadField], 'decimal', loadRef)}
            {/* SEANCE-0323 : aide du lest derrière ⓘ. */}
            {loadField === 'ballast' && held !== 2 ? <InfoTip subject={tTraining(LOAD_LABEL[loadField])} text={tTraining('sessionLoadBallastHint')} /> : null}
            {pairLoad === null ? null : (
              <output className="ct-session__pair ct-session__num" aria-live="polite">
                {formatExerciseLoad(pairLoad, 2)}
              </output>
            )}
            {steps ? stepper('load', 'sessionLoadDown', 'sessionLoadUp') : null}
            {sides ? (
              <>
                {sideField('left', timed ? 'sideLeftSec' : 'sideLeft')}
                {sideField('right', timed ? 'sideRightSec' : 'sideRight')}
              </>
            ) : timed ? (
              field('duration', 'sessionDuration', 'numeric')
            ) : distance ? (
              field('distance', 'sessionDistance', 'decimal')
            ) : (
              field('reps', 'sessionReps', 'numeric')
            )}
            {steps && !distance && !sides ? stepper('reps', 'sessionRepsDown', 'sessionRepsUp') : null}
            {field('rir', 'sessionRir', 'numeric')}
          </div>
          {platesKg !== null && onPlates !== undefined ? (
            <button type="button" className="ct-training__link ct-session__num" onClick={() => onPlates(platesKg)}>
              {tSession('platesFromLoad', { load: formatNumber(platesKg) })}
            </button>
          ) : null}
          <div className="ct-session__set-actions">
            {/* MYO-0340 (D-1216) : une mini-série suit son activation, sans sélecteur de type. */}
            {isMini ? null : (
              <label className="ct-session__field ct-session__field--kind">
                <span className="ct-training__label">{tTraining('sessionSetKind')}</span>
                <select className="ct-session__input" value={kindSelect.value} disabled={busy} onKeyDown={kindSelect.onKeyDown} onChange={kindSelect.onChange} onBlur={kindSelect.onBlur}>
                  <option value={timed && set.setKind === 'timed' ? 'timed' : 'work'}>{tTraining(timed && set.setKind === 'timed' ? 'kindTimed' : 'kindWork')}</option>
                  {!timed && <option value="failure">{tSession('kindFailure')}</option>}
                  <option value="warmup">{tTraining('kindWarmup')}</option>
                  <option value="drop">{tTraining('kindDrop')}</option>
                  <option value="partial">{tTraining('kindPartial')}</option>
                  {!timed && !distance && <option value="myo">{tSession('kindMyo')}</option>}
                  {!timed && !distance && <option value="rest_pause">{tSession('kindRestPause')}</option>}
                </select>
              </label>
            )}
            <button type="button" className="ct-training__icon-button" aria-label={tTraining('sessionRemoveSet')} disabled={busy} onClick={() => (sameDraft(draft, synced.draft) && minis === 0 ? onRemove() : setConfirmRemove(true))}>
              <Icon icon={X} size="md" />
            </button>
            <button type="button" className="ct-session__validate" disabled={busy || checking || ask !== null} onClick={() => void validate()}>
              {tTraining('sessionValidate')}
            </button>
          </div>
          {/* SEANCE-0323 : l'explication des types de série n'apparaît qu'une fois, dans l'ⓘ « Type de série » de l'exercice. */}
          {issue && (
            <p className="ct-training__error" role="alert">
              {issue}
            </p>
          )}
          {ask && (
            <div className="ct-session__outlier">
              <p className="ct-training__error ct-session__num" role="alert">
                {outlierText(ask.outlier, held)}
              </p>
              <div className="ct-training__actions">
                <Button variant="primary" disabled={busy} onClick={confirmAsk}>
                  {tTraining('sessionOutlierConfirm')}
                </Button>
                <Button variant="secondary" disabled={busy} onClick={correctAsk}>
                  {tTraining('sessionOutlierCorrect')}
                </Button>
              </div>
            </div>
          )}
        </>
      )}
      {onAddMini === undefined ? null : (
        <button type="button" className="ct-training__link" disabled={busy} onClick={onAddMini}>
          {tSession('addMini')}
        </button>
      )}
      {pendingKind !== null && (
        <ConfirmDialog
          title={tSession('miniDropKindTitle')}
          description={tPlural(tSession, minis, 'miniDropKindOne', 'miniDropKind')}
          confirmLabel={tSession('miniDropKindConfirm')}
          onCancel={() => setPendingKind(null)}
          onConfirm={() => {
            const next = pendingKind;
            setPendingKind(null);
            onKind(next);
          }}
        />
      )}
      {confirmRemove && (
        <ConfirmDialog
          title={tTraining('sessionRemoveSetTitle')}
          description={minis > 0 ? tPlural(tSession, minis, 'miniDropRemoveOne', 'miniDropRemove') : tTraining('sessionRemoveSetHint')}
          confirmLabel={tTraining('sessionRemoveConfirm')}
          onCancel={() => setConfirmRemove(false)}
          onConfirm={() => {
            setConfirmRemove(false);
            onRemove();
          }}
        />
      )}
    </li>
  );
}
