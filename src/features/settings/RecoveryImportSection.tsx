import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MAX_LINES, SHORTCUT_REJECT_REASONS, type ShortcutRejectReason } from '../../domain/recovery';
import { utcToLocal } from '../../domain/timeZone';
import type { RecoveryImportState, RecoverySampleType } from '../../db/repositories/recoverySampleRepository';
import { tHealth, type HealthPlainKey } from '../../i18n/healthText';
import type { ShortcutFilesReader } from '../../platform/shortcutFiles';
import { detectTimeZone } from '../../platform/timeZone';
import { logFailure } from '../../platform/desktop/log';
import { Button } from '../../ui';
import { useAppContainer } from '../app/AppContainerContext';
import { parseImportTrouble, type ImportTrouble } from '../../domain/recovery/importTrouble';
import { importTroubleLines } from '../../i18n/importTroubleText';
import { useSyncedData } from '../sync/remoteChanges';
import { importLog, shortcutImportFor, type FileOutcome, type ImportRunResult } from './recoveryImport';
import { importStatusMessage } from './recoveryImport/statusMessage';
import { formatLocaleNumber } from '../../i18n/units';

const TYPES: readonly { readonly type: RecoverySampleType; readonly label: HealthPlainKey }[] = [
  { type: 'hrv', label: 'recTypeHrv' },
  { type: 'fc-repos', label: 'recTypeRestingHr' },
  { type: 'sommeil', label: 'recTypeSleep' },
  { type: 'pas', label: 'recTypeSteps' },
];

const reasonLabel = (reason: ShortcutRejectReason): string => tHealth(`recReason_${reason}` as HealthPlainKey);

function lastImportText(state: RecoveryImportState): string {
  const local = utcToLocal(state.importedAt, detectTimeZone() ?? 'Europe/Paris');
  const [y = '', m = '', d = ''] = local.date.split('-');
  return tHealth('recLast', { date: `${d}/${m}/${y}`, time: local.time });
}

/**
 * Section « Raccourcis » de l'écran Apple Santé (récupération, I5-01 point 1.7, D-69). iPhone : dernier import par type, lignes lues et refusées
 * (par raison pour le dernier import de la session ; le total seul est gardé en base), « Importer maintenant ». PC : une phrase. Aucune valeur de
 * santé n'est affichée, seulement des comptes.
 */
