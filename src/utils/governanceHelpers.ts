import {
  ActiveTab,
  ContractorTransaction,
  HSEDataBundle,
  LegalDocumentsBundle,
  PaymentTerm,
  ProjectInfo,
  RFINCRTicket,
  SupplierPurchaseOrder,
} from '../types';

export interface GatekeeperStatus {
  openNcrCount: number;
  criticalNcrCount: number;
  openRfiCount: number;
  openIncidentCount: number;
  pendingPtwCount: number;
  hasBlocker: boolean;
  summaryItems: string[];
  criticalTickets: RFINCRTicket[];
  openIncidents: NonNullable<HSEDataBundle['inspections']>;
}

export function evaluateGatekeeperStatus(
  rfiNcrTickets: RFINCRTicket[] = [],
  hseData?: HSEDataBundle
): GatekeeperStatus {
  const openTickets = (rfiNcrTickets || []).filter(
    (t) => t.status !== 'Ditutup' && t.status !== 'Ditolak'
  );
  const openRfiCount = openTickets.filter((t) => t.type === 'RFI').length;
  const openNcrTickets = openTickets.filter((t) => t.type === 'NCR');
  const criticalTickets = openNcrTickets.filter(
    (t) => t.priority === 'Kritis' || t.priority === 'Tinggi'
  );
  const openIncidents = (hseData?.inspections || []).filter(
    (i) => (i.type === 'Insiden Kerja' || i.type === 'Near Miss') && i.status !== 'Selesai'
  );
  const pendingPtwCount = (hseData?.permits || []).filter(
    (p) => p.status === 'Draft' || p.status === 'Diajukan'
  ).length;

  const summaryItems: string[] = [];
  if (criticalTickets.length > 0) {
    summaryItems.push(`${criticalTickets.length} NCR Kritis/Tinggi masih terbuka`);
  }
  if (openIncidents.length > 0) {
    summaryItems.push(`${openIncidents.length} insiden/near miss K3 belum selesai`);
  }

  return {
    openNcrCount: openNcrTickets.length,
    criticalNcrCount: criticalTickets.length,
    openRfiCount,
    openIncidentCount: openIncidents.length,
    pendingPtwCount,
    hasBlocker: criticalTickets.length > 0 || openIncidents.length > 0,
    summaryItems,
    criticalTickets,
    openIncidents,
  };
}

export function isTermRecordedInFinance(
  term: PaymentTerm,
  transactions: ContractorTransaction[] = []
): boolean {
  const termTag = `[TERMIN-${term.termNumber}]`;
  const termRegex = new RegExp(`\\bTermin\\s+${term.termNumber}\\b`, 'i');
  return transactions.some(
    (t) =>
      t.type === 'Pemasukan' &&
      t.category === 'Penerimaan Termin Owner' &&
      (t.notes?.includes(termTag) ||
        (Boolean(term.invoiceNumber) && t.receiptRef === term.invoiceNumber) ||
        termRegex.test(t.description))
  );
}

export interface MaintenanceBAST2Info {
  maintenanceDays: number;
  handoverDate: string;
  bast2TargetDate: string;
  daysElapsed: number;
  daysRemaining: number;
  progressPercent: number;
  retentionPercent: number;
  retentionAmount: number;
  retentionTerm?: PaymentTerm;
  isHandoverStarted: boolean;
  isReadyForBAST2: boolean;
}

