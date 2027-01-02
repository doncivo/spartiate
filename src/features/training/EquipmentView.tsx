import { useEffect, useRef, useState } from 'react';
import { BARBELL_NAME_MAX, EQUIPMENT_LIST_MAX, EQUIPMENT_PROFILE_KINDS, exceedsLegacyLists, isVestKg, LEGACY_EQUIPMENT_ID_LIST_MAX, type EquipmentIssue, parsePlateList, parseWeightList, validateEquipmentProfile, VEST_KG_MAX, VEST_KG_MIN, type EquipmentInventory, type EquipmentProfileKind, type StackRange } from '../../domain/training';
import type { IdGenerator } from '../../domain/id';
import { WEIGHTED_VEST_ID } from '../../domain/training/prescribe';
import type { DataAccess } from '../../db/repositories/dataAccess';
import { formatNumber, parseNumber, tTraining, type TrainingTextKey, type TrainingPlainKey } from '../../i18n/trainingText';
import { EquipmentChecklist } from './EquipmentChecklist';
import { useLeaveGuard } from '../app/LeaveGuard';
import { Button, ConfirmDialog, SectionTitle, SegmentedControl, Switch } from '../../ui';
import { duplicateEmbeddedProfile } from './content';
import { PROFILE_KIND_KEY } from './labels';
import { setActiveProfile, type AnyProfile, type PersonalProfile, type TrainingData } from './trainingState';
import { SEP } from '../../i18n/units';

/**
 * Écran « Matériel » (§ 14.3, maquette PC-Materiel) : profils embarqués (lecture seule, à dupliquer) et personnels (modifiables, publiés), profil
 * actif de CET appareil (réglage local). Les valeurs marquées « à vérifier en salle » le sont en texte, jamais par la seule couleur.
 */

const INCREMENT_KEYS = [
  ['barbell', 'incrementBarbell'],
  ['dumbbell', 'incrementDumbbell'],
  ['kettlebell', 'incrementKettlebell'],
  ['machine', 'incrementMachine'],
  ['cable', 'incrementCable'],
] as const satisfies readonly (readonly [string, TrainingTextKey])[];

const kg = (n: number): string => tTraining('kg', { n: formatNumber(n) });
/** « 4 à 20 kg » seulement si la liste a au moins 3 poids à écart constant ; sinon la liste exacte (jamais une plage qui cache des trous). */
function kettlebellsText(weights: readonly number[]): string {
  const sorted = [...weights].sort((a, b) => a - b);
  const step = (sorted[1] ?? 0) - (sorted[0] ?? 0);
  const continuous = sorted.length >= 3 && sorted.every((w, i) => i === 0 || Math.abs(w - (sorted[i - 1] as number) - step) < 1e-9);
  if (continuous) return tTraining('equipmentKettlebellRange', { min: formatNumber(sorted[0] as number), max: formatNumber(sorted[sorted.length - 1] as number) });
  return tTraining('equipmentKettlebellList', { list: sorted.map(formatNumber).join(' ; ') });
}
/** EQUIP-0302 (D-674) : gilet lesté du catalogue du matériel (identifiant du moteur). */
const VEST_ID = WEIGHTED_VEST_ID;
const vestChecked = (inv: Pick<EquipmentInventory, 'available' | 'forced'>): boolean => inv.available.includes(VEST_ID) || inv.forced.includes(VEST_ID);
const range = (r: StackRange): string => tTraining('rangeKg', { min: formatNumber(r.minKg), max: formatNumber(r.maxKg), step: formatNumber(r.stepKg) });

function VerifyTag({ show }: { readonly show: boolean }) {
  return show ? <span className="ct-training__badge ct-training__badge--warn">{tTraining('toVerify')}</span> : null;
}

