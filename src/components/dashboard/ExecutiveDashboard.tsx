import React, { useState, useMemo } from 'react';
import {
  Building2,
  MapPin,
  Calendar,
  Clock,
  DollarSign,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  FileCheck2,
  Users,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  BarChart3,
  LineChart as LineChartIcon,
  Gauge,
  Zap,
  Activity,
  FileText,
  QrCode,
  Wallet,
  HardHat,
  FileDiff,
  AlertCircle,
  Download,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  ProjectInfo,
  WorkItem,
  PaymentTerm,
  AuditLog,
  NotificationItem,
  UserRole,
  DailyLog,
  SupplierPurchaseOrder,
  SupplierPartner,
  HSEDataBundle,
  RFINCRTicket,
  ContractorTransaction,
  LegalDocumentsBundle,
} from '../../types';
import { CircularProgress } from './CircularProgress';
import { MLForecastingModule } from './MLForecastingModule';
import { WeatherWidget } from './WeatherWidget';
import { AutomatedStakeholderAlerts } from './AutomatedStakeholderAlerts';
import { MilestonePredictorCard } from './MilestonePredictorCard';
import { PaymentTermReminderAlert } from './PaymentTermReminderAlert';
import { VelocityAnalyticsDashboard } from './VelocityAnalyticsDashboard';
import { ProjectActivityTimeline } from './ProjectActivityTimeline';
import { SupplierPOOverdueAlert } from '../contractor/SupplierPOOverdueAlert';
import { DeviasiBadge } from '../common/DeviasiBadge';
import {
  formatIDR,
  calculatePhysicalProgress,
  calculateTargetProgress,
  calculateDeviation,
  calculateProjectDuration,
  calculateFinancialSummary,
  generateSCurveData,
} from '../../utils/calculations';
import { generateSCurvePDF } from '../../utils/exportEngine';
import { computeEVMMetrics, generateExecutiveBoardPackPDF } from '../../utils/operationsPdfExporter';
import { computeResourceCostSyncSummary, ResourceSyncSource } from '../../utils/resourceCostSync';
import { EquipmentItem, WorkerItem } from '../../types';
import { showToast } from '../common/AppDialogHost';
import { ActiveTab } from '../layout/Sidebar';

interface ExecutiveDashboardProps {
  project: ProjectInfo;
  workItems: WorkItem[];
  paymentTerms: PaymentTerm[];
  auditLogs: AuditLog[];
  notifications: NotificationItem[];
  dailyLogs?: DailyLog[];
  purchaseOrders?: SupplierPurchaseOrder[];
  suppliers?: SupplierPartner[];
  workers?: WorkerItem[];
  equipments?: EquipmentItem[];
  hseData?: HSEDataBundle;
  rfiNcrTickets?: RFINCRTicket[];
  contractorTransactions?: ContractorTransaction[];
  legalDocuments?: LegalDocumentsBundle;
  currentRole?: UserRole;
  onNavigateTab: (tab: ActiveTab) => void;
  onSyncResourceCosts?: (source?: ResourceSyncSource) => void;
  onAddNotification?: (notif: Omit<NotificationItem, 'id' | 'timestamp' | 'isRead'>) => void;
  onAddAuditLog?: (action: string, details: string) => void;
  darkMode?: boolean;
  onOpenQrModal?: () => void;
}

