import { tPlural } from '../../../i18n/plural';
import { Check } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { SET_KINDS, correctionIssues, entryOf, validateSetBounds, validateSetEntry, type ExerciseMetric, type LoadField, type SetEntry, type SetKind, type WorkoutSet } from '../../../domain/training';
import type { SetCorrection } from '../../../db/repositories/workoutRepository';
import { formatExerciseLoad, formatMeters, formatNumber, orNone, parseNumber, tTraining, type TrainingPlainKey } from '../../../i18n/trainingText';
import { Icon } from '../../../ui';
import type { Held } from '../loadDisplay';
import { NONE } from '../../../i18n/units';
import { isMiniSet, isTechniqueLead, sidedEntry } from '../../../domain/training/setTechnique';
import { tSession } from '../../../i18n/trainingSessionText';

/**
 * Une série d'une séance close dans le journal (I1-03) : type, valeurs, RIR et état écrits en toutes lettres (« Validée », « Non validée »,
 * « corrigée » : jamais la couleur seule). « Corriger » ouvre la saisie de la charge, des répétitions (ou de la durée, ou de la distance :
 * MOTEUR-0311, Q-56 A), du RIR et du type ;
 * la saisie suit les règles du domaine avant tout envoi au repository. Champs à 17 px (pas de zoom iOS), Entrée enregistre, Échap annule.
 */

const KIND_TEXT: Record<SetKind, TrainingPlainKey> = {
  work: 'kindWork',
  warmup: 'kindWarmup',
  drop: 'kindDrop',
  partial: 'kindPartial',
  timed: 'kindTimed',
};

interface Draft {
  readonly kind: SetKind;
  readonly load: string;
  readonly reps: string;
  readonly duration: string;
  readonly rir: string;
  /** MOTEUR-0311 (BL-112) : distance (m) d'un exercice de distance, au format de saisie (1200, sans séparateur de milliers). */
  readonly distance: string;
  /** MYO-0340 (D-1221) : côtés d'une série gauche/droite. */
  readonly left: string;
  readonly right: string;
}

const text = (n: number | null): string => (n === null ? '' : formatNumber(n));

/** ERGO-02 (D-261) : charge de deux haltères en « 2 × 26 kg » (`held` = 2) ; la valeur stockée reste celle d'un haltère. */
export function valueText(set: WorkoutSet, held: Held = null): string {
  const { loadKg, reps, durationSec } = set;
  // MYO-0340 (D-1221) : « 20 kg × G 10 · D 8 », comme en séance.
  const sides = set.sides ?? null;
  if (sides !== null) {
    const timed = reps === null && durationSec !== null;
    const values = { left: sides.left, right: sides.right };
    if (loadKg === null) return tSession(timed ? 'doneSidesDuration' : 'doneSides', values);
    return tSession(timed ? 'doneSidesLoadDuration' : 'doneSidesLoad', { load: formatExerciseLoad(loadKg, held), ...values });
  }
  if (reps === null && durationSec !== null)
    return loadKg === null ? tTraining('sessionDoneDuration', { n: durationSec }) : tTraining('sessionDoneLoadDuration', { load: formatExerciseLoad(loadKg, held), n: durationSec });
  // MOTEUR-0307 (BL-112) : série d'un exercice de distance, « 24 kg · 20 m ».
  const meters = set.distanceM ?? null;
  if (reps === null && meters !== null)
    return loadKg === null ? tTraining('sessionDoneDistance', { n: formatMeters(meters) }) : tTraining('sessionDoneLoadDistance', { load: formatExerciseLoad(loadKg, held), n: formatMeters(meters) });
  if (reps === null) return loadKg === null ? NONE : formatExerciseLoad(loadKg, held);
  return loadKg === null ? tPlural(tTraining, reps, 'sessionDoneRepsOne', 'sessionDoneReps', { reps }) : tTraining('sessionDoneLoad', { load: formatExerciseLoad(loadKg, held), reps });
}

/**
 * SEANCE-0299 (BL-176, D-659, Q-13 B) : étiquette d'une série corrigée, avec les valeurs d'avant la dernière correction
 * (`correctedFrom`) qui diffèrent : « corrigée : 80 → 82,5 kg ; 8 → 10 répétitions ». Aucune valeur connue ou différente : « corrigée ».
 */