function verifyLabel(key: string): string {
  if (key.startsWith('barbell:')) return key.slice('barbell:'.length);
  const known: Readonly<Record<string, TrainingPlainKey>> = { plates: 'platesCountUnknown', dumbbells: 'dumbbells', kettlebells: 'kettlebells', machines: 'machines', cables: 'cables' };
  const k = known[key];
  return k ? tTraining(k) : key;
}

/** Ligne « libellé · valeur » d'un bloc du profil (aperçu PC-Materiel-apres), valeur en chiffres tabulaires, « à vérifier » en texte. */
function Row({ label, value, verify = false }: { readonly label: string; readonly value: string; readonly verify?: boolean }) {
  return (
    <div className="ct-equipment__row">
      <dt>{label}</dt>
      <dd>
        <span className="ct-training__num">{value}</span> <VerifyTag show={verify} />
      </dd>
    </div>
  );
}

/**
 * ERGO-02 (aperçu PC-Materiel-apres) : profil ouvert à plat, sans cartes. Trois colonnes (barres ; haltères et kettlebells ; crans), disques par
 * côté de barre en barres proportionnelles, machines à stack et poulies, matériel disponible. Une donnée absente : « Aucun ».
 */
function Inventory({ data, profile }: { readonly data: TrainingData; readonly profile: AnyProfile }) {
  const inv = profile.inventory;
  const check = new Set(inv.toVerify ?? []);
  const names = new Map(data.content.equipment.map((e) => [e.id, e]));
  const families = new Map<string, string[]>();
  for (const id of inv.available) {
    const entry = names.get(id);
    const family = entry?.family ?? '';
    families.set(family, [...(families.get(family) ?? []), entry?.nameFr ?? id]);
  }
  const machinesRange = profile.origin === 'embedded' ? profile.machinesRange : null;
  const heaviestPlate = Math.max(1, ...inv.platesPerSideKg.map((p) => p.weightKg));
  const platesUnknown = check.has('plates');
  const increments = INCREMENT_KEYS.filter(([key]) => profile.increments[key] !== undefined);
  const stacks = [
    ...inv.machines.map((m) => ({ key: `m-${m.equipmentId}`, label: names.get(m.equipmentId)?.nameFr ?? m.equipmentId, value: range({ minKg: m.stackMinKg, maxKg: m.stackMaxKg, stepKg: m.stepKg }) })),
    ...(inv.machines.length === 0 && machinesRange ? [{ key: 'machines', label: tTraining('machines'), value: range(machinesRange) }] : []),
    ...inv.cables.map((c, i) => ({ key: `c-${String(i)}`, label: tTraining('cables'), value: range(c) })),
  ];
  return (
    <div className="ct-training__inventory">
      <div className="ct-equipment__columns">
        <section className="ct-equipment__block">
          <SectionTitle level={3}>{tTraining('barbells')}</SectionTitle>
          {inv.barbells.length === 0 ? (
            <p className="ct-training__muted">{tTraining('none')}</p>
          ) : (
            <dl className="ct-equipment__rows">
              {inv.barbells.map((b) => (
                <Row key={`${b.type}-${String(b.weightKg)}`} label={b.type} value={kg(b.weightKg)} verify={check.has(`barbell:${b.type}`)} />
              ))}
            </dl>
          )}
          {[...check].filter((k) => k.startsWith('barbell:') && !inv.barbells.some((b) => `barbell:${b.type}` === k)).map((k) => (
            <p key={k}>
              {verifyLabel(k)} <VerifyTag show />
            </p>
          ))}
        </section>
        <section className="ct-equipment__block">
          <SectionTitle level={3}>{tTraining('equipmentDumbbellsKettlebells')}</SectionTitle>
          <dl className="ct-equipment__rows">
            <Row label={tTraining('dumbbells')} value={inv.dumbbells ? tTraining('equipmentDumbbellRange', { min: formatNumber(inv.dumbbells.minKg), max: formatNumber(inv.dumbbells.maxKg) }) : tTraining('none')} verify={check.has('dumbbells')} />
            {inv.dumbbells ? <Row label={tTraining('equipmentStep')} value={kg(inv.dumbbells.stepKg)} /> : null}
            <Row label={tTraining('kettlebells')} value={inv.kettlebellsKg.length === 0 ? tTraining('none') : inv.kettlebellsKg.length === 1 ? kg(inv.kettlebellsKg[0] as number) : kettlebellsText(inv.kettlebellsKg)} verify={check.has('kettlebells')} />
            {vestChecked(inv) ? <Row label={names.get(VEST_ID)?.nameFr ?? VEST_ID} value={profile.origin === 'personal' && profile.vestKg !== null ? kg(profile.vestKg) : tTraining('vestWeightUnset')} /> : null}
          </dl>
        </section>
        <section className="ct-equipment__block">
          <SectionTitle level={3}>{tTraining('equipmentIncrements')}</SectionTitle>
          {increments.length === 0 ? (
            <p className="ct-training__muted">{tTraining('none')}</p>
          ) : (
            <dl className="ct-equipment__rows">
              {increments.map(([key, label]) => (
                <Row key={key} label={tTraining(label)} value={formatNumber(profile.increments[key] ?? 0)} />
              ))}
            </dl>
          )}
          {inv.bodyweight ? <p className="ct-training__muted">{tTraining('bodyweightYes')}</p> : null}
        </section>
      </div>
      <section className="ct-equipment__block">
        <SectionTitle level={3} id={`ct-plates-${profile.id}`}>
          {tTraining('equipmentPlates')}
        </SectionTitle>
        {inv.platesPerSideKg.length === 0 ? (
          <p className="ct-training__muted">{tTraining('none')}</p>
        ) : (
          <ul className="ct-equipment__plates" aria-labelledby={`ct-plates-${profile.id}`}>
            {inv.platesPerSideKg.map((p) => (
              <li key={p.weightKg} className="ct-equipment__plate">
                <span className="ct-equipment__plate-bar" aria-hidden="true" style={{ blockSize: `${(1.5 + 6 * (p.weightKg / heaviestPlate)).toFixed(2)}rem` }} />
                <span className="ct-training__num">{tTraining('equipmentPlate', { n: formatNumber(p.weightKg) })}</span>
                {platesUnknown ? null : <span className="ct-training__muted ct-training__num">{tTraining('equipmentPlateCount', { n: p.count })}</span>}
              </li>
            ))}
          </ul>
        )}
        {platesUnknown ? (
          <p className="ct-training__muted">
            {tTraining('platesCountUnknown')} : {tTraining('equipmentPlateCountUnknown')} <VerifyTag show />
          </p>
        ) : null}
      </section>
      <section className="ct-equipment__block">
        <SectionTitle level={3}>{tTraining('equipmentStacks')}</SectionTitle>
        {stacks.length === 0 ? (
          <p className="ct-training__muted">{tTraining('none')}</p>
        ) : (
          <dl className="ct-equipment__rows">
            {stacks.map((s) => (
              <Row key={s.key} label={s.label} value={s.value} />
            ))}
          </dl>
        )}
        {check.has('machines') || check.has('cables') ? (
          <p className="ct-training__muted">
            {[check.has('machines') ? tTraining('machines') : null, check.has('cables') ? tTraining('cables') : null].filter((x) => x !== null).join(', ')} <VerifyTag show />
          </p>
        ) : null}
      </section>
      <section className="ct-equipment__block">
        <SectionTitle level={3}>{tTraining('availableEquipment')}</SectionTitle>
        {[...families.values()].map((list) => (
          <p key={list.join('|')}>{list.join(', ')}</p>
        ))}
      </section>
    </div>
  );
}

