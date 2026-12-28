import React, { useState, useMemo } from 'react';
import {
  PaymentTerm,
  PaymentTermType,
  PaymentSchemeType,
  ProjectInfo,
  UserRole,
  WorkItem,
  RolePermissions,
} from '../../types';
import {
  CreditCard,
  CheckCircle2,
  Upload,
  Receipt,
  ShieldCheck,
  X,
  FileSpreadsheet,
  Download,
  FileText,
  ExternalLink,
  Layers,
  Wallet,
  Edit3,
} from 'lucide-react';
import { formatIDR, calculateFinancialSummary, calculatePhysicalProgress } from '../../utils/calculations';
import { generateTerminPDF, generateTerminVoucherPDF } from '../../utils/exportEngine';
import { OfficialRABViewer } from './OfficialRABViewer';
import { SafeImage, FALLBACK_DOCUMENT_SVG } from '../common/SafeImage';
import {
  DRAFT_CONTRACT_META,
  DRAFT_CONTRACT_PDF_PATH,
  buildPaymentTermsByScheme,
} from '../../data/contractTermsData';
import {
  ContractorTransaction,
  HSEDataBundle,
  LegalDocumentsBundle,
  RFINCRTicket,
  ActiveTab,
} from '../../types';
import {
  computeMaintenanceAndBAST2,
  evaluateGatekeeperStatus,
  isTermRecordedInFinance,
} from '../../utils/governanceHelpers';
import { GatekeeperOverrideModal } from '../common/GatekeeperOverrideModal';

interface TerminPaymentsProps {
  project: ProjectInfo;
  paymentTerms: PaymentTerm[];
  workItems: WorkItem[];
  userRole: UserRole;
  permissions?: RolePermissions;
  onUpdateTermStatus: (
    termNumber: number,
    status: PaymentTerm['status'],
    paymentDate?: string,
    proofUrl?: string,
    approvedBy?: string,
    paymentType?: PaymentTermType
  ) => void;
  onUpdateTermDetails?: (
    termNumber: number,
    details: {
      invoiceNumber?: string;
      dueDate?: string;
      notes?: string;
      bapReference?: string;
    }
  ) => void;
  onSwitchPaymentScheme?: (newTerms: PaymentTerm[], schemeLabel: string) => void;
  onApplyProgress25?: () => void;
  rfiNcrTickets?: RFINCRTicket[];
  hseData?: HSEDataBundle;
  contractorTransactions?: ContractorTransaction[];
  legalDocuments?: LegalDocumentsBundle;
  onSyncPaidTermsToFinance?: () => void;
  onAddAuditLog?: (action: string, details: string) => void;
  onNavigateTab?: (tab: ActiveTab) => void;
}

type CategoryFilter = 'ALL' | PaymentTermType;