export function correctionText(set: WorkoutSet, held: Held = null): string {
  const from = set.correctedFrom ?? null;
  if (from === null) return tTraining('historyCorrected');
  const value = (n: number | null): string => (n === null ? NONE : formatNumber(n));
  const changes: string[] = [];
  const pair = (a: number | null, b: number | null): { from: string; to: string } | null => (a === b ? null : { from: value(a), to: value(b) });
  const load = pair(from.loadKg, set.loadKg);
  const loadSide = (kg: number | null): string => (kg === null ? NONE : formatExerciseLoad(kg, held));
  if (load !== null)
    changes.push(
      from.loadKg !== null && set.loadKg !== null
        ? tTraining(held === 2 ? 'historyCorrectedLoadPair' : 'historyCorrectedLoad', load)
        : tTraining('historyCorrectedValues', { from: loadSide(from.loadKg), to: loadSide(set.loadKg) }),
    );
  const reps = pair(from.reps, set.reps);
  if (reps !== null) changes.push(tTraining(set.reps === 1 ? 'historyCorrectedRepsOne' : 'historyCorrectedReps', reps));
  const duration = pair(from.durationSec, set.durationSec);
  if (duration !== null) changes.push(tTraining('historyCorrectedDuration', duration));
  // MOTEUR-0311 : distance d'avant gardée seulement si la série en avait une (texte plus ancien : aucune).
  const distance = from.distanceM === undefined ? null : pair(from.distanceM, set.distanceM ?? null);
  if (distance !== null) changes.push(tTraining('historyCorrectedDistance', { from: orNone(from.distanceM, formatMeters), to: orNone(set.distanceM, formatMeters) }));
  const rir = pair(from.rir, set.rir);
  if (rir !== null) changes.push(tTraining('historyCorrectedRir', rir));
  return changes.length === 0 ? tTraining('historyCorrected') : tTraining('historyCorrectedFrom', { changes: changes.join(tTraining('historyCorrectedJoin')) });
}

export interface HistorySetRowProps {
  readonly set: WorkoutSet;
  /** Rang parmi les séries hors échauffement de l'exercice. */
  readonly number: number;
  /** Exercice mesuré en durée (bibliothèque) : la saisie porte sur la durée. */
  readonly timedExercise: boolean;
  /** ERGO-02 (D-261) : haltères tenus (2 : « 2 × 26 kg », correction « par haltère ») ; null : charge affichée telle quelle. */
  readonly held?: Held;
  /** SEANCE-0292 (C-071) : sens du champ de charge (`loadFieldOf`) ; absent : charge soulevée. */
  readonly loadField?: LoadField;
  /** SEANCE-0292 (C-072) : métrique de l'exercice (bibliothèque) ; à charge, la correction ne vide pas la charge. Absent : aucune règle. */
  readonly metric?: ExerciseMetric;
  readonly busy: boolean;
  readonly onCorrect: (patch: SetCorrection) => Promise<boolean>;
}

const LOAD_LABEL: Readonly<Record<LoadField, TrainingPlainKey>> = { load: 'sessionLoad', ballast: 'sessionLoadBallast', assistance: 'sessionLoadAssistance' };