/**
 * EQUIP-0302 (D-796) : raison nommée de chaque refus de la validation du profil. Table EXHAUSTIVE sur l'union des codes : un code ajouté sans
 * texte est une erreur de typage. `names` : matériel à la fois forcé et interdit.
 */
const ISSUE_TEXT: Readonly<Record<EquipmentIssue['code'], (names: string) => string>> = {
  'name-empty': () => tTraining('errorProfileName'),
  kind: () => tTraining('errorProfileKind'),
  ids: () => tTraining('errorProfileIds'),
  'forced-forbidden': (names) => tTraining('errorProfileForcedForbidden', { names }),
  dumbbells: () => tTraining('errorProfileDumbbells'),
  cables: () => tTraining('errorProfileCables', { max: String(EQUIPMENT_LIST_MAX) }),
  machines: () => tTraining('errorProfileMachines', { max: String(EQUIPMENT_LIST_MAX) }),
  kettlebells: () => tTraining('errorProfileKettlebells', { max: String(EQUIPMENT_LIST_MAX) }),
  barbells: () => tTraining('errorProfileBarbells', { name: String(BARBELL_NAME_MAX), max: String(EQUIPMENT_LIST_MAX) }),
  plates: () => tTraining('errorProfilePlates', { max: String(EQUIPMENT_LIST_MAX) }),
  increment: () => tTraining('errorProfileIncrement'),
  vest: () => tTraining('errorVestWeight', { min: formatNumber(VEST_KG_MIN), max: formatNumber(VEST_KG_MAX) }),
};

