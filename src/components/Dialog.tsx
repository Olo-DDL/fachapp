/**
 * Własne okna dialogowe (zamiast alert/confirm) na bazie <dialog> – obsługa fokusu i klawisza Esc
 * zapewniona przez przeglądarkę.
 */
import { useEffect, useRef, type ReactNode } from 'react';

interface DialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Wyświetl jako arkusz od dołu (wygodniej jedną ręką). */
  sheet?: boolean;
}

export function Dialog({ open, title, onClose, children, sheet = false }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // klik w tło zamyka
      }}
      aria-labelledby="dialog-title"
      className={`m-0 w-full max-w-none bg-transparent p-0 backdrop:bg-black/50 ${
        sheet ? 'mt-auto' : 'mx-auto my-auto max-w-md px-3'
      }`}
    >
      {open && (
        <div className={`bg-white p-5 ${sheet ? 'rounded-t-3xl pb-8' : 'rounded-2xl'}`}>
          <h2 id="dialog-title" className="mb-4 text-xl font-bold">
            {title}
          </h2>
          {children}
        </div>
      )}
    </dialog>
  );
}

interface ConfirmProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ open, title, message, confirmLabel, danger, onConfirm, onCancel }: ConfirmProps) {
  return (
    <Dialog open={open} title={title} onClose={onCancel}>
      <div className="mb-6 text-slate-800">{message}</div>
      <div className="flex gap-3">
        <button className="btn-secondary flex-1" onClick={onCancel} autoFocus>
          Anuluj
        </button>
        <button className={`${danger ? 'btn-danger' : 'btn-primary'} flex-1`} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
