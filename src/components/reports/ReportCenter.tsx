import React, { useState } from 'react';
import {
  ProjectInfo,
  WorkItem,
  PaymentTerm,
  DailyLog,
  MaterialItem,
  PhotoItem,
  PDFCustomExportOptions,
  LegalDocumentsBundle,
  HSEDataBundle,
  RFINCRTicket,
  ContractorTransaction,
} from '../../types';
import { OFFICIAL_RAB_DOCUMENT } from '../../data/initialData';
import { QRSignature } from '../common/QRSignature';
import {
  FileSpreadsheet,
  FileText,
  Download,
  Printer,
  CheckCircle2,
  Building2,
  Sliders,
  Calendar,
  Camera,
  Layers,
  Sparkles,
  FileSignature,
  ScrollText,
  MapPin,
  FileDiff,
  FileDown,
  HardHat,
  AlertCircle,
  Activity,
  ShieldCheck,
} from 'lucide-react';
import { generatePDFReport, generateExcelReport } from '../../utils/exportEngine';
import {
  generateContractDraftPDF,
  generateSPMKPDF,
  generateSPLPDF,
  generateLegalBundlePDF,
} from '../../utils/legalPdfExporter';
import {
  generateHSEPDF,
  generateRFINCRPDF,
  generateEVMPDF,
  generateExecutiveBoardPackPDF,
  generatePTWOfficialPDF,
  computeEVMMetrics,
} from '../../utils/operationsPdfExporter';
import { createDefaultLegalDocuments } from '../contracts/ContractLegalHub';
import { showToast } from '../common/AppDialogHost';
import {
  formatIDR,
  calculatePhysicalProgress,
  calculateTargetProgress,
  calculateDeviation,
  generateSCurveData,
} from '../../utils/calculations';
import { PDFCustomizationModal } from './PDFCustomizationModal';

interface ReportCenterProps {
  project: ProjectInfo;
  workItems: WorkItem[];
  paymentTerms: PaymentTerm[];
  dailyLogs: DailyLog[];
  materials: MaterialItem[];
  photos?: PhotoItem[];
  legalDocuments?: LegalDocumentsBundle;
  hseData?: HSEDataBundle;
  rfiNcrTickets?: RFINCRTicket[];
  contractorTransactions?: ContractorTransaction[];
  onAddAuditLog?: (action: string, details: string) => void;
  onOpenContractsTab?: () => void;
  onNavigateTab?: (tab: 'hse' | 'rfi-ncr' | 'scurve') => void;
}

type ReportType =
  | 'Harian'
  | 'Mingguan'
  | 'Bulanan'
  | 'Progress'
  | 'Termin'
  | 'Material'
  | 'Keuangan'
  | 'RAB'
  | 'Kurva-S';

