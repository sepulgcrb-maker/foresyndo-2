import {
  ContractorExpenseCategory,
  ContractorTransaction,
  EquipmentItem,
  SupplierPurchaseOrder,
  WorkerItem,
} from '../types';

export type ResourceSyncSource = 'workforce' | 'equipment' | 'po';

export interface ResourcePendingSyncItem {
  key: string; // e.g. 'WRK:W-001', 'EQP:EQ-001', 'PO:PO-001'
  source: ResourceSyncSource;
  refId: string;
  label: string;
  recipient: string;
  category: ContractorExpenseCategory;
  amount: number;
  accruedTotal: number;
  alreadySynced: number;
  poId?: string;
  detailText: string;
}

export interface ResourceCostBreakdown {
  materialAndPO: number;
  labor: number;
  equipment: number;
  overheadAndOther: number;
  totalOutflow: number;
}

export interface ResourceCostSyncSummary {
  workforce: {
    accruedTotal: number;
    syncedTotal: number;
    recordedInFinance: number;
    pendingAmount: number;
    pendingItems: ResourcePendingSyncItem[];
    workersWithWage: number;
  };
  equipment: {
    accruedTotal: number;
    syncedTotal: number;
    recordedInFinance: number;
    pendingAmount: number;
    pendingItems: ResourcePendingSyncItem[];
    equipmentsWithRate: number;
  };
  po: {
    committedTotal: number;
    paidOrDpTotal: number;
    recordedInFinance: number;
    pendingAmount: number;
    pendingItems: ResourcePendingSyncItem[];
    unpaidCount: number;
    unpaidTotal: number;
  };
  totalPendingCount: number;
  totalPendingAmount: number;
  totalCommittedUnrecorded: number; // unpaid PO + pending syncs
  breakdown: ResourceCostBreakdown;
  allPendingItems: ResourcePendingSyncItem[];
}

const SYNC_TAG_REGEX = /\[SYNC:(WRK|EQP|PO):([^\]]+)\]/;

export function buildSyncTag(source: ResourceSyncSource, refId: string): string {
  const prefix = source === 'workforce' ? 'WRK' : source === 'equipment' ? 'EQP' : 'PO';
  return `[SYNC:${prefix}:${refId}]`;
}

export function extractSyncKey(trx: ContractorTransaction): string | null {
  if (trx.sourceRefId) return trx.sourceRefId;
  if (trx.poId) return `PO:${trx.poId}`;
  const notes = trx.notes || '';
  const match = notes.match(SYNC_TAG_REGEX);
  if (match) {
    return `${match[1]}:${match[2]}`;
  }
  return null;
}

export function calculateWorkerAccruedWage(w: WorkerItem): number {
  const wage = Math.max(0, Number(w.dailyWage) || 0);
  const days = Math.max(0, Number(w.daysWorked) || 0);
  return Math.round(wage * days);
}

export function calculateEquipmentUnitRate(eq: EquipmentItem): number {
  return Math.max(0, Number(eq.hourlyRate) || 0) + Math.max(0, Number(eq.fuelCostPerHM) || 0);
}

export function calculateEquipmentAccruedCost(eq: EquipmentItem): number {
  const qty = Math.max(1, Number(eq.quantity) || 1);
  const hm = Math.max(0, Number(eq.workHoursHM) || 0);
  return Math.round(qty * hm * calculateEquipmentUnitRate(eq));
}

export function computeResourceCostBreakdown(
  transactions: ContractorTransaction[]
): ResourceCostBreakdown {
  let materialAndPO = 0;
  let labor = 0;
  let equipment = 0;
  let overheadAndOther = 0;

  for (const t of transactions || []) {
    if (t.type !== 'Pengeluaran') continue;
    const amt = Math.max(0, Number(t.amount) || 0);
    if (t.category === 'Pengadaan Material & Supplier') {
      materialAndPO += amt;
    } else if (
      t.category === 'Upah Tenaga Kerja & Mandor' ||
      t.category === 'Kasbon Mandor & Subkontraktor'
    ) {
      labor += amt;
    } else if (t.category === 'Sewa Alat Berat & Solar BBM') {
      equipment += amt;
    } else {
      overheadAndOther += amt;
    }
  }

  return {
    materialAndPO,
    labor,
    equipment,
    overheadAndOther,
    totalOutflow: materialAndPO + labor + equipment + overheadAndOther,
  };
}

