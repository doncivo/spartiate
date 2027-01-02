import { tPlural } from '../../../i18n/plural';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dayTargetFor } from '../../../domain/nutrition/restDay';
import { addDays } from '../../../domain/localDate';
import type { LocalDate } from '../../../domain/types';
import { aggregateDay, effectiveTarget, remainingForDay, toMealEntryInput, type DayDeclaration, type DayTotals } from '../../../domain/nutrition';
import type { MealEntryRecord } from '../../../db/repositories/mealEntryRepository';
import { formatTime } from '../../../i18n/format';
import { formatDayLong, formatInt, formatTenth, formatWeekdayDay, orDash, tNutrition } from '../../../i18n/nutritionText';
import { Button, ConfirmDialog, SegmentedControl } from '../../../ui';
import { ContextMenuZone } from '../../../ui/ContextMenu';
import { useAppContainer, useFeatureStore } from '../../app/AppContainerContext';
import { useNavigationStore } from '../../app/navigation';
import { QuickAddForm } from '../quickAdd/QuickAddForm';
import { FoodSearchPanel } from '../search/FoodSearchPanel';
import { KcalHero, MacroLine, nowTime, ProvenanceBadge } from '../shared';
import type { NutritionSnapshot } from '../useCases';
import { EntryEditor } from './EntryEditor';
import { AddMenu } from './AddMenu';
import { hasWork, plateDraftStore, waitingDays, type Written } from './plateDraft';
import { InfoTip } from '../../../ui/InfoTip';

/** REPAS-029a : repas rapides à la demande (le graphe de départ et celui de l'écran Nutrition restent ceux d'avant, BUNDLE-01). */
const QuickMeals = lazy(() => import('../quickAdd/QuickMeals').then((m) => ({ default: m.QuickMeals })));

type DeclarationChoice = 'none' | DayDeclaration;

/** Un formulaire ouvert garde le jour de son ouverture (C-097) : ni la navigation ni minuit ne le déplacent. */
type Mode =
  | { readonly kind: 'idle' }
  /** `creating` : création d'une fiche ouverte dans la recherche ; rien ne doit la fermer. */
  | { readonly kind: 'search'; readonly date: LocalDate; readonly creating?: boolean }
  | { readonly kind: 'quick'; readonly date: LocalDate }
  | { readonly kind: 'meals'; readonly date: LocalDate }
  | { readonly kind: 'edit'; readonly entry: MealEntryRecord; readonly date: LocalDate };

export interface JournalViewProps {
  readonly snapshot: NutritionSnapshot;
  readonly onChanged: () => Promise<void>;
  /** ERGO-01b P2 : recherche ouverte d'office (route `search`). */
  readonly openSearch?: boolean;
  /** REPAS-029a : repas rapides ouverts d'office (carte Nutrition d'Aujourd'hui). */
  readonly openMeals?: boolean;
  /** TODAY-0321 : Ajout rapide ouvert d'office (menu « + Repas » d'Aujourd'hui). */
  readonly openQuick?: boolean;
}

/**
 * Couverture du jour : dit si l'état est DÉCLARÉ par Ali ou DÉDUIT (D-81) ; une journée sans entrée reste inconnue, même déclarée complète.
 * NUTRI-0322 : une ligne d'état ; ses explications vont derrière le ⓘ du choix « Journée complète » (`tip`).
 */
function coverageOf(day: DayTotals, isToday: boolean): { readonly title: string; readonly tip: readonly string[] } {
  if (day.entryCount === 0) {
    return { title: tNutrition(isToday ? 'emptyToday' : 'emptyOtherDay'), tip: [tNutrition('emptyHint'), ...(day.reasons.includes('declared-without-entries') ? [tNutrition('dayDeclaredWithoutEntries')] : [])] };
  }
  const declared = day.origin === 'declared';
  const title = declared ? (day.state === 'complete' ? 'dayCompleteDeclared' : 'dayIncompleteDeclared') : day.state === 'complete' ? 'dayCompleteInferred' : 'dayPartial';
  const detail = declared
    ? tNutrition(day.state === 'complete' ? 'dayCompleteDeclaredDetail' : 'dayIncompleteDeclaredDetail')
    : day.state === 'complete'
      ? tNutrition('dayCompleteDetail')
      : tPlural(tNutrition, day.entryCount, 'dayPartialDetailOne', 'dayPartialDetail', { hours: formatTenth(day.spanHours ?? 0) });
  return { title: tNutrition(title), tip: [detail] };
}

