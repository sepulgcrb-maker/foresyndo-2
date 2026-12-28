import React, { useState } from 'react';
import { ShieldAlert, X, AlertTriangle } from 'lucide-react';
import { GatekeeperStatus } from '../../utils/governanceHelpers';

interface GatekeeperOverrideModalProps {
  isOpen: boolean;
  actionLabel: string;
  gatekeeper: GatekeeperStatus;
  canOverride: boolean;
  onClose: () => void;
  onConfirmOverride: (reason: string) => void;
}

export const GatekeeperOverrideModal: React.FC<GatekeeperOverrideModalProps> = ({
  isOpen,
  actionLabel,
  gatekeeper,
  canOverride,
  onClose,
  onConfirmOverride,
}) => {
  const [reason, setReason] = useState('');

  if (!isOpen) return null;

  const isValid = reason.trim().length >= 10;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-rose-500/40 shadow-2xl overflow-hidden">
        <div className="p-5 bg-rose-500/10 border-b border-rose-500/20 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-xl bg-rose-500/20 text-rose-600 dark:text-rose-400 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-rose-700 dark:text-rose-300">
                Peringatan Gatekeeper Mutu &amp; K3
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Sebelum melanjutkan <strong>{actionLabel}</strong>, sistem mendeteksi temuan kritis yang belum selesai.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setReason('');
              onClose();
            }}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="space-y-2">
            {gatekeeper.criticalTickets.slice(0, 4).map((t) => (
              <div
                key={t.id}
                className="p-2.5 rounded-xl bg-rose-500/5 border border-rose-500/25 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white truncate">
                    [NCR {t.priority}] {t.number} — {t.title}
                  </p>
                  <p className="text-[11px] text-slate-500">Status: {t.status} • Target: {t.dueDate || '-'}</p>
                </div>
              </div>
            ))}
            {gatekeeper.openIncidents.slice(0, 4).map((inc) => (
              <div
                key={inc.id}
                className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white truncate">
                    [{inc.type}] {inc.title}
                  </p>
                  <p className="text-[11px] text-slate-500">Lokasi: {inc.location} • Status: {inc.status}</p>
                </div>
              </div>
            ))}
          </div>

          {canOverride ? (
            <div className="space-y-1.5">
              <label className="block font-bold text-slate-800 dark:text-slate-200">
                Alasan Override Tertulis (Wajib MK / Owner, minimal 10 karakter)
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Contoh: Disetujui bersyarat — pekerjaan perbaikan NCR-002 dijadwalkan selesai paralel dalam masa pemeliharaan dan dijamin retensi 5%..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs outline-none focus:border-rose-500"
              />
              <p className="text-[10px] text-slate-500">
                Keputusan override dan alasan tertulis ini akan dicatat otomatis ke dalam Audit Log proyek.
              </p>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              Hanya peran <strong>Konsultan MK</strong> atau <strong>Owner / Direktur</strong> yang dapat melakukan override bersyarat dengan alasan tertulis.
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2 bg-slate-50 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => {
              setReason('');
              onClose();
            }}
            className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
          >
            Batal &amp; Tinjau Temuan
          </button>
          {canOverride && (
            <button
              type="button"
              disabled={!isValid}
              onClick={() => {
                onConfirmOverride(reason.trim());
                setReason('');
              }}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 text-white text-xs font-black cursor-pointer"
            >
              Setujui dengan Override
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
