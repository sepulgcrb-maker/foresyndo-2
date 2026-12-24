import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Info,
  XCircle,
  X,
  HelpCircle,
} from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
}

export interface ConfirmOptions {
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface ConfirmRequest {
  message: string;
  options?: ConfirmOptions;
  resolve: (confirmed: boolean) => void;
}

type ToastListener = (item: ToastItem) => void;
type ConfirmListener = (req: ConfirmRequest) => void;

const toastListeners = new Set<ToastListener>();
const confirmListeners = new Set<ConfirmListener>();
let nextToastId = 1;

function inferToastVariant(message: string): ToastVariant {
  const lower = message.toLowerCase();
  if (
    lower.includes('gagal') ||
    lower.includes('tidak dapat') ||
    lower.includes('error') ||
    lower.includes('tidak valid')
  ) {
    return 'error';
  }
  if (
    lower.includes('mohon') ||
    lower.includes('wajib') ||
    lower.includes('pilih setidaknya') ||
    lower.includes('hanya ') ||
    lower.includes('masih terdapat') ||
    lower.includes('harus ')
  ) {
    return 'warning';
  }
  if (
    lower.includes('berhasil') ||
    lower.includes('selamat') ||
    lower.includes('resmi disahkan') ||
    lower.includes('disetujui')
  ) {
    return 'success';
  }
  return 'info';
}

export function showToast(message: string, variant?: ToastVariant) {
  const cleanMessage = message.replace(/^[✅⚠️❌ℹ️\s]+/, '').trim();
  const item: ToastItem = {
    id: nextToastId++,
    message: cleanMessage,
    variant: variant ?? inferToastVariant(cleanMessage),
  };
  toastListeners.forEach((listener) => listener(item));
}

export function confirmAction(
  message: string,
  options?: ConfirmOptions
): Promise<boolean> {
  return new Promise((resolve) => {
    if (confirmListeners.size === 0) {
      resolve(true);
      return;
    }
    const req: ConfirmRequest = { message, options, resolve };
    confirmListeners.forEach((listener) => listener(req));
  });
}

export const AppDialogHost: React.FC = () => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmQueue, setConfirmQueue] = useState<ConfirmRequest[]>([]);

  useEffect(() => {
    const onToast: ToastListener = (item) => {
      setToasts((prev) => [...prev.slice(-4), item]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, 4200);
    };

    const onConfirm: ConfirmListener = (req) => {
      setConfirmQueue((prev) => [...prev, req]);
    };

    toastListeners.add(onToast);
    confirmListeners.add(onConfirm);
    return () => {
      toastListeners.delete(onToast);
      confirmListeners.delete(onConfirm);
    };
  }, []);

  const activeConfirm = confirmQueue[0] ?? null;

  const handleConfirmDecision = (accepted: boolean) => {
    if (!activeConfirm) return;
    activeConfirm.resolve(accepted);
    setConfirmQueue((prev) => prev.slice(1));
  };

  useEffect(() => {
    if (!activeConfirm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleConfirmDecision(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const dismissToast = (id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const getToastStyles = (variant: ToastVariant) => {
    switch (variant) {
      case 'success':
        return {
          container:
            'bg-emerald-950/95 border-emerald-500/40 text-emerald-50',
          icon: CheckCircle2,
          iconColor: 'text-emerald-400',
        };
      case 'error':
        return {
          container: 'bg-red-950/95 border-red-500/40 text-red-50',
          icon: XCircle,
          iconColor: 'text-red-400',
        };
      case 'warning':
        return {
          container: 'bg-amber-950/95 border-amber-500/40 text-amber-50',
          icon: AlertTriangle,
          iconColor: 'text-amber-400',
        };
      case 'info':
      default:
        return {
          container: 'bg-slate-900/95 border-sky-500/40 text-slate-50',
          icon: Info,
          iconColor: 'text-sky-400',
        };
    }
  };

  return (
    <>
      {/* Stacked Toast Notifications */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-4 right-4 z-[9999] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
          aria-live="polite"
        >
          {toasts.map((toast) => {
            const style = getToastStyles(toast.variant);
            const Icon = style.icon;
            return (
              <div
                key={toast.id}
                className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-xl border shadow-2xl backdrop-blur-md text-xs leading-relaxed transition-all ${style.container}`}
              >
                <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${style.iconColor}`} />
                <div className="flex-1 whitespace-pre-line font-medium">
                  {toast.message}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  className="text-white/60 hover:text-white transition-colors shrink-0 cursor-pointer"
                  aria-label="Tutup notifikasi"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirmation Modal */}
      {activeConfirm && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
          onClick={() => handleConfirmDecision(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div
                className={`p-2.5 rounded-xl shrink-0 ${
                  activeConfirm.options?.danger
                    ? 'bg-red-500/10 text-red-500 border border-red-500/20'
                    : 'bg-orange-500/10 text-orange-500 border border-orange-500/20'
                }`}
              >
                {activeConfirm.options?.danger ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : (
                  <HelpCircle className="w-5 h-5" />
                )}
              </div>
              <div className="space-y-1 flex-1">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  {activeConfirm.options?.title || 'Konfirmasi Tindakan'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {activeConfirm.message}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleConfirmDecision(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
              >
                {activeConfirm.options?.cancelLabel || 'Batal'}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmDecision(true)}
                className={`px-4 py-2 rounded-xl text-xs font-bold text-white shadow-md transition-colors cursor-pointer ${
                  activeConfirm.options?.danger
                    ? 'bg-red-600 hover:bg-red-700 shadow-red-600/20'
                    : 'bg-orange-500 hover:bg-orange-600 shadow-orange-500/20'
                }`}
              >
                {activeConfirm.options?.confirmLabel || 'Ya, Lanjutkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
