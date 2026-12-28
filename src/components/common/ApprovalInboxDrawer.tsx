import React, { useMemo, useState } from 'react';
import {
  X,
  ClipboardCheck,
  ArrowRight,
  AlertTriangle,
  ShieldAlert,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { ActiveTab, UserRole } from '../../types';
import { ApprovalInboxItem, ApprovalModuleKey } from '../../utils/governanceHelpers';

interface ApprovalInboxDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: ApprovalInboxItem[];
  currentRole: UserRole;
  onNavigateTab: (tab: ActiveTab) => void;
}

const FILTER_OPTIONS: { key: 'all' | ApprovalModuleKey; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'termin', label: 'Termin' },
  { key: 'addendum', label: 'Addendum' },
  { key: 'hse', label: 'K3 / PTW' },
  { key: 'rfi-ncr', label: 'RFI / NCR' },
  { key: 'bast', label: 'BAST' },
  { key: 'po', label: 'PO' },
];

export const ApprovalInboxDrawer: React.FC<ApprovalInboxDrawerProps> = ({
  isOpen,
  onClose,
  items,
  currentRole,
  onNavigateTab,
}) => {
  const [filter, setFilter] = useState<'all' | ApprovalModuleKey>('all');

  const filtered = useMemo(
    () => (filter === 'all' ? items : items.filter((i) => i.module === filter)),
    [items, filter]
  );

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: items.length };
    for (const it of items) {
      map[it.module] = (map[it.module] || 0) + 1;
    }
    return map;
  }, [items]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                Antrean Persetujuan Lintas Modul
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {items.length} item menunggu tindakan • Peran: <strong>{currentRole}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Module Filter Chips */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          {FILTER_OPTIONS.map((opt) => {
            const c = counts[opt.key] || 0;
            const active = filter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setFilter(opt.key)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap flex items-center gap-1 cursor-pointer transition-colors ${
                  active
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <span>{opt.label}</span>
                {c > 0 && (
                  <span
                    className={`px-1.5 rounded-full text-[10px] font-black ${
                      active ? 'bg-white/25 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {c}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Items List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {filtered.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Tidak ada antrean tertunda
              </p>
              <p className="text-xs text-slate-500">
                Seluruh persetujuan pada filter ini sudah bersih.
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const Icon =
                item.severity === 'critical'
                  ? ShieldAlert
                  : item.severity === 'high'
                  ? AlertTriangle
                  : Clock;
              const badgeCls =
                item.severity === 'critical'
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'
                  : item.severity === 'high'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                  : 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 hover:border-sky-400 transition-colors space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          item.severity === 'critical'
                            ? 'text-rose-500'
                            : item.severity === 'high'
                            ? 'text-amber-500'
                            : 'text-sky-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`px-1.5 py-0.5 rounded border text-[9px] font-black uppercase ${badgeCls}`}>
                            {item.moduleLabel}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 text-[9px] font-bold text-slate-700 dark:text-slate-200">
                            {item.statusBadge}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white mt-1 leading-snug">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {item.subtitle}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/70 dark:border-slate-700/70 text-[10px]">
                    <span className="text-slate-500">
                      Aktor: <strong className="text-slate-700 dark:text-slate-200">{item.actorRole}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigateTab(item.targetTab);
                        onClose();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <span>Tinjau</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