export function computeMaintenanceAndBAST2(
  project: ProjectInfo,
  paymentTerms: PaymentTerm[] = [],
  legalDocuments?: LegalDocumentsBundle,
  customHandoverDate?: string
): MaintenanceBAST2Info {
  const maintenanceDays = Math.max(
    30,
    Number(legalDocuments?.contractDraft?.maintenanceDays) || 180
  );
  const retentionTerm = paymentTerms.find(
    (t) => t.paymentType === 'Retensi' || /retensi/i.test(t.title)
  );
  const retentionPercent = retentionTerm?.termValuePercent || 5;
  const retentionAmount =
    retentionTerm?.netPayableValue ||
    retentionTerm?.grossValue ||
    Math.round((Number(project.contractValue) || 0) * (retentionPercent / 100));

  const handoverDate =
    customHandoverDate || project.targetEndDate || new Date().toISOString().split('T')[0];
  const handoverMs = new Date(`${handoverDate}T00:00:00`).getTime();
  const targetMs = handoverMs + maintenanceDays * 86400000;
  const bast2TargetDate = new Date(targetMs).toISOString().split('T')[0];

  const todayMs = new Date(`${new Date().toISOString().split('T')[0]}T00:00:00`).getTime();
  const isHandoverStarted = project.status === 'Selesai' || todayMs >= handoverMs;
  const rawElapsed = Math.floor((todayMs - handoverMs) / 86400000);
  const daysElapsed = isHandoverStarted ? Math.max(0, Math.min(maintenanceDays, rawElapsed)) : 0;
  const daysRemaining = isHandoverStarted
    ? Math.max(0, Math.ceil((targetMs - todayMs) / 86400000))
    : maintenanceDays;
  const progressPercent = Math.min(100, Math.max(0, Math.round((daysElapsed / maintenanceDays) * 100)));
  const isReadyForBAST2 = isHandoverStarted && daysRemaining === 0;

  return {
    maintenanceDays,
    handoverDate,
    bast2TargetDate,
    daysElapsed,
    daysRemaining,
    progressPercent,
    retentionPercent,
    retentionAmount,
    retentionTerm,
    isHandoverStarted,
    isReadyForBAST2,
  };
}

export type ApprovalModuleKey =
  | 'termin'
  | 'addendum'
  | 'hse'
  | 'rfi-ncr'
  | 'po'
  | 'bast';

export interface ApprovalInboxItem {
  id: string;
  module: ApprovalModuleKey;
  moduleLabel: string;
  title: string;
  subtitle: string;
  targetTab: ActiveTab;
  actorRole: 'Owner' | 'MK' | 'Kontraktor' | 'Owner / MK';
  severity: 'critical' | 'high' | 'medium';
  statusBadge: string;
}

