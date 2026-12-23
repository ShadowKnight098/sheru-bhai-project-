import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Gift, Info, X } from 'lucide-react';
import { announcePolite } from '../lib/a11y';

export type ToastKind = 'success' | 'error' | 'reward' | 'info';

export interface ToastMessage {
  id: string;
  kind: ToastKind;
  title: string;
  description?: string;
}

interface ToastContextValue {
  pushToast: (kind: ToastKind, title: string, description?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

function ToastCard({ toast, index, onDismiss }: { toast: ToastMessage; index: number; onDismiss: (id: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.setAttribute('popover', 'manual');
    try {
      el.showPopover?.();
    } catch {
      // Fallback if Popover API unavailable
    }

    const startTimer = () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        if (el.contains(document.activeElement)) {
          startTimer();
          return;
        }
        onDismiss(toast.id);
      }, toast.kind === 'error' ? 6000 : 4200);
    };

    startTimer();
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      try {
        el.hidePopover?.();
      } catch {
        // ignore
      }
    };
  }, [toast.id, toast.kind, onDismiss]);

  const Icon =
    toast.kind === 'success'
      ? CheckCircle2
      : toast.kind === 'error'
        ? AlertCircle
        : toast.kind === 'reward'
          ? Gift
          : Info;

  const iconColor =
    toast.kind === 'success'
      ? 'var(--sage)'
      : toast.kind === 'error'
        ? 'var(--danger)'
        : toast.kind === 'reward'
          ? 'var(--amber)'
          : 'var(--primary)';

  return (
    <div
      ref={ref}
      id={`toast-${toast.id}`}
      className={`toast-item ${toast.kind}`}
      style={{ ['--toast-index' as string]: index }}
    >
      <Icon size={20} style={{ color: iconColor, flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{toast.title}</div>
        {toast.description && (
          <div style={{ fontSize: '0.82rem', color: 'var(--muted)', marginTop: 2 }}>{toast.description}</div>
        )}
      </div>
      <button
        type="button"
        className="icon-btn"
        style={{ width: 28, height: 28, border: 'none', background: 'transparent' }}
        aria-label="Close notification"
        onClick={() => onDismiss(toast.id)}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((kind: ToastKind, title: string, description?: string) => {
    // Suppress toast overlays while a blocking modal dialog is open
    if (document.querySelector('dialog[open]')) {
      announcePolite(`${title}${description ? `. ${description}` : ''}`);
      return;
    }
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, kind, title, description }]);
    announcePolite(`${title}${description ? `. ${description}` : ''}`);
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <p className="visually-hidden">Screen reader announcements</p>
      <div id="punchly-live-announcer" aria-live="polite" className="visually-hidden" />
      <div role="region" aria-label="Notifications" className="toast-region">
        {toasts.map((t, idx) => (
          <ToastCard key={t.id} toast={t} index={toasts.length - 1 - idx} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