export function computeResourceCostSyncSummary(
  workers: WorkerItem[] = [],
  equipments: EquipmentItem[] = [],
  purchaseOrders: SupplierPurchaseOrder[] = [],
  transactions: ContractorTransaction[] = []
): ResourceCostSyncSummary {
  const syncedByKey = new Map<string, number>();
  for (const t of transactions || []) {
    if (t.type !== 'Pengeluaran') continue;
    const key = extractSyncKey(t);
    if (!key) continue;
    syncedByKey.set(key, (syncedByKey.get(key) || 0) + Math.max(0, Number(t.amount) || 0));
  }

  const breakdown = computeResourceCostBreakdown(transactions);

  // 1. Workforce
  const wrkPendingItems: ResourcePendingSyncItem[] = [];
  let wrkAccruedTotal = 0;
  let wrkSyncedTotal = 0;
  let workersWithWage = 0;

  for (const w of workers || []) {
    const accrued = calculateWorkerAccruedWage(w);
    if (accrued <= 0) continue;
    workersWithWage += 1;
    wrkAccruedTotal += accrued;
    const key = `WRK:${w.id}`;
    const synced = syncedByKey.get(key) || 0;
    wrkSyncedTotal += synced;
    const delta = Math.max(0, accrued - synced);
    if (delta > 0) {
      wrkPendingItems.push({
        key,
        source: 'workforce',
        refId: w.id,
        label: `Upah ${w.name} (${w.role})`,
        recipient: w.name,
        category: 'Upah Tenaga Kerja & Mandor',
        amount: delta,
        accruedTotal: accrued,
        alreadySynced: synced,
        detailText: `${w.daysWorked} HOK × Rp ${Number(w.dailyWage || 0).toLocaleString('id-ID')}${
          synced > 0 ? ` (sudah tercatat Rp ${synced.toLocaleString('id-ID')})` : ''
        }`,
      });
    }
  }

  // 2. Equipment
  const eqpPendingItems: ResourcePendingSyncItem[] = [];
  let eqpAccruedTotal = 0;
  let eqpSyncedTotal = 0;
  let equipmentsWithRate = 0;

  for (const eq of equipments || []) {
    const rate = calculateEquipmentUnitRate(eq);
    if (rate <= 0) continue;
    const accrued = calculateEquipmentAccruedCost(eq);
    if (accrued <= 0) continue;
    equipmentsWithRate += 1;
    eqpAccruedTotal += accrued;
    const key = `EQP:${eq.id}`;
    const synced = syncedByKey.get(key) || 0;
    eqpSyncedTotal += synced;
    const delta = Math.max(0, accrued - synced);
    if (delta > 0) {
      eqpPendingItems.push({
        key,
        source: 'equipment',
        refId: eq.id,
        label: `Biaya Alat ${eq.name}`,
        recipient: eq.operator ? `Operator: ${eq.operator}` : 'Vendor / Sewa Alat',
        category: 'Sewa Alat Berat & Solar BBM',
        amount: delta,
        accruedTotal: accrued,
        alreadySynced: synced,
        detailText: `${eq.quantity} unit × ${eq.workHoursHM} HM × Rp ${rate.toLocaleString('id-ID')}/HM${
          synced > 0 ? ` (sudah tercatat Rp ${synced.toLocaleString('id-ID')})` : ''
        }`,
      });
    }
  }

  // 3. Purchase Orders
  const poPendingItems: ResourcePendingSyncItem[] = [];
  let committedTotal = 0;
  let paidOrDpTotal = 0;
  let unpaidCount = 0;
  let unpaidTotal = 0;

  for (const po of purchaseOrders || []) {
    if (po.deliveryStatus === 'Draft') continue;
    const total = Math.max(0, Number(po.totalAmount) || 0);
    committedTotal += total;
    const key = `PO:${po.id}`;
    const recorded = syncedByKey.get(key) || 0;

    if (po.paymentStatus === 'Belum Lunas') {
      unpaidCount += 1;
      unpaidTotal += Math.max(0, total - recorded);
      continue;
    }

    const expectedPaid = po.paymentStatus === 'Lunas' ? total : Math.round(total * 0.3);
    paidOrDpTotal += expectedPaid;
    const delta = Math.max(0, expectedPaid - recorded);
    if (delta > 0) {
      poPendingItems.push({
        key,
        source: 'po',
        refId: po.id,
        poId: po.id,
        label: `PO ${po.poNumber} — ${po.materialItem}`,
        recipient: po.supplierName,
        category: 'Pengadaan Material & Supplier',
        amount: delta,
        accruedTotal: expectedPaid,
        alreadySynced: recorded,
        detailText: `${po.paymentStatus} (${po.quantity} ${po.unit})${
          recorded > 0 ? ` • tercatat Rp ${recorded.toLocaleString('id-ID')}` : ''
        }`,
      });
    }
  }

  const allPendingItems = [...wrkPendingItems, ...eqpPendingItems, ...poPendingItems];
  const wrkPendingAmt = wrkPendingItems.reduce((s, i) => s + i.amount, 0);
  const eqpPendingAmt = eqpPendingItems.reduce((s, i) => s + i.amount, 0);
  const poPendingAmt = poPendingItems.reduce((s, i) => s + i.amount, 0);

  return {
    workforce: {
      accruedTotal: wrkAccruedTotal,
      syncedTotal: wrkSyncedTotal,
      recordedInFinance: breakdown.labor,
      pendingAmount: wrkPendingAmt,
      pendingItems: wrkPendingItems,
      workersWithWage,
    },
    equipment: {
      accruedTotal: eqpAccruedTotal,
      syncedTotal: eqpSyncedTotal,
      recordedInFinance: breakdown.equipment,
      pendingAmount: eqpPendingAmt,
      pendingItems: eqpPendingItems,
      equipmentsWithRate,
    },
    po: {
      committedTotal,
      paidOrDpTotal,
      recordedInFinance: breakdown.materialAndPO,
      pendingAmount: poPendingAmt,
      pendingItems: poPendingItems,
      unpaidCount,
      unpaidTotal,
    },
    totalPendingCount: allPendingItems.length,
    totalPendingAmount: wrkPendingAmt + eqpPendingAmt + poPendingAmt,
    totalCommittedUnrecorded: wrkPendingAmt + eqpPendingAmt + poPendingAmt + unpaidTotal,
    breakdown,
    allPendingItems,
  };
}

