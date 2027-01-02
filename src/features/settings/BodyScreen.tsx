import { ArrowLeft } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  EXPERIENCES,
  GOALS,
  HEIGHT_MAX_CM,
  HEIGHT_MIN_CM,
  BIRTH_YEAR_MIN,
  MIN_AGE_YEARS,
  SEXES,
  parseDecimal,
  validateManualWeight,
  validateProfile,
  type BodyGoal,
  type BodyWeight,
  type Experience,
  type Sex,
} from '../../domain/bodyProfile';
import type { LocalDate } from '../../domain/types';
import { formatDayLabel } from '../../i18n/format';
import { formatKg, tBody, type BodyTextKey } from '../../i18n/bodyText';
import { Button, Icon, SegmentedControl, useLayout } from '../../ui';
import { DisclosureRow } from '../../ui/DisclosureRow';
import { useAppContainer } from '../app/AppContainerContext';
import { useAppStore } from '../app/appStore';
import { useNavigationStore } from '../app/navigation';
import { announceLocalChanges, useSyncedData } from '../sync/remoteChanges';
import './BodyScreen.css';

/** BLESSURES-a : section chargée à la demande avec ses textes et le catalogue des muscles (hors du départ). */
const InjuriesSection = lazy(() => import('./injuries/InjuriesSection').then((m) => ({ default: m.InjuriesSection })));

const SEX_KEY = { male: 'sexMale', female: 'sexFemale' } as const satisfies Record<Sex, BodyTextKey>;
const GOAL_KEY = { gain: 'goalGain', loss: 'goalLoss', maintain: 'goalMaintain' } as const satisfies Record<BodyGoal, BodyTextKey>;
const EXPERIENCE_KEY = { beginner: 'experienceBeginner', intermediate: 'experienceIntermediate', advanced: 'experienceAdvanced' } as const satisfies Record<Experience, BodyTextKey>;

/** Q-203 B : pesées dépliées ; les suivantes sont derrière « › ». */
const WEIGHTS_SHOWN = 5;

/** Profil jamais lu ou absent : champs vides. */
const EMPTY_PROFILE = { sex: '', goal: '', experience: '', birthYear: '', height: '' };

/** Jour local de l'appareil (pas le jour UTC) : une pesée du soir reste à la date du jour de l'utilisateur. */
/** Option vide des groupes facultatifs : enregistrée en NULL (jamais un faux zéro). */
const UNSET = { value: '' as const, label: tBody('unset') };

