import { ArrowLeft } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ArchiveError, DEFAULT_THEME, EXPORT_SV, buildExportArchive, exportFitsImportLimit, parseExportArchive, type ArchiveErrorCode, type ExportData, type ParsedArchive } from '../../domain/exportImport/archive';
import { buildFullExport } from '../../domain/exportImport/fullExport';
import { planImport, type ImportMode } from '../../domain/exportImport/plan';
import { nowIso } from '../../domain/clock';
import { archiveResetVerdict } from '../../domain/dataReset';
import { isStrictHlc } from '../../domain/sync/format';
import { tExportImport, type ExportImportPlainKey } from '../../i18n/exportImportText';
import type { SetsCsvLabels } from '../../domain/exportImport/setsCsv';
import { logFailure } from '../../platform';
import { FileExportError } from '../../platform/files';
import { saveFile } from '../app/saveFile';
import { Button, ConfirmDialog, Icon, SegmentedControl, useLayout } from '../../ui';
import { useAppContainer } from '../app/AppContainerContext';
import { useNavigationStore } from '../app/navigation';
import './BodyScreen.css';

const REASON: Record<ArchiveErrorCode, ExportImportPlainKey> = {
  'not-zip': 'reasonNotZip',
  corrupt: 'reasonCorrupt',
  'missing-file': 'reasonMissingFile',
  'bad-manifest': 'reasonBadManifest',
  'wrong-app': 'reasonWrongApp',
  'future-version': 'reasonFutureVersion',
  'hash-mismatch': 'reasonHashMismatch',
  'invalid-data': 'reasonInvalidData',
};

/** C-127 : jour civil LOCAL d'un instant ISO (un export de 23 h 30 UTC n'est pas daté du jour d'avant ou d'après). */
function localDayOf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * C-127 : le thème importé s'applique aussitôt à l'interface (attribut du document et miroir local du script de premier affichage,
 * comme `applyTheme`). Écrit ici et non importé : un module du départ importé par un écran à la demande devient un bloc de plus
 * dans le départ (bundle). La barre de titre Windows suit au prochain démarrage (`startThemeSync`).
 */