export const ExecutiveDashboard: React.FC<ExecutiveDashboardProps> = ({
  project,
  workItems,
  paymentTerms,
  auditLogs,
  notifications,
  dailyLogs = [],
  purchaseOrders = [],
  suppliers = [],
  workers = [],
  equipments = [],
  hseData,
  rfiNcrTickets = [],
  contractorTransactions = [],
  legalDocuments,
  currentRole = 'Direktur',
  onNavigateTab,
  onSyncResourceCosts,
  onAddNotification,
  onAddAuditLog,
  darkMode = false,
  onOpenQrModal,
}) => {
  const resourceCostSync = useMemo(
    () => computeResourceCostSyncSummary(workers, equipments, purchaseOrders, contractorTransactions),
    [workers, equipments, purchaseOrders, contractorTransactions]
  );
  const [chartMode, setChartMode] = useState<'cumulative' | 'weekly'>('cumulative');

  const physicalProgress = calculatePhysicalProgress(workItems);
  const targetProgress = calculateTargetProgress(workItems);
  const deviation = calculateDeviation(physicalProgress, targetProgress);
  const duration = calculateProjectDuration(project);
  const finance = calculateFinancialSummary(project.contractValue, paymentTerms);

  // Cross-module KPIs: K3/SMKK, RFI/NCR, EVM, Addendum/CCO
  const crossModuleKPI = useMemo(() => {
    const todayIso = new Date().toISOString().split('T')[0];
    const inspections = hseData?.inspections || [];
    const permits = hseData?.permits || [];
    const apdList = inspections.filter((i) => typeof i.apdCompliancePercent === 'number');
    const avgApd = apdList.length
      ? Math.round(apdList.reduce((s, i) => s + (i.apdCompliancePercent || 0), 0) / apdList.length)
      : 100;
    const baseDate = hseData?.lastIncidentDate || project.startDate || todayIso;
    const zeroAccidentDays = Math.max(
      0,
      Math.floor((Date.now() - new Date(`${baseDate}T00:00:00`).getTime()) / 86400000)
    );
    const openIncidents = inspections.filter(
      (i) => (i.type === 'Insiden Kerja' || i.type === 'Near Miss') && i.status !== 'Selesai'
    ).length;
    const pendingPtw = permits.filter((p) => p.status === 'Draft' || p.status === 'Diajukan').length;

    const openTickets = rfiNcrTickets.filter((t) => t.status !== 'Ditutup' && t.status !== 'Ditolak');
    const openRfi = openTickets.filter((t) => t.type === 'RFI').length;
    const openNcr = openTickets.filter((t) => t.type === 'NCR').length;
    const criticalNcr = openTickets.filter(
      (t) => t.type === 'NCR' && (t.priority === 'Kritis' || t.priority === 'Tinggi')
    ).length;
    const overdueTickets = openTickets.filter((t) => t.dueDate && t.dueDate < todayIso).length;

    const evm = computeEVMMetrics(project, workItems, contractorTransactions, paymentTerms);

    const addendums = legalDocuments?.addendums || [];
    const approvedAddendums = addendums.filter((a) => a.status === 'Disetujui Owner');
    const addValueDelta = approvedAddendums.reduce((s, a) => s + (a.valueDelta || 0), 0);
    const addTimeDelta = approvedAddendums.reduce((s, a) => s + (a.timeDeltaDays || 0), 0);

    return {
      zeroAccidentDays,
      avgApd,
      openIncidents,
      pendingPtw,
      openRfi,
      openNcr,
      criticalNcr,
      overdueTickets,
      evm,
      approvedAddCount: approvedAddendums.length,
      totalAddCount: addendums.length,
      addValueDelta,
      addTimeDelta,
    };
  }, [hseData, rfiNcrTickets, project, workItems, contractorTransactions, paymentTerms, legalDocuments]);

  const handleExportBoardPack = () => {
    try {
      generateExecutiveBoardPackPDF(
        project,
        workItems,
        paymentTerms,
        contractorTransactions,
        legalDocuments,
        hseData,
        rfiNcrTickets
      );
      onAddAuditLog?.(
        'Ekspor Board Pack PDF',
        `Mengunduh Ringkasan Eksekutif Gabungan (Board Pack PDF) proyek ${project.name}.`
      );
      showToast('Executive Board Pack PDF berhasil diekspor.', 'success');
    } catch (err) {
      console.error('Gagal ekspor Board Pack PDF:', err);
      showToast('Gagal mengekspor Board Pack PDF.', 'error');
    }
  };

  // Velocity and completion projection calculations
  const dailyVelocity = physicalProgress / Math.max(1, duration.elapsedDays); // % progress per elapsed day
  const remainingProgressNeeded = Math.max(0, 100 - physicalProgress);
  const estimatedDaysToComplete = dailyVelocity > 0 ? remainingProgressNeeded / dailyVelocity : (physicalProgress >= 100 ? 0 : 9999);
  const isProjectedOverdue = physicalProgress < 100 && (
    estimatedDaysToComplete > duration.remainingDays ||
    (deviation < 0 && (dailyVelocity * duration.remainingDays) < remainingProgressNeeded)
  );
  const projectedDelayDays = Math.max(0, Math.ceil(estimatedDaysToComplete - duration.remainingDays));

  const isSevereDeviation = deviation < -5;

  // Generate Recharts data points for weekly vs target comparison
  const rawSCurve = useMemo(
    () => generateSCurveData(workItems, project.startDate, project.targetEndDate),
    [workItems, project.startDate, project.targetEndDate]
  );

  const chartData = useMemo(() => {
    return rawSCurve.map((pt, idx, arr) => {
      const prevTarget = idx > 0 ? arr[idx - 1].targetCumulativePercent : 0;
      const prevRealized =
        idx > 0 && arr[idx - 1].realizedCumulativePercent !== undefined
          ? arr[idx - 1].realizedCumulativePercent
          : 0;

      const targetWeeklyRate = Number((pt.targetCumulativePercent - prevTarget).toFixed(2));
      const realizedWeeklyRate =
        pt.realizedCumulativePercent !== undefined
          ? Number((pt.realizedCumulativePercent - (prevRealized || 0)).toFixed(2))
          : undefined;

      return {
        ...pt,
        targetWeeklyRate: Math.max(0, targetWeeklyRate),
        realizedWeeklyRate: realizedWeeklyRate !== undefined ? Math.max(0, realizedWeeklyRate) : undefined,
      };
    });
  }, [rawSCurve]);

  return (
    <div className="space-y-6">
      {/* Deviasi Warning Alert Banner */}
      {isSevereDeviation && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-red-500/15 via-red-500/10 to-orange-500/15 border border-red-500/30 flex items-start gap-3.5 shadow-lg">
          <div className="p-2 rounded-xl bg-red-500/20 text-red-500 shrink-0">
            <AlertTriangle className="w-6 h-6 animate-pulse" />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-bold text-red-600 dark:text-red-400 flex items-center gap-2">
              PERINGATAN DEVIASI JADWAL TERLAMBAT ({deviation}%)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              Progress fisik riil ({physicalProgress}%) berada lebih dari 5% di bawah target rencana ({targetProgress}%). Diperlukan tindakan percepatan (rescheduling, penambahan manpower/grup malam, atau suplai material dipercepat).
            </p>
          </div>
          <button
            onClick={() => onNavigateTab('schedule')}
            className="px-3.5 py-1.5 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-bold shrink-0 transition-colors shadow-md"
          >
            Tinjau Schedule
          </button>
        </div>
      )}

      {/* Main Hero Card: Project Banner */}
      <div
        className={`p-6 rounded-3xl border shadow-2xl relative overflow-hidden transition-all duration-200 ${
          darkMode
            ? 'bg-slate-900 border-slate-800 text-white'
            : 'bg-gradient-to-br from-white via-sky-50 to-blue-50/70 border-sky-200/90 text-slate-800 shadow-sky-500/5'
        }`}
      >
        {/* Background Decorative Accent */}
        <div
          className={`absolute top-0 right-0 w-96 h-96 rounded-full blur-3xl pointer-events-none ${
            darkMode ? 'bg-orange-500/10' : 'bg-sky-400/15'
          }`}
        />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="flex items-start gap-4">
            <div
              className={`w-16 h-16 rounded-2xl border overflow-hidden flex items-center justify-center p-2 shrink-0 shadow-lg ${
                darkMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-sky-200'
              }`}
            >
              {project.logoUrl ? (
                <img src={project.logoUrl} alt="Logo FGI" className="w-full h-full object-cover rounded-xl" />
              ) : (
                <Building2 className={`w-8 h-8 ${darkMode ? 'text-orange-400' : 'text-sky-600'}`} />
              )}
            </div>
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold border ${
                    darkMode
                      ? 'bg-orange-500/20 text-orange-400 border-orange-500/30'
                      : 'bg-sky-100 text-sky-800 border-sky-200 shadow-xs'
                  }`}
                >
                  {project.owner}
                </span>
                <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold border border-emerald-500/30 flex items-center gap-1 shadow-xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  Status: {project.status}
                </span>
                <DeviasiBadge deviationPercent={deviation} />
                {onOpenQrModal && (
                  <button
                    onClick={onOpenQrModal}
                    className={`px-3 py-1 rounded-full text-xs font-bold border flex items-center gap-1.5 transition-all shadow-xs cursor-pointer ${
                      darkMode
                        ? 'bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border-indigo-500/40'
                        : 'bg-white hover:bg-indigo-50 text-indigo-700 border-indigo-200 shadow-2xs'
                    }`}
                    title="Buka QR Code Verifikasi Lapangan & Akses Cepat"
                  >
                    <QrCode className="w-3.5 h-3.5 text-indigo-500" />
                    <span>QR Verifikasi Lapangan</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportBoardPack}
                  className="px-3 py-1 rounded-full text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
                  title="Unduh PDF Ringkasan Eksekutif Gabungan (Progres, EVM, Termin, Addendum, K3 & RFI/NCR)"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Board Pack PDF</span>
                </button>
              </div>

              <h2
                className={`text-2xl sm:text-3xl font-black tracking-tight mt-2 ${
                  darkMode ? 'text-white' : 'text-slate-900'
                }`}
              >
                PROYEK {project.name}
              </h2>

              <p className={`text-xs flex items-center gap-2 mt-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                <MapPin className={`w-3.5 h-3.5 shrink-0 ${darkMode ? 'text-orange-400' : 'text-sky-600'}`} />
                {project.location}
              </p>
            </div>
          </div>

          <div
            className={`grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-2xl border backdrop-blur-sm ${
              darkMode
                ? 'bg-slate-800/60 border-slate-700/60 text-slate-200'
                : 'bg-white/85 border-sky-200 text-slate-700 shadow-xs'
            }`}
          >
            <div>
              <span className={`text-[10px] uppercase font-semibold block ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Nilai Kontrak
              </span>
              <span className={`text-base font-black ${darkMode ? 'text-amber-400' : 'text-blue-700'}`}>
                {formatIDR(project.contractValue)}
              </span>
            </div>
            <div>
              <span className={`text-[10px] uppercase font-semibold block ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Durasi Kontrak
              </span>
              <span className={`text-base font-bold ${darkMode ? 'text-slate-200' : 'text-slate-800'}`}>
                {duration.totalDays} Hari
              </span>
            </div>
            <div>
              <span className={`text-[10px] uppercase font-semibold block ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Sisa Hari Kerja
              </span>
              <span className={`text-base font-bold ${darkMode ? 'text-orange-400' : 'text-sky-700'}`}>
                {duration.remainingDays} Hari Lagi
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Tripartit Stakeholders Card: Identitas Resmi Tiga Pihak Proyek */}
      <div
        className={`p-5 rounded-3xl border transition-all duration-200 ${
          darkMode
            ? 'bg-slate-900/90 border-slate-800 text-slate-200'
            : 'bg-white border-sky-200/90 text-slate-800 shadow-md shadow-sky-500/5'
        }`}
      >
        <div className="flex items-center justify-between mb-3 border-b pb-2.5 dark:border-slate-800 border-slate-100">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <Users className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                Struktur Tiga Pihak Utama Proyek (Tripartit)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Hubungan kerja sama resmi antara Pemilik, Konsultan Manajemen Konstruksi, dan Kontraktor Pelaksana
              </p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            <span>KONTRAK: {project.contractNumber}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* 1. PEMILIK PROYEK (OWNER) */}
          <div className="p-3.5 rounded-2xl border bg-purple-50/60 dark:bg-purple-950/20 border-purple-200 dark:border-purple-900/40 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-800">
                1. Pemilik (Owner)
              </span>
              <ShieldCheck className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            </div>
            <div>
              <div className="text-xs font-black text-slate-900 dark:text-white line-clamp-1">
                {project.owner || 'PT. FORESYNDO GLOBAL INDONESIA'}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                Direktur Utama: <strong className="text-purple-700 dark:text-purple-300">{project.director || 'HASANUDIN'}</strong>
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                Peran: Pemberi Tugas, Pemilik Anggaran, &amp; Pengesah Akhir BAST-1
              </div>
            </div>
          </div>

          {/* 2. KONSULTAN PENGAWAS (MK) */}
          <div className="p-3.5 rounded-2xl border bg-blue-50/60 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/40 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-800">
                2. Pengawas MK
              </span>
              <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <div className="text-xs font-black text-slate-900 dark:text-white line-clamp-1">
                PT. BENNATIN SURYA CIPTA
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                Kuasa Direktur: <strong className="text-blue-700 dark:text-blue-300">{project.consultantMK || 'SAEPUL ANWAR'}</strong>
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                Peran: Manajemen Konstruksi, Verifikasi Opname Termin, &amp; QC Mutu
              </div>
            </div>
          </div>

          {/* 3. KONTRAKTOR PELAKSANA */}
          <div className="p-3.5 rounded-2xl border bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/40 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                3. Kontraktor Pelaksana
              </span>
              <HardHat className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <div className="text-xs font-black text-slate-900 dark:text-white line-clamp-1">
                {project.contractor || 'PT. BUMI KARYA SARANAMAS'}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                Site Manager: <strong className="text-amber-700 dark:text-amber-300">{project.siteManager || 'EKO YULIANTO'}</strong> &bull; Dir: {project.contractorProfile?.management?.director || 'Ir. SUHADI'}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                Peran: Pelaksana Fisik Lapangan, Logistik, Pekerja, &amp; Pengaju Termin
              </div>
            </div>
          </div>
        </div>

        {/* Action Bar Navigasi Khusus Kontraktor & Dokumen */}
        <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3 border-t dark:border-slate-800 border-slate-100">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-emerald-500" />
            <span>Sistem sinkronisasi langsung dengan status dokumen dan BAST tripartit</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onNavigateTab('suppliers')}
              className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer transition-all active:scale-95"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Rekanan Supplier &amp; PO</span>
            </button>
            <button
              onClick={() => onNavigateTab('contractor-finance')}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer transition-all active:scale-95"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Keuangan Kontraktor</span>
            </button>
            <button
              onClick={() => onNavigateTab('documents')}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1.5 border border-slate-700 shadow-xs cursor-pointer transition-all active:scale-95"
            >
              <FileText className="w-3.5 h-3.5 text-orange-400" />
              <span>Arsip Dokumen Tripartit</span>
            </button>
          </div>
        </div>
      </div>

      {/* Unified Cross-Module KPI Strip: K3/SMKK, RFI/NCR, EVM & Addendum/CCO */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigateTab('hse')}
          className="text-left p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400 shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400 flex items-center gap-1">
              <HardHat className="w-3.5 h-3.5" /> K3 / SMKK &amp; PTW
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-500 transition-transform group-hover:translate-x-0.5" />
          </div>
          <p className="text-xl font-black text-slate-900 dark:text-white mt-1.5 tabular-nums">
            {crossModuleKPI.zeroAccidentDays} Hari Aman
          </p>
          <p className="text-[10px] text-slate-500 mt-0.5">
            APD {crossModuleKPI.avgApd}% • PTW pending: {crossModuleKPI.pendingPtw}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('rfi-ncr')}
          className="text-left p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" /> RFI &amp; NCR (Mutu)
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-500 transition-transform group-hover:translate-x-0.5" />
          </div>
          <p className="text-xl font-black text-slate-900 dark:text-white mt-1.5 tabular-nums">
            {crossModuleKPI.openRfi} RFI • {crossModuleKPI.openNcr} NCR
          </p>
          <p className={`text-[10px] mt-0.5 ${crossModuleKPI.overdueTickets > 0 ? 'text-rose-500 font-bold' : 'text-slate-500'}`}>
            {crossModuleKPI.overdueTickets > 0
              ? `${crossModuleKPI.overdueTickets} tiket melewati tenggat`
              : 'Semua tiket sesuai jadwal'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('scurve')}
          className="text-left p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-400 shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <Activity className="w-3.5 h-3.5" /> Kinerja EVM
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-500 transition-transform group-hover:translate-x-0.5" />
          </div>
          <p className="text-xl font-black text-slate-900 dark:text-white mt-1.5 tabular-nums">
            SPI {crossModuleKPI.evm.spi.toFixed(2)} • CPI {crossModuleKPI.evm.cpi.toFixed(2)}
          </p>
          <p className="text-[10px] text-slate-500 mt-0.5">
            EAC: {formatIDR(crossModuleKPI.evm.eac)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('contracts')}
          className="text-left p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-violet-400 shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase text-violet-600 dark:text-violet-400 flex items-center gap-1">
              <FileDiff className="w-3.5 h-3.5" /> Addendum &amp; CCO
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-violet-500 transition-transform group-hover:translate-x-0.5" />
          </div>
          <p className="text-xl font-black text-slate-900 dark:text-white mt-1.5 tabular-nums">
            {crossModuleKPI.approvedAddCount}/{crossModuleKPI.totalAddCount} Disetujui
          </p>
          <p className="text-[10px] text-slate-500 mt-0.5">
            {crossModuleKPI.addValueDelta >= 0 ? '+' : '-'} {formatIDR(Math.abs(crossModuleKPI.addValueDelta))} • EOT {crossModuleKPI.addTimeDelta >= 0 ? `+${crossModuleKPI.addTimeDelta}` : crossModuleKPI.addTimeDelta} hr
          </p>
        </button>
      </div>

      {/* Automatic Cross-Module Risk Alerts */}
      {(crossModuleKPI.criticalNcr > 0 ||
        crossModuleKPI.overdueTickets > 0 ||
        crossModuleKPI.pendingPtw > 0 ||
        crossModuleKPI.openIncidents > 0 ||
        crossModuleKPI.evm.spi < 0.95 ||
        crossModuleKPI.evm.cpi < 0.95 ||
        resourceCostSync.totalPendingCount > 0 ||
        resourceCostSync.po.unpaidCount > 0) && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-black text-rose-600 dark:text-rose-400 flex items-center gap-1.5 mr-1">
            <AlertTriangle className="w-4 h-4" /> Perlu Tindak Lanjut:
          </span>
          {resourceCostSync.totalPendingCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigateTab('contractor-finance')}
              className="px-2.5 py-1 rounded-full bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-bold cursor-pointer"
              title={`Total siap dicatat: ${formatIDR(resourceCostSync.totalPendingAmount)}`}
            >
              {resourceCostSync.totalPendingCount} Biaya Belum Sinkron ({formatIDR(resourceCostSync.totalPendingAmount)})
            </button>
          )}
          {resourceCostSync.totalPendingCount > 0 && onSyncResourceCosts && (
            <button
              type="button"
              onClick={() => onSyncResourceCosts()}
              className="px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
            >
              Sinkron Sekarang
            </button>
          )}
          {resourceCostSync.po.unpaidCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigateTab('suppliers')}
              className="px-2.5 py-1 rounded-full bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold cursor-pointer"
            >
              {resourceCostSync.po.unpaidCount} PO Belum Lunas
            </button>
          )}
          {crossModuleKPI.criticalNcr > 0 && (
            <button
              type="button"
              onClick={() => onNavigateTab('rfi-ncr')}
              className="px-2.5 py-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
            >
              {crossModuleKPI.criticalNcr} NCR Kritis/Tinggi
            </button>
          )}
          {crossModuleKPI.overdueTickets > 0 && (
            <button
              type="button"
              onClick={() => onNavigateTab('rfi-ncr')}
              className="px-2.5 py-1 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold cursor-pointer"
            >
              {crossModuleKPI.overdueTickets} RFI/NCR Lewat Tenggat
            </button>
          )}
          {crossModuleKPI.pendingPtw > 0 && (
            <button
              type="button"
              onClick={() => onNavigateTab('hse')}
              className="px-2.5 py-1 rounded-full bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-bold cursor-pointer"
            >
              {crossModuleKPI.pendingPtw} PTW Menunggu Persetujuan
            </button>
          )}
          {crossModuleKPI.openIncidents > 0 && (
            <button
              type="button"
              onClick={() => onNavigateTab('hse')}
              className="px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-[11px] font-bold cursor-pointer"
            >
              {crossModuleKPI.openIncidents} Insiden K3 Terbuka
            </button>
          )}
          {(crossModuleKPI.evm.spi < 0.95 || crossModuleKPI.evm.cpi < 0.95) && (
            <button
              type="button"
              onClick={() => onNavigateTab('scurve')}
              className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-bold cursor-pointer"
            >
              EVM Waspada (SPI {crossModuleKPI.evm.spi.toFixed(2)} / CPI {crossModuleKPI.evm.cpi.toFixed(2)})
            </button>
          )}
        </div>
      )}

      {/* Pengingat Otomatis Termin Pembayaran Mendekati Jatuh Tempo */}
      <PaymentTermReminderAlert
        project={project}
        paymentTerms={paymentTerms}
        physicalProgress={physicalProgress}
        currentRole={currentRole}
        onNavigateTab={onNavigateTab}
        onAddNotification={onAddNotification}
        onAddAuditLog={onAddAuditLog}
        darkMode={darkMode}
      />

      {/* Pengingat Otomatis Keterlambatan Pengiriman PO Supplier */}
      {purchaseOrders && purchaseOrders.length > 0 && (
        <SupplierPOOverdueAlert
          purchaseOrders={purchaseOrders}
          suppliers={suppliers}
          project={project}
          currentRole={currentRole}
          onNavigateTab={onNavigateTab}
          onAddNotification={onAddNotification}
          onAddAuditLog={onAddAuditLog}
          compact={true}
        />
      )}

      {/* Automated Stakeholder Alert System (Real-time Email / Push Alerts) */}
      <AutomatedStakeholderAlerts
        project={project}
        workItems={workItems}
        paymentTerms={paymentTerms}
        currentRole={currentRole}
        deviation={deviation}
        isProjectedOverdue={isProjectedOverdue}
        projectedDelayDays={projectedDelayDays}
        dailyVelocity={dailyVelocity}
        physicalProgress={physicalProgress}
        targetProgress={targetProgress}
        finance={finance}
        onAddNotification={onAddNotification}
        onAddAuditLog={onAddAuditLog}
      />

      {/* Dasbor Analitik Mendalam: Tren Kecepatan Kerja (Velocity) & Prediksi Tanggal Selesai */}
      <VelocityAnalyticsDashboard
        project={project}
        workItems={workItems}
        dailyLogs={dailyLogs}
        paymentTerms={paymentTerms}
        darkMode={darkMode}
      />

      {/* Visual Indicator: Predicted Date of Next Major Milestone */}
      <MilestonePredictorCard
        project={project}
        workItems={workItems}
        physicalProgress={physicalProgress}
        dailyVelocity={dailyVelocity}
        elapsedDays={duration.elapsedDays}
      />

      {/* Featured Top Card: Project Performance KPI */}
      <div
        className={`p-6 rounded-3xl border-2 shadow-2xl relative overflow-hidden space-y-6 transition-all duration-200 ${
          darkMode
            ? 'bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 text-white border-orange-500/30'
            : 'bg-gradient-to-br from-white via-sky-50/70 to-blue-50/80 text-slate-800 border-sky-300 shadow-sky-500/10'
        }`}
      >
        {/* Subtle background glow */}
        <div
          className={`absolute -right-10 -top-10 w-60 h-60 rounded-full blur-3xl pointer-events-none ${
            darkMode ? 'bg-orange-500/10' : 'bg-sky-400/20'
          }`}
        />
        <div
          className={`absolute -left-10 -bottom-10 w-60 h-60 rounded-full blur-3xl pointer-events-none ${
            darkMode ? 'bg-emerald-500/10' : 'bg-blue-400/15'
          }`}
        />

        <div
          className={`flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4 relative z-10 ${
            darkMode ? 'border-slate-800' : 'border-sky-200/80'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`p-3 rounded-2xl border shadow-inner ${
                darkMode
                  ? 'bg-orange-500/20 text-orange-400 border-orange-500/30'
                  : 'bg-sky-100 text-sky-700 border-sky-200'
              }`}
            >
              <Gauge className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3
                  className={`text-lg font-black tracking-tight ${
                    darkMode ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  PROJECT PERFORMANCE KPI
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-extrabold text-[10px] border border-emerald-500/30 uppercase tracking-widest flex items-center gap-1 shadow-xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  REAL-TIME METRICS
                </span>
              </div>
              <p className={`text-xs mt-0.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Dashboard indikator kinerja utama: Total anggaran terpakai, sisa hari kerja, dan status efisiensi proyek
              </p>
            </div>
          </div>

          <div
            className={`flex items-center gap-2 px-3.5 py-2 rounded-2xl border text-xs font-bold ${
              darkMode
                ? 'bg-slate-800/80 border-slate-700/80 text-slate-300'
                : 'bg-white/90 border-sky-200 text-slate-700 shadow-xs'
            }`}
          >
            <Zap className={`w-4 h-4 ${darkMode ? 'text-orange-400' : 'text-sky-600'}`} />
            Status Efisiensi:
            <span
              className={`font-black px-2 py-0.5 rounded-lg ${
                deviation >= 0
                  ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                  : 'bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30'
              }`}
            >
              {deviation >= 0 ? 'OPTIMAL & ON TRACK' : 'PERLU AKSELERASI'}
            </span>
          </div>
        </div>

        {/* 3 Metric Column Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 relative z-10">
          {/* Metric 1: Total Budget Spent */}
          <div
            className={`p-4 rounded-2xl border transition-all space-y-3 ${
              darkMode
                ? 'bg-slate-800/60 border-slate-700/70 hover:border-slate-600'
                : 'bg-white/90 border-sky-200/80 hover:border-sky-300 shadow-xs'
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`text-[11px] font-extrabold uppercase tracking-wider ${
                  darkMode ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Total Anggaran Terpakai
              </span>
              <div className="p-2 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400">
                <DollarSign className="w-4 h-4" />
              </div>
            </div>

            <div>
              <div
                className={`text-2xl font-black tracking-tight ${
                  darkMode ? 'text-amber-400' : 'text-blue-700'
                }`}
              >
                {formatIDR(finance.totalPaidGross)}
              </div>
              <div
                className={`text-xs mt-1 flex items-center justify-between ${
                  darkMode ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                <span>Total Nilai Kontrak:</span>
                <span className={`font-bold ${darkMode ? 'text-slate-200' : 'text-slate-800'}`}>
                  {formatIDR(project.contractValue)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-[11px] font-bold">
                <span className={darkMode ? 'text-amber-400' : 'text-blue-600'}>
                  {finance.financialProgressPercent}% Dicairkan
                </span>
                <span className={darkMode ? 'text-slate-400' : 'text-slate-500'}>
                  Sisa: {formatIDR(finance.remainingContractValue)}
                </span>
              </div>
              <div
                className={`w-full h-2.5 rounded-full overflow-hidden border ${
                  darkMode ? 'bg-slate-900 border-slate-800' : 'bg-sky-100 border-sky-200'
                }`}
              >
                <div
                  className="bg-gradient-to-r from-sky-500 to-blue-600 h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, finance.financialProgressPercent)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Metric 2: Remaining Work Days */}
          <div
            className={`p-4 rounded-2xl border transition-all space-y-3 ${
              isProjectedOverdue
                ? darkMode
                  ? 'border-red-500/60 bg-red-950/20'
                  : 'border-red-300 bg-red-50/60'
                : darkMode
                ? 'bg-slate-800/60 border-slate-700/70 hover:border-slate-600'
                : 'bg-white/90 border-sky-200/80 hover:border-sky-300 shadow-xs'
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5 ${
                  darkMode ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Sisa Hari Kerja Pelaksanaan
                {isProjectedOverdue && (
                  <span className="px-1.5 py-0.5 rounded bg-red-500/20 text-red-600 dark:text-red-400 text-[9px] font-black border border-red-500/30">
                    RESIKO TERLAMBAT
                  </span>
                )}
              </span>
              <div
                className={`p-2 rounded-xl ${
                  isProjectedOverdue
                    ? 'bg-red-500/20 text-red-500'
                    : darkMode
                    ? 'bg-orange-500/20 text-orange-400'
                    : 'bg-sky-100 text-sky-600'
                }`}
              >
                <Clock className="w-4 h-4" />
              </div>
            </div>

            <div>
              <div
                className={`text-2xl font-black tracking-tight ${
                  isProjectedOverdue
                    ? 'text-red-500'
                    : darkMode
                    ? 'text-orange-400'
                    : 'text-sky-700'
                }`}
              >
                {duration.remainingDays} Hari Lagi
              </div>
              <div
                className={`text-xs mt-1 flex items-center justify-between ${
                  darkMode ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                <span>Target Selesai:</span>
                <span className={`font-bold ${darkMode ? 'text-slate-200' : 'text-slate-800'}`}>
                  {project.targetEndDate}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-[11px] font-bold">
                <span
                  className={
                    isProjectedOverdue
                      ? 'text-red-500'
                      : darkMode
                      ? 'text-orange-400'
                      : 'text-sky-600'
                  }
                >
                  {duration.elapsedDays} / {duration.totalDays} Hari Terlewati
                </span>
                <span className={darkMode ? 'text-slate-400' : 'text-slate-500'}>
                  {duration.timePercentage}% Durasi
                </span>
              </div>
              <div
                className={`w-full h-2.5 rounded-full overflow-hidden border ${
                  darkMode ? 'bg-slate-900 border-slate-800' : 'bg-sky-100 border-sky-200'
                }`}
              >
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isProjectedOverdue ? 'bg-red-500' : 'bg-gradient-to-r from-sky-400 to-blue-500'
                  }`}
                  style={{ width: `${Math.min(100, duration.timePercentage)}%` }}
                />
              </div>
            </div>

            {isProjectedOverdue && (
              <div className="text-[10px] text-red-600 dark:text-red-300 bg-red-500/10 border border-red-500/20 p-2 rounded-xl flex items-center gap-1.5 mt-2">
                <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                <span>
                  Kecepatan ({dailyVelocity.toFixed(2)}%/hari) diproyeksikan terlambat +{projectedDelayDays} hari dari target selesai.
                </span>
              </div>
            )}
          </div>

          {/* Metric 3: Overall Project Efficiency Status */}
          <div
            className={`p-4 rounded-2xl border transition-all space-y-3 ${
              darkMode
                ? 'bg-slate-800/60 border-slate-700/70 hover:border-slate-600'
                : 'bg-white/90 border-sky-200/80 hover:border-sky-300 shadow-xs'
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`text-[11px] font-extrabold uppercase tracking-wider ${
                  darkMode ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Status Efisiensi & Kinerja Proyek
              </span>
              <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                <Activity className="w-4 h-4" />
              </div>
            </div>

            <div>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tracking-tight flex items-center gap-2">
                {deviation >= 0 ? 'SANGAT EFISIEN' : 'PERLU PERHATIAN'}
                <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/30 font-mono text-emerald-700 dark:text-emerald-300">
                  SPI: {(physicalProgress / Math.max(1, targetProgress)).toFixed(2)}
                </span>
              </div>
              <div
                className={`text-xs mt-1 flex items-center justify-between ${
                  darkMode ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                <span>Deviasi Jadwal:</span>
                <span
                  className={`font-bold ${
                    deviation >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'
                  }`}
                >
                  {deviation >= 0 ? `+${deviation}% (Surplus Progress)` : `${deviation}% (Terlambat)`}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-[11px] font-bold">
                <span className="text-emerald-600 dark:text-emerald-400">Fisik: {physicalProgress}%</span>
                <span className={darkMode ? 'text-slate-400' : 'text-slate-500'}>
                  Target Plan: {targetProgress}%
                </span>
              </div>
              <div
                className={`w-full h-2.5 rounded-full overflow-hidden border ${
                  darkMode ? 'bg-slate-900 border-slate-800' : 'bg-sky-100 border-sky-200'
                }`}
              >
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    deviation >= 0 ? 'bg-emerald-500' : 'bg-red-500'
                  }`}
                  style={{ width: `${Math.min(100, physicalProgress)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Executive High-Level KPI Summary Card */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-orange-500/10 text-orange-500 border border-orange-500/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                Ringkasan Eksekutif KPI Proyek
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-extrabold text-[10px] border border-emerald-500/20">
                  LIVE SUMMARY
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Ikhtisar anggaran vs realisasi pengeluaran dan sisa durasi masa pelaksanaan proyek
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
            <Calendar className="w-4 h-4 text-orange-500" />
            Target Selesai: <span className="text-slate-900 dark:text-white font-black">{project.targetEndDate}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* KPI Item 1: Total Budget vs Actual Spend */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Total Anggaran vs Realisasi
              </span>
              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500">
                <DollarSign className="w-4 h-4" />
              </div>
            </div>

            <div>
              <div className="text-xl font-black text-slate-900 dark:text-white">
                {formatIDR(project.contractValue)}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center justify-between">
                <span>Realisasi Pencairan:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {formatIDR(finance.totalPaidGross)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-[11px] font-bold">
                <span className="text-slate-500 dark:text-slate-400">Terpakai ({finance.financialProgressPercent}%)</span>
                <span className="text-slate-700 dark:text-slate-300">
                  Sisa: {formatIDR(finance.remainingContractValue)}
                </span>
              </div>
              <div className="w-full bg-slate-200 dark:bg-slate-700 h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-gradient-to-r from-amber-500 to-emerald-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, finance.financialProgressPercent)}%` }}
                />
              </div>
            </div>
          </div>

          {/* KPI Item 2: Remaining Work Days */}
          <div className={`p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border space-y-3 transition-all ${
            isProjectedOverdue
              ? 'border-red-300 dark:border-red-500/50 bg-red-50/50 dark:bg-red-950/20'
              : 'border-slate-200 dark:border-slate-700/80'
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                Sisa Hari Kerja Pelaksanaan
                {isProjectedOverdue && (
                  <span className="px-1.5 py-0.5 rounded bg-red-500/10 text-red-600 dark:text-red-400 text-[10px] font-black border border-red-500/20">
                    RESIKO TERLAMBAT
                  </span>
                )}
              </span>
              <div className={`p-2 rounded-xl ${isProjectedOverdue ? 'bg-red-500/10 text-red-500' : 'bg-orange-500/10 text-orange-500'}`}>
                <Clock className="w-4 h-4" />
              </div>
            </div>

            <div>
              <div className={`text-xl font-black ${isProjectedOverdue ? 'text-red-600 dark:text-red-400' : 'text-orange-500'}`}>
                {duration.remainingDays} Hari Lagi
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center justify-between">
                <span>Total Durasi Kontrak:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{duration.totalDays} Hari</span>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-[11px] font-bold">
                <span className={isProjectedOverdue ? 'text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}>
                  Waktu Berjalan ({duration.timePercentage}%)
                </span>
                <span className="text-slate-700 dark:text-slate-300">{duration.elapsedDays} Hari Terlewati</span>
              </div>
              <div className="w-full bg-slate-200 dark:bg-slate-700 h-2.5 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${isProjectedOverdue ? 'bg-red-500' : 'bg-orange-500'}`}
                  style={{ width: `${Math.min(100, duration.timePercentage)}%` }}
                />
              </div>
            </div>

            {isProjectedOverdue && (
              <p className="text-[10px] font-bold text-red-600 dark:text-red-400 flex items-center gap-1 pt-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Kecepatan ({dailyVelocity.toFixed(2)}%/hari) berisiko terlambat +{projectedDelayDays} hari</span>
              </p>
            )}
          </div>

          {/* KPI Item 3: Physical Performance vs Schedule */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3 md:col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Performa Fisik vs Plan
              </span>
              <div className="p-2 rounded-xl bg-purple-500/10 text-purple-500">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>

            <div>
              <div className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                {physicalProgress}%
                <span className="text-xs text-slate-400 font-normal">vs Target {targetProgress}%</span>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center justify-between">
                <span>Deviasi Jadwal:</span>
                <span className={`font-black ${deviation >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                  {deviation >= 0 ? `+${deviation}% (Surplus)` : `${deviation}% (Terlambat)`}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-[11px] font-bold">
                <span className="text-slate-500 dark:text-slate-400">Status Capaian</span>
                <span className="text-slate-700 dark:text-slate-300">
                  {workItems.length} Sektor Pekerjaan
                </span>
              </div>
              <div className="w-full bg-slate-200 dark:bg-slate-700 h-2.5 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    deviation >= 0 ? 'bg-emerald-500' : 'bg-red-500'
                  }`}
                  style={{ width: `${Math.min(100, physicalProgress)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3 Large Circular Progress Indicators */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <CircularProgress
          percentage={physicalProgress}
          label="Progress Fisik"
          sublabel="Realisasi Pekerjaan Lapangan"
          color="emerald"
        />
        <CircularProgress
          percentage={finance.financialProgressPercent}
          label="Progress Keuangan"
          sublabel={`Total Cair: ${formatIDR(finance.totalPaidGross)}`}
          color="blue"
        />
        <CircularProgress
          percentage={targetProgress}
          label="Target Schedule"
          sublabel={`Rencana Rencana s/d Saat Ini`}
          color="orange"
        />
      </div>

      {/* Weather Widget Component (Search Grounded Weather for Majalengka / Jatitujuh) */}
      <WeatherWidget />

      {/* Quick Metric KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Sisa Pembayaran */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Sisa Tagihan Kontrak</span>
            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg font-black text-slate-900 dark:text-white">
            {formatIDR(finance.remainingContractValue)}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
            Retensi Terpotong: {formatIDR(finance.totalRetentionHeld)}
          </span>
        </div>

        {/* Card 2: Progress Mingguan */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Progress Minggu Ini</span>
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">
            {physicalProgress === 0 ? '0.0% / Minggu' : '+2.4% / Minggu'}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
            {physicalProgress === 0 ? 'Status: Persiapan Mobilisasi' : 'Target Kecepatan: +2.8% / Minggu'}
          </span>
        </div>

        {/* Card 3: Progress Bulanan */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Status Pekerjaan</span>
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-500">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg font-black text-purple-600 dark:text-purple-400">
            {physicalProgress === 0 ? '0.0% (Belum Mulai)' : '+11.2%'}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
            {physicalProgress === 0 ? 'Jadwal Start: 1 Sep 2026' : 'Pekerjaan Utama: Balok Lt. 2'}
          </span>
        </div>

        {/* Card 4: Status Termin */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Status Pembayaran</span>
            <div className="p-2 rounded-xl bg-orange-500/10 text-orange-500">
              <FileCheck2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg font-black text-orange-500">
            {paymentTerms.filter((t) => t.status === 'Dibayar').length === 0
              ? 'Belum Ada Termin'
              : `Termin ${paymentTerms.filter((t) => t.status === 'Dibayar').length} Lunas`}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
            {paymentTerms.filter((t) => t.status === 'Dibayar').length === 0
              ? 'Syarat Termin 1: Progress 25%'
              : 'Termin Selanjutnya Siap Diproses'}
          </span>
        </div>
      </div>

      {/* Visualisasi Data Recharts: Progress Mingguan vs Target */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-orange-500/10 text-orange-500 border border-orange-500/20">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                Visualisasi Performa Progress Mingguan vs Target
                <span className="px-2.5 py-0.5 rounded-full bg-orange-500/10 text-orange-600 dark:text-orange-400 font-extrabold text-[10px] border border-orange-500/20">
                  RECHARTS GRAPH
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Grafik perbandingan capaian progress riil versus target kurva S kumulatif dan kecepatan mingguan
              </p>
            </div>
          </div>

          {/* Metric Switcher Toggle Buttons & PDF Export */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-1 rounded-2xl border border-slate-200 dark:border-slate-700">
              <button
                onClick={() => setChartMode('cumulative')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                  chartMode === 'cumulative'
                    ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <LineChartIcon className="w-3.5 h-3.5" /> Progress Kumulatif (%)
              </button>
              <button
                onClick={() => setChartMode('weekly')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                  chartMode === 'weekly'
                    ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" /> Laju Mingguan (%/Wk)
              </button>
            </div>

            <button
              onClick={() => {
                generateSCurvePDF(project, workItems, 'Weekly');
                if (onAddAuditLog) {
                  onAddAuditLog('Download PDF Analisis Kurva-S', 'Mengunduh laporan analisis Kurva-S dari Executive Dashboard');
                }
              }}
              className="px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-red-600/20 transition-all cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> PDF Kurva-S
            </button>
          </div>
        </div>

        {/* Recharts Render Container */}
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="targetGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f97316" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#f97316" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="realizedGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} vertical={false} />
              <XAxis dataKey="weekLabel" stroke="#94a3b8" fontSize={10} tickLine={false} />
              <YAxis
                stroke="#94a3b8"
                fontSize={10}
                tickLine={false}
                unit="%"
                domain={chartMode === 'cumulative' ? [0, 100] : [0, 'auto']}
              />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (active && payload && payload.length) {
                    const dataPoint = payload[0].payload;
                    return (
                      <div className="bg-slate-900 border border-slate-700 text-white p-3 rounded-xl shadow-2xl text-xs space-y-1.5">
                        <div className="font-extrabold text-orange-400 border-b border-slate-800 pb-1 flex justify-between gap-4">
                          <span>Minggu Ke-{label} ({dataPoint.date})</span>
                          <span className="text-[10px] text-slate-400 font-normal">S-Curve Analysis</span>
                        </div>
                        {chartMode === 'cumulative' ? (
                          <>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-slate-300 flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-orange-500" /> Target Kumulatif:
                              </span>
                              <span className="font-bold text-orange-400">{dataPoint.targetCumulativePercent}%</span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-slate-300 flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-emerald-500" /> Realisasi Kumulatif:
                              </span>
                              <span className="font-bold text-emerald-400">
                                {dataPoint.realizedCumulativePercent !== undefined
                                  ? `${dataPoint.realizedCumulativePercent}%`
                                  : 'Belum Terjadi'}
                              </span>
                            </div>
                            {dataPoint.realizedCumulativePercent !== undefined && (
                              <div className="flex items-center justify-between gap-4 border-t border-slate-800 pt-1 font-semibold">
                                <span className="text-slate-400">Deviasi Lapangan:</span>
                                <span
                                  className={`font-black ${
                                    dataPoint.deviationPercent >= 0 ? 'text-emerald-400' : 'text-red-400'
                                  }`}
                                >
                                  {dataPoint.deviationPercent >= 0
                                    ? `+${dataPoint.deviationPercent}%`
                                    : `${dataPoint.deviationPercent}%`}
                                </span>
                              </div>
                            )}
                          </>
                        ) : (
                          <>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-slate-300 flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-orange-500" /> Target Laju Minggu Ini:
                              </span>
                              <span className="font-bold text-orange-400">+{dataPoint.targetWeeklyRate}% / minggu</span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-slate-300 flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-emerald-500" /> Realisasi Laju Minggu Ini:
                              </span>
                              <span className="font-bold text-emerald-400">
                                {dataPoint.realizedWeeklyRate !== undefined
                                  ? `+${dataPoint.realizedWeeklyRate}% / minggu`
                                  : 'Belum Ada Data'}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Legend
                wrapperStyle={{ paddingTop: '10px', fontSize: '11px', fontWeight: 'bold' }}
                formatter={(value) => <span className="text-slate-700 dark:text-slate-300">{value}</span>}
              />

              {chartMode === 'cumulative' ? (
                <>
                  <Area
                    type="monotone"
                    dataKey="targetCumulativePercent"
                    name="Target Kumulatif Rencana (%)"
                    stroke="#f97316"
                    strokeWidth={2}
                    fill="url(#targetGrad)"
                    strokeDasharray="4 4"
                  />
                  <Area
                    type="monotone"
                    dataKey="realizedCumulativePercent"
                    name="Realisasi Kumulatif Lapangan (%)"
                    stroke="#10b981"
                    strokeWidth={3}
                    fill="url(#realizedGrad)"
                    connectNulls
                  />
                </>
              ) : (
                <>
                  <Bar
                    dataKey="targetWeeklyRate"
                    name="Target Laju per Minggu (%)"
                    fill="#f97316"
                    opacity={0.6}
                    radius={[4, 4, 0, 0]}
                  />
                  <Line
                    type="monotone"
                    dataKey="realizedWeeklyRate"
                    name="Realisasi Laju per Minggu (%)"
                    stroke="#10b981"
                    strokeWidth={3}
                    dot={{ r: 3, fill: '#10b981' }}
                    connectNulls
                  />
                </>
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* Chart Summary Indicators Footnote */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Target Progress Rencana:</span>
            <span className="font-black text-orange-500">{targetProgress}%</span>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Capaian Progress Lapangan:</span>
            <span className="font-black text-emerald-500">{physicalProgress}%</span>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Schedule Performance Index (SPI):</span>
            <span className={`font-black ${deviation >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
              {(physicalProgress / (targetProgress || 1)).toFixed(2)} ({deviation >= 0 ? 'On Track' : 'Terlambat'})
            </span>
          </div>
        </div>
      </div>

      {/* ML Machine Learning Forecasting & Trend Analytics Section */}
      <MLForecastingModule project={project} workItems={workItems} />

      {/* Time Schedule Overview & Progress Status */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-orange-500/10 text-orange-500 border border-orange-500/20">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Status Pekerjaan Time Schedule</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Ringkasan capaian kemajuan item pekerjaan fisik utama</p>
            </div>
          </div>
          <button
            onClick={() => onNavigateTab('schedule')}
            className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1 cursor-pointer"
          >
            Lihat Detail Schedule <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {workItems.slice(0, 6).map((item) => (
            <div
              key={item.id}
              className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60 flex flex-col justify-between gap-2.5 text-xs"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-6 h-6 rounded-lg bg-orange-500/10 text-orange-500 font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {item.no}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="font-bold text-slate-900 dark:text-white block truncate">{item.name}</span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    Bobot: {item.bobotPercent}% &bull; Target: {item.targetProgressPercent}%
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      item.realizedProgressPercent >= item.targetProgressPercent
                        ? 'bg-emerald-500'
                        : 'bg-amber-500'
                    }`}
                    style={{ width: `${Math.min(100, item.realizedProgressPercent)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-400">Realisasi</span>
                  <span className="font-black text-slate-900 dark:text-white">
                    {item.realizedProgressPercent}%
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Project Activity Timeline Section: Visual Audit History with Category Icons */}
      <ProjectActivityTimeline
        auditLogs={auditLogs}
        darkMode={darkMode}
        onNavigateTab={onNavigateTab}
        initialLimit={6}
      />
    </div>
  );
};
