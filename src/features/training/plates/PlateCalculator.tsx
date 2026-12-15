import { useId, useMemo, useState } from 'react';
import { barOptions, planPlates, type BarOption } from '../../../domain/training/plates';
import type { BarKind } from '../../../domain/training/config';
import type { Exercise, ProgressionEquipment } from '../../../domain/training/types';
import { formatNumber, parseNumber } from '../../../i18n/trainingText';
import { tPlates, type TrainingPlatesPlainKey } from '../../../i18n/trainingPlatesText';
import './Plates.css';

/**
 * SESS-01c puis PLATES-0330 (D-1024, § 13.2, § 14.3) : calculateur de disques, à la demande (séance, proposition, fiche d'exercice). Barres du
 * profil actif pour le matériel de l'exercice (sinon masse par défaut, dite), disques du profil et leur nombre (sinon jeu standard, dit), charge
 * la plus proche en dessous dite (« Au plus près »), barre guidée Smith sans poids à vide « à vérifier en salle » sans calcul.
 */

const KIND_KEYS: Readonly<Record<BarKind, TrainingPlatesPlainKey>> = { olympic: 'kindOlympic', ez: 'kindEz', hex: 'kindHex', straight: 'kindStraight', smith: 'kindSmith' };
const barName = (bar: BarOption): string => bar.name ?? tPlates(KIND_KEYS[bar.kind]);
function barLabel(bar: BarOption): string {
  if (bar.weightKg === null) return tPlates('barOptionUnknown', { name: barName(bar) });
  return tPlates(bar.source === 'default' ? 'barOptionDefault' : 'barOption', { name: barName(bar), kg: formatNumber(bar.weightKg) });
}

export interface PlateCalculatorProps {
  readonly exercise: Pick<Exercise, 'equipment'>;
  readonly profile: ProgressionEquipment | null;
  /** Charge totale proposée à l'ouverture ; null : à saisir. */
  readonly initialKg: number | null;
}

/** Exercice chargé en disques (barre, EZ, hexagonale, Smith) : sinon aucun accès au calculateur. */
export function hasPlates(exercise: Pick<Exercise, 'equipment'>): boolean {
  return barOptions(exercise.equipment, null).length > 0;
}

export function PlateCalculator({ exercise, profile, initialKg }: PlateCalculatorProps) {
  const id = useId();
  const inventory = profile?.inventory ?? null;
  const bars = useMemo(() => barOptions(exercise.equipment, inventory), [exercise.equipment, inventory]);
  const [total, setTotal] = useState(initialKg === null ? '' : formatNumber(initialKg));
  const [barIndex, setBarIndex] = useState(0);
  const bar = bars[barIndex] ?? bars[0];
  if (bar === undefined) return null;
  const totalKg = parseNumber(total);
  const plan = totalKg === null ? null : planPlates(totalKg, bar, inventory);
  const loading = plan?.loading ?? null;
  const side =
    loading === null
      ? null
      : loading.perSide.length === 0
        ? tPlates('barOnly')
        : tPlates('side', {
            plates: loading.perSide.map((p) => (p.count > 1 ? tPlates('itemCount', { count: p.count, kg: formatNumber(p.weightKg) }) : tPlates('item', { kg: formatNumber(p.weightKg) }))).join(tPlates('join')),
          });

  return (
    <div className="ct-plates" role="group" aria-label={tPlates('title')}>
      <div className="ct-plates__fields">
        <label className="ct-plates__field" htmlFor={`${id}-total`}>
          <span className="ct-plates__label">{tPlates('total')}</span>
          <input id={`${id}-total`} className="ct-plates__input" inputMode="decimal" autoComplete="off" value={total} onChange={(e) => setTotal(e.target.value)} />
        </label>
        <label className="ct-plates__field" htmlFor={`${id}-bar`}>
          <span className="ct-plates__label">{tPlates('bar')}</span>
          <select id={`${id}-bar`} className="ct-plates__input" value={String(barIndex)} onChange={(e) => setBarIndex(Number(e.target.value))}>
            {bars.map((b, i) => (
              <option key={`${b.kind}-${String(b.weightKg)}-${b.name ?? ''}`} value={String(i)}>
                {barLabel(b)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="ct-plates__result" aria-live="polite">
        {bar.weightKg === null && <p className="ct-plates__note">{tPlates('barUnknown')}</p>}
        {bar.source === 'default' && bar.weightKg !== null && <p className="ct-plates__note">{tPlates('barDefault', { name: barName(bar), kg: formatNumber(bar.weightKg) })}</p>}
        {plan?.status === 'below-bar' && <p className="ct-plates__note">{tPlates('belowBar')}</p>}
        {side !== null && <p className="ct-plates__side">{side}</p>}
        {plan?.status === 'nearest' && loading !== null && totalKg !== null && (
          <p className="ct-plates__note">{tPlates('nearest', { loaded: formatNumber(loading.loadedKg), total: formatNumber(totalKg) })}</p>
        )}
        {plan !== null && plan.status !== 'bar-unknown' && plan.toVerify && <p className="ct-plates__note">{tPlates('toVerify')}</p>}
      </div>
      {plan?.standard === true && <p className="ct-plates__note">{tPlates('standard')}</p>}
    </div>
  );
}

/** Bouton « Disques » qui ouvre et ferme le calculateur (fiche d'exercice, proposition) ; exercice sans barre : rien. */
export function PlatesDisclosure(props: PlateCalculatorProps) {
  const [open, setOpen] = useState(false);
  if (!hasPlates(props.exercise)) return null;
  return (
    <div className="ct-plates__disclosure">
      <button type="button" className="ct-plates__toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        {tPlates(open ? 'close' : 'open')}
      </button>
      {open && <PlateCalculator {...props} />}
    </div>
  );
}
