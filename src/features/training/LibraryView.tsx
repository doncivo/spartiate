import { tPlural } from '../../i18n/plural';
import { ArrowLeft } from 'lucide-react';
import { lazy, Suspense, useEffect, useId, useMemo, useState } from 'react';
import {
  EXERCISE_KINDS,
  EXERCISE_METRICS,
  EXERCISE_PATTERNS,
  isExerciseCompatible,
  resolveExercise,
  usableEquipment,
  validateCustomExercise,
  type CustomExercise,
  type CustomExerciseInput,
  type Exercise,
  type ExerciseKind,
  type ExerciseMetric,
  type ExercisePattern,
} from '../../domain/training';
import { LIBRARY_ALL, matchesLibraryFilters, muscleOptions, type LibraryFilters } from '../../domain/training/libraryFilter';
import type { IdGenerator } from '../../domain/id';
import type { DataAccess } from '../../db/repositories/dataAccess';
import { RepositoryError } from '../../db/repositories/common';
import { formatMeters, formatNumber, formatRest, parseNumber, tTraining } from '../../i18n/trainingText';
import type { IsoDateTime } from '../../domain/types';
import { todayLocal } from '../../domain/clock';
import { Button, ConfirmDialog, Icon, SectionTitle, SegmentedControl, Switch, useLayout } from '../../ui';
import { ContextMenuZone } from '../../ui/ContextMenu';
import { useAppContainer } from '../app/AppContainerContext';
import { useLeaveGuard } from '../app/LeaveGuard';
import { SheetFigures, SheetSessions, type SheetHistory } from './library/ExerciseSheetStats';
import { LibraryBodyMap } from './library/LibraryBodyMap';
import { RevertPrescription } from './library/RevertPrescription';
import { useBodyweight } from './library/useBodyweight';
import { heldFor } from './loadDisplay';
import './library/Sheet.css';
import { groupLabel, KIND_KEY, METRIC_KEY, PATTERN_KEY } from './labels';
import { exerciseGroup, normalizeSearch, type TrainingData } from './trainingState';
import { SEP } from '../../i18n/units';
import { reportRead } from './historyReport';

/** Illustration sous licence (I6-07, D-235) : bloc à la demande, chargé à l'ouverture d'une fiche qui a un média. */
const ExerciseMedia = lazy(() => import('./media/ExerciseMedia'));
// MOTEUR-0307 (§ 11, D-902) : réglages du moteur de l'exercice, bloc à la demande avec son catalogue de textes.
const ProgressionTuning = lazy(() => import('./library/ProgressionTuning'));
// COURBE-0330 (D-1025) : courbe de l'exercice (1RM estimé, meilleure série, volume, records, périodes), bloc à la demande avec son catalogue.
const ExerciseCurve = lazy(() => import('./library/ExerciseCurve'));
/** PLATES-0330 (D-1024) : calculateur de disques de la fiche, à la demande avec son catalogue. */
const PlatesDisclosure = lazy(() => import('./plates/PlateCalculator').then((m) => ({ default: m.PlatesDisclosure })));
/** ERGO-02 : chiffres de la fiche (1RM estimé, record, 8 semaines, séances) : bloc à la demande, avec les règles d'estimation du domaine. */

// -----------------------------------------------------------------------------------------------------------------------------------
// Liste filtrable (bibliothèque et choix d'un exercice pour une routine)
// -----------------------------------------------------------------------------------------------------------------------------------

export interface ExerciseListProps {
  readonly data: TrainingData;
  /** `picker` : seuls les exercices compatibles avec le profil actif (critère 4), sans bascule. */
  readonly mode: 'library' | 'picker';
  readonly onSelect: (exercise: Exercise) => void;
}

