import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { importMetricNote, importedRoutineSpec, matchExerciseName, parseProgramText, type ImportMatch, type ImportedExercise, type ProgramImport } from '../../../domain/training/programImport';
import { validateRoutine } from '../../../domain/training/routineRules';
import type { Exercise, RoutineInput } from '../../../domain/training';
import type { IdGenerator } from '../../../domain/id';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import { tPlural } from '../../../i18n/plural';
import { tImport } from '../../../i18n/programImportText';
import { Button } from '../../../ui';
import { useLeaveGuard } from '../../app/LeaveGuard';
import { ExerciseList } from '../LibraryView';
import type { TrainingData } from '../trainingState';
import type { ExtractPdfText } from '../../../platform/pdf/types';
import { PhotoReader, type PhotoReaderProps } from './PhotoReader';
import type { PdfReaderProps } from './PdfReader';
import { InfoTip } from '../../../ui/InfoTip';
import './ProgramImport.css';

/**
 * Import d'un programme (IMPORT-029, § 17.4) : texte collé, lu sur une photo ou dans un PDF (IMPORT-0303, lecteur à la demande) → analyse pure (`parseProgramText`) → aperçu complet
 * (séances, exercices rapprochés de la bibliothèque, séries, plage, RIR, lignes non reconnues) → « Créer la routine » : une routine Libre
 * écrite en une transaction par le repository des routines. Rien n'est écrit avant la confirmation. Bloc à la demande (hors du départ).
 */

export interface ProgramImportViewProps {
  readonly data: TrainingData;
  readonly access: DataAccess;
  readonly ids: IdGenerator;
  readonly onClose: () => void;
  /** Routine créée : l'appelant rafraîchit la liste et ouvre l'éditeur avec le message. */
  readonly onCreated: (routineId: string, message: string) => Promise<void>;
  /** IMPORT-029b : moteurs de lecture d'image (façade OCR) ; par défaut ceux de l'appareil. */
  readonly ocr?: PhotoReaderProps['open'];
  /** IMPORT-0303 : lecture du texte d'un PDF ; par défaut la façade de l'appareil (pdf.js chargé à la demande). */
  readonly pdf?: ExtractPdfText;
}

/** IMPORT-0303 : le lecteur PDF (avec la façade pdf.js et son catalogue) est un bloc à la demande chargé à l'ouverture de l'import. */
type PdfReaderState = { readonly Reader: ComponentType<PdfReaderProps> } | 'loading' | 'failed';

const METRIC_NOTE_KEY = {
  'seconds-on-reps': 'metric_seconds-on-reps',
  'seconds-on-distance': 'metric_seconds-on-distance',
  'reps-on-time': 'metric_reps-on-time',
} as const;

interface Pick {
  /** Identifiant de l'exercice de la bibliothèque choisi ; null : à choisir. */
  readonly exerciseId: string | null;
  readonly removed: boolean;
}

const keyOf = (session: number, exercise: number): string => `${session}:${exercise}`;
const percent = (score: number): number => Math.round(score * 100);

function schemeText(exercise: ImportedExercise): string {
  const reps = exercise.repsMin === exercise.repsMax ? String(exercise.repsMin) : `${exercise.repsMin}–${exercise.repsMax}`;
  return tImport(exercise.notes.some((n) => n.code === 'seconds') ? 'schemeSeconds' : 'scheme', { sets: exercise.sets, reps });
}

/** Revue : texte collé borné (un programme tient en quelques milliers de caractères). */
const TEXT_MAX = 50_000;

