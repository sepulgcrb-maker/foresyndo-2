import React, { useMemo, useState } from 'react';
import {
  FileSignature,
  ScrollText,
  MapPin,
  Printer,
  Edit3,
  Eye,
  CheckCircle2,
  Plus,
  Trash2,
  FileText,
  X,
  ShieldCheck,
  Calendar,
  Building2,
  CheckSquare,
  Square,
  Save,
  RotateCcw,
  Download,
  FileDown,
  FileDiff,
} from 'lucide-react';
import {
  ContractAddendumItem,
  ContractDraftData,
  LegalDocumentsBundle,
  LegalSignatureEntry,
  PaymentTerm,
  ProjectInfo,
  SPMKData,
  SPLChecklistItem,
  SPLData,
  UserRole,
  WorkItem,
} from '../../types';
import { DRAFT_CONTRACT_META, DRAFT_CONTRACT_PDF_PATH } from '../../data/contractTermsData';
import { formatIDR } from '../../utils/calculations';
import { QRSignature } from '../common/QRSignature';
import { confirmAction, showToast } from '../common/AppDialogHost';
import {
  generateContractDraftPDF,
  generateSPMKPDF,
  generateSPLPDF,
  generateLegalBundlePDF,
} from '../../utils/legalPdfExporter';
import { AddendumCCOTab } from './AddendumCCOTab';

type LegalSubTab = 'contract' | 'spmk' | 'spl' | 'addendums';

interface ContractLegalHubProps {
  project: ProjectInfo;
  workItems?: WorkItem[];
  paymentTerms: PaymentTerm[];
  legalDocuments?: LegalDocumentsBundle;
  userRole: UserRole;
  activeUserName?: string;
  onUpdateLegalDocuments: (next: LegalDocumentsBundle) => void;
  onApplyAddendumToProject?: (addendum: ContractAddendumItem) => void;
  onAddAuditLog?: (action: string, details: string) => void;
  onNavigateTab?: (tab: 'termin' | 'documents' | 'inspection') => void;
}

const ONES = [
  '',
  'Satu',
  'Dua',
  'Tiga',
  'Empat',
  'Lima',
  'Enam',
  'Tujuh',
  'Delapan',
  'Sembilan',
  'Sepuluh',
  'Sebelas',
];

function terbilang(n: number): string {
  const num = Math.floor(Math.abs(n));
  if (num < 12) return ONES[num];
  if (num < 20) return `${terbilang(num - 10)} Belas`;
  if (num < 100) return `${terbilang(Math.floor(num / 10))} Puluh ${terbilang(num % 10)}`.trim();
  if (num < 200) return `Seratus ${terbilang(num - 100)}`.trim();
  if (num < 1000) return `${terbilang(Math.floor(num / 100))} Ratus ${terbilang(num % 100)}`.trim();
  if (num < 2000) return `Seribu ${terbilang(num - 1000)}`.trim();
  if (num < 1_000_000) return `${terbilang(Math.floor(num / 1000))} Ribu ${terbilang(num % 1000)}`.trim();
  if (num < 1_000_000_000) return `${terbilang(Math.floor(num / 1_000_000))} Juta ${terbilang(num % 1_000_000)}`.trim();
  if (num < 1_000_000_000_000) return `${terbilang(Math.floor(num / 1_000_000_000))} Miliar ${terbilang(num % 1_000_000_000)}`.trim();
  return `${terbilang(Math.floor(num / 1_000_000_000_000))} Triliun ${terbilang(num % 1_000_000_000_000)}`.trim();
}

function terbilangRupiah(amount: number): string {
  if (!amount || amount <= 0) return 'Nol Rupiah';
  return `${terbilang(amount)} Rupiah`;
}