const listText = (values: readonly number[]): string => values.map(formatNumber).join(' ; ');

/** SEANCE-0292 (C-066) : liste lue par le domaine (`parseWeightList`) ; refus : message qui nomme l'élément fautif. */
type ListRead = { readonly values: readonly number[] | null; readonly error: string | null };
const listError = (issue: 'invalid' | 'separator' | 'duplicate', item: string): string | null =>
  issue === 'separator' ? tTraining('errorWeightSeparator', { item }) : issue === 'duplicate' ? tTraining('errorWeightDuplicate', { item }) : null;
function parseList(text: string): ListRead {
  const read = parseWeightList(text);
  return read.ok ? { values: read.values, error: null } : { values: null, error: listError(read.issue, read.item) };
}

/** SEANCE-0292 (C-081) : disques par côté avec leur nombre (« 20 × 4 ; 10 »), relus tels quels. */
type Plates = readonly { readonly weightKg: number; readonly count: number }[];
const platesText = (plates: Plates): string =>
  plates.map((p) => (p.count > 1 ? tTraining('plateWithCount', { n: formatNumber(p.weightKg), count: p.count }) : formatNumber(p.weightKg))).join(' ; ');
function parsePlates(text: string): { readonly plates: Plates | null; readonly error: string | null } {
  const read = parsePlateList(text);
  return read.ok ? { plates: read.plates, error: null } : { plates: null, error: listError(read.issue, read.item) };
}

interface EditProps {
  readonly data: TrainingData;
  readonly access: DataAccess;
  readonly profile: PersonalProfile;
  readonly onDone: (saved: boolean) => void;
  readonly onDirty: (dirty: boolean) => void;
}