/**
 * Journal du jour (I4-03, § 15.3, critère 1 ; maquettes iPhone-Journal / PC-Journal) : cibles restantes, couverture de la journée sans faux
 * zéro (une journée sans entrée reste « rien de saisi », une journée partielle n'est pas présentée comme complète), entrées avec provenance,
 * ajout (recherche locale, Ajout rapide), correction et suppression avec confirmation. Le scan et la photo ne sont pas offerts : l'écran le dit.
 */
export function JournalView({ snapshot, onChanged, openSearch = false, openMeals = false, openQuick = false }: JournalViewProps) {
  const container = useAppContainer();
  const { data } = container;
  const navigate = useNavigationStore((s) => s.navigate);
  // BL-117, D-1422, D-1449 : les saisies en cours sont gardées quand l'écran est quitté (rien n'est écrit avant « Ajouter … au journal »).
  const draft = plateDraftStore.get(container);
  const drafts = useFeatureStore(plateDraftStore, (s) => s.days);
  // Retour avec une saisie du jour même : sa recherche se rouvre si elle l'était, sauf ouverture demandée par une nouvelle route. Celle d'un autre jour attend (D-1448).
  const [resumed] = useState(() => {
    const d = draft.getState();
    const asked = (openSearch || openMeals || openQuick) && d.route !== useNavigationStore.getState().route;
    return hasWork(d.days[snapshot.today]) && !asked ? { searching: d.searching === snapshot.today } : null;
  });
  // Jour choisi par Ali ; `null` = suit « aujourd'hui » (relu à minuit et au retour au premier plan, C-096).
  const [picked, setPicked] = useState<LocalDate | null>(null);
  // Entrées lues AVEC leur date : changer de jour ne montre jamais les entrées (ni leurs actions) d'un autre jour.
  const [loaded, setLoaded] = useState<{ readonly date: LocalDate; readonly list: readonly MealEntryRecord[]; readonly declaration: DayDeclaration | null } | null>(null);
  const [version, setVersion] = useState(0);
  // ERGO-01b P2 : ouvert depuis « Ajouter un repas » d'Aujourd'hui, la recherche est déjà ouverte (champ actif).
  const [mode, setMode] = useState<Mode>(resumed !== null ? (resumed.searching ? { kind: 'search', date: snapshot.today } : { kind: 'idle' }) : openSearch ? { kind: 'search', date: snapshot.today } : openMeals ? { kind: 'meals', date: snapshot.today } : openQuick ? { kind: 'quick', date: snapshot.today } : { kind: 'idle' });
  const date = mode.kind === 'idle' ? (picked ?? snapshot.today) : mode.date;
  const formOpen = mode.kind !== 'idle';
  const entries = loaded !== null && loaded.date === date ? loaded.list : null;
  const [toDelete, setToDelete] = useState<MealEntryRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  // « Recettes » du menu + Ajouter ouvre la recherche déjà filtrée sur Mes recettes.
  const [searchFilter, setSearchFilter] = useState<'all' | 'recipe'>('all');
  // C-099 : choix affiché tout de suite ; les écritures sont mises en file, la dernière valeur gagne (jamais une valeur intermédiaire laissée).
  const [wantedDecl, setWantedDecl] = useState<Readonly<Record<string, DeclarationChoice>>>({});
  const declWrite = useRef<{ running: boolean; wanted: Map<LocalDate, DeclarationChoice> }>({ running: false, wanted: new Map() });
  const isToday = date === snapshot.today;
  const searching = mode.kind === 'search' ? mode.date : null;
  useEffect(() => draft.setState({ searching, route: useNavigationStore.getState().route }), [draft, searching]);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const list = await (await data.repos.mealEntries()).listByDate(date);
        const declaration = (await (await data.repos.dayCompleteness()).get(date))?.state ?? null;
        if (live) {
          setLoaded({ date, list, declaration });
          setError(null);
        }
      } catch {
        if (live) setError(tNutrition('loadError'));
      }
    })();
    return () => {
      live = false;
    };
  }, [data, date, version, snapshot]);

  const afterWrite = useCallback(async (keepForm = false): Promise<void> => {
    if (!keepForm) setMode({ kind: 'idle' });
    setError(null);
    setVersion((v) => v + 1);
    await onChanged();
  }, [onChanged]);

  // Saisie écrite, même lancée par un écran quitté depuis : entrées relues. La recherche se ferme, sauf s'il y reste une saisie (après une assiette) ou un
  // nouveau choix (après un aliment) ; un autre formulaire ou un autre jour reste.
  const shown = useRef(false);
  useEffect(() => {
    shown.current = true;
    const stop = draft.subscribe((now, before) => {
      if (now.saved.n === before.saved.n || now.saved.day === null) return;
      const { day, from } = now.saved;
      const left = now.days[day];
      if (from === 'plate' ? !hasWork(left) : (left?.step ?? null) === null) setMode((m) => (m.kind === 'search' && m.date === day && m.creating !== true ? { kind: 'idle' } : m));
      void afterWrite(true);
    });
    return () => {
      shown.current = false;
      stop();
    };
  }, [draft, afterWrite]);
  async function track(write: Promise<Written>): Promise<void> {
    const written = await write;
    if (written === 'dropped') setError(tNutrition('writeError'));
    // Journal quitté pour Bilan ou Plan pendant l'écriture : l'écran affiché relit ses totaux.
    if (written === 'saved' && !shown.current) await onChanged();
  }

  const declaration = loaded !== null && loaded.date === date ? loaded.declaration : null;
  const day = useMemo(() => aggregateDay(date, (entries ?? []).map(toMealEntryInput), declaration ?? undefined), [date, entries, declaration]);
  // PROG-01 (D-270) : cible du type de jour (entraînement ou repos) ; sans cible de repos, la cible unique.
  const record = effectiveTarget(snapshot.targets, date, snapshot.today);
  const dayTarget = record === null ? null : dayTargetFor(record.target, record.restPlan ?? null, date, snapshot.strengthDays ?? new Set());
  const target = dayTarget?.target ?? null;
  // Tant que le journal du jour n'est pas lu (chargement, échec), aucun restant n'est affiché : « — », jamais la cible entière.
  const remaining = entries === null ? (target === null ? null : { kcal: null, proteinG: null, fatG: null, carbG: null }) : remainingForDay(target, day);
  const timeFor = (day: LocalDate): string => (day === snapshot.today ? nowTime(container.clock.nowMs()) : '12:00');
  const defaultTime = timeFor(date);
  const creating = mode.kind === 'search' && mode.creating === true;
  const waiting = mode.kind === 'idle' || (mode.kind === 'search' && !creating) ? waitingDays(drafts, date) : [];
  // Échec d'un ajout dont l'assiette ou l'étape n'est pas à l'écran (recherche fermée, autre jour) : dit ici, sinon il est dit sur place.
  const unseenFailure = Object.entries(drafts).some(([day, d]) => {
    const open = mode.kind === 'search' && mode.date === day && !creating;
    return (d.saving === 'failed' && !(open && d.step === null)) || (d.step?.saving === 'failed' && !open);
  });
  const alert = error ?? (unseenFailure ? tNutrition('writeError') : null);

  /** Déclare (complète / incomplète) ou efface (« Non déclarée ») la journée affichée ; la relecture du snapshot met à jour dashboard et dépense. */
  async function chooseDeclaration(next: DeclarationChoice): Promise<void> {
    // Un choix voulu PAR JOUR : changer de jour pendant la file n'écrit jamais sur l'ancien jour ; la file reboucle après la relecture
    // tant qu'un choix a été fait entre-temps (jamais perdu, la dernière valeur de chaque jour gagne).
    const queue = declWrite.current;
    const day = date;
    queue.wanted.set(day, next);
    setWantedDecl((current) => ({ ...current, [day]: next }));
    if (queue.running) return;
    queue.running = true;
    try {
      const repo = await data.repos.dayCompleteness();
      while (queue.wanted.size > 0) {
        for (const [wantedDay, value] of [...queue.wanted]) {
          if (value === 'none') await repo.clear(wantedDay);
          else await repo.declare(wantedDay, value);
          if (queue.wanted.get(wantedDay) === value) queue.wanted.delete(wantedDay);
        }
        setError(null);
        setVersion((v) => v + 1);
        await onChanged();
      }
    } catch {
      queue.wanted.clear();
      setError(tNutrition('dayDeclError'));
    } finally {
      queue.running = false;
      setWantedDecl({});
    }
  }

  async function confirmDelete(): Promise<void> {
    const entry = toDelete;
    setToDelete(null);
    if (entry === null) return;
    try {
      await (await data.repos.mealEntries()).softDelete(entry.id);
      // C-098 : une écriture étrangère ne ferme pas le formulaire en cours ; supprimer l'entrée en correction le ferme.
      await afterWrite(!(mode.kind === 'edit' && mode.entry.id === entry.id) && mode.kind !== 'idle');
    } catch {
      setError(tNutrition('writeError'));
    }
  }

  const coverage = entries === null ? null : coverageOf(day, isToday);
  const restesTip = [...(target === null || remaining === null ? [tNutrition('noTargetHint')] : []), ...(entries !== null && day.reasons.includes('unknown-values') && day.entryCount > 0 ? [tNutrition('dayUnknownValues')] : [])];
  const macros: readonly (readonly [string, number | null, number | undefined])[] = [
    [tNutrition('protein'), remaining?.proteinG ?? null, target?.proteinG],
    [tNutrition('carbs'), remaining?.carbG ?? null, target?.carbG],
    [tNutrition('fat'), remaining?.fatG ?? null, target?.fatG],
  ];

  return (
    <div className="ct-nutrition__journal" data-testid="journal">
      <div className="ct-nutrition__daynav" role="group" aria-label={tNutrition('journalDayLabel')}>
        <Button variant="secondary" ariaLabel={tNutrition('previousDay')} disabled={formOpen} onClick={() => setPicked(addDays(date, -1))}>
          ‹
        </Button>
        <p className="ct-nutrition__day">{formatDayLong(date)}</p>
        <Button variant="secondary" ariaLabel={tNutrition('nextDay')} disabled={isToday || formOpen} onClick={() => setPicked(addDays(date, 1))}>
          ›
        </Button>
        {isToday ? null : (
          <Button variant="secondary" disabled={formOpen} onClick={() => setPicked(null)}>
            {tNutrition('backToToday')}
          </Button>
        )}
      </div>

      <section className="ct-nutrition__card" aria-label={tNutrition('currentTarget')}>
        <h2 className="ct-visually-hidden">{tNutrition('todayCard')}</h2>
        {restesTip.length > 0 ? (
          <div className="ct-nutrition__card-tip">
            <InfoTip subject={tNutrition('currentTarget')} text={restesTip.join(' ')} />
          </div>
        ) : null}
        {target === null || remaining === null ? (
          <>
            <p className="ct-nutrition__big">{tNutrition('noTarget')}</p>
            {entries !== null && day.entryCount > 0 && day.kcal !== null ? <p className="ct-nutrition__num">{tNutrition('loggedKcal', { n: formatInt(day.kcal) })}</p> : null}
            <Button variant="secondary" onClick={() => navigate({ tab: 'nutrition', screen: 'strategy' })}>
              {tNutrition('setTarget')}
            </Button>
          </>
        ) : (
          <>
            <KcalHero kcal={remaining.kcal} />
            <p className="ct-nutrition__muted ct-nutrition__num">{tNutrition('targetOfKcal', { n: formatInt(target.kcal) })}</p>
            {dayTarget?.type ? <p className="ct-nutrition__muted">{tNutrition(dayTarget.type === 'rest' ? 'dayTypeRest' : 'dayTypeTraining')}</p> : null}
            <dl className="ct-nutrition__macros">
              {macros.map(([label, left, goal]) => (
                <div key={label} className="ct-nutrition__macro">
                  <dt>{label}</dt>
                  <dd className="ct-nutrition__num">
                    {left !== null && left < 0 ? tNutrition('macroOver', { over: orDash(-left), target: orDash(goal ?? null, formatInt) }) : tNutrition('macroRemaining', { left: orDash(left), target: orDash(goal ?? null, formatInt) })}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </section>

      {entries === null ? (
        error ? null : (
          <p className="ct-nutrition__muted" role="status">
            {tNutrition('loading')}
          </p>
        )
      ) : (
        <>
          <p className="ct-nutrition__coverage" role="status">
            {coverage?.title}
          </p>
          <div className="ct-nutrition__declaration">
            {/* FIX-0323 (BL-232) : libellé visible et son ⓘ, au-dessus des trois choix (le ⓘ n'est plus seul sous les choix). */}
            <div className="ct-nutrition__declaration-head">
              <span>{tNutrition('dayDeclLabel')}</span>
              <InfoTip subject={tNutrition('dayDeclLabel')} text={[tNutrition('dayDeclHint'), ...(coverage?.tip ?? [])].join(' ')} />
            </div>
            <SegmentedControl<DeclarationChoice>
              label={tNutrition('dayDeclLabel')}
              value={wantedDecl[date] ?? declaration ?? 'none'}
              onChange={(next) => void chooseDeclaration(next)}
              options={[
                { value: 'none', label: tNutrition('dayDeclNone') },
                { value: 'complete', label: tNutrition('dayDeclComplete') },
                { value: 'incomplete', label: tNutrition('dayDeclIncomplete') },
              ]}
            />
          </div>
        </>
      )}

      {alert ? (
        <p role="alert" className="ct-nutrition__warning">
          {alert}
        </p>
      ) : null}

      {waiting.map((day) => (
        <div key={day} className="ct-nutrition__waiting">
          <span>{tNutrition('plateWaiting', { day: formatWeekdayDay(day) })}</span>
          <Button variant="secondary" ariaLabel={tNutrition('plateResumeLabel', { day: formatWeekdayDay(day) })} onClick={() => setMode({ kind: 'search', date: day })}>
            {tNutrition('plateResume')}
          </Button>
        </div>
      ))}

      {mode.kind === 'search' ? (
        <FoodSearchPanel key={mode.date} initialFilter={searchFilter} date={mode.date} timeNow={() => timeFor(mode.date)} onWrite={(write) => void track(write)} onCreating={(on) => setMode((m) => (m.kind === 'search' ? { ...m, creating: on } : m))} onClose={() => setMode({ kind: 'idle' })} />
      ) : mode.kind === 'quick' ? (
        <QuickAddForm date={mode.date} defaultTime={defaultTime} onSaved={() => void afterWrite()} onClose={() => setMode({ kind: 'idle' })} />
      ) : mode.kind === 'meals' ? (
        <Suspense fallback={<p className="ct-nutrition__muted" role="status">{tNutrition('loading')}</p>}>
          <QuickMeals date={mode.date} defaultTime={defaultTime} onSaved={() => void afterWrite()} onClose={() => setMode({ kind: 'idle' })} />
        </Suspense>
      ) : mode.kind === 'edit' ? (
        <EntryEditor entry={mode.entry} onSaved={() => void afterWrite()} onClose={() => setMode({ kind: 'idle' })} />
      ) : (
        <div className="ct-nutrition__add">
          <AddMenu
            onChoose={(kind) => {
              if (kind === 'recipes') setSearchFilter('recipe');
              else setSearchFilter('all');
              setMode({ kind: kind === 'recipes' ? 'search' : kind, date });
            }}
          />
        </div>
      )}

      {entries !== null && entries.length > 0 ? (
        <ul className="ct-nutrition__entries" aria-label={tNutrition('entriesLabel')}>
          {entries.map((entry) => (
            <ContextMenuZone
              key={entry.id}
              items={[
                { id: 'edit', label: tNutrition('edit'), onSelect: () => setMode({ kind: 'edit', entry, date }) },
                { id: 'delete', label: tNutrition('delete'), onSelect: () => setToDelete(entry), danger: true },
              ]}
              menuLabel={tNutrition('entryActions', { name: entry.foodName })}
              onActivate={() => setMode({ kind: 'edit', entry, date })}
            >
              {(bind) => (
                <li className="ct-nutrition__entry" {...bind}>
                  <span className="ct-nutrition__time ct-nutrition__num">{formatTime(entry.time)}</span>
                  <div className="ct-nutrition__entry-main">
                    <p className="ct-nutrition__entry-name">
                      <span>{entry.foodName}</span> <ProvenanceBadge source={entry.source} />
                    </p>
                    <p className="ct-nutrition__muted ct-nutrition__num">
                      {entry.grams === null ? null : <span>{tNutrition('gramsValue', { n: formatTenth(entry.grams) })} · </span>}
                      <MacroLine p={orDash(entry.proteinG)} c={orDash(entry.carbG)} f={orDash(entry.fatG)} />
                    </p>
                  </div>
                  <p className="ct-nutrition__entry-kcal ct-nutrition__num">{entry.kcal === null ? tNutrition('unknown') : tNutrition('kcalValue', { n: formatInt(entry.kcal) })}</p>
                  <div className="ct-nutrition__entry-actions">
                    <Button variant="secondary" ariaLabel={tNutrition('editEntry', { name: entry.foodName })} onClick={() => setMode({ kind: 'edit', entry, date })}>
                      {tNutrition('edit')}
                    </Button>
                    <Button variant="secondary" ariaLabel={tNutrition('deleteEntry', { name: entry.foodName })} onClick={() => setToDelete(entry)}>
                      {tNutrition('delete')}
                    </Button>
                  </div>
                </li>
              )}
            </ContextMenuZone>
          ))}
        </ul>
      ) : null}

      {toDelete ? (
        <ConfirmDialog
          title={tNutrition('deleteTitle', { name: toDelete.foodName })}
          description={tNutrition('deleteDescription')}
          confirmLabel={tNutrition('delete')}
          cancelLabel={tNutrition('cancel')}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setToDelete(null)}
        />
      ) : null}
    </div>
  );
}