export function ExerciseList({ data, mode, onSelect }: ExerciseListProps) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [compatibleOnly, setCompatibleOnly] = useState(true);
  // MOTEUR-0281c (§ 14.2) : muscle et pattern, combinés avec le groupe, la compatibilité et le texte.
  const [muscle, setMuscle] = useState<string>(LIBRARY_ALL);
  const [pattern, setPattern] = useState<LibraryFilters['pattern']>(LIBRARY_ALL);
  const filterId = useId();
  const muscleId = useId();
  const patternId = useId();
  const muscleGroups = useMemo(() => muscleOptions(data.content.muscles, data.exercises), [data]);
  const listId = useId();
  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    const usable = mode === 'picker' || compatibleOnly ? data.active : null;
    return data.exercises
      .filter((e) => (usable ? isExerciseCompatible(e, usable) : true))
      .filter((e) => group === '' || exerciseGroup(e, data.content) === group)
      .filter((e) => matchesLibraryFilters(e, { muscle, pattern }))
      .filter((e) => q === '' || normalizeSearch(e.nameFr).includes(q) || e.aliasesEn.some((a) => normalizeSearch(a).includes(q)));
  }, [data, query, group, compatibleOnly, mode, muscle, pattern]);

  return (
    <div className="ct-training__list-block">
      <div className="ct-training__filters">
        <label className="ct-training__field">
          <span className="ct-training__label">{tTraining('search')}</span>
          <input className="ct-training__input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
        </label>
        <label className="ct-training__field" htmlFor={filterId}>
          <span className="ct-training__label">{tTraining('groupFilter')}</span>
          <select id={filterId} className="ct-training__input" value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">{tTraining('groupAll')}</option>
            {data.content.groups.map((g) => (
              <option key={g} value={g}>
                {groupLabel(g)}
              </option>
            ))}
          </select>
        </label>
        <label className="ct-training__field" htmlFor={muscleId}>
          <span className="ct-training__label">{tTraining('muscleFilter')}</span>
          <select id={muscleId} className="ct-training__input" value={muscle} onChange={(e) => setMuscle(e.target.value)}>
            <option value={LIBRARY_ALL}>{tTraining('muscleAll')}</option>
            {muscleGroups.map((g) => (
              <optgroup key={g.group} label={g.group}>
                {g.muscles.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nameFr}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="ct-training__field" htmlFor={patternId}>
          <span className="ct-training__label">{tTraining('patternFilter')}</span>
          <select id={patternId} className="ct-training__input" value={pattern} onChange={(e) => setPattern(e.target.value as LibraryFilters['pattern'])}>
            <option value={LIBRARY_ALL}>{tTraining('patternAll')}</option>
            {EXERCISE_PATTERNS.map((p) => (
              <option key={p} value={p}>
                {tTraining(PATTERN_KEY[p])}
              </option>
            ))}
          </select>
        </label>
        {mode === 'library' ? (
          <div className="ct-training__switch-row">
            <span>
              {tTraining('compatibleOnly')}
              <span className="ct-training__muted"> · {tTraining('compatibleWith', { name: data.active.name })}</span>
            </span>
            <Switch checked={compatibleOnly} onChange={setCompatibleOnly} label={tTraining('compatibleOnly')} />
          </div>
        ) : (
          <p className="ct-training__muted">{tTraining('pickerHint')}</p>
        )}
      </div>
      {/* V0-7-1 point 5 (run 45443720283) : la carte suit les filtres pour que l'interrupteur reste visible sans défiler sur iPhone. */}
      <LibraryBodyMap groups={data.content.groups} selected={group} onChange={setGroup} />
      <p className="ct-training__muted" aria-live="polite">
        {tPlural(tTraining, filtered.length, 'countOne', 'countMany')}
      </p>
      {filtered.length === 0 ? (
        <p className="ct-training__empty">{tTraining('noMatch')}</p>
      ) : (
        <ul className="ct-training__rows" id={listId}>
          {filtered.map((exercise) => {
            const metaId = `${listId}-${exercise.id}`;
            const g = exerciseGroup(exercise, data.content);
            const compatible = isExerciseCompatible(exercise, data.active);
            return (
              <li key={exercise.id}>
                <ContextMenuZone
                  items={[{ id: 'open', label: tTraining(mode === 'library' ? 'openItem' : 'chooseItem'), onSelect: () => onSelect(exercise) }]}
                  menuLabel={tTraining('rowActions', { name: exercise.nameFr })}
                  onActivate={() => onSelect(exercise)}
                >
                  {(bind) => (
                    <button type="button" className="ct-training__row" aria-label={exercise.nameFr} aria-describedby={metaId} onClick={() => onSelect(exercise)} {...bind}>
                      <span className="ct-training__row-name">{exercise.nameFr}</span>
                      <span className="ct-training__row-meta" id={metaId}>
                        {[g === null ? null : groupLabel(g), exercise.origin === 'custom' ? tTraining('custom') : null, compatible ? null : tTraining('compatibleNo')].filter((s) => s !== null).join(SEP)}
                      </span>
                    </button>
                  )}
                </ContextMenuZone>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------------------------------------------------------------
// Fiche d'un exercice (illustration sous licence vérifiée, I6-07 ; sans média : aucun visuel, jamais d'icône cassée, D-71)
// -----------------------------------------------------------------------------------------------------------------------------------

function repText(exercise: Exercise): string {
  const [min, max] = exercise.defaultRepRange;
  if (exercise.metric === 'time') return min === max ? tTraining('durationSame', { min }) : tTraining('durationRange', { min, max });
  if (exercise.metric === 'distance') return min === max ? tTraining('distanceSame', { min: formatMeters(min) }) : tTraining('distanceRange', { min: formatMeters(min), max: formatMeters(max) });
  return min === max ? tPlural(tTraining, min, 'repRangeSameOne', 'repRangeSame', { min }) : tTraining('repRange', { min, max });
}

interface DetailProps {
  readonly data: TrainingData;
  readonly access: DataAccess;
  readonly exercise: Exercise;
  readonly onBack: () => void;
  readonly onOpen: (exercise: Exercise) => void;
  readonly onEdit: (exercise: CustomExercise) => void;
  readonly onDelete: (exercise: CustomExercise) => void;
}

type SheetTab = 'info' | 'instructions' | 'history';

/** Nombre de séances de « Dernières séances » (aperçu : 5). */
const RECENT_SESSIONS = 5;

/**
 * Historique clos de l'exercice (lecture seule, repository de progression) : en cours, illisible, ou les séances. Relu à chaque fiche ouverte.
 */
function useExerciseHistory(access: DataAccess, exerciseId: string): SheetHistory {
  const [state, setState] = useState<{ readonly id: string; readonly history: SheetHistory }>({ id: exerciseId, history: 'loading' });
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const history = await (await access.repos.progression()).history(exerciseId, undefined, reportRead);
        if (live) setState({ id: exerciseId, history });
      } catch {
        if (live) setState({ id: exerciseId, history: 'error' });
      }
    })();
    return () => {
      live = false;
    };
  }, [access, exerciseId]);
  return state.id === exerciseId ? state.history : 'loading';
}

/**
 * ERGO-02 (aperçu Fiche-apres, PC-Fiche-apres) : en-tête (nom, mouvement, muscles), puis sur l'iPhone trois onglets Info (1RM estimé en chiffre
 * héros, record, 8 semaines, dernières séances, muscles), Instructions (consignes, illustration, matériel, alternatives) et Historique ; sur le
 * PC, deux colonnes (chiffres, évolution et consignes ; historique, muscles et matériel). Charge de deux haltères en « 2 × 26 kg » (D-261).
 */
function ExerciseDetail({ data, access, exercise, onBack, onOpen, onEdit, onDelete }: DetailProps) {
  const layout = useLayout();
  const { clock } = useAppContainer();
  const [tab, setTab] = useState<SheetTab>('info');
  const history = useExerciseHistory(access, exercise.id);
  const muscleName = new Map(data.content.muscles.map((m) => [m.id, m.nameFr]));
  const equipmentName = new Map(data.content.equipment.map((e) => [e.id, e.nameFr]));
  const compatible = isExerciseCompatible(exercise, data.active);
  const usable = usableEquipment(data.active);
  const missing = compatible ? [] : exercise.equipment.filter((id) => !usable.has(id));
  const alternatives = exercise.origin === 'embedded' ? (exercise.alternatives ?? []) : [];
  const held = heldFor(exercise, data.active);
  const now = new Date(clock.nowMs()).toISOString() as IsoDateTime;
  const pc = layout === 'pc';
  const bodyweight = useBodyweight(access, exercise);
  const stats = { history, exercise, held, now, bodyweight };
  const curve = (
    <Suspense fallback={null}>
      <ExerciseCurve key={`curve-${exercise.id}`} access={access} exercise={exercise} held={held} today={todayLocal(clock)} />
    </Suspense>
  );

  const figures = (
    <Suspense fallback={null}>
      <SheetFigures {...stats} />
    </Suspense>
  );
  // MOTEUR-0281b (§ 11.5) : retour à la prescription d'avant la dernière hausse, avec l'historique (sections de la maquette inchangées avant elle).
  const revert = (
    <>
      <RevertPrescription key={exercise.id} access={access} exercise={exercise} held={held} />
      <Suspense fallback={null}>
        <ProgressionTuning key={`tuning-${exercise.id}`} access={access} exercise={exercise} />
      </Suspense>
    </>
  );
  const recent = (
    <Suspense fallback={null}>
      <SheetSessions {...stats} limit={RECENT_SESSIONS} label={tTraining('sheetRecent')} />
    </Suspense>
  );
  const muscles = (
    <section className="ct-sheet__section">
      <SectionTitle level={3}>{tTraining(pc ? 'muscles' : 'sheetMusclesWorked')}</SectionTitle>
      <ul className="ct-sheet__muscles" aria-label={tTraining(pc ? 'muscles' : 'sheetMusclesWorked')}>
        {exercise.muscles.map((m) => (
          <li key={m.id} className="ct-sheet__muscle">
            <span>{muscleName.get(m.id) ?? m.id}</span>
            <span className="ct-sheet__bar" aria-hidden="true">
              <span className="ct-sheet__bar-fill" style={{ inlineSize: `${String(Math.round(Math.min(1, Math.max(0, m.weight)) * 100))}%` }} />
            </span>
            <span className="ct-training__num ct-training__muted">{formatNumber(m.weight)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
  const facts = (
    <>
      <div className="ct-training__facts">
        <span className="ct-training__fact">{repText(exercise)}</span>
        <span className="ct-training__fact">{tTraining('rest', { time: formatRest(exercise.defaultRestSec) })}</span>
      </div>
      <p className="ct-training__note" data-ok={compatible}>
        {compatible ? tTraining('compatibleYes') : tTraining('compatibleNo')}
        {missing.length > 0 ? ` : ${missing.map((id) => equipmentName.get(id) ?? id).join(', ')}` : ''}
      </p>
    </>
  );
  const hasInstructions = exercise.instructions.setup !== '' || exercise.instructions.execution !== '' || exercise.instructions.mistakes.length > 0;
  const instructions = (
    <>
      <Suspense fallback={null}>
        <ExerciseMedia key={exercise.id} exercise={exercise} videoLinks={access.repos.exerciseVideoLinks} editable />
      </Suspense>
      {hasInstructions ? (
        <section className="ct-sheet__section">
          <SectionTitle level={3}>{tTraining('instructions')}</SectionTitle>
          {exercise.instructions.setup !== '' && (
            <>
              <h4 className="ct-training__subheading">{tTraining('setup')}</h4>
              <p>{exercise.instructions.setup}</p>
            </>
          )}
          {exercise.instructions.execution !== '' && (
            <>
              <h4 className="ct-training__subheading">{tTraining('execution')}</h4>
              <p>{exercise.instructions.execution}</p>
            </>
          )}
          {exercise.instructions.mistakes.length > 0 && (
            <>
              <h4 className="ct-training__subheading">{tTraining('mistakes')}</h4>
              <ul>
                {exercise.instructions.mistakes.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      ) : null}
    </>
  );
  const equipmentAndAlternatives = (
    <>
      <section className="ct-sheet__section">
        <SectionTitle level={3}>{tTraining('equipment')}</SectionTitle>
        <p>{exercise.equipment.length === 0 ? tTraining('noEquipment') : exercise.equipment.map((id) => equipmentName.get(id) ?? id).join(', ')}</p>
        {exercise.metric === 'load-reps' && (
          <Suspense fallback={null}>
            <PlatesDisclosure exercise={exercise} profile={data.active} initialKg={null} />
          </Suspense>
        )}
      </section>
      {alternatives.length > 0 && (
        <section className="ct-sheet__section">
          <SectionTitle level={3}>{tTraining('alternatives')}</SectionTitle>
          <ul className="ct-training__plain">
            {alternatives.map((id) => {
              const resolved = resolveExercise({ id }, data.content.catalog, data.allCustoms);
              return (
                <li key={id}>
                  {resolved.exercise ? (
                    <button type="button" className="ct-training__link" onClick={() => onOpen(resolved.exercise)}>
                      {resolved.name}
                    </button>
                  ) : (
                    <span>
                      {resolved.name} <span className="ct-training__muted">({tTraining('unknownExercise')})</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );

  return (
    <article className="ct-training__detail ct-sheet" aria-labelledby={`ct-ex-${exercise.id}`}>
      <button type="button" className="ct-training__back" onClick={onBack}>
        <Icon icon={ArrowLeft} size="md" />
        <span>{tTraining('backToLibrary')}</span>
      </button>
      <header className="ct-sheet__head">
        <h2 id={`ct-ex-${exercise.id}`} className="ct-sheet__title">
          {exercise.nameFr}
        </h2>
        <p className="ct-training__muted">
          {[tTraining(PATTERN_KEY[exercise.pattern]), tTraining(KIND_KEY[exercise.kind]), tTraining(METRIC_KEY[exercise.metric])].join(SEP)}
          {exercise.origin === 'custom' ? <span className="ct-training__badge">{tTraining('custom')}</span> : null}
        </p>
        <p className="ct-training__muted">{exercise.muscles.map((m) => muscleName.get(m.id) ?? m.id).join(SEP)}</p>
      </header>
      {pc ? (
        <div className="ct-sheet__columns">
          <div className="ct-sheet__column">
            {figures}
            {instructions}
          </div>
          <div className="ct-sheet__column">
            {curve}
            <section className="ct-sheet__section">
              <SectionTitle level={3}>{tTraining('sheetHistory')}</SectionTitle>
              {recent}
            </section>
            {revert}
            {muscles}
            {facts}
            {equipmentAndAlternatives}
          </div>
        </div>
      ) : (
        <>
          <SegmentedControl
            label={tTraining('sheetSections')}
            value={tab}
            onChange={setTab}
            options={[
              { value: 'info', label: tTraining('sheetTabInfo') },
              { value: 'instructions', label: tTraining('sheetTabInstructions') },
              { value: 'history', label: tTraining('sheetTabHistory') },
            ]}
          />
          {tab === 'info' ? (
            <div className="ct-sheet__column">
              {figures}
              <section className="ct-sheet__section">
                <SectionTitle level={3}>{tTraining('sheetRecent')}</SectionTitle>
                {recent}
              </section>
              {muscles}
            </div>
          ) : tab === 'instructions' ? (
            <div className="ct-sheet__column">
              {facts}
              {instructions}
              {equipmentAndAlternatives}
            </div>
          ) : (
            <div className="ct-sheet__column">
              {curve}
              <Suspense fallback={null}>
                <SheetSessions {...stats} limit={null} label={tTraining('sheetHistory')} />
              </Suspense>
              {revert}
            </div>
          )}
        </>
      )}
      {exercise.origin === 'custom' && (
        <div className="ct-training__actions">
          <Button variant="secondary" onClick={() => onEdit(exercise)}>
            {tTraining('edit')}
          </Button>
          <Button variant="danger" onClick={() => onDelete(exercise)}>
            {tTraining('delete')}
          </Button>
        </div>
      )}
    </article>
  );
}

// -----------------------------------------------------------------------------------------------------------------------------------
// Exercice personnalisé : création et modification (UUID généré, collision refusée par le repository, D-71)
// -----------------------------------------------------------------------------------------------------------------------------------

interface FormProps {
  readonly data: TrainingData;
  readonly access: DataAccess;
  readonly ids: IdGenerator;
  readonly initial: CustomExercise | null;
  readonly onSaved: (exercise: CustomExercise) => void;
  readonly onCancel: () => void;
}

function CustomExerciseForm({ data, access, ids, initial, onSaved, onCancel }: FormProps) {
  const [name, setName] = useState(initial?.nameFr ?? '');
  const [aliases, setAliases] = useState(initial?.aliasesEn.join(', ') ?? '');
  const [muscle, setMuscle] = useState(initial?.muscles[0]?.id ?? data.content.muscles[0]?.id ?? 'chest');
  const [pattern, setPattern] = useState<ExercisePattern>(initial?.pattern ?? 'isolation');
  const [kind, setKind] = useState<ExerciseKind>(initial?.kind ?? 'isolation');
  const [metric, setMetric] = useState<ExerciseMetric>(initial?.metric ?? 'load-reps');
  const [repMin, setRepMin] = useState(String(initial?.defaultRepRange[0] ?? 8));
  const [repMax, setRepMax] = useState(String(initial?.defaultRepRange[1] ?? 12));
  const [rest, setRest] = useState(String(initial?.defaultRestSec ?? 90));
  const [equipment, setEquipment] = useState<readonly string[]>(initial?.equipment ?? []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Q-205 B : exercice modifié depuis l'ouverture : « Annuler » et un changement d'onglet demandent d'abord.
  const current = JSON.stringify([name, aliases, muscle, pattern, kind, metric, repMin, repMax, rest, [...equipment].sort()]);
  const [opened] = useState(current);
  const { guard, ask } = useLeaveGuard(current !== opened, 'exercise');

  async function save(): Promise<void> {
    const min = parseNumber(repMin);
    const max = parseNumber(repMax);
    const restSec = parseNumber(rest);
    const others = initial?.muscles.slice(1).filter((m) => m.id !== muscle) ?? [];
    const input: CustomExerciseInput = {
      id: initial?.id ?? ids.next(),
      nameFr: name.trim(),
      aliasesEn: aliases
        .split(',')
        .map((a) => a.trim())
        .filter((a) => a !== ''),
      muscles: [{ id: muscle, weight: 1 }, ...others],
      equipment,
      pattern,
      kind,
      metric,
      bodyweightFraction: initial?.bodyweightFraction ?? null,
      defaultRepRange: [min ?? Number.NaN, max ?? Number.NaN],
      defaultRestSec: restSec ?? Number.NaN,
      instructions: initial?.instructions ?? { setup: '', execution: '', mistakes: [] },
      media: null,
      strengthStandardKey: null,
    };
    const issues = validateCustomExercise(input).map((i) => i.code);
    if (issues.length > 0) {
      setError(issues.includes('name') ? tTraining('errorName') : issues.includes('rep-range') ? tTraining('errorRepRange') : issues.includes('rest') ? tTraining('errorRest') : tTraining('errorExercise'));
      return;
    }
    setBusy(true);
    try {
      const repo = await access.repos.exercises();
      const { id, ...patch } = input;
      onSaved(initial ? await repo.update(id, patch) : await repo.create(input));
    } catch (failure) {
      setError(failure instanceof RepositoryError && failure.code === 'conflict' ? tTraining('errorCollision') : tTraining('saveError'));
    } finally {
      setBusy(false);
    }
  }

  const toggleEquipment = (id: string, on: boolean): void => setEquipment((now) => (on ? [...now.filter((e) => e !== id), id] : now.filter((e) => e !== id)));

  return (
    <form
      className="ct-training__form"
      aria-labelledby="ct-custom-title"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {guard}
      <h2 id="ct-custom-title" className="ct-training__heading">
        {initial ? tTraining('customTitleEdit') : tTraining('customTitleNew')}
      </h2>
      <label className="ct-training__field">
        <span className="ct-training__label">{tTraining('name')}</span>
        <input className="ct-training__input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="ct-training__field">
        <span className="ct-training__label">{tTraining('aliases')}</span>
        <input className="ct-training__input" value={aliases} onChange={(e) => setAliases(e.target.value)} />
      </label>
      <label className="ct-training__field">
        <span className="ct-training__label">{tTraining('primaryMuscle')}</span>
        <select className="ct-training__input" value={muscle} onChange={(e) => setMuscle(e.target.value)}>
          {data.content.muscles.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nameFr}
            </option>
          ))}
        </select>
      </label>
      <label className="ct-training__field">
        <span className="ct-training__label">{tTraining('pattern')}</span>
        <select className="ct-training__input" value={pattern} onChange={(e) => setPattern(e.target.value as ExercisePattern)}>
          {EXERCISE_PATTERNS.map((p) => (
            <option key={p} value={p}>
              {tTraining(PATTERN_KEY[p])}
            </option>
          ))}
        </select>
      </label>
      <div className="ct-training__grid2">
        <label className="ct-training__field">
          <span className="ct-training__label">{tTraining('kind')}</span>
          <select className="ct-training__input" value={kind} onChange={(e) => setKind(e.target.value as ExerciseKind)}>
            {EXERCISE_KINDS.map((k) => (
              <option key={k} value={k}>
                {tTraining(KIND_KEY[k])}
              </option>
            ))}
          </select>
        </label>
        <label className="ct-training__field">
          <span className="ct-training__label">{tTraining('metric')}</span>
          <select className="ct-training__input" value={metric} onChange={(e) => setMetric(e.target.value as ExerciseMetric)}>
            {EXERCISE_METRICS.map((m) => (
              <option key={m} value={m}>
                {tTraining(METRIC_KEY[m])}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="ct-training__grid3">
        <label className="ct-training__field">
          <span className="ct-training__label">{tTraining('repMin')}</span>
          <input className="ct-training__input ct-training__num" inputMode="numeric" value={repMin} onChange={(e) => setRepMin(e.target.value)} />
        </label>
        <label className="ct-training__field">
          <span className="ct-training__label">{tTraining('repMax')}</span>
          <input className="ct-training__input ct-training__num" inputMode="numeric" value={repMax} onChange={(e) => setRepMax(e.target.value)} />
        </label>
        <label className="ct-training__field">
          <span className="ct-training__label">{tTraining('restSec')}</span>
          <input className="ct-training__input ct-training__num" inputMode="numeric" value={rest} onChange={(e) => setRest(e.target.value)} />
        </label>
      </div>
      <fieldset className="ct-training__fieldset">
        <legend className="ct-training__label">{tTraining('equipmentNeeded')}</legend>
        <div className="ct-training__checks">
          {data.content.equipment.map((item) => (
            <label key={item.id} className="ct-training__check">
              <input type="checkbox" checked={equipment.includes(item.id)} onChange={(e) => toggleEquipment(item.id, e.target.checked)} />
              <span>{item.nameFr}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {error && (
        <p className="ct-training__error" role="alert">
          {error}
        </p>
      )}
      <div className="ct-training__actions">
        <Button type="submit" disabled={busy}>
          {tTraining('saveExercise')}
        </Button>
        <Button variant="secondary" onClick={() => ask(onCancel)}>
          {tTraining('cancel')}
        </Button>
      </div>
    </form>
  );
}

// -----------------------------------------------------------------------------------------------------------------------------------
// Écran Bibliothèque
// -----------------------------------------------------------------------------------------------------------------------------------

type View = { readonly kind: 'list' } | { readonly kind: 'detail'; readonly id: string } | { readonly kind: 'form'; readonly id: string | null };

export interface LibraryViewProps {
  readonly data: TrainingData;
  readonly access: DataAccess;
  readonly ids: IdGenerator;
  readonly reload: () => Promise<void>;
}

export function LibraryView({ data, access, ids, reload }: LibraryViewProps) {
  const [view, setView] = useState<View>({ kind: 'list' });
  const [confirm, setConfirm] = useState<CustomExercise | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const layout = useLayout();

  const find = (id: string): Exercise | null => data.content.catalog.get(id) ?? data.customs.find((c) => c.id === id) ?? null;

  if (view.kind === 'form') {
    const initial = view.id === null ? null : (data.customs.find((c) => c.id === view.id) ?? null);
    return (
      <CustomExerciseForm
        data={data}
        access={access}
        ids={ids}
        initial={initial}
        onCancel={() => setView(initial ? { kind: 'detail', id: initial.id } : { kind: 'list' })}
        onSaved={(saved) => {
          void reload().then(() => {
            setMessage(tTraining('exerciseSaved'));
            setView({ kind: 'detail', id: saved.id });
          });
        }}
      />
    );
  }

  const shown = view.kind === 'detail' ? find(view.id) : null;
  const detail = shown ? (
    <ExerciseDetail
      key={shown.id}
      data={data}
      access={access}
      exercise={shown}
      onBack={() => {
        setMessage(null);
        setView({ kind: 'list' });
      }}
      onOpen={(e) => setView({ kind: 'detail', id: e.id })}
      onEdit={(e) => setView({ kind: 'form', id: e.id })}
      onDelete={setConfirm}
    />
  ) : null;
  const list = (
    <>
      <div className="ct-training__actions">
        <Button
          variant="secondary"
          onClick={() => {
            setMessage(null);
            setView({ kind: 'form', id: null });
          }}
        >
          {tTraining('newExercise')}
        </Button>
      </div>
      <ExerciseList data={data} mode="library" onSelect={(e) => setView({ kind: 'detail', id: e.id })} />
    </>
  );
  // ERGO-02 (aperçu PC-Fiche-apres) : sur le PC, la bibliothèque reste à gauche et la fiche s'ouvre à droite.
  const pc = layout === 'pc';
  return (
    <div className={pc ? 'ct-training__library ct-training__library--split' : 'ct-training__library'}>
      {message && (
        <p className="ct-training__message" role="status">
          {message}
        </p>
      )}
      {pc ? (
        <div className="ct-training__library-panes">
          <div className="ct-training__library-list">{list}</div>
          <div className="ct-training__library-sheet">{detail ?? <p className="ct-training__muted">{tTraining('sheetPick')}</p>}</div>
        </div>
      ) : (
        (detail ?? list)
      )}
      {confirm && (
        <ConfirmDialog
          title={tTraining('deleteExerciseTitle', { name: confirm.nameFr })}
          description={tTraining('deleteExerciseHint')}
          confirmLabel={tTraining('delete')}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const target = confirm;
            setConfirm(null);
            void (async () => {
              try {
                await (await access.repos.exercises()).softDelete(target.id);
                await reload();
                setMessage(tTraining('exerciseDeleted'));
                setView({ kind: 'list' });
              } catch {
                setMessage(tTraining('saveError'));
              }
            })();
          }}
        />
      )}
    </div>
  );
}
