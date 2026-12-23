import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  wide?: boolean;
  lightDismiss?: boolean;
  children: React.ReactNode;
}

export function Modal({ open, onClose, title, wide = false, lightDismiss = true, children }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;

    const onCloseEvent = () => {
      el.returnValue = '';
      onClose();
    };

    el.addEventListener('close', onCloseEvent);

    let downOut = false;
    const hitOutside = (ev: PointerEvent) => {
      const box = el.getBoundingClientRect();
      return ev.clientX < box.left || ev.clientX > box.right || ev.clientY < box.top || ev.clientY > box.bottom;
    };
    const needPolyfill = lightDismiss && !('closedBy' in HTMLDialogElement.prototype);
    const onDown = (ev: PointerEvent) => { downOut = hitOutside(ev); };
    const onUp = (ev: PointerEvent) => {
      if (downOut && hitOutside(ev) && el.open) el.close();
      downOut = false;
    };

    if (needPolyfill) {
      el.addEventListener('pointerdown', onDown);
      el.addEventListener('pointerup', onUp);
    }

    return () => {
      el.removeEventListener('close', onCloseEvent);
      if (needPolyfill) {
        el.removeEventListener('pointerdown', onDown);
        el.removeEventListener('pointerup', onUp);
      }
    };
  }, [onClose, lightDismiss]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      className={`punchly-dialog${wide ? ' wide' : ''}`}
      {...({ closedby: lightDismiss ? 'any' : 'closerequest' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h1 id={headingId}>{title}</h1>
        <form method="dialog">
          <button type="submit" className="icon-btn" aria-label="Close">
            <X size={18} aria-hidden="true" />
          </button>
        </form>
      </div>
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}
