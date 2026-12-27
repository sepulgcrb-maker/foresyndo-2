import React, { useMemo, useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  Download,
  CheckCircle2,
  XCircle,
  Clock,
  FileDiff,
  CalendarPlus,
  TrendingUp,
  TrendingDown,
  Send,
  ShieldCheck,
  X,
  Save,
  RefreshCw,
  Search,
  Link2,
} from 'lucide-react';
import {
  AddendumLineItem,
  AddendumStatus,
  AddendumType,
  ContractAddendumItem,
  ProjectInfo,
  UserRole,
  WorkItem,
} from '../../types';
import { DRAFT_CONTRACT_META } from '../../data/contractTermsData';
import { DETAILED_RAB_ITEMS } from '../../data/rabData';
import { formatIDR } from '../../utils/calculations';
import { QRSignature } from '../common/QRSignature';
import { confirmAction, showToast } from '../common/AppDialogHost';
import { generateAddendumPDF } from '../../utils/legalPdfExporter';

interface AddendumCCOTabProps {
  project: ProjectInfo;
  workItems?: WorkItem[];
  contractRef: string;
  signedCity: string;
  addendums: ContractAddendumItem[];
  userRole: UserRole;
  activeUserName?: string;
  onUpdateAddendums: (next: ContractAddendumItem[], auditTitle: string, auditDetail: string) => void;
  onApplyAddendumToProject?: (addendum: ContractAddendumItem) => void;
  onAddAuditLog?: (action: string, details: string) => void;
}

function addDaysToIsoDate(isoDate: string, days: number): string {
  if (!isoDate || !days) return isoDate;
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  parsed.setDate(parsed.getDate() + days);
  return parsed.toISOString().split('T')[0];
}

