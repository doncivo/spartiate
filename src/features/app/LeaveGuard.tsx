import { useEffect, useState, type ReactElement } from 'react';
import { tLeaveGuard, type LeaveGuardWork } from '../../i18n/leaveGuardText';
import { ConfirmDialog } from '../../ui';
import { setLeaveGuard } from './navigation';

/**
 * AUDIT-0.34 (UI-6, règle C-073 / D-356) et Q-205 B : posé par un écran qui porte un travail non enregistré. Tant que `dirty` est vrai, un changement
 * d'onglet ou de section attend la réponse d'Ali ; « Continuer la saisie » ne change rien, « Quitter sans enregistrer » poursuit la navigation.
 * `ask` pose la même question pour une sortie dans l'écran (« Annuler ») ; rien de modifié : sortie directe. `guard` est à rendre dans l'écran.
 * Importé seulement par des écrans chargés à la demande.
 */
export function useLeaveGuard(dirty: boolean, work: LeaveGuardWork): { readonly guard: ReactElement | null; readonly ask: (leave: () => void) => void } {
  const [pending, setPending] = useState<{ readonly leave: () => void } | null>(null);
  useEffect(() => (dirty ? setLeaveGuard((leave) => setPending({ leave })) : undefined), [dirty]);
  const guard =
    pending === null ? null : (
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
  return { guard, ask: (leave) => (dirty ? setPending({ leave }) : leave()) };
}

export function LeaveGuard({ dirty, work }: { readonly dirty: boolean; readonly work: LeaveGuardWork }) {
  return useLeaveGuard(dirty, work).guard;
}