export const TerminPayments: React.FC<TerminPaymentsProps> = ({
  project,
  paymentTerms,
  workItems,
  userRole,
  permissions,
  onUpdateTermStatus,
  onUpdateTermDetails,
  onSwitchPaymentScheme,
  onApplyProgress25,
  rfiNcrTickets = [],
  hseData,
  contractorTransactions = [],
  legalDocuments,
  onSyncPaidTermsToFinance,
  onAddAuditLog,
  onNavigateTab,
}) => {
  const [selectedVoucherTerm, setSelectedVoucherTerm] = useState<PaymentTerm | null>(null);
  const [uploadProofModalTerm, setUploadProofModalTerm] = useState<PaymentTerm | null>(null);
  const [selectedPaymentTypeInput, setSelectedPaymentTypeInput] = useState<PaymentTermType>('Progres');
  const [showRABModal, setShowRABModal] = useState(false);
  const [showContractPdfModal, setShowContractPdfModal] = useState(false);
  const [proofUrlInput, setProofUrlInput] = useState('');
  const [payDateInput, setPayDateInput] = useState(new Date().toISOString().split('T')[0]);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [schemeNotice, setSchemeNotice] = useState<string | null>(null);
  const [editingTerm, setEditingTerm] = useState<PaymentTerm | null>(null);
  const [editInvoice, setEditInvoice] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editBapRef, setEditBapRef] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [overrideTargetTerm, setOverrideTargetTerm] = useState<PaymentTerm | null>(null);

  const gatekeeper = useMemo(
    () => evaluateGatekeeperStatus(rfiNcrTickets, hseData),
    [rfiNcrTickets, hseData]
  );

  const maintenanceInfo = useMemo(
    () => computeMaintenanceAndBAST2(project, paymentTerms, legalDocuments),
    [project, paymentTerms, legalDocuments]
  );

  const unsyncedPaidTerms = useMemo(
    () =>
      paymentTerms.filter(
        (t) => t.status === 'Dibayar' && !isTermRecordedInFinance(t, contractorTransactions)
      ),
    [paymentTerms, contractorTransactions]
  );

  const canOverrideGatekeeper =
    userRole === 'Owner' || userRole === 'Direktur' || userRole === 'Konsultan' || userRole === 'Admin';

  const inferTermType = (term: PaymentTerm): PaymentTermType => {
    if (term.paymentType) return term.paymentType;
    const lower = term.title.toLowerCase();
    if (lower.includes('down payment') || lower.includes('(dp') || lower.includes(' dp ')) return 'DP';
    if (lower.includes('retensi')) return 'Retensi';
    return 'Progres';
  };

  const activeScheme: PaymentSchemeType = useMemo(() => {
    if (paymentTerms.some((t) => t.paymentScheme === 'PROGRES_ONLY')) return 'PROGRES_ONLY';
    if (paymentTerms.some((t) => t.paymentScheme === 'DP_PROGRES')) return 'DP_PROGRES';
    return paymentTerms.some((t) => inferTermType(t) === 'DP') ? 'DP_PROGRES' : 'PROGRES_ONLY';
  }, [paymentTerms]);

  const isSyncedWithUploadedContract = useMemo(
    () => paymentTerms.some((t) => t.paymentScheme === 'DP_PROGRES' || t.paymentScheme === 'PROGRES_ONLY'),
    [paymentTerms]
  );

  const currentPhysicalProgress = calculatePhysicalProgress(workItems);
  const summary = calculateFinancialSummary(project.contractValue, paymentTerms);

  const counts = useMemo(() => {
    let dp = 0;
    let progres = 0;
    let retensi = 0;
    paymentTerms.forEach((t) => {
      const kind = inferTermType(t);
      if (kind === 'DP') dp += 1;
      else if (kind === 'Retensi') retensi += 1;
      else progres += 1;
    });
    return { all: paymentTerms.length, dp, progres, retensi };
  }, [paymentTerms]);

  const filteredTerms = useMemo(() => {
    if (categoryFilter === 'ALL') return paymentTerms;
    return paymentTerms.filter((t) => inferTermType(t) === categoryFilter);
  }, [paymentTerms, categoryFilter]);

  const handleApplyScheme = (scheme: PaymentSchemeType) => {
    if (!onSwitchPaymentScheme) return;
    const nextTerms = buildPaymentTermsByScheme(scheme);
    const label =
      scheme === 'DP_PROGRES'
        ? 'Skema DP + Progres (Pasal 4 — 7 Tahap)'
        : 'Skema Progres Murni (Tanpa DP — 6 Tahap)';
    onSwitchPaymentScheme(nextTerms, label);
    setCategoryFilter('ALL');
    setSchemeNotice(`Berhasil menerapkan ${label} sesuai Draft Kontrak ${DRAFT_CONTRACT_META.contractNumber}.`);
    setTimeout(() => setSchemeNotice(null), 5000);
  };

  const handleDownloadTerminPDF = () => {
    setIsExportingPDF(true);
    try {
      generateTerminPDF(project, paymentTerms, workItems);
    } catch (err) {
      console.warn('Termin PDF generation notice:', err);
    } finally {
      setIsExportingPDF(false);
    }
  };

  const handleDownloadSingleVoucherPDF = (term: PaymentTerm) => {
    try {
      generateTerminVoucherPDF(term, project);
    } catch (err) {
      console.warn('Voucher PDF generation notice:', err);
    }
  };

  const isOwner = userRole === 'Owner' || userRole === 'Direktur';
  const isKonsultan = userRole === 'Konsultan';
  const isKontraktor = userRole === 'Kontraktor' || userRole === 'Site Manager' || userRole === 'Admin';

  const canApprove = permissions ? permissions.canApproveTermin : isOwner;
  const canInputPayment = permissions ? permissions.canSubmitTermin : isKontraktor || isOwner;
  const canEditTermDetails = isOwner || isKonsultan || isKontraktor;

  const openEditTermModal = (term: PaymentTerm) => {
    setEditingTerm(term);
    setEditInvoice(term.invoiceNumber || '');
    setEditDueDate(term.dueDate || '');
    setEditBapRef(term.bapReference || '');
    setEditNotes(term.notes || '');
  };

  const handleSaveTermDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTerm || !onUpdateTermDetails) return;
    onUpdateTermDetails(editingTerm.termNumber, {
      invoiceNumber: editInvoice.trim() || undefined,
      dueDate: editDueDate || undefined,
      bapReference: editBapRef.trim() || undefined,
      notes: editNotes.trim() || undefined,
    });
    setEditingTerm(null);
  };

  const openPaymentModal = (term: PaymentTerm) => {
    setSelectedPaymentTypeInput(inferTermType(term));
    setUploadProofModalTerm(term);
  };

  const executeApproveTerm = (term: PaymentTerm, overrideReason?: string) => {
    const approver = project.director
      ? `${project.director} (Direktur / Owner)`
      : 'HASANUDIN (Direktur / Owner)';

    if (overrideReason) {
      onAddAuditLog?.(
        'Override Gatekeeper Termin',
        `Pencairan ${term.title} disetujui bersyarat oleh ${userRole} dengan alasan: "${overrideReason}". Temuan aktif: ${gatekeeper.summaryItems.join('; ')}.`
      );
    }

    onUpdateTermStatus(
      term.termNumber,
      'Dibayar',
      new Date().toISOString().split('T')[0],
      term.proofUrl || 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=500&auto=format&fit=crop&q=80',
      approver,
      inferTermType(term)
    );
  };

  const handleApproveTerm = (term: PaymentTerm) => {
    if (gatekeeper.hasBlocker) {
      setOverrideTargetTerm(term);
      return;
    }
    executeApproveTerm(term);
  };

  const handleSaveProofUpload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadProofModalTerm) return;

    const approver = project.director
      ? `${project.director} (Direktur / Owner)`
      : 'HASANUDIN (Direktur / Owner)';

    onUpdateTermStatus(
      uploadProofModalTerm.termNumber,
      canApprove ? 'Dibayar' : 'Menunggu Approval',
      payDateInput,
      proofUrlInput.trim() || 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=500&auto=format&fit=crop&q=80',
      canApprove ? approver : undefined,
      selectedPaymentTypeInput
    );

    setUploadProofModalTerm(null);
    setProofUrlInput('');
  };

  const totalSchemeNet = useMemo(
    () => paymentTerms.reduce((acc, t) => acc + t.netPayableValue, 0),
    [paymentTerms]
  );

  const totalDPRecoveredPlanned = useMemo(
    () => paymentTerms.reduce((acc, t) => acc + (t.dpDeductionValue || 0), 0),
    [paymentTerms]
  );

  const nextTermHint = useMemo(() => {
    const nextUnpaid = paymentTerms.find((t) => t.status !== 'Dibayar');
    if (!nextUnpaid) return 'Seluruh termin telah dibayar';
    const kind = inferTermType(nextUnpaid);
    if (kind === 'DP') return `Berikutnya: DP ${nextUnpaid.termValuePercent}% (Jaminan Uang Muka)`;
    if (currentPhysicalProgress >= nextUnpaid.targetProgressPercent) {
      return `${nextUnpaid.title} siap diajukan`;
    }
    return `Target berikut: ${nextUnpaid.targetProgressPercent}% (${nextUnpaid.title})`;
  }, [paymentTerms, currentPhysicalProgress]);

  const badgeStyleForType = (kind: PaymentTermType) => {
    if (kind === 'DP') {
      return 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30';
    }
    if (kind === 'Retensi') {
      return 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30';
    }
    return 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30';
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-orange-500/10 text-orange-500">
              <CreditCard className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              Pembayaran Termin Proyek &amp; Retensi
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {activeScheme === 'DP_PROGRES'
              ? `Skema DP 25% + Progres (25% / 50% / 75% / 85% / 100%) + Retensi 5% — ${DRAFT_CONTRACT_META.contractNumber}`
              : `Skema Progres Murni (25% / 50% / 75% / 85% / 100%) + Retensi 5% — ${DRAFT_CONTRACT_META.contractNumber}`}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setShowContractPdfModal(true)}
            className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
          >
            <FileText className="w-4 h-4" /> Lihat Draft Kontrak
          </button>
          <button
            onClick={handleDownloadTerminPDF}
            disabled={isExportingPDF}
            className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-blue-600/20 transition-all cursor-pointer"
          >
            <Download className={`w-4 h-4 ${isExportingPDF ? 'animate-spin' : ''}`} />
            {isExportingPDF ? 'Menyiapkan PDF...' : 'Download PDF Termin'}
          </button>
          <button
            onClick={() => setShowRABModal(true)}
            className="px-3.5 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" /> Audit RAB Resmi
          </button>
          <span className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 border border-slate-700 text-white text-xs font-bold">
            Kontrak: {formatIDR(DRAFT_CONTRACT_META.contractValue)}
          </span>
        </div>
      </div>

      {/* Gatekeeper NCR/K3, Auto Cash-Inflow Sync & BAST-2 Retention Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
        <div
          className={`p-3.5 rounded-2xl border flex items-start justify-between gap-2.5 ${
            gatekeeper.hasBlocker
              ? 'bg-rose-500/10 border-rose-500/35'
              : 'bg-emerald-500/10 border-emerald-500/30'
          }`}
        >
          <div className="space-y-0.5 min-w-0">
            <p
              className={`text-[10px] font-black uppercase ${
                gatekeeper.hasBlocker
                  ? 'text-rose-700 dark:text-rose-300'
                  : 'text-emerald-700 dark:text-emerald-300'
              }`}
            >
              Gatekeeper Mutu &amp; K3
            </p>
            <p className="font-bold text-slate-900 dark:text-white">
              {gatekeeper.hasBlocker
                ? `${gatekeeper.criticalNcrCount} NCR Kritis • ${gatekeeper.openIncidentCount} Insiden`
                : 'Bersih — Siap Pencairan Termin'}
            </p>
            <p className="text-[10px] text-slate-500">
              {gatekeeper.hasBlocker
                ? 'Pencairan memerlukan alasan override tertulis MK/Owner'
                : 'Tidak ada temuan NCR kritis atau insiden K3 terbuka'}
            </p>
          </div>
          {gatekeeper.hasBlocker && onNavigateTab && (
            <button
              type="button"
              onClick={() =>
                onNavigateTab(gatekeeper.criticalNcrCount > 0 ? 'rfi-ncr' : 'hse')
              }
              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold shrink-0 cursor-pointer"
            >
              Tinjau
            </button>
          )}
        </div>

        <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/30 flex items-start justify-between gap-2.5">
          <div className="space-y-0.5 min-w-0">
            <p className="text-[10px] font-black uppercase text-sky-700 dark:text-sky-300">
              Sinkron Kas Masuk Proyek
            </p>
            <p className="font-bold text-slate-900 dark:text-white">
              {unsyncedPaidTerms.length > 0
                ? `${unsyncedPaidTerms.length} Termin dibayar belum tercatat`
                : 'Semua Termin dibayar tersinkron'}
            </p>
            <p className="text-[10px] text-slate-500">
              Otomatis masuk kategori Penerimaan Termin Owner
            </p>
          </div>
          {unsyncedPaidTerms.length > 0 && onSyncPaidTermsToFinance ? (
            <button
              type="button"
              onClick={onSyncPaidTermsToFinance}
              className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[10px] font-bold shrink-0 cursor-pointer"
            >
              Sinkron
            </button>
          ) : (
            onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('contractor-finance')}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300 text-[10px] font-bold shrink-0 cursor-pointer"
              >
                Kas →
              </button>
            )
          )}
        </div>

        <div className="p-3.5 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-start justify-between gap-2.5">
          <div className="space-y-0.5 min-w-0">
            <p className="text-[10px] font-black uppercase text-purple-700 dark:text-purple-300">
              Retensi {maintenanceInfo.retentionPercent}% &amp; BAST-2
            </p>
            <p className="font-bold text-slate-900 dark:text-white font-mono">
              {formatIDR(maintenanceInfo.retentionAmount)}
            </p>
            <p className="text-[10px] text-slate-500">
              Pemeliharaan {maintenanceInfo.maintenanceDays} hr • Target BAST-2: {maintenanceInfo.bast2TargetDate}
            </p>
          </div>
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('inspection')}
              className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[10px] font-bold shrink-0 cursor-pointer"
            >
              BAST
            </button>
          )}
        </div>
      </div>

      {/* Gatekeeper Override Modal for Termin Approval */}
      <GatekeeperOverrideModal
        isOpen={Boolean(overrideTargetTerm)}
        actionLabel={overrideTargetTerm ? `Persetujuan Pencairan ${overrideTargetTerm.title}` : 'Persetujuan Termin'}
        gatekeeper={gatekeeper}
        canOverride={canOverrideGatekeeper}
        onClose={() => setOverrideTargetTerm(null)}
        onConfirmOverride={(reason) => {
          if (overrideTargetTerm) {
            executeApproveTerm(overrideTargetTerm, reason);
          }
          setOverrideTargetTerm(null);
        }}
      />

      {/* Scheme Selector: DP + Progres vs Progres Murni */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Wallet className="w-4 h-4 text-orange-500" /> Pilihan Skema Pembayaran (Sesuai Pasal 4 Draft Kontrak)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Nilai kontrak SPK {DRAFT_CONTRACT_META.contractNumber}:{' '}
              <strong className="text-slate-800 dark:text-slate-200">{formatIDR(DRAFT_CONTRACT_META.contractValue)}</strong>{' '}
              &bull; Kontraktor: <strong className="text-slate-800 dark:text-slate-200">{DRAFT_CONTRACT_META.contractorCompany}</strong>{' '}
              &bull; Masa Pemeliharaan {DRAFT_CONTRACT_META.maintenanceDays} hari
            </p>
          </div>
          {!isSyncedWithUploadedContract && onSwitchPaymentScheme && (
            <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg">
              Data termin lama terdeteksi — pilih skema di bawah untuk menyinkronkan
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleApplyScheme('DP_PROGRES')}
            disabled={!onSwitchPaymentScheme}
            className={`text-left p-4 rounded-2xl border-2 transition-all cursor-pointer ${
              activeScheme === 'DP_PROGRES' && isSyncedWithUploadedContract
                ? 'border-sky-500 bg-sky-500/10 dark:bg-sky-500/15 shadow-md shadow-sky-500/10'
                : 'border-slate-200 dark:border-slate-700 hover:border-sky-400 bg-slate-50 dark:bg-slate-800/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Wallet className="w-4 h-4 text-sky-500" /> Skema DP + Progres (Pasal 4 — 7 Tahap)
              </span>
              {activeScheme === 'DP_PROGRES' && isSyncedWithUploadedContract && (
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-sky-500 text-white">
                  AKTIF
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1.5">
              Termin 1 DP 25% (<strong>{formatIDR(DRAFT_CONTRACT_META.dpTotal)}</strong>), lalu dipotong merata{' '}
              <strong>{formatIDR(DRAFT_CONTRACT_META.dpInstallment)}</strong> di Termin 2–5, Termin 6 penuh 10%, dan Retensi 5%{' '}
              (<strong>{formatIDR(DRAFT_CONTRACT_META.retentionTotal)}</strong>).
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleApplyScheme('PROGRES_ONLY')}
            disabled={!onSwitchPaymentScheme}
            className={`text-left p-4 rounded-2xl border-2 transition-all cursor-pointer ${
              activeScheme === 'PROGRES_ONLY' && isSyncedWithUploadedContract
                ? 'border-blue-500 bg-blue-500/10 dark:bg-blue-500/15 shadow-md shadow-blue-500/10'
                : 'border-slate-200 dark:border-slate-700 hover:border-blue-400 bg-slate-50 dark:bg-slate-800/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-blue-500" /> Skema Progres Murni (Tanpa DP — 6 Tahap)
              </span>
              {activeScheme === 'PROGRES_ONLY' && isSyncedWithUploadedContract && (
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-blue-500 text-white">
                  AKTIF
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1.5">
              Pembayaran langsung sesuai capaian fisik: 25% / 50% / 75% (masing-masing 25%), 85% (10%), 100% (10%), dan Retensi 5%{' '}
              (<strong>{formatIDR(DRAFT_CONTRACT_META.retentionTotal)}</strong>) tanpa potongan DP.
            </p>
          </button>
        </div>

        {schemeNotice && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{schemeNotice}</span>
          </div>
        )}

        {/* Filter tabs: Semua / DP / Progres / Retensi */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 flex-wrap">
            {([
              { id: 'ALL', label: `Semua (${counts.all})` },
              { id: 'DP', label: `DP (${counts.dp})` },
              { id: 'Progres', label: `Progres (${counts.progres})` },
              { id: 'Retensi', label: `Retensi (${counts.retensi})` },
            ] as { id: CategoryFilter; label: string }[]).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  categoryFilter === tab.id
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-orange-500 dark:border-orange-500'
                    : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Total Netto Skema: <strong className="text-slate-900 dark:text-white font-mono">{formatIDR(totalSchemeNet)}</strong>
            {totalDPRecoveredPlanned > 0 && (
              <span> &bull; Total Potongan DP: <strong className="text-sky-600 dark:text-sky-400 font-mono">{formatIDR(totalDPRecoveredPlanned)}</strong></span>
            )}
          </div>
        </div>
      </div>

      {/* Auto-Calculated Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 shadow-md">
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 block">Total Dana Cair (Netto)</span>
          <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1 block">
            {formatIDR(summary.totalPaidNet)}
          </span>
          <span className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-0.5 block">
            Progress Keuangan: {summary.financialProgressPercent}%
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-purple-500/10 border border-purple-500/30 shadow-md">
          <span className="text-xs font-semibold text-purple-600 dark:text-purple-400 block">Pos Retensi (5%)</span>
          <span className="text-xl font-black text-purple-600 dark:text-purple-400 mt-1 block">
            {formatIDR(summary.totalRetentionHeld)}
          </span>
          <span className="text-[11px] text-purple-700 dark:text-purple-300 mt-0.5 block">
            Masa Pemeliharaan {DRAFT_CONTRACT_META.maintenanceDays} Hari
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-blue-500/10 border border-blue-500/30 shadow-md">
          <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 block">Sisa Pembayaran Kontrak</span>
          <span className="text-xl font-black text-blue-600 dark:text-blue-400 mt-1 block">
            {formatIDR(summary.remainingContractValue)}
          </span>
          <span className="text-[11px] text-blue-700 dark:text-blue-300 mt-0.5 block">
            {summary.totalDPDeducted > 0
              ? `DP Terpotong: ${formatIDR(summary.totalDPDeducted)}`
              : 'Termin Belum Cair'}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-orange-500/10 border border-orange-500/30 shadow-md">
          <span className="text-xs font-semibold text-orange-600 dark:text-orange-400 block">Progress Fisik Saat Ini</span>
          <span className="text-xl font-black text-orange-600 dark:text-orange-400 mt-1 block">
            {currentPhysicalProgress}%
          </span>
          <span className="text-[11px] text-orange-700 dark:text-orange-300 mt-0.5 block">
            {nextTermHint}
          </span>
        </div>
      </div>

      {/* Termin Breakdown Cards */}
      <div className="space-y-4">
        {filteredTerms.map((term) => {
          const kind = inferTermType(term);
          const dpDeduction = term.dpDeductionValue || 0;
          const isEligibleByProgress =
            kind === 'DP' || currentPhysicalProgress >= term.targetProgressPercent;

          return (
            <div
              key={`${term.paymentScheme || 'LEGACY'}-${term.termNumber}`}
              className={`p-5 rounded-2xl border shadow-lg transition-all ${
                term.status === 'Dibayar'
                  ? 'bg-white dark:bg-slate-900 border-emerald-500/30'
                  : term.status === 'Menunggu Approval'
                  ? 'bg-amber-500/5 dark:bg-amber-500/10 border-amber-500/30'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 opacity-95'
              }`}
            >
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                {/* Term Info */}
                <div className="flex items-start gap-4">
                  <div
                    className={`w-12 h-12 rounded-2xl font-black flex items-center justify-center text-sm shrink-0 ${
                      term.status === 'Dibayar'
                        ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20'
                        : kind === 'DP'
                        ? 'bg-sky-500 text-white shadow-md shadow-sky-500/20'
                        : kind === 'Retensi'
                        ? 'bg-purple-600 text-white shadow-md shadow-purple-500/20'
                        : 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                    }`}
                  >
                    {kind === 'DP' ? 'DP' : kind === 'Retensi' ? 'RET' : `T-${term.termNumber}`}
                  </div>

                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">{term.title}</h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border uppercase ${badgeStyleForType(kind)}`}
                      >
                        {kind}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          term.status === 'Dibayar'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                            : term.status === 'Menunggu Approval'
                            ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                            : 'bg-slate-500/10 text-slate-500 border-slate-500/30'
                        }`}
                      >
                        {term.status}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {kind === 'DP' ? (
                        <>Syarat: <strong className="text-slate-800 dark:text-slate-200">Jaminan Uang Muka &amp; Persiapan</strong></>
                      ) : (
                        <>
                          Syarat Progress:{' '}
                          <strong className={isEligibleByProgress ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-800 dark:text-slate-200'}>
                            {term.targetProgressPercent}%
                          </strong>{' '}
                          &bull; Status Fisik: {currentPhysicalProgress}%
                        </>
                      )}
                      {term.bapReference && (
                        <> &bull; Dokumen: <strong className="text-slate-700 dark:text-slate-300">{term.bapReference}</strong></>
                      )}
                      {term.invoiceNumber && (
                        <> &bull; Invoice: <strong className="font-mono text-indigo-600 dark:text-indigo-400">{term.invoiceNumber}</strong></>
                      )}
                      {term.dueDate && (
                        <> &bull; Jatuh Tempo: <strong className="text-amber-600 dark:text-amber-400">{term.dueDate}</strong></>
                      )}
                    </p>
                  </div>
                </div>

                {/* Term Math Breakdown */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-200 dark:border-slate-700/60 text-xs shrink-0">
                  <div>
                    <span className="text-[10px] text-slate-400 block font-medium">
                      Bruto ({term.termValuePercent}%)
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white font-mono">
                      {formatIDR(term.grossValue)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-medium">Potongan DP</span>
                    <span className={`font-bold font-mono ${dpDeduction > 0 ? 'text-sky-600 dark:text-sky-400' : 'text-slate-400'}`}>
                      {dpDeduction > 0 ? `-${formatIDR(dpDeduction)}` : formatIDR(0)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-medium">
                      Retensi ({term.retentionPercent}%)
                    </span>
                    <span className={`font-bold font-mono ${term.retentionValue > 0 ? 'text-purple-600 dark:text-purple-400' : 'text-slate-400'}`}>
                      {term.retentionValue > 0 ? `-${formatIDR(term.retentionValue)}` : formatIDR(0)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-medium">Netto Cair</span>
                    <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm font-mono">
                      {formatIDR(term.netPayableValue)}
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {term.status === 'Dibayar' && (
                    <>
                      <button
                        onClick={() => setSelectedVoucherTerm(term)}
                        className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Receipt className="w-4 h-4 text-orange-500" /> Voucher
                      </button>
                      <button
                        onClick={() => handleDownloadSingleVoucherPDF(term)}
                        title="Download PDF Voucher Termin"
                        className="p-2 rounded-xl bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-600 dark:text-blue-400 text-xs font-bold transition-colors cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    </>
                  )}

                  {term.status === 'Menunggu Approval' && canApprove && (
                    <button
                      onClick={() => handleApproveTerm(term)}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-500/20 transition-all cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" /> Otorisasi Cair (Owner)
                    </button>
                  )}

                  {term.status === 'Belum Dibayar' && isKonsultan && (
                    <button
                      onClick={() => onUpdateTermStatus(term.termNumber, 'Menunggu Approval', undefined, undefined, undefined, kind)}
                      className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Verifikasi Opname (MK)
                    </button>
                  )}

                  {term.status !== 'Dibayar' && canInputPayment && (
                    <button
                      onClick={() => openPaymentModal(term)}
                      className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-orange-500/20 transition-all cursor-pointer"
                    >
                      <Upload className="w-4 h-4" /> {isOwner ? 'Input Pembayaran / Bukti' : 'Ajukan Tagihan Termin'}
                    </button>
                  )}

                  {canEditTermDetails && onUpdateTermDetails && (
                    <button
                      type="button"
                      onClick={() => openEditTermModal(term)}
                      title="Edit No. Invoice, BAP, jatuh tempo, dan catatan termin"
                      className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-600 text-slate-700 dark:text-slate-300 hover:text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit Detail
                    </button>
                  )}
                </div>
              </div>

              {term.notes && (
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span>Catatan: {term.notes}</span>
                  {term.approvedBy && (
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      Disetujui: {term.approvedBy} ({term.paymentDate})
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {filteredTerms.length === 0 && (
          <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
            Tidak ada tahap pembayaran untuk kategori <strong>{categoryFilter}</strong> pada skema saat ini.
          </div>
        )}
      </div>

      {/* Edit Term Details Modal (Invoice, Due Date, BAP, Notes) */}
      {editingTerm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setEditingTerm(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">
              Edit Detail Termin {editingTerm.termNumber}
            </h3>
            <p className="text-xs text-slate-500 mb-4">{editingTerm.title}</p>

            <form onSubmit={handleSaveTermDetails} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Nomor Invoice / Tagihan</label>
                <input
                  type="text"
                  placeholder="Contoh: INV-BKS/2027/01-001"
                  value={editInvoice}
                  onChange={(e) => setEditInvoice(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Referensi BAP / Dokumen</label>
                <input
                  type="text"
                  placeholder="Contoh: BAP Progres 1 / BAST-1"
                  value={editBapRef}
                  onChange={(e) => setEditBapRef(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Tanggal Jatuh Tempo</label>
                <input
                  type="date"
                  value={editDueDate}
                  onChange={(e) => setEditDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Catatan</label>
                <textarea
                  rows={3}
                  placeholder="Catatan verifikasi MK, nomor faktur pajak, atau keterangan transfer..."
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingTerm(null)}
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  Simpan Detail
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload Bukti Transfer Modal with DP / Progres / Retensi Selector */}
      {uploadProofModalTerm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl relative">
            <button
              onClick={() => setUploadProofModalTerm(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4">
              Input Pembayaran {uploadProofModalTerm.title}
            </h3>

            <form onSubmit={handleSaveProofUpload} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold mb-1.5">Jenis Pembayaran</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['DP', 'Progres', 'Retensi'] as PaymentTermType[]).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setSelectedPaymentTypeInput(type)}
                      className={`py-2 px-3 rounded-xl border font-bold text-xs transition-all cursor-pointer ${
                        selectedPaymentTypeInput === type
                          ? type === 'DP'
                            ? 'bg-sky-500 text-white border-sky-500'
                            : type === 'Retensi'
                            ? 'bg-purple-600 text-white border-purple-600'
                            : 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {type === 'DP' ? 'DP (Uang Muka)' : type === 'Retensi' ? 'Retensi 5%' : 'Progres Fisik'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Tanggal Pembayaran</label>
                <input
                  type="date"
                  value={payDateInput}
                  onChange={(e) => setPayDateInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">URL Bukti Transfer Bank / Lampiran BAP</label>
                <input
                  type="text"
                  placeholder="https://..."
                  value={proofUrlInput}
                  onChange={(e) => setProofUrlInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Nilai Bruto ({uploadProofModalTerm.termValuePercent}%):</span>
                  <strong className="font-mono">{formatIDR(uploadProofModalTerm.grossValue)}</strong>
                </div>
                {(uploadProofModalTerm.dpDeductionValue || 0) > 0 && (
                  <div className="flex justify-between text-sky-600 dark:text-sky-400">
                    <span>Potongan Uang DP:</span>
                    <strong className="font-mono">-{formatIDR(uploadProofModalTerm.dpDeductionValue || 0)}</strong>
                  </div>
                )}
                {uploadProofModalTerm.retentionValue > 0 && (
                  <div className="flex justify-between text-purple-600 dark:text-purple-400">
                    <span>Potongan Retensi ({uploadProofModalTerm.retentionPercent}%):</span>
                    <strong className="font-mono">-{formatIDR(uploadProofModalTerm.retentionValue)}</strong>
                  </div>
                )}
                <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 font-black">
                  <span>Nilai Netto Ditransfer:</span>
                  <span className="font-mono">{formatIDR(uploadProofModalTerm.netPayableValue)}</span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUploadProofModalTerm(null)}
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold cursor-pointer"
                >
                  Simpan Pembayaran ({selectedPaymentTypeInput})
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Voucher Transfer Modal */}
      {selectedVoucherTerm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl relative text-slate-900 dark:text-white space-y-4">
            <button
              onClick={() => setSelectedVoucherTerm(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center border-b border-slate-200 dark:border-slate-800 pb-4">
              <span className="text-[10px] font-bold text-orange-500 uppercase tracking-widest">
                {DRAFT_CONTRACT_META.ownerCompany}
              </span>
              <h3 className="text-lg font-black mt-1">VOUCHER PENCAIRAN TERMIN</h3>
              <p className="text-xs text-slate-400">SPK: {DRAFT_CONTRACT_META.contractNumber}</p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">Termin:</span>
                <span className="font-bold text-right">{selectedVoucherTerm.title}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">Jenis Pembayaran:</span>
                <span className="font-bold">{inferTermType(selectedVoucherTerm)}</span>
              </div>
              {selectedVoucherTerm.bapReference && (
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-400">Referensi BAP / Syarat:</span>
                  <span className="font-bold text-right">{selectedVoucherTerm.bapReference}</span>
                </div>
              )}
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">Tanggal Bayar:</span>
                <span className="font-bold">{selectedVoucherTerm.paymentDate || '-'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">Nilai Bruto:</span>
                <span className="font-bold font-mono">{formatIDR(selectedVoucherTerm.grossValue)}</span>
              </div>
              {(selectedVoucherTerm.dpDeductionValue || 0) > 0 && (
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-400">Potongan Uang DP:</span>
                  <span className="font-bold text-sky-500 font-mono">
                    -{formatIDR(selectedVoucherTerm.dpDeductionValue || 0)}
                  </span>
                </div>
              )}
              {selectedVoucherTerm.retentionValue > 0 && (
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-400">Potongan Retensi ({selectedVoucherTerm.retentionPercent}%):</span>
                  <span className="font-bold text-purple-500 font-mono">
                    -{formatIDR(selectedVoucherTerm.retentionValue)}
                  </span>
                </div>
              )}
              <div className="flex justify-between py-2 bg-emerald-500/10 p-2 rounded-xl text-emerald-600 dark:text-emerald-400 font-black text-sm">
                <span>Total Netto Cair:</span>
                <span className="font-mono">{formatIDR(selectedVoucherTerm.netPayableValue)}</span>
              </div>
            </div>

            {selectedVoucherTerm.proofUrl && (
              <div>
                <span className="text-[11px] font-bold block mb-1">Lampiran Bukti Transfer:</span>
                <SafeImage
                  src={selectedVoucherTerm.proofUrl}
                  alt="Bukti Transfer"
                  fallbackSrc={FALLBACK_DOCUMENT_SVG}
                  className="w-full h-32 object-cover rounded-xl border border-slate-200 dark:border-slate-700"
                />
              </div>
            )}

            <div className="pt-2 flex flex-col gap-2">
              <button
                onClick={() => handleDownloadSingleVoucherPDF(selectedVoucherTerm)}
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md shadow-blue-600/20 transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" /> Download PDF Voucher Resmi
              </button>

              <div className="text-center">
                <span className="text-[11px] text-slate-400 font-medium block">
                  Disetujui Oleh: {selectedVoucherTerm.approvedBy || `${DRAFT_CONTRACT_META.ownerDirector} (Direktur Utama ${DRAFT_CONTRACT_META.ownerCompany})`}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Draft Contract PDF Modal */}
      {showContractPdfModal && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-6">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-white truncate">
                  Draft Kontrak {DRAFT_CONTRACT_META.contractNumber} — {DRAFT_CONTRACT_META.contractorCompany}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={DRAFT_CONTRACT_PDF_PATH}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Tab Baru
                </a>
                <a
                  href={DRAFT_CONTRACT_PDF_PATH}
                  download
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 border border-slate-700"
                >
                  <Download className="w-3.5 h-3.5" /> Unduh
                </a>
                <button
                  onClick={() => setShowContractPdfModal(false)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  aria-label="Tutup pratinjau kontrak"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              src={DRAFT_CONTRACT_PDF_PATH}
              title="Draft Kontrak PT Bumi Karya Saranamas"
              className="w-full flex-1 bg-white"
            />
          </div>
        </div>
      )}

      {/* Official RAB Document Modal */}
      {showRABModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md p-1 sm:p-3 lg:p-4 overflow-y-auto flex items-start justify-center">
          <div className="w-full max-w-[98vw] 2xl:max-w-[1600px] my-1 sm:my-2">
            <OfficialRABViewer
              onClose={() => setShowRABModal(false)}
              project={project}
              onApplyProgress25={() => {
                if (onApplyProgress25) {
                  onApplyProgress25();
                  setShowRABModal(false);
                }
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