export function HistorySetRow({ set, number, timedExercise, held = null, loadField = 'load', metric, busy, onCorrect }: HistorySetRowProps) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [issue, setIssue] = useState<string | null>(null);
  const label = set.setKind === 'warmup' ? tTraining('sessionWarmupSet') : isMiniSet(set) ? tSession('miniSet', { n: number }) : tTraining('sessionSet', { n: number });
  const corrected = set.correctedAt !== undefined && set.correctedAt !== null;
  // MOTEUR-0311 (Q-56 A, D-989) : exercice de distance (bibliothèque), ou série validée en mètres sans répétitions (exercice inconnu) : la saisie porte sur la distance.
  const distanceMode = !timedExercise && (metric === 'distance' || (metric === undefined && set.reps === null && (set.distanceM ?? null) !== null));

  const open = (): void => {
    setIssue(null);
    setDraft({ kind: set.setKind, load: text(set.loadKg), reps: text(set.reps), duration: text(set.durationSec), rir: text(set.rir), distance: text(set.distanceM ?? null), left: text(set.sides?.left ?? null), right: text(set.sides?.right ?? null) });
  };
  const cancel = (): void => {
    setIssue(null);
    setDraft(null);
  };

  async function save(current: Draft): Promise<void> {
    const timed = current.kind === 'timed' || timedExercise;
    const meters = !timed && distanceMode;
    // MYO-0340 (D-1221, D-1222) : une série gauche/droite se corrige côté par côté ; le plus faible devient les répétitions (ou la durée).
    const sided = (set.sides ?? null) !== null;
    const fields = sided ? [current.load, current.left, current.right, current.rir] : [current.load, timed ? current.duration : meters ? current.distance : current.reps, current.rir];
    if (fields.some((f) => f.trim() !== '' && parseNumber(f) === null)) {
      setIssue(tTraining('sessionErrorValues'));
      return;
    }
    if (sided) {
      const left = parseNumber(current.left);
      const right = parseNumber(current.right);
      if (left === null || right === null) {
        setIssue(tSession(timed ? 'errorSidesDuration' : 'errorSides'));
        return;
      }
      const entry = sidedEntry({ loadKg: parseNumber(current.load), reps: null, durationSec: null, rir: parseNumber(current.rir) }, { left, right }, timed);
      if (validateSetBounds(entry).length > 0) {
        setIssue(tTraining('sessionErrorValues'));
        return;
      }
      setIssue(null);
      const values = timed ? { durationSec: entry.durationSec } : { reps: entry.reps };
      if (await onCorrect({ setKind: current.kind, loadKg: entry.loadKg, rir: entry.rir, ...values, sides: entry.sides ?? null })) setDraft(null);
      return;
    }
    // Les répétitions (ou la durée) non saisies dans ce formulaire gardent leur valeur.
    const entry: SetEntry = {
      loadKg: parseNumber(current.load),
      reps: timed || meters ? set.reps : parseNumber(current.reps),
      durationSec: timed ? parseNumber(current.duration) : set.durationSec,
      rir: parseNumber(current.rir),
      ...(meters ? { distanceM: parseNumber(current.distance) } : {}),
    };
    if (meters && set.done && (entry.distanceM ?? null) === null && entry.reps === null) {
      setIssue(tTraining('sessionErrorDistance'));
      return;
    }
    const issues = set.done ? validateSetEntry(entry, current.kind) : validateSetBounds(entry);
    if (issues.length > 0) {
      setIssue(tTraining(issues.includes('empty') ? 'sessionErrorEmpty' : issues.length === 1 && issues[0] === 'duration' && entry.durationSec === null ? 'sessionErrorDuration' : 'sessionErrorValues'));
      return;
    }
    if (metric !== undefined && correctionIssues(entryOf(set), entry, metric).length > 0) {
      setIssue(tTraining('historyErrorLoadCleared'));
      return;
    }
    setIssue(null);
    const patch: SetCorrection = timed
      ? { setKind: current.kind, loadKg: entry.loadKg, durationSec: entry.durationSec, rir: entry.rir }
      : meters
        ? { setKind: current.kind, loadKg: entry.loadKg, distanceM: entry.distanceM ?? null, rir: entry.rir }
        : { setKind: current.kind, loadKg: entry.loadKg, reps: entry.reps, rir: entry.rir };
    if (await onCorrect(patch)) setDraft(null);
  }

  const onKey = (event: KeyboardEvent<HTMLElement>): void => {
    if (!draft) return;
    if (event.key === 'Escape') {
      event.stopPropagation();
      cancel();
    } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      if (!busy) void save(draft);
    }
  };

  const field = (key: 'load' | 'reps' | 'duration' | 'rir' | 'distance', labelKey: TrainingPlainKey, mode: 'decimal' | 'numeric') => (
    <label className="ct-session__field">
      <span className="ct-training__label">{tTraining(labelKey)}</span>
      <input
        className="ct-session__input"
        inputMode={mode}
        enterKeyHint="done"
        autoComplete="off"
        value={draft?.[key] ?? ''}
        onChange={(e) => setDraft((now) => (now ? { ...now, [key]: e.target.value } : now))}
      />
    </label>
  );

  const sideField = (key: 'left' | 'right', labelKey: 'sideLeft' | 'sideRight' | 'sideLeftSec' | 'sideRightSec') => (
    <label className="ct-session__field">
      <span className="ct-training__label">{tSession(labelKey)}</span>
      <input
        className="ct-session__input"
        inputMode="numeric"
        enterKeyHint="done"
        autoComplete="off"
        value={draft?.[key] ?? ''}
        onChange={(e) => setDraft((now) => (now ? { ...now, [key]: e.target.value } : now))}
      />
    </label>
  );
  // MYO-0340 (D-1216) : type d'une série à technique (« Myo-reps », « Rest-pause ») et mini-série nommées comme en séance.
  const kindText = isMiniSet(set) ? tSession('miniSet', { n: number }) : isTechniqueLead(set) && set.setKind === 'work' ? tSession(set.technique === 'myo' ? 'kindMyo' : 'kindRestPause') : tTraining(KIND_TEXT[set.setKind]);

  return (
    <li className={set.done ? 'ct-session__set ct-session__set--done' : 'ct-session__set'} role="group" aria-label={label} onKeyDown={onKey}>
      <div className="ct-session__set-head">
        <span className="ct-session__set-mark ct-session__num" aria-hidden="true">
          {set.setKind === 'warmup' ? tTraining('sessionWarmupMark') : number}
        </span>
        <span className="ct-session__set-target">{kindText}</span>
        {corrected ? <span className="ct-session__state ct-history__corrected">{correctionText(set, held)}</span> : null}
        <span className={set.done ? 'ct-session__state ct-session__state--done' : 'ct-session__state'}>
          {set.done ? <Icon icon={Check} size="sm" /> : null}
          {tTraining(set.done ? 'sessionDone' : 'historyNotDone')}
        </span>
      </div>
      {draft === null ? (
        <div className="ct-session__set-body">
          <span className="ct-session__done-value ct-session__num">{valueText(set, held)}</span>
          {set.rir !== null ? <span className="ct-session__muted">{tTraining('sessionDoneRir', { n: set.rir })}</span> : null}
          <button type="button" className="ct-training__link" disabled={busy} onClick={open}>
            {tTraining('historyCorrect')}
          </button>
        </div>
      ) : (
        <>
          <div className="ct-session__fields">
            {field('load', held === 2 ? 'sessionLoadPerDumbbell' : LOAD_LABEL[loadField], 'decimal')}
            {(set.sides ?? null) !== null ? (
              <>
                {sideField('left', draft.kind === 'timed' || timedExercise ? 'sideLeftSec' : 'sideLeft')}
                {sideField('right', draft.kind === 'timed' || timedExercise ? 'sideRightSec' : 'sideRight')}
              </>
            ) : draft.kind === 'timed' || timedExercise ? (
              field('duration', 'sessionDuration', 'numeric')
            ) : distanceMode ? (
              field('distance', 'sessionDistance', 'decimal')
            ) : (
              field('reps', 'sessionReps', 'numeric')
            )}
            {field('rir', 'sessionRir', 'numeric')}
          </div>
          <div className="ct-session__set-actions">
            {/* Relecture #354 (2) : activation et mini-série gardent leur type (refusé par le repository) : aucun sélecteur. */}
            {(set.technique ?? null) !== null ? null : (
              <label className="ct-session__field ct-session__field--kind">
                <span className="ct-training__label">{tTraining('sessionSetKind')}</span>
                <select className="ct-session__input" value={draft.kind} disabled={busy} onChange={(e) => setDraft((now) => (now ? { ...now, kind: e.target.value as SetKind } : now))}>
                  {SET_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {tTraining(KIND_TEXT[kind])}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button type="button" className="ct-session__validate" disabled={busy} onClick={() => void save(draft)}>
              {tTraining('historyCorrectSave')}
            </button>
            <button type="button" className="ct-training__link" disabled={busy} onClick={cancel}>
              {tTraining('cancel')}
            </button>
          </div>
          {issue ? (
            <p className="ct-training__error" role="alert">
              {issue}
            </p>
          ) : null}
        </>
      )}
    </li>
  );
}