const todayOf = (nowMs: number): LocalDate => {
  const d = new Date(nowMs);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` as LocalDate;
};

/** Lecture seule du texte d'un champ entier : vide ou illisible → null, jamais zéro. */
const parseInteger = (text: string): number | null => {
  const value = parseDecimal(text);
  return value !== null && Number.isInteger(value) ? value : null;
};

/**
 * Écran « Profil et poids » (Plus). La ligne `profile` n'est créée qu'à l'enregistrement du formulaire, jamais vide au démarrage ; sur un
 * appareil appairé qui n'a pas encore fait sa première synchro, le formulaire attend (le profil existe peut-être déjà ailleurs). Tout est
 * facultatif : champ vide = NULL, jamais zéro.
 */
export function BodyScreen() {
  const container = useAppContainer();
  const layout = useLayout();
  const navigate = useNavigationStore((s) => s.navigate);
  const openOverlay = useNavigationStore((s) => s.openOverlay);
  const { repos } = container.data;
  const timeZone = useAppStore((s) => s.timeZone) ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const year = new Date(container.clock.nowMs()).getUTCFullYear();

  const [sex, setSex] = useState<Sex | ''>('');
  const [goal, setGoal] = useState<BodyGoal | ''>('');
  const [experience, setExperience] = useState<Experience | ''>('');
  const [birthYear, setBirthYear] = useState('');
  const [height, setHeight] = useState('');
  const [hasProfile, setHasProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [weightText, setWeightText] = useState('');
  const [weightDate, setWeightDate] = useState<LocalDate>(todayOf(container.clock.nowMs()));
  const [weightMessage, setWeightMessage] = useState<{ kind: 'ok' | 'error'; text: string; savedDate?: LocalDate } | null>(null);
  const [weights, setWeights] = useState<BodyWeight[]>([]);
  const [firstSyncDone, setFirstSyncDone] = useState(() => {
    const status = container.sync?.status();
    return !status || status.phase === 'not-configured' || status.lastSyncAt !== null;
  });

  // 0.1.4 (2) : un lot reçu de l'autre appareil relit le profil et les pesées sans changer d'onglet. Un champ que tu as modifié n'est jamais
  // écrasé : seuls les champs encore égaux à la dernière valeur lue suivent.
  const synced = useSyncedData(['profile', 'body_weight']);
  const loadedProfile = useRef(EMPTY_PROFILE);
  // AUDIT-0.34 (UI-7) : profil jamais lu et lecture en échec : enregistrement bloqué, « Réessayer » relit.
  const [read, setRead] = useState<{ readonly done: boolean; readonly failed: boolean }>({ done: false, failed: false });
  // Pesées à part : relues après une écriture, leur échec n'est plus dit, mais le profil reste non lu et son enregistrement bloqué.
  const [weightsRead, setWeightsRead] = useState(read);
  const showWeights = (recent: BodyWeight[]): void => {
    setWeights(recent);
    setWeightsRead({ done: true, failed: false });
  };
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const [profiles, bodyWeights] = await Promise.all([repos.profile(), repos.bodyWeights()]);
        const [profile, recent] = await Promise.all([profiles.get(), bodyWeights.listRecent(30)]);
        if (!live) return;
        showWeights(recent);
        setRead({ done: true, failed: false });
        if (!profile) loadedProfile.current = EMPTY_PROFILE;
        else {
          setHasProfile(true);
          const next = { sex: profile.sex ?? '', goal: profile.goal ?? '', experience: profile.experience ?? '', birthYear: profile.birthYear === null ? '' : String(profile.birthYear), height: profile.heightCm === null ? '' : formatKg(profile.heightCm) };
          const base = loadedProfile.current;
          loadedProfile.current = next;
          setSex((now) => (now === base.sex ? (next.sex as Sex | '') : now));
          setGoal((now) => (now === base.goal ? (next.goal as BodyGoal | '') : now));
          setExperience((now) => (now === base.experience ? (next.experience as Experience | '') : now));
          setBirthYear((now) => (now === base.birthYear ? next.birthYear : now));
          setHeight((now) => (now === base.height ? next.height : now));
        }
      } catch {
        // Base fermée avant la fin de la lecture (écran quitté) : rien à afficher ; sinon le message d'échec reste visible.
        if (!live) return;
        setRead((now) => ({ ...now, failed: true }));
        setWeightsRead((now) => ({ ...now, failed: true }));
      }
    })();
    return () => {
      live = false;
    };
  }, [repos, synced, attempt]);

  useEffect(() => {
    const sync = container.sync;
    if (!sync) return undefined;
    const update = (): void => {
      const status = sync.status();
      setFirstSyncDone(status.phase === 'not-configured' || status.lastSyncAt !== null);
    };
    update();
    return sync.subscribe(update);
  }, [container.sync]);

  const waiting = !firstSyncDone && !hasProfile;

  async function saveProfile(): Promise<void> {
    const birth = birthYear.trim() === '' ? null : parseInteger(birthYear);
    const cm = height.trim() === '' ? null : parseDecimal(height);
    const input = { sex: sex === '' ? null : sex, goal: goal === '' ? null : goal, experience: experience === '' ? null : experience, birthYear: birth, heightCm: cm };
    const issues = validateProfile(input, year);
    if (birthYear.trim() !== '' && birth === null) issues.push({ field: 'birthYear', code: 'range' });
    if (height.trim() !== '' && cm === null) issues.push({ field: 'heightCm', code: 'range' });
    const first = issues[0];
    if (first) {
      setProfileMessage({ kind: 'error', text: first.field === 'birthYear' ? tBody('errorBirthYear', { min: BIRTH_YEAR_MIN, max: year - MIN_AGE_YEARS }) : first.field === 'heightCm' ? tBody('errorHeight') : tBody('errorSave') });
      return;
    }
    try {
      // UI-7 : seuls les champs modifiés depuis la lecture partent (omis : gardé) ; un champ non lu n'est jamais effacé.
      const base = loadedProfile.current;
      await (await repos.profile()).save(
        {
          ...(sex === base.sex ? {} : { sex: input.sex }),
          ...(goal === base.goal ? {} : { goal: input.goal }),
          ...(experience === base.experience ? {} : { experience: input.experience }),
          ...(birthYear === base.birthYear ? {} : { birthYear: input.birthYear }),
          ...(height === base.height ? {} : { heightCm: input.heightCm }),
        },
        year,
      );
      // Ce qui vient d'être enregistré est la nouvelle valeur de référence : une réception ultérieure peut le remplacer.
      loadedProfile.current = { sex, goal, experience, birthYear, height };
      setHasProfile(true);
      setProfileMessage({ kind: 'ok', text: tBody('profileSaved') });
    } catch {
      setProfileMessage({ kind: 'error', text: tBody('errorSave') });
    }
  }

  async function saveWeight(): Promise<void> {
    const kg = parseDecimal(weightText);
    if (kg === null) {
      setWeightMessage({ kind: 'error', text: weightText.trim() === '' ? tBody('errorKgRange') : tBody('errorKgFormat') });
      return;
    }
    const today = todayOf(container.clock.nowMs());
    const issue = validateManualWeight({ date: weightDate, kg }, today)[0];
    if (issue) {
      setWeightMessage({ kind: 'error', text: issue.field === 'kg' ? tBody('errorKgRange') : issue.code === 'future' ? tBody('errorDateFuture') : tBody('errorDateFormat') });
      return;
    }
    try {
      const bodyWeights = await repos.bodyWeights();
      await bodyWeights.saveManual({ date: weightDate, kg, timezone: timeZone }, today);
      showWeights(await bodyWeights.listRecent(30));
      setWeightText('');
      setWeightMessage({ kind: 'ok', text: tBody('weightSaved'), savedDate: weightDate });
    } catch {
      setWeightMessage({ kind: 'error', text: tBody('errorSave') });
    }
  }

  /** Q-203 B : effacée aussitôt, puis « Pesée du … effacée · Annuler » (bandeau commun, 5 s ou Ctrl+Z). */
  const removing = useRef(new Set<string>());
  /**
   * Pesées effacées ici : leur ligne reste en place, sans « × », jusqu'à la sortie de l'écran. Rien ne remonte sous le doigt : le second appui d'un
   * double appui tombe sur une ligne sans bouton, et une autre pesée s'efface sans attendre.
   */
  const [gone, setGone] = useState<readonly BodyWeight[]>([]);
  const [deleteFailed, setDeleteFailed] = useState(false);
  async function removeWeight(weight: BodyWeight): Promise<void> {
    // Double appui avant la relecture : un seul effacement.
    if (removing.current.has(weight.id)) return;
    removing.current.add(weight.id);
    try {
      const bodyWeights = await repos.bodyWeights();
      const deletedHlc = await bodyWeights.softDelete(weight.date, weight.source);
      container.undo.push({
        kind: 'delete',
        count: 1,
        group: 'bodyWeight',
        label: tBody('weightDeleted', { date: formatDayLabel(weight.date) }),
        undo: async () => {
          const restored = await repos.bodyWeights();
          if (!(await restored.restore(weight.date, weight.source, deletedHlc))) return { status: 'stale', message: tBody('weightUndoStale') };
          // Relue avant de retirer « effacée » : la ligne change sur place. Au-delà des 30 dernières, elle n'est plus listée. Relecture en échec :
          // dite par celle que l'annonce déclenche.
          const recent = await restored.listRecent(30).catch(() => null);
          if (recent !== null) showWeights(recent);
          setGone((all) => all.filter((w) => w.id !== weight.id));
          // L'écran affiché à ce moment, celui-ci ou un autre, relit ses pesées.
          announceLocalChanges(['body_weight']);
          return 'undone';
        },
      });
      setDeleteFailed(false);
      setGone((all) => [...all.filter((w) => w.id !== weight.id), weight]);
      setWeights((all) => all.filter((w) => w.id !== weight.id));
      // « Pesée enregistrée » ne vaut plus pour cette pesée : texte retiré, ligne gardée (espace insécable), la liste ne remonte pas.
      if (weight.source === 'manual') setWeightMessage((now) => (now?.savedDate === weight.date ? { kind: 'ok', text: '\u00a0' } : now));
      showWeights(await bodyWeights.listRecent(30));
    } catch {
      // Dit sous la liste : au-dessus, il la ferait descendre sous le doigt.
      setDeleteFailed(true);
    } finally {
      removing.current.delete(weight.id);
    }
  }

  const latest = weights[0];
  const WEIGHTS_FOR_TREND = 14;
  const unread = weightsRead.failed && !weightsRead.done;
  // Une pesée rétablie ou ressaisie reprend sa ligne. Même ordre que `listRecent`.
  const rows = [...weights, ...gone.filter((g) => !weights.some((w) => w.id === g.id))].sort((a, b) => b.date.localeCompare(a.date) || (b.measuredAt ?? '').localeCompare(a.measuredAt ?? '') || a.source.localeCompare(b.source));
  const older = rows.slice(WEIGHTS_SHOWN);
  const weightList = (items: readonly BodyWeight[]) => (
    <ul className="ct-body__list">
      {items.map((weight) => !weights.includes(weight) ? (
        <li key={weight.id} className="ct-body__item">
          <span className="ct-body__itemDate">{formatDayLabel(weight.date)}</span>
          <span className="ct-body__hint">{tBody('weightGone')}</span>
        </li>
      ) : (
        <li key={weight.id} className="ct-body__item">
          <span className="ct-body__itemDate">{formatDayLabel(weight.date)}</span>
          <span className="ct-body__itemKg">{tBody('weightLine', { kg: formatKg(weight.kg) })}</span>
          <span className="ct-body__badge">{tBody(weight.source === 'health' ? 'weightSourceHealth' : 'weightSourceManual')}</span>
          <button type="button" className="ct-body__delete" aria-label={tBody('weightDelete', { date: weight.date })} onClick={() => void removeWeight(weight)}>
            ×
          </button>
        </li>
      ))}
    </ul>
  );
  const trendText = weights.length < WEIGHTS_FOR_TREND ? tBody('weightTrendLearning', { n: weights.length, need: WEIGHTS_FOR_TREND }) : tBody('weightTrendCount', { n: weights.length });

  return (
    <div className="ct-body-shell" data-layout={layout}>
      <div className="ct-body">
        <div className="ct-body__topRow">
          <button type="button" className="ct-body__back" aria-label={tBody('back')} onClick={() => navigate({ tab: 'more', screen: 'home' })}>
            <Icon icon={ArrowLeft} size="lg" />
          </button>
        </div>
        <h1 className="ct-body__title">{tBody('title')}</h1>
        {/* I3-07 : rouvre l'onboarding en 8 écrans (surcouche de la coquille) ; ne s'ouvre jamais tout seul une fois terminé. */}
        <div className="ct-body__review">
          <Button variant="secondary" onClick={() => openOverlay({ kind: 'onboarding' })}>
            {tBody('reviewSettings')}
          </Button>
        </div>

        <div className="ct-body__grid">
          <section className="ct-body__card ct-body__card--weight ct-flat" aria-label={tBody('sectionWeight')}>
            <h2 className="ct-body__section ct-section-title">{tBody('sectionWeight')}</h2>
            <div className="ct-body__latest">
              <div className="ct-body__latestValue ct-hero">
                {latest ? (
                  <>
                    <span className="ct-body__big ct-hero__num">{formatKg(latest.kg)}</span>
                    <span className="ct-body__unit ct-hero__unit">{tBody('weightUnit')}</span>
                    <span className="ct-body__hint">{tBody('weightLatestLabel', { date: formatDayLabel(latest.date) })}</span>
                  </>
                ) : unread ? null : (
                  <span className="ct-body__hint">{tBody('weightLatestNone')}</span>
                )}
              </div>
              <div className="ct-body__trend">
                {unread ? null : <span className="ct-body__hint">{trendText}</span>}
                <WeightSparkline weights={weights} label={tBody('weightChart')} />
                {/* Courbe disparue avec l'avant-dernière pesée : sa place est gardée, la liste ne bouge pas. */}
                {weights.length < 2 && gone.length > 0 ? <div className="ct-body__spark" aria-hidden="true" /> : null}
              </div>
            </div>
            <div className="ct-body__entry">
              <label className="ct-body__field">
                <span className="ct-body__label">{tBody('weightKg')}</span>
                <input className="ct-body__input" inputMode="decimal" value={weightText} onChange={(e) => setWeightText(e.target.value)} />
              </label>
              <label className="ct-body__field">
                <span className="ct-body__label">{tBody('weightDate')}</span>
                <input className="ct-body__input" type="date" value={weightDate} onChange={(e) => setWeightDate(e.target.value as LocalDate)} />
              </label>
              <Button className="ct-body__save" onClick={() => void saveWeight()}>
                {tBody('saveWeight')}
              </Button>
            </div>
            {weightMessage && (
              <p className="ct-body__message" role={weightMessage.kind === 'error' ? 'alert' : 'status'}>
                {weightMessage.text}
              </p>
            )}
            {weightsRead.failed && (
              <div className="ct-body__field">
                <p className="ct-body__message" role="alert">
                  {tBody('weightReadFailed')}
                </p>
                <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
                  {tBody('retry')}
                </Button>
              </div>
            )}
            {rows.length === 0 ? null : (
              <>
                {weightList(rows.slice(0, WEIGHTS_SHOWN))}
                {older.length === 0 ? null : (
                  <DisclosureRow title={tBody('weightOlder')} summary={String(older.length)}>
                    {weightList(older)}
                  </DisclosureRow>
                )}
              </>
            )}
            {weights.length === 0 && !unread ? <p className="ct-body__hint">{tBody('weightEmpty')}</p> : null}
            {deleteFailed && (
              <p className="ct-body__message" role="alert">
                {tBody('errorSave')}
              </p>
            )}
          </section>

          <section className="ct-body__card ct-body__card--profile ct-flat" aria-label={tBody('sectionProfile')}>
            <h2 className="ct-body__section ct-section-title">{tBody('sectionProfile')}</h2>
            {waiting && (
              <p className="ct-body__hint" role="note">
                <strong>{tBody('waitingFirstSync')}</strong> {tBody('waitingHint')}
              </p>
            )}
            <div className="ct-body__field">
              <span className="ct-body__label">{tBody('sex')}</span>
              <SegmentedControl label={tBody('sex')} value={sex} disabled={waiting} onChange={setSex} options={[...SEXES.map((value) => ({ value, label: tBody(SEX_KEY[value]) })), UNSET]} />
            </div>
            <label className="ct-body__field ct-body__field--row">
              <span className="ct-body__label">{tBody('birthYear')}</span>
              <input className="ct-body__input ct-body__input--short" inputMode="numeric" value={birthYear} disabled={waiting} onChange={(e) => setBirthYear(e.target.value)} />
            </label>
            <div className="ct-body__field">
              <label className="ct-body__field ct-body__field--row">
                <span className="ct-body__label">{tBody('heightCm')}</span>
                <input className="ct-body__input ct-body__input--short" inputMode="numeric" placeholder={`${HEIGHT_MIN_CM} – ${HEIGHT_MAX_CM}`} value={height} disabled={waiting} onChange={(e) => setHeight(e.target.value)} />
              </label>
            </div>
            <div className="ct-body__field">
              <span className="ct-body__label">{tBody('goal')}</span>
              <SegmentedControl label={tBody('goal')} value={goal} disabled={waiting} onChange={setGoal} columns={2} options={[...GOALS.map((value) => ({ value, label: tBody(GOAL_KEY[value]) })), UNSET]} />
            </div>
            <div className="ct-body__field">
              <span className="ct-body__label">{tBody('experience')}</span>
              <SegmentedControl label={tBody('experience')} value={experience} disabled={waiting} onChange={setExperience} columns={2} options={[...EXPERIENCES.map((value) => ({ value, label: tBody(EXPERIENCE_KEY[value]) })), UNSET]} />
            </div>
            <p className="ct-body__hint">{tBody('profileHint')}</p>
            {read.failed && (
              <div className="ct-body__field">
                <p className="ct-body__message" role="alert">
                  {tBody('errorRead')}
                </p>
                <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
                  {tBody('retry')}
                </Button>
              </div>
            )}
            {profileMessage && (
              <p className="ct-body__message" role={profileMessage.kind === 'error' ? 'alert' : 'status'}>
                {profileMessage.text}
              </p>
            )}
            <Button variant="secondary" className="ct-body__save" disabled={waiting || (read.failed && !read.done)} onClick={() => void saveProfile()}>
              {tBody('saveProfile')}
            </Button>
          </section>
        </div>
        <Suspense fallback={null}>
          <InjuriesSection />
        </Suspense>
      </div>
    </div>
  );
}

/** Courbe des pesées les plus récentes (au plus 14), tracée avec les jetons de la charte ; absente sous deux pesées. */
function WeightSparkline({ weights, label }: { readonly weights: readonly BodyWeight[]; readonly label: string }) {
  const points = weights.slice(0, 14).reverse();
  if (points.length < 2) return null;
  const width = 160;
  const height = 40;
  const values = points.map((p) => p.kg);
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const coords = points.map((p, i) => [(i / (points.length - 1)) * (width - 8) + 4, height - 6 - ((p.kg - min) / span) * (height - 12)] as const);
  const last = coords[coords.length - 1];
  return (
    <svg className="ct-body__spark" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      <polyline fill="none" stroke="var(--ct-color-bronze)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} />
      {last ? <circle cx={last[0]} cy={last[1]} r="3.5" fill="var(--ct-color-bronze)" /> : null}
    </svg>
  );
}
