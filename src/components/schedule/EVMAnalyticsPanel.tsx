import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { TrendingUp, TrendingDown, Download, Activity, Wallet } from 'lucide-react';
import { ContractorTransaction, PaymentTerm, ProjectInfo, WorkItem } from '../../types';
import { formatIDR, generateSCurveData } from '../../utils/calculations';
import { computeEVMMetrics, generateEVMPDF } from '../../utils/operationsPdfExporter';
import { showToast } from '../common/AppDialogHost';

interface EVMAnalyticsPanelProps {
  project: ProjectInfo;
  workItems: WorkItem[];
  contractorTransactions: ContractorTransaction[];
  paymentTerms: PaymentTerm[];
  onAddAuditLog?: (action: string, details: string) => void;
}

function fmtBillionShort(val: number): string {
  if (Math.abs(val) >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1)}M`;
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(0)}Jt`;
  return String(Math.round(val));
}

export const EVMAnalyticsPanel: React.FC<EVMAnalyticsPanelProps> = ({
  project,
  workItems,
  contractorTransactions,
  paymentTerms,
  onAddAuditLog,
}) => {
  const m = useMemo(
    () => computeEVMMetrics(project, workItems, contractorTransactions, paymentTerms),
    [project, workItems, contractorTransactions, paymentTerms]
  );

  const chartData = useMemo(() => {
    const curve = generateSCurveData(workItems);
    return curve.map((pt) => {
      const pv = Math.round((m.bac * pt.targetCumulativePercent) / 100);
      const ev =
        pt.realizedCumulativePercent !== undefined
          ? Math.round((m.bac * pt.realizedCumulativePercent) / 100)
          : undefined;
      const ac =
        pt.realizedCumulativePercent !== undefined && m.realizedPct > 0
          ? Math.round((m.ac * pt.realizedCumulativePercent) / m.realizedPct)
          : undefined;
      return {
        label: pt.weekLabel,
        PV: pv,
        EV: ev,
        AC: ac,
      };
    });
  }, [workItems, m]);

  const healthText = useMemo(() => {
    if (m.spi >= 1 && m.cpi >= 1) {
      return {
        tone: 'emerald',
        title: 'Kinerja Proyek Sehat (Lebih Cepat & Hemat)',
        desc: 'Progres fisik melebihi atau sesuai rencana dan biaya aktual tetap efisien dibanding nilai hasil kerja.',
      };
    }
    if (m.spi < 1 && m.cpi >= 1) {
      return {
        tone: 'amber',
        title: 'Biaya Efisien Namun Jadwal Terlambat',
        desc: 'Disarankan mempercepat pekerjaan di lintasan kritis (tambah regu/lembur terarah) memanfaatkan efisiensi anggaran.',
      };
    }
    if (m.spi >= 1 && m.cpi < 1) {
      return {
        tone: 'amber',
        title: 'Jadwal Baik Namun Biaya Mulai Membengkak',
        desc: 'Tinjau ulang efisiensi material, alat, dan biaya overhead agar EAC tidak melampaui nilai kontrak.',
      };
    }
    return {
      tone: 'rose',
      title: 'Perlu Tindakan Korektif (Terlambat & Melebihi Biaya)',
      desc: 'Lakukan rapat evaluasi MK & Owner segera untuk mitigasi biaya dan pemulihan keterlambatan jadwal.',
    };
  }, [m.spi, m.cpi]);

  const handleExport = () => {
    try {
      generateEVMPDF(project, workItems, contractorTransactions, paymentTerms);
      onAddAuditLog?.('Ekspor PDF EVM', `Mengunduh analisis EVM (SPI ${m.spi.toFixed(2)}, CPI ${m.cpi.toFixed(2)}).`);
      showToast('PDF Analisis EVM & Kurva S Biaya berhasil diekspor.', 'success');
    } catch (err) {
      console.error('Gagal ekspor PDF EVM:', err);
      showToast('Gagal mengekspor PDF Analisis EVM.', 'error');
    }
  };

  return (
    <div className="mt-6 p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Analisis Earned Value Management (EVM) &amp; Kurva S Biaya
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Evaluasi terpadu PV (Rencana), EV (Nilai Hasil), AC (Biaya Aktual dari{' '}
              {m.acSource === 'transactions' ? 'arus kas proyek' : 'termin dibayar'}), dan prediksi biaya akhir (EAC).
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Download className="w-3.5 h-3.5" /> Ekspor PDF EVM
        </button>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <span className="text-[10px] font-bold uppercase text-slate-500">BAC (Nilai Kontrak)</span>
          <p className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-1 font-mono">{formatIDR(m.bac)}</p>
          <span className="text-[10px] text-slate-400">Anggaran total baseline</span>
        </div>
        <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/25">
          <span className="text-[10px] font-bold uppercase text-sky-600 dark:text-sky-400">PV (Planned Value)</span>
          <p className="text-sm sm:text-base font-black text-sky-700 dark:text-sky-300 mt-1 font-mono">{formatIDR(m.pv)}</p>
          <span className="text-[10px] text-slate-500">Target {m.targetPct.toFixed(1)}%</span>
        </div>
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
          <span className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">EV (Earned Value)</span>
          <p className="text-sm sm:text-base font-black text-emerald-700 dark:text-emerald-300 mt-1 font-mono">{formatIDR(m.ev)}</p>
          <span className="text-[10px] text-slate-500">Realisasi {m.realizedPct.toFixed(1)}%</span>
        </div>
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25">
          <span className="text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400 flex items-center gap-1">
            <Wallet className="w-3 h-3" /> AC (Actual Cost)
          </span>
          <p className="text-sm sm:text-base font-black text-amber-700 dark:text-amber-300 mt-1 font-mono">{formatIDR(m.ac)}</p>
          <span className="text-[10px] text-slate-500">
            {m.acSource === 'transactions' ? 'Arus kas pengeluaran' : 'Akumulasi termin dibayar'}
          </span>
        </div>
      </div>

      {/* Indices & Forecast */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
          <span className="text-[10px] font-bold uppercase text-slate-500">SPI (Indeks Jadwal)</span>
          <p className={`text-xl font-black mt-1 flex items-center gap-1.5 tabular-nums ${m.spi >= 1 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
            {m.spi.toFixed(2)}
            {m.spi >= 1 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
          </p>
          <span className="text-[10px] text-slate-400">{m.spi >= 1 ? 'Sesuai / lebih cepat' : 'Di belakang jadwal'}</span>
        </div>
        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
          <span className="text-[10px] font-bold uppercase text-slate-500">CPI (Indeks Biaya)</span>
          <p className={`text-xl font-black mt-1 flex items-center gap-1.5 tabular-nums ${m.cpi >= 1 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
            {m.cpi.toFixed(2)}
            {m.cpi >= 1 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
          </p>
          <span className="text-[10px] text-slate-400">{m.cpi >= 1 ? 'Efisien / hemat' : 'Di atas anggaran'}</span>
        </div>
        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
          <span className="text-[10px] font-bold uppercase text-slate-500">EAC (Prediksi Biaya Akhir)</span>
          <p className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-1 font-mono">{formatIDR(m.eac)}</p>
          <span className="text-[10px] text-slate-400">Sisa biaya (ETC): {formatIDR(m.etc)}</span>
        </div>
        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
          <span className="text-[10px] font-bold uppercase text-slate-500">VAC (Varians Akhir)</span>
          <p className={`text-sm sm:text-base font-black mt-1 font-mono ${m.vac >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
            {m.vac >= 0 ? '+' : '-'} {formatIDR(Math.abs(m.vac))}
          </p>
          <span className="text-[10px] text-slate-400">{m.vac >= 0 ? 'Estimasi surplus anggaran' : 'Estimasi defisit anggaran'}</span>
        </div>
      </div>

      {/* Cost S-Curve Chart */}
      <div className="h-[300px] w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: 6, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
            <XAxis dataKey="label" tick={{ fontSize: 10 }} stroke="#64748b" />
            <YAxis tickFormatter={fmtBillionShort} tick={{ fontSize: 10 }} stroke="#64748b" width={48} />
            <Tooltip
              formatter={(value: unknown, name: string) => [
                typeof value === 'number' ? formatIDR(value) : '-',
                name === 'PV' ? 'Planned Value (PV)' : name === 'EV' ? 'Earned Value (EV)' : 'Actual Cost (AC)',
              ]}
            />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Area type="monotone" dataKey="PV" stroke="#0284c7" fill="#0284c7" fillOpacity={0.1} strokeWidth={2} name="PV (Rencana)" />
            <Line type="monotone" dataKey="EV" stroke="#059669" strokeWidth={2.5} dot={{ r: 2.5 }} name="EV (Nilai Hasil)" connectNulls />
            <Line type="monotone" dataKey="AC" stroke="#d97706" strokeWidth={2.5} strokeDasharray="5 4" dot={{ r: 2.5 }} name="AC (Biaya Aktual)" connectNulls />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Health Callout */}
      <div
        className={`p-3.5 rounded-xl border text-xs ${
          healthText.tone === 'emerald'
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
            : healthText.tone === 'amber'
            ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200'
            : 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200'
        }`}
      >
        <p className="font-bold">{healthText.title}</p>
        <p className="text-[11px] opacity-90 mt-0.5">{healthText.desc}</p>
      </div>
    </div>
  );
};
