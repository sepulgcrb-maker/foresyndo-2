import React, { useMemo, useState } from 'react';
import {
  HardHat,
  ShieldCheck,
  AlertTriangle,
  Plus,
  Edit3,
  Trash2,
  Download,
  CheckCircle2,
  XCircle,
  Search,
  X,
  Save,
  Flame,
  Send,
  Clock,
  CheckSquare,
  Square,
} from 'lucide-react';
import {
  HSEDataBundle,
  HSEInspectionItem,
  HSEInspectionStatus,
  HSEInspectionType,
  HSESeverity,
  ProjectInfo,
  PTWChecklistItem,
  PTWPermitItem,
  PTWStatus,
  PTWWorkType,
  UserRole,
} from '../../types';
import { DRAFT_CONTRACT_META } from '../../data/contractTermsData';
import { QRSignature } from '../common/QRSignature';
import { confirmAction, showToast } from '../common/AppDialogHost';
import { generateHSEPDF } from '../../utils/operationsPdfExporter';

interface HSESafetyHubProps {
  project: ProjectInfo;
  hseData: HSEDataBundle;
  userRole: UserRole;
  activeUserName?: string;
  onUpdateHSEData: (next: HSEDataBundle, auditTitle: string, auditDetail: string) => void;
  onAddAuditLog?: (action: string, details: string) => void;
}

const DEFAULT_PTW_CHECKLIST: PTWChecklistItem[] = [
  { id: 'chk-1', label: 'APD lengkap (helm, rompi, sepatu safety, body harness bila perlu)', checked: false },
  { id: 'chk-2', label: 'Barikade area kerja, rambu peringatan & jalur evakuasi jelas', checked: false },
  { id: 'chk-3', label: 'Isolasi sumber energi / LOTO atau pemeriksaan kabel listrik aman', checked: false },
  { id: 'chk-4', label: 'APAR & kotak P3K tersedia dalam jarak jangkau kerja', checked: false },
  { id: 'chk-5', label: 'Pengawas K3 / Safety Officer standby selama pekerjaan berlangsung', checked: false },
];