export function buildApprovalInboxItems(params: {
  paymentTerms: PaymentTerm[];
  rfiNcrTickets: RFINCRTicket[];
  hseData?: HSEDataBundle;
  legalDocuments?: LegalDocumentsBundle;
  purchaseOrders: SupplierPurchaseOrder[];
  bastStage?: string;
}): ApprovalInboxItem[] {
  const { paymentTerms, rfiNcrTickets, hseData, legalDocuments, purchaseOrders, bastStage } = params;
  const items: ApprovalInboxItem[] = [];
  const todayIso = new Date().toISOString().split('T')[0];

  // 1. Termin waiting approval or verified
  for (const t of paymentTerms || []) {
    if (t.status === 'Menunggu Approval') {
      items.push({
        id: `TERM-${t.termNumber}`,
        module: 'termin',
        moduleLabel: 'Termin',
        title: `Persetujuan ${t.title}`,
        subtitle: `Target ${t.targetProgressPercent}% • Netto Rp ${Number(t.netPayableValue || t.grossValue || 0).toLocaleString('id-ID')}`,
        targetTab: 'termin',
        actorRole: 'Owner',
        severity: 'high',
        statusBadge: t.status,
      });
    }
  }

  // 2. Addendum / CCO waiting review/approval
  for (const a of legalDocuments?.addendums || []) {
    if (a.status === 'Diajukan Kontraktor' || a.status === 'Direview MK') {
      items.push({
        id: `ADD-${a.id}`,
        module: 'addendum',
        moduleLabel: 'Addendum/CCO',
        title: `${a.number} — ${a.title}`,
        subtitle: `Δ Nilai Rp ${Number(a.valueDelta || 0).toLocaleString('id-ID')} • EOT ${a.timeDeltaDays || 0} hr`,
        targetTab: 'contracts',
        actorRole: a.status === 'Diajukan Kontraktor' ? 'MK' : 'Owner',
        severity: 'high',
        statusBadge: a.status,
      });
    }
  }

  // 3. PTW & open incidents
  for (const p of hseData?.permits || []) {
    if (p.status === 'Draft' || p.status === 'Diajukan') {
      items.push({
        id: `PTW-${p.id}`,
        module: 'hse',
        moduleLabel: 'K3 / PTW',
        title: `Izin Kerja ${p.number}: ${p.workType}`,
        subtitle: `Lokasi: ${p.location} • ${p.startDate} s/d ${p.endDate}`,
        targetTab: 'hse',
        actorRole: 'MK',
        severity: p.status === 'Diajukan' ? 'high' : 'medium',
        statusBadge: p.status,
      });
    }
  }
  for (const ins of hseData?.inspections || []) {
    if ((ins.type === 'Insiden Kerja' || ins.type === 'Near Miss') && ins.status !== 'Selesai') {
      items.push({
        id: `INC-${ins.id}`,
        module: 'hse',
        moduleLabel: 'Insiden K3',
        title: `${ins.type}: ${ins.title}`,
        subtitle: `Tanggal ${ins.date} • Lokasi: ${ins.location}`,
        targetTab: 'hse',
        actorRole: 'Owner / MK',
        severity: 'critical',
        statusBadge: ins.status,
      });
    }
  }

  // 4. Open RFI & NCR
  for (const tk of rfiNcrTickets || []) {
    if (tk.status === 'Ditutup' || tk.status === 'Ditolak') continue;
    const isOverdue = Boolean(tk.dueDate && tk.dueDate < todayIso);
    const isCriticalNcr = tk.type === 'NCR' && (tk.priority === 'Kritis' || tk.priority === 'Tinggi');
    items.push({
      id: `RFINCR-${tk.id}`,
      module: 'rfi-ncr',
      moduleLabel: tk.type,
      title: `${tk.number} — ${tk.title}`,
      subtitle: `Prioritas ${tk.priority} • Target ${tk.dueDate || '-'}${isOverdue ? ' (TERLAMBAT)' : ''}`,
      targetTab: 'rfi-ncr',
      actorRole: tk.type === 'RFI' ? 'MK' : 'Kontraktor',
      severity: isCriticalNcr || isOverdue ? 'critical' : 'medium',
      statusBadge: tk.status,
    });
  }

  // 5. Unpaid active POs
  for (const po of purchaseOrders || []) {
    if (po.deliveryStatus === 'Draft' || po.paymentStatus !== 'Belum Lunas') continue;
    items.push({
      id: `PO-${po.id}`,
      module: 'po',
      moduleLabel: 'PO Supplier',
      title: `Tagihan ${po.poNumber} — ${po.supplierName}`,
      subtitle: `${po.materialItem} • Rp ${Number(po.totalAmount || 0).toLocaleString('id-ID')}`,
      targetTab: 'suppliers',
      actorRole: 'Kontraktor',
      severity: 'medium',
      statusBadge: po.paymentStatus,
    });
  }

  // 6. BAST stage waiting action
  if (bastStage && ['submitted', 'joint_inspection', 'mk_recommended', 'owner_approved'].includes(bastStage)) {
    items.push({
      id: 'BAST-ACTIVE',
      module: 'bast',
      moduleLabel: 'BAST',
      title: 'Pengajuan Serah Terima (BAST-1) Menunggu Tindak Lanjut',
      subtitle: `Tahap saat ini: ${bastStage.replace(/_/g, ' ')}`,
      targetTab: 'inspection',
      actorRole: bastStage === 'mk_recommended' ? 'Owner' : 'MK',
      severity: 'high',
      statusBadge: bastStage === 'mk_recommended' ? 'Tunggu Owner' : 'Tunggu MK',
    });
  }

  const order = { critical: 0, high: 1, medium: 2 };
  return items.sort((a, b) => order[a.severity] - order[b.severity]);
}
