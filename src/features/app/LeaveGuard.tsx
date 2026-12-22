import { useEffect, useState } from 'react';
import { tLeaveGuard, type LeaveGuardWork } from '../../i18n/leaveGuardText';
import { ConfirmDialog } from '../../ui';
import { setLeaveGuard } from './navigation';

/**
 * AUDIT-0.34 (UI-6, règle C-073 / D-356) : posé par un écran qui porte un travail non enregistré. Tant que `dirty` est vrai, un changement
 * d'onglet ou de section attend la réponse d'Ali ; « Continuer la saisie » ne change rien, « Quitter sans enregistrer » poursuit la navigation.
 * Importé seulement par des écrans chargés à la demande.
 */
export function LeaveGuard({ dirty, work }: { readonly dirty: boolean; readonly work: LeaveGuardWork }) {
  const [pending, setPending] = useState<{ readonly leave: () => void } | null>(null);
  useEffect(() => (dirty ? setLeaveGuard((leave) => setPending({ leave })) : undefined), [dirty]);
  if (pending === null) return null;
  return (
    <ConfirmDialog
      title={tLeaveGuard('title')}
      description={tLeaveGuard(work)}
      confirmLabel={tLeaveGuard('confirm')}
      cancelLabel={tLeaveGuard('stay')}
      onCancel={() => setPending(null)}
      onConfirm={() => {
        setPending(null);
        pending.leave();
      }}
    />
  );
}
