import { useEffect, useState } from 'react';
import { todayLocal } from '../../domain/clock';
import { formatInt, tNutrition } from '../../i18n/nutritionText';
import { tTodayPc } from '../../i18n/todayPcText';
import { MissingValue } from '../../ui/MissingValue';
import { logFailure } from '../../platform/desktop/log';
import { useAppContainer } from '../app/AppContainerContext';
import { useSyncedData } from '../sync/remoteChanges';
import { loadNutritionSnapshot, type NutritionSnapshot } from './useCases';
import '../app/TodayScreen.css';

/**
 * TODAY-0321 (D-1030) : détail « Macros et dépense » de la carte Nutrition d'Aujourd'hui (derrière ›) : les trois macros du jour avec leur
 * barre, puis la dépense estimée et sa base. Venu de la colonne droite PC (ERGO-02), maintenant sur les deux plateformes. Chargé à la demande à
 * l'ouverture de la ligne. Donnée manquante : « — » et sa raison, jamais un zéro.
 */
export function NutritionTodayDetails() {
  const container = useAppContainer();
  const { data, clock } = container;
  const [snapshot, setSnapshot] = useState<NutritionSnapshot | 'failed' | null>(null);
  const synced = useSyncedData(['meal_entry', 'nutrition_target', 'day_completeness', 'body_weight']);

  useEffect(() => {
    let live = true;
    loadNutritionSnapshot(data, todayLocal(clock)).then(
      (read) => {
        if (live) setSnapshot(read);
      },
      (error: unknown) => {
        logFailure('today-nutrition-details', error);
        if (live) setSnapshot('failed');
      },
    );
    return () => {
      live = false;
    };
  }, [data, clock, synced]);

  if (snapshot === null) return null;
  if (snapshot === 'failed') {
    return (
      <p className="ct-today__text" role="alert">
        {tNutrition('cardLoadFailed')}
      </p>
    );
  }
  const day = snapshot.days.find((d) => d.date === snapshot.today);
  const target = snapshot.target?.target ?? null;
  const tdee = snapshot.tdee;
  const macros = [
    { key: 'macroProtein', done: day?.proteinG ?? null, goal: target?.proteinG ?? null },
    { key: 'macroCarb', done: day?.carbG ?? null, goal: target?.carbG ?? null },
    { key: 'macroFat', done: day?.fatG ?? null, goal: target?.fatG ?? null },
  ] as const;
  return (
    <div className="ct-today__details">
      {target === null ? null : (
        <ul className="ct-today__macros" aria-label={tTodayPc('macrosLabel')}>
          {macros.map((m) => {
            const goal = m.goal ?? 0;
            const pct = m.done === null || goal <= 0 ? 0 : Math.max(0, Math.min(100, (m.done / goal) * 100));
            return (
              <li key={m.key} className="ct-today__macro">
                <span className="ct-today__macro-bar" aria-hidden="true">
                  <span className="ct-today__macro-fill" style={{ width: `${String(pct)}%` }} />
                </span>
                <span className="ct-today__macro-text">
                  <span className="ct-today__muted">{tTodayPc(m.key)}</span>{' '}
                  {m.done === null ? <MissingValue reason={tTodayPc('macroUnknown')} /> : tTodayPc('macroOf', { done: formatInt(m.done), target: formatInt(m.goal ?? 0) })}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <section aria-labelledby="ct-today-spend">
        <h3 id="ct-today-spend" className="ct-today__eyebrow ct-section-title">
          {tTodayPc('spendEyebrow')}
        </h3>
        {tdee.value === null ? (
          <p className="ct-today__text">
            <MissingValue reason={tTodayPc('spendMissing')} />
          </p>
        ) : (
          <>
            <p className="ct-today__text">
              <b className="ct-today__figure">{formatInt(tdee.value)}</b> <span className="ct-today__muted">{tTodayPc('spendUnit')}</span>
            </p>
            <p className="ct-today__muted">{tdee.basis === 'formula' ? tNutrition('tdeeBasisFormula') : tdee.basis === 'blend' ? tNutrition('tdeeBasisBlend', { pct: formatInt(tdee.weightMeasured * 100) }) : tNutrition('tdeeBasisMeasured')}</p>
          </>
        )}
      </section>
    </div>
  );
}
