import React, { useState } from 'react';
import {
  ProjectInfo,
  WorkItem,
  PaymentTerm,
  DailyLog,
  MaterialItem,
  PhotoItem,
  PDFCustomExportOptions,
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
} from 'lucide-react';
import { generatePDFReport, generateExcelReport } from '../../utils/exportEngine';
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
}) => {
  const [selectedReport, setSelectedReport] = useState<ReportType>('Progress');
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);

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
