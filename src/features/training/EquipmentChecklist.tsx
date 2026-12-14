import { tTraining } from '../../i18n/trainingText';
import type { EquipmentEntry } from './content';

/** Familles du catalogue (champ `family`) rangées en six groupes d'affichage (PLUS-0324, D-1020). */
const GROUP_OF: Readonly<Record<string, 'bars' | 'weights' | 'machines' | 'cables' | 'benches' | 'accessories'>> = {
  barre: 'bars',
  disque: 'bars',
  haltère: 'weights',
  kettlebell: 'weights',
  machine: 'machines',
  poulie: 'cables',
  banc: 'benches',
  rack: 'benches',
};
const ORDER = ['bars', 'weights', 'machines', 'cables', 'benches', 'accessories'] as const;
const LABEL: Readonly<Record<(typeof ORDER)[number], () => string>> = {
  bars: () => tTraining('equipmentGroup_bars'),
  weights: () => tTraining('equipmentGroup_weights'),
  machines: () => tTraining('equipmentGroup_machines'),
  cables: () => tTraining('equipmentGroup_cables'),
  benches: () => tTraining('equipmentGroup_benches'),
  accessories: () => tTraining('equipmentGroup_accessories'),
};

/**
 * Cases à cocher du matériel regroupées par famille (Barres, Haltères et kettlebells, Machines, Poulies, Bancs, Accessoires), repliées, avec
 * le compteur « 12 sur 28 » (tout) et « 2 sur 6 » (par famille). Même catalogue, mêmes identifiants : rien n'est retiré.
 */
export function EquipmentChecklist({ items, checked, onToggle }: { readonly items: readonly EquipmentEntry[]; readonly checked: readonly string[]; readonly onToggle: (id: string, on: boolean) => void }) {
  const groups = ORDER.map((group) => ({ group, items: items.filter((item) => (GROUP_OF[item.family] ?? 'accessories') === group) })).filter((g) => g.items.length > 0);
  const total = items.filter((item) => checked.includes(item.id)).length;
  return (
    <div className="ct-training__checklist">
      <p className="ct-training__muted ct-training__num">{tTraining('equipmentCount', { n: total, total: items.length })}</p>
      {groups.map(({ group, items: members }) => (
        <details key={group} className="ct-training__checkGroup">
          <summary>
            {LABEL[group]()} · {tTraining('equipmentCount', { n: members.filter((item) => checked.includes(item.id)).length, total: members.length })}
          </summary>
          <div className="ct-training__checks">
            {members.map((item) => (
              <label key={item.id} className="ct-training__check">
                <input type="checkbox" checked={checked.includes(item.id)} onChange={(e) => onToggle(item.id, e.target.checked)} />
                <span>{item.nameFr}</span>
              </label>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}
