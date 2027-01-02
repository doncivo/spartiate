import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNoticeStore } from './notice';
import { t } from '../../i18n';
import { Toast } from '../../ui';
import { useAppContainer } from './AppContainerContext';
import { undoMessage, type UndoableCommand } from './undo';
import './UndoToast.css';

/** Deux appuis plus rapprochés sont un double appui : le second ne touche pas la commande reproposée au même endroit (D-1428). */
const DOUBLE_TAP_MS = 500;

/**
 * Bandeau « Annuler » global (T-13, Gestes.html) : monté une fois dans la coquille de l'app (App.tsx),
 * au-dessus des écrans, feuilles et panneaux. Il affiche 5 s la dernière commande de la pile
 * (`UndoStack`, ADR 0005) ; un nouveau `push` relance le délai. Il porte aussi le raccourci
 * Ctrl+Z (`app.undo`, hors champ de saisie, registre de raccourcis) : annule la dernière commande
 * de la pile, même après la disparition du message, quel que soit l'écran affiché.
 *
 * Résultat 'stale' (l'élément a changé depuis) : rien n'est écrit, message « Action impossible à annuler ».
 * Échec d'écriture : message dédié. Jamais de rejet non géré.
 *
 * D-1428 : si la commande annulée avait remplacé à l'écran une commande du même `group`, celle-ci est reproposée 5 s. Sans `group`, rien ne change.
 */
export function UndoToast() {
  const container = useAppContainer();
  const snapshot = useSyncExternalStore(container.undo.subscribe, container.undo.getSnapshot);
  // `closedAt` mémorise le `pushCount` déjà fermé (bouton « Annuler », Ctrl+Z ou délai écoulé) :
  // le message reste masqué tant qu'aucune nouvelle commande n'arrive.
  const [closedAt, setClosedAt] = useState(-1);
  const [again, setAgain] = useState<{ readonly command: UndoableCommand | undefined; readonly count: number }>({ command: undefined, count: 0 });
  const replaced = useRef(new WeakMap<UndoableCommand, UndoableCommand>());
  const shown = useRef<{ readonly command: UndoableCommand | null; readonly pushCount: number }>({ command: null, pushCount: 0 });
  const tappedAt = useRef<number | null>(null);
  const notice = useNoticeStore((s) => s.notice);
  const showNotice = useNoticeStore((s) => s.show);
  const clearNotice = useNoticeStore((s) => s.clear);

  const runUndo = useCallback(async (): Promise<void> => {
    const { top, pushCount } = container.undo.getSnapshot();
    setClosedAt(pushCount);
    setAgain((now) => ({ ...now, command: undefined }));
    try {
      const result = await container.undo.undoLast();
      if (result.status === 'stale') showNotice('message' in result && result.message !== undefined ? result.message : t('undo.stale'));
    } catch {
      showNotice(t('undo.failed'));
    }
    const previous = top === null ? undefined : replaced.current.get(top);
    if (previous !== undefined) setAgain((now) => ({ command: previous, count: now.count + 1 }));
  }, [container, showNotice]);

  // Le message appartient à ce bandeau : il ne survit pas à son démontage (tests, changement de conteneur).
  useEffect(() => clearNotice, [clearNotice]);

  // Une nouvelle action annulable prend la place d'un message : le bandeau « Annuler » prime.
  useEffect(() => {
    if (snapshot.pushCount > 0) clearNotice();
  }, [snapshot.pushCount, clearNotice]);

  const tapUndo = (): void => {
    const since = tappedAt.current === null ? Infinity : container.clock.nowMs() - tappedAt.current;
    if (snapshot.top === again.command && since >= 0 && since < DOUBLE_TAP_MS) return;
    tappedAt.current = container.clock.nowMs();
    void runUndo();
  };

  useEffect(() => container.shortcuts.register('app.undo', () => void runUndo()), [container, runUndo]);

  const undoVisible = snapshot.top !== null && (snapshot.pushCount !== closedAt || snapshot.top === again.command);
  useEffect(() => {
    const before = shown.current;
    const command = undoVisible ? snapshot.top : null;
    // Nouvelle action arrivée pendant que la précédente du même groupe était encore proposée.
    if (command !== null && before.command !== null && snapshot.pushCount !== before.pushCount && command.group !== undefined && command.group === before.command.group) replaced.current.set(command, before.command);
    shown.current = { command, pushCount: snapshot.pushCount };
  }, [undoVisible, snapshot]);
  if (!notice && !undoVisible) return null;
  // C-120 : un message arrivé pendant le délai se pose au-dessus du bandeau « Annuler » au lieu de le masquer (le geste reste possible).
  return (
    <div className="ct-undo-host">
      {notice && <Toast message={notice.text} resetKey={notice.id} onTimeout={clearNotice} />}
      {undoVisible && snapshot.top !== null && (
        <Toast
          message={undoMessage(snapshot.top)}
          onAction={tapUndo}
          onTimeout={() => {
            setClosedAt(snapshot.pushCount);
            setAgain((now) => ({ ...now, command: undefined }));
          }}
          resetKey={snapshot.pushCount + again.count}
        />
      )}
    </div>
  );
}