function diffDaysIso(baseIso: string, targetIso: string): number {
  if (!baseIso || !targetIso) return 0;
  const a = new Date(`${baseIso}T00:00:00`);
  const b = new Date(`${targetIso}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

function computeFinalVolume(
  originalVolume: number | undefined,
  changeKind: 'Tambah' | 'Kurang',
  deltaVolume: number
): number | undefined {
  if (originalVolume === undefined || !Number.isFinite(originalVolume)) return undefined;
  const next = changeKind === 'Tambah' ? originalVolume + deltaVolume : originalVolume - deltaVolume;
  return Math.max(0, Number(next.toFixed(4)));
}

function formatDateID(isoDate?: string): string {
  if (!isoDate) return '-';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

function statusBadgeClass(status: AddendumStatus): string {
  if (status === 'Disetujui Owner') {
    return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
  }
  if (status === 'Ditolak') {
    return 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30';
  }
  if (status === 'Direview MK') {
    return 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30';
  }
  if (status === 'Diajukan Kontraktor') {
    return 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30';
  }
  return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30';
}

function calculateItemsDelta(items: AddendumLineItem[]): number {
  return items.reduce((sum, it) => {
    const subtotal = (Number(it.volume) || 0) * (Number(it.unitPrice) || 0);
    return sum + (it.changeKind === 'Tambah' ? subtotal : -subtotal);
  }, 0);
}

export const AddendumCCOTab: React.FC<AddendumCCOTabProps> = ({
  project,
  workItems = [],
  contractRef,
  signedCity,
  addendums,
  userRole,
  activeUserName,
  onUpdateAddendums,
  onApplyAddendumToProject,
  onAddAuditLog,
}) => {
  const isOwnerRole = userRole === 'Owner' || userRole === 'Direktur';
  const isMKRole = userRole === 'Konsultan';
  const isContractorRole = userRole === 'Kontraktor' || userRole === 'Site Manager';
  const isAdminRole = userRole === 'Admin';
  const canCreateOrEdit = isOwnerRole || isMKRole || isContractorRole || isAdminRole;

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(addendums[0]?.id || null);

  // Draft form state
  const [formNumber, setFormNumber] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formType, setFormType] = useState<AddendumType>('CCO (Kerja Tambah/Kurang)');
  const [formDate, setFormDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [formReason, setFormReason] = useState('');
  const [formTimeDelta, setFormTimeDelta] = useState<number>(0);
  const [formRecalculateTermin, setFormRecalculateTermin] = useState<boolean>(true);
  const [formNotes, setFormNotes] = useState('');
  const [formItems, setFormItems] = useState<AddendumLineItem[]>([]);

  // Source picker & new line item inputs
  const [pickerSource, setPickerSource] = useState<'RAB' | 'WorkItem' | 'Custom'>('RAB');
  const [pickerQuery, setPickerQuery] = useState('');
  const [selectedSourceRef, setSelectedSourceRef] = useState<string | undefined>(undefined);
  const [selectedOrigVol, setSelectedOrigVol] = useState<number | undefined>(undefined);
  const [newDesc, setNewDesc] = useState('');
  const [newKind, setNewKind] = useState<'Tambah' | 'Kurang'>('Tambah');
  const [newVol, setNewVol] = useState<string>('1');
  const [newUnit, setNewUnit] = useState('Ls');
  const [newPrice, setNewPrice] = useState<string>('');

  const filteredRabItems = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const list = q
      ? DETAILED_RAB_ITEMS.filter(
          (r) =>
            r.code.toLowerCase().includes(q) ||
            r.description.toLowerCase().includes(q) ||
            (r.category || '').toLowerCase().includes(q)
        )
      : DETAILED_RAB_ITEMS;
    return list.slice(0, 30);
  }, [pickerQuery]);

  const filteredWorkItems = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const list = q
      ? workItems.filter(
          (w) =>
            w.name.toLowerCase().includes(q) ||
            w.category.toLowerCase().includes(q) ||
            w.id.toLowerCase().includes(q) ||
            String(w.no).includes(q)
        )
      : workItems;
    return list.slice(0, 30);
  }, [pickerQuery, workItems]);

  const summary = useMemo(() => {
    const approved = addendums.filter((a) => a.status === 'Disetujui Owner');
    const netValue = approved.reduce((s, a) => s + a.valueDelta, 0);
    const totalDays = approved.reduce((s, a) => s + a.timeDeltaDays, 0);
    const pendingCount = addendums.filter(
      (a) => a.status === 'Draft' || a.status === 'Diajukan Kontraktor' || a.status === 'Direview MK'
    ).length;
    return { approvedCount: approved.length, netValue, totalDays, pendingCount };
  }, [addendums]);

  const liveDelta = useMemo(() => calculateItemsDelta(formItems), [formItems]);
  const projectedEndDate = useMemo(
    () => addDaysToIsoDate(project.targetEndDate, Number(formTimeDelta) || 0),
    [project.targetEndDate, formTimeDelta]
  );

  const resetPickerInputs = () => {
    setPickerQuery('');
    setSelectedSourceRef(undefined);
    setSelectedOrigVol(undefined);
    setNewDesc('');
    setNewVol('1');
    setNewUnit('Ls');
    setNewPrice('');
  };

  const openCreateModal = () => {
    const seq = String(addendums.length + 1).padStart(2, '0');
    const year = new Date().getFullYear();
    setEditingId(null);
    setFormNumber(`${seq}/ADD-CCO/FGI-BKS/${year}`);
    setFormTitle(`Addendum ${seq} — Penyesuaian Lingkup & Waktu`);
    setFormType('CCO (Kerja Tambah/Kurang)');
    setFormDate(new Date().toISOString().split('T')[0]);
    setFormReason('');
    setFormTimeDelta(0);
    setFormRecalculateTermin(true);
    setFormNotes('');
    setFormItems([]);
    setPickerSource('RAB');
    resetPickerInputs();
    setIsModalOpen(true);
  };

  const openEditModal = (item: ContractAddendumItem) => {
    if (item.appliedToProject) {
      showToast('Addendum yang sudah disinkronkan ke proyek tidak dapat diedit ulang.', 'warning');
      return;
    }
    setEditingId(item.id);
    setFormNumber(item.number);
    setFormTitle(item.title);
    setFormType(item.type);
    setFormDate(item.date);
    setFormReason(item.reason);
    setFormTimeDelta(item.timeDeltaDays);
    setFormRecalculateTermin(item.recalculateTermin ?? true);
    setFormNotes(item.notes || '');
    setFormItems(item.items);
    setPickerSource('RAB');
    resetPickerInputs();
    setIsModalOpen(true);
  };

  const handleSelectRabItem = (code: string) => {
    const found = DETAILED_RAB_ITEMS.find((r) => r.code === code);
    if (!found) return;
    setSelectedSourceRef(found.code);
    setSelectedOrigVol(found.volume);
    setNewDesc(found.description);
    setNewUnit(found.unit || 'Ls');
    setNewPrice(String(found.unitPrice || 0));
  };

  const handleSelectWorkItem = (id: string) => {
    const found = workItems.find((w) => w.id === id);
    if (!found) return;
    setSelectedSourceRef(found.id);
    setSelectedOrigVol(found.volumeTarget ?? 0);
    setNewDesc(found.name);
    setNewUnit(found.unit || 'Ls');
    setNewPrice('0');
  };

  const handleAddLineItem = () => {
    const vol = Number(newVol);
    const price = Number(newPrice);
    if (!newDesc.trim() || !Number.isFinite(vol) || vol <= 0 || !Number.isFinite(price) || price < 0) {
      showToast('Lengkapi uraian, volume (>0), dan harga satuan yang valid.', 'warning');
      return;
    }
    const line: AddendumLineItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      description: newDesc.trim(),
      changeKind: newKind,
      volume: vol,
      unit: newUnit.trim() || 'Ls',
      unitPrice: price,
      sourceType: pickerSource,
      sourceRef: pickerSource === 'Custom' ? undefined : selectedSourceRef,
      originalVolume: pickerSource === 'Custom' ? undefined : selectedOrigVol,
      finalVolume:
        pickerSource === 'Custom' ? undefined : computeFinalVolume(selectedOrigVol, newKind, vol),
    };
    setFormItems((prev) => [...prev, line]);
    resetPickerInputs();
  };

  const handleUpdateLineItem = (id: string, patch: Partial<AddendumLineItem>) => {
    setFormItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const merged: AddendumLineItem = { ...it, ...patch };
        merged.finalVolume = computeFinalVolume(
          merged.originalVolume,
          merged.changeKind,
          Number(merged.volume) || 0
        );
        return merged;
      })
    );
  };

  const handleSaveForm = () => {
    if (!formNumber.trim() || !formTitle.trim()) {
      showToast('Nomor dan judul Addendum wajib diisi.', 'warning');
      return;
    }
    const delta = calculateItemsDelta(formItems);
    const timeDelta = Number(formTimeDelta) || 0;
    const prevVal = project.contractValue;
    const prevEnd = project.targetEndDate;
    const newVal = Math.max(0, prevVal + delta);
    const newEnd = addDaysToIsoDate(prevEnd, timeDelta);

    const ownerName = project.director || DRAFT_CONTRACT_META.ownerDirector || 'HASANUDIN';
    const contractorName =
      project.contractorProfile?.management?.director ||
      DRAFT_CONTRACT_META.contractorDirector ||
      'Ir. SUHADI';
    const mkName = project.consultantMK || 'SAEPUL ANWAR';

    if (editingId) {
      const next = addendums.map((a) =>
        a.id === editingId
          ? {
              ...a,
              number: formNumber.trim(),
              title: formTitle.trim(),
              type: formType,
              date: formDate,
              reason: formReason.trim(),
              items: formItems,
              valueDelta: delta,
              timeDeltaDays: timeDelta,
              previousContractValue: prevVal,
              newContractValue: newVal,
              previousEndDate: prevEnd,
              newEndDate: newEnd,
              recalculateTermin: formRecalculateTermin,
              notes: formNotes.trim(),
              updatedAt: new Date().toISOString(),
            }
          : a
      );
      onUpdateAddendums(
        next,
        'Edit Addendum / CCO',
        `Memperbarui dokumen ${formNumber.trim()} (${formTitle.trim()}).`
      );
      showToast('Addendum / CCO berhasil diperbarui.', 'success');
    } else {
      const created: ContractAddendumItem = {
        id: `ADD-${Date.now()}`,
        number: formNumber.trim(),
        title: formTitle.trim(),
        type: formType,
        date: formDate,
        contractRef,
        reason: formReason.trim() || 'Penyesuaian kondisi lapangan sesuai Berita Acara Klarifikasi Teknis.',
        items: formItems,
        valueDelta: delta,
        timeDeltaDays: timeDelta,
        previousContractValue: prevVal,
        newContractValue: newVal,
        previousEndDate: prevEnd,
        newEndDate: newEnd,
        recalculateTermin: formRecalculateTermin,
        status: 'Draft',
        appliedToProject: false,
        notes: formNotes.trim(),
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
          position: 'Konsultan Manajemen Konstruksi',
        },
        updatedAt: new Date().toISOString(),
      };
      onUpdateAddendums(
        [created, ...addendums],
        'Tambah Addendum / CCO',
        `Membuat draft baru ${created.number} (${created.type}).`
      );
      setExpandedId(created.id);
      showToast('Draft Addendum / CCO baru berhasil ditambahkan.', 'success');
    }
    setIsModalOpen(false);
  };

  const handleDelete = async (item: ContractAddendumItem) => {
    if (item.appliedToProject) {
      showToast('Addendum yang sudah disinkronkan ke proyek tidak dapat dihapus.', 'warning');
      return;
    }
    const ok = await confirmAction(
      `Hapus dokumen "${item.number} — ${item.title}"? Tindakan ini tidak dapat dibatalkan.`,
      { title: 'Hapus Addendum / CCO', confirmLabel: 'Ya, Hapus', danger: true }
    );
    if (!ok) return;
    onUpdateAddendums(
      addendums.filter((a) => a.id !== item.id),
      'Hapus Addendum / CCO',
      `Menghapus dokumen ${item.number}.`
    );
    showToast('Addendum / CCO berhasil dihapus.', 'success');
  };

  const canSignSlot = (slot: 'ownerSignature' | 'contractorSignature' | 'mkSignature') => {
    if (isAdminRole) return true;
    if (slot === 'ownerSignature') return isOwnerRole;
    if (slot === 'contractorSignature') return isContractorRole;
    return isMKRole;
  };

  const handleToggleSign = (
    item: ContractAddendumItem,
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
    const entry = item[slot];
    const updatedEntry = entry.signed
      ? { ...entry, signed: false, signedAt: undefined }
      : { ...entry, signed: true, name: entry.name || activeUserName || userRole, signedAt: nowText };

    const next = addendums.map((a) =>
      a.id === item.id ? { ...a, [slot]: updatedEntry, updatedAt: new Date().toISOString() } : a
    );
    onUpdateAddendums(
      next,
      updatedEntry.signed ? 'TTD Addendum / CCO' : 'Batalkan TTD Addendum',
      `${updatedEntry.name} ${updatedEntry.signed ? 'menandatangani' : 'membatalkan TTD'} ${item.number}.`
    );
    showToast(
      updatedEntry.signed ? 'Tanda tangan QR Addendum tersimpan.' : 'Tanda tangan QR dibatalkan.',
      updatedEntry.signed ? 'success' : 'info'
    );
  };

  const handleTransitionStatus = (item: ContractAddendumItem, nextStatus: AddendumStatus) => {
    const next = addendums.map((a) =>
      a.id === item.id ? { ...a, status: nextStatus, updatedAt: new Date().toISOString() } : a
    );
    onUpdateAddendums(
      next,
      'Status Addendum / CCO',
      `Status ${item.number} diubah menjadi "${nextStatus}".`
    );
    showToast(`Status Addendum diperbarui menjadi ${nextStatus}.`, 'success');
  };

  const handleApproveAndSync = async (item: ContractAddendumItem) => {
    if (item.appliedToProject) {
      showToast('Addendum ini sudah disinkronkan sebelumnya.', 'info');
      return;
    }
    const deltaText =
      item.valueDelta === 0
        ? 'tidak berubah'
        : `${item.valueDelta > 0 ? '+' : '-'} ${formatIDR(Math.abs(item.valueDelta))}`;
    const timeText =
      item.timeDeltaDays === 0
        ? 'tidak berubah'
        : `${item.timeDeltaDays > 0 ? '+' : ''}${item.timeDeltaDays} hari kalender`;
    const workItemCount = item.items.filter((i) => i.sourceType === 'WorkItem' && i.sourceRef).length;
    const extraBullets = [
      item.recalculateTermin !== false && item.valueDelta !== 0
        ? '• Nilai Termin belum dibayar akan dihitung ulang secara proporsional'
        : null,
      workItemCount > 0 ? `• Target volume ${workItemCount} item jadwal kerja akan diperbarui` : null,
    ]
      .filter(Boolean)
      .join('\n');

    const ok = await confirmAction(
      `Setujui ${item.number} dan sinkronkan otomatis ke data proyek?\n• Perubahan nilai kontrak: ${deltaText}\n• Perubahan waktu selesai: ${timeText}${extraBullets ? `\n${extraBullets}` : ''}`,
      { title: 'Setujui & Sinkronkan Addendum', confirmLabel: 'Setujui & Sinkronkan' }
    );
    if (!ok) return;

    const nowIso = new Date().toISOString();
    const nowText = new Date().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const prevVal = project.contractValue;
    const prevEnd = project.targetEndDate;
    const syncedItem: ContractAddendumItem = {
      ...item,
      previousContractValue: prevVal,
      newContractValue: Math.max(0, prevVal + item.valueDelta),
      previousEndDate: prevEnd,
      newEndDate: addDaysToIsoDate(prevEnd, item.timeDeltaDays),
      status: 'Disetujui Owner',
      appliedToProject: true,
      appliedAt: nowIso,
      ownerSignature: item.ownerSignature.signed
        ? item.ownerSignature
        : {
            ...item.ownerSignature,
            signed: true,
            name: item.ownerSignature.name || activeUserName || userRole,
            signedAt: nowText,
          },
      updatedAt: nowIso,
    };

    const nextList = addendums.map((a) => (a.id === item.id ? syncedItem : a));
    onUpdateAddendums(
      nextList,
      'Addendum Disetujui & Disinkronkan',
      `${syncedItem.number} disetujui Owner. Nilai kontrak: ${formatIDR(prevVal)} → ${formatIDR(syncedItem.newContractValue)}, Target selesai: ${prevEnd} → ${syncedItem.newEndDate}.`
    );
    onApplyAddendumToProject?.(syncedItem);
    showToast('Addendum disetujui! Nilai kontrak & jadwal proyek otomatis diperbarui.', 'success');
  };

  const handleExportPDF = (item: ContractAddendumItem) => {
    try {
      generateAddendumPDF(project, item, signedCity);
      onAddAuditLog?.('Ekspor PDF Addendum', `Mengunduh PDF resmi ${item.number}.`);
      showToast(`PDF ${item.number} berhasil diekspor.`, 'success');
    } catch (err) {
      console.error('Gagal ekspor PDF addendum:', err);
      showToast('Gagal mengekspor PDF Addendum.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
            <FileDiff className="w-3.5 h-3.5 text-violet-500" /> Total Addendum
          </span>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
            {addendums.length}
          </p>
          <span className="text-[10px] text-slate-400">{summary.pendingCount} dalam proses review</span>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Disetujui Owner
          </span>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {summary.approvedCount}
          </p>
          <span className="text-[10px] text-slate-400">Tersinkron ke nilai &amp; jadwal</span>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
            {summary.netValue >= 0 ? (
              <TrendingUp className="w-3.5 h-3.5 text-amber-500" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5 text-emerald-500" />
            )}
            Akumulasi CCO
          </span>
          <p className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-1 tabular-nums">
            {summary.netValue >= 0 ? '+' : '-'} {formatIDR(Math.abs(summary.netValue))}
          </p>
          <span className="text-[10px] text-slate-400">Dari Addendum disetujui</span>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
            <CalendarPlus className="w-3.5 h-3.5 text-sky-500" /> Total EOT
          </span>
          <p className="text-2xl font-black text-sky-600 dark:text-sky-400 mt-1 tabular-nums">
            {summary.totalDays >= 0 ? `+${summary.totalDays}` : summary.totalDays} hari
          </p>
          <span className="text-[10px] text-slate-400">Selesai: {formatDateID(project.targetEndDate)}</span>
        </div>
      </div>

      {/* Header Action Bar */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            Daftar Addendum Kontrak, CCO (Kerja Tambah/Kurang) &amp; Perpanjangan Waktu (EOT)
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Alur persetujuan tiga pihak: Kontraktor mengajukan → Konsultan MK mereview → Owner menyetujui &amp; otomatis sinkron ke nilai kontrak / jadwal proyek.
          </p>
        </div>
        {canCreateOrEdit && (
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" /> Buat Addendum / CCO
          </button>
        )}
      </div>

      {/* Addendum List */}
      {addendums.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
          <FileDiff className="w-9 h-9 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
            Belum ada Addendum Kontrak atau CCO tercatat
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Gunakan tombol &ldquo;Buat Addendum / CCO&rdquo; untuk mendokumentasikan pekerjaan tambah/kurang, perubahan spesifikasi, atau perpanjangan waktu pelaksanaan (EOT).
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {addendums.map((item) => {
            const expanded = expandedId === item.id;
            const deltaText =
              item.valueDelta >= 0
                ? `+ ${formatIDR(item.valueDelta)}`
                : `- ${formatIDR(Math.abs(item.valueDelta))}`;
            return (
              <div
                key={item.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
              >
                {/* Row Header */}
                <div
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  onClick={() => setExpandedId(expanded ? null : item.id)}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-black text-violet-600 dark:text-violet-400">
                        {item.number}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusBadgeClass(item.status)}`}>
                        {item.status}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                        {item.type}
                      </span>
                      {item.appliedToProject && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold inline-flex items-center gap-1">
                          <RefreshCw className="w-2.5 h-2.5" /> Tersinkron ke Proyek
                        </span>
                      )}
                    </div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                      {item.title}
                    </h4>
                    <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span>Tanggal: {formatDateID(item.date)}</span>
                      <span className={item.valueDelta > 0 ? 'text-amber-600 dark:text-amber-400 font-bold' : item.valueDelta < 0 ? 'text-emerald-600 font-bold' : ''}>
                        Nilai: {deltaText}
                      </span>
                      <span className="text-sky-600 dark:text-sky-400 font-bold">
                        Waktu: {item.timeDeltaDays >= 0 ? `+${item.timeDeltaDays}` : item.timeDeltaDays} hari
                      </span>
                    </p>
                  </div>

                  <div
                    className="flex flex-wrap items-center gap-2 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleExportPDF(item)}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> PDF
                    </button>
                    {canCreateOrEdit && !item.appliedToProject && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-sky-500/15 text-slate-600 dark:text-slate-300 hover:text-sky-500 cursor-pointer"
                          title="Edit Addendum"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-500/15 text-slate-600 dark:text-slate-300 hover:text-rose-500 cursor-pointer"
                          title="Hapus Addendum"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Expanded Detail Body */}
                {expanded && (
                  <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 space-y-5 bg-slate-50/40 dark:bg-slate-950/30">
                    {/* Before / After Impact */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                        <span className="text-[10px] font-bold uppercase text-violet-600 dark:text-violet-400">
                          Dampak Nilai Kontrak
                        </span>
                        <p className="text-slate-500">
                          Semula: <strong className="font-mono text-slate-800 dark:text-slate-200">{formatIDR(item.previousContractValue)}</strong>
                        </p>
                        <p className="text-slate-500">
                          Menjadi: <strong className="font-mono text-emerald-600 dark:text-emerald-400">{formatIDR(item.newContractValue)}</strong>
                        </p>
                      </div>
                      <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                        <span className="text-[10px] font-bold uppercase text-sky-600 dark:text-sky-400">
                          Dampak Waktu Pelaksanaan (EOT)
                        </span>
                        <p className="text-slate-500">
                          Selesai Semula: <strong className="text-slate-800 dark:text-slate-200">{formatDateID(item.previousEndDate)}</strong>
                        </p>
                        <p className="text-slate-500">
                          Selesai Baru: <strong className="text-sky-600 dark:text-sky-400">{formatDateID(item.newEndDate)}</strong>
                        </p>
                      </div>
                    </div>

                    {/* Reason */}
                    <div className="text-xs space-y-1">
                      <p className="font-bold text-slate-700 dark:text-slate-300 uppercase text-[10px]">
                        Dasar &amp; Alasan Teknis
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{item.reason}</p>
                    </div>

                    {/* Line Items Table */}
                    {item.items.length > 0 && (
                      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                        <table className="w-full text-[11px]">
                          <thead>
                            <tr className="bg-slate-100 dark:bg-slate-800 text-left font-bold">
                              <th className="p-2.5">Uraian Item</th>
                              <th className="p-2.5 text-center">Jenis</th>
                              <th className="p-2.5 text-right">Volume</th>
                              <th className="p-2.5 text-right">Harga Satuan</th>
                              <th className="p-2.5 text-right">Subtotal</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                            {item.items.map((it) => (
                              <tr key={it.id}>
                                <td className="p-2.5 font-semibold text-slate-800 dark:text-slate-200">
                                  <div>{it.description}</div>
                                  {(it.sourceRef || it.originalVolume !== undefined) && (
                                    <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] font-normal text-slate-500">
                                      {it.sourceRef && (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-slate-600 dark:text-slate-300">
                                          <Link2 className="w-2.5 h-2.5" />
                                          {it.sourceType === 'WorkItem' ? 'Jadwal' : 'RAB'}: {it.sourceRef}
                                        </span>
                                      )}
                                      {it.originalVolume !== undefined && (
                                        <span>
                                          Vol. Semula: <strong>{it.originalVolume}</strong> → Vol. Akhir:{' '}
                                          <strong className="text-violet-600 dark:text-violet-400">
                                            {it.finalVolume ?? computeFinalVolume(it.originalVolume, it.changeKind, it.volume)}{' '}
                                            {it.unit}
                                          </strong>
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </td>
                                <td className="p-2.5 text-center">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      it.changeKind === 'Tambah'
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                    }`}
                                  >
                                    {it.changeKind}
                                  </span>
                                </td>
                                <td className="p-2.5 text-right tabular-nums">
                                  {it.changeKind === 'Tambah' ? '+' : '-'}
                                  {it.volume} {it.unit}
                                </td>
                                <td className="p-2.5 text-right font-mono">{formatIDR(it.unitPrice)}</td>
                                <td className="p-2.5 text-right font-mono font-bold">
                                  {it.changeKind === 'Tambah' ? '+' : '-'} {formatIDR(it.volume * it.unitPrice)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Workflow Approval Controls */}
                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      {!item.appliedToProject && (isContractorRole || isAdminRole) && item.status === 'Draft' && (
                        <button
                          type="button"
                          onClick={() => handleTransitionStatus(item, 'Diajukan Kontraktor')}
                          className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" /> Ajukan ke Konsultan MK
                        </button>
                      )}
                      {!item.appliedToProject &&
                        (isMKRole || isAdminRole) &&
                        (item.status === 'Draft' || item.status === 'Diajukan Kontraktor') && (
                          <button
                            type="button"
                            onClick={() => handleTransitionStatus(item, 'Direview MK')}
                            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" /> Verifikasi MK &amp; Teruskan ke Owner
                          </button>
                        )}
                      {!item.appliedToProject &&
                        (isOwnerRole || isAdminRole) &&
                        item.status !== 'Ditolak' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleApproveAndSync(item)}
                              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Setujui &amp; Sinkronkan ke Proyek
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTransitionStatus(item, 'Ditolak')}
                              className="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-600 text-rose-500 hover:text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Tolak
                            </button>
                          </>
                        )}
                      {item.appliedToProject && (
                        <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          Sudah otomatis disinkronkan ke nilai kontrak &amp; jadwal proyek.
                        </span>
                      )}
                    </div>

                    {/* Tripartite QR Signatures */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                      {(
                        [
                          { slot: 'ownerSignature', title: 'Pihak Pertama / Owner', roleCode: 'Owner' },
                          { slot: 'contractorSignature', title: 'Pihak Kedua / Kontraktor', roleCode: 'Kontraktor' },
                          { slot: 'mkSignature', title: 'Verifikasi / Konsultan MK', roleCode: 'Konsultan MK' },
                        ] as const
                      ).map(({ slot, title, roleCode }) => {
                        const entry = item[slot];
                        return (
                          <div
                            key={slot}
                            className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col items-center text-center justify-between min-h-[168px]"
                          >
                            <div>
                              <p className="text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300">
                                {title}
                              </p>
                              <p className="text-[9px] text-slate-400">{entry.position}</p>
                            </div>
                            <div className="my-2">
                              {entry.signed ? (
                                <QRSignature
                                  role={roleCode}
                                  name={entry.name}
                                  docRef={item.number}
                                  signedAt={entry.signedAt}
                                  size={58}
                                  badgeLabel="TTD QR Sah"
                                />
                              ) : (
                                <div className="h-[64px] px-3 flex items-center justify-center border border-dashed border-slate-300 dark:border-slate-700 rounded-xl text-[10px] text-slate-400 italic">
                                  Belum TTD
                                </div>
                              )}
                            </div>
                            <div className="space-y-1">
                              <p className="text-xs font-extrabold text-slate-900 dark:text-white underline decoration-slate-400 underline-offset-4">
                                {entry.name}
                              </p>
                              {canSignSlot(slot) && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleSign(item, slot)}
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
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
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-black text-sm text-slate-900 dark:text-white">
                  {editingId ? 'Edit Addendum Kontrak / CCO' : 'Buat Addendum Kontrak / CCO Baru'}
                </h3>
                <p className="text-[11px] text-slate-500">Ref. Kontrak: {contractRef}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-500 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Nomor Addendum / CCO</label>
                  <input
                    type="text"
                    value={formNumber}
                    onChange={(e) => setFormNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Tanggal</label>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Jenis Perubahan</label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as AddendumType)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="CCO (Kerja Tambah/Kurang)">CCO (Kerja Tambah/Kurang)</option>
                    <option value="Perpanjangan Waktu (EOT)">Perpanjangan Waktu (EOT)</option>
                    <option value="Perubahan Spesifikasi">Perubahan Spesifikasi</option>
                    <option value="Gabungan (CCO + EOT)">Gabungan (CCO + EOT)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Judul Addendum</label>
                  <input
                    type="text"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="Contoh: Addendum 01 — Pekerjaan Tambah Pondasi & EOT"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Tambahan Hari (EOT)</label>
                  <input
                    type="number"
                    value={formTimeDelta}
                    onChange={(e) => setFormTimeDelta(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Target Selesai Baru</label>
                  <input
                    type="date"
                    value={projectedEndDate || ''}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      setFormTimeDelta(diffDaysIso(project.targetEndDate, e.target.value));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Dasar &amp; Alasan Teknis Perubahan</label>
                <textarea
                  rows={2}
                  value={formReason}
                  onChange={(e) => setFormReason(e.target.value)}
                  placeholder="Jelaskan kondisi lapangan, instruksi MK/Owner, atau alasan force majeure / rain delay..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              {/* Itemized CCO Editor */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-bold text-slate-800 dark:text-slate-200">
                    Rincian Pekerjaan Tambah / Kurang (CCO)
                  </h4>
                  <span className="font-mono font-bold text-violet-600 dark:text-violet-400">
                    Netto: {liveDelta >= 0 ? '+' : '-'} {formatIDR(Math.abs(liveDelta))}
                  </span>
                </div>

                {/* Inline Editable Existing Rows */}
                {formItems.length > 0 && (
                  <div className="space-y-2">
                    {formItems.map((it) => {
                      const rowSubtotal = (Number(it.volume) || 0) * (Number(it.unitPrice) || 0);
                      const rowFinalVol = computeFinalVolume(
                        it.originalVolume,
                        it.changeKind,
                        Number(it.volume) || 0
                      );
                      return (
                        <div
                          key={it.id}
                          className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                              <span
                                className={`px-1.5 py-0.5 rounded font-bold ${
                                  it.changeKind === 'Tambah'
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {it.changeKind === 'Tambah' ? 'Tambah (+)' : 'Kurang (-)'}
                              </span>
                              {it.sourceRef && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-600 dark:text-violet-300 font-mono">
                                  <Link2 className="w-2.5 h-2.5" />
                                  {it.sourceType === 'WorkItem' ? 'Jadwal' : 'RAB'}: {it.sourceRef}
                                </span>
                              )}
                              {it.originalVolume !== undefined && (
                                <span className="text-slate-500">
                                  Vol: <strong>{it.originalVolume}</strong> →{' '}
                                  <strong className="text-violet-600 dark:text-violet-400">
                                    {rowFinalVol} {it.unit}
                                  </strong>
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono font-bold text-[11px] text-slate-800 dark:text-slate-200">
                                {it.changeKind === 'Tambah' ? '+' : '-'} {formatIDR(rowSubtotal)}
                              </span>
                              <button
                                type="button"
                                onClick={() => setFormItems((prev) => prev.filter((x) => x.id !== it.id))}
                                className="p-1 text-rose-500 hover:bg-rose-500/10 rounded cursor-pointer"
                                title="Hapus baris"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <input
                              type="text"
                              value={it.description}
                              onChange={(e) => handleUpdateLineItem(it.id, { description: e.target.value })}
                              className="sm:col-span-5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                              placeholder="Uraian item"
                            />
                            <select
                              value={it.changeKind}
                              onChange={(e) =>
                                handleUpdateLineItem(it.id, {
                                  changeKind: e.target.value as 'Tambah' | 'Kurang',
                                })
                              }
                              className="sm:col-span-2 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                            >
                              <option value="Tambah">Tambah (+)</option>
                              <option value="Kurang">Kurang (-)</option>
                            </select>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={it.volume}
                              onChange={(e) =>
                                handleUpdateLineItem(it.id, { volume: Number(e.target.value) || 0 })
                              }
                              className="sm:col-span-2 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 tabular-nums"
                              placeholder="Vol"
                            />
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={it.unitPrice}
                              onChange={(e) =>
                                handleUpdateLineItem(it.id, { unitPrice: Number(e.target.value) || 0 })
                              }
                              className="sm:col-span-3 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono"
                              placeholder="Harga Satuan"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Source Picker */}
                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-dashed border-violet-300 dark:border-violet-700/70 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase text-violet-600 dark:text-violet-400">
                      Tambah Item Dari:
                    </span>
                    <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[10px] font-bold">
                      {(
                        [
                          { id: 'RAB', label: 'RAB Kontrak' },
                          { id: 'WorkItem', label: 'Item Pekerjaan' },
                          { id: 'Custom', label: 'Pekerjaan Baru' },
                        ] as const
                      ).map((src) => (
                        <button
                          key={src.id}
                          type="button"
                          onClick={() => {
                            setPickerSource(src.id);
                            resetPickerInputs();
                          }}
                          className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                            pickerSource === src.id
                              ? 'bg-violet-600 text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {src.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {pickerSource !== 'Custom' && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <div className="sm:col-span-5 relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={pickerQuery}
                          onChange={(e) => setPickerQuery(e.target.value)}
                          placeholder={
                            pickerSource === 'RAB'
                              ? 'Cari kode/uraian RAB...'
                              : 'Cari nama item jadwal...'
                          }
                          className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                        />
                      </div>
                      <select
                        value={selectedSourceRef || ''}
                        onChange={(e) => {
                          if (!e.target.value) return;
                          if (pickerSource === 'RAB') handleSelectRabItem(e.target.value);
                          else handleSelectWorkItem(e.target.value);
                        }}
                        className="sm:col-span-7 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                      >
                        <option value="">
                          {pickerSource === 'RAB'
                            ? `-- Pilih item RAB (${filteredRabItems.length} cocok) --`
                            : `-- Pilih item pekerjaan (${filteredWorkItems.length} cocok) --`}
                        </option>
                        {pickerSource === 'RAB'
                          ? filteredRabItems.map((r) => (
                              <option key={r.code} value={r.code}>
                                [{r.code}] {r.description.slice(0, 65)} ({r.volume} {r.unit} • {formatIDR(r.unitPrice)})
                              </option>
                            ))
                          : filteredWorkItems.map((w) => (
                              <option key={w.id} value={w.id}>
                                #{w.no} {w.name.slice(0, 65)} (Target: {w.volumeTarget ?? 0} {w.unit || 'Ls'})
                              </option>
                            ))}
                      </select>
                    </div>
                  )}

                  {pickerSource !== 'Custom' && selectedOrigVol !== undefined && (
                    <div className="text-[10px] text-violet-700 dark:text-violet-300 bg-violet-500/10 px-2.5 py-1.5 rounded-lg flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Volume Kontrak Semula: <strong>{selectedOrigVol} {newUnit}</strong>
                      </span>
                      <span>
                        Proyeksi Vol. Akhir:{' '}
                        <strong>
                          {computeFinalVolume(selectedOrigVol, newKind, Number(newVol) || 0)} {newUnit}
                        </strong>
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      placeholder="Uraian pekerjaan..."
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                      className="sm:col-span-4 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                    <select
                      value={newKind}
                      onChange={(e) => setNewKind(e.target.value as 'Tambah' | 'Kurang')}
                      className="sm:col-span-2 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    >
                      <option value="Tambah">Tambah (+)</option>
                      <option value="Kurang">Kurang (-)</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      placeholder="Vol"
                      value={newVol}
                      onChange={(e) => setNewVol(e.target.value)}
                      className="sm:col-span-1 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                    <input
                      type="text"
                      placeholder="Sat"
                      value={newUnit}
                      onChange={(e) => setNewUnit(e.target.value)}
                      className="sm:col-span-1 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                    <input
                      type="number"
                      min={0}
                      step="any"
                      placeholder="Harga Satuan"
                      value={newPrice}
                      onChange={(e) => setNewPrice(e.target.value)}
                      className="sm:col-span-3 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleAddLineItem}
                      className="sm:col-span-1 px-2 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white font-bold flex items-center justify-center cursor-pointer"
                      title="Tambah baris"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Live Impact Preview */}
              <div className="p-3 rounded-xl bg-violet-500/10 border border-violet-500/30 space-y-2 text-[11px]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <span className="text-slate-500">Proyeksi Nilai Kontrak:</span>{' '}
                    <strong className="font-mono text-violet-700 dark:text-violet-300">
                      {formatIDR(Math.max(0, project.contractValue + liveDelta))}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Proyeksi Target Selesai:</span>{' '}
                    <strong className="text-sky-700 dark:text-sky-300">
                      {formatDateID(projectedEndDate)}
                    </strong>
                  </div>
                </div>
                <label className="flex items-start gap-2 pt-2 border-t border-violet-500/20 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formRecalculateTermin}
                    onChange={(e) => setFormRecalculateTermin(e.target.checked)}
                    className="mt-0.5 rounded accent-violet-600 cursor-pointer"
                  />
                  <span>
                    <strong className="text-slate-800 dark:text-slate-100">
                      Hitung ulang nilai Termin pembayaran yang belum dibayar secara proporsional
                    </strong>
                    <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                      Saat disetujui Owner, Termin berstatus &ldquo;Dibayar&rdquo; tetap dikunci sementara Termin lainnya otomatis menyesuaikan nilai kontrak baru.
                    </span>
                  </span>
                </label>
              </div>

              <div>
                <label className="block font-semibold mb-1">Catatan Tambahan</label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Lampiran gambar revisi, referensi BA klarifikasi, dll."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveForm}
                className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> Simpan Addendum
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