function ProfileForm({ data, access, profile, onDone, onDirty }: EditProps) {
  const inv = profile.inventory;
  const [name, setName] = useState(profile.name);
  const [kind, setKind] = useState<EquipmentProfileKind>(profile.kind);
  const [bodyweight, setBodyweight] = useState(inv.bodyweight);
  const [available, setAvailable] = useState<readonly string[]>(inv.available);
  const [dMin, setDMin] = useState(inv.dumbbells ? formatNumber(inv.dumbbells.minKg) : '');
  const [dMax, setDMax] = useState(inv.dumbbells ? formatNumber(inv.dumbbells.maxKg) : '');
  const [dStep, setDStep] = useState(inv.dumbbells ? formatNumber(inv.dumbbells.stepKg) : '');
  const [plates, setPlates] = useState(platesText(inv.platesPerSideKg));
  const [kettlebells, setKettlebells] = useState(listText(inv.kettlebellsKg));
  const [increments, setIncrements] = useState<Readonly<Record<string, string>>>(Object.fromEntries(INCREMENT_KEYS.map(([key]) => [key, profile.increments[key] === undefined ? '' : formatNumber(profile.increments[key])])));
  const [toVerify, setToVerify] = useState<readonly string[]>(inv.toVerify ?? []);
  // SEANCE-0292 (§ 14.3 b) : matériel forcé (toujours proposé) et interdit (jamais proposé), modifiables ; les deux à la fois : refusé.
  const [forced, setForced] = useState<readonly string[]>(inv.forced);
  const [forbidden, setForbidden] = useState<readonly string[]>(inv.forbidden);
  // EQUIP-0302 (D-674) : poids du gilet, saisi quand le gilet est coché (disponible ou forcé) ; décoché, la valeur enregistrée est gardée.
  const [vest, setVest] = useState(typeof profile.vestKg === 'number' ? formatNumber(profile.vestKg) : '');
  const showVest = vestChecked({ available, forced }) && !forbidden.includes(VEST_ID);
  const [error, setError] = useState<string | null>(null);
  // Q-205 B : profil modifié depuis l'ouverture, dit à l'écran qui porte la liste des profils (il demande avant de fermer le formulaire).
  const current = JSON.stringify([name, kind, bodyweight, [...available].sort(), dMin, dMax, dStep, plates, kettlebells, increments, [...toVerify].sort(), [...forced].sort(), [...forbidden].sort(), vest]);
  const [opened] = useState(current);
  const dirty = current !== opened;
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);

  async function save(): Promise<void> {
    const plateRead = parsePlates(plates);
    const kbRead = parseList(kettlebells);
    const plateList = plateRead.plates;
    const kbList = kbRead.values;
    const anyDumbbell = [dMin, dMax, dStep].some((t) => t.trim() !== '');
    const dumbbells = anyDumbbell ? { minKg: parseNumber(dMin) ?? Number.NaN, maxKg: parseNumber(dMax) ?? Number.NaN, stepKg: parseNumber(dStep) ?? Number.NaN } : null;
    const inc: Record<string, number> = {};
    let badIncrement = false;
    for (const [key] of INCREMENT_KEYS) {
      const text = increments[key] ?? '';
      if (text.trim() === '') continue;
      const value = parseNumber(text);
      if (value === null) badIncrement = true;
      else inc[key] = value;
    }
    const inventory: EquipmentInventory = {
      ...inv,
      available,
      bodyweight,
      dumbbells,
      platesPerSideKg: plateList ?? [],
      kettlebellsKg: kbList ?? [],
      toVerify,
      forced,
      forbidden,
    };
    const vestText = vest.trim();
    const vestKg = vestText === '' ? null : parseNumber(vestText);
    if (showVest && vestText !== '' && (vestKg === null || !isVestKg(vestKg))) {
      setError(tTraining('errorVestWeight', { min: formatNumber(VEST_KG_MIN), max: formatNumber(VEST_KG_MAX) }));
      return;
    }
    const input = { name: name.trim(), kind, inventory, increments: inc, ...(showVest ? { vestKg } : {}) };
    const issues = validateEquipmentProfile(input);
    if (plateList === null || kbList === null || badIncrement || issues.length > 0) {
      const names = new Map(data.content.equipment.map((e) => [e.id, e.nameFr]));
      const clash = forced.filter((id) => forbidden.includes(id)).map((id) => names.get(id) ?? id).join(', ');
      const reason = (issue: EquipmentIssue): string => ISSUE_TEXT[issue.code](clash);
      const reasons = [plateRead.error, kbRead.error, badIncrement ? tTraining('errorProfileIncrement') : null, ...issues.map(reason)].filter((r): r is string => r !== null);
      setError([...new Set(reasons)].join(' ') || tTraining('errorProfile'));
      return;
    }
    try {
      const repo = await access.repos.equipmentProfiles();
      // EQUIP-0302 (D-796) : un appareil plus ancien lirait vide une liste plus longue et l'écraserait : refus nommé, rien d'écrit.
      if (exceedsLegacyLists(inventory) && (await repo.longListsBlocked())) {
        setError(tTraining('errorProfileOlderDevice', { max: String(LEGACY_EQUIPMENT_ID_LIST_MAX) }));
        return;
      }
      await repo.update(profile.id, input);
      onDone(true);
    } catch (failure) {
      // EQUIP-0302 (D-796) : refus du dépôt nommé ; seule une écriture qui échoue vraiment dit « Enregistrement impossible ».
      const code = (failure as { readonly code?: unknown } | null)?.code;
      setError(code === 'not-found' ? tTraining('errorProfileGone') : code === 'invalid' ? tTraining('errorProfileRejected') : tTraining('saveError'));
    }
  }

  return (
    <form
      className="ct-training__form"
      aria-labelledby="ct-profile-form-title"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <h2 id="ct-profile-form-title" className="ct-training__heading">
        {tTraining('editProfile')}
      </h2>
      <label className="ct-training__field">
        <span className="ct-training__label">{tTraining('profileName')}</span>
        <input className="ct-training__input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="ct-training__field">
        <span className="ct-training__label">{tTraining('profileKind')}</span>
        <SegmentedControl label={tTraining('profileKind')} value={kind} onChange={setKind} options={EQUIPMENT_PROFILE_KINDS.map((k) => ({ value: k, label: tTraining(PROFILE_KIND_KEY[k]) }))} />
      </div>
      <div className="ct-training__switch-row">
        <span>{tTraining('bodyweightYes')}</span>
        <Switch checked={bodyweight} onChange={setBodyweight} label={tTraining('bodyweightYes')} />
      </div>
      <div className="ct-training__grid3">
        <label className="ct-training__field">
          <span className="ct-training__label">{tTraining('dumbbellMin')}</span>
          <input className="ct-training__input ct-training__num" inputMode="decimal" value={dMin} onChange={(e) => setDMin(e.target.value)} />
        </label>
        <label className="ct-training__field">
          <span className="ct-training__label">{tTraining('dumbbellMax')}</span>
          <input className="ct-training__input ct-training__num" inputMode="decimal" value={dMax} onChange={(e) => setDMax(e.target.value)} />
        </label>
        <label className="ct-training__field">
          <span className="ct-training__label">{tTraining('dumbbellStep')}</span>
          <input className="ct-training__input ct-training__num" inputMode="decimal" value={dStep} onChange={(e) => setDStep(e.target.value)} />
        </label>
      </div>
      <label className="ct-training__field">
        <span className="ct-training__label">{tTraining('platesList')}</span>
        <input className="ct-training__input ct-training__num" inputMode="decimal" value={plates} onChange={(e) => setPlates(e.target.value)} />
      </label>
      <label className="ct-training__field">
        <span className="ct-training__label">{tTraining('kettlebellsList')}</span>
        <input className="ct-training__input ct-training__num" inputMode="decimal" value={kettlebells} onChange={(e) => setKettlebells(e.target.value)} />
      </label>
      <fieldset className="ct-training__fieldset">
        <legend className="ct-training__label">{tTraining('increments')}</legend>
        <div className="ct-training__grid3">
          {INCREMENT_KEYS.map(([key, label]) => (
            <label key={key} className="ct-training__field">
              <span className="ct-training__label">{tTraining(label)}</span>
              <input className="ct-training__input ct-training__num" inputMode="decimal" value={increments[key] ?? ''} onChange={(e) => setIncrements((now) => ({ ...now, [key]: e.target.value }))} />
            </label>
          ))}
        </div>
      </fieldset>
      {toVerify.length > 0 && (
        <fieldset className="ct-training__fieldset">
          <legend className="ct-training__label">{tTraining('toVerify')}</legend>
          <ul className="ct-training__plain">
            {toVerify.map((key) => (
              <li key={key} className="ct-training__verify">
                <span>
                  {verifyLabel(key)} <VerifyTag show />
                </span>
                <Button variant="secondary" ariaLabel={`${tTraining('markVerified')} : ${verifyLabel(key)}`} onClick={() => setToVerify((now) => now.filter((k) => k !== key))}>
                  {tTraining('markVerified')}
                </Button>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      <fieldset className="ct-training__fieldset">
        <legend className="ct-training__label">{tTraining('availableEquipment')}</legend>
        <EquipmentChecklist items={data.content.equipment} checked={available} onToggle={(id, on) => setAvailable((now) => (on ? [...now.filter((x) => x !== id), id] : now.filter((x) => x !== id)))} />
      </fieldset>
      {(
        [
          ['equipmentForced', forced, setForced],
          ['equipmentForbidden', forbidden, setForbidden],
        ] as const
      ).map(([legend, list, setList]) => (
        <fieldset key={legend} className="ct-training__fieldset">
          <legend className="ct-training__label">{tTraining(legend)}</legend>
          <EquipmentChecklist items={data.content.equipment} checked={list} onToggle={(id, on) => setList((now) => (on ? [...now.filter((x) => x !== id), id] : now.filter((x) => x !== id)))} />
        </fieldset>
      ))}
      {showVest && (
        <div className="ct-training__field">
          <label className="ct-training__label" htmlFor="ct-vest-kg">
            {tTraining('vestWeight')}
          </label>
          <input id="ct-vest-kg" className="ct-training__input ct-training__num" inputMode="decimal" value={vest} aria-describedby="ct-vest-hint" onChange={(e) => setVest(e.target.value)} />
          <p id="ct-vest-hint" className="ct-training__muted">
            {tTraining('vestWeightHint')}
          </p>
        </div>
      )}
      {error && (
        <p className="ct-training__error" role="alert">
          {error}
        </p>
      )}
      <div className="ct-training__actions">
        <Button type="submit">{tTraining('saveProfile')}</Button>
        <Button variant="secondary" onClick={() => onDone(false)}>
          {tTraining('cancel')}
        </Button>
      </div>
    </form>
  );
}

export interface EquipmentViewProps {
  readonly data: TrainingData;
  readonly access: DataAccess;
  readonly ids: IdGenerator;
  readonly reload: () => Promise<void>;
}

export function EquipmentView({ data, access, ids, reload }: EquipmentViewProps) {
  const [viewId, setViewId] = useState<string>(data.active.id);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const viewed = data.profiles.find((p) => p.id === viewId) ?? data.active;
  const isActive = viewed.id === data.active.id;
  // SEANCE-0292 (C-077) : une écriture à la fois (un double appui arrive avant le redessin qui désactive les boutons).
  const acting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const { guard, ask } = useLeaveGuard(dirty, 'equipmentProfile');

  const act = async (work: () => Promise<void>, done: string): Promise<void> => {
    if (acting.current) return;
    acting.current = true;
    setBusy(true);
    try {
      await work();
      await reload();
      setMessage(done);
    } catch {
      setMessage(tTraining('saveError'));
    } finally {
      acting.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="ct-training__equipment">
      {guard}
      <section className="ct-training__side" aria-labelledby="ct-profiles-title">
        <h2 id="ct-profiles-title" className="ct-training__eyebrow ct-section-title">
          {tTraining('profiles')}
        </h2>
        <ul className="ct-training__rows">
          {data.profiles.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="ct-training__row"
                aria-current={p.id === viewed.id ? 'true' : undefined}
                aria-describedby={`ct-profile-meta-${p.id}`}
                onClick={() =>
                  ask(() => {
                    setEditing(false);
                    setMessage(null);
                    setViewId(p.id);
                  })
                }
              >
                <span className="ct-training__row-name">{p.name}</span>
                <span className="ct-training__row-meta" id={`ct-profile-meta-${p.id}`}>
                  {[tTraining(PROFILE_KIND_KEY[p.kind]), p.origin === 'embedded' ? tTraining('embedded') : tTraining('personal'), p.id === data.active.id ? tTraining('activeHere') : null].filter((s) => s !== null).join(SEP)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="ct-training__muted">{tTraining('profilesHint')}</p>
      </section>
      <section className="ct-training__main" aria-labelledby="ct-profile-title">
        {message && (
          <p className="ct-training__message" role="status">
            {message}
          </p>
        )}
        {editing && viewed.origin === 'personal' && viewed.unreadable !== true ? (
          <ProfileForm
            data={data}
            access={access}
            profile={viewed}
            onDirty={setDirty}
            onDone={(saved) => {
              if (!saved) {
                ask(() => setEditing(false));
                return;
              }
              setEditing(false);
              void reload().then(() => setMessage(tTraining('profileSaved')));
            }}
          />
        ) : (
          <>
            <h2 id="ct-profile-title" className="ct-training__heading ct-equipment__title">
              {viewed.name}
            </h2>
            <p className="ct-training__muted">
              {tTraining(PROFILE_KIND_KEY[viewed.kind])} · {viewed.origin === 'embedded' ? tTraining('embedded') : tTraining('personal')}
              {isActive && <span className="ct-training__badge">{tTraining('activeHere')}</span>}
            </p>
            <div className="ct-training__actions">
              {!isActive && <Button disabled={busy} onClick={() => void act(() => setActiveProfile(access, viewed.id), tTraining('activated'))}>{tTraining('activate')}</Button>}
              {viewed.origin === 'embedded' ? (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    const copy = duplicateEmbeddedProfile(viewed, ids, tTraining('copyName', { name: viewed.name }));
                    void act(async () => {
                      await (await access.repos.equipmentProfiles()).create(copy);
                      setViewId(copy.id);
                    }, tTraining('duplicated'));
                  }}
                >
                  {tTraining('duplicate')}
                </Button>
              ) : (
                <>
                  {viewed.unreadable === true ? null : (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setMessage(null);
                        setEditing(true);
                      }}
                    >
                      {tTraining('editProfile')}
                    </Button>
                  )}
                  {/* ERGO-02 : une seule action rouge à l'écran ; « Activer » l'est déjà quand le profil n'est pas actif (suppression confirmée). */}
                  <Button variant={isActive ? 'danger' : 'secondary'} disabled={busy} onClick={() => setConfirm(true)}>
                    {tTraining('deleteProfile')}
                  </Button>
                </>
              )}
            </div>
            {viewed.origin === 'embedded' && <p className="ct-training__muted">{tTraining('readOnly')}</p>}
            {viewed.origin === 'personal' && viewed.unreadable === true && <p className="ct-training__muted">{tTraining('profileUnreadable')}</p>}
            <Inventory data={data} profile={viewed} />
          </>
        )}
      </section>
      {confirm && viewed.origin === 'personal' && (
        <ConfirmDialog
          title={tTraining('deleteProfileTitle', { name: viewed.name })}
          description={tTraining('deleteProfileHint')}
          confirmLabel={tTraining('delete')}
          onCancel={() => setConfirm(false)}
          onConfirm={() => {
            setConfirm(false);
            const target = viewed;
            void act(async () => {
              // SEANCE-0292 (C-081) : le dépôt efface le réglage local du profil actif dans la même transaction.
              await (await access.repos.equipmentProfiles()).softDelete(target.id);
              setViewId(data.content.defaultProfileId);
            }, tTraining('profileDeleted'));
          }}
        />
      )}
    </div>
  );
}