export function buildTransactionsFromPendingItems(
  items: ResourcePendingSyncItem[],
  existingCount: number,
  approvedBy: string,
  dateIso: string = new Date().toISOString().split('T')[0]
): ContractorTransaction[] {
  const [yr, mo] = dateIso.split('-');
  const stamp = Date.now();
  return items.map((item, idx) => {
    const seq = String(existingCount + idx + 1).padStart(3, '0');
    const sourcePrefix =
      item.source === 'workforce' ? 'UPH' : item.source === 'equipment' ? 'ALT' : 'PO';
    return {
      id: `TRX-SYNC-${sourcePrefix}-${stamp}-${idx}`,
      transactionNumber: `TRX-SYNC/${yr}/${mo}-${seq}`,
      date: dateIso,
      type: 'Pengeluaran',
      category: item.category,
      description: `${item.label} (${item.detailText})`,
      amount: item.amount,
      paymentMethod: 'Transfer Bank',
      recipientOrPayer: item.recipient,
      receiptRef: item.poId ? `SYNC-${item.refId}` : `AUTO-${sourcePrefix}-${dateIso}`,
      approvedBy: approvedBy || 'Sistem',
      status: 'Terverifikasi',
      notes: `${buildSyncTag(item.source, item.refId)} Sinkronisasi otomatis dari modul ${
        item.source === 'workforce'
          ? 'Tenaga Kerja'
          : item.source === 'equipment'
          ? 'Monitoring Alat'
          : 'Rekanan Supplier & PO'
      }.`,
      poId: item.poId,
      sourceModule: item.source,
      sourceRefId: item.key,
    };
  });
}