function fmtDateID(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function severityBadge(sev: HSESeverity): string {
  if (sev === 'Kritis') return 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30';
  if (sev === 'Tinggi') return 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30';
  if (sev === 'Sedang') return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30';
  return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
}

function ptwBadge(status: PTWStatus): string {
  if (status === 'Aktif' || status === 'Disetujui MK') {
    return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
  }
  if (status === 'Ditolak') return 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30';
  if (status === 'Ditutup') return 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30';
  if (status === 'Diajukan') return 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30';
  return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30';
}

export const HSESafetyHub: React.FC<HSESafetyHubProps> = ({
  project,
  hseData,
  userRole,
  activeUserName,
  onUpdateHSEData,
  onAddAuditLog,
}) => {
  const isOwner = userRole === 'Owner' || userRole === 'Direktur';
  const isMK = userRole === 'Konsultan';
  const isContractor = userRole === 'Kontraktor' || userRole === 'Site Manager';
  const isAdmin = userRole === 'Admin';
  const canEdit = isOwner || isMK || isContractor || isAdmin;

  const [subTab, setSubTab] = useState<'inspections' | 'permits'>('inspections');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('Semua');

  // Inspection Modal
  const [inspModalOpen, setInspModalOpen] = useState(false);
  const [editingInspId, setEditingInspId] = useState<string | null>(null);
  const [inspDate, setInspDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [inspType, setInspType] = useState<HSEInspectionType>('Inspeksi APD');
  const [inspTitle, setInspTitle] = useState('');
  const [inspLocation, setInspLocation] = useState('');
  const [inspDesc, setInspDesc] = useState('');
  const [inspApd, setInspApd] = useState<string>('95');
  const [inspParticipants, setInspParticipants] = useState<string>('');
  const [inspSeverity, setInspSeverity] = useState<HSESeverity>('Rendah');
  const [inspStatus, setInspStatus] = useState<HSEInspectionStatus>('Terbuka');
  const [inspAction, setInspAction] = useState('');

  // PTW Modal
  const [ptwModalOpen, setPtwModalOpen] = useState(false);
  const [editingPtwId, setEditingPtwId] = useState<string | null>(null);
  const [ptwNumber, setPtwNumber] = useState('');
  const [ptwWorkType, setPtwWorkType] = useState<PTWWorkType>('Kerja di Ketinggian');
  const [ptwLocation, setPtwLocation] = useState('');
  const [ptwDesc, setPtwDesc] = useState('');
  const [ptwStartDate, setPtwStartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [ptwEndDate, setPtwEndDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [ptwStartTime, setPtwStartTime] = useState('08:00');
  const [ptwEndTime, setPtwEndTime] = useState('17:00');
  const [ptwWorkers, setPtwWorkers] = useState('6');
  const [ptwHazards, setPtwHazards] = useState('');
  const [ptwControls, setPtwControls] = useState('');
  const [ptwChecklist, setPtwChecklist] = useState<PTWChecklistItem[]>(DEFAULT_PTW_CHECKLIST);

  const inspections = hseData.inspections || [];
  const permits = hseData.permits || [];

  const stats = useMemo(() => {
    const baseDate = hseData.lastIncidentDate || project.startDate || new Date().toISOString().split('T')[0];
    const zeroAccidentDays = Math.max(
      0,
      Math.floor((Date.now() - new Date(`${baseDate}T00:00:00`).getTime()) / 86400000)
    );
    const apdList = inspections.filter((i) => typeof i.apdCompliancePercent === 'number');
    const avgApd = apdList.length
      ? Math.round(apdList.reduce((s, i) => s + (i.apdCompliancePercent || 0), 0) / apdList.length)
      : 100;
    const openIncidents = inspections.filter(
      (i) => (i.type === 'Insiden Kerja' || i.type === 'Near Miss') && i.status !== 'Selesai'
    ).length;
    const activePermits = permits.filter((p) => p.status === 'Aktif' || p.status === 'Disetujui MK').length;
    const pendingPermits = permits.filter((p) => p.status === 'Draft' || p.status === 'Diajukan').length;
    return { zeroAccidentDays, baseDate, avgApd, openIncidents, activePermits, pendingPermits };
  }, [hseData.lastIncidentDate, project.startDate, inspections, permits]);

  const filteredInspections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inspections.filter((it) => {
      if (typeFilter !== 'Semua' && it.type !== typeFilter) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        it.location.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q) ||
        it.inspector.toLowerCase().includes(q)
      );
    });
  }, [inspections, typeFilter, searchQuery]);

  const filteredPermits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return permits.filter((p) => {
      if (typeFilter !== 'Semua' && p.status !== typeFilter) return false;
      if (!q) return true;
      return (
        p.number.toLowerCase().includes(q) ||
        p.workType.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [permits, typeFilter, searchQuery]);

  const openCreateInsp = () => {
    setEditingInspId(null);
    setInspDate(new Date().toISOString().split('T')[0]);
    setInspType('Inspeksi APD');
    setInspTitle('');
    setInspLocation('');
    setInspDesc('');
    setInspApd('95');
    setInspParticipants('');
    setInspSeverity('Rendah');
    setInspStatus('Terbuka');
    setInspAction('');
    setInspModalOpen(true);
  };

  const openEditInsp = (item: HSEInspectionItem) => {
    setEditingInspId(item.id);
    setInspDate(item.date);
    setInspType(item.type);
    setInspTitle(item.title);
    setInspLocation(item.location);
    setInspDesc(item.description);
    setInspApd(item.apdCompliancePercent !== undefined ? String(item.apdCompliancePercent) : '');
    setInspParticipants(item.participantsCount !== undefined ? String(item.participantsCount) : '');
    setInspSeverity(item.severity);
    setInspStatus(item.status);
    setInspAction(item.correctiveAction || '');
    setInspModalOpen(true);
  };

  const handleSaveInsp = () => {
    if (!inspTitle.trim() || !inspLocation.trim()) {
      showToast('Judul temuan dan lokasi wajib diisi.', 'warning');
      return;
    }
    const apdNum = inspType === 'Inspeksi APD' && inspApd !== '' ? Math.min(100, Math.max(0, Number(inspApd) || 0)) : undefined;
    const partNum = inspType === 'Toolbox Meeting' && inspParticipants !== '' ? Math.max(0, Number(inspParticipants) || 0) : undefined;
    const nowIso = new Date().toISOString();

    let nextLastIncident = hseData.lastIncidentDate;
    if (inspType === 'Insiden Kerja' && (!nextLastIncident || inspDate > nextLastIncident)) {
      nextLastIncident = inspDate;
    }

    if (editingInspId) {
      const nextInspections = inspections.map((i) =>
        i.id === editingInspId
          ? {
              ...i,
              date: inspDate,
              type: inspType,
              title: inspTitle.trim(),
              location: inspLocation.trim(),
              description: inspDesc.trim(),
              apdCompliancePercent: apdNum,
              participantsCount: partNum,
              severity: inspSeverity,
              status: inspStatus,
              correctiveAction: inspAction.trim(),
              updatedAt: nowIso,
            }
          : i
      );
      onUpdateHSEData(
        { ...hseData, inspections: nextInspections, lastIncidentDate: nextLastIncident },
        'Edit Log K3 / SMKK',
        `Memperbarui catatan K3 "${inspTitle.trim()}" (${inspType}).`
      );
      showToast('Log inspeksi K3 diperbarui.', 'success');
    } else {
      const created: HSEInspectionItem = {
        id: `HSE-${Date.now()}`,
        date: inspDate,
        type: inspType,
        title: inspTitle.trim(),
        location: inspLocation.trim(),
        description: inspDesc.trim(),
        apdCompliancePercent: apdNum,
        participantsCount: partNum,
        severity: inspSeverity,
        status: inspStatus,
        inspector: activeUserName || userRole,
        correctiveAction: inspAction.trim(),
        updatedAt: nowIso,
      };
      onUpdateHSEData(
        { ...hseData, inspections: [created, ...inspections], lastIncidentDate: nextLastIncident },
        'Tambah Log K3 / SMKK',
        `Mencatat ${created.type}: "${created.title}" di ${created.location}.`
      );
      showToast('Log inspeksi K3 berhasil ditambahkan.', 'success');
    }
    setInspModalOpen(false);
  };

  const handleDeleteInsp = async (item: HSEInspectionItem) => {
    const ok = await confirmAction(`Hapus catatan K3 "${item.title}"?`, {
      title: 'Hapus Log K3',
      confirmLabel: 'Ya, Hapus',
      danger: true,
    });
    if (!ok) return;
    onUpdateHSEData(
      { ...hseData, inspections: inspections.filter((i) => i.id !== item.id) },
      'Hapus Log K3 / SMKK',
      `Menghapus log K3 "${item.title}".`
    );
    showToast('Log inspeksi K3 dihapus.', 'success');
  };

  const openCreatePtw = () => {
    const seq = String(permits.length + 1).padStart(3, '0');
    const year = new Date().getFullYear();
    setEditingPtwId(null);
    setPtwNumber(`${seq}/PTW-K3/FGI-BKS/${year}`);
    setPtwWorkType('Kerja di Ketinggian');
    setPtwLocation('');
    setPtwDesc('');
    const today = new Date().toISOString().split('T')[0];
    setPtwStartDate(today);
    setPtwEndDate(today);
    setPtwStartTime('08:00');
    setPtwEndTime('17:00');
    setPtwWorkers('6');
    setPtwHazards('Risiko jatuh dari ketinggian, kejatuhan material, angin kencang');
    setPtwControls('Full body harness double lanyard, scaffolding tersertifikasi, jaring pengaman & barikade area bawah');
    setPtwChecklist(DEFAULT_PTW_CHECKLIST.map((c) => ({ ...c, checked: false })));
    setPtwModalOpen(true);
  };

  const openEditPtw = (p: PTWPermitItem) => {
    setEditingPtwId(p.id);
    setPtwNumber(p.number);
    setPtwWorkType(p.workType);
    setPtwLocation(p.location);
    setPtwDesc(p.description);
    setPtwStartDate(p.startDate);
    setPtwEndDate(p.endDate);
    setPtwStartTime(p.startTime);
    setPtwEndTime(p.endTime);
    setPtwWorkers(String(p.workersCount));
    setPtwHazards(p.hazards);
    setPtwControls(p.controls);
    setPtwChecklist(p.checklist.length ? p.checklist : DEFAULT_PTW_CHECKLIST);
    setPtwModalOpen(true);
  };

  const handleSavePtw = () => {
    if (!ptwNumber.trim() || !ptwLocation.trim()) {
      showToast('Nomor PTW dan lokasi pekerjaan wajib diisi.', 'warning');
      return;
    }
    const nowIso = new Date().toISOString();
    const ownerName = project.director || DRAFT_CONTRACT_META.ownerDirector || 'HASANUDIN';
    const contractorName =
      project.contractorProfile?.management?.director ||
      DRAFT_CONTRACT_META.contractorDirector ||
      'Ir. SUHADI';
    const mkName = project.consultantMK || 'SAEPUL ANWAR';

    if (editingPtwId) {
      const nextPermits = permits.map((p) =>
        p.id === editingPtwId
          ? {
              ...p,
              number: ptwNumber.trim(),
              workType: ptwWorkType,
              location: ptwLocation.trim(),
              description: ptwDesc.trim(),
              startDate: ptwStartDate,
              endDate: ptwEndDate,
              startTime: ptwStartTime,
              endTime: ptwEndTime,
              workersCount: Math.max(1, Number(ptwWorkers) || 1),
              hazards: ptwHazards.trim(),
              controls: ptwControls.trim(),
              checklist: ptwChecklist,
              updatedAt: nowIso,
            }
          : p
      );
      onUpdateHSEData(
        { ...hseData, permits: nextPermits },
        'Edit Surat Izin Kerja (PTW)',
        `Memperbarui PTW ${ptwNumber.trim()} (${ptwWorkType}).`
      );
      showToast('Surat Izin Kerja (PTW) diperbarui.', 'success');
    } else {
      const created: PTWPermitItem = {
        id: `PTW-${Date.now()}`,
        number: ptwNumber.trim(),
        workType: ptwWorkType,
        location: ptwLocation.trim(),
        description: ptwDesc.trim() || `Pekerjaan berisiko: ${ptwWorkType}`,
        startDate: ptwStartDate,
        endDate: ptwEndDate,
        startTime: ptwStartTime,
        endTime: ptwEndTime,
        workersCount: Math.max(1, Number(ptwWorkers) || 1),
        hazards: ptwHazards.trim(),
        controls: ptwControls.trim(),
        checklist: ptwChecklist,
        status: 'Draft',
        requestedBy: activeUserName || userRole,
        contractorSignature: {
          signed: false,
          name: contractorName,
          position: 'Pelaksana / Safety Officer',
        },
        mkSignature: {
          signed: false,
          name: mkName,
          position: 'Konsultan MK / Verifikator K3',
        },
        ownerSignature: {
          signed: false,
          name: ownerName,
          position: 'Pemberi Tugas / Owner',
        },
        updatedAt: nowIso,
      };
      onUpdateHSEData(
        { ...hseData, permits: [created, ...permits] },
        'Tambah Surat Izin Kerja (PTW)',
        `Membuat PTW baru ${created.number} (${created.workType}).`
      );
      showToast('Draft Surat Izin Kerja (PTW) berhasil dibuat.', 'success');
    }
    setPtwModalOpen(false);
  };

  const handleDeletePtw = async (p: PTWPermitItem) => {
    const ok = await confirmAction(`Hapus Surat Izin Kerja ${p.number}?`, {
      title: 'Hapus PTW',
      confirmLabel: 'Ya, Hapus',
      danger: true,
    });
    if (!ok) return;
    onUpdateHSEData(
      { ...hseData, permits: permits.filter((x) => x.id !== p.id) },
      'Hapus Surat Izin Kerja (PTW)',
      `Menghapus PTW ${p.number}.`
    );
    showToast('PTW berhasil dihapus.', 'success');
  };

  const handlePtwStatus = (p: PTWPermitItem, status: PTWStatus) => {
    const nowText = new Date().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const nextPermits = permits.map((item) => {
      if (item.id !== p.id) return item;
      const patch: Partial<PTWPermitItem> = { status, updatedAt: new Date().toISOString() };
      if (status === 'Diajukan' && !item.contractorSignature.signed) {
        patch.contractorSignature = { ...item.contractorSignature, signed: true, signedAt: nowText };
      }
      if ((status === 'Disetujui MK' || status === 'Aktif') && !item.mkSignature.signed) {
        patch.mkSignature = { ...item.mkSignature, signed: true, signedAt: nowText };
      }
      if (status === 'Ditutup' && !item.ownerSignature.signed && (isOwner || isAdmin)) {
        patch.ownerSignature = { ...item.ownerSignature, signed: true, signedAt: nowText };
      }
      return { ...item, ...patch };
    });
    onUpdateHSEData(
      { ...hseData, permits: nextPermits },
      'Status PTW Diperbarui',
      `PTW ${p.number} diubah menjadi "${status}".`
    );
    showToast(`Status PTW diperbarui menjadi ${status}.`, 'success');
  };

  const handleExportPDF = () => {
    try {
      generateHSEPDF(project, hseData);
      onAddAuditLog?.('Ekspor PDF K3 / SMKK', `Mengunduh laporan K3, APD & PTW proyek ${project.name}.`);
      showToast('PDF Laporan K3 / SMKK & PTW berhasil diekspor.', 'success');
    } catch (err) {
      console.error('Gagal ekspor PDF K3:', err);
      showToast('Gagal mengekspor PDF K3 / SMKK.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <HardHat className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              K3 / SMKK &amp; Surat Izin Kerja (PTW)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pemantauan kepatuhan APD, log inspeksi K3, insiden/near-miss, dan perizinan pekerjaan berisiko tinggi tersinkronisasi Supabase.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportPDF}
            className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Download className="w-3.5 h-3.5" /> Ekspor PDF K3
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => (subTab === 'inspections' ? openCreateInsp() : openCreatePtw())}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              {subTab === 'inspections' ? 'Catat Inspeksi K3' : 'Buat PTW Baru'}
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Zero Accident
          </span>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {stats.zeroAccidentDays} Hari
          </p>
          <span className="text-[10px] text-slate-400">Sejak {fmtDateID(stats.baseDate)}</span>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
            <HardHat className="w-3.5 h-3.5 text-sky-500" /> Kepatuhan APD
          </span>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
            {stats.avgApd}%
          </p>
          <span className="text-[10px] text-slate-400">Rata-rata inspeksi lapangan</span>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-amber-500" /> PTW Aktif
          </span>
          <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
            {stats.activePermits}
          </p>
          <span className="text-[10px] text-slate-400">{stats.pendingPermits} menunggu persetujuan</span>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-500" /> Insiden Terbuka
          </span>
          <p className={`text-2xl font-black mt-1 tabular-nums ${stats.openIncidents > 0 ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {stats.openIncidents}
          </p>
          <span className="text-[10px] text-slate-400">Insiden / Near Miss aktif</span>
        </div>
      </div>

      {/* Sub-Tabs & Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-bold self-start">
          <button
            type="button"
            onClick={() => {
              setSubTab('inspections');
              setTypeFilter('Semua');
            }}
            className={`px-4 py-2 rounded-lg cursor-pointer transition-all ${
              subTab === 'inspections'
                ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Inspeksi K3 &amp; Insiden ({inspections.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('permits');
              setTypeFilter('Semua');
            }}
            className={`px-4 py-2 rounded-lg cursor-pointer transition-all ${
              subTab === 'permits'
                ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Surat Izin Kerja / PTW ({permits.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={subTab === 'inspections' ? 'Cari log K3...' : 'Cari nomor/jenis PTW...'}
              className="pl-8 pr-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
          >
            <option value="Semua">Semua</option>
            {subTab === 'inspections' ? (
              <>
                <option value="Inspeksi APD">Inspeksi APD</option>
                <option value="Inspeksi Area">Inspeksi Area</option>
                <option value="Toolbox Meeting">Toolbox Meeting</option>
                <option value="Near Miss">Near Miss</option>
                <option value="Insiden Kerja">Insiden Kerja</option>
              </>
            ) : (
              <>
                <option value="Draft">Draft</option>
                <option value="Diajukan">Diajukan</option>
                <option value="Disetujui MK">Disetujui MK</option>
                <option value="Aktif">Aktif</option>
                <option value="Ditutup">Ditutup</option>
                <option value="Ditolak">Ditolak</option>
              </>
            )}
          </select>
        </div>
      </div>

      {/* Tab Content 1: Inspections */}
      {subTab === 'inspections' && (
        filteredInspections.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
            <HardHat className="w-9 h-9 text-slate-400 mx-auto" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
              Belum ada log inspeksi K3 / SMKK tercatat
            </p>
            <p className="text-xs text-slate-500">
              Klik &ldquo;Catat Inspeksi K3&rdquo; untuk merekam pengecekan APD, toolbox meeting, near-miss, atau insiden lapangan.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredInspections.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-start justify-between gap-3"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                      {item.type}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${severityBadge(item.severity)}`}>
                      Risiko: {item.severity}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        item.status === 'Selesai'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : item.status === 'Proses Perbaikan'
                          ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {item.status}
                    </span>
                    {item.apdCompliancePercent !== undefined && (
                      <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400 text-[10px] font-bold">
                        APD {item.apdCompliancePercent}%
                      </span>
                    )}
                    {item.participantsCount !== undefined && (
                      <span className="px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-600 dark:text-violet-400 text-[10px] font-bold">
                        {item.participantsCount} Peserta
                      </span>
                    )}
                  </div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">{item.title}</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{item.description || '-'}</p>
                  {item.correctiveAction && (
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                      <strong>Tindak Lanjut:</strong> {item.correctiveAction}
                    </p>
                  )}
                  <p className="text-[10px] text-slate-400">
                    {fmtDateID(item.date)} • Lokasi: {item.location} • Pemeriksa: {item.inspector}
                  </p>
                </div>
                {canEdit && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditInsp(item)}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-sky-500/15 text-slate-600 dark:text-slate-300 hover:text-sky-500 cursor-pointer"
                      title="Edit log"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteInsp(item)}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-500/15 text-slate-600 dark:text-slate-300 hover:text-rose-500 cursor-pointer"
                      title="Hapus log"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      )}

      {/* Tab Content 2: PTW */}
      {subTab === 'permits' && (
        filteredPermits.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
            <Flame className="w-9 h-9 text-slate-400 mx-auto" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
              Belum ada Surat Izin Kerja (PTW) tercatat
            </p>
            <p className="text-xs text-slate-500">
              Buat PTW untuk pekerjaan berisiko tinggi (ketinggian, las/panas, galian dalam, crane, atau listrik tegangan).
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredPermits.map((p) => {
              const checkedCount = p.checklist.filter((c) => c.checked).length;
              return (
                <div
                  key={p.id}
                  className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-black text-amber-600 dark:text-amber-400">
                          {p.number}
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${ptwBadge(p.status)}`}>
                          {p.status}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">
                          {p.workType}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500">
                          Checklist: {checkedCount}/{p.checklist.length} siap
                        </span>
                      </div>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white">{p.description}</h4>
                      <p className="text-[11px] text-slate-500">
                        Lokasi: <strong>{p.location}</strong> • Berlaku: {fmtDateID(p.startDate)} – {fmtDateID(p.endDate)} ({p.startTime}–{p.endTime}) • {p.workersCount} pekerja
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {(isContractor || isAdmin) && p.status === 'Draft' && (
                        <button
                          type="button"
                          onClick={() => handlePtwStatus(p, 'Diajukan')}
                          className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3 h-3" /> Ajukan ke MK
                        </button>
                      )}
                      {(isMK || isAdmin) && (p.status === 'Draft' || p.status === 'Diajukan') && (
                        <>
                          <button
                            type="button"
                            onClick={() => handlePtwStatus(p, 'Aktif')}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Setujui &amp; Aktifkan
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePtwStatus(p, 'Ditolak')}
                            className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-500 hover:bg-rose-600 hover:text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-3 h-3" /> Tolak
                          </button>
                        </>
                      )}
                      {(isOwner || isMK || isAdmin) && (p.status === 'Aktif' || p.status === 'Disetujui MK') && (
                        <button
                          type="button"
                          onClick={() => handlePtwStatus(p, 'Ditutup')}
                          className="px-3 py-1.5 rounded-xl bg-slate-700 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Clock className="w-3 h-3" /> Tutup PTW
                        </button>
                      )}
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditPtw(p)}
                            className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:text-sky-500 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePtw(p)}
                            className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-rose-500/5 border border-rose-500/20">
                      <span className="text-[10px] font-bold uppercase text-rose-600 dark:text-rose-400">Potensi Bahaya</span>
                      <p className="mt-1 text-slate-700 dark:text-slate-300">{p.hazards || '-'}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
                      <span className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">Pengendalian Risiko</span>
                      <p className="mt-1 text-slate-700 dark:text-slate-300">{p.controls || '-'}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                    {[
                      { label: 'Pelaksana / Safety', entry: p.contractorSignature, role: 'Kontraktor' },
                      { label: 'Verifikasi / Konsultan MK', entry: p.mkSignature, role: 'Konsultan MK' },
                      { label: 'Mengetahui / Owner', entry: p.ownerSignature, role: 'Owner' },
                    ].map((s) => (
                      <div key={s.label} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 flex flex-col items-center text-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase text-slate-500">{s.label}</span>
                        {s.entry.signed ? (
                          <QRSignature role={s.role} name={s.entry.name} docRef={p.number} signedAt={s.entry.signedAt} size={48} badgeLabel="Sah QR" />
                        ) : (
                          <div className="h-[52px] flex items-center text-[10px] text-slate-400 italic">Menunggu persetujuan</div>
                        )}
                        <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">{s.entry.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Inspection Modal */}
      {inspModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-black text-sm">{editingInspId ? 'Edit Log Inspeksi K3' : 'Catat Log K3 / SMKK'}</h3>
              <button type="button" onClick={() => setInspModalOpen(false)} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Tanggal</label>
                  <input type="date" value={inspDate} onChange={(e) => setInspDate(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Jenis Aktivitas</label>
                  <select value={inspType} onChange={(e) => setInspType(e.target.value as HSEInspectionType)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <option value="Inspeksi APD">Inspeksi APD</option>
                    <option value="Inspeksi Area">Inspeksi Area</option>
                    <option value="Toolbox Meeting">Toolbox Meeting</option>
                    <option value="Near Miss">Near Miss</option>
                    <option value="Insiden Kerja">Insiden Kerja</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Judul / Temuan Utama</label>
                <input type="text" value={inspTitle} onChange={(e) => setInspTitle(e.target.value)} placeholder="Contoh: Pemeriksaan APD pekerjaan pengecoran kolom L2" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Lokasi / Zona</label>
                  <input type="text" value={inspLocation} onChange={(e) => setInspLocation(e.target.value)} placeholder="Contoh: Zona B Lantai 2" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                </div>
                {inspType === 'Inspeksi APD' ? (
                  <div>
                    <label className="block font-semibold mb-1">Kepatuhan APD (%)</label>
                    <input type="number" min={0} max={100} value={inspApd} onChange={(e) => setInspApd(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                  </div>
                ) : inspType === 'Toolbox Meeting' ? (
                  <div>
                    <label className="block font-semibold mb-1">Jumlah Peserta</label>
                    <input type="number" min={0} value={inspParticipants} onChange={(e) => setInspParticipants(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold mb-1">Tingkat Risiko</label>
                    <select value={inspSeverity} onChange={(e) => setInspSeverity(e.target.value as HSESeverity)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      <option value="Rendah">Rendah</option>
                      <option value="Sedang">Sedang</option>
                      <option value="Tinggi">Tinggi</option>
                      <option value="Kritis">Kritis</option>
                    </select>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Tingkat Risiko</label>
                  <select value={inspSeverity} onChange={(e) => setInspSeverity(e.target.value as HSESeverity)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <option value="Rendah">Rendah</option>
                    <option value="Sedang">Sedang</option>
                    <option value="Tinggi">Tinggi</option>
                    <option value="Kritis">Kritis</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Status</label>
                  <select value={inspStatus} onChange={(e) => setInspStatus(e.target.value as HSEInspectionStatus)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <option value="Terbuka">Terbuka</option>
                    <option value="Proses Perbaikan">Proses Perbaikan</option>
                    <option value="Selesai">Selesai</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Deskripsi Temuan</label>
                <textarea rows={2} value={inspDesc} onChange={(e) => setInspDesc(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Tindakan Perbaikan / Mitigasi</label>
                <input type="text" value={inspAction} onChange={(e) => setInspAction(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button type="button" onClick={() => setInspModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer">Batal</button>
              <button type="button" onClick={handleSaveInsp} className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <Save className="w-3.5 h-3.5" /> Simpan Log K3
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PTW Modal */}
      {ptwModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-black text-sm">{editingPtwId ? 'Edit Surat Izin Kerja (PTW)' : 'Buat Surat Izin Kerja (PTW)'}</h3>
              <button type="button" onClick={() => setPtwModalOpen(false)} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Nomor PTW</label>
                  <input type="text" value={ptwNumber} onChange={(e) => setPtwNumber(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Jenis Pekerjaan Berisiko</label>
                  <select value={ptwWorkType} onChange={(e) => setPtwWorkType(e.target.value as PTWWorkType)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <option value="Kerja di Ketinggian">Kerja di Ketinggian</option>
                    <option value="Pekerjaan Panas / Las">Pekerjaan Panas / Las</option>
                    <option value="Galian Dalam">Galian Dalam</option>
                    <option value="Listrik Tegangan">Listrik Tegangan</option>
                    <option value="Angkat Berat / Crane">Angkat Berat / Crane</option>
                    <option value="Ruang Terbatas">Ruang Terbatas</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Lokasi Kerja</label>
                  <input type="text" value={ptwLocation} onChange={(e) => setPtwLocation(e.target.value)} placeholder="Contoh: Rangka Atap Baja As A-D" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Jumlah Pekerja</label>
                  <input type="number" min={1} value={ptwWorkers} onChange={(e) => setPtwWorkers(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Uraian Pekerjaan</label>
                <input type="text" value={ptwDesc} onChange={(e) => setPtwDesc(e.target.value)} placeholder="Contoh: Pemasangan gording & pengelasan sambungan rafter" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Tgl Mulai</label>
                  <input type="date" value={ptwStartDate} onChange={(e) => setPtwStartDate(e.target.value)} className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Tgl Selesai</label>
                  <input type="date" value={ptwEndDate} onChange={(e) => setPtwEndDate(e.target.value)} className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Jam Mulai</label>
                  <input type="time" value={ptwStartTime} onChange={(e) => setPtwStartTime(e.target.value)} className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Jam Selesai</label>
                  <input type="time" value={ptwEndTime} onChange={(e) => setPtwEndTime(e.target.value)} className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Potensi Bahaya</label>
                  <textarea rows={2} value={ptwHazards} onChange={(e) => setPtwHazards(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Pengendalian &amp; Mitigasi</label>
                  <textarea rows={2} value={ptwControls} onChange={(e) => setPtwControls(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
                <p className="font-bold text-[11px] uppercase text-slate-600 dark:text-slate-300">Checklist Persyaratan Keselamatan</p>
                {ptwChecklist.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      setPtwChecklist((prev) =>
                        prev.map((x) => (x.id === c.id ? { ...x, checked: !x.checked } : x))
                      )
                    }
                    className="w-full flex items-center gap-2 text-left cursor-pointer hover:text-amber-600"
                  >
                    {c.checked ? (
                      <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button type="button" onClick={() => setPtwModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer">Batal</button>
              <button type="button" onClick={handleSavePtw} className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <Save className="w-3.5 h-3.5" /> Simpan PTW
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