export const ReportCenter: React.FC<ReportCenterProps> = ({
  project,
  workItems,
  paymentTerms,
  dailyLogs,
  materials,
  photos = [],
  legalDocuments,
  hseData,
  rfiNcrTickets = [],
  contractorTransactions = [],
  onAddAuditLog,
  onOpenContractsTab,
  onNavigateTab,
}) => {
  const effectiveLegalDocs: LegalDocumentsBundle = legalDocuments || createDefaultLegalDocuments(project);
  const effectiveHSE: HSEDataBundle = hseData || { inspections: [], permits: [] };
  const [selectedReport, setSelectedReport] = useState<ReportType>('Progress');
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [selectedPtwId, setSelectedPtwId] = useState<string>('ALL');

  // Combined Executive Summary PDF options
  const [execOptions, setExecOptions] = useState({
    includeEVM: true,
    includeTermin: true,
    includeK3: true,
    includeRfiNcr: true,
    activeTicketsOnly: true,
    executiveNotes: '',
  });
  const evmPreview = computeEVMMetrics(project, workItems, contractorTransactions, paymentTerms);
  const activeRfiNcrCount = rfiNcrTickets.filter((t) => t.status !== 'Ditutup' && t.status !== 'Ditolak').length;
  const activePtwCount = effectiveHSE.permits.filter((p) => p.status === 'Aktif' || p.status === 'Disetujui MK').length;
  const hasAnyExecSection =
    execOptions.includeEVM || execOptions.includeTermin || execOptions.includeK3 || execOptions.includeRfiNcr;

  const handleExportCombinedExecutivePDF = () => {
    if (!hasAnyExecSection) {
      showToast('Pilih minimal satu modul untuk dimasukkan ke PDF ringkasan.', 'warning');
      return;
    }
    generateExecutiveBoardPackPDF(
      project,
      workItems,
      paymentTerms,
      contractorTransactions,
      effectiveLegalDocs,
      effectiveHSE,
      rfiNcrTickets,
      execOptions
    );
    const includedLabels = [
      execOptions.includeEVM ? 'EVM' : null,
      execOptions.includeTermin ? 'Termin' : null,
      execOptions.includeK3 ? 'K3/PTW' : null,
      execOptions.includeRfiNcr ? 'RFI/NCR' : null,
    ].filter(Boolean);
    onAddAuditLog?.(
      'Ekspor PDF Ringkasan Eksekutif Gabungan',
      `Mengunduh PDF gabungan (${includedLabels.join(', ')}) proyek ${project.name}.`
    );
    showToast(`PDF Ringkasan Eksekutif Gabungan (${includedLabels.join(', ')}) berhasil diekspor.`, 'success');
  };

  const reportTypes: { id: ReportType; label: string; desc: string }[] = [
    { id: 'Kurva-S', label: 'Analisis Kurva-S', desc: 'Evaluasi jadwal S-Curve rencana vs realisasi & Schedule Variance' },
    { id: 'Termin', label: 'Laporan Termin', desc: 'Breakdown tagihan termin 1-5 dan potongan retensi 5%' },
    { id: 'RAB', label: 'Dokumen RAB', desc: `Rencana Anggaran Biaya resmi ${OFFICIAL_RAB_DOCUMENT.sectors.length} sektor & ${OFFICIAL_RAB_DOCUMENT.detailItems.length} sub-item detail terverifikasi` },
    { id: 'Progress', label: 'Laporan Progress', desc: 'Time Schedule lengkap dengan bobot & persentase' },
    { id: 'Harian', label: 'Laporan Harian', desc: 'Rincian kegiatan, cuaca, dan tenaga kerja harian' },
    { id: 'Mingguan', label: 'Laporan Mingguan', desc: 'Rekapitulasi fisik dan deviasi mingguan' },
    { id: 'Bulanan', label: 'Laporan Bulanan', desc: 'Laporan eksekutif bulanan untuk Direktur/Owner' },
    { id: 'Material', label: 'Laporan Material', desc: 'Stok bahan konstruksi dan daftar pengiriman supplier' },
    { id: 'Keuangan', label: 'Laporan Keuangan', desc: 'Arus kas proyek, total retensi, dan sisa pembayaran' },
  ];

  const handleExportPDF = () => {
    generatePDFReport(selectedReport, project, workItems, paymentTerms, dailyLogs, materials, undefined, undefined, photos);
  };

  const handleExportExcel = () => {
    generateExcelReport(selectedReport, project, workItems, paymentTerms, dailyLogs, materials);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleGenerateCustomizedPDF = async (options: PDFCustomExportOptions) => {
    await generatePDFReport(
      options.reportType || selectedReport,
      project,
      workItems,
      paymentTerms,
      dailyLogs,
      materials,
      undefined,
      options,
      photos
    );
  };

  const realizedFisik = calculatePhysicalProgress(workItems);
  const targetFisik = calculateTargetProgress(workItems);
  const deviasi = calculateDeviation(realizedFisik, targetFisik);

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-orange-500/10 text-orange-500">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">Pusat Laporan &amp; Export Dokumen</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Generate otomatis Laporan PDF, Spreadsheet Excel, dan Cetak resmi atas nama Kontraktor Pelaksana:{' '}
            <strong className="text-slate-800 dark:text-slate-200 font-bold">{project.contractor || 'PT. BUMI KARYA SARANAMAS'}</strong> (Ditujukan kepada Pemberi Tugas / Owner: {project.owner || 'PT. FORESYNDO GLOBAL INDONESIA'})
          </p>
        </div>

        {/* Global Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsCustomModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-700 hover:to-orange-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-orange-600/20 transition-all cursor-pointer"
          >
            <Sliders className="w-4 h-4" /> Kustomisasi PDF
          </button>
          <button
            onClick={handleExportPDF}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
          >
            <FileText className="w-4 h-4 text-red-400" /> Export Cepat
          </button>
          <button
            onClick={handleExportExcel}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-emerald-600/20 transition-all cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export Excel
          </button>
          <button
            onClick={handlePrint}
            className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-500" /> Cetak
          </button>
        </div>
      </div>

      {/* Contractor Official Issuer Identity Card */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white border border-slate-700 shadow-md flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-orange-500/20 border border-orange-500/30 text-orange-400 flex items-center justify-center shrink-0">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-orange-500/25 text-orange-300 border border-orange-500/40">
                KONTRAKTOR PELAKSANA (PENERBIT RESMI LAPORAN)
              </span>
              <span className="text-[11px] font-mono text-slate-300">
                NIB: {project.contractorProfile?.nib || '-'} &bull; NPWP: {project.contractorProfile?.npwp || '-'}
              </span>
            </div>
            <h3 className="text-sm font-black text-white mt-1">
              {project.contractor || 'PT. BUMI KARYA SARANAMAS'}
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              {project.contractorProfile?.address || 'Jl. Setu KM 2 Dusun Pasirangin RT. 001 RW 003, Pasir Angin, Cileungsi, Bogor'} &bull; Direktur: {project.contractorProfile?.management?.director || 'Ir. SUHADI'} &bull; Site Manager: {project.siteManager || 'EKO YULIANTO'}
            </p>
          </div>
        </div>

        <div className="text-left lg:text-right shrink-0 border-t lg:border-t-0 border-slate-700/80 pt-2 lg:pt-0">
          <span className="text-[10px] text-slate-400 block uppercase font-bold">Pemberi Tugas (Owner Proyek):</span>
          <span className="text-xs font-bold text-orange-400">{project.owner || 'PT. FORESYNDO GLOBAL INDONESIA'}</span>
          <span className="text-[11px] text-slate-300 block">Direktur Utama: {project.director || 'HASANUDIN'}</span>
        </div>
      </div>

      {/* Customization Callout Banner */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-orange-500/10 via-amber-500/10 to-red-500/10 border border-orange-300/40 dark:border-orange-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-orange-500 text-white shrink-0 shadow-md shadow-orange-500/30">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">
              Opsi Kustomisasi Laporan PDF Tersedia
            </h4>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Pilih rentang tanggal spesifik (harian/mingguan/bulanan) dan sertakan ringkasan album foto dokumentasi site per kategori pekerjaan (Pondasi, Struktur, MEP, dll.).
            </p>
          </div>
        </div>
        <button
          onClick={() => setIsCustomModalOpen(true)}
          className="px-3.5 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-orange-500/20 shrink-0 transition-all cursor-pointer"
        >
          <Sliders className="w-3.5 h-3.5" /> Buka Pengaturan Export
        </button>
      </div>

      {/* Selector Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {reportTypes.map((rt) => {
          const isSelected = selectedReport === rt.id;

          return (
            <div
              key={rt.id}
              onClick={() => setSelectedReport(rt.id)}
              className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                isSelected
                  ? 'bg-gradient-to-br from-orange-500 to-amber-600 text-white border-orange-500 shadow-lg shadow-orange-500/20 scale-102'
                  : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className={`text-xs font-black uppercase tracking-wider ${isSelected ? 'text-white' : 'text-orange-500'}`}>
                  {rt.id}
                </span>
                {isSelected && <CheckCircle2 className="w-4 h-4 text-white" />}
              </div>
              <h3 className="font-bold text-sm">{rt.label}</h3>
              <p className={`text-[11px] mt-1 line-clamp-2 ${isSelected ? 'text-orange-100' : 'text-slate-400'}`}>
                {rt.desc}
              </p>
            </div>
          );
        })}
      </div>

      {/* Dokumen Legalitas Proyek (SPK, SPMK, SPL & Addendum) Integration */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <FileSignature className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Bundel Dokumen Legalitas Proyek (SPK, SPMK, SPL &amp; Addendum)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Ekspor langsung dokumen legal bertanda tangan QR Code dari menu Kontrak, termasuk {(effectiveLegalDocs.addendums || []).length} Addendum / CCO tercatat.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenContractsTab && (
              <button
                type="button"
                onClick={onOpenContractsTab}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Kelola Kontrak →
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                generateLegalBundlePDF(project, paymentTerms, effectiveLegalDocs);
                onAddAuditLog?.('Ekspor Bundel Legal (Pusat Laporan)', `Mengunduh Bundel Lengkap SPK, SPMK, SPL & Addendum proyek ${project.name}.`);
                showToast('Bundel PDF Legal Lengkap berhasil diekspor.', 'success');
              }}
              className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" /> Bundel Lengkap PDF
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <button
            type="button"
            onClick={() => {
              generateContractDraftPDF(project, paymentTerms, effectiveLegalDocs.contractDraft, effectiveLegalDocs.spmk.durationDays);
              onAddAuditLog?.('Ekspor PDF Draft Kontrak', `Mengunduh Draft Kontrak ${effectiveLegalDocs.contractDraft.documentNumber} dari Pusat Laporan.`);
              showToast('PDF Draft Kontrak (SPK) berhasil diekspor.', 'success');
            }}
            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-sky-50 dark:hover:bg-sky-500/10 border border-slate-200 dark:border-slate-700 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <FileSignature className="w-4 h-4 text-sky-500 shrink-0" />
              <div className="min-w-0">
                <p className="font-bold text-slate-900 dark:text-white truncate">Draft Kontrak (SPK)</p>
                <p className="text-[10px] text-slate-500 truncate">{effectiveLegalDocs.contractDraft.status}</p>
              </div>
            </div>
            <Download className="w-3.5 h-3.5 text-rose-500 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => {
              generateSPMKPDF(project, effectiveLegalDocs.spmk, effectiveLegalDocs.contractDraft.signedCity);
              onAddAuditLog?.('Ekspor PDF SPMK', `Mengunduh SPMK ${effectiveLegalDocs.spmk.letterNumber} dari Pusat Laporan.`);
              showToast('PDF SPMK berhasil diekspor.', 'success');
            }}
            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-amber-50 dark:hover:bg-amber-500/10 border border-slate-200 dark:border-slate-700 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ScrollText className="w-4 h-4 text-amber-500 shrink-0" />
              <div className="min-w-0">
                <p className="font-bold text-slate-900 dark:text-white truncate">SPMK</p>
                <p className="text-[10px] text-slate-500 truncate">{effectiveLegalDocs.spmk.status}</p>
              </div>
            </div>
            <Download className="w-3.5 h-3.5 text-rose-500 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => {
              generateSPLPDF(project, effectiveLegalDocs.spl, effectiveLegalDocs.contractDraft.signedCity);
              onAddAuditLog?.('Ekspor PDF SPL', `Mengunduh SPL ${effectiveLegalDocs.spl.letterNumber} dari Pusat Laporan.`);
              showToast('PDF SPL berhasil diekspor.', 'success');
            }}
            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 border border-slate-200 dark:border-slate-700 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <MapPin className="w-4 h-4 text-emerald-500 shrink-0" />
              <div className="min-w-0">
                <p className="font-bold text-slate-900 dark:text-white truncate">SPL</p>
                <p className="text-[10px] text-slate-500 truncate">{effectiveLegalDocs.spl.status}</p>
              </div>
            </div>
            <Download className="w-3.5 h-3.5 text-rose-500 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => {
              generateLegalBundlePDF(project, paymentTerms, effectiveLegalDocs);
              onAddAuditLog?.('Ekspor PDF Rekap Addendum', `Mengunduh bundel lengkap termasuk ${(effectiveLegalDocs.addendums || []).length} Addendum/CCO.`);
              showToast('Bundel PDF termasuk Addendum & CCO berhasil diekspor.', 'success');
            }}
            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-violet-50 dark:hover:bg-violet-500/10 border border-slate-200 dark:border-slate-700 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <FileDiff className="w-4 h-4 text-violet-500 shrink-0" />
              <div className="min-w-0">
                <p className="font-bold text-slate-900 dark:text-white truncate">Addendum &amp; CCO</p>
                <p className="text-[10px] text-slate-500 truncate">{(effectiveLegalDocs.addendums || []).length} dokumen</p>
              </div>
            </div>
            <Download className="w-3.5 h-3.5 text-rose-500 shrink-0" />
          </button>
        </div>
      </div>

      {/* Ringkasan Eksekutif Gabungan PDF (K3, RFI/NCR, EVM & Termin) */}
      <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-slate-900 via-sky-950 to-slate-900 text-white border border-sky-800/50 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-300 text-[10px] font-bold uppercase tracking-wider">
              <Sparkles className="w-3 h-3" /> Paket Laporan Rapat Direksi &amp; Owner
            </div>
            <h3 className="text-base font-black text-white">
              Ekspor PDF Ringkasan Eksekutif Gabungan (K3, RFI/NCR &amp; EVM)
            </h3>
            <p className="text-xs text-slate-300">
              Pilih modul yang ingin digabungkan ke dalam satu dokumen PDF profesional siap cetak untuk rapat koordinasi proyek.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCombinedExecutivePDF}
            disabled={!hasAnyExecSection}
            className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 text-xs font-black flex items-center justify-center gap-2 shadow-lg shadow-sky-500/25 cursor-pointer transition-all shrink-0"
          >
            <FileDown className="w-4 h-4" />
            <span>Ekspor PDF Gabungan</span>
          </button>
        </div>

        {/* Selectable Module Checkboxes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          {[
            {
              key: 'includeEVM' as const,
              title: 'EVM & Komposisi Biaya',
              meta: `SPI ${evmPreview.spi.toFixed(2)} • CPI ${evmPreview.cpi.toFixed(2)}`,
              activeCls: 'bg-emerald-500/20 border-emerald-400/50 text-white',
            },
            {
              key: 'includeK3' as const,
              title: 'K3 / SMKK & PTW',
              meta: `${effectiveHSE.inspections.length} inspeksi • ${activePtwCount} PTW aktif`,
              activeCls: 'bg-amber-500/20 border-amber-400/50 text-white',
            },
            {
              key: 'includeRfiNcr' as const,
              title: 'RFI & NCR (Mutu)',
              meta: `${activeRfiNcrCount} aktif dari ${rfiNcrTickets.length} tiket`,
              activeCls: 'bg-indigo-500/20 border-indigo-400/50 text-white',
            },
            {
              key: 'includeTermin' as const,
              title: 'Termin & Addendum',
              meta: `${paymentTerms.length} tahap termin`,
              activeCls: 'bg-sky-500/20 border-sky-400/50 text-white',
            },
          ].map((opt) => {
            const checked = execOptions[opt.key];
            return (
              <label
                key={opt.key}
                className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all select-none ${
                  checked
                    ? opt.activeCls
                    : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:border-slate-500'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => setExecOptions((prev) => ({ ...prev, [opt.key]: e.target.checked }))}
                  className="mt-0.5 accent-sky-400 w-3.5 h-3.5 cursor-pointer shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-bold leading-tight">{opt.title}</p>
                  <p className="text-[10px] opacity-80 mt-0.5 truncate">{opt.meta}</p>
                </div>
              </label>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
          <input
            type="text"
            value={execOptions.executiveNotes}
            onChange={(e) => setExecOptions((prev) => ({ ...prev, executiveNotes: e.target.value }))}
            placeholder="Catatan pengantar eksekutif (opsional, akan ditampilkan di bagian atas PDF)..."
            className="flex-1 px-3 py-2 rounded-xl bg-slate-800/80 border border-slate-700 text-xs text-white placeholder-slate-400 outline-none focus:border-sky-400"
          />
          {execOptions.includeRfiNcr && (
            <label className="inline-flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer shrink-0 select-none">
              <input
                type="checkbox"
                checked={execOptions.activeTicketsOnly}
                onChange={(e) => setExecOptions((prev) => ({ ...prev, activeTicketsOnly: e.target.checked }))}
                className="accent-sky-400 w-3.5 h-3.5 cursor-pointer"
              />
              Hanya tiket RFI/NCR aktif
            </label>
          )}
        </div>
      </div>

      {/* Laporan Operasional Baru: K3/SMKK, RFI/NCR & EVM */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg space-y-4">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            Laporan Operasional Satuan: K3 / SMKK, RFI &amp; NCR, serta Analisis EVM
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Ekspor PDF resmi per modul secara terpisah jika hanya membutuhkan salah satu laporan.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-amber-500/5 border border-amber-500/25 flex flex-col justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <HardHat className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-900 dark:text-white">K3 / SMKK &amp; PTW</p>
                <p className="text-[10px] text-slate-500">
                  {effectiveHSE.inspections.length} log inspeksi • {effectiveHSE.permits.length} izin PTW
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('hse')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Buka
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  generateHSEPDF(project, effectiveHSE);
                  onAddAuditLog?.('Ekspor PDF K3 / SMKK (Pusat Laporan)', `Mengunduh laporan K3 & PTW proyek ${project.name}.`);
                  showToast('PDF Laporan K3 / SMKK & PTW berhasil diekspor.', 'success');
                }}
                className="flex-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" /> Ekspor PDF
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-orange-500/5 border border-orange-500/30 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white">Surat Izin Kerja (PTW)</p>
                  <p className="text-[10px] text-slate-500">
                    {effectiveHSE.permits.length > 0
                      ? `${effectiveHSE.permits.length} izin resmi siap cetak`
                      : 'Template formulir resmi siap cetak'}
                  </p>
                </div>
              </div>
              {effectiveHSE.permits.length > 0 && (
                <select
                  value={selectedPtwId}
                  onChange={(e) => setSelectedPtwId(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-orange-300/70 dark:border-slate-700 text-[10px] font-semibold text-slate-800 dark:text-slate-100 outline-none focus:border-orange-500"
                >
                  <option value="ALL">Semua PTW ({effectiveHSE.permits.length} Bundel Resmi)</option>
                  {effectiveHSE.permits.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.number} — {p.workType} ({p.status})
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="flex items-center gap-2">
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('hse')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Buka
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  generatePTWOfficialPDF(project, effectiveHSE.permits, selectedPtwId);
                  const chosen =
                    selectedPtwId !== 'ALL'
                      ? effectiveHSE.permits.find((p) => p.id === selectedPtwId)
                      : undefined;
                  onAddAuditLog?.(
                    'Ekspor PDF Resmi PTW (Pusat Laporan)',
                    chosen
                      ? `Mengunduh Surat Izin Kerja resmi ${chosen.number} (${chosen.workType}).`
                      : effectiveHSE.permits.length > 0
                      ? `Mengunduh bundel resmi ${effectiveHSE.permits.length} Surat Izin Kerja (PTW).`
                      : `Mengunduh template resmi formulir Surat Izin Kerja (PTW).`
                  );
                  showToast(
                    chosen
                      ? `PDF resmi ${chosen.number} berhasil diekspor.`
                      : effectiveHSE.permits.length > 0
                      ? `Bundel resmi ${effectiveHSE.permits.length} PTW berhasil diekspor.`
                      : 'Template formulir resmi PTW berhasil diekspor.',
                    'success'
                  );
                }}
                className="flex-1 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" /> PDF Resmi PTW
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-indigo-500/5 border border-indigo-500/25 flex flex-col justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-900 dark:text-white">Rekap RFI &amp; NCR</p>
                <p className="text-[10px] text-slate-500">
                  {rfiNcrTickets.length} tiket tercatat • {rfiNcrTickets.filter((t) => t.status !== 'Ditutup' && t.status !== 'Ditolak').length} terbuka
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('rfi-ncr')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Buka
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  generateRFINCRPDF(project, rfiNcrTickets);
                  onAddAuditLog?.('Ekspor PDF RFI & NCR (Pusat Laporan)', `Mengunduh rekap RFI & NCR proyek ${project.name}.`);
                  showToast('PDF Rekap RFI & NCR berhasil diekspor.', 'success');
                }}
                className="flex-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" /> Ekspor PDF
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-500/5 border border-emerald-500/25 flex flex-col justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Activity className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-900 dark:text-white">Analisis EVM (Biaya)</p>
                <p className="text-[10px] text-slate-500">
                  PV, EV, AC, SPI, CPI, EAC &amp; VAC
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('scurve')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Buka
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  generateEVMPDF(project, workItems, contractorTransactions, paymentTerms);
                  onAddAuditLog?.('Ekspor PDF EVM (Pusat Laporan)', `Mengunduh analisis EVM proyek ${project.name}.`);
                  showToast('PDF Analisis EVM berhasil diekspor.', 'success');
                }}
                className="flex-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" /> Ekspor PDF
              </button>
            </div>
          </div>
        </div>
      </div>


      {/* Live Report Preview Box (Paper Replica with Letterhead) */}
      <div className="p-8 bg-white text-slate-900 rounded-3xl shadow-2xl border border-slate-200 max-w-4xl mx-auto space-y-6 printable-area">
        {/* Letterhead Kop Surat */}
        <div className="border-b-4 border-slate-900 pb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/assets/logo.png"
              alt="Logo Kontraktor"
              className="w-12 h-12 object-contain shrink-0"
              referrerPolicy="no-referrer"
            />
            <div>
              <h1 className="text-xl font-black text-slate-900 tracking-tight">
                {project.contractor || 'PT. BUMI KARYA SARANAMAS'}
              </h1>
              <p className="text-xs text-slate-700 font-semibold">
                Kontraktor Pelaksana Konstruksi Gedung &bull; {project.contractorProfile?.classification || 'Kualifikasi Menengah (M1)'}
              </p>
              <p className="text-[10px] text-slate-500">
                {project.contractorProfile?.address || 'Jl. Setu KM 2 Dusun Pasirangin RT. 001 RW 003, Pasir Angin, Cileungsi, Bogor'} &bull; Telp/WA: {project.contractorProfile?.whatsapp || '-'}
              </p>
              <p className="text-[10px] text-slate-500">
                NIB: {project.contractorProfile?.nib || '-'} &bull; NPWP: {project.contractorProfile?.npwp || '-'} &bull; IUJK: {project.contractorProfile?.iujkNumber || '-'}
              </p>
            </div>
          </div>
          <div className="text-right text-xs">
            <span className="font-bold block uppercase text-orange-600">LAPORAN RESMI KONTRAKTOR</span>
            <span className="text-[11px] text-slate-500 font-mono">No. Dok: 048/LOK-BKS/XII/2026</span>
            <span className="text-[10px] text-slate-500 block mt-1">
              Ditujukan Kepada: <strong>{project.owner || 'PT. FORESYNDO GLOBAL INDONESIA'}</strong>
            </span>
          </div>
        </div>

        {/* Project Info Table */}
        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <span className="text-slate-500 block">Nama Proyek:</span>
            <strong className="text-slate-900">{project.name}</strong>
          </div>
          <div>
            <span className="text-slate-500 block">Kontraktor Pelaksana:</span>
            <strong className="text-orange-600 font-black">{project.contractor || 'PT. BUMI KARYA SARANAMAS'}</strong>
          </div>
          <div>
            <span className="text-slate-500 block">Pemilik (Owner):</span>
            <strong className="text-slate-900">{project.owner || 'PT. FORESYNDO GLOBAL INDONESIA'}</strong>
          </div>
          <div>
            <span className="text-slate-500 block">Konsultan Pengawas (MK):</span>
            <strong className="text-slate-900">{project.consultantMK || 'SAEPUL ANWAR'}</strong>
          </div>
          <div>
            <span className="text-slate-500 block">Nomor Kontrak:</span>
            <strong className="text-slate-900">{project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}</strong>
          </div>
          <div>
            <span className="text-slate-500 block">Nilai Kontrak:</span>
            <strong className="text-slate-900">{formatIDR(project.contractValue)}</strong>
          </div>
          <div>
            <span className="text-slate-500 block">Progress Fisik:</span>
            <strong className="text-emerald-600 font-bold">{realizedFisik}%</strong>
          </div>
          <div>
            <span className="text-slate-500 block">Target / Deviasi:</span>
            <strong className={deviasi < -5 ? 'text-red-600 font-black' : 'text-slate-900'}>
              {targetFisik}% ({deviasi > 0 ? `+${deviasi}%` : `${deviasi}%`})
            </strong>
          </div>
        </div>

        {/* Dynamic Table Preview */}
        <div>
          <h3 className="text-sm font-bold text-slate-900 mb-3 uppercase tracking-wider">
            PREVIEW: LAPORAN {selectedReport.toUpperCase()} MONITORING PROYEK
          </h3>

          <table className="w-full text-left text-xs border border-slate-300">
            <thead>
              <tr className="bg-slate-900 text-white font-bold text-[10px]">
                <th className="p-2.5">Item / Uraian</th>
                <th className="p-2.5 text-center">Status / Tgl</th>
                <th className="p-2.5 text-right">Nilai / Bobot / Vol</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {selectedReport === 'Kurva-S' &&
                generateSCurveData(workItems)
                  .filter((_, idx) => idx % 4 === 0 || idx === 28)
                  .map((pt) => (
                    <tr key={pt.weekLabel}>
                      <td className="p-2.5 font-semibold">{pt.weekLabel} ({pt.date})</td>
                      <td className="p-2.5 text-center">
                        {pt.deviationPercent !== undefined
                          ? pt.deviationPercent < 0
                            ? `Deviasi ${pt.deviationPercent}%`
                            : 'On Schedule'
                          : 'Rencana'}
                      </td>
                      <td className="p-2.5 text-right font-bold text-orange-600">
                        Target: {pt.targetCumulativePercent}% | Real: {pt.realizedCumulativePercent !== undefined ? `${pt.realizedCumulativePercent}%` : '-'}
                      </td>
                    </tr>
                  ))}

              {selectedReport === 'Progress' &&
                workItems.slice(0, 7).map((wi) => (
                  <tr key={wi.id}>
                    <td className="p-2.5 font-semibold">{wi.name}</td>
                    <td className="p-2.5 text-center">{wi.status}</td>
                    <td className="p-2.5 text-right font-bold text-orange-600">{wi.realizedProgressPercent}%</td>
                  </tr>
                ))}

              {selectedReport === 'Termin' &&
                paymentTerms.map((t) => (
                  <tr key={t.termNumber}>
                    <td className="p-2.5 font-semibold">{t.title}</td>
                    <td className="p-2.5 text-center">{t.status}</td>
                    <td className="p-2.5 text-right font-bold text-emerald-600">{formatIDR(t.netPayableValue)}</td>
                  </tr>
                ))}

              {selectedReport === 'RAB' &&
                OFFICIAL_RAB_DOCUMENT.sectors.map((s) => (
                  <tr key={s.sectorNumber}>
                    <td className="p-2.5 font-semibold">{s.codePrefix ? `${s.codePrefix}. ` : `Sektor ${s.sectorNumber}: `}{s.name}</td>
                    <td className="p-2.5 text-center">{s.percentage.toFixed(2)}%</td>
                    <td className="p-2.5 text-right font-bold text-orange-600">{formatIDR(s.budget)}</td>
                  </tr>
                ))}

              {(selectedReport === 'Harian' || selectedReport === 'Mingguan' || selectedReport === 'Bulanan') &&
                dailyLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="p-2.5 font-semibold">{log.activitySummary}</td>
                    <td className="p-2.5 text-center">{log.date}</td>
                    <td className="p-2.5 text-right font-bold">{log.volumeDone}</td>
                  </tr>
                ))}

              {selectedReport === 'Material' &&
                materials.map((m) => (
                  <tr key={m.id}>
                    <td className="p-2.5 font-semibold">{m.name}</td>
                    <td className="p-2.5 text-center">{m.supplier}</td>
                    <td className="p-2.5 text-right font-bold">
                      {m.stockRemaining} {m.unit} Sisa
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {/* Signatures Block - Tripartite QR Barcode (Kontraktor, Pengawas MK, Owner) */}
        <div className="pt-8 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs text-slate-900">
          <div className="text-center flex flex-col items-center">
            <p className="font-bold">Dibuat Oleh,</p>
            <p className="text-slate-600 font-semibold">Kontraktor Pelaksana</p>
            <p className="text-[10px] text-slate-500 font-medium mb-2">{project.contractor || 'PT. BUMI KARYA SARANAMAS'}</p>
            <QRSignature
              role="Kontraktor Pelaksana"
              name={project.siteManager || 'EKO YULIANTO'}
              docRef={project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}
              size={60}
            />
            <p className="font-bold mt-2">( {project.siteManager || 'EKO YULIANTO'} )</p>
            <p className="text-[10px] text-slate-500 font-normal">Site Manager Pelaksana</p>
          </div>

          <div className="text-center flex flex-col items-center">
            <p className="font-bold">Diperiksa Oleh,</p>
            <p className="text-slate-600 font-semibold">Konsultan Pengawas (MK)</p>
            <p className="text-[10px] text-slate-500 font-medium mb-2">PT. BENNATIN SURYA CIPTA</p>
            <QRSignature
              role="Konsultan MK"
              name={project.consultantMK || 'SAEPUL ANWAR'}
              docRef={project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}
              size={60}
            />
            <p className="font-bold mt-2">( {project.consultantMK || 'SAEPUL ANWAR'} )</p>
            <p className="text-[10px] text-slate-500 font-normal">Kuasa Direktur MK</p>
          </div>

          <div className="text-center flex flex-col items-center">
            <p className="font-bold">Disetujui Oleh,</p>
            <p className="text-slate-600 font-semibold">Pemberi Tugas (Owner)</p>
            <p className="text-[10px] text-slate-500 font-medium mb-2">{project.owner || 'PT. FORESYNDO GLOBAL INDONESIA'}</p>
            <QRSignature
              role="Owner"
              name={project.director || 'HASANUDIN'}
              docRef={project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}
              size={60}
            />
            <p className="font-bold mt-2">( {project.director || 'HASANUDIN'} )</p>
            <p className="text-[10px] text-slate-500 font-normal">Direktur Utama</p>
          </div>
        </div>
      </div>

      {/* PDF Customization Modal */}
      <PDFCustomizationModal
        isOpen={isCustomModalOpen}
        onClose={() => setIsCustomModalOpen(false)}
        reportType={selectedReport}
        project={project}
        workItems={workItems}
        paymentTerms={paymentTerms}
        dailyLogs={dailyLogs}
        materials={materials}
        photos={photos}
        onGenerate={handleGenerateCustomizedPDF}
      />
    </div>
  );
};
