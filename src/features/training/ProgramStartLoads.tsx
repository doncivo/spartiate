import { useEffect, useRef, useState } from 'react';
import type { IdGenerator } from '../../domain/id';
import { loadGrid, snapDown } from '../../domain/training/loadGrid';
import { prudentStartOneRmKg, startFields, startState, type StartField } from '../../domain/training/methodEngine';
import { prescribe } from '../../domain/training/prescribe';
import { prescriptionInputOf, routineLineTarget } from '../../domain/training/prescriptionInput';
import type { IsoDateTime } from '../../domain/types';
import type { DataAccess } from '../../db/repositories/dataAccess';
import { parseNumber, tTraining } from '../../i18n/trainingText';
import { Button } from '../../ui';
import { programMethodLines, programToRoutine, type StarterProgram } from './content';
import { bodyweightNow, loadPrescriptionContext } from './session/prescriptionContext';
import { logFailure } from '../../platform/desktop/log';
import { useAppContainer } from '../app/AppContainerContext';
import type { TrainingData } from './trainingState';

/**
 * PROG-0341 (Q-130 A, Q-91 B ; D-1286, D-1226) : liste « Charges de départ » d'un programme connu, avant la création de la routine. Un champ par état à
 * charge (TM, charge T1 / T2, charge linéaire), prérempli par le calcul (1RM estimé de l'app ; arrondi au matériel actif vers le bas), modifiable ;
 * vide : la charge se saisit à la première séance. Routine et états écrits dans une seule transaction. Bloc à la demande (jamais au départ).
 */
export interface ProgramStartLoadsProps {
  readonly data: TrainingData;
  readonly access: DataAccess;
  readonly ids: IdGenerator;
  readonly program: StarterProgram;
  readonly onCancel: () => void;
  readonly onCreated: (routineId: string, message: string) => Promise<void>;
}

const kgText = (n: number): string => String(n).replace('.', ',');

