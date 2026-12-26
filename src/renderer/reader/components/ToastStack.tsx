import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { ToastItem } from '../types';

export function ToastStack({ toasts }: { toasts: ToastItem[] }) {
  if (!toasts.length) return null;
  return createPortal(
    <div className="toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div className={`toast toast-${toast.kind}`} key={toast.id} role="status">
          {toast.kind === 'success' && <CheckCircle2 size={15} />}
          {toast.kind === 'error' && <AlertTriangle size={15} />}
          {toast.kind === 'info' && <Info size={15} />}
          <span>{toast.message}</span>
        </div>
      ))}
    </div>,
    document.body,
  );
}
