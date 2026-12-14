import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { isTypedConfirmed, type TypedConfirmWord } from '../domain/typedConfirm';
import { t } from '../i18n';
import { Button } from './Button';
import { useFocusTrap } from './useFocusTrap';
import './ConfirmDialog.css';

export interface TypedConfirmDialogProps {
  readonly title: string;
  readonly description?: string;
  /** Mot à taper (D-1022). */
  readonly word: TypedConfirmWord;
  /** Invite au-dessus du champ (« Pour confirmer, tape OUBLIER »), résolue par l'appelant. */
  readonly prompt: string;
  readonly confirmLabel: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/**
 * PLUS-0324 (D-1022) : confirmation à taper des actions destructives de « Avancé ». Même fenêtre que `ConfirmDialog` ; le bouton ne
 * s'active qu'avec le mot tapé, le focus est posé sur le champ, Échap annule. Importé directement (`../../ui/TypedConfirmDialog`).
 */
export function TypedConfirmDialog({ title, description, word, prompt, confirmLabel, onConfirm, onCancel }: TypedConfirmDialogProps) {
  const [typed, setTyped] = useState('');
  const descriptionId = useId();
  const ref = useFocusTrap<HTMLDivElement>({ active: true, onEscape: onCancel });
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  const ok = isTypedConfirmed(typed, word);
  return createPortal(
    <div className="ct-confirm__backdrop">
      <div ref={ref} role="alertdialog" aria-modal="true" aria-label={title} aria-describedby={description ? descriptionId : undefined} tabIndex={-1} className="ct-confirm">
        <h2 className="ct-confirm__title">{title}</h2>
        {description && (
          <p id={descriptionId} className="ct-confirm__description">
            {description}
          </p>
        )}
        <label className="ct-confirm__description">
          <span>{prompt}</span>
          <input ref={input} value={typed} placeholder={word} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(event) => setTyped(event.target.value)} />
        </label>
        <div className="ct-confirm__actions">
          <div className="ct-confirm__cancel">
            <Button variant="secondary" fullWidth onClick={onCancel}>
              {t('common.cancel')}
            </Button>
          </div>
          <Button variant="danger" disabled={!ok} onClick={onConfirm} className="ct-confirm__confirm">
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
