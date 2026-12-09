import { useEffect, useId, useState } from 'react';
import type { TunableKey } from '../../../domain/training/config';
import { TUNABLE_FIELDS, overridesFromForm, tunableDisplay, type TuningForm } from '../../../domain/training/tuning';
import type { Exercise } from '../../../domain/training/types';
import type { DataAccess } from '../../../db/repositories/dataAccess';
import { logFailure } from '../../../platform/desktop/log';
import { formatNumber, parseNumber } from '../../../i18n/trainingText';
import { tTuning } from '../../../i18n/trainingTuningText';
import { InfoTip } from '../../../ui/InfoTip';
import { Button, SectionTitle } from '../../../ui';

/**
 * MOTEUR-0307 (PRD § 11 « constantes ajustables par exercice », D-902) : réglages du moteur d'un exercice, dans sa fiche. Bloc à la demande
 * (import dynamique, catalogue de textes chargé avec lui). Fermé par défaut ; un champ par constante de `TUNABLE_BOUNDS`, vide = valeur du
 * moteur. Écrit `progression_profile.config_overrides` par le repository (stockage DATA-0293, D-569 ; publié par son déclencheur) ; la séance
 * et la carte « Séance du jour » les passent au moteur (`configOverridesOf`). Rien n'est écrit sans « Enregistrer ».
 */

type Texts = Readonly<Record<TunableKey, string>>;
const empty = (): Texts => Object.fromEntries(TUNABLE_FIELDS.map((f) => [f.key, ''])) as Texts;
type Message = { readonly kind: 'status' | 'alert'; readonly text: string } | null;

export function ProgressionTuning({ access, exercise }: { readonly access: DataAccess; readonly exercise: Pick<Exercise, 'id'> }) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Texts>(empty);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [invalid, setInvalid] = useState<readonly TunableKey[]>([]);
  const panelId = useId();

  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    void (async () => {
      try {
        const stored = await (await access.repos.progression()).configOverrides(exercise.id);
        if (!live) return;
        setValues(
          Object.fromEntries(
            TUNABLE_FIELDS.map((f) => {
              const value = stored[f.key];
              return [f.key, value === undefined ? '' : formatNumber(tunableDisplay(f.key, value))];
            }),
          ) as Texts,
        );
      } catch (error) {
        logFailure('training', error);
        if (live) setMessage({ kind: 'alert', text: tTuning('loadError') });
      }
    })();
    return () => {
      live = false;
    };
  }, [open, access, exercise.id]);

  async function write(overrides: Partial<Record<TunableKey, number>>, done: string): Promise<boolean> {
    setBusy(true);
    try {
      await access.transaction(async (repos) => (await repos.progression()).saveConfigOverrides(exercise.id, overrides));
      setMessage({ kind: 'status', text: done });
      return true;
    } catch (error) {
      logFailure('training', error);
      setMessage({ kind: 'alert', text: tTuning('writeError') });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save(): Promise<void> {
    const form: Partial<Record<TunableKey, number | null>> = {};
    const unreadable: TunableKey[] = [];
    for (const f of TUNABLE_FIELDS) {
      const text = values[f.key].trim();
      if (text === '') continue;
      const n = parseNumber(text);
      if (n === null) unreadable.push(f.key);
      else form[f.key] = n;
    }
    const result = overridesFromForm(form as TuningForm);
    const bad = [...unreadable, ...(result.ok ? [] : result.invalid)];
    setInvalid(bad);
    if (bad.length > 0 || !result.ok) {
      setMessage({ kind: 'alert', text: tTuning('invalid', { fields: TUNABLE_FIELDS.filter((f) => bad.includes(f.key)).map((f) => tTuning(f.key)).join(tTuning('invalidJoin')) }) });
      return;
    }
    await write(result.overrides, tTuning('saved'));
  }

  async function reset(): Promise<void> {
    setInvalid([]);
    if (await write({}, tTuning('resetDone'))) setValues(empty());
  }

  return (
    <section className="ct-sheet__section" aria-label={tTuning('title')}>
      <SectionTitle level={3}>
        <button type="button" className="ct-training__link" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)}>
          {tTuning('title')}
        </button>
      </SectionTitle>
      {open ? (
        <div id={panelId}>
          <InfoTip subject={tTuning('title')} text={tTuning('hint')} />
          {TUNABLE_FIELDS.map((f) => {
            const hintId = `${panelId}-${f.key}`;
            return (
              <div key={f.key}>
              <label className="ct-session__field">
                <span className="ct-training__label">{tTuning(f.key)}</span>
                <input
                  className="ct-session__input ct-training__num"
                  inputMode="decimal"
                  autoComplete="off"
                  aria-describedby={hintId}
                  aria-invalid={invalid.includes(f.key) ? true : undefined}
                  value={values[f.key]}
                  disabled={busy}
                  onChange={(e) => setValues((now) => ({ ...now, [f.key]: e.target.value }))}
                />
              </label>
                <span id={hintId} className="ct-training__muted ct-training__num">
                  {tTuning('defaultRange', { value: formatNumber(f.defaultValue), min: formatNumber(f.min), max: formatNumber(f.max) })}
                </span>
              </div>
            );
          })}
          <div className="ct-training__actions">
            <Button disabled={busy} onClick={() => void save()}>
              {tTuning('save')}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => void reset()}>
              {tTuning('reset')}
            </Button>
          </div>
          {message === null ? null : message.kind === 'alert' ? (
            <p className="ct-training__error" role="alert">
              {message.text}
            </p>
          ) : (
            <p role="status">{message.text}</p>
          )}
        </div>
      ) : null}
    </section>
  );
}

export default ProgressionTuning;