export function ProgramImportView({ data, access, ids, onClose, onCreated, ocr, pdf }: ProgramImportViewProps) {
  const [text, setText] = useState('');
  const [pdfReader, setPdfReader] = useState<PdfReaderState>('loading');
  const [parsed, setParsed] = useState<ProgramImport | null>(null);
  const [name, setName] = useState('');
  const [picks, setPicks] = useState<ReadonlyMap<string, Pick>>(new Map());
  const [picking, setPicking] = useState<{ readonly key: string; readonly name: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Revue : la routine écrite, la création est fermée pour de bon (une ouverture de l'éditeur en échec ne la rouvre jamais).
  const [written, setWritten] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const textRef = useRef(text);
  useEffect(() => {
    textRef.current = text;
  }, [text]);
  const previewHeading = useRef<HTMLHeadingElement>(null);

  const byId = useMemo(() => new Map(data.exercises.map((e) => [e.id, e])), [data]);
  const matches = useMemo(() => {
    const out = new Map<string, ImportMatch>();
    if (!parsed) return out;
    const candidates = data.exercises.map((e) => ({ id: e.id, nameFr: e.nameFr, aliasesEn: e.aliasesEn }));
    parsed.sessions.forEach((session, s) => session.exercises.forEach((exercise, e) => out.set(keyOf(s, e), matchExerciseName(exercise.name, candidates))));
    return out;
  }, [parsed, data]);

  useEffect(() => {
    heading.current?.focus();
  }, []);
  useEffect(() => {
    let alive = true;
    import('./PdfReader').then(
      (module) => {
        if (alive) setPdfReader({ Reader: module.PdfReader });
      },
      () => {
        // Bloc introuvable : dit à l'écran (jamais silencieux) ; le collage et la photo restent possibles.
        if (alive) setPdfReader('failed');
      },
    );
    return () => {
      alive = false;
    };
  }, []);
  // Relecture IMPORT-0303 : les lignes lues (photo, PDF) respectent la même borne que la saisie ; au-delà, rien n'est ajouté et c'est dit.
  // Le texte courant est lu par une ref : une lecture lente ne réécrit jamais une saisie faite pendant l'attente.
  const appendLines = (lines: readonly string[]): boolean => {
    const current = textRef.current;
    const next = current.trim() === '' ? lines.join('\n') : `${current.replace(/\s+$/, '')}\n${lines.join('\n')}`;
    if (next.length > TEXT_MAX) {
      setMessage(tImport('textTooLong'));
      return false;
    }
    textRef.current = next;
    setText(next);
    return true;
  };
  useEffect(() => {
    if (parsed && picking === null) previewHeading.current?.focus();
  }, [parsed, picking]);

  const analyze = (): void => {
    setError(null);
    if (text.trim() === '') {
      setMessage(tImport('emptyText'));
      return;
    }
    let result: ReturnType<typeof parseProgramText>;
    try {
      result = parseProgramText(text);
    } catch {
      // Revue : jamais un échec silencieux ; l'analyseur ne lève plus, ce repli reste au cas où.
      setMessage(tImport('analyzeError'));
      return;
    }
    const candidates = data.exercises.map((e) => ({ id: e.id, nameFr: e.nameFr, aliasesEn: e.aliasesEn }));
    const initial = new Map<string, Pick>();
    result.sessions.forEach((session, s) =>
      session.exercises.forEach((exercise, e) => {
        const match = matchExerciseName(exercise.name, candidates);
        initial.set(keyOf(s, e), { exerciseId: match.level === 'sure' ? (match.choices[0]?.id ?? null) : null, removed: false });
      }),
    );
    setMessage(null);
    setPicks(initial);
    setName(result.name ?? tImport('defaultName'));
    setParsed(result);
  };

  const setPick = (key: string, patch: Partial<Pick>): void => {
    setPicks((current) => {
      const next = new Map(current);
      next.set(key, { exerciseId: null, removed: false, ...current.get(key), ...patch });
      return next;
    });
  };

  // AUDIT-0.34 (UI-6), D-1423 : texte collé ou aperçu en cours : quitter l'écran, ou « Retour », demande d'abord.
  const { guard, ask } = useLeaveGuard(!written && text.trim() !== '', 'programImport');
  if (picking) {
    return (
      <section className="ct-training__picker" role="region" aria-label={tImport('pickerTitle', { name: picking.name })}>
        {guard}
        <Button variant="secondary" onClick={() => setPicking(null)}>
          {tImport('pickerCancel')}
        </Button>
        <h2 className="ct-training__eyebrow ct-section-title">{tImport('pickerTitle', { name: picking.name })}</h2>
        <ExerciseList
          data={data}
          mode="library"
          onSelect={(exercise: Exercise) => {
            setPick(picking.key, { exerciseId: exercise.id, removed: false });
            setPicking(null);
          }}
        />
      </section>
    );
  }

  const exerciseCount = parsed ? parsed.sessions.reduce((n, s) => n + s.exercises.length, 0) : 0;
  const active = [...picks.values()].filter((p) => !p.removed);
  const unresolved = active.filter((p) => p.exerciseId === null || !byId.has(p.exerciseId)).length;
  const blocked = unresolved > 0 ? tPlural(tImport, unresolved, 'blockedOne', 'blockedMany') : active.length === 0 ? tImport('blockedEmpty') : name.trim() === '' ? tImport('blockedName') : null;

  const create = async (): Promise<void> => {
    if (!parsed || blocked !== null || written) return;
    setBusy(true);
    let created: { readonly id: string; readonly message: string };
    setError(null);
    try {
      const routineName = name.trim();
      const spec = importedRoutineSpec(
        routineName,
        parsed.sessions,
        (s, e) => {
          const pick = picks.get(keyOf(s, e));
          const exercise = pick && !pick.removed && pick.exerciseId !== null ? byId.get(pick.exerciseId) : undefined;
          return exercise ? { exerciseId: exercise.id, exerciseName: exercise.nameFr, defaultRestSec: exercise.defaultRestSec, metric: exercise.metric } : null;
        },
        (index) => tImport('sessionN', { n: index + 1 }),
      );
      if (validateRoutine(spec).length > 0) throw new Error('routine importée invalide');
      const routine: RoutineInput = {
        id: ids.next(),
        name: spec.name,
        mode: spec.mode,
        days: spec.days.map((day) => ({ ...day, id: ids.next(), exercises: day.exercises.map((line) => ({ ...line, id: ids.next() })) })),
      };
      await access.transaction(async (repos) => (await repos.trainingRoutines()).create(routine));
      created = { id: routine.id, message: tImport('created', { name: routineName }) };
      setWritten(true);
    } catch {
      setError(tImport('createError'));
      setBusy(false);
      return;
    }
    try {
      await onCreated(created.id, created.message);
    } catch {
      // La routine est écrite : on le dit, sans prétendre que rien n'a été enregistré (elle est dans la liste des routines).
      setMessage(created.message);
      setBusy(false);
    }
  };

  return (
    <div className="ct-training__routines ct-import">
      {guard}
      <div className="ct-training__actions">
        <Button variant="secondary" onClick={() => ask(onClose)}>
          {tImport('back')}
        </Button>
      </div>
      <h2 ref={heading} tabIndex={-1} className="ct-training__eyebrow ct-section-title">
        {tImport('title')}
      </h2>
      {!parsed && <InfoTip subject={tImport('title')} text={[tImport('intro'), tImport('guideHint'), tImport('privacy')].join(' ')} />}
      {message && (
        <p className="ct-training__message" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="ct-training__error" role="alert">
          {error}
        </p>
      )}
      {!parsed ? (
        <div className="ct-training__form">
          <label className="ct-training__field">
            <span className="ct-training__label">{tImport('textLabel')}</span>
            <textarea className="ct-training__input ct-import__text" rows={12} value={text} placeholder={tImport('textPlaceholder')} spellCheck={false} maxLength={TEXT_MAX} onChange={(e) => setText(e.target.value)} />
          </label>
          <PhotoReader
            {...(ocr ? { open: ocr } : {})}
            onLines={appendLines}
            onStatus={setMessage}
          />
          {pdfReader === 'failed' ? (
            <p className="ct-training__warn" role="status">
              {tImport('pdfLoadFailed')}
            </p>
          ) : pdfReader === 'loading' ? null : (
            <pdfReader.Reader onLines={appendLines} onStatus={setMessage} {...(pdf ? { read: pdf } : {})} />
          )}
          <div className="ct-training__actions">
            <Button onClick={analyze}>{tImport('analyze')}</Button>
          </div>
        </div>
      ) : (
        <div className="ct-training__form">
          <h2 ref={previewHeading} tabIndex={-1} className="ct-training__eyebrow ct-section-title">
            {tImport('previewTitle')}
          </h2>
          <InfoTip subject={tImport('previewTitle')} text={tImport('previewHint')} />
          {exerciseCount > 0 && (
            <label className="ct-training__field">
              <span className="ct-training__label">{tImport('routineName')}</span>
              <input className="ct-training__input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
            </label>
          )}
          {exerciseCount === 0 && <p className="ct-training__empty">{tImport('nothing')}</p>}
          {parsed.sessions.map((session, s) => (
            <section key={s} className="ct-import__session" aria-labelledby={`ct-import-session-${s}`}>
              <h3 id={`ct-import-session-${s}`} className="ct-training__subheading">
                {session.name ?? tImport('sessionN', { n: s + 1 })}
              </h3>
              {session.exercises.length === 0 && <p className="ct-training__muted">{tImport('emptySession')}</p>}
              <ul className="ct-training__cards">
                {session.exercises.map((exercise, e) => {
                  const key = keyOf(s, e);
                  const match = matches.get(key) ?? { level: 'none' as const, choices: [] };
                  const pick = picks.get(key) ?? { exerciseId: null, removed: false };
                  return (
                    <li key={key}>
                      <ExerciseCard
                        exercise={exercise}
                        match={match}
                        pick={pick}
                        chosen={pick.exerciseId === null ? null : (byId.get(pick.exerciseId) ?? null)}
                        groupName={`ct-import-${key}`}
                        onChoose={(id) => setPick(key, { exerciseId: id })}
                        onPick={() => setPicking({ key, name: exercise.name })}
                        onRemove={(removed) => setPick(key, { removed })}
                      />
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {parsed.rejected.length > 0 && (
            <section className="ct-training__card ct-import__rejected" aria-labelledby="ct-import-rejected">
              <h3 id="ct-import-rejected" className="ct-training__subheading">
                {tImport('rejectedTitle', { n: parsed.rejected.length })}
              </h3>
              <p className="ct-training__muted">{tImport('rejectedHint')}</p>
              <ul className="ct-import__rejected-list">
                {parsed.rejected.map((line, index) => (
                  <li key={index}>
                    <span className="ct-import__rejected-text">{line.line === null ? tImport('rejectedBlock', { text: line.text }) : tImport('rejectedLine', { line: line.line, text: line.text })}</span>{' '}
                    <span className="ct-training__muted">{tImport(`reason_${line.reason}`)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="ct-training__actions">
            <Button variant="secondary" onClick={() => setParsed(null)}>
              {tImport('editText')}
            </Button>
            {exerciseCount > 0 && (
              <Button onClick={() => void create()} disabled={busy || written || blocked !== null}>
                {busy ? tImport('creating') : tImport('create')}
              </Button>
            )}
          </div>
          {exerciseCount > 0 && blocked !== null && (
            <p className="ct-training__warn" role="status">
              {blocked}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

interface ExerciseCardProps {
  readonly exercise: ImportedExercise;
  readonly match: ImportMatch;
  readonly pick: Pick;
  readonly chosen: Exercise | null;
  readonly groupName: string;
  readonly onChoose: (id: string) => void;
  readonly onPick: () => void;
  readonly onRemove: (removed: boolean) => void;
}

function ExerciseCard({ exercise, match, pick, chosen, groupName, onChoose, onPick, onRemove }: ExerciseCardProps) {
  const proposed = match.level === 'sure' ? match.choices[0] : undefined;
  const isProposed = proposed !== undefined && pick.exerciseId === proposed.id;
  const inChoices = match.level === 'doubt' && match.choices.some((c) => c.id === pick.exerciseId);
  const metricNote = chosen ? importMetricNote(exercise, chosen.metric) : null;
  const level = match.level === 'sure' ? 'levelSure' : match.level === 'doubt' ? 'levelDoubt' : 'levelNone';
  return (
    <fieldset className="ct-training__card ct-import__exercise" aria-label={tImport('exerciseGroup', { name: exercise.name })} data-removed={pick.removed ? 'true' : undefined}>
      <p className="ct-import__head">
        <span className={`ct-training__badge${match.level === 'sure' ? '' : ' ct-training__badge--warn'}`}>{tImport(level)}</span> <span>{tImport('readAs', { name: exercise.name })}</span>
      </p>
      <p className="ct-training__facts ct-training__num">
        <span>{schemeText(exercise)}</span>
        {exercise.rir !== null && <span>{tImport('rir', { rir: exercise.rir })}</span>}
        {exercise.restSec !== null && <span>{tImport('rest', { sec: exercise.restSec })}</span>}
      </p>
      {exercise.notes.map((note, index) => (
        <p key={index} className="ct-training__muted">
          {note.code === 'unread' ? tImport('note_unread', { text: note.text ?? '' }) : tImport(`note_${note.code}`)}
        </p>
      ))}
      {metricNote !== null && !pick.removed && <p className="ct-training__muted">{tImport(METRIC_NOTE_KEY[metricNote])}</p>}
      {pick.removed ? (
        <p className="ct-training__muted">{tImport('removed')}</p>
      ) : (
        <>
          {isProposed && proposed && <p>{tImport('proposed', { name: proposed.nameFr, score: percent(proposed.score) })}</p>}
          {match.level === 'doubt' && (
            <fieldset className="ct-import__choices">
              <legend className="ct-training__label">{tImport('choicesLegend', { name: exercise.name })}</legend>
              {match.choices.map((choice) => (
                <label key={choice.id} className="ct-import__choice">
                  <input type="radio" name={groupName} checked={pick.exerciseId === choice.id} onChange={() => onChoose(choice.id)} />
                  <span>{tImport('choiceLabel', { name: choice.nameFr, score: percent(choice.score) })}</span>
                </label>
              ))}
            </fieldset>
          )}
          {chosen && !isProposed && !inChoices && <p>{tImport('chosen', { name: chosen.nameFr })}</p>}
          <div className="ct-training__actions">
            {match.level === 'sure' || chosen ? (
              <Button variant="secondary" onClick={onPick}>
                {match.level === 'doubt' ? tImport('pickOther') : tImport('change')}
              </Button>
            ) : (
              <Button variant="secondary" onClick={onPick}>
                {match.level === 'doubt' ? tImport('pickOther') : tImport('pickLibrary')}
              </Button>
            )}
          </div>
        </>
      )}
      <div className="ct-training__actions">
        <Button variant="secondary" pressed={pick.removed} onClick={() => onRemove(!pick.removed)}>
          {pick.removed ? tImport('restore') : tImport('remove')}
        </Button>
      </div>
    </fieldset>
  );
}
