import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Plus,
  Edit3,
  Trash2,
  Download,
  Search,
  X,
  Save,
  FileText,
  CheckCircle2,
  Send,
  ShieldCheck,
  XCircle,
  MessageSquare,
} from 'lucide-react';
import {
  ProjectDocument,
  ProjectInfo,
  RFINCRPriority,
  RFINCRStatus,
  RFINCRTicket,
  RFINCRType,
  UserRole,
  WorkItem,
} from '../../types';
import { confirmAction, showToast } from '../common/AppDialogHost';
import { generateRFINCRPDF } from '../../utils/operationsPdfExporter';

interface RFINCRHubProps {
  project: ProjectInfo;
  documents: ProjectDocument[];
  workItems: WorkItem[];
  tickets: RFINCRTicket[];
  userRole: UserRole;
  activeUserName?: string;
  onUpdateTickets: (next: RFINCRTicket[], auditTitle: string, auditDetail: string) => void;
  onOpenDocumentsTab?: () => void;
  onAddAuditLog?: (action: string, details: string) => void;
}

function fmtDateID(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function priorityBadge(p: RFINCRPriority): string {
  if (p === 'Kritis') return 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30';
  if (p === 'Tinggi') return 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30';
  if (p === 'Sedang') return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30';
  return 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30';
}

function statusBadge(s: RFINCRStatus): string {
  if (s === 'Ditutup') return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
  if (s === 'Ditolak') return 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30';
  if (s === 'Menunggu Verifikasi MK') return 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30';
  if (s === 'Ditindaklanjuti') return 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30';
  return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30';
}

export const RFINCRHub: React.FC<RFINCRHubProps> = ({
  project,
  documents,
  workItems,
  tickets,
  userRole,
  activeUserName,
  onUpdateTickets,
  onOpenDocumentsTab,
  onAddAuditLog,
}) => {
  const isOwner = userRole === 'Owner' || userRole === 'Direktur';
  const isMK = userRole === 'Konsultan';
  const isContractor = userRole === 'Kontraktor' || userRole === 'Site Manager';
  const isAdmin = userRole === 'Admin';
  const canEdit = isOwner || isMK || isContractor || isAdmin;

  const [typeFilter, setTypeFilter] = useState<'Semua' | RFINCRType>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | RFINCRStatus>('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  // Create/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formType, setFormType] = useState<RFINCRType>('RFI');
  const [formNumber, setFormNumber] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formLocation, setFormLocation] = useState('');
  const [formPriority, setFormPriority] = useState<RFINCRPriority>('Sedang');
  const [formDueDate, setFormDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  });
  const [formDocId, setFormDocId] = useState('');
  const [formWorkItemId, setFormWorkItemId] = useState('');
  const [formAssignedTo, setFormAssignedTo] = useState('Konsultan MK');
  const [formDesc, setFormDesc] = useState('');

  // Response Modal
  const [responseTicket, setResponseTicket] = useState<RFINCRTicket | null>(null);
  const [responseDraft, setResponseDraft] = useState('');
  const [actionDraft, setActionDraft] = useState('');

  const stats = useMemo(() => {
    const rfiOpen = tickets.filter((t) => t.type === 'RFI' && t.status !== 'Ditutup' && t.status !== 'Ditolak').length;
    const ncrOpen = tickets.filter((t) => t.type === 'NCR' && t.status !== 'Ditutup' && t.status !== 'Ditolak').length;
    const closed = tickets.filter((t) => t.status === 'Ditutup').length;
    return { total: tickets.length, rfiOpen, ncrOpen, closed };
  }, [tickets]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (typeFilter !== 'Semua' && t.type !== typeFilter) return false;
      if (statusFilter !== 'Semua' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.number.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.location.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        (t.linkedDocTitle || '').toLowerCase().includes(q)
      );
    });
  }, [tickets, typeFilter, statusFilter, searchQuery]);

  const openCreate = (presetType: RFINCRType = 'RFI') => {
    const seq = String(tickets.filter((t) => t.type === presetType).length + 1).padStart(3, '0');
    const year = new Date().getFullYear();
    setEditingId(null);
    setFormType(presetType);
    setFormNumber(`${seq}/${presetType}/FGI-BKS/${year}`);
    setFormTitle('');
    setFormLocation('');
    setFormPriority(presetType === 'NCR' ? 'Tinggi' : 'Sedang');
    const d = new Date();
    d.setDate(d.getDate() + (presetType === 'NCR' ? 5 : 7));
    setFormDueDate(d.toISOString().split('T')[0]);
    setFormDocId('');
    setFormWorkItemId('');
    setFormAssignedTo(presetType === 'NCR' ? 'Kontraktor Pelaksana' : 'Konsultan MK');
    setFormDesc('');
    setModalOpen(true);
  };

  const openEdit = (t: RFINCRTicket) => {
    setEditingId(t.id);
    setFormType(t.type);
    setFormNumber(t.number);
    setFormTitle(t.title);
    setFormLocation(t.location);
    setFormPriority(t.priority);
    setFormDueDate(t.dueDate);
    setFormDocId(t.linkedDocId || '');
    setFormWorkItemId(t.linkedWorkItemId || '');
    setFormAssignedTo(t.assignedTo);
    setFormDesc(t.description);
    setModalOpen(true);
  };

  const handleSave = () => {
    if (!formNumber.trim() || !formTitle.trim()) {
      showToast('Nomor dan judul tiket wajib diisi.', 'warning');
      return;
    }
    const docObj = documents.find((d) => d.id === formDocId);
    const wiObj = workItems.find((w) => w.id === formWorkItemId);
    const nowIso = new Date().toISOString();

    if (editingId) {
      const next = tickets.map((t) =>
        t.id === editingId
          ? {
              ...t,
              type: formType,
              number: formNumber.trim(),
              title: formTitle.trim(),
              location: formLocation.trim(),
              priority: formPriority,
              dueDate: formDueDate,
              linkedDocId: docObj?.id,
              linkedDocTitle: docObj?.title,
              linkedWorkItemId: wiObj?.id,
              linkedWorkItemName: wiObj?.name,
              assignedTo: formAssignedTo.trim() || 'Konsultan MK',
              description: formDesc.trim(),
              updatedAt: nowIso,
            }
          : t
      );
      onUpdateTickets(next, 'Edit Tiket RFI/NCR', `Memperbarui tiket ${formNumber.trim()} (${formTitle.trim()}).`);
      showToast('Tiket RFI/NCR diperbarui.', 'success');
    } else {
      const created: RFINCRTicket = {
        id: `TKT-${Date.now()}`,
        number: formNumber.trim(),
        type: formType,
        title: formTitle.trim(),
        location: formLocation.trim() || '-',
        description: formDesc.trim(),
        priority: formPriority,
        status: 'Terbuka',
        linkedDocId: docObj?.id,
        linkedDocTitle: docObj?.title,
        linkedWorkItemId: wiObj?.id,
        linkedWorkItemName: wiObj?.name,
        raisedBy: activeUserName || userRole,
        raisedByRole: userRole,
        assignedTo: formAssignedTo.trim() || (formType === 'NCR' ? 'Kontraktor Pelaksana' : 'Konsultan MK'),
        dueDate: formDueDate,
        createdAt: new Date().toISOString().split('T')[0],
        updatedAt: nowIso,
      };
      onUpdateTickets([created, ...tickets], `Buat ${created.type}`, `Menerbitkan ${created.number}: ${created.title}.`);
      showToast(`Tiket ${created.type} berhasil diterbitkan.`, 'success');
    }
    setModalOpen(false);
  };

  const handleDelete = async (t: RFINCRTicket) => {
    const ok = await confirmAction(`Hapus tiket ${t.number} — "${t.title}"?`, {
      title: 'Hapus Tiket RFI/NCR',
      confirmLabel: 'Ya, Hapus',
      danger: true,
    });
    if (!ok) return;
    onUpdateTickets(
      tickets.filter((x) => x.id !== t.id),
      'Hapus Tiket RFI/NCR',
      `Menghapus tiket ${t.number}.`
    );
    showToast('Tiket berhasil dihapus.', 'success');
  };

  const handleStatusChange = (t: RFINCRTicket, nextStatus: RFINCRStatus) => {
    const nowIso = new Date().toISOString();
    const next = tickets.map((x) =>
      x.id === t.id
        ? {
            ...x,
            status: nextStatus,
            updatedAt: nowIso,
            closedAt: nextStatus === 'Ditutup' ? nowIso.split('T')[0] : x.closedAt,
          }
        : x
    );
    onUpdateTickets(next, 'Update Status RFI/NCR', `Status ${t.number} diubah menjadi "${nextStatus}".`);
    showToast(`Status tiket diubah menjadi ${nextStatus}.`, 'success');
  };

  const handleSubmitResponse = () => {
    if (!responseTicket) return;
    const nowIso = new Date().toISOString();
    const nextStatus: RFINCRStatus =
      isContractor && responseTicket.type === 'NCR'
        ? 'Menunggu Verifikasi MK'
        : isMK || isOwner
        ? 'Ditindaklanjuti'
        : responseTicket.status;
    const next = tickets.map((x) =>
      x.id === responseTicket.id
        ? {
            ...x,
            responseText: responseDraft.trim() || x.responseText,
            correctiveAction: actionDraft.trim() || x.correctiveAction,
            responseBy: activeUserName || userRole,
            respondedAt: nowIso.split('T')[0],
            status: nextStatus,
            updatedAt: nowIso,
          }
        : x
    );
    onUpdateTickets(next, 'Respon Tiket RFI/NCR', `Menambahkan respon pada tiket ${responseTicket.number}.`);
    showToast('Respon tiket berhasil disimpan.', 'success');
    setResponseTicket(null);
  };

  const handleExportPDF = () => {
    try {
      generateRFINCRPDF(project, tickets);
      onAddAuditLog?.('Ekspor PDF RFI & NCR', `Mengunduh rekap tiket RFI/NCR proyek ${project.name}.`);
      showToast('PDF Rekap RFI & NCR berhasil diekspor.', 'success');
    } catch (err) {
      console.error('Gagal ekspor PDF RFI/NCR:', err);
      showToast('Gagal mengekspor PDF RFI & NCR.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              RFI &amp; NCR (Kontrol Mutu &amp; Dokumen)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Alur klarifikasi teknis (RFI) dan laporan ketidaksesuaian mutu (NCR) terhubung langsung ke arsip Dokumen Proyek &amp; Konsultan MK.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportPDF}
            className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Ekspor PDF
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => openCreate('RFI')}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Buat RFI
              </button>
              <button
                type="button"
                onClick={() => openCreate('NCR')}
                className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white border border-rose-500/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" /> Terbitkan NCR
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase text-slate-500">Total Tiket</span>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">{stats.total}</p>
          <span className="text-[10px] text-slate-400">RFI &amp; NCR proyek</span>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase text-indigo-500">RFI Terbuka</span>
          <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">{stats.rfiOpen}</p>
          <span className="text-[10px] text-slate-400">Menunggu klarifikasi</span>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase text-rose-500">NCR Terbuka</span>
          <p className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1 tabular-nums">{stats.ncrOpen}</p>
          <span className="text-[10px] text-slate-400">Perlu perbaikan mutu</span>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase text-emerald-500">Ditutup / Selesai</span>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">{stats.closed}</p>
          <span className="text-[10px] text-slate-400">Terverifikasi MK / Owner</span>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nomor tiket, judul, lokasi, atau dokumen..."
            className="w-full pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'Semua' | RFINCRType)}
          className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
        >
          <option value="Semua">Semua Jenis</option>
          <option value="RFI">RFI</option>
          <option value="NCR">NCR</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'Semua' | RFINCRStatus)}
          className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
        >
          <option value="Semua">Semua Status</option>
          <option value="Terbuka">Terbuka</option>
          <option value="Ditindaklanjuti">Ditindaklanjuti</option>
          <option value="Menunggu Verifikasi MK">Menunggu Verifikasi MK</option>
          <option value="Ditutup">Ditutup</option>
          <option value="Ditolak">Ditolak</option>
        </select>
      </div>

      {/* Tickets List */}
      {filtered.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
          <AlertCircle className="w-9 h-9 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Belum ada tiket RFI / NCR</p>
          <p className="text-xs text-slate-500">
            Gunakan tombol &ldquo;Buat RFI&rdquo; untuk klarifikasi gambar/spesifikasi atau &ldquo;Terbitkan NCR&rdquo; untuk temuan mutu lapangan.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((t) => (
            <div
              key={t.id}
              className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3"
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-black ${
                        t.type === 'NCR'
                          ? 'bg-rose-600 text-white'
                          : 'bg-indigo-600 text-white'
                      }`}
                    >
                      {t.type}
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
                      {t.number}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${priorityBadge(t.priority)}`}>
                      {t.priority}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadge(t.status)}`}>
                      {t.status}
                    </span>
                  </div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">{t.title}</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{t.description || '-'}</p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500">
                    <span>Lokasi: <strong>{t.location}</strong></span>
                    <span>Dari: {t.raisedBy} ({t.raisedByRole})</span>
                    <span>Ditugaskan: <strong>{t.assignedTo}</strong></span>
                    <span>Target: <strong>{fmtDateID(t.dueDate)}</strong></span>
                  </div>

                  {(t.linkedDocTitle || t.linkedWorkItemName) && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {t.linkedDocTitle && (
                        <button
                          type="button"
                          onClick={() => onOpenDocumentsTab?.()}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 text-[10px] font-semibold cursor-pointer"
                        >
                          <FileText className="w-3 h-3" /> Dok: {t.linkedDocTitle}
                        </button>
                      )}
                      {t.linkedWorkItemName && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-600 dark:text-slate-300">
                          Item: {t.linkedWorkItemName}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {canEdit && t.status !== 'Ditutup' && (
                    <button
                      type="button"
                      onClick={() => {
                        setResponseTicket(t);
                        setResponseDraft(t.responseText || '');
                        setActionDraft(t.correctiveAction || '');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-600 text-indigo-600 dark:text-indigo-300 hover:text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <MessageSquare className="w-3 h-3" /> Respon
                    </button>
                  )}
                  {(isContractor || isAdmin) && t.status === 'Terbuka' && t.type === 'NCR' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(t, 'Menunggu Verifikasi MK')}
                      className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3 h-3" /> Ajukan Verifikasi
                    </button>
                  )}
                  {(isMK || isOwner || isAdmin) && t.status !== 'Ditutup' && t.status !== 'Ditolak' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(t, 'Ditutup')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Tutup
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(t, 'Ditolak')}
                        className="px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-600 text-rose-500 hover:text-white text-[11px] font-bold cursor-pointer"
                        title="Tolak"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  {canEdit && (
                    <>
                      <button type="button" onClick={() => openEdit(t)} className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:text-sky-500 cursor-pointer">
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => handleDelete(t)} className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:text-rose-500 cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {(t.responseText || t.correctiveAction) && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1 text-xs">
                  {t.responseText && (
                    <p className="text-slate-700 dark:text-slate-200">
                      <span className="font-bold text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1 mr-1">
                        <ShieldCheck className="w-3 h-3" /> Respon ({t.responseBy || 'MK'}):
                      </span>
                      {t.responseText}
                    </p>
                  )}
                  {t.correctiveAction && (
                    <p className="text-emerald-700 dark:text-emerald-300">
                      <strong>Tindakan Korektif:</strong> {t.correctiveAction}
                    </p>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-black text-sm">{editingId ? `Edit ${formType}` : `Buat Tiket ${formType} Baru`}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Jenis</label>
                  <select value={formType} onChange={(e) => setFormType(e.target.value as RFINCRType)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <option value="RFI">RFI</option>
                    <option value="NCR">NCR</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold mb-1">Nomor Tiket</label>
                  <input type="text" value={formNumber} onChange={(e) => setFormNumber(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Judul Tiket</label>
                <input type="text" value={formTitle} onChange={(e) => setFormTitle(e.target.value)} placeholder={formType === 'RFI' ? 'Contoh: Klarifikasi elevasi balok anak Grid C-3' : 'Contoh: Keropos beton pada kolom K2 Lantai 1'} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Lokasi / Zona</label>
                  <input type="text" value={formLocation} onChange={(e) => setFormLocation(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Prioritas</label>
                  <select value={formPriority} onChange={(e) => setFormPriority(e.target.value as RFINCRPriority)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <option value="Rendah">Rendah</option>
                    <option value="Sedang">Sedang</option>
                    <option value="Tinggi">Tinggi</option>
                    <option value="Kritis">Kritis</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Tautkan Dokumen Proyek</label>
                  <select value={formDocId} onChange={(e) => setFormDocId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <option value="">— Tanpa dokumen —</option>
                    {documents.map((d) => (
                      <option key={d.id} value={d.id}>{d.title}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Tautkan Item Pekerjaan</label>
                  <select value={formWorkItemId} onChange={(e) => setFormWorkItemId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <option value="">— Tanpa item —</option>
                    {workItems.map((w) => (
                      <option key={w.id} value={w.id}>#{w.no} {w.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Ditugaskan Kepada</label>
                  <input type="text" value={formAssignedTo} onChange={(e) => setFormAssignedTo(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Batas Waktu</label>
                  <input type="date" value={formDueDate} onChange={(e) => setFormDueDate(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Uraian Detail</label>
                <textarea rows={3} value={formDesc} onChange={(e) => setFormDesc(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer">Batal</button>
              <button type="button" onClick={handleSave} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <Save className="w-3.5 h-3.5" /> Simpan Tiket
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Response Modal */}
      {responseTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-black text-sm">Respon {responseTicket.number}</h3>
              <button type="button" onClick={() => setResponseTicket(null)} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="font-semibold text-slate-800 dark:text-slate-100">{responseTicket.title}</p>
              <div>
                <label className="block font-semibold mb-1">Respon Resmi / Klarifikasi MK &amp; Owner</label>
                <textarea rows={3} value={responseDraft} onChange={(e) => setResponseDraft(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Tindakan Perbaikan / Korektif</label>
                <textarea rows={2} value={actionDraft} onChange={(e) => setActionDraft(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button type="button" onClick={() => setResponseTicket(null)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer">Batal</button>
              <button type="button" onClick={handleSubmitResponse} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer">Simpan Respon</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