function formatDateID(isoDate?: string): string {
  if (!isoDate) return '-';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function createDefaultLegalDocuments(project: ProjectInfo): LegalDocumentsBundle {
  const ownerName = project.director || DRAFT_CONTRACT_META.ownerDirector || 'HASANUDIN';
  const contractorName =
    project.contractorProfile?.management?.director ||
    DRAFT_CONTRACT_META.contractorDirector ||
    'Ir. SUHADI';
  const mkName = project.consultantMK || 'SAEPUL ANWAR';
  const contractNo = project.contractNumber || DRAFT_CONTRACT_META.contractNumber;
  const startDate = project.startDate || DRAFT_CONTRACT_META.startDate;
  const endDate = project.targetEndDate || DRAFT_CONTRACT_META.endDate;

  const contractDraft: ContractDraftData = {
    documentNumber: contractNo,
    signedDate: '2026-12-22',
    signedCity: 'Majalengka',
    status: 'Draft',
    scopeSummary:
      'Pekerjaan borongan konstruksi menyeluruh (persiapan, struktur beton & baja, arsitektur, finishing, MEP, plumbing, proteksi kebakaran, dan pekerjaan luar) untuk pembangunan Gedung Foresyndo 2 sesuai Gambar Kerja DED, RKS, dan RAB terlampir.',
    legalBasis:
      'Surat Perjanjian Kerja Konstruksi (SPK), Rencana Kerja dan Syarat-Syarat (RKS), Gambar Rencana Pelaksanaan (DED/For Construction), Rencana Anggaran Biaya (RAB), serta Berita Acara Klarifikasi & Negosiasi Teknis.',
    penaltyRatePerDay: '1‰ (satu permil)',
    maxPenaltyPercent: 5,
    maintenanceDays: DRAFT_CONTRACT_META.maintenanceDays || 180,
    warrantyNotes:
      'Masa pemeliharaan berlaku selama 180 (seratus delapan puluh) hari kalender terhitung sejak tanggal penandatanganan Berita Acara Serah Terima Pertama (BAST I / PHO). Segala cacat mutu selama masa pemeliharaan wajib diperbaiki oleh Pihak Kedua atas biaya sendiri.',
    forceMajeureNotes:
      'Keadaan kahar (Force Majeure) meliputi bencana alam, kebakaran luar biasa, perang, huru-hara, pemogokan umum, atau kebijakan pemerintah yang berdampak langsung pada pelaksanaan proyek dan dibuktikan secara tertulis paling lambat 7 hari kalender sejak kejadian.',
    disputeResolution:
      'Setiap perselisihan yang timbul diselesaikan secara musyawarah untuk mufakat. Apabila tidak tercapai kesepakatan dalam 30 hari kalender, para pihak sepakat menyelesaikan melalui mediasi/arbitrase atau Pengadilan Negeri Majalengka.',
    ownerAddress: project.location || 'Kec. Jatitujuh, Kab. Majalengka, Jawa Barat',
    contractorAddress:
      project.contractorProfile?.address
        ? `${project.contractorProfile.address}, ${project.contractorProfile.city}`
        : 'Kantor Pusat PT. Bumi Karya Saranamas',
    ownerSignature: {
      signed: false,
      name: ownerName,
      position: `Direktur Utama ${project.owner || DRAFT_CONTRACT_META.ownerCompany}`,
    },
    contractorSignature: {
      signed: false,
      name: contractorName,
      position: `Direktur ${project.contractor || DRAFT_CONTRACT_META.contractorCompany}`,
    },
    mkSignature: {
      signed: false,
      name: mkName,
      position: 'Konsultan Manajemen Konstruksi (Saksi)',
    },
  };

  const spmk: SPMKData = {
    letterNumber: '001/SPMK/FGI-BKS/I/2027',
    issueDate: startDate,
    contractRef: contractNo,
    startDate,
    endDate,
    durationDays: DRAFT_CONTRACT_META.durationDays || 365,
    status: 'Draft',
    openingParagraph: `Berdasarkan Surat Perjanjian Kerja (SPK) Nomor ${contractNo} tentang Pelaksanaan Pekerjaan "${project.name}", dengan ini Pemberi Tugas memerintahkan kepada Pelaksana Pekerjaan untuk segera memulai pelaksanaan pekerjaan di lokasi proyek.`,
    obligations: [
      'Melaksanakan mobilisasi personel inti, tenaga kerja terampil, material utama, dan alat berat ke lokasi proyek selambat-lambatnya 7 hari kalender sejak tanggal SPMK.',
      'Menyusun dan menyerahkan Shop Drawing, Kurva S rencana rinci, metode kerja, serta jadwal pengadaan material kepada Konsultan MK untuk mendapat persetujuan sebelum pelaksanaan.',
      'Menerapkan standar Keselamatan dan Kesehatan Kerja (K3 / SMKK) secara ketat termasuk APD lengkap, rambu keselamatan, dan asuransi tenaga kerja.',
      'Menyampaikan Laporan Harian, Laporan Mingguan, dan Laporan Bulanan disertai dokumentasi foto progres kepada Pemberi Tugas dan Konsultan MK melalui sistem monitoring proyek.',
      'Menjaga kualitas pekerjaan sesuai spesifikasi RKS, SNI, dan hasil pengujian laboratorium / Testing & Commissioning.',
    ],
    notes:
      'SPMK ini menjadi dasar resmi dimulainya perhitungan masa pelaksanaan pekerjaan dan jadwal pencairan termin sesuai kontrak.',
    ownerSignature: {
      signed: false,
      name: ownerName,
      position: `Pemberi Tugas — ${project.owner || DRAFT_CONTRACT_META.ownerCompany}`,
    },
    contractorSignature: {
      signed: false,
      name: contractorName,
      position: `Penerima Perintah — ${project.contractor || DRAFT_CONTRACT_META.contractorCompany}`,
    },
    mkSignature: {
      signed: false,
      name: mkName,
      position: 'Tembusan — Konsultan Pengawas / MK',
    },
  };

  const spl: SPLData = {
    letterNumber: '001/SPL/FGI-BKS/I/2027',
    handoverDate: startDate,
    contractRef: contractNo,
    siteLocation: project.location || 'Kec. Jatitujuh, Kab. Majalengka, Jawa Barat',
    landArea: '± 12.500 m² (Area Proyek Gedung Foresyndo 2)',
    boundaryNorth: 'Area Gudang Eksisting / Jalan Akses Utama',
    boundarySouth: 'Saluran Drainase & Lahan Kosong',
    boundaryEast: 'Akses Jalan Kawasan / Pagar Batas Timur',
    boundaryWest: 'Area Parkir & Gerbang Logistik',
    status: 'Draft',
    initialCondition:
      'Lahan dalam kondisi siap bangun, bebas sengketa, dapat diakses kendaraan berat/trailer material, dan telah dilakukan peninjauan bersama antara Pemberi Tugas, Konsultan MK, dan Kontraktor Pelaksana.',
    checklist: [
      { id: 'spl-1', label: 'Patok batas lahan & Benchmark (BM) elevasi telah ditunjukkan', ready: true, note: 'BM-01 & BM-02 terpasang' },
      { id: 'spl-2', label: 'Akses jalan masuk mobilisasi alat berat & truk material tersedia', ready: true, note: 'Lebar akses mencukupi' },
      { id: 'spl-3', label: 'Sumber air kerja sementara tersedia / diizinkan', ready: true, note: 'Sumur bor / titik tapping' },
      { id: 'spl-4', label: 'Titik sambungan listrik kerja sementara siap dikoordinasikan', ready: true, note: 'Panel sementara disiapkan' },
      { id: 'spl-5', label: 'Area penempatan direksi keet & gudang material ditentukan', ready: true, note: 'Sisi barat dekat gerbang' },
      { id: 'spl-6', label: 'Pembersihan lahan & sterilisasi utilitas bawah tanah', ready: false, note: 'Verifikasi jalur kabel eksisting' },
    ],
    notes:
      'Sejak ditandatanganinya Surat Penyerahan Lapangan (SPL) ini, pengamanan area kerja, tata tertib proyek, dan keselamatan di dalam batas lahan menjadi tanggung jawab bersama sesuai ketentuan kontrak.',
    ownerSignature: {
      signed: false,
      name: ownerName,
      position: `Yang Menyerahkan — ${project.owner || DRAFT_CONTRACT_META.ownerCompany}`,
    },
    contractorSignature: {
      signed: false,
      name: contractorName,
      position: `Yang Menerima — ${project.contractor || DRAFT_CONTRACT_META.contractorCompany}`,
    },
    mkSignature: {
      signed: false,
      name: mkName,
      position: 'Mengetahui — Konsultan Pengawas / MK',
    },
  };

  return { contractDraft, spmk, spl, addendums: [] };
}

export const ContractLegalHub: React.FC<ContractLegalHubProps> = ({
  project,
  workItems = [],
  paymentTerms,
  legalDocuments,
  userRole,
  activeUserName,
  onUpdateLegalDocuments,
  onApplyAddendumToProject,
  onAddAuditLog,
  onNavigateTab,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<LegalSubTab>('contract');
  const [viewMode, setViewMode] = useState<'preview' | 'edit'>('preview');
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [newObligationText, setNewObligationText] = useState('');
  const [newChecklistLabel, setNewChecklistLabel] = useState('');

  const data: LegalDocumentsBundle = useMemo(() => {
    const defaults = createDefaultLegalDocuments(project);
    if (!legalDocuments) return defaults;
    return {
      contractDraft: { ...defaults.contractDraft, ...legalDocuments.contractDraft },
      spmk: { ...defaults.spmk, ...legalDocuments.spmk },
      spl: { ...defaults.spl, ...legalDocuments.spl },
      addendums: Array.isArray(legalDocuments.addendums) ? legalDocuments.addendums : [],
    };
  }, [legalDocuments, project]);

  const approvedAddendums = useMemo(
    () => (data.addendums || []).filter((a) => a.status === 'Disetujui Owner'),
    [data.addendums]
  );
  const approvedValueDelta = useMemo(
    () => approvedAddendums.reduce((sum, a) => sum + (a.valueDelta || 0), 0),
    [approvedAddendums]
  );
  const approvedTimeDelta = useMemo(
    () => approvedAddendums.reduce((sum, a) => sum + (a.timeDeltaDays || 0), 0),
    [approvedAddendums]
  );

  const isOwnerRole = userRole === 'Owner' || userRole === 'Direktur';
  const isMKRole = userRole === 'Konsultan';
  const isContractorRole = userRole === 'Kontraktor' || userRole === 'Site Manager';
  const isAdminRole = userRole === 'Admin';
  const canEdit = isOwnerRole || isMKRole || isContractorRole || isAdminRole;

  const commitUpdate = (next: LegalDocumentsBundle, auditTitle: string, auditDetail: string) => {
    onUpdateLegalDocuments(next);
    onAddAuditLog?.(auditTitle, auditDetail);
  };

  const updateContract = (patch: Partial<ContractDraftData>) => {
    const next: LegalDocumentsBundle = {
      ...data,
      contractDraft: {
        ...data.contractDraft,
        ...patch,
        updatedAt: new Date().toISOString(),
      },
    };
    onUpdateLegalDocuments(next);
  };

  const updateSPMK = (patch: Partial<SPMKData>) => {
    const next: LegalDocumentsBundle = {
      ...data,
      spmk: {
        ...data.spmk,
        ...patch,
        updatedAt: new Date().toISOString(),
      },
    };
    onUpdateLegalDocuments(next);
  };

  const updateSPL = (patch: Partial<SPLData>) => {
    const next: LegalDocumentsBundle = {
      ...data,
      spl: {
        ...data.spl,
        ...patch,
        updatedAt: new Date().toISOString(),
      },
    };
    onUpdateLegalDocuments(next);
  };

  const canSignSlot = (slot: 'ownerSignature' | 'contractorSignature' | 'mkSignature') => {
    if (isAdminRole) return true;
    if (slot === 'ownerSignature') return isOwnerRole;
    if (slot === 'contractorSignature') return isContractorRole;
    return isMKRole;
  };

  const handleToggleSignature = (
    docType: LegalSubTab,
    slot: 'ownerSignature' | 'contractorSignature' | 'mkSignature'
  ) => {
    if (!canSignSlot(slot)) {
      showToast('Hanya peran terkait yang dapat menandatangani kolom ini.', 'warning');
      return;
    }

    const nowText = new Date().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    const toggleEntry = (entry: LegalSignatureEntry): LegalSignatureEntry => {
      if (entry.signed) {
        return { ...entry, signed: false, signedAt: undefined };
      }
      return {
        ...entry,
        signed: true,
        name: entry.name || activeUserName || userRole,
        signedAt: nowText,
      };
    };

    if (docType === 'contract') {
      const updatedEntry = toggleEntry(data.contractDraft[slot]);
      const next: LegalDocumentsBundle = {
        ...data,
        contractDraft: {
          ...data.contractDraft,
          [slot]: updatedEntry,
          updatedAt: new Date().toISOString(),
        },
      };
      commitUpdate(
        next,
        updatedEntry.signed ? 'TTD Draft Kontrak' : 'Batalkan TTD Draft Kontrak',
        `${updatedEntry.name} (${updatedEntry.position}) ${updatedEntry.signed ? 'menandatangani' : 'membatalkan tanda tangan'} Draft Kontrak ${data.contractDraft.documentNumber}.`
      );
      showToast(
        updatedEntry.signed ? 'Tanda tangan QR Draft Kontrak tersimpan.' : 'Tanda tangan Draft Kontrak dibatalkan.',
        updatedEntry.signed ? 'success' : 'info'
      );
    } else if (docType === 'spmk') {
      const updatedEntry = toggleEntry(data.spmk[slot]);
      const next: LegalDocumentsBundle = {
        ...data,
        spmk: {
          ...data.spmk,
          [slot]: updatedEntry,
          status:
            slot === 'contractorSignature' && updatedEntry.signed
              ? 'Diterima Kontraktor'
              : slot === 'ownerSignature' && updatedEntry.signed && data.spmk.status === 'Draft'
              ? 'Terbit'
              : data.spmk.status,
          updatedAt: new Date().toISOString(),
        },
      };
      commitUpdate(
        next,
        updatedEntry.signed ? 'TTD SPMK' : 'Batalkan TTD SPMK',
        `${updatedEntry.name} (${updatedEntry.position}) ${updatedEntry.signed ? 'menandatangani' : 'membatalkan tanda tangan'} SPMK ${data.spmk.letterNumber}.`
      );
      showToast(
        updatedEntry.signed ? 'Tanda tangan QR SPMK tersimpan.' : 'Tanda tangan SPMK dibatalkan.',
        updatedEntry.signed ? 'success' : 'info'
      );
    } else {
      const updatedEntry = toggleEntry(data.spl[slot]);
      const next: LegalDocumentsBundle = {
        ...data,
        spl: {
          ...data.spl,
          [slot]: updatedEntry,
          status:
            slot === 'mkSignature' && updatedEntry.signed
              ? 'Diverifikasi'
              : slot === 'ownerSignature' && updatedEntry.signed && data.spl.status === 'Draft'
              ? 'Diserahkan'
              : data.spl.status,
          updatedAt: new Date().toISOString(),
        },
      };
      commitUpdate(
        next,
        updatedEntry.signed ? 'TTD SPL' : 'Batalkan TTD SPL',
        `${updatedEntry.name} (${updatedEntry.position}) ${updatedEntry.signed ? 'menandatangani' : 'membatalkan tanda tangan'} SPL ${data.spl.letterNumber}.`
      );
      showToast(
        updatedEntry.signed ? 'Tanda tangan QR SPL tersimpan.' : 'Tanda tangan SPL dibatalkan.',
        updatedEntry.signed ? 'success' : 'info'
      );
    }
  };

  const handleResetActiveDoc = async () => {
    const label =
      activeSubTab === 'contract'
        ? 'Draft Kontrak Kerjasama'
        : activeSubTab === 'spmk'
        ? 'SPMK'
        : 'SPL';
    const ok = await confirmAction(
      `Kembalikan isi ${label} ke template standar proyek? Perubahan dan tanda tangan pada dokumen ini akan direset.`,
      {
        title: `Reset ${label}`,
        confirmLabel: 'Ya, Reset',
        danger: true,
      }
    );
    if (!ok) return;
    const defaults = createDefaultLegalDocuments(project);
    const next: LegalDocumentsBundle = {
      ...data,
      ...(activeSubTab === 'contract' ? { contractDraft: defaults.contractDraft } : {}),
      ...(activeSubTab === 'spmk' ? { spmk: defaults.spmk } : {}),
      ...(activeSubTab === 'spl' ? { spl: defaults.spl } : {}),
    };
    commitUpdate(next, `Reset ${label}`, `${label} dikembalikan ke template standar proyek.`);
    showToast(`${label} berhasil direset ke template standar.`, 'info');
  };

  const handleExportSinglePDF = (target: LegalSubTab) => {
    try {
      if (target === 'contract') {
        generateContractDraftPDF(project, paymentTerms, data.contractDraft, data.spmk.durationDays);
        onAddAuditLog?.(
          'Ekspor PDF Draft Kontrak',
          `Mengunduh PDF resmi Draft Kontrak Kerjasama ${data.contractDraft.documentNumber}.`
        );
        showToast('PDF Draft Kontrak Kerjasama (SPK) berhasil diekspor.', 'success');
      } else if (target === 'spmk') {
        generateSPMKPDF(project, data.spmk, data.contractDraft.signedCity);
        onAddAuditLog?.(
          'Ekspor PDF SPMK',
          `Mengunduh PDF resmi SPMK ${data.spmk.letterNumber}.`
        );
        showToast('PDF Surat Perintah Mulai Kerja (SPMK) berhasil diekspor.', 'success');
      } else if (target === 'spl') {
        generateSPLPDF(project, data.spl, data.contractDraft.signedCity);
        onAddAuditLog?.(
          'Ekspor PDF SPL',
          `Mengunduh PDF resmi SPL ${data.spl.letterNumber}.`
        );
        showToast('PDF Surat Penyerahan Lapangan (SPL) berhasil diekspor.', 'success');
      } else {
        generateLegalBundlePDF(project, paymentTerms, data);
        onAddAuditLog?.(
          'Ekspor Bundel PDF Legal',
          `Mengunduh Bundel PDF Lengkap termasuk Addendum/CCO proyek ${project.name}.`
        );
        showToast('Bundel PDF Lengkap (SPK, SPMK, SPL & Addendum) berhasil diekspor.', 'success');
      }
    } catch (err) {
      console.error('Gagal mengekspor PDF legal:', err);
      showToast('Gagal mengekspor dokumen PDF. Silakan coba kembali.', 'error');
    }
  };

  const handleExportBundlePDF = () => {
    try {
      generateLegalBundlePDF(project, paymentTerms, data);
      onAddAuditLog?.(
        'Ekspor Bundel PDF Legal',
        `Mengunduh Bundel PDF Lengkap (Draft Kontrak, SPMK, dan SPL) proyek ${project.name}.`
      );
      showToast('Bundel PDF Lengkap (SPK, SPMK & SPL) berhasil diekspor.', 'success');
    } catch (err) {
      console.error('Gagal mengekspor bundel PDF legal:', err);
      showToast('Gagal mengekspor bundel PDF. Silakan coba kembali.', 'error');
    }
  };

  const statusBadgeClass = (status: string) => {
    if (status === 'Disetujui' || status === 'Diterima Kontraktor' || status === 'Diverifikasi') {
      return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
    }
    if (status === 'Menunggu Review' || status === 'Terbit' || status === 'Diserahkan') {
      return 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30';
    }
    return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30';
  };

  const renderSignatureGrid = (
    docType: LegalSubTab,
    docRef: string,
    ownerSig: LegalSignatureEntry,
    contractorSig: LegalSignatureEntry,
    mkSig: LegalSignatureEntry
  ) => {
    const items: Array<{
      slot: 'ownerSignature' | 'contractorSignature' | 'mkSignature';
      title: string;
      entry: LegalSignatureEntry;
    }> = [
      {
        slot: 'ownerSignature',
        title: docType === 'spl' ? 'Yang Menyerahkan (Pihak Pertama)' : 'Pihak Pertama / Pemberi Tugas',
        entry: ownerSig,
      },
      {
        slot: 'contractorSignature',
        title: docType === 'spl' ? 'Yang Menerima (Pihak Kedua)' : 'Pihak Kedua / Kontraktor',
        entry: contractorSig,
      },
      {
        slot: 'mkSignature',
        title: docType === 'contract' ? 'Saksi / Konsultan MK' : docType === 'spmk' ? 'Tembusan / Konsultan MK' : 'Mengetahui / Konsultan MK',
        entry: mkSig,
      },
    ];

    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-6 border-t border-slate-200 dark:border-slate-700 print:grid-cols-3 print:border-slate-400">
        {items.map(({ slot, title, entry }) => (
          <div
            key={slot}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col items-center text-center justify-between min-h-[190px] print:bg-white print:border-slate-400"
          >
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300 print:text-slate-800">
                {title}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">{entry.position}</p>
            </div>

            <div className="my-3 flex flex-col items-center justify-center">
              {entry.signed ? (
                <QRSignature
                  role={slot === 'ownerSignature' ? 'Owner' : slot === 'contractorSignature' ? 'Kontraktor' : 'Konsultan MK'}
                  name={entry.name}
                  docRef={docRef}
                  signedAt={entry.signedAt}
                  size={68}
                  badgeLabel="TTD QR Sah"
                />
              ) : (
                <div className="h-[74px] flex items-center justify-center px-4 border border-dashed border-slate-300 dark:border-slate-600 rounded-xl text-[10px] text-slate-400 italic">
                  Belum Ditandatangani
                </div>
              )}
            </div>

            <div className="space-y-1.5 w-full">
              <p className="text-xs font-extrabold text-slate-900 dark:text-white underline decoration-slate-400 underline-offset-4 print:text-black">
                {entry.name}
              </p>
              {entry.signedAt && (
                <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  Ditandatangani: {entry.signedAt}
                </p>
              )}
              {canSignSlot(slot) && (
                <button
                  type="button"
                  onClick={() => handleToggleSignature(docType, slot)}
                  className={`print:hidden mt-1 px-3 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                    entry.signed
                      ? 'bg-rose-500/10 hover:bg-rose-600 text-rose-500 hover:text-white'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  {entry.signed ? 'Batalkan TTD' : 'Tanda Tangani (QR)'}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  };

  const splReadyCount = data.spl.checklist.filter((c) => c.ready).length;

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="print:hidden p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <FileSignature className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                Kontrak, Hukum, SPMK, SPL &amp; Addendum CCO
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Legalitas resmi proyek tersinkronisasi Supabase: Draft Kontrak (SPK), SPMK, SPL, serta Addendum &amp; CCO terintegrasi
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && activeSubTab !== 'addendums' && (
            <button
              type="button"
              onClick={() => setViewMode(viewMode === 'preview' ? 'edit' : 'preview')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                viewMode === 'edit'
                  ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                  : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200'
              }`}
            >
              {viewMode === 'edit' ? (
                <>
                  <Eye className="w-3.5 h-3.5" /> Pratinjau Dokumen
                </>
              ) : (
                <>
                  <Edit3 className="w-3.5 h-3.5" /> Edit Draft
                </>
              )}
            </button>
          )}

          {activeSubTab === 'contract' && (
            <button
              type="button"
              onClick={() => setShowPdfModal(true)}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <FileText className="w-3.5 h-3.5" /> Lihat PDF Kontrak Asli
            </button>
          )}

          {activeSubTab !== 'addendums' && (
            <button
              type="button"
              onClick={() => handleExportSinglePDF(activeSubTab)}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-sm"
              title={`Unduh PDF profesional untuk ${
                activeSubTab === 'contract'
                  ? 'Draft Kontrak Kerjasama'
                  : activeSubTab === 'spmk'
                  ? 'SPMK'
                  : 'SPL'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor PDF {activeSubTab === 'contract' ? 'Kontrak' : activeSubTab.toUpperCase()}
            </button>
          )}

          <button
            type="button"
            onClick={handleExportBundlePDF}
            className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-sm"
            title="Unduh satu bundel PDF berisi Cover, Draft Kontrak (SPK), SPMK, SPL, dan Addendum"
          >
            <FileDown className="w-3.5 h-3.5" /> Bundel Lengkap PDF
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            title="Cetak langsung halaman dokumen aktif"
          >
            <Printer className="w-3.5 h-3.5" /> Cetak
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={handleResetActiveDoc}
              title="Kembalikan dokumen aktif ke template standar"
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-500/15 text-slate-500 hover:text-rose-500 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Document Selector Cards */}
      <div className="print:hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            id: 'contract' as LegalSubTab,
            title: 'Draft Kontrak Kerjasama',
            subtitle: data.contractDraft.documentNumber,
            status: data.contractDraft.status,
            icon: FileSignature,
            meta: `${paymentTerms.length} tahap termin`,
          },
          {
            id: 'spmk' as LegalSubTab,
            title: 'SPMK',
            subtitle: 'Surat Perintah Mulai Kerja',
            status: data.spmk.status,
            icon: ScrollText,
            meta: `Mulai: ${formatDateID(data.spmk.startDate)}`,
          },
          {
            id: 'spl' as LegalSubTab,
            title: 'SPL',
            subtitle: 'Surat Penyerahan Lapangan',
            status: data.spl.status,
            icon: MapPin,
            meta: `Kesiapan: ${splReadyCount}/${data.spl.checklist.length} poin`,
          },
          {
            id: 'addendums' as LegalSubTab,
            title: 'Addendum & CCO',
            subtitle: 'Kerja Tambah/Kurang & EOT',
            status: `${(data.addendums || []).filter((a) => a.status === 'Disetujui Owner').length} Disetujui`,
            icon: FileDiff,
            meta: `${(data.addendums || []).length} dokumen tercatat`,
          },
        ].map((card) => {
          const Icon = card.icon;
          const active = activeSubTab === card.id;
          return (
            <div
              key={card.id}
              onClick={() => setActiveSubTab(card.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveSubTab(card.id);
                }
              }}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                active
                  ? 'bg-gradient-to-br from-sky-500/10 to-blue-600/10 border-sky-500 shadow-md'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-sky-400/60'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className={`p-2 rounded-xl ${active ? 'bg-sky-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-sky-600 dark:text-sky-400'}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusBadgeClass(card.status)}`}>
                    {card.status}
                  </span>
                </div>
                <h3 className="font-black text-sm text-slate-900 dark:text-white mt-3">{card.title}</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{card.subtitle}</p>
              </div>
              <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                <p className="text-[10px] font-semibold text-sky-600 dark:text-sky-400">{card.meta}</p>
                {card.id !== 'addendums' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleExportSinglePDF(card.id);
                    }}
                    title={`Ekspor PDF ${card.title}`}
                    className="px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                  >
                    <Download className="w-3 h-3" /> PDF
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* ==================== TAB 1: DRAFT KONTRAK KERJASAMA ==================== */}
      {activeSubTab === 'contract' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-6 sm:p-8 space-y-6 print:border-none print:shadow-none print:bg-white print:text-black">
          {viewMode === 'edit' && canEdit ? (
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="font-black text-base text-slate-900 dark:text-white">
                  Edit Draft Kontrak Kerjasama (SPK)
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    onAddAuditLog?.('Update Draft Kontrak', `Memperbarui Draft Kontrak ${data.contractDraft.documentNumber} (Status: ${data.contractDraft.status}).`);
                    showToast('Perubahan Draft Kontrak tersimpan & disinkronkan ke Supabase.', 'success');
                    setViewMode('preview');
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> Simpan &amp; Lihat Pratinjau
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="md:col-span-2">
                  <label className="block font-semibold mb-1">Nomor Kontrak (SPK)</label>
                  <input
                    type="text"
                    value={data.contractDraft.documentNumber}
                    onChange={(e) => updateContract({ documentNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Tanggal Tanda Tangan</label>
                  <input
                    type="date"
                    value={data.contractDraft.signedDate}
                    onChange={(e) => updateContract({ signedDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Status Dokumen</label>
                  <select
                    value={data.contractDraft.status}
                    onChange={(e) => updateContract({ status: e.target.value as ContractDraftData['status'] })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="Draft">Draft</option>
                    <option value="Menunggu Review">Menunggu Review</option>
                    <option value="Disetujui">Disetujui</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Alamat Pihak Pertama (Owner)</label>
                  <input
                    type="text"
                    value={data.contractDraft.ownerAddress}
                    onChange={(e) => updateContract({ ownerAddress: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Alamat Pihak Kedua (Kontraktor)</label>
                  <input
                    type="text"
                    value={data.contractDraft.contractorAddress}
                    onChange={(e) => updateContract({ contractorAddress: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Kota Penandatanganan</label>
                  <input
                    type="text"
                    value={data.contractDraft.signedCity}
                    onChange={(e) => updateContract({ signedCity: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Denda Keterlambatan / Hari</label>
                  <input
                    type="text"
                    value={data.contractDraft.penaltyRatePerDay}
                    onChange={(e) => updateContract({ penaltyRatePerDay: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Maks. Denda (%) / Masa Pemeliharaan (Hari)</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={data.contractDraft.maxPenaltyPercent}
                      onChange={(e) => updateContract({ maxPenaltyPercent: Number(e.target.value) || 5 })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                    <input
                      type="number"
                      min={30}
                      value={data.contractDraft.maintenanceDays}
                      onChange={(e) => updateContract({ maintenanceDays: Number(e.target.value) || 180 })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Pasal 1 — Lingkup Pekerjaan</label>
                <textarea
                  rows={3}
                  value={data.contractDraft.scopeSummary}
                  onChange={(e) => updateContract({ scopeSummary: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Pasal 2 — Dasar Pelaksanaan Dokumen</label>
                <textarea
                  rows={2}
                  value={data.contractDraft.legalBasis}
                  onChange={(e) => updateContract({ legalBasis: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Pasal 5 — Ketentuan Masa Pemeliharaan</label>
                <textarea
                  rows={2}
                  value={data.contractDraft.warrantyNotes}
                  onChange={(e) => updateContract({ warrantyNotes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Pasal 7 — Force Majeure (Keadaan Kahar)</label>
                  <textarea
                    rows={3}
                    value={data.contractDraft.forceMajeureNotes}
                    onChange={(e) => updateContract({ forceMajeureNotes: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Pasal 8 — Penyelesaian Perselisihan</label>
                  <textarea
                    rows={3}
                    value={data.contractDraft.disputeResolution}
                    onChange={(e) => updateContract({ disputeResolution: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6 text-sm leading-relaxed text-slate-800 dark:text-slate-200 print:text-black">
              {/* Official Letterhead */}
              <div className="text-center border-b-2 border-slate-900 dark:border-slate-200 pb-4 space-y-1">
                <p className="text-[11px] font-bold tracking-widest uppercase text-sky-600 dark:text-sky-400 print:text-black">
                  {project.owner || DRAFT_CONTRACT_META.ownerCompany}
                </p>
                <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight">
                  Surat Perjanjian Kerja Konstruksi (Draft Kontrak)
                </h1>
                <p className="text-xs font-mono font-bold">
                  Nomor: {data.contractDraft.documentNumber}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 print:text-slate-700">
                  Tentang: {project.name}
                </p>
                <div className="print:hidden pt-1 flex items-center justify-center gap-2">
                  <span className={`px-3 py-0.5 rounded-full text-[10px] font-bold border ${statusBadgeClass(data.contractDraft.status)}`}>
                    Status: {data.contractDraft.status}
                  </span>
                </div>
              </div>

              <p className="text-xs sm:text-sm">
                Pada hari ini, tanggal <strong>{formatDateID(data.contractDraft.signedDate)}</strong>, bertempat di{' '}
                <strong>{data.contractDraft.signedCity}</strong>, telah dibuat dan ditandatangani Surat Perjanjian Kerja
                Konstruksi oleh dan antara:
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 print:bg-white print:border-slate-400">
                  <p className="font-black uppercase text-sky-700 dark:text-sky-400 mb-1 print:text-black">
                    PIHAK PERTAMA (Pemberi Tugas)
                  </p>
                  <p><strong>{project.owner || DRAFT_CONTRACT_META.ownerCompany}</strong></p>
                  <p>Diwakili oleh: <strong>{data.contractDraft.ownerSignature.name}</strong></p>
                  <p>Alamat: {data.contractDraft.ownerAddress}</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 print:bg-white print:border-slate-400">
                  <p className="font-black uppercase text-amber-700 dark:text-amber-400 mb-1 print:text-black">
                    PIHAK KEDUA (Pelaksana / Kontraktor)
                  </p>
                  <p><strong>{project.contractor || DRAFT_CONTRACT_META.contractorCompany}</strong></p>
                  <p>Diwakili oleh: <strong>{data.contractDraft.contractorSignature.name}</strong></p>
                  <p>Alamat: {data.contractDraft.contractorAddress}</p>
                </div>
              </div>

              <div className="space-y-4 text-xs sm:text-sm">
                <section>
                  <h4 className="font-black uppercase text-xs text-slate-900 dark:text-white mb-1 print:text-black">
                    Pasal 1 — Lingkup Pekerjaan
                  </h4>
                  <p>{data.contractDraft.scopeSummary}</p>
                </section>

                <section>
                  <h4 className="font-black uppercase text-xs text-slate-900 dark:text-white mb-1 print:text-black">
                    Pasal 2 — Dasar Pelaksanaan
                  </h4>
                  <p>{data.contractDraft.legalBasis}</p>
                </section>

                <section>
                  <h4 className="font-black uppercase text-xs text-slate-900 dark:text-white mb-1 print:text-black">
                    Pasal 3 — Nilai Kontrak
                  </h4>
                  <p>
                    Total nilai borongan pekerjaan disepakati sebesar{' '}
                    <strong className="font-mono text-emerald-700 dark:text-emerald-400 print:text-black">
                      {formatIDR(project.contractValue)}
                    </strong>{' '}
                    (<em>{terbilangRupiah(project.contractValue)}</em>).
                  </p>
                  {approvedAddendums.length > 0 && (
                    <div className="mt-2 p-2.5 rounded-xl bg-violet-500/10 border border-violet-500/25 flex flex-wrap items-center justify-between gap-2 text-[11px] print:bg-white print:border-slate-400">
                      <span className="text-violet-800 dark:text-violet-200 print:text-black">
                        <strong>Penyesuaian Addendum ({approvedAddendums.length} disetujui):</strong>{' '}
                        {approvedValueDelta >= 0 ? '+' : '-'} {formatIDR(Math.abs(approvedValueDelta))}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveSubTab('addendums')}
                        className="print:hidden font-bold text-violet-700 dark:text-violet-300 hover:underline cursor-pointer"
                      >
                        Kelola Addendum &amp; CCO →
                      </button>
                    </div>
                  )}
                </section>

                <section>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h4 className="font-black uppercase text-xs text-slate-900 dark:text-white print:text-black">
                      Pasal 4 — Cara Pembayaran (Termin)
                    </h4>
                    {onNavigateTab && (
                      <button
                        type="button"
                        onClick={() => onNavigateTab('termin')}
                        className="print:hidden text-[11px] font-bold text-sky-600 hover:underline cursor-pointer"
                      >
                        Buka Modul Termin →
                      </button>
                    )}
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 print:border-slate-400">
                    <table className="w-full text-[11px]">
                      <thead>
                        <tr className="bg-slate-100 dark:bg-slate-800 text-left font-bold print:bg-slate-100">
                          <th className="p-2">Tahap</th>
                          <th className="p-2">Syarat Progres</th>
                          <th className="p-2 text-right">Bobot</th>
                          <th className="p-2 text-right">Nilai Netto</th>
                          <th className="p-2 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                        {paymentTerms.map((t) => (
                          <tr key={t.termNumber}>
                            <td className="p-2 font-semibold">{t.title}</td>
                            <td className="p-2">{t.targetProgressPercent}%</td>
                            <td className="p-2 text-right">{t.termValuePercent}%</td>
                            <td className="p-2 text-right font-mono font-bold">
                              {formatIDR(t.netPayableValue || t.grossValue)}
                            </td>
                            <td className="p-2 text-center">{t.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section>
                  <h4 className="font-black uppercase text-xs text-slate-900 dark:text-white mb-1 print:text-black">
                    Pasal 5 — Jangka Waktu Pelaksanaan &amp; Masa Pemeliharaan
                  </h4>
                  <p>
                    Jangka waktu pelaksanaan adalah <strong>{data.spmk.durationDays} hari kalender</strong> terhitung sejak{' '}
                    <strong>{formatDateID(project.startDate)}</strong> sampai dengan{' '}
                    <strong>{formatDateID(project.targetEndDate)}</strong>. {data.contractDraft.warrantyNotes}
                  </p>
                  {approvedAddendums.length > 0 && approvedTimeDelta !== 0 && (
                    <div className="mt-2 p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/25 flex flex-wrap items-center justify-between gap-2 text-[11px] print:bg-white print:border-slate-400">
                      <span className="text-sky-800 dark:text-sky-200 print:text-black">
                        <strong>Penyesuaian EOT Addendum:</strong>{' '}
                        {approvedTimeDelta >= 0 ? `+${approvedTimeDelta}` : approvedTimeDelta} hari kalender
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveSubTab('addendums')}
                        className="print:hidden font-bold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                      >
                        Kelola Addendum &amp; CCO →
                      </button>
                    </div>
                  )}
                </section>

                <section>
                  <h4 className="font-black uppercase text-xs text-slate-900 dark:text-white mb-1 print:text-black">
                    Pasal 6 — Denda Keterlambatan
                  </h4>
                  <p>
                    Apabila Pihak Kedua mengalami keterlambatan dari jadwal penyelesaian tanpa alasan Force Majeure yang
                    disetujui, dikenakan denda sebesar <strong>{data.contractDraft.penaltyRatePerDay}</strong> per hari
                    keterlambatan dengan batas maksimum <strong>{data.contractDraft.maxPenaltyPercent}%</strong> dari nilai
                    kontrak.
                  </p>
                </section>

                <section>
                  <h4 className="font-black uppercase text-xs text-slate-900 dark:text-white mb-1 print:text-black">
                    Pasal 7 — Keadaan Kahar (Force Majeure)
                  </h4>
                  <p>{data.contractDraft.forceMajeureNotes}</p>
                </section>

                <section>
                  <h4 className="font-black uppercase text-xs text-slate-900 dark:text-white mb-1 print:text-black">
                    Pasal 8 — Penyelesaian Perselisihan
                  </h4>
                  <p>{data.contractDraft.disputeResolution}</p>
                </section>
              </div>

              {renderSignatureGrid(
                'contract',
                data.contractDraft.documentNumber,
                data.contractDraft.ownerSignature,
                data.contractDraft.contractorSignature,
                data.contractDraft.mkSignature
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: SPMK ==================== */}
      {activeSubTab === 'spmk' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-6 sm:p-8 space-y-6 print:border-none print:shadow-none print:bg-white print:text-black">
          {viewMode === 'edit' && canEdit ? (
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="font-black text-base text-slate-900 dark:text-white">
                  Edit SPMK (Surat Perintah Mulai Kerja)
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    onAddAuditLog?.('Update SPMK', `Memperbarui SPMK ${data.spmk.letterNumber} (Status: ${data.spmk.status}).`);
                    showToast('SPMK berhasil disimpan & disinkronkan ke Supabase.', 'success');
                    setViewMode('preview');
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> Simpan &amp; Lihat Pratinjau
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Nomor Surat SPMK</label>
                  <input
                    type="text"
                    value={data.spmk.letterNumber}
                    onChange={(e) => updateSPMK({ letterNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Tanggal Terbit</label>
                  <input
                    type="date"
                    value={data.spmk.issueDate}
                    onChange={(e) => updateSPMK({ issueDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Status SPMK</label>
                  <select
                    value={data.spmk.status}
                    onChange={(e) => updateSPMK({ status: e.target.value as SPMKData['status'] })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="Draft">Draft</option>
                    <option value="Terbit">Terbit</option>
                    <option value="Diterima Kontraktor">Diterima Kontraktor</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Tanggal Mulai Kerja</label>
                  <input
                    type="date"
                    value={data.spmk.startDate}
                    onChange={(e) => updateSPMK({ startDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Target Selesai</label>
                  <input
                    type="date"
                    value={data.spmk.endDate}
                    onChange={(e) => updateSPMK({ endDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Durasi (Hari Kalender)</label>
                  <input
                    type="number"
                    min={1}
                    value={data.spmk.durationDays}
                    onChange={(e) => updateSPMK({ durationDays: Number(e.target.value) || 365 })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Paragraf Pembuka</label>
                <textarea
                  rows={3}
                  value={data.spmk.openingParagraph}
                  onChange={(e) => updateSPMK({ openingParagraph: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div className="space-y-2">
                <label className="block font-semibold">Instruksi &amp; Kewajiban Kontraktor</label>
                {data.spmk.obligations.map((ob, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <span className="px-2 py-2 font-bold text-slate-400">{idx + 1}.</span>
                    <input
                      type="text"
                      value={ob}
                      onChange={(e) => {
                        const updated = [...data.spmk.obligations];
                        updated[idx] = e.target.value;
                        updateSPMK({ obligations: updated });
                      }}
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                    <button
                      type="button"
                      onClick={() => updateSPMK({ obligations: data.spmk.obligations.filter((_, i) => i !== idx) })}
                      className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Tambah poin instruksi / kewajiban baru..."
                    value={newObligationText}
                    onChange={(e) => setNewObligationText(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newObligationText.trim()) return;
                      updateSPMK({ obligations: [...data.spmk.obligations, newObligationText.trim()] });
                      setNewObligationText('');
                    }}
                    className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Catatan Tambahan</label>
                <textarea
                  rows={2}
                  value={data.spmk.notes}
                  onChange={(e) => updateSPMK({ notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-6 text-sm leading-relaxed text-slate-800 dark:text-slate-200 print:text-black">
              <div className="text-center border-b-2 border-slate-900 dark:border-slate-200 pb-4 space-y-1">
                <p className="text-[11px] font-bold tracking-widest uppercase text-sky-600 dark:text-sky-400 print:text-black">
                  {project.owner || DRAFT_CONTRACT_META.ownerCompany}
                </p>
                <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight">
                  Surat Perintah Mulai Kerja (SPMK)
                </h1>
                <p className="text-xs font-mono font-bold">Nomor: {data.spmk.letterNumber}</p>
                <div className="print:hidden pt-1">
                  <span className={`px-3 py-0.5 rounded-full text-[10px] font-bold border ${statusBadgeClass(data.spmk.status)}`}>
                    Status: {data.spmk.status}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 print:bg-white print:border-slate-400">
                <p><strong>Kepada Yth:</strong> {project.contractor || DRAFT_CONTRACT_META.contractorCompany}</p>
                <p><strong>Tanggal Terbit:</strong> {formatDateID(data.spmk.issueDate)}</p>
                <p><strong>Dasar Kontrak:</strong> <span className="font-mono">{data.spmk.contractRef}</span></p>
                <p><strong>Nilai Kontrak:</strong> <span className="font-mono font-bold">{formatIDR(project.contractValue)}</span></p>
                <p className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-sky-500 print:hidden" />
                  <strong>Mulai Kerja:</strong> {formatDateID(data.spmk.startDate)}
                </p>
                <p className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 print:hidden" />
                  <strong>Target Selesai:</strong> {formatDateID(data.spmk.endDate)} ({data.spmk.durationDays} hari kalender)
                </p>
              </div>

              <p className="text-xs sm:text-sm">{data.spmk.openingParagraph}</p>

              <div className="space-y-2 text-xs sm:text-sm">
                <h4 className="font-black uppercase text-xs text-slate-900 dark:text-white print:text-black">
                  Instruksi &amp; Kewajiban Pelaksanaan:
                </h4>
                <ol className="list-decimal list-inside space-y-1.5 pl-1">
                  {data.spmk.obligations.map((ob, idx) => (
                    <li key={idx}>{ob}</li>
                  ))}
                </ol>
              </div>

              {data.spmk.notes && (
                <div className="p-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-xs print:bg-white print:border-slate-400">
                  <strong>Catatan:</strong> {data.spmk.notes}
                </div>
              )}

              {renderSignatureGrid(
                'spmk',
                data.spmk.letterNumber,
                data.spmk.ownerSignature,
                data.spmk.contractorSignature,
                data.spmk.mkSignature
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: SPL ==================== */}
      {activeSubTab === 'spl' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-6 sm:p-8 space-y-6 print:border-none print:shadow-none print:bg-white print:text-black">
          {viewMode === 'edit' && canEdit ? (
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="font-black text-base text-slate-900 dark:text-white">
                  Edit SPL (Surat Penyerahan Lapangan)
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    onAddAuditLog?.('Update SPL', `Memperbarui SPL ${data.spl.letterNumber} (Status: ${data.spl.status}).`);
                    showToast('SPL berhasil disimpan & disinkronkan ke Supabase.', 'success');
                    setViewMode('preview');
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> Simpan &amp; Lihat Pratinjau
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Nomor Surat SPL</label>
                  <input
                    type="text"
                    value={data.spl.letterNumber}
                    onChange={(e) => updateSPL({ letterNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Tanggal Penyerahan</label>
                  <input
                    type="date"
                    value={data.spl.handoverDate}
                    onChange={(e) => updateSPL({ handoverDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Status SPL</label>
                  <select
                    value={data.spl.status}
                    onChange={(e) => updateSPL({ status: e.target.value as SPLData['status'] })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="Draft">Draft</option>
                    <option value="Diserahkan">Diserahkan</option>
                    <option value="Diverifikasi">Diverifikasi</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Lokasi Lahan</label>
                  <input
                    type="text"
                    value={data.spl.siteLocation}
                    onChange={(e) => updateSPL({ siteLocation: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Luas / Cakupan Area</label>
                  <input
                    type="text"
                    value={data.spl.landArea}
                    onChange={(e) => updateSPL({ landArea: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Batas Utara</label>
                  <input
                    type="text"
                    value={data.spl.boundaryNorth}
                    onChange={(e) => updateSPL({ boundaryNorth: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Batas Selatan</label>
                  <input
                    type="text"
                    value={data.spl.boundarySouth}
                    onChange={(e) => updateSPL({ boundarySouth: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Batas Timur</label>
                  <input
                    type="text"
                    value={data.spl.boundaryEast}
                    onChange={(e) => updateSPL({ boundaryEast: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Batas Barat</label>
                  <input
                    type="text"
                    value={data.spl.boundaryWest}
                    onChange={(e) => updateSPL({ boundaryWest: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Kondisi Awal Lahan</label>
                <textarea
                  rows={2}
                  value={data.spl.initialCondition}
                  onChange={(e) => updateSPL({ initialCondition: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div className="space-y-2">
                <label className="block font-semibold">Daftar Checklist Penyerahan Lapangan</label>
                {data.spl.checklist.map((item) => (
                  <div key={item.id} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                    <button
                      type="button"
                      onClick={() =>
                        updateSPL({
                          checklist: data.spl.checklist.map((c) =>
                            c.id === item.id ? { ...c, ready: !c.ready } : c
                          ),
                        })
                      }
                      className="md:col-span-1 flex items-center justify-center p-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                    >
                      {item.ready ? (
                        <CheckSquare className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400" />
                      )}
                    </button>
                    <input
                      type="text"
                      value={item.label}
                      onChange={(e) =>
                        updateSPL({
                          checklist: data.spl.checklist.map((c) =>
                            c.id === item.id ? { ...c, label: e.target.value } : c
                          ),
                        })
                      }
                      className="md:col-span-6 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                    <input
                      type="text"
                      placeholder="Catatan singkat"
                      value={item.note || ''}
                      onChange={(e) =>
                        updateSPL({
                          checklist: data.spl.checklist.map((c) =>
                            c.id === item.id ? { ...c, note: e.target.value } : c
                          ),
                        })
                      }
                      className="md:col-span-4 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                    <button
                      type="button"
                      onClick={() => updateSPL({ checklist: data.spl.checklist.filter((c) => c.id !== item.id) })}
                      className="md:col-span-1 p-2 rounded-lg text-rose-500 hover:bg-rose-500/10 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Tambah item verifikasi lapangan..."
                    value={newChecklistLabel}
                    onChange={(e) => setNewChecklistLabel(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newChecklistLabel.trim()) return;
                      const nextItem: SPLChecklistItem = {
                        id: `spl-${Date.now()}`,
                        label: newChecklistLabel.trim(),
                        ready: false,
                        note: '',
                      };
                      updateSPL({ checklist: [...data.spl.checklist, nextItem] });
                      setNewChecklistLabel('');
                    }}
                    className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Catatan Serah Terima Lahan</label>
                <textarea
                  rows={2}
                  value={data.spl.notes}
                  onChange={(e) => updateSPL({ notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-6 text-sm leading-relaxed text-slate-800 dark:text-slate-200 print:text-black">
              <div className="text-center border-b-2 border-slate-900 dark:border-slate-200 pb-4 space-y-1">
                <p className="text-[11px] font-bold tracking-widest uppercase text-sky-600 dark:text-sky-400 print:text-black">
                  {project.owner || DRAFT_CONTRACT_META.ownerCompany}
                </p>
                <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight">
                  Surat Penyerahan Lapangan (SPL)
                </h1>
                <p className="text-xs font-mono font-bold">Nomor: {data.spl.letterNumber}</p>
                <div className="print:hidden pt-1">
                  <span className={`px-3 py-0.5 rounded-full text-[10px] font-bold border ${statusBadgeClass(data.spl.status)}`}>
                    Status: {data.spl.status}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 print:bg-white print:border-slate-400">
                <p className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-sky-500 print:hidden" />
                  <strong>Proyek:</strong> {project.name}
                </p>
                <p><strong>Tanggal Penyerahan:</strong> {formatDateID(data.spl.handoverDate)}</p>
                <p><strong>Ref. Kontrak:</strong> <span className="font-mono">{data.spl.contractRef}</span></p>
                <p><strong>Luas / Area:</strong> {data.spl.landArea}</p>
                <p className="sm:col-span-2 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-rose-500 print:hidden" />
                  <strong>Lokasi:</strong> {data.spl.siteLocation}
                </p>
              </div>

              <div className="space-y-2 text-xs">
                <h4 className="font-black uppercase text-slate-900 dark:text-white print:text-black">
                  Batas-Batas Lahan Proyek:
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 print:border-slate-400">
                    <span className="text-[10px] uppercase font-bold text-slate-500 block">Sebelah Utara</span>
                    <strong>{data.spl.boundaryNorth}</strong>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 print:border-slate-400">
                    <span className="text-[10px] uppercase font-bold text-slate-500 block">Sebelah Selatan</span>
                    <strong>{data.spl.boundarySouth}</strong>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 print:border-slate-400">
                    <span className="text-[10px] uppercase font-bold text-slate-500 block">Sebelah Timur</span>
                    <strong>{data.spl.boundaryEast}</strong>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 print:border-slate-400">
                    <span className="text-[10px] uppercase font-bold text-slate-500 block">Sebelah Barat</span>
                    <strong>{data.spl.boundaryWest}</strong>
                  </div>
                </div>
              </div>

              <div className="text-xs sm:text-sm">
                <h4 className="font-black uppercase text-xs text-slate-900 dark:text-white mb-1 print:text-black">
                  Kondisi Awal Lapangan:
                </h4>
                <p>{data.spl.initialCondition}</p>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <h4 className="font-black uppercase text-slate-900 dark:text-white print:text-black">
                    Checklist Kesiapan Penyerahan Lahan
                  </h4>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {splReadyCount}/{data.spl.checklist.length} Siap
                  </span>
                </div>
                <div className="divide-y divide-slate-200 dark:divide-slate-700 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden print:border-slate-400">
                  {data.spl.checklist.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 flex items-start justify-between gap-3 bg-white dark:bg-slate-900 print:bg-white"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (!canEdit) return;
                          updateSPL({
                            checklist: data.spl.checklist.map((c) =>
                              c.id === item.id ? { ...c, ready: !c.ready } : c
                            ),
                          });
                        }}
                        className={`flex items-start gap-2.5 text-left ${canEdit ? 'cursor-pointer' : ''}`}
                      >
                        {item.ready ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <p className="font-semibold text-slate-800 dark:text-slate-200 print:text-black">
                            {item.label}
                          </p>
                          {item.note && (
                            <p className="text-[11px] text-slate-500 mt-0.5">{item.note}</p>
                          )}
                        </div>
                      </button>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          item.ready
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {item.ready ? 'Siap' : 'Pending'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {data.spl.notes && (
                <div className="p-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-xs print:bg-white print:border-slate-400">
                  <strong>Catatan:</strong> {data.spl.notes}
                </div>
              )}

              {renderSignatureGrid(
                'spl',
                data.spl.letterNumber,
                data.spl.ownerSignature,
                data.spl.contractorSignature,
                data.spl.mkSignature
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: ADDENDUM & CCO ==================== */}
      {activeSubTab === 'addendums' && (
        <AddendumCCOTab
          project={project}
          workItems={workItems}
          contractRef={data.contractDraft.documentNumber}
          signedCity={data.contractDraft.signedCity}
          addendums={data.addendums || []}
          userRole={userRole}
          activeUserName={activeUserName}
          onUpdateAddendums={(nextAddendums, auditTitle, auditDetail) => {
            commitUpdate({ ...data, addendums: nextAddendums }, auditTitle, auditDetail);
          }}
          onApplyAddendumToProject={onApplyAddendumToProject}
          onAddAuditLog={onAddAuditLog}
        />
      )}

      {/* Attached Original Draft Contract PDF Modal */}
      {showPdfModal && (
        <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Pratinjau PDF Draft Kontrak Asli
                </h3>
                <p className="text-[11px] text-slate-500 font-mono">
                  {data.contractDraft.documentNumber}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={DRAFT_CONTRACT_PDF_PATH}
                  download
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold"
                >
                  Unduh PDF
                </a>
                <button
                  type="button"
                  onClick={() => setShowPdfModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <iframe
              src={DRAFT_CONTRACT_PDF_PATH}
              title="Draft Kontrak Asli PDF"
              className="w-full flex-1 bg-slate-100 dark:bg-slate-950"
            />
          </div>
        </div>
      )}
    </div>
  );
};
