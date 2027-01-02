import { createContext, useContext, useEffect, useState, type ReactElement } from 'react';
import { tLeaveGuard, type LeaveGuardWork } from '../../i18n/leaveGuardText';
import { ConfirmDialog } from '../../ui';
import { DisclosureRow, type DisclosureRowProps } from '../../ui/DisclosureRow';
import { setLeaveGuard } from './navigation';

type Guard = (leave: () => void) => void;
/** Gardes posées sous une ligne repliable : la replier démonte ces travaux, et seulement ceux-là. */
const DisclosureGuards = createContext<Set<Guard> | null>(null);

/**
 * AUDIT-0.34 (UI-6, règle C-073 / D-356) et Q-205 B : posé par un écran qui porte un travail non enregistré. Tant que `dirty` est vrai, un changement
 * d'onglet ou de section attend la réponse d'Ali ; « Continuer la saisie » ne change rien, « Quitter sans enregistrer » poursuit la navigation.
 * `ask` pose la même question pour une sortie dans l'écran (« Annuler ») ; rien de modifié : sortie directe. `guard` est à rendre dans l'écran.
 * Importé seulement par des écrans chargés à la demande.
 */
export function useLeaveGuard(dirty: boolean, work: LeaveGuardWork): { readonly guard: ReactElement | null; readonly ask: (leave: () => void) => void } {
  const [pending, setPending] = useState<{ readonly leave: () => void } | null>(null);
  const around = useContext(DisclosureGuards);
  useEffect(() => {
    if (!dirty) return undefined;
    const ask: Guard = (leave) => setPending({ leave });
    const remove = setLeaveGuard(ask);
    around?.add(ask);
    return () => {
      remove();
      around?.delete(ask);
    };
  }, [dirty, around]);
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

/**
 * D-1423 (Q-236 B) : `DisclosureRow` qui pose la même question avant de se replier sur un travail modifié. Avec `follow`, un
 * `defaultOpen` qui change rouvre ou replie la ligne, sauf sous une saisie en cours.
 */
export function GuardedDisclosure({ children, defaultOpen = false, follow = false, ...row }: Omit<DisclosureRowProps, 'beforeClose' | 'onOpen'> & { readonly follow?: boolean }) {
  const [guards] = useState(() => new Set<Guard>());
  const [asked, setAsked] = useState(defaultOpen);
  // `turn` : chaque changement suivi remonte la ligne, même refermée à la main entre-temps.
  const [applied, setApplied] = useState({ open: defaultOpen, turn: 0 });
  if (follow && asked !== defaultOpen) {
    setAsked(defaultOpen);
    if (guards.size === 0) setApplied((now) => ({ open: defaultOpen, turn: now.turn + 1 }));
  }
  return (
    <DisclosureRow key={applied.turn} {...row} defaultOpen={applied.open} beforeClose={(close) => [...guards].reduce<() => void>((next, guard) => () => guard(next), close)()}>
      <DisclosureGuards.Provider value={guards}>{children}</DisclosureGuards.Provider>
    </DisclosureRow>
  );
}