function applyImportedTheme(choice: 'light' | 'dark' | 'system'): void {
  const root = document.documentElement;
  if (choice === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', choice);
  try {
    window.localStorage.setItem('ct.theme', choice);
  } catch {
    // Stockage indisponible : l'attribut est posé quand même.
  }
}

interface Preview {
  readonly name: string;
  readonly parsed: ParsedArchive;
  readonly local: ExportData;
}
type Message = { readonly kind: 'ok' | 'error'; readonly text: string };

const SETS_CSV_SCOPE = 'sets-csv-export';
const EXPORT_REREAD_SCOPE = 'export-reread';
/** DA-5 : type de la donnée que l'import refuse, nommé comme dans le compte rendu de synchro (libellés chargés au besoin) ; null si l'archive elle-même est illisible. */
async function refusedKind(error: unknown): Promise<string | null> {
  const table = error instanceof ArchiveError ? error.table : null;
  if (table === null) return null;
  const { carryKindText } = await import('../sync/carryReportText');
  return carryKindText(table);
}
/** CSV-0340 : textes écrits dans le fichier des séries (en-têtes et types de série, D-1190), depuis le catalogue de l'écran. */
const SETS_CSV_LABELS: SetsCsvLabels = {
  header: {
    date: tExportImport('csvDate'),
    heure: tExportImport('csvTime'),
    seance: tExportImport('csvWorkout'),
    exercice: tExportImport('csvExercise'),
    serie: tExportImport('csvSet'),
    type: tExportImport('csvKind'),
    repetitions: tExportImport('csvReps'),
    charge_kg: tExportImport('csvLoad'),
    duree_s: tExportImport('csvDuration'),
    distance_m: tExportImport('csvDistance'),
    rir: tExportImport('csvRir'),
    technique: tExportImport('csvTechnique'),
    cote: tExportImport('csvSides'),
  },
  kind: { warmup: tExportImport('csvKindWarmup'), work: tExportImport('csvKindWork'), drop: tExportImport('csvKindDrop'), partial: tExportImport('csvKindPartial'), timed: tExportImport('csvKindTimed') },
  technique: { myo: tExportImport('csvTechniqueMyo'), rest_pause: tExportImport('csvTechniqueRestPause') },
  sides: (left, right) => tExportImport('csvSidesValue', { left, right }),
};

/**
 * Écran « Export et import » (Plus, SPA-005, D-57). Export : archive zip enregistrée par le service de fichiers (boîte « Enregistrer
 * sous » sur PC, feuille de partage sur iPhone). Import : archive choisie, validée en entier, décrite par un aperçu (ajouts,
 * modifications, suppressions) puis appliquée en une transaction après confirmation. Tout refus est visible et la base reste intacte.
 */
export function ExportImportScreen() {
  const container = useAppContainer();
  const layout = useLayout();
  const navigate = useNavigationStore((s) => s.navigate);
  const { data, files } = container;
  const year = new Date(container.clock.nowMs()).getUTCFullYear();
  const [message, setMessage] = useState<Message | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mode, setMode] = useState<ImportMode>('merge');
  const [busy, setBusy] = useState(false);
  const [askReplace, setAskReplace] = useState(false);

  /** État local publiable + thème (absent tant qu'il vaut la valeur par défaut « system »). */
  async function readLocal(repos: typeof data.repos): Promise<ExportData> {
    const base = await (await repos.exportImport()).readExportData();
    const theme = await repos.settings.get('ui.theme');
    return theme === DEFAULT_THEME ? base : { ...base, settings: { 'ui.theme': theme } };
  }

  /** Horizon de remise à zéro appliqué par cet appareil (hlc), ou null ; lu dans `sync_meta` (chargé à la demande, comme le reste de la synchro). */
  async function readHorizon(): Promise<string | null> {
    const { META } = await import('../../sync/meta');
    const raw = await data.repos.sync.getMeta(META.dataResetApplied);
    return isStrictHlc(raw) ? raw : null;
  }

  const setsFailed = (): void => setMessage({ kind: 'error', text: tExportImport('exportSetsFailed') });

  /**
   * CSV-0340 (D-1055, D-1190 à D-1193) : fichier des séries, mis en forme par le domaine (module importé au clic seulement) depuis la même
   * lecture que l'export habituel (séances closes) ; enregistré par `saveFile` (annulation sans message, tout échec dit et inscrit au journal).
   */
  async function doExportSets(): Promise<void> {
    setMessage(null);
    setBusy(true);
    try {
      let file: { readonly name: string; readonly bytes: Uint8Array };
      try {
        const csv = await import('../../domain/exportImport/setsCsv');
        const local = await readLocal(data.repos);
        file = { name: csv.setsCsvFileName(nowIso(container.clock)), bytes: csv.encodeSetsCsv(csv.buildSetsCsv(csv.setsCsvInput(local), SETS_CSV_LABELS)) };
      } catch (error) {
        logFailure(SETS_CSV_SCOPE, error);
        setsFailed();
        return;
      }
      const outcome = await saveFile(files, { suggestedName: file.name, mime: 'text/csv', data: file.bytes }, SETS_CSV_SCOPE);
      if (outcome.status === 'saved') setMessage({ kind: 'ok', text: tExportImport('exportSetsSaved') });
      else if (outcome.status === 'failed') setsFailed();
    } finally {
      setBusy(false);
    }
  }

  async function doExport(full = false): Promise<void> {
    setMessage(null);
    setBusy(true);
    try {
      const local = await readLocal(data.repos);
      const date = nowIso(container.clock);
      const resetHorizon = await readHorizon();
      const archive = full
        ? await buildFullExport(local, { date, sv: EXPORT_SV, appVersion: container.appVersion.version ?? 'unknown', resetHorizon })
        : await buildExportArchive(local, { date, sv: EXPORT_SV, resetHorizon });
      // FIX-EXPORT C-136 : jamais d'archive qu'on ne saurait pas réimporter.
      if (!exportFitsImportLimit(archive.bytes.length)) {
        setMessage({ kind: 'error', text: tExportImport('exportNotReimportable') });
        return;
      }
      // DA-5 : relue par les règles de l'import avant d'être enregistrée : une sauvegarde inutilisable se découvre maintenant, pas le jour où elle sert.
      // D-1429 (Q-242 B) : une donnée refusée ne bloque pas l'export complet, qui sert à lire ses données sans l'app ; l'avertissement remplace le succès.
      let warning: string | null = null;
      try {
        await parseExportArchive(archive.bytes, { currentSv: EXPORT_SV, currentYear: year });
      } catch (error) {
        logFailure(EXPORT_REREAD_SCOPE, error);
        const kind = await refusedKind(error);
        if (kind === null || !full) {
          setMessage({ kind: 'error', text: kind === null ? tExportImport('exportUnreadable') : tExportImport('exportInvalidRow', { kind }) });
          return;
        }
        warning = tExportImport('exportFullNotReimportable', { kind });
      }
      const result = await files.save({ suggestedName: archive.fileName, mime: 'application/zip', data: archive.bytes });
      if (result.saved) setMessage(warning === null ? { kind: 'ok', text: tExportImport(full ? 'exportFullSaved' : 'exportSaved') } : { kind: 'error', text: warning });
    } catch (error) {
      const reason = error instanceof FileExportError ? error.reason : null;
      setMessage({ kind: 'error', text: tExportImport(reason === 'too-large' ? 'exportTooLarge' : reason === 'unavailable' ? 'exportUnavailable' : 'exportFailed') });
    } finally {
      setBusy(false);
    }
  }

  async function pick(): Promise<void> {
    setMessage(null);
    setPreview(null);
    setBusy(true);
    try {
      const picked = await files.pickBytes({ accept: ['.zip'] });
      if (picked === null) return;
      const parsed = await parseExportArchive(picked.bytes, { currentSv: EXPORT_SV, currentYear: year });
      // RESET-01 (D-187) : une archive d'avant « Repartir de zéro » ramènerait des données effacées : refus avant l'aperçu, rien n'est écrit.
      // FIX-EXPORT C-109 : la date ne suffit pas, le manifeste porte l'horizon de l'appareil qui a exporté.
      const { readResetAtMs } = await import('../../sync/dataReset');
      const verdict = archiveResetVerdict({ manifestDate: parsed.manifest.date, manifestHorizon: parsed.manifest.resetHorizon ?? null, localResetAtMs: await readResetAtMs(data.repos), localHorizon: await readHorizon() });
      if (verdict !== 'ok') {
        setMessage({ kind: 'error', text: tExportImport(verdict === 'unproven' ? 'refusedUnproven' : 'refusedBeforeReset') });
        return;
      }
      setPreview({ name: picked.name, parsed, local: await readLocal(data.repos) });
      setMode('merge');
    } catch (error) {
      const reason =
        error instanceof ArchiveError ? tExportImport(REASON[error.code]) : error instanceof FileExportError && error.reason === 'too-large' ? tExportImport('reasonTooLarge') : tExportImport('reasonUnreadable');
      setMessage({ kind: 'error', text: tExportImport('refused', { reason }) });
    } finally {
      setBusy(false);
    }
  }

  const plan = useMemo(() => (preview ? planImport(preview.local, preview.parsed.data, mode) : null), [preview, mode]);

  async function confirm(): Promise<void> {
    if (!preview) return;
    setAskReplace(false);
    setBusy(true);
    try {
      const { counts, theme } = await data.transaction(async (repos) => {
        // Le plan est recalculé dans la transaction : l'aperçu a pu vieillir (une synchro a pu écrire entre-temps).
        const fresh = await readLocal(repos);
        const final = planImport(fresh, preview.parsed.data, mode);
        await (await repos.exportImport()).applyImport(final, year);
        const theme = final.writes.settings['ui.theme'];
        if (theme !== undefined) await repos.settings.set('ui.theme', theme);
        return { counts: final.counts, theme };
      });
      // C-127 : le thème importé s'applique aussitôt (attribut du document et miroir local ; la barre de titre Windows suit au prochain démarrage), pas au prochain démarrage.
      if (theme === 'light' || theme === 'dark' || theme === 'system') applyImportedTheme(theme);
      setPreview(null);
      setMessage({ kind: 'ok', text: tExportImport('importDone', { add: counts.add, modify: counts.modify, delete: counts.delete }) });
    } catch {
      setMessage({ kind: 'error', text: tExportImport('importFailed') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ct-body-shell" data-layout={layout}>
      <div className="ct-body">
        <div className="ct-body__topRow">
          <button type="button" className="ct-body__back" aria-label={tExportImport('back')} onClick={() => navigate({ tab: 'more', screen: 'home' })}>
            <Icon icon={ArrowLeft} size="lg" />
          </button>
        </div>
        <h1 className="ct-body__title">{tExportImport('title')}</h1>

        <h2 className="ct-body__section ct-section-title">{tExportImport('sectionExport')}</h2>
        <p className="ct-body__hint">{tExportImport('exportHint')}</p>
        <p className="ct-body__hint" role="note">
          {tExportImport('exportWarning')}
        </p>
        <Button variant={preview ? 'secondary' : 'primary'} disabled={busy || !files.canSave()} onClick={() => void doExport()}>
          {tExportImport('exportButton')}
        </Button>
        <p className="ct-body__hint">{tExportImport('exportFullHint')}</p>
        <Button variant="secondary" disabled={busy || !files.canSave()} onClick={() => void doExport(true)}>
          {tExportImport('exportFullButton')}
        </Button>
        <p className="ct-body__hint">{tExportImport('exportSetsHint')}</p>
        <Button variant="secondary" disabled={busy || !files.canSave()} onClick={() => void doExportSets()}>
          {tExportImport('exportSetsButton')}
        </Button>

        <h2 className="ct-body__section ct-section-title">{tExportImport('sectionImport')}</h2>
        <p className="ct-body__hint">{tExportImport('importHint')}</p>
        <Button variant="secondary" disabled={busy} onClick={() => void pick()}>
          {tExportImport('pickButton')}
        </Button>

        {message && (
          <p className="ct-body__message" role={message.kind === 'error' ? 'alert' : 'status'}>
            {message.text}
          </p>
        )}

        {preview && plan && (
          <section className="ct-body__field" role="region" aria-label={tExportImport('previewTitle')}>
            <h3 className="ct-body__label">{tExportImport('previewTitle')}</h3>
            <p className="ct-body__hint">{tExportImport('previewFile', { name: preview.name })}</p>
            <p className="ct-body__hint">{tExportImport('previewDate', { date: localDayOf(preview.parsed.manifest.date) })}</p>
            <SegmentedControl
              label={tExportImport('modeLabel')}
              value={mode}
              onChange={setMode}
              options={[
                { value: 'merge', label: tExportImport('modeMerge') },
                { value: 'replace', label: tExportImport('modeReplace') },
              ]}
            />
            <p className="ct-body__hint">{tExportImport(mode === 'merge' ? 'mergeHint' : 'replaceHint')}</p>
            <ul className="ct-body__list">
              <li>{tExportImport('previewAdd', { n: plan.counts.add })}</li>
              <li>{tExportImport('previewModify', { n: plan.counts.modify })}</li>
              <li>{tExportImport('previewDelete', { n: plan.counts.delete })}</li>
              <li>{tExportImport('previewUnchanged', { n: plan.counts.unchanged })}</li>
            </ul>
            <Button disabled={busy} onClick={() => (mode === 'replace' && plan.counts.delete > 0 ? setAskReplace(true) : void confirm())}>
              {tExportImport('confirm')}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setPreview(null)}>
              {tExportImport('cancel')}
            </Button>
          </section>
        )}
        {askReplace && plan && (
          <ConfirmDialog title={tExportImport('replaceTitle', { n: plan.counts.delete })} description={tExportImport('replaceDescription')} confirmLabel={tExportImport('replaceConfirm')} onConfirm={() => void confirm()} onCancel={() => setAskReplace(false)} />
        )}
      </div>
    </div>
  );
}