export function ProgramStartLoads({ data, access, ids, program, onCancel, onCreated }: ProgramStartLoadsProps) {
  const { clock } = useAppContainer();
  const nowMs = useRef(clock.nowMs()).current;
  const lines = programMethodLines(program);
  const share = typeof program.progression?.trainingMaxShare === 'number' ? program.progression.trainingMaxShare : null;
  const [fields, setFields] = useState<readonly StartField[] | null>(null);
  const [values, setValues] = useState<Readonly<Record<string, string>>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const creating = useRef(false);
  const exerciseOf = (id: string) => data.content.catalog.get(id) ?? data.allCustoms.find((c) => c.id === id);
  const keyOf = (f: StartField): string => `${f.slot}|${f.exerciseId}`;

  useEffect(() => {
    let alive = true;
    void (async () => {
      const oneRm = new Map<string, number | null>();
      let failed = false;
      // Q-146 A (D-1320) : sans historique, départ prudent du § 11.3 (sexe, niveau et poids du profil ; inconnus : le plus prudent).
      const who = await (async () => {
        try {
          const profile = await (await access.repos.profile()).get();
          return { sex: profile?.sex ?? null, experience: profile?.experience ?? null, bodyweightKg: await bodyweightNow(access) };
        } catch (error) {
          logFailure('training', error);
          failed = true;
          return { sex: null, experience: null, bodyweightKg: null };
        }
      })();
      for (const id of new Set(lines.map((l) => (l.method.kind === 'wendler-supplemental' || l.method.kind === 'percent-sets' ? l.method.tmOf : l.exerciseId)))) {
        try {
          const exercise = exerciseOf(id);
          const context = await loadPrescriptionContext(access, id, exercise, (x) => exerciseOf(x)?.muscles ?? []);
          const p = prescribe(prescriptionInputOf({ exerciseId: id, exercise, context, equipment: data.active, target: routineLineTarget({ sets: 1, repMin: 5, repMax: 5 }, null), now: new Date(nowMs).toISOString() as IsoDateTime, recovery: null, deload: false, positionRank: 1 }));
          oneRm.set(id, p.estimated1rmKg ?? (exercise === undefined ? null : prudentStartOneRmKg(exercise, who)));
        } catch {
          failed = true;
          oneRm.set(id, null);
        }
      }
      if (!alive) return;
      const list = startFields(lines, (id) => oneRm.get(id) ?? null, { trainingMax: share });
      const initial: Record<string, string> = {};
      for (const f of list) {
        const exercise = exerciseOf(f.exerciseId);
        const grid = exercise === undefined ? null : (loadGrid(exercise.equipment, data.active)?.loads ?? null);
        // Charge de travail arrondie au matériel vers le bas (étape 7 du § 11.2) ; une TM reste brute, au demi-kilo inférieur.
        const kg = f.suggestedKg === null ? null : f.kind === 'load' && grid !== null && grid.length > 0 ? snapDown(f.suggestedKg, grid) : Math.floor(f.suggestedKg * 2) / 2;
        initial[keyOf(f)] = kg === null ? '' : kgText(kg);
      }
      setFields(list);
      setValues(initial);
      if (failed) setNotice(tTraining('startLoadsReadError'));
    })();
    return () => {
      alive = false;
    };
  }, [program.id]); // eslint-disable-line react-hooks/exhaustive-deps -- calcul fait une fois par programme ouvert

  const labelOf = (f: StartField): string => {
    const exercise = exerciseOf(f.exerciseId)?.nameFr ?? f.exerciseId;
    if (f.slot === 'tm') return tTraining('startLoadTm', { exercise });
    if (f.slot === 'linear') return tTraining('startLoadLinear', { exercise });
    return tTraining('startLoadTier', { exercise, tier: f.slot });
  };

  const create = async (): Promise<void> => {
    if (fields === null || creating.current) return;
    const parsed: { field: StartField; kg: number | null }[] = [];
    for (const f of fields) {
      const text = values[keyOf(f)] ?? '';
      const kg = text.trim() === '' ? null : parseNumber(text);
      if (text.trim() !== '' && (kg === null || !(kg > 0) || kg > 1000)) {
        setError(tTraining('startLoadsInvalid'));
        return;
      }
      parsed.push({ field: f, kg });
    }
    creating.current = true;
    setBusy(true);
    setError(null);
    try {
      const routine = programToRoutine(program, data.content.catalog, ids);
      await access.transaction(async (repos) => {
        await (await repos.trainingRoutines()).create(routine);
        const methods = await repos.programMethods();
        for (const { field, kg } of parsed) {
          const state = startState(field, kg);
          if (state !== null) await methods.save(routine.id, state);
        }
      });
      await onCreated(routine.id, tTraining('programAdded', { name: program.name }));
    } catch {
      setError(tTraining('saveError'));
    } finally {
      creating.current = false;
      setBusy(false);
    }
  };

  return (
    <section className="ct-training__card ct-flat" aria-labelledby="ct-start-loads-title">
      <h2 id="ct-start-loads-title" className="ct-training__subheading">
        {tTraining('startLoadsTitle')}
      </h2>
      <p className="ct-training__muted">{program.name}</p>
      <p className="ct-training__muted">{tTraining('startLoadsHint')}</p>
      {fields === null ? (
        <p className="ct-training__muted" role="status">
          {tTraining('loading')}
        </p>
      ) : (
        <div className="ct-training__fields">
          {fields.map((f) => (
            <label key={keyOf(f)} className="ct-training__field">
              <span className="ct-training__label">{labelOf(f)}</span>
              <input className="ct-training__input ct-training__num" inputMode="decimal" value={values[keyOf(f)] ?? ''} onChange={(e) => setValues((now) => ({ ...now, [keyOf(f)]: e.target.value }))} />
            </label>
          ))}
        </div>
      )}
      {notice && (
        <p className="ct-training__message" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="ct-training__error" role="alert">
          {error}
        </p>
      )}
      <div className="ct-training__actions">
        <Button disabled={busy || fields === null} onClick={() => void create()}>
          {tTraining('startLoadsCreate')}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          {tTraining('cancel')}
        </Button>
      </div>
    </section>
  );
}
