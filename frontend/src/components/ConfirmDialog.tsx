import { useEffect, useRef, type KeyboardEvent } from 'react';
import type { ConfirmDialogState } from '../context/types';

interface ConfirmDialogProps {
  dialog: ConfirmDialogState;
}

export default function ConfirmDialog({ dialog }: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancelRef.current?.focus();
    return () => previousFocusRef.current?.focus();
  }, []);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      dialog.onCancel();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = dialogRef.current?.querySelectorAll<HTMLElement>(
      'button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])'
    );
    if (!controls?.length) return;
    const first = controls[0];
    const last = controls[controls.length - 1];
    const focusIsInside = dialogRef.current?.contains(document.activeElement);
    if (!focusIsInside) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className='dialog-backdrop'
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) dialog.onCancel();
      }}
    >
      <div
        ref={dialogRef}
        className='confirm-dialog'
        role='dialog'
        aria-modal='true'
        aria-labelledby='confirm-dialog-title'
        aria-describedby='confirm-dialog-message'
        onKeyDown={handleKeyDown}
      >
        <h2 id='confirm-dialog-title'>{dialog.title}</h2>
        <p id='confirm-dialog-message'>{dialog.message}</p>
        <div className='dialog-actions'>
          <button
            ref={cancelRef}
            className='button button-outline'
            onClick={dialog.onCancel}
            type='button'
          >
            Cancel
          </button>
          <button
            className={`button ${dialog.variant === 'danger' ? 'button-danger' : 'button-primary'}`}
            onClick={dialog.onConfirm}
            type='button'
          >
            {dialog.variant === 'danger' ? 'Delete' : 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}
