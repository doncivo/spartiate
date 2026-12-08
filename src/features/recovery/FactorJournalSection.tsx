import { useEffect, useRef, useState } from 'react';
import { todayLocal } from '../../domain/clock';
import type { LocalDate } from '../../domain/types';
import type { FactorEntry, RecoveryFactorRecord } from '../../db/repositories';
import { tRecoveryFactors } from '../../i18n/recoveryFactorsText';
import { useAppContainer } from '../app/AppContainerContext';
import { useSyncedData } from '../sync/remoteChanges';
import { FactorJournalCard } from './FactorJournalCard';

/**
 * TODAY-0321 (D-1030) : le journal de facteurs de la veille (9 cases) quitte la carte Récupération et s'ouvre dans le check-in du matin. Même
 * lecture et même écriture qu'avant (saisies enchaînées dans l'ordre des tapes ; relecture une fois la file vidée ; échec dit, case revenue à
 * l'état enregistré). `onChanged` : le check-in relit son résumé replié.
 */
const DAY_MS = 86_400_000;
const yesterday = (day: string): LocalDate => new Date(Date.parse(`${day}T00:00:00.000Z`) - DAY_MS).toISOString().slice(0, 10) as LocalDate;

export function FactorJournalSection({ onChanged }: { readonly onChanged?: () => void }) {
  const container = useAppContainer();
  const day = yesterday(todayLocal(container.clock));
  const [saved, setSaved] = useState<RecoveryFactorRecord | null | undefined>(undefined);
  const [readFailed, setReadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  /** Remonte la carte après un échec d'écriture : la case revient à l'état enregistré. */
  const [resetEpoch, setResetEpoch] = useState(0);
  const synced = useSyncedData(['recovery_factor']);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const batchFailed = useRef(false);

  useEffect(() => {
    let live = true;
    void (async () => (await container.data.repos.recoveryFactors()).get(day))().then(
      (record) => {
        if (!live) return;
        setSaved(record);
        setReadFailed(false);
      },
      () => {
        if (live) setReadFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [container, day, synced, attempt]);

  const save = (next: FactorEntry | null): void => {
    pending.current += 1;
    queue.current = queue.current.then(async () => {
      try {
        const repo = await container.data.repos.recoveryFactors();
        if (next === null) await repo.clear(day);
        else await repo.save(day, next);
      } catch {
        // Le compteur n'est jamais remis à zéro : les saisies déjà en file se décomptent toutes (il ne devient jamais négatif).
        batchFailed.current = true;
      }
      pending.current -= 1;
      if (pending.current === 0) {
        setFailed(batchFailed.current);
        if (batchFailed.current) setResetEpoch((n) => n + 1);
        batchFailed.current = false;
        setAttempt((n) => n + 1);
        onChanged?.();
      }
    });
  };

  if (readFailed) return <p className="ct-today__muted" role="alert">{tRecoveryFactors('saveFailed')}</p>;
  if (saved === undefined) return null;
  return <FactorJournalCard key={resetEpoch} day={day} entry={saved} version={saved?.hlc ?? ''} failed={failed} onChange={save} />;
}