export function RecoveryImportSection({ reader, fallback }: { readonly reader?: ShortcutFilesReader; readonly fallback?: ShortcutFilesReader }) {
  const container = useAppContainer();
  const service = useMemo(() => shortcutImportFor(container, reader, fallback), [container, reader, fallback]);
  const [states, setStates] = useState<readonly RecoveryImportState[]>([]);
  const [run, setRun] = useState<ImportRunResult | null>(service.lastRun());
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** SF-4 : échec gardé du dernier import (automatique ou non), dit jusqu'au succès. */
  const [trouble, setTrouble] = useState<ImportTrouble | null>(null);
  // UI-3 : import automatique pendant que l'écran est ouvert (échec gardé changé, ou fichiers importés) : dates, comptes et échec sont relus.
  const synced = useSyncedData(['recovery-import', 'recovery_day']);
  const live = useRef(true);
  const messageRef = useRef<HTMLParagraphElement>(null);
  const pc = container.platform.os !== 'ios' || container.platform.runtime !== 'tauri';

  const refresh = useCallback(async () => {
    try {
      const list = await (await container.data.repos.recoverySamples()).listImportStates();
      if (live.current) setStates(list);
    } catch {
      /* l'état affiché reste « jamais importé » : l'import réessaie */
    }
  }, [container]);

  useEffect(() => {
    live.current = true;
    if (!pc) {
      void container.data.repos.recoverySamples().then((repo) => repo.listImportStates()).then(
        (list) => {
          if (!live.current) return;
          setStates(list);
          setRun((now) => service.lastRun() ?? now);
        },
        () => undefined,
      );
    }
    return () => {
      live.current = false;
    };
  }, [pc, container, service, synced]);

  useEffect(() => {
    if (pc) return undefined;
    let mounted = true;
    void container.data.repos.settings.get('recovery.importTrouble').then(
      (value) => {
        if (mounted) setTrouble(parseImportTrouble(value));
      },
      () => logFailure('recovery-import', 'trouble-read-failed'),
    );
    return () => {
      mounted = false;
    };
  }, [pc, container, synced]);

  // Le message est près du bouton : on le ramène dans la vue (au-dessus de la barre d'onglets) à chaque nouvelle phrase.
  useEffect(() => {
    if (message !== null) messageRef.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [message, run]);

  /** « Importer maintenant » relit le dossier sante ; « Choisir les fichiers » ouvre le sélecteur, en secours (D-90). */
  async function importNow(trigger: 'manual' | 'pick'): Promise<void> {
    setBusy(true);
    setMessage(null);
    const result = await service.run(trigger).catch(() => null);
    if (!live.current) return;
    setBusy(false);
    if (result === null) {
      importLog('recovery-import-run-failed', {});
      return setMessage(tHealth('shortcutFailed'));
    }
    if (result.status === 'done') {
      setRun(result);
      await refresh();
    }
    setMessage(importStatusMessage(result));
  }

  return (
    <section className="ct-body__card ct-flat" aria-label={tHealth('recTitle')}>
      <h2 className="ct-body__section ct-section-title">{tHealth('recTitle')}</h2>
      {pc ? (
        <p className="ct-body__hint">{tHealth('recPcOnly')}</p>
      ) : (
        <>
          <p className="ct-body__hint">{tHealth('recHint')}</p>
          <p className="ct-body__hint">{tHealth('recPickHint')}</p>
          {importTroubleLines(trouble, detectTimeZone() ?? 'Europe/Paris').map((line) => (
            <p key={line} className="ct-body__message" role="alert">
              {line}
            </p>
          ))}
          {TYPES.map(({ type, label }) => (
            <TypeRow key={type} label={tHealth(label)} state={states.find((s) => s.type === type) ?? null} outcome={run?.files.find((f) => f.type === type) ?? null} run={run} />
          ))}
          <Button className="ct-body__save" disabled={busy} onClick={() => void importNow('manual')}>
            {busy ? tHealth('recImporting') : tHealth('recImportNow')}
          </Button>
          <Button className="ct-body__save" disabled={busy} onClick={() => void importNow('pick')}>
            {tHealth('recPickFiles')}
          </Button>
          {message !== null && (
            <p ref={messageRef} className="ct-body__message" role="status">
              {message}
            </p>
          )}
          <p className="ct-body__hint">{tHealth('recGuide')}</p>
        </>
      )}
    </section>
  );
}

/**
 * Phrase d'absence d'un type (I5-05 point 4) : celle d'origine tant que rien n'a jamais été importé pour ce type ; sinon l'heure et l'origine de la
 * lecture qui n'a rien trouvé, sans contredire les comptes du dernier import réussi affichés dessous.
 */
function absentText(state: RecoveryImportState | null, run: ImportRunResult | null): string {
  const time = run?.at ? utcToLocal(run.at, detectTimeZone() ?? 'Europe/Paris').time : null;
  if (time !== null && run?.trigger === 'pick') return tHealth('recAbsentPick', { time });
  if (time !== null && state !== null) return tHealth('recAbsentAuto', { time });
  return tHealth('recAbsent');
}

function TypeRow({ label, state, outcome, run }: { readonly label: string; readonly state: RecoveryImportState | null; readonly outcome: FileOutcome | null; readonly run: ImportRunResult | null }) {
  const imported = outcome?.state === 'imported' ? outcome : null;
  const counts = imported ?? state;
  const rejectedTotal = imported ? imported.rejectedTotal : (state?.rejected ?? 0);
  const reasons = imported?.rejected ? SHORTCUT_REJECT_REASONS.filter((r) => (imported.rejected?.[r] ?? 0) > 0) : [];
  return (
    <div className="ct-body__hint">
      <strong>{label}</strong>
      <p>{state === null ? tHealth('recNever') : lastImportText(state)}</p>
      {outcome?.state === 'absent' && <p>{absentText(state, run)}</p>}
      {outcome?.state === 'unreadable' && <p>{tHealth('recUnreadable')}</p>}
      {outcome?.state === 'unterminated' && <p role="alert">{tHealth('recUnterminated')}</p>}
      {outcome?.state === 'failed' && (
        <p role="alert">{tHealth('recFailed')}</p>
      )}
      {counts !== null && <p>{tHealth('recCounts', { added: counts.added, duplicates: counts.duplicates, rejected: rejectedTotal })}</p>}
      {imported?.truncated && <p>{tHealth('recTruncated', { max: formatLocaleNumber(MAX_LINES) })}</p>}
      {reasons.length > 0 && (
        <ul aria-label={tHealth('recRejectedBy')}>
          {reasons.map((r) => (
            <li key={r}>{tHealth('recRejectedReason', { label: reasonLabel(r), count: imported?.rejected?.[r] ?? 0 })}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
