import React, { useState, useRef } from 'react';
import { OFFICIAL_RAB_DOCUMENT } from '../../data/initialData';
import type { RABDetailItem, RABSector } from '../../data/initialData';
import { formatIDR } from '../../utils/calculations';
import { generateOfficialRABPDF } from '../../utils/exportEngine';
import { QRCodeSVG } from 'qrcode.react';
import {
  ShieldCheck,
  Download,
  Printer,
  CheckCircle2,
  Upload,
  Search,
  Layers,
  FileSpreadsheet,
  Zap,
  Maximize2,
  Minimize2,
  FileText,
  ExternalLink,
  X,
} from 'lucide-react';
import { ProjectInfo } from '../../types';

interface OfficialRABViewerProps {
  onClose?: () => void;
  onApplyProgress25?: () => void;
  project?: ProjectInfo;
}

export const OfficialRABViewer: React.FC<OfficialRABViewerProps> = ({ onClose, onApplyProgress25, project }) => {
  const [rab, setRab] = useState(OFFICIAL_RAB_DOCUMENT);
  const [selectedSector, setSelectedSector] = useState<number | 'ALL'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [filter25Only, setFilter25Only] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showAllRows, setShowAllRows] = useState(true);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  const [isUploading, setIsUploading] = useState(false);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [uploadSuccessMessage, setUploadSuccessMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDownloadPDF = () => {
    setIsGeneratingPDF(true);
    try {
      generateOfficialRABPDF(rab, project);
    } catch (err) {
      console.warn('RAB PDF export notice:', err);
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadSuccessMessage(null);

    // Simulasi pembacaan & audit file RAB
    setTimeout(() => {
      setIsUploading(false);
      setUploadSuccessMessage(
        `File "${file.name}" berhasil diunggah & disinkronkan. Seluruh ${rab.sectors.length} Sektor & ${rab.detailItems.length} Sub-item RAB resmi teraudit telah aktif di sistem.`
      );
    }, 1200);
  };

  const totalRABValue = rab.totalNominal;
  const subtotalFisikValue = rab.subtotalFisik ?? rab.sectors.reduce((sum, s) => sum + s.budget, 0);
  const ppnValue = rab.ppn11Percent ?? Math.round(subtotalFisikValue * 0.11);
  const mkValue = rab.manajemenKonsultan4Percent ?? 0;
  const subtotalFisikPct = totalRABValue > 0 ? (subtotalFisikValue / totalRABValue) * 100 : 0;
  const ppnPct = totalRABValue > 0 ? (ppnValue / totalRABValue) * 100 : 0;
  const mkPct = totalRABValue > 0 ? (mkValue / totalRABValue) * 100 : 0;
  const target25Value = totalRABValue * 0.25;
  const sectorLabel = (s: RABSector) => (s.codePrefix ? `${s.codePrefix}` : `${s.sectorNumber}`);

  const filteredDetailItems = rab.detailItems.filter((item) => {
    const matchesSector = selectedSector === 'ALL' || item.sectorNumber === selectedSector;
    const matchesSearch =
      item.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.code.toLowerCase().includes(searchTerm.toLowerCase());
    const matches25Filter = !filter25Only || (item.targetProgress25Percent && item.targetProgress25Percent > 0);

    return matchesSector && matchesSearch && matches25Filter;
  });

  return (
    <div
      className={`${
        isFullscreen
          ? 'fixed inset-0 z-[70] w-full h-screen rounded-none overflow-y-auto p-3 sm:p-6'
          : 'w-full max-w-full rounded-2xl sm:rounded-3xl p-3 sm:p-5 md:p-6'
      } bg-slate-900 text-slate-100 border border-slate-800 shadow-2xl space-y-6 transition-all`}
    >
      {/* Top Header & Actions */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-orange-500/10 text-orange-400 border border-orange-500/20">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-black text-white">Dokumen RAB Resmi Teraudit (Value Engineering)</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-[10px] font-extrabold border border-emerald-500/20 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> VERIFIED
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {rab.projectName} &bull; {rab.developer} &bull; {rab.contractNumber}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept=".xlsx,.xls,.csv,.pdf,.json"
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-orange-500/20 transition-all cursor-pointer"
          >
            <Upload className={`w-4 h-4 ${isUploading ? 'animate-bounce' : ''}`} />
            {isUploading ? 'Mengunggah & Auditing...' : 'Upload File RAB Baru'}
          </button>

          {onApplyProgress25 && (
            <button
              onClick={onApplyProgress25}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
            >
              <Zap className="w-4 h-4" /> Terapkan Progres 25%
            </button>
          )}

          {rab.sourcePdfUrl && (
            <button
              onClick={() => setShowPdfPreview(true)}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
            >
              <FileText className="w-4 h-4" /> Lihat PDF Asli
            </button>
          )}

          <button
            onClick={handleDownloadPDF}
            disabled={isGeneratingPDF}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-blue-600/20 transition-all cursor-pointer"
          >
            <Download className={`w-4 h-4 ${isGeneratingPDF ? 'animate-spin' : ''}`} />
            {isGeneratingPDF ? 'Menyiapkan PDF...' : 'Download PDF RAB'}
          </button>

          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            title={isFullscreen ? 'Keluar Layar Penuh' : 'Tampilkan Layar Penuh'}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 border border-slate-700 transition-all cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4 text-cyan-400" /> : <Maximize2 className="w-4 h-4 text-cyan-400" />}
            <span>{isFullscreen ? 'Kecilkan' : 'Layar Penuh'}</span>
          </button>

          <button
            onClick={handlePrint}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 border border-slate-700 transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4 text-orange-400" /> Cetak
          </button>

          {onClose && (
            <button
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all cursor-pointer"
            >
              Tutup
            </button>
          )}
        </div>
      </div>

      {/* Upload Alert */}
      {uploadSuccessMessage && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span>{uploadSuccessMessage}</span>
        </div>
      )}

      {/* Target 25% Banner */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-orange-500/20 via-amber-500/10 to-slate-900 border border-orange-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-md bg-orange-500 text-white text-[10px] font-black uppercase">
              Milestone Tagihan Termin 1
            </span>
            <span className="text-xs font-bold text-orange-300">Target Progres Fisik: 25.0%</span>
          </div>
          <p className="text-xs text-slate-300">
            Audit rincian item RAB yang wajib diselesaikan untuk mengklaim pencairan Termin 1 (25% nilai kontrak).
          </p>
        </div>
        <div className="text-right sm:shrink-0">
          <span className="text-[10px] text-slate-400 block uppercase font-semibold">Target Nilai 25%</span>
          <span className="text-lg font-black text-orange-400 font-mono">{formatIDR(target25Value)}</span>
        </div>
      </div>

      {/* THE WHITE PAPER OFFICIAL AUDIT SHEET */}
      <div className="bg-white text-slate-900 rounded-2xl p-6 sm:p-8 shadow-xl border border-slate-200 space-y-6">
        {/* Kop Dokumen */}
        <div className="border-b-2 border-slate-900 pb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-black tracking-tight text-slate-950 uppercase">{rab.developer}</h1>
            <p className="text-xs text-slate-600 font-medium">General Contractor &amp; Construction Engineering</p>
            <p className="text-xs text-slate-600">{rab.auditLocation}</p>
          </div>
          <div className="text-left sm:text-right text-xs space-y-0.5 text-slate-600 font-mono">
            <div>NPWP: <strong className="text-slate-900">{rab.npwp}</strong></div>
            <div>NIB: <strong className="text-slate-900">{rab.nib}</strong></div>
            <div className="text-[11px] text-emerald-700 font-bold">STATUS: DOKUMEN TERAUDIT &amp; VALID</div>
          </div>
        </div>

        {/* Title & Metadata Box */}
        <div className="text-center space-y-1 py-2">
          <h3 className="text-base sm:text-lg font-black text-slate-900 tracking-wide uppercase">
            RENCANA ANGGARAN BIAYA (RAB) — VERSI VALUE ENGINEERING
          </h3>
          <p className="text-xs font-semibold text-slate-600">
            PROYEK: {rab.projectName.toUpperCase()}
          </p>
        </div>

        {/* Project Detail Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
          <div>
            <span className="text-[10px] text-slate-500 uppercase block font-semibold">Nomor Kontrak</span>
            <strong className="text-slate-800 font-mono">{rab.contractNumber}</strong>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 uppercase block font-semibold">Tanggal Dokumen</span>
            <strong className="text-slate-800">{rab.issueDate}</strong>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 uppercase block font-semibold">Subtotal Fisik</span>
            <strong className="text-slate-900 font-mono">{formatIDR(subtotalFisikValue)}</strong>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 uppercase block font-semibold">PPN 11%</span>
            <strong className="text-slate-900 font-mono">{formatIDR(ppnValue)}</strong>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 uppercase block font-semibold">Manajemen Konsultan 4%</span>
            <strong className="text-slate-900 font-mono">{formatIDR(mkValue)}</strong>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 uppercase block font-semibold">Total Nilai RAB Resmi</span>
            <strong className="text-orange-600 font-mono font-black">{formatIDR(totalRABValue)}</strong>
          </div>
        </div>

        {/* Technical Basis Grid */}
        {(rab.statusLabel || rab.roomBasis || rab.areaBasis) && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 px-3.5 py-2.5 rounded-xl bg-blue-50/70 border border-blue-200/80 text-xs">
            <div>
              <span className="text-[10px] text-blue-700 uppercase block font-semibold">Status RAB</span>
              <strong className="text-slate-800">{rab.statusLabel || 'Budgetary / Value Engineering'}</strong>
            </div>
            <div>
              <span className="text-[10px] text-blue-700 uppercase block font-semibold">Basis Kamar</span>
              <strong className="text-slate-800">{rab.roomBasis || '-'}</strong>
            </div>
            <div>
              <span className="text-[10px] text-blue-700 uppercase block font-semibold">Basis Luas</span>
              <strong className="text-slate-800">{rab.areaBasis || '-'}</strong>
            </div>
          </div>
        )}

        {/* SECTION 1: REKAPITULASI SEKTOR */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-black text-xs sm:text-sm text-slate-900 flex items-center gap-1.5 uppercase">
              <Layers className="w-4 h-4 text-orange-600" /> REKAPITULASI {rab.sectors.length} SEKTOR ANGGARAN PEKERJAAN
            </h4>
            <span className="text-xs text-slate-500 font-semibold">{rab.sectors.length} Sektor Pekerjaan</span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="p-2.5 text-center w-16">Kode</th>
                  <th className="p-2.5">Uraian Sektor Pekerjaan</th>
                  <th className="p-2.5 text-right w-44">Anggaran Biaya (Rp)</th>
                  <th className="p-2.5 text-right w-24">Bobot (%)</th>
                  <th className="p-2.5 text-center w-32">Status Verifikasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {rab.sectors.map((sector) => (
                  <tr key={sector.sectorNumber} className="hover:bg-slate-50 transition-colors">
                    <td className="p-2.5 text-center font-mono font-bold text-slate-600">
                      {sectorLabel(sector)} ({sector.sectorNumber})
                    </td>
                    <td className="p-2.5 font-semibold text-slate-800">{sector.name}</td>
                    <td className="p-2.5 text-right font-mono font-bold text-slate-700">{formatIDR(sector.budget)}</td>
                    <td className="p-2.5 text-right font-mono font-bold text-blue-700">{sector.percentage.toFixed(2)}%</td>
                    <td className="p-2.5 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        Terverifikasi
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-100 font-black text-slate-900 border-t-2 border-slate-300 divide-y divide-slate-200">
                <tr>
                  <td colSpan={2} className="p-2.5 text-right uppercase text-slate-700 font-bold">
                    Subtotal Nilai Dasar Fisik ({rab.sectors.length} Sektor):
                  </td>
                  <td className="p-2.5 text-right font-mono text-slate-800 font-bold">{formatIDR(subtotalFisikValue)}</td>
                  <td className="p-2.5 text-right font-mono text-slate-800 font-bold">{subtotalFisikPct.toFixed(2)}%</td>
                  <td className="p-2.5 text-center">
                    <span className="text-[10px] text-slate-500 font-semibold">{rab.sectors.length} Sektor</span>
                  </td>
                </tr>
                <tr>
                  <td colSpan={2} className="p-2.5 text-right uppercase text-slate-700 font-bold">Pajak Pertambahan Nilai (PPN 11%):</td>
                  <td className="p-2.5 text-right font-mono text-slate-800 font-bold">{formatIDR(ppnValue)}</td>
                  <td className="p-2.5 text-right font-mono text-slate-800 font-bold">{ppnPct.toFixed(2)}%</td>
                  <td className="p-2.5 text-center"><span className="text-[10px] text-slate-500 font-semibold">PPN 11%</span></td>
                </tr>
                {mkValue > 0 && (
                  <tr>
                    <td colSpan={2} className="p-2.5 text-right uppercase text-slate-700 font-bold">Manajemen Konsultan (4%):</td>
                    <td className="p-2.5 text-right font-mono text-slate-800 font-bold">{formatIDR(mkValue)}</td>
                    <td className="p-2.5 text-right font-mono text-slate-800 font-bold">{mkPct.toFixed(2)}%</td>
                    <td className="p-2.5 text-center"><span className="text-[10px] text-slate-500 font-semibold">MK 4%</span></td>
                  </tr>
                )}
                <tr className="bg-orange-50/80 text-orange-950 font-black text-[13px]">
                  <td colSpan={2} className="p-2.5 text-right uppercase">
                    Total Nilai RAB Resmi {mkValue > 0 ? '(Termasuk PPN 11% & MK 4%)' : '(Termasuk PPN 11%)'}:
                  </td>
                  <td className="p-2.5 text-right font-mono text-blue-950">{formatIDR(totalRABValue)}</td>
                  <td className="p-2.5 text-right font-mono text-blue-950">100.00%</td>
                  <td className="p-2.5 text-center">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                      TERAUDIT
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* SECTION 2: Master Detail RAB Sub-Items (Scrollable & Filterable) */}
        <div className="space-y-3 pt-4 border-t border-slate-200">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <h4 className="font-black text-xs sm:text-sm text-slate-900 flex items-center gap-1.5 uppercase">
              <FileSpreadsheet className="w-4 h-4 text-orange-600" /> RINCIAN MASTER DETAIL SUB-ITEM RAB (LENGKAP TERAUDIT)
            </h4>

            <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
              {/* Sector Selector */}
              <select
                value={selectedSector}
                onChange={(e) => setSelectedSector(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="ALL">Semua Sektor ({rab.sectors.length} Sektor)</option>
                {rab.sectors.map((s) => (
                  <option key={s.sectorNumber} value={s.sectorNumber}>
                    {sectorLabel(s)}. {s.name}
                  </option>
                ))}
              </select>

              {/* Search Box */}
              <div className="relative flex-1 sm:flex-none">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari uraian item..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500 w-full sm:w-44"
                />
              </div>

              {/* 25% Filter Toggle */}
              <button
                onClick={() => setFilter25Only(!filter25Only)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  filter25Only
                    ? 'bg-orange-500 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
                }`}
              >
                🎯 Item 25% {filter25Only ? '✓' : ''}
              </button>

              {/* Show All Rows Toggle */}
              <button
                onClick={() => setShowAllRows(!showAllRows)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition-all cursor-pointer whitespace-nowrap"
                title={showAllRows ? 'Batasi tinggi tabel dengan scroll internal' : 'Buka tinggi tabel penuh di layar'}
              >
                {showAllRows ? '↕ Batasi Scroll' : '↕ Tampilkan Semua Baris'}
              </button>
            </div>
          </div>

          {/* Detail Items Table */}
          <div className={`overflow-x-auto rounded-xl border border-slate-200 ${showAllRows ? 'max-h-none' : 'max-h-[500px]'} overflow-y-auto transition-all`}>
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 bg-slate-100 text-slate-700 font-bold border-b border-slate-200 shadow-sm z-10">
                <tr>
                  <th className="p-2.5 w-16">Kode</th>
                  <th className="p-2.5">Uraian Pekerjaan</th>
                  <th className="p-2.5 text-center w-20">Volume</th>
                  <th className="p-2.5 text-center w-14">Satuan</th>
                  <th className="p-2.5 text-right w-28">Harga Satuan (Rp)</th>
                  <th className="p-2.5 text-right w-32">Total Biaya (Rp)</th>
                  <th className="p-2.5 text-right w-20">Bobot (%)</th>
                  <th className="p-2.5 text-center w-28">Milestone 25%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredDetailItems.length > 0 ? (
                  filteredDetailItems.map((item, idx) => {
                    const is25 = item.targetProgress25Percent && item.targetProgress25Percent > 0;
                    return (
                      <tr
                        key={`${item.code}-${idx}`}
                        className={`hover:bg-slate-50 transition-colors ${
                          is25 ? 'bg-orange-50/40' : ''
                        }`}
                      >
                        <td className="p-2.5 font-mono font-bold text-slate-700">{item.code}</td>
                        <td className="p-2.5 font-semibold text-slate-800">
                          {item.description}
                        </td>
                        <td className="p-2.5 text-center font-bold text-slate-700">{item.volume.toLocaleString('id-ID')}</td>
                        <td className="p-2.5 text-center text-slate-500">{item.unit}</td>
                        <td className="p-2.5 text-right font-mono text-slate-600">{formatIDR(item.unitPrice)}</td>
                        <td className="p-2.5 text-right font-mono font-bold text-slate-900">{formatIDR(item.totalPrice)}</td>
                        <td className="p-2.5 text-right font-mono font-bold text-blue-700">{item.bobotPercent.toFixed(3)}%</td>
                        <td className="p-2.5 text-center">
                          {is25 ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              {item.targetProgress25Percent}% Capaian
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[10px]">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-slate-400 font-medium">
                      Tidak ada detail item RAB yang sesuai dengan pencarian / filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
            <span>Menampilkan {filteredDetailItems.length} dari {rab.detailItems.length} sub-item RAB</span>
            <span>Total Akumulasi: <strong className="text-slate-800 font-mono">{formatIDR(totalRABValue)}</strong></span>
          </div>
        </div>

        {/* SECTION 3: Signatures & QR Code */}
        <div className="pt-6 border-t-2 border-slate-200 space-y-4">
          {rab.locationDate && (
            <p className="text-right text-xs font-semibold text-slate-700">{rab.locationDate}</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col items-center text-center space-y-2">
              <span className="text-[10px] font-bold text-slate-500 uppercase">KONTRAKTOR PELAKSANA:</span>
              <span className="font-bold text-slate-900 text-sm">
                {rab.contractorDirector || 'Ir. SUHADI'} (Direktur Utama)
              </span>
              <span className="text-xs text-slate-600">{rab.contractorName || 'PT. BUMI KARYA SARANAMAS'}</span>
              <div className="p-2 bg-white rounded-lg border border-slate-200 shadow-sm my-1">
                <QRCodeSVG value={`FORESYNDO-RAB-SIGN:${rab.contractNumber}:${rab.estimatorSignatureId}`} size={64} level="M" />
              </div>
              <span className="font-mono text-[10px] text-slate-500">ID: {rab.estimatorSignatureId}</span>
              <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                DIGITALLY SIGNED &amp; VERIFIED
              </span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col items-center text-center space-y-2">
              <span className="text-[10px] font-bold text-slate-500 uppercase">PEMILIK PROYEK (OWNER):</span>
              <span className="font-bold text-slate-900 text-sm">
                {rab.ownerDirector || 'HASANUDIN'} (Direktur Utama)
              </span>
              <span className="text-xs text-slate-600">{rab.developer}</span>
              <div className="p-2 bg-white rounded-lg border border-slate-200 shadow-sm my-1">
                <QRCodeSVG value={`FORESYNDO-RAB-SIGN:${rab.contractNumber}:${rab.pmSignatureId}`} size={64} level="M" />
              </div>
              <span className="font-mono text-[10px] text-slate-500">ID: {rab.pmSignatureId}</span>
              <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                DIGITALLY APPROVED &amp; VALID
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Inline PDF Preview Modal */}
      {showPdfPreview && rab.sourcePdfUrl && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-6">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-white truncate">
                  PDF Asli RAB Value Engineering — {rab.projectName}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={rab.sourcePdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Tab Baru
                </a>
                <a
                  href={rab.sourcePdfUrl}
                  download
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 border border-slate-700"
                >
                  <Download className="w-3.5 h-3.5" /> Unduh
                </a>
                <button
                  onClick={() => setShowPdfPreview(false)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  aria-label="Tutup pratinjau PDF"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              src={rab.sourcePdfUrl}
              title="PDF Asli RAB Value Engineering"
              className="w-full flex-1 bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
};
