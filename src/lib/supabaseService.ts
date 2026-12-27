import { getSupabase } from './supabase';
import {
  DOCUMENTS_BUCKET,
  IMAGES_BUCKET,
  isDataUrl,
  uploadDataUrlToSupabaseStorage,
  deleteFromSupabaseStorage,
  parseSupabaseStorageLocation,
  formatBytesSize,
} from './supabaseStorage';
import {
  ProjectInfo,
  ProjectDocument,
  DailyLog,
  MaterialItem,
  WorkItem,
  WorkerItem,
  WorkerAllocation,
  DailyAttendance,
  EquipmentItem,
  AuditLog,
  PaymentTerm,
  PhotoItem,
  CalendarEvent,
  NotificationItem,
  SupplierPartner,
  SupplierPurchaseOrder,
  ContractorTransaction,
  CategoryPekerjaan,
  DocumentCategory,
  WeatherCondition,
  StakeholderRoleProfile,
  StakeholderRoleKey,
} from '../types';
import { INITIAL_CALENDAR_EVENTS, INITIAL_WORK_ITEMS } from '../data/initialData';

const OFFICIAL_CONTRACT_VALUE = 22380511369;
const OFFICIAL_CONTRACT_NUMBER = '001/SPK-KONS/FGI-BKS/XII/2026';
const OFFICIAL_CONTRACTOR_NAME = 'PT. BUMI KARYA SARANAMAS';
const OFFICIAL_CONTRACTOR_DIRECTOR = 'Ir. SUHADI';
const OFFICIAL_CONTRACTOR_ADDRESS = 'Jl. Setu KM 2 Dusun Pasirangin RT. 001 RW 003, Pasir Angin, Cileungsi';
const OFFICIAL_START_DATE = '2027-01-05';
const OFFICIAL_END_DATE = '2028-01-05';
const OFFICIAL_TERMIN_GROSS_25 = 5595127842; // Math.round(22380511369 * 0.25)
const OFFICIAL_TERMIN_RETENTION_5 = 279756392; // Math.round(5595127842 * 0.05)
const OFFICIAL_TERMIN_NET_25 = 5315371450; // 5595127842 - 279756392
const OFFICIAL_RETENTION_TERM_5 = 1119025568; // Math.round(22380511369 * 0.05)

const LEGACY_CONTRACT_VALUES = new Set([14461760981, 14406200000]);
const LEGACY_TERMIN_25_VALUES = new Set([3615440245, 3601550000]);
const LEGACY_RETENTION_5_VALUES = new Set([723088049, 720310000]);

let cloudBridgeAvailable: boolean | null = null;

async function safeFetchBridgeJson(
  url: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: any | null }> {
  if (typeof window === 'undefined' || cloudBridgeAvailable === false) {
    return { ok: false, status: 0, data: null };
  }
  const resp = await fetch(url, init);
  const contentType = resp.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    // Static hosting / SPA fallback returned HTML (e.g., <!doctype html>) instead of JSON API
    cloudBridgeAvailable = false;
    return { ok: false, status: resp.status, data: null };
  }
  if (!resp.ok) {
    return { ok: false, status: resp.status, data: null };
  }
  const data = await resp.json();
  cloudBridgeAvailable = true;
  return { ok: true, status: resp.status, data };
}

function isLegacyContractorName(name?: string | null): boolean {
  if (!name) return true;
  const lower = name.toLowerCase();
  return (
    lower.includes('gong') ||
    lower.includes('pamungkas') ||
    /\bmbe\b/.test(lower) ||
    /\bgmp\b/.test(lower) ||
    lower.includes('pt.gmp') ||
    lower.includes('foresyndo') ||
    lower.includes('bangun cipta') ||
    lower.includes('konstruksi nusantara')
  );
}

function normalizeContractorName(name?: string | null): string {
  return isLegacyContractorName(name) ? OFFICIAL_CONTRACTOR_NAME : String(name);
}

function normalizeContractorProfile(profile?: ProjectInfo['contractorProfile']): ProjectInfo['contractorProfile'] {
  if (!profile) return profile;
  const shouldUpdateCompany = isLegacyContractorName(profile.companyName);
  const shouldUpdateDir =
    !profile.management?.director ||
    /rohman|priyambodo/i.test(profile.management.director);
  const shouldUpdateAddr =
    !profile.address || /bukit cimanggu|cibadak|tanah sereal/i.test(profile.address);
  const shouldUpdateEmail = !profile.email || /pt\.gmp/i.test(profile.email);
  const shouldUpdateWa = !profile.whatsapp || /8807\s*-\s*7097/.test(profile.whatsapp);
  const shouldUpdateNpwp = !profile.npwp || profile.npwp.includes('61.289.845');
  const shouldUpdateNib = !profile.nib || profile.nib.includes('1410220080338');
  const shouldUpdateIujk = !profile.iujkNumber || profile.iujkNumber.includes('1410220080338');
  return {
    ...profile,
    companyName: shouldUpdateCompany ? OFFICIAL_CONTRACTOR_NAME : profile.companyName,
    brandName: isLegacyContractorName(profile.brandName) ? OFFICIAL_CONTRACTOR_NAME : profile.brandName,
    address: shouldUpdateAddr ? OFFICIAL_CONTRACTOR_ADDRESS : profile.address,
    email: shouldUpdateEmail ? '-' : profile.email,
    whatsapp: shouldUpdateWa ? '-' : profile.whatsapp,
    npwp: shouldUpdateNpwp ? '-' : profile.npwp,
    nib: shouldUpdateNib ? '-' : profile.nib,
    iujkNumber: shouldUpdateIujk ? '-' : profile.iujkNumber,
    bankAccountHolder: isLegacyContractorName(profile.bankAccountHolder)
      ? OFFICIAL_CONTRACTOR_NAME
      : profile.bankAccountHolder,
    notes: replaceLegacyContractText(profile.notes),
    management: {
      ...profile.management,
      director: shouldUpdateDir ? OFFICIAL_CONTRACTOR_DIRECTOR : profile.management.director,
    },
  };
}

function replaceLegacyContractText(text: string | undefined): string {
  if (!text) return '';
  return text
    .replace(/PT\.?\s*GONG\s+MBE\s+LINK\s+PAMUNGKAS/gi, OFFICIAL_CONTRACTOR_NAME)
    .replace(/PT\.?\s*GONG\s+MBE\s+LINK/gi, OFFICIAL_CONTRACTOR_NAME)
    .replace(/GONG\s+MBE\s+LINK\s+PAMUNGKAS/gi, OFFICIAL_CONTRACTOR_NAME)
    .replace(/GONG\s+MBE/gi, OFFICIAL_CONTRACTOR_NAME)
    .replace(/PT\.?\s*Konstruksi\s+Nusantara\s+Prima/gi, OFFICIAL_CONTRACTOR_NAME)
    .replace(/Rohman\s+Priyambodo/gi, OFFICIAL_CONTRACTOR_DIRECTOR)
    .replace(/Bukit\s+Cimanggu\s+City,\s*Jl\.\s*Raya\s+Baru\s+Ruko\s+No\.\s*5(,\s*Desa\s+Cibadak\s+Kec\.\s*Tanah\s+Sereal|,\s*Bogor)?/gi, OFFICIAL_CONTRACTOR_ADDRESS)
    .replace(/pt\.gmp12@gmail\.com/gi, '-')
    .replace(/61\.289\.845\.2-404\.000/g, '-')
    .replace(/141022008033803380001/g, '-')
    .replace(/1410220080338/g, '-')
    .replace(/\+62\s*812\s*-\s*8807\s*-\s*7097/g, '-')
    .replace(/PO-GMP\//gi, 'PO-BKS/')
    .replace(/TRX-GMP\//gi, 'TRX-BKS/')
    .replace(/LOK-GMP\//gi, 'LOK-BKS/')
    .replace(/PR-2026-FGI-004/gi, OFFICIAL_CONTRACT_NUMBER)
    .replace(/048\/SPK-FS\/V\/2025/gi, OFFICIAL_CONTRACT_NUMBER)
    .replace(/Rp\s*14\.461\.760\.981/gi, 'Rp 22.380.511.369')
    .replace(/Rp\s*14\.406\.200\.000/gi, 'Rp 22.380.511.369')
    .replace(/Rp\s*13\.028\.613\.496/gi, 'Rp 19.461.314.234')
    .replace(/Rp\s*1\.433\.147\.485/gi, 'Rp 2.140.744.566')
    .replace(/Rp\s*3\.615\.440\.245/gi, 'Rp 5.595.127.842')
    .replace(/Rp\s*3\.601\.550\.000/gi, 'Rp 5.595.127.842')
    .replace(/Rp\s*3\.434\.668\.233/gi, 'Rp 5.315.371.450')
    .replace(/Rp\s*180\.772\.012/gi, 'Rp 279.756.392')
    .replace(/Rp\s*723\.088\.049/gi, 'Rp 1.119.025.568')
    .replace(/Rp\s*720\.310\.000/gi, 'Rp 1.119.025.568');
}

function normalizeContractValue(rawVal: unknown): number {
  const num = Number(rawVal);
  if (!Number.isFinite(num) || num <= 0 || LEGACY_CONTRACT_VALUES.has(Math.round(num))) {
    return OFFICIAL_CONTRACT_VALUE;
  }
  return num;
}

function normalizeLegacyPaymentTerm(term: PaymentTerm): PaymentTerm {
  // Jangan timpa termin baru yang sudah memakai skema kontrak DP+Progres / Progres Murni
  if (term.paymentScheme || term.paymentType) {
    return term;
  }
  const roundedGross = Math.round(Number(term.grossValue || 0));
  if (term.termNumber === 5 && (LEGACY_RETENTION_5_VALUES.has(roundedGross) || roundedGross === 0)) {
    return {
      ...term,
      grossValue: OFFICIAL_RETENTION_TERM_5,
      retentionPercent: 0,
      retentionValue: 0,
      netPayableValue: OFFICIAL_RETENTION_TERM_5,
    };
  }
  if (term.termNumber >= 1 && term.termNumber <= 4 && (LEGACY_TERMIN_25_VALUES.has(roundedGross) || roundedGross === 0)) {
    return {
      ...term,
      grossValue: OFFICIAL_TERMIN_GROSS_25,
      retentionPercent: 5,
      retentionValue: OFFICIAL_TERMIN_RETENTION_5,
      netPayableValue: OFFICIAL_TERMIN_NET_25,
    };
  }
  return term;
}

function isLegacyScheduleDate(d?: string | null, kind: 'start' | 'end' = 'start'): boolean {
  if (!d) return true;
  if (kind === 'start') {
    return d === '2026-09-01' || d === '2026-01-05';
  }
  return d === '2027-06-01' || d === '2027-05-28' || d === '2027-01-05';
}

function normalizeTermDueDate(term: PaymentTerm): PaymentTerm {
  const dpDueMap: Record<number, string> = {
    1: '2027-01-12',
    2: '2027-04-05',
    3: '2027-07-05',
    4: '2027-10-05',
    5: '2027-11-15',
    6: '2028-01-05',
    7: '2028-07-03',
  };
  const progDueMap: Record<number, string> = {
    1: '2027-04-05',
    2: '2027-07-05',
    3: '2027-10-05',
    4: '2027-11-15',
    5: '2028-01-05',
    6: '2028-07-03',
  };
  const isLegacyDue =
    !term.dueDate ||
    term.dueDate.startsWith('2026-') ||
    term.dueDate === '2027-01-05' ||
    term.dueDate === '2027-07-04';
  if (!isLegacyDue) return term;
  const map = term.paymentScheme === 'PROGRES_ONLY' ? progDueMap : dpDueMap;
  const mappedDue = map[term.termNumber];
  return mappedDue ? { ...term, dueDate: mappedDue } : term;
}

function normalizeWorkItemsToOfficialRAB(items?: WorkItem[]): WorkItem[] | undefined {
  if (!items || items.length === 0) return INITIAL_WORK_ITEMS.map((w) => ({ ...w }));
  const hasLegacyItems =
    items.some(
      (w) =>
        w.id === 'WI-10' ||
        w.id === 'WI-11' ||
        w.id === 'WI-14' ||
        /kolam renang|pekerjaan cafe|sewa mobil crane/i.test(w.name) ||
        w.volumeTarget === 229621500 ||
        w.startDate?.startsWith('2026-')
    );
  if (!hasLegacyItems) return items;

  const progressByNo = new Map<number, WorkItem>();
  items.forEach((w) => progressByNo.set(w.no, w));

  return INITIAL_WORK_ITEMS.map((official) => {
    const prev = progressByNo.get(official.no);
    if (!prev) return { ...official };
    const realized = Number(prev.realizedProgressPercent || 0);
    const target = Number(prev.targetProgressPercent || 0);
    return {
      ...official,
      realizedProgressPercent: realized,
      targetProgressPercent: target,
      volumeRealized: realized > 0 ? Math.round((official.volumeTarget * realized) / 100) : 0,
      status: prev.status || official.status,
    };
  });
}

function normalizeCalendarEvents(events?: CalendarEvent[]): CalendarEvent[] | undefined {
  if (!events || events.length === 0) return INITIAL_CALENDAR_EVENTS.map((e) => ({ ...e }));
  const hasLegacyDefaultDates = events.some(
    (e) =>
      (e.id === 'CAL-01' && (e.date === '2026-09-01' || e.date === '2026-01-05')) ||
      (e.id === 'CAL-02' && e.date?.startsWith('2026-')) ||
      (e.id === 'CAL-10' && e.date === '2027-05-15')
  );
  if (!hasLegacyDefaultDates) {
    return events.map((ev) => ({
      ...ev,
      title: replaceLegacyContractText(ev.title),
      description: replaceLegacyContractText(ev.description),
    }));
  }
  const officialIds = new Set(INITIAL_CALENDAR_EVENTS.map((e) => e.id));
  const customOnly = events
    .filter((e) => !officialIds.has(e.id))
    .map((ev) => ({
      ...ev,
      title: replaceLegacyContractText(ev.title),
      description: replaceLegacyContractText(ev.description),
    }));
  return [...INITIAL_CALENDAR_EVENTS.map((e) => ({ ...e })), ...customOnly];
}

function normalizeLegacyPayload(payload: ProjectSyncPayload): ProjectSyncPayload {
  const rawStart = payload.projectInfo?.startDate;
  const rawEnd = payload.projectInfo?.targetEndDate;
  const rawContractNo = payload.projectInfo?.contractNumber;
  return {
    ...payload,
    projectInfo: {
      ...payload.projectInfo,
      contractValue: normalizeContractValue(payload.projectInfo?.contractValue),
      contractor: normalizeContractorName(payload.projectInfo?.contractor),
      contractorProfile: normalizeContractorProfile(payload.projectInfo?.contractorProfile),
      contractNumber:
        !rawContractNo || rawContractNo === 'PR-2026-FGI-004'
          ? OFFICIAL_CONTRACT_NUMBER
          : rawContractNo,
      startDate: isLegacyScheduleDate(rawStart, 'start') ? OFFICIAL_START_DATE : String(rawStart),
      targetEndDate: isLegacyScheduleDate(rawEnd, 'end') ? OFFICIAL_END_DATE : String(rawEnd),
    },
    workItems: normalizeWorkItemsToOfficialRAB(payload.workItems),
    paymentTerms: payload.paymentTerms?.map((t) => normalizeTermDueDate(normalizeLegacyPaymentTerm(t))),
    documents: (payload.documents || []).map((doc) => ({
      ...doc,
      title: replaceLegacyContractText(doc.title),
      uploadedBy: replaceLegacyContractText(doc.uploadedBy),
      description: replaceLegacyContractText(doc.description),
      tags: Array.isArray(doc.tags) ? doc.tags.map((t) => replaceLegacyContractText(t)) : [],
      reviewNotes: Array.isArray(doc.reviewNotes)
        ? doc.reviewNotes.map((rn) => ({
            ...rn,
            comment: replaceLegacyContractText(rn.comment),
            authorName: replaceLegacyContractText(rn.authorName),
          }))
        : doc.reviewNotes,
      signatories: Array.isArray(doc.signatories)
        ? doc.signatories.map((sig) => ({
            ...sig,
            name: replaceLegacyContractText(sig.name),
          }))
        : doc.signatories,
    })),
    materials: payload.materials?.map((m) => ({
      ...m,
      submittedBy: m.submittedBy ? replaceLegacyContractText(m.submittedBy) : m.submittedBy,
      approvalNotes: m.approvalNotes ? replaceLegacyContractText(m.approvalNotes) : m.approvalNotes,
    })),
    calendarEvents: normalizeCalendarEvents(payload.calendarEvents),
    notifications: payload.notifications?.map((n) => ({
      ...n,
      message: replaceLegacyContractText(n.message),
      title: replaceLegacyContractText(n.title),
      uploaderName: n.uploaderName ? replaceLegacyContractText(n.uploaderName) : n.uploaderName,
    })),
    auditLogs: payload.auditLogs?.map((log) => ({
      ...log,
      userName: replaceLegacyContractText(log.userName),
      action: replaceLegacyContractText(log.action),
      details: replaceLegacyContractText(log.details),
    })),
    purchaseOrders: payload.purchaseOrders?.map((po) => ({
      ...po,
      poNumber: replaceLegacyContractText(po.poNumber),
      notes: po.notes ? replaceLegacyContractText(po.notes) : po.notes,
      signedBy: replaceLegacyContractText(po.signedBy),
    })),
    contractorTransactions: payload.contractorTransactions?.map((tx) => {
      const roundedAmount = Math.round(Number(tx.amount || 0));
      const isLegacyDP = tx.category === 'Penerimaan Termin Owner' && LEGACY_TERMIN_25_VALUES.has(roundedAmount);
      return {
        ...tx,
        transactionNumber: replaceLegacyContractText(tx.transactionNumber),
        amount: isLegacyDP ? OFFICIAL_TERMIN_GROSS_25 : tx.amount,
        description: replaceLegacyContractText(tx.description),
        recipientOrPayer: replaceLegacyContractText(tx.recipientOrPayer),
        approvedBy: replaceLegacyContractText(tx.approvedBy),
        notes: replaceLegacyContractText(tx.notes),
      };
    }),
    stakeholderProfiles: payload.stakeholderProfiles
      ? (Object.fromEntries(
          Object.entries(payload.stakeholderProfiles).map(([key, prof]) => {
            if (!prof) return [key, prof];
            if (key === 'Kontraktor' || key === 'Site Manager') {
              return [
                key,
                {
                  ...prof,
                  company: normalizeContractorName(prof.company),
                  personName: replaceLegacyContractText(prof.personName),
                  skNumber: prof.skNumber ? replaceLegacyContractText(prof.skNumber) : prof.skNumber,
                  email: prof.email && /pt\.gmp/i.test(prof.email) ? '-' : prof.email,
                  phone: prof.phone && /8807\s*-\s*7097/.test(prof.phone) ? '-' : prof.phone,
                },
              ];
            }
            return [
              key,
              {
                ...prof,
                company: replaceLegacyContractText(prof.company),
                personName: replaceLegacyContractText(prof.personName),
              },
            ];
          })
        ) as Record<StakeholderRoleKey, StakeholderRoleProfile>)
      : payload.stakeholderProfiles,
  };
}

export interface ProjectSyncPayload {
  projectId: string;
  projectInfo: ProjectInfo;
  documents: ProjectDocument[];
  dailyLogs: DailyLog[];
  materials?: MaterialItem[];
  workItems?: WorkItem[];
  workers?: WorkerItem[];
  allocations?: WorkerAllocation[];
  equipments?: EquipmentItem[];
  auditLogs?: AuditLog[];
  paymentTerms?: PaymentTerm[];
  photos?: PhotoItem[];
  calendarEvents?: CalendarEvent[];
  notifications?: NotificationItem[];
  customCategories?: string[];
  customMaterialCategories?: string[];
  suppliers?: SupplierPartner[];
  purchaseOrders?: SupplierPurchaseOrder[];
  contractorTransactions?: ContractorTransaction[];
  userNames?: Record<string, string>;
  rolePins?: Record<string, string>;
  stakeholderProfiles?: Record<StakeholderRoleKey, StakeholderRoleProfile>;
  bastInspections?: Record<string, any>;
  bastDocumentData?: Record<string, any>;
  legalDocuments?: any;
  hseData?: any;
  rfiNcrTickets?: any[];
  syncedAt?: string;
  syncedBy?: string;
}

export interface SupabaseTestResult {
  success: boolean;
  message: string;
  latencyMs?: number;
  projectUrl?: string;
  tablesFound?: string[];
}

export interface SupabaseSyncResult {
  success: boolean;
  message: string;
  syncedAt: string;
  counts: {
    documents: number;
    dailyLogs: number;
    materials: number;
    workItems: number;
    auditLogs: number;
  };
  error?: string;
}

const DEFAULT_PROJECT_ID = 'FORESYNDO-PROJECT-2';

/**
 * Returns the ready-to-use SQL Migration script.
 */
export function getSupabaseSqlSchema(): string {
  return `-- ====================================================================
-- SKEMA DATABASE SUPABASE
-- FORESYNDO PROJECT 2
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS public.project_snapshots (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  data JSONB NOT NULL,
  synced_by TEXT DEFAULT 'System',
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.project_info (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT,
  owner TEXT NOT NULL,
  contractor TEXT NOT NULL,
  consultant TEXT NOT NULL,
  location TEXT NOT NULL,
  contract_number TEXT,
  contract_value NUMERIC DEFAULT 0,
  start_date TEXT,
  end_date TEXT,
  duration_weeks INTEGER DEFAULT 24,
  status TEXT DEFAULT 'Berjalan',
  current_week INTEGER DEFAULT 1,
  raw_data JSONB,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.project_documents (
  id TEXT PRIMARY KEY,
  document_number TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  file_type TEXT DEFAULT 'PDF',
  file_size TEXT,
  file_url TEXT,
  status TEXT DEFAULT 'Draft',
  version TEXT DEFAULT 'v1.0',
  upload_date TEXT,
  uploaded_by TEXT,
  uploaded_by_role TEXT,
  description TEXT,
  confidentiality TEXT DEFAULT 'Internal Proyek',
  signatures JSONB DEFAULT '[]'::jsonb,
  review_notes JSONB DEFAULT '[]'::jsonb,
  raw_data JSONB,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.daily_logs (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  weather TEXT DEFAULT 'Cerah',
  worker_count INTEGER DEFAULT 0,
  mandor_name TEXT,
  activity_summary TEXT,
  volume_done TEXT,
  photos TEXT[] DEFAULT ARRAY[]::TEXT[],
  notes TEXT,
  created_by TEXT,
  raw_data JSONB,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.work_items (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  weight NUMERIC DEFAULT 0,
  unit TEXT,
  volume NUMERIC DEFAULT 0,
  price_per_unit NUMERIC DEFAULT 0,
  total_price NUMERIC DEFAULT 0,
  weekly_plan NUMERIC[] DEFAULT ARRAY[]::NUMERIC[],
  weekly_actual NUMERIC[] DEFAULT ARRAY[]::NUMERIC[],
  status TEXT DEFAULT 'Belum Mulai',
  raw_data JSONB,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.material_inventory (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL,
  total_rab NUMERIC DEFAULT 0,
  ordered NUMERIC DEFAULT 0,
  arrived NUMERIC DEFAULT 0,
  used NUMERIC DEFAULT 0,
  stock NUMERIC DEFAULT 0,
  status TEXT DEFAULT 'Aman',
  min_threshold NUMERIC DEFAULT 0,
  supplier TEXT,
  last_updated TEXT,
  raw_data JSONB,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.workers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  trade TEXT NOT NULL,
  mandor TEXT,
  phone TEXT,
  status TEXT DEFAULT 'Aktif',
  daily_rate NUMERIC DEFAULT 0,
  rating NUMERIC DEFAULT 5,
  raw_data JSONB,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.equipments (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  capacity TEXT,
  operator TEXT,
  daily_rent_cost NUMERIC DEFAULT 0,
  condition TEXT DEFAULT 'Baik',
  location TEXT,
  working_hours_today NUMERIC DEFAULT 0,
  total_working_hours NUMERIC DEFAULT 0,
  fuel_level TEXT DEFAULT '80%',
  raw_data JSONB,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.payment_terms (
  term_number INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  percentage NUMERIC NOT NULL,
  planned_amount NUMERIC NOT NULL,
  target_progress NUMERIC NOT NULL,
  invoice_number TEXT,
  status TEXT DEFAULT 'Terkunci',
  submission_date TEXT,
  verification_date_mk TEXT,
  approval_date_owner TEXT,
  notes TEXT,
  raw_data JSONB,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  action TEXT NOT NULL,
  role TEXT,
  user_name TEXT,
  details TEXT,
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_documents_category
  ON public.project_documents(category);

CREATE INDEX IF NOT EXISTS idx_documents_status
  ON public.project_documents(status);

CREATE INDEX IF NOT EXISTS idx_daily_logs_date
  ON public.daily_logs(date);

CREATE INDEX IF NOT EXISTS idx_material_status
  ON public.material_inventory(status);

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp
  ON public.audit_logs(timestamp);

ALTER TABLE public.project_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_info ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_terms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Akses publik snapshots"
ON public.project_snapshots;

CREATE POLICY "Akses publik snapshots"
ON public.project_snapshots
FOR ALL
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Akses publik project info"
ON public.project_info;

CREATE POLICY "Akses publik project info"
ON public.project_info
FOR ALL
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Akses publik documents"
ON public.project_documents;

CREATE POLICY "Akses publik documents"
ON public.project_documents
FOR ALL
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Akses publik daily logs"
ON public.daily_logs;

CREATE POLICY "Akses publik daily logs"
ON public.daily_logs
FOR ALL
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Akses publik work items"
ON public.work_items;

CREATE POLICY "Akses publik work items"
ON public.work_items
FOR ALL
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Akses publik materials"
ON public.material_inventory;

CREATE POLICY "Akses publik materials"
ON public.material_inventory
FOR ALL
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Akses publik workers"
ON public.workers;

CREATE POLICY "Akses publik workers"
ON public.workers
FOR ALL
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Akses publik equipments"
ON public.equipments;

CREATE POLICY "Akses publik equipments"
ON public.equipments
FOR ALL
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Akses publik payment terms"
ON public.payment_terms;

CREATE POLICY "Akses publik payment terms"
ON public.payment_terms
FOR ALL
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Akses publik audit logs"
ON public.audit_logs;

CREATE POLICY "Akses publik audit logs"
ON public.audit_logs
FOR ALL
USING (true)
WITH CHECK (true);

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime
    ADD TABLE public.project_snapshots;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime
    ADD TABLE public.project_documents;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime
    ADD TABLE public.daily_logs;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime
    ADD TABLE public.payment_terms;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

INSERT INTO public.project_info (
  id,
  name,
  code,
  owner,
  contractor,
  consultant,
  location,
  contract_number,
  contract_value,
  start_date,
  end_date,
  duration_weeks,
  status,
  current_week
)
VALUES (
  'FORESYNDO-PROJECT-2',
  'Pembangunan Gedung Kantor & Fasilitas Produksi Foresyndo 2',
  'FS-2025-002',
  'PT. FORESYNDO GLOBAL INDONESIA',
  'PT. BUMI KARYA SARANAMAS',
  'PT. Mitra Cipta Engineering (Konsultan MK)',
  'Kecamatan Jatitujuh, Kabupaten Majalengka, Jawa Barat',
  '001/SPK-KONS/FGI-BKS/XII/2026',
  22380511369,
  '2027-01-05',
  '2028-01-05',
  52,
  'Berjalan',
  1
)
ON CONFLICT (id) DO NOTHING;

${getUnintegratedTablesSqlSchema()}
`;
}

/**
 * Skrip SQL khusus untuk 15 tabel operasional yang belum terintegrasi ke Supabase.
 */
export function getUnintegratedTablesSqlSchema(): string {
  return `-- ====================================================================
-- SKEMA SQL TABEL OPERASIONAL BARU (BELUM TERINTEGRASI KE SUPABASE)
-- FORESYNDO PROJECT 2
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.worker_allocations (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  worker_id TEXT NOT NULL,
  worker_name TEXT NOT NULL,
  worker_role TEXT NOT NULL,
  work_item_id TEXT NOT NULL,
  work_item_name TEXT NOT NULL,
  work_item_category TEXT,
  allocated_hours NUMERIC DEFAULT 0,
  assigned_date TEXT NOT NULL,
  target_output NUMERIC DEFAULT 0,
  actual_output NUMERIC DEFAULT 0,
  unit TEXT,
  status TEXT DEFAULT 'Dalam Pengerjaan',
  notes TEXT,
  raw_data JSONB,
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_worker_allocations_project_id ON public.worker_allocations(project_id);
CREATE INDEX IF NOT EXISTS idx_worker_allocations_assigned_date ON public.worker_allocations(assigned_date);

CREATE TABLE IF NOT EXISTS public.daily_attendances (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  date TEXT NOT NULL,
  worker_id TEXT NOT NULL,
  worker_name TEXT NOT NULL,
  role TEXT,
  is_present BOOLEAN DEFAULT true,
  overtime_hours NUMERIC DEFAULT 0,
  notes TEXT,
  raw_data JSONB,
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_daily_attendances_date ON public.daily_attendances(date);

CREATE TABLE IF NOT EXISTS public.project_photos (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  date TEXT NOT NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  uploaded_by TEXT NOT NULL,
  notes TEXT,
  raw_data JSONB,
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_project_photos_category ON public.project_photos(category);
CREATE INDEX IF NOT EXISTS idx_project_photos_date ON public.project_photos(date);

CREATE TABLE IF NOT EXISTS public.calendar_events (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  end_date TEXT,
  type TEXT NOT NULL DEFAULT 'milestone',
  status TEXT NOT NULL DEFAULT 'Mendatang',
  description TEXT,
  location TEXT,
  assigned_role TEXT,
  is_custom BOOLEAN DEFAULT false,
  raw_data JSONB,
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_calendar_events_date ON public.calendar_events(date);

CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  timestamp TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT false,
  category TEXT DEFAULT 'system',
  document_id TEXT,
  uploader_role TEXT,
  uploader_name TEXT,
  raw_data JSONB,
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON public.notifications(is_read);

CREATE TABLE IF NOT EXISTS public.stakeholder_profiles (
  role TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  role_name TEXT NOT NULL,
  company TEXT NOT NULL,
  person_name TEXT NOT NULL,
  position TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  sk_number TEXT,
  digital_signature_active BOOLEAN DEFAULT false,
  avatar_url TEXT,
  permissions JSONB NOT NULL,
  raw_data JSONB,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.contractor_profiles (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  company_name TEXT NOT NULL,
  brand_name TEXT,
  address TEXT NOT NULL,
  city TEXT,
  province TEXT,
  postal_code TEXT,
  phone TEXT,
  whatsapp TEXT,
  email TEXT,
  website TEXT,
  npwp TEXT NOT NULL,
  nib TEXT NOT NULL,
  iujk_number TEXT NOT NULL,
  sbu_number TEXT,
  classification TEXT,
  logo_url TEXT,
  bank_name TEXT,
  bank_account_number TEXT,
  bank_account_holder TEXT,
  notes TEXT,
  management JSONB,
  raw_data JSONB,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.bast_submissions (
  submission_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  submission_number TEXT NOT NULL,
  submission_date TEXT NOT NULL,
  target_handover_date TEXT,
  contractor_representative TEXT,
  contractor_position TEXT,
  contractor_notes TEXT,
  stage TEXT NOT NULL DEFAULT 'draft',
  attachments JSONB DEFAULT '[]'::jsonb,
  punch_list JSONB DEFAULT '[]'::jsonb,
  mk_recommendation_letter_no TEXT,
  mk_recommendation_date TEXT,
  mk_recommendation_notes TEXT,
  mk_verified_by TEXT,
  owner_approval_date TEXT,
  owner_approval_notes TEXT,
  owner_approved_by TEXT,
  bast_number TEXT,
  title TEXT,
  scope_description TEXT,
  contract_nominal NUMERIC DEFAULT 0,
  handover_date TEXT,
  maintenance_period_days INTEGER DEFAULT 180,
  maintenance_end_date TEXT,
  retention_percent NUMERIC DEFAULT 5,
  retention_value NUMERIC DEFAULT 0,
  contractor_signature JSONB,
  mk_signature JSONB,
  owner_signature JSONB,
  is_completed BOOLEAN DEFAULT false,
  raw_data JSONB,
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bast_submissions_stage ON public.bast_submissions(stage);

CREATE TABLE IF NOT EXISTS public.bast_punch_lists (
  id TEXT PRIMARY KEY,
  submission_id TEXT REFERENCES public.bast_submissions(submission_id) ON DELETE CASCADE,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  sector_name TEXT NOT NULL,
  description TEXT NOT NULL,
  severity TEXT DEFAULT 'Ringan',
  deadline_date TEXT,
  is_resolved BOOLEAN DEFAULT false,
  resolved_date TEXT,
  verified_by_mk BOOLEAN DEFAULT false,
  photo_url TEXT,
  raw_data JSONB,
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bast_punch_lists_submission ON public.bast_punch_lists(submission_id);

CREATE TABLE IF NOT EXISTS public.rab_sectors (
  sector_number INTEGER PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  name TEXT NOT NULL,
  budget NUMERIC NOT NULL DEFAULT 0,
  percentage NUMERIC NOT NULL DEFAULT 0,
  raw_data JSONB,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.rab_items (
  code TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  sector_number INTEGER NOT NULL REFERENCES public.rab_sectors(sector_number) ON DELETE CASCADE,
  description TEXT NOT NULL,
  volume NUMERIC NOT NULL DEFAULT 0,
  unit TEXT NOT NULL,
  unit_price NUMERIC NOT NULL DEFAULT 0,
  total_price NUMERIC NOT NULL DEFAULT 0,
  bobot_percent NUMERIC NOT NULL DEFAULT 0,
  target_progress_25_percent NUMERIC DEFAULT 0,
  raw_data JSONB,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rab_items_sector_number ON public.rab_items(sector_number);

CREATE TABLE IF NOT EXISTS public.user_roles_pins (
  role TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  pin TEXT NOT NULL,
  user_name TEXT,
  last_login TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.material_approvals (
  id TEXT PRIMARY KEY,
  material_id TEXT NOT NULL REFERENCES public.material_inventory(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  status TEXT DEFAULT 'Menunggu Approval',
  submitted_by TEXT,
  submission_date TEXT,
  approved_by TEXT,
  approved_at TEXT,
  approval_notes TEXT,
  rejection_reason TEXT,
  inspection_doc_ref TEXT,
  barcode TEXT,
  batch_number TEXT,
  location_rack TEXT,
  raw_data JSONB,
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_material_approvals_material_id ON public.material_approvals(material_id);

CREATE TABLE IF NOT EXISTS public.material_projections (
  material_id TEXT PRIMARY KEY REFERENCES public.material_inventory(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  projected_total_demand NUMERIC DEFAULT 0,
  projected_remaining_demand NUMERIC DEFAULT 0,
  stock_difference NUMERIC DEFAULT 0,
  is_deficit BOOLEAN DEFAULT false,
  shortage_quantity NUMERIC DEFAULT 0,
  shortage_cost_idr NUMERIC DEFAULT 0,
  days_of_stock_remaining NUMERIC DEFAULT 0,
  estimated_stockout_date TEXT,
  recommended_order_date TEXT,
  urgency_status TEXT DEFAULT 'Aman',
  urgency_reason TEXT,
  recommended_order_quantity NUMERIC DEFAULT 0,
  speed_multiplier NUMERIC DEFAULT 1.0,
  waste_contingency_percent NUMERIC DEFAULT 5.0,
  alert_threshold_days INTEGER DEFAULT 14,
  raw_data JSONB,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.custom_categories (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  category_name TEXT NOT NULL,
  scope TEXT DEFAULT 'work_item',
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.supplier_partners (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  pic_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  whatsapp TEXT,
  email TEXT,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  bank_name TEXT,
  bank_account_number TEXT,
  bank_account_holder TEXT,
  npwp TEXT,
  top TEXT NOT NULL DEFAULT 'NET 14 Hari',
  rating NUMERIC(3,2) DEFAULT 5.0 CHECK (rating >= 1.0 AND rating <= 5.0),
  status TEXT NOT NULL DEFAULT 'Aktif' CHECK (status IN ('Aktif', 'Prioritas', 'On Hold', 'Nonaktif')),
  notes TEXT,
  total_orders_count INTEGER DEFAULT 0,
  total_spent NUMERIC(15,2) DEFAULT 0,
  raw_data JSONB,
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_supplier_partners_project_id ON public.supplier_partners(project_id);
CREATE INDEX IF NOT EXISTS idx_supplier_partners_category ON public.supplier_partners(category);
CREATE INDEX IF NOT EXISTS idx_supplier_partners_status ON public.supplier_partners(status);

CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id TEXT PRIMARY KEY,
  po_number TEXT UNIQUE NOT NULL,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  supplier_id TEXT NOT NULL REFERENCES public.supplier_partners(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  supplier_name TEXT NOT NULL,
  date TEXT NOT NULL DEFAULT CURRENT_DATE::text,
  delivery_date TEXT,
  material_item TEXT NOT NULL,
  quantity NUMERIC(15,2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit TEXT NOT NULL,
  unit_price NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  total_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  payment_status TEXT NOT NULL DEFAULT 'Belum Lunas' CHECK (payment_status IN ('Belum Lunas', 'DP Dibayar', 'Lunas', 'Dibatalkan')),
  delivery_status TEXT NOT NULL DEFAULT 'Draft' CHECK (delivery_status IN ('Draft', 'Dipesan', 'Sebagian Terkirim', 'Diterima Lengkap', 'Selesai', 'Dibatalkan')),
  delivery_order_ref TEXT,
  notes TEXT,
  signed_by TEXT NOT NULL DEFAULT 'EKO YULIANTO',
  raw_data JSONB,
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_po_number ON public.purchase_orders(po_number);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_project_id ON public.purchase_orders(project_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_supplier_id ON public.purchase_orders(supplier_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_delivery_status ON public.purchase_orders(delivery_status);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_payment_status ON public.purchase_orders(payment_status);

CREATE TABLE IF NOT EXISTS public.purchase_order_items (
  id TEXT PRIMARY KEY DEFAULT ('POI-' || substr(md5(random()::text), 1, 8)),
  po_id TEXT NOT NULL REFERENCES public.purchase_orders(id) ON UPDATE CASCADE ON DELETE CASCADE,
  item_description TEXT NOT NULL,
  quantity NUMERIC(15,2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit TEXT NOT NULL,
  unit_price NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  total_price NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (total_price >= 0),
  delivery_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_purchase_order_items_po_id ON public.purchase_order_items(po_id);

CREATE TABLE IF NOT EXISTS public.contractor_transactions (
  id TEXT PRIMARY KEY,
  transaction_number TEXT UNIQUE NOT NULL,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  date TEXT NOT NULL DEFAULT CURRENT_DATE::text,
  type TEXT NOT NULL CHECK (type IN ('Pemasukan', 'Pengeluaran')),
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  payment_method TEXT NOT NULL DEFAULT 'Transfer Bank' CHECK (payment_method IN ('Transfer Bank', 'Tunai / Kas Kecil', 'Cek / Bilyet Giro')),
  recipient_or_payer TEXT NOT NULL,
  receipt_ref TEXT,
  approved_by TEXT NOT NULL DEFAULT 'EKO YULIANTO',
  status TEXT NOT NULL DEFAULT 'Terverifikasi' CHECK (status IN ('Terverifikasi', 'Menunggu Verifikasi', 'Draf', 'Dibatalkan')),
  notes TEXT,
  po_id TEXT REFERENCES public.purchase_orders(id) ON UPDATE CASCADE ON DELETE SET NULL,
  raw_data JSONB,
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_contractor_trx_number ON public.contractor_transactions(transaction_number);
CREATE INDEX IF NOT EXISTS idx_contractor_trx_type ON public.contractor_transactions(type);
CREATE INDEX IF NOT EXISTS idx_contractor_trx_category ON public.contractor_transactions(category);

-- RLS Policies
ALTER TABLE public.worker_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_attendances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stakeholder_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contractor_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bast_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bast_punch_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rab_sectors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rab_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles_pins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_projections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contractor_transactions ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY[
    'worker_allocations', 'daily_attendances', 'project_photos',
    'calendar_events', 'notifications', 'stakeholder_profiles',
    'contractor_profiles', 'bast_submissions', 'bast_punch_lists',
    'rab_sectors', 'rab_items', 'user_roles_pins',
    'material_approvals', 'material_projections', 'custom_categories',
    'supplier_partners', 'purchase_orders', 'purchase_order_items', 'contractor_transactions'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Akses publik %s" ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE POLICY "Akses publik %s" ON public.%I FOR ALL USING (true) WITH CHECK (true);', tbl, tbl);
  END LOOP;
END $$;

-- Realtime Publications
DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY[
    'worker_allocations', 'daily_attendances', 'project_photos',
    'calendar_events', 'notifications', 'stakeholder_profiles',
    'contractor_profiles', 'bast_submissions', 'bast_punch_lists',
    'rab_sectors', 'rab_items', 'user_roles_pins',
    'material_approvals', 'material_projections', 'custom_categories',
    'supplier_partners', 'purchase_orders', 'purchase_order_items', 'contractor_transactions'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tbl);
    EXCEPTION
      WHEN duplicate_object THEN NULL;
      WHEN undefined_object THEN NULL;
    END;
  END LOOP;
END $$;
`;
}

/**
 * Test direct connection to Supabase.
 *
 * Tidak menggunakan /api/*
 * Tidak menggunakan localStorage.
 */
export async function testSupabaseConnection(): Promise<SupabaseTestResult> {
  const supabase = getSupabase();

  if (!supabase) {
    return {
      success: false,
      message:
        'Supabase belum dikonfigurasi. Pastikan VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY tersedia saat build.',
    };
  }

  const startTime = performance.now();

  try {
    const { error } = await supabase
      .from('project_snapshots')
      .select('id')
      .limit(1);

    const latencyMs = Math.round(performance.now() - startTime);

    if (error) {
      if (
        error.code === '42P01' ||
        error.message?.includes('relation') ||
        error.message?.includes('does not exist')
      ) {
        return {
          success: false,
          latencyMs,
          message:
            'Supabase berhasil dihubungi, tetapi tabel project_snapshots belum tersedia. Jalankan SQL schema terlebih dahulu.',
        };
      }

      return {
        success: false,
        latencyMs,
        message: `Koneksi Supabase gagal: ${error.message} (${error.code || 'UNKNOWN'})`,
      };
    }

    return {
      success: true,
      latencyMs,
      message: `Supabase terhubung. Database siap digunakan (${latencyMs}ms).`,
    };
  } catch (error: any) {
    return {
      success: false,
      latencyMs: Math.round(performance.now() - startTime),
      message:
        error?.message ||
        'Tidak dapat menghubungi Supabase. Periksa koneksi internet dan konfigurasi environment.',
    };
  }
}

function isMissingColumnError(error: any): boolean {
  const msg = String(error?.message || error || '').toLowerCase();
  const code = String(error?.code || '');
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    (msg.includes('column') && (msg.includes('does not exist') || msg.includes('could not find')))
  );
}

function isMissingTableError(error: any): boolean {
  const msg = String(error?.message || error || '').toLowerCase();
  const code = String(error?.code || '');
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    (msg.includes('relation') && msg.includes('does not exist')) ||
    msg.includes('could not find the table')
  );
}

function buildDocumentRow(
  d: any,
  projectId: string,
  timestamp: string,
  extended: boolean
) {
  const isLargeBase64 =
    typeof d.fileUrl === 'string' &&
    d.fileUrl.startsWith('data:') &&
    d.fileUrl.length > 50000;
  const cleanRaw = { ...d };
  if (isLargeBase64) {
    cleanRaw.fileUrl = '[STORED_IN_SNAPSHOT]';
  }
  const baseRow = {
    id: d.id,
    document_number: d.documentNumber,
    title: d.title,
    category: d.category,
    file_type: d.fileType,
    file_size: d.fileSize,
    file_url: isLargeBase64
      ? '[INLINE_BASE64_ATTACHMENT_IN_SNAPSHOT]'
      : (d.fileUrl || null),
    status: d.status,
    version: d.version,
    upload_date: d.uploadDate,
    uploaded_by: d.uploadedBy,
    uploaded_by_role: d.uploadedByRole,
    description: d.description,
    confidentiality: d.confidentiality,
    signatures: d.signatures || d.signatories || [],
    review_notes: d.reviewNotes || [],
    raw_data: cleanRaw,
    updated_at: timestamp,
  };
  if (!extended) return baseRow;

  const parsedLoc = parseSupabaseStorageLocation(d.fileUrl);
  return {
    ...baseRow,
    project_id: projectId,
    file_name: d.fileName || null,
    storage_bucket: d.storageBucket || parsedLoc?.bucket || DOCUMENTS_BUCKET,
    storage_path: d.storagePath || parsedLoc?.storagePath || null,
    mime_type: d.mimeType || null,
    tags: Array.isArray(d.tags) ? d.tags : [],
  };
}

function buildPhotoRow(
  p: any,
  projectId: string,
  timestamp: string,
  extended: boolean
) {
  const isLargeBase64 =
    typeof p.url === 'string' &&
    p.url.startsWith('data:') &&
    p.url.length > 50000;
  const cleanRaw = { ...p };
  if (isLargeBase64) {
    cleanRaw.url = '[STORED_IN_SNAPSHOT]';
  }
  const baseRow = {
    id: p.id,
    date: p.date || OFFICIAL_START_DATE,
    category: p.category || 'Progress Hari Ini',
    title: p.title || 'Dokumentasi Proyek',
    url: isLargeBase64 ? '[INLINE_BASE64_IMAGE_IN_SNAPSHOT]' : (p.url || ''),
    uploaded_by: p.uploadedBy || 'Admin',
    notes: p.notes || '',
    raw_data: cleanRaw,
  };
  if (!extended) return baseRow;

  const parsedLoc = parseSupabaseStorageLocation(p.url);
  return {
    ...baseRow,
    project_id: projectId,
    storage_bucket: p.storageBucket || parsedLoc?.bucket || IMAGES_BUCKET,
    storage_path: p.storagePath || parsedLoc?.storagePath || null,
    mime_type: p.mimeType || null,
    file_size: p.fileSize || null,
    daily_log_id: p.dailyLogId || null,
    updated_at: timestamp,
  };
}

async function resolveMediaPayloadToStorage(
  payload: ProjectSyncPayload
): Promise<ProjectSyncPayload> {
  let changed = false;

  // 1. Resolve document attachments stored as data URLs -> bucket project-documents
  let resolvedDocs = payload.documents;
  if (payload.documents?.some((d) => isDataUrl(d.fileUrl))) {
    resolvedDocs = await Promise.all(
      payload.documents.map(async (d) => {
        if (!isDataUrl(d.fileUrl)) return d;
        const uploaded = await uploadDataUrlToSupabaseStorage(
          d.fileUrl,
          DOCUMENTS_BUCKET,
          {
            folder: `documents/${d.category || 'general'}`,
            fileName: d.fileName || `${d.documentNumber || d.id}.${d.fileType || 'bin'}`,
          }
        );
        if (!uploaded) return d;
        changed = true;
        return {
          ...d,
          fileUrl: uploaded.publicUrl,
          storageBucket: uploaded.bucket,
          storagePath: uploaded.storagePath,
          mimeType: uploaded.mimeType,
          fileSize: uploaded.sizeBytes > 0 ? formatBytesSize(uploaded.sizeBytes) : d.fileSize,
        };
      })
    );
  }

  // 2. Resolve daily log photos stored as data URLs -> bucket project-images
  let resolvedLogs = payload.dailyLogs;
  if (payload.dailyLogs?.some((l) => Array.isArray(l.photos) && l.photos.some(isDataUrl))) {
    resolvedLogs = await Promise.all(
      payload.dailyLogs.map(async (l) => {
        if (!Array.isArray(l.photos) || !l.photos.some(isDataUrl)) return l;
        const nextPhotos = await Promise.all(
          l.photos.map(async (photoUrl, idx) => {
            if (!isDataUrl(photoUrl)) return photoUrl;
            const uploaded = await uploadDataUrlToSupabaseStorage(
              photoUrl,
              IMAGES_BUCKET,
              {
                folder: 'daily-logs',
                fileName: `${l.id || 'log'}_${idx + 1}.jpg`,
              }
            );
            if (!uploaded) return photoUrl;
            changed = true;
            return uploaded.publicUrl;
          })
        );
        return { ...l, photos: nextPhotos };
      })
    );
  }

  // 3. Resolve gallery photos stored as data URLs -> bucket project-images
  let resolvedPhotos = payload.photos;
  if (payload.photos?.some((p) => isDataUrl(p.url))) {
    resolvedPhotos = await Promise.all(
      payload.photos.map(async (p) => {
        if (!isDataUrl(p.url)) return p;
        const uploaded = await uploadDataUrlToSupabaseStorage(
          p.url,
          IMAGES_BUCKET,
          {
            folder: 'gallery',
            fileName: `${p.id || 'photo'}.jpg`,
          }
        );
        if (!uploaded) return p;
        changed = true;
        return {
          ...p,
          url: uploaded.publicUrl,
          storageBucket: uploaded.bucket,
          storagePath: uploaded.storagePath,
          mimeType: uploaded.mimeType,
          fileSize: uploaded.sizeBytes > 0 ? formatBytesSize(uploaded.sizeBytes) : p.fileSize,
        };
      })
    );
  }

  if (!changed) return payload;
  return {
    ...payload,
    documents: resolvedDocs,
    dailyLogs: resolvedLogs,
    photos: resolvedPhotos,
  };
}

/**
 * Simpan/update satu dokumen langsung ke tabel project_documents & Storage.
 */
export async function upsertDocumentToSupabase(
  doc: ProjectDocument,
  projectId = DEFAULT_PROJECT_ID
): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;
  const timestamp = new Date().toISOString();

  try {
    let targetDoc = doc;
    if (isDataUrl(doc.fileUrl)) {
      const uploaded = await uploadDataUrlToSupabaseStorage(
        doc.fileUrl,
        DOCUMENTS_BUCKET,
        {
          folder: `documents/${doc.category || 'general'}`,
          fileName: doc.fileName || `${doc.documentNumber || doc.id}.${doc.fileType || 'bin'}`,
        }
      );
      if (uploaded) {
        targetDoc = {
          ...doc,
          fileUrl: uploaded.publicUrl,
          storageBucket: uploaded.bucket,
          storagePath: uploaded.storagePath,
          mimeType: uploaded.mimeType,
          fileSize: uploaded.sizeBytes > 0 ? formatBytesSize(uploaded.sizeBytes) : doc.fileSize,
        };
      }
    }

    const { error } = await supabase
      .from('project_documents')
      .upsert(buildDocumentRow(targetDoc, projectId, timestamp, true), { onConflict: 'id' });

    if (error && isMissingColumnError(error)) {
      const { error: fallbackErr } = await supabase
        .from('project_documents')
        .upsert(buildDocumentRow(targetDoc, projectId, timestamp, false), { onConflict: 'id' });
      if (fallbackErr) {
        console.warn('[SUPABASE] project_documents upsert notice:', fallbackErr.message);
        return false;
      }
      return true;
    }

    if (error) {
      console.warn('[SUPABASE] project_documents upsert notice:', error.message);
      return false;
    }
    return true;
  } catch (err: any) {
    console.warn('[SUPABASE] project_documents upsert error:', err?.message || err);
    return false;
  }
}

/**
 * Simpan/update satu foto dokumentasi langsung ke tabel project_photos & Storage.
 */
export async function upsertPhotoToSupabase(
  photo: PhotoItem,
  projectId = DEFAULT_PROJECT_ID
): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;
  const timestamp = new Date().toISOString();

  try {
    let targetPhoto = photo;
    if (isDataUrl(photo.url)) {
      const uploaded = await uploadDataUrlToSupabaseStorage(
        photo.url,
        IMAGES_BUCKET,
        {
          folder: photo.dailyLogId ? 'daily-logs' : 'gallery',
          fileName: `${photo.id || 'photo'}.jpg`,
        }
      );
      if (uploaded) {
        targetPhoto = {
          ...photo,
          url: uploaded.publicUrl,
          storageBucket: uploaded.bucket,
          storagePath: uploaded.storagePath,
          mimeType: uploaded.mimeType,
          fileSize: uploaded.sizeBytes > 0 ? formatBytesSize(uploaded.sizeBytes) : photo.fileSize,
        };
      }
    }

    const { error } = await supabase
      .from('project_photos')
      .upsert(buildPhotoRow(targetPhoto, projectId, timestamp, true), { onConflict: 'id' });

    if (error && isMissingColumnError(error)) {
      const { error: fallbackErr } = await supabase
        .from('project_photos')
        .upsert(buildPhotoRow(targetPhoto, projectId, timestamp, false), { onConflict: 'id' });
      if (fallbackErr) {
        console.warn('[SUPABASE] project_photos upsert notice:', fallbackErr.message);
        return false;
      }
      return true;
    }

    if (error) {
      if (isMissingTableError(error)) {
        console.warn('[SUPABASE] Tabel project_photos belum dibuat. Jalankan supabase_documents_and_images.sql di SQL Editor Supabase.');
      } else {
        console.warn('[SUPABASE] project_photos upsert notice:', error.message);
      }
      return false;
    }
    return true;
  } catch (err: any) {
    console.warn('[SUPABASE] project_photos upsert error:', err?.message || err);
    return false;
  }
}

export interface SupabaseMutationResult {
  success: boolean;
  errorCode?: string;
  errorMessage?: string;
}

export interface ProcurementRealtimeBundle {
  suppliers?: SupplierPartner[];
  purchaseOrders?: SupplierPurchaseOrder[];
  contractorTransactions?: ContractorTransaction[];
  fetchedAt: string;
}

export function recomputeSupplierStats(
  suppliers: SupplierPartner[],
  purchaseOrders: SupplierPurchaseOrder[]
): SupplierPartner[] {
  const stats = new Map<string, { count: number; spent: number }>();
  for (const po of purchaseOrders) {
    if (!po?.supplierId) continue;
    if ((po.deliveryStatus as string) === 'Dibatalkan') continue;
    const prev = stats.get(po.supplierId) || { count: 0, spent: 0 };
    stats.set(po.supplierId, {
      count: prev.count + 1,
      spent: prev.spent + Number(po.totalAmount || 0),
    });
  }

  return suppliers.map((s) => {
    const agg = stats.get(s.id);
    return {
      ...s,
      totalOrdersCount: agg ? agg.count : 0,
      totalSpent: agg ? agg.spent : 0,
    };
  });
}

function mapSupplierRow(row: any): SupplierPartner {
  const raw = (row.raw_data || {}) as Partial<SupplierPartner>;
  return {
    id: String(row.id || raw.id),
    name: String(row.name || raw.name || ''),
    category: (row.category || raw.category || 'Beton & Semen') as any,
    picName: String(row.pic_name || raw.picName || ''),
    phone: String(row.phone || raw.phone || ''),
    whatsapp: row.whatsapp || raw.whatsapp || undefined,
    email: row.email || raw.email || undefined,
    address: String(row.address || raw.address || ''),
    city: String(row.city || raw.city || ''),
    bankName: row.bank_name || raw.bankName || undefined,
    bankAccountNumber: row.bank_account_number || raw.bankAccountNumber || undefined,
    bankAccountHolder: row.bank_account_holder || raw.bankAccountHolder || undefined,
    npwp: row.npwp || raw.npwp || undefined,
    top: String(row.top || raw.top || 'NET 14 Hari'),
    rating: Number(row.rating ?? raw.rating ?? 5),
    status: (row.status || raw.status || 'Aktif') as any,
    notes: row.notes ?? raw.notes ?? undefined,
    totalOrdersCount: Number(row.total_orders_count ?? raw.totalOrdersCount ?? 0),
    totalSpent: Number(row.total_spent ?? raw.totalSpent ?? 0),
  };
}

function mapPurchaseOrderRow(row: any): SupplierPurchaseOrder {
  const raw = (row.raw_data || {}) as Partial<SupplierPurchaseOrder>;
  return {
    id: String(row.id || raw.id),
    poNumber: String(row.po_number || raw.poNumber || row.id),
    supplierId: String(row.supplier_id || raw.supplierId || ''),
    supplierName: String(row.supplier_name || raw.supplierName || ''),
    date: String(row.date || raw.date || OFFICIAL_START_DATE),
    deliveryDate: row.delivery_date || raw.deliveryDate || undefined,
    materialItem: String(row.material_item || raw.materialItem || ''),
    quantity: Number(row.quantity ?? raw.quantity ?? 0),
    unit: String(row.unit || raw.unit || ''),
    unitPrice: Number(row.unit_price ?? raw.unitPrice ?? 0),
    totalAmount: Number(row.total_amount ?? raw.totalAmount ?? 0),
    paymentStatus: (row.payment_status || raw.paymentStatus || 'Belum Lunas') as any,
    deliveryStatus: (row.delivery_status || raw.deliveryStatus || 'Draft') as any,
    deliveryOrderRef: row.delivery_order_ref || raw.deliveryOrderRef || undefined,
    notes: row.notes ?? raw.notes ?? undefined,
    signedBy: String(row.signed_by || raw.signedBy || 'EKO YULIANTO'),
  };
}

function mapContractorTransactionRow(row: any): ContractorTransaction {
  const raw = (row.raw_data || {}) as Partial<ContractorTransaction>;
  return {
    id: String(row.id || raw.id),
    transactionNumber: String(row.transaction_number || raw.transactionNumber || row.id),
    date: String(row.date || raw.date || OFFICIAL_START_DATE),
    type: (row.type || raw.type || 'Pengeluaran') as any,
    category: (row.category || raw.category || 'Operasional Lapangan & Site Office') as any,
    description: String(row.description || raw.description || ''),
    amount: Number(row.amount ?? raw.amount ?? 0),
    paymentMethod: (row.payment_method || raw.paymentMethod || 'Transfer Bank') as any,
    recipientOrPayer: String(row.recipient_or_payer || raw.recipientOrPayer || ''),
    receiptRef: row.receipt_ref || raw.receiptRef || undefined,
    approvedBy: String(row.approved_by || raw.approvedBy || 'EKO YULIANTO'),
    status: (row.status || raw.status || 'Terverifikasi') as any,
    notes: row.notes ?? raw.notes ?? undefined,
    poId: row.po_id || raw.poId || undefined,
  };
}

function buildSupplierRow(s: SupplierPartner, projectId: string, timestamp: string) {
  return {
    id: s.id,
    project_id: projectId,
    name: s.name || '',
    category: s.category || 'Beton & Semen',
    pic_name: s.picName || '',
    phone: s.phone || '',
    whatsapp: s.whatsapp || null,
    email: s.email || null,
    address: s.address || '',
    city: s.city || '',
    bank_name: s.bankName || null,
    bank_account_number: s.bankAccountNumber || null,
    bank_account_holder: s.bankAccountHolder || null,
    npwp: s.npwp || null,
    top: s.top || 'NET 14 Hari',
    rating: Math.min(5, Math.max(1, Number(s.rating || 5))),
    status: s.status || 'Aktif',
    notes: s.notes || null,
    total_orders_count: Math.max(0, Number(s.totalOrdersCount || 0)),
    total_spent: Math.max(0, Number(s.totalSpent || 0)),
    raw_data: s,
    updated_at: timestamp,
  };
}

function buildPurchaseOrderRow(po: SupplierPurchaseOrder, projectId: string, timestamp: string) {
  return {
    id: po.id,
    po_number: po.poNumber || po.id,
    project_id: projectId,
    supplier_id: po.supplierId,
    supplier_name: po.supplierName || '',
    date: po.date || OFFICIAL_START_DATE,
    delivery_date: po.deliveryDate || null,
    material_item: po.materialItem || '',
    quantity: Math.max(0.01, Number(po.quantity || 1)),
    unit: po.unit || 'unit',
    unit_price: Math.max(0, Number(po.unitPrice || 0)),
    total_amount: Math.max(0, Number(po.totalAmount || 0)),
    payment_status: po.paymentStatus || 'Belum Lunas',
    delivery_status: po.deliveryStatus || 'Draft',
    delivery_order_ref: po.deliveryOrderRef || null,
    notes: po.notes || null,
    signed_by: po.signedBy || 'EKO YULIANTO',
    raw_data: po,
    updated_at: timestamp,
  };
}

function buildContractorTransactionRow(
  trx: ContractorTransaction,
  projectId: string,
  timestamp: string,
  includePoId = true,
  validPoIds?: Set<string>
) {
  const safePoId =
    trx.poId && (!validPoIds || validPoIds.has(trx.poId)) ? trx.poId : null;
  const baseRow = {
    id: trx.id,
    transaction_number: trx.transactionNumber || trx.id,
    project_id: projectId,
    date: trx.date || OFFICIAL_START_DATE,
    type: trx.type || 'Pengeluaran',
    category: trx.category || 'Operasional Lapangan & Site Office',
    description: trx.description || '',
    amount: Math.max(0, Number(trx.amount || 0)),
    payment_method: trx.paymentMethod || 'Transfer Bank',
    recipient_or_payer: trx.recipientOrPayer || '',
    receipt_ref: trx.receiptRef || null,
    approved_by: trx.approvedBy || 'EKO YULIANTO',
    status: trx.status || 'Terverifikasi',
    notes: trx.notes || null,
    raw_data: safePoId ? { ...trx, poId: safePoId } : { ...trx, poId: undefined },
    updated_at: timestamp,
  };
  if (includePoId) {
    return {
      ...baseRow,
      po_id: safePoId,
    };
  }
  return baseRow;
}

function dedupeUniqueRows<T extends Record<string, any>>(
  rows: T[],
  uniqueKey: keyof T
): T[] {
  const seenIds = new Set<string>();
  const seenUnique = new Set<string>();
  const result: T[] = [];
  for (const row of rows) {
    const idVal = String(row.id || '');
    const uniqVal = String(row[uniqueKey] || '');
    if (!idVal || seenIds.has(idVal)) continue;
    seenIds.add(idVal);
    if (uniqVal && seenUnique.has(uniqVal)) {
      result.push({
        ...row,
        [uniqueKey]: `${uniqVal}-${idVal.slice(-4)}`,
      });
    } else {
      if (uniqVal) seenUnique.add(uniqVal);
      result.push(row);
    }
  }
  return result;
}

function buildDocumentSignatureRows(doc: ProjectDocument, projectId: string) {
  const sigs = Array.isArray(doc.signatories) ? doc.signatories : [];
  return sigs
    .filter((s) => s && s.signed && s.name)
    .map((s) => {
      const roleKey = String(s.role || 'Kontraktor').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      const docKey = String(doc.id || doc.documentNumber || 'DOC').replace(/[^A-Za-z0-9_-]/g, '');
      const sigId = `QR-${docKey}-${roleKey}`;
      const signedAt = s.signedAt || doc.uploadDate || OFFICIAL_START_DATE;
      const qrPayload = `FORESYNDO-TTD|DOK:${doc.documentNumber || doc.id}|PERAN:${s.role}|NAMA:${s.name}|TGL:${signedAt}|ID:${sigId}`;
      return {
        id: sigId,
        project_id: projectId,
        document_id: doc.id,
        doc_ref: doc.documentNumber || doc.id,
        role_label: String(s.role),
        signer_name: s.name,
        signed_at: signedAt,
        qr_payload: qrPayload,
        is_valid: true,
      };
    });
}

export async function recordDocumentRevisionToSupabase(
  doc: ProjectDocument,
  changeSummary: string,
  uploadedBy: string,
  uploadedByRole: string,
  projectId = DEFAULT_PROJECT_ID
): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;
  try {
    const revId = `REV-${doc.id}-${Date.now()}`;
    const parsedLoc = parseSupabaseStorageLocation(doc.fileUrl);
    const { error } = await supabase.from('document_revisions').insert({
      id: revId,
      document_id: doc.id,
      project_id: projectId,
      version: doc.version || 'v1.0',
      file_name: doc.fileName || null,
      file_url: doc.fileUrl && !doc.fileUrl.startsWith('data:') ? doc.fileUrl : null,
      storage_bucket: doc.storageBucket || parsedLoc?.bucket || DOCUMENTS_BUCKET,
      storage_path: doc.storagePath || parsedLoc?.storagePath || null,
      file_size: doc.fileSize || null,
      change_summary: changeSummary || `Pembaruan status ${doc.status}`,
      uploaded_by: uploadedBy || doc.uploadedBy || 'Admin',
      uploaded_by_role: uploadedByRole || doc.uploadedByRole || 'Kontraktor',
    });
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[SUPABASE] document_revisions insert notice:', error.message);
      }
      return false;
    }
    return true;
  } catch (err: any) {
    console.warn('[SUPABASE] document_revisions insert error:', err?.message || err);
    return false;
  }
}

export async function syncDocumentSignaturesToSupabase(
  doc: ProjectDocument,
  projectId = DEFAULT_PROJECT_ID
): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;
  const rows = buildDocumentSignatureRows(doc, projectId);
  if (rows.length === 0) return true;
  try {
    const { error } = await supabase
      .from('document_signatures')
      .upsert(rows, { onConflict: 'id' });
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[SUPABASE] document_signatures upsert notice:', error.message);
      }
      return false;
    }
    return true;
  } catch (err: any) {
    console.warn('[SUPABASE] document_signatures upsert error:', err?.message || err);
    return false;
  }
}

export async function upsertDailyLogToSupabase(
  log: DailyLog
): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;
  const timestamp = new Date().toISOString();
  try {
    const { error } = await supabase.from('daily_logs').upsert(
      {
        id: log.id,
        date: log.date,
        weather: log.weather,
        worker_count: log.workerCount,
        mandor_name: log.mandorName,
        activity_summary: log.activitySummary,
        volume_done: log.volumeDone,
        photos: log.photos || [],
        notes: log.notes,
        created_by: log.createdBy,
        raw_data: log,
        updated_at: timestamp,
      },
      { onConflict: 'id' }
    );
    if (error) {
      console.warn('[SUPABASE] daily_logs upsert notice:', error.message);
      return false;
    }
    return true;
  } catch (err: any) {
    console.warn('[SUPABASE] daily_logs upsert error:', err?.message || err);
    return false;
  }
}

export async function upsertSupplierToSupabase(
  supplier: SupplierPartner,
  projectId = DEFAULT_PROJECT_ID
): Promise<SupabaseMutationResult> {
  const supabase = getSupabase();
  if (!supabase) return { success: false, errorMessage: 'Supabase belum terkonfigurasi.' };
  try {
    const { error } = await supabase
      .from('supplier_partners')
      .upsert(buildSupplierRow(supplier, projectId, new Date().toISOString()), { onConflict: 'id' });
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[SUPABASE] supplier_partners upsert notice:', error.message);
      }
      return { success: false, errorCode: error.code, errorMessage: error.message };
    }
    return { success: true };
  } catch (err: any) {
    console.warn('[SUPABASE] supplier_partners upsert error:', err?.message || err);
    return { success: false, errorMessage: err?.message || String(err) };
  }
}

export async function deleteSupplierFromSupabase(id: string): Promise<SupabaseMutationResult> {
  const supabase = getSupabase();
  if (!supabase) return { success: false, errorMessage: 'Supabase belum terkonfigurasi.' };
  try {
    const { error } = await supabase.from('supplier_partners').delete().eq('id', id);
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[SUPABASE] supplier_partners delete notice:', error.message);
      }
      return { success: false, errorCode: error.code, errorMessage: error.message };
    }
    return { success: true };
  } catch (err: any) {
    console.warn('[SUPABASE] supplier_partners delete error:', err?.message || err);
    return { success: false, errorMessage: err?.message || String(err) };
  }
}

export async function upsertPurchaseOrderToSupabase(
  po: SupplierPurchaseOrder,
  projectId = DEFAULT_PROJECT_ID
): Promise<SupabaseMutationResult> {
  const supabase = getSupabase();
  if (!supabase) return { success: false, errorMessage: 'Supabase belum terkonfigurasi.' };
  try {
    const { error } = await supabase
      .from('purchase_orders')
      .upsert(buildPurchaseOrderRow(po, projectId, new Date().toISOString()), { onConflict: 'id' });
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[SUPABASE] purchase_orders upsert notice:', error.message);
      }
      return { success: false, errorCode: error.code, errorMessage: error.message };
    }
    return { success: true };
  } catch (err: any) {
    console.warn('[SUPABASE] purchase_orders upsert error:', err?.message || err);
    return { success: false, errorMessage: err?.message || String(err) };
  }
}

export async function deletePurchaseOrderFromSupabase(id: string): Promise<SupabaseMutationResult> {
  const supabase = getSupabase();
  if (!supabase) return { success: false, errorMessage: 'Supabase belum terkonfigurasi.' };
  try {
    const { error } = await supabase.from('purchase_orders').delete().eq('id', id);
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[SUPABASE] purchase_orders delete notice:', error.message);
      }
      return { success: false, errorCode: error.code, errorMessage: error.message };
    }
    return { success: true };
  } catch (err: any) {
    console.warn('[SUPABASE] purchase_orders delete error:', err?.message || err);
    return { success: false, errorMessage: err?.message || String(err) };
  }
}

export async function upsertContractorTransactionToSupabase(
  trx: ContractorTransaction,
  projectId = DEFAULT_PROJECT_ID
): Promise<SupabaseMutationResult> {
  const supabase = getSupabase();
  if (!supabase) return { success: false, errorMessage: 'Supabase belum terkonfigurasi.' };
  const timestamp = new Date().toISOString();
  try {
    const { error } = await supabase
      .from('contractor_transactions')
      .upsert(buildContractorTransactionRow(trx, projectId, timestamp, true), { onConflict: 'id' });

    if (error && isMissingColumnError(error)) {
      // Fallback jika kolom po_id belum ditambahkan di database lama
      const { error: legacyErr } = await supabase
        .from('contractor_transactions')
        .upsert(buildContractorTransactionRow(trx, projectId, timestamp, false), { onConflict: 'id' });
      if (legacyErr) {
        console.warn('[SUPABASE] contractor_transactions legacy upsert notice:', legacyErr.message);
        return { success: false, errorCode: legacyErr.code, errorMessage: legacyErr.message };
      }
      return { success: true };
    }

    if (error) {
      // Jika FK po_id gagal karena PO belum tersimpan, coba simpan tanpa po_id dulu
      if (error.code === '23503' && trx.poId) {
        const { error: retryErr } = await supabase
          .from('contractor_transactions')
          .upsert(
            buildContractorTransactionRow({ ...trx, poId: undefined }, projectId, timestamp, true),
            { onConflict: 'id' }
          );
        if (!retryErr) {
          console.warn('[SUPABASE] contractor_transactions saved without po_id (PO belum ada di DB):', trx.poId);
          return { success: true };
        }
      }
      if (!isMissingTableError(error)) {
        console.warn('[SUPABASE] contractor_transactions upsert notice:', error.message);
      }
      return { success: false, errorCode: error.code, errorMessage: error.message };
    }
    return { success: true };
  } catch (err: any) {
    console.warn('[SUPABASE] contractor_transactions upsert error:', err?.message || err);
    return { success: false, errorMessage: err?.message || String(err) };
  }
}

export async function deleteContractorTransactionFromSupabase(
  id: string
): Promise<SupabaseMutationResult> {
  const supabase = getSupabase();
  if (!supabase) return { success: false, errorMessage: 'Supabase belum terkonfigurasi.' };
  try {
    const { error } = await supabase.from('contractor_transactions').delete().eq('id', id);
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[SUPABASE] contractor_transactions delete notice:', error.message);
      }
      return { success: false, errorCode: error.code, errorMessage: error.message };
    }
    return { success: true };
  } catch (err: any) {
    console.warn('[SUPABASE] contractor_transactions delete error:', err?.message || err);
    return { success: false, errorMessage: err?.message || String(err) };
  }
}

/**
 * Targeted real-time pull khusus tabel pengadaan (supplier_partners, purchase_orders, contractor_transactions)
 * agar sinkronisasi lintas tab/perangkat instan tanpa menarik ulang seluruh data proyek.
 */
export async function pullProcurementRealtimeBundle(
  _projectId = DEFAULT_PROJECT_ID
): Promise<ProcurementRealtimeBundle | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  try {
    const [supRes, poRes, trxRes] = await Promise.all([
      supabase.from('supplier_partners').select('*'),
      supabase.from('purchase_orders').select('*'),
      supabase.from('contractor_transactions').select('*'),
    ]);

    const suppliers =
      !supRes.error && Array.isArray(supRes.data)
        ? supRes.data.map(mapSupplierRow)
        : undefined;
    const purchaseOrders =
      !poRes.error && Array.isArray(poRes.data)
        ? poRes.data
            .map(mapPurchaseOrderRow)
            .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        : undefined;
    const contractorTransactions =
      !trxRes.error && Array.isArray(trxRes.data)
        ? trxRes.data
            .map(mapContractorTransactionRow)
            .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        : undefined;

    if (
      suppliers === undefined &&
      purchaseOrders === undefined &&
      contractorTransactions === undefined
    ) {
      return null;
    }

    return {
      suppliers:
        suppliers && purchaseOrders
          ? recomputeSupplierStats(suppliers, purchaseOrders)
          : suppliers,
      purchaseOrders,
      contractorTransactions,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err: any) {
    console.warn('[SUPABASE] pullProcurementRealtimeBundle notice:', err?.message || err);
    return null;
  }
}

/**
 * Tarik daftar absensi harian pekerja dari tabel public.daily_attendances
 */
export async function fetchDailyAttendancesFromSupabase(
  date: string
): Promise<DailyAttendance[] | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('daily_attendances')
      .select('*')
      .eq('date', date);
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[SUPABASE] daily_attendances fetch notice:', error.message);
      }
      return null;
    }
    if (!Array.isArray(data)) return [];
    return data.map((row: any) => {
      const raw = (row.raw_data || {}) as Partial<DailyAttendance>;
      return {
        id: String(row.id || raw.id || `ATT-${row.worker_id}-${row.date}`),
        date: String(row.date || raw.date || date),
        workerId: String(row.worker_id || raw.workerId || ''),
        workerName: String(row.worker_name || raw.workerName || ''),
        role: String(row.role || raw.role || 'Pekerja'),
        isPresent: Boolean(row.is_present ?? raw.isPresent ?? false),
        overtimeHours: Number(row.overtime_hours ?? raw.overtimeHours ?? 0),
        notes: row.notes ?? raw.notes ?? undefined,
        checkInTime: raw.checkInTime,
        scanMethod: raw.scanMethod,
        validatedAllocationId: raw.validatedAllocationId,
        validatedWorkItemName: raw.validatedWorkItemName,
      };
    });
  } catch (err: any) {
    console.warn('[SUPABASE] daily_attendances fetch error:', err?.message || err);
    return null;
  }
}

/**
 * Simpan/perbarui absensi harian pekerja ke tabel public.daily_attendances
 */
export async function upsertDailyAttendancesToSupabase(
  records: DailyAttendance[],
  projectId = DEFAULT_PROJECT_ID
): Promise<SupabaseMutationResult> {
  const supabase = getSupabase();
  if (!supabase) return { success: false, errorMessage: 'Supabase belum terkonfigurasi.' };
  if (!records || records.length === 0) return { success: true };

  const timestamp = new Date().toISOString();
  const rows = records.map((r) => ({
    id: r.id || `ATT-${r.workerId}-${r.date}`,
    project_id: projectId,
    date: r.date,
    worker_id: r.workerId,
    worker_name: r.workerName || '',
    role: r.role || 'Pekerja',
    is_present: Boolean(r.isPresent),
    overtime_hours: Math.max(0, Number(r.overtimeHours || 0)),
    notes: r.notes || null,
    raw_data: r,
    updated_at: timestamp,
  }));

  try {
    const { error } = await supabase
      .from('daily_attendances')
      .upsert(rows, { onConflict: 'id' });
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[SUPABASE] daily_attendances upsert notice:', error.message);
      }
      return { success: false, errorCode: error.code, errorMessage: error.message };
    }
    return { success: true };
  } catch (err: any) {
    console.warn('[SUPABASE] daily_attendances upsert error:', err?.message || err);
    return { success: false, errorMessage: err?.message || String(err) };
  }
}

function buildBastSubmissionRow(sub: any, projectId: string, timestamp: string) {
  return {
    submission_id: String(sub.submissionId),
    project_id: projectId,
    submission_number: String(sub.submissionNumber || sub.submissionId),
    submission_date: String(sub.submissionDate || OFFICIAL_START_DATE),
    target_handover_date: sub.targetHandoverDate || null,
    contractor_representative: sub.contractorRepresentative || null,
    contractor_position: sub.contractorPosition || null,
    contractor_notes: sub.contractorNotes || null,
    stage: String(sub.stage || 'draft'),
    attachments: Array.isArray(sub.attachments) ? sub.attachments : [],
    punch_list: Array.isArray(sub.punchList) ? sub.punchList : [],
    mk_recommendation_letter_no: sub.mkRecommendationLetterNo || null,
    mk_recommendation_date: sub.mkRecommendationDate || null,
    mk_recommendation_notes: sub.mkRecommendationNotes || null,
    mk_verified_by: sub.mkVerifiedBy || null,
    owner_approval_date: sub.ownerApprovalDate || null,
    owner_approval_notes: sub.ownerApprovalNotes || null,
    owner_approved_by: sub.ownerApprovedBy || null,
    bast_number: sub.bastNumber || null,
    title: sub.title || null,
    scope_description: sub.scopeDescription || null,
    contract_nominal: Number(sub.contractNominal || 0),
    handover_date: sub.handoverDate || null,
    maintenance_period_days: Number(sub.maintenancePeriodDays || 180),
    maintenance_end_date: sub.maintenanceEndDate || null,
    retention_percent: Number(sub.retentionPercent ?? 5),
    retention_value: Number(sub.retentionValue || 0),
    contractor_signature: sub.contractorSignature || null,
    mk_signature: sub.mkSignature || null,
    owner_signature: sub.ownerSignature || null,
    is_completed: Boolean(sub.isCompleted),
    raw_data: sub,
    updated_at: timestamp,
  };
}

function mapBastSubmissionRow(row: any, punchListRows: any[] = []): any {
  const raw = row.raw_data && typeof row.raw_data === 'object' ? row.raw_data : {};
  const mappedPunchList =
    punchListRows.length > 0
      ? punchListRows.map((pl: any) => {
          const plRaw = pl.raw_data && typeof pl.raw_data === 'object' ? pl.raw_data : {};
          return {
            ...plRaw,
            id: String(pl.id || plRaw.id),
            sectorName: String(pl.sector_name || plRaw.sectorName || ''),
            description: String(pl.description || plRaw.description || ''),
            severity: pl.severity || plRaw.severity || 'Ringan',
            deadlineDate: pl.deadline_date || plRaw.deadlineDate || '',
            isResolved: Boolean(pl.is_resolved ?? plRaw.isResolved ?? false),
            resolvedDate: pl.resolved_date || plRaw.resolvedDate || undefined,
            verifiedByMK: Boolean(pl.verified_by_mk ?? plRaw.verifiedByMK ?? false),
            photoUrl: pl.photo_url || plRaw.photoUrl || undefined,
          };
        })
      : Array.isArray(row.punch_list)
      ? row.punch_list
      : Array.isArray(raw.punchList)
      ? raw.punchList
      : [];

  return {
    ...raw,
    submissionId: String(row.submission_id || raw.submissionId),
    submissionNumber: String(row.submission_number || raw.submissionNumber || row.submission_id),
    submissionDate: String(row.submission_date || raw.submissionDate || OFFICIAL_START_DATE),
    targetHandoverDate: row.target_handover_date || raw.targetHandoverDate || '',
    contractorRepresentative: row.contractor_representative || raw.contractorRepresentative || '',
    contractorPosition: row.contractor_position || raw.contractorPosition || '',
    contractorNotes: row.contractor_notes || raw.contractorNotes || '',
    stage: row.stage || raw.stage || 'draft',
    attachments: Array.isArray(row.attachments) ? row.attachments : raw.attachments || [],
    punchList: mappedPunchList,
    mkRecommendationLetterNo: row.mk_recommendation_letter_no || raw.mkRecommendationLetterNo || '',
    mkRecommendationDate: row.mk_recommendation_date || raw.mkRecommendationDate || '',
    mkRecommendationNotes: row.mk_recommendation_notes || raw.mkRecommendationNotes || '',
    mkVerifiedBy: row.mk_verified_by || raw.mkVerifiedBy || '',
    ownerApprovalDate: row.owner_approval_date || raw.ownerApprovalDate || '',
    ownerApprovalNotes: row.owner_approval_notes || raw.ownerApprovalNotes || '',
    ownerApprovedBy: row.owner_approved_by || raw.ownerApprovedBy || '',
    bastNumber: row.bast_number || raw.bastNumber || '',
    title: row.title || raw.title || undefined,
    scopeDescription: row.scope_description || raw.scopeDescription || undefined,
    contractNominal: Number(row.contract_nominal ?? raw.contractNominal ?? 0),
    handoverDate: row.handover_date || raw.handoverDate || '',
    maintenancePeriodDays: Number(row.maintenance_period_days ?? raw.maintenancePeriodDays ?? 180),
    maintenanceEndDate: row.maintenance_end_date || raw.maintenanceEndDate || '',
    retentionPercent: Number(row.retention_percent ?? raw.retentionPercent ?? 5),
    retentionValue: Number(row.retention_value ?? raw.retentionValue ?? 0),
    contractorSignature: row.contractor_signature || raw.contractorSignature,
    mkSignature: row.mk_signature || raw.mkSignature,
    ownerSignature: row.owner_signature || raw.ownerSignature,
    isCompleted: Boolean(row.is_completed ?? raw.isCompleted ?? false),
  };
}

/**
 * Tarik seluruh daftar pengajuan BAST & Punch List dari Supabase
 */
export async function fetchBastSubmissionsFromSupabase(): Promise<any[] | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  try {
    const [subRes, plRes] = await Promise.all([
      supabase.from('bast_submissions').select('*'),
      supabase.from('bast_punch_lists').select('*'),
    ]);

    if (subRes.error) {
      if (!isMissingTableError(subRes.error)) {
        console.warn('[SUPABASE] bast_submissions fetch notice:', subRes.error.message);
      }
      return null;
    }

    const punchBySub = new Map<string, any[]>();
    if (!plRes.error && Array.isArray(plRes.data)) {
      for (const pl of plRes.data) {
        const subId = String(pl.submission_id || '');
        if (!subId) continue;
        const arr = punchBySub.get(subId) || [];
        arr.push(pl);
        punchBySub.set(subId, arr);
      }
    }

    return (subRes.data || []).map((row: any) =>
      mapBastSubmissionRow(row, punchBySub.get(String(row.submission_id)) || [])
    );
  } catch (err: any) {
    console.warn('[SUPABASE] fetchBastSubmissionsFromSupabase error:', err?.message || err);
    return null;
  }
}

/**
 * Simpan/perbarui satu pengajuan BAST beserta daftar Punch List ke Supabase
 */
export async function upsertBastSubmissionToSupabase(
  submission: any,
  projectId = DEFAULT_PROJECT_ID
): Promise<SupabaseMutationResult> {
  const supabase = getSupabase();
  if (!supabase) return { success: false, errorMessage: 'Supabase belum terkonfigurasi.' };
  if (!submission?.submissionId) {
    return { success: false, errorMessage: 'submissionId wajib diisi.' };
  }

  const timestamp = new Date().toISOString();
  try {
    const { error } = await supabase
      .from('bast_submissions')
      .upsert(buildBastSubmissionRow(submission, projectId, timestamp), {
        onConflict: 'submission_id',
      });

    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[SUPABASE] bast_submissions upsert notice:', error.message);
      }
      return { success: false, errorCode: error.code, errorMessage: error.message };
    }

    // Sinkronkan juga baris punch list di public.bast_punch_lists
    if (Array.isArray(submission.punchList)) {
      const subId = String(submission.submissionId);
      const validIds = new Set<string>();
      const plRows = submission.punchList
        .filter((pl: any) => pl && pl.id)
        .map((pl: any) => {
          const idStr = String(pl.id);
          validIds.add(idStr);
          return {
            id: idStr,
            submission_id: subId,
            project_id: projectId,
            sector_name: String(pl.sectorName || pl.sector_name || ''),
            description: String(pl.description || ''),
            severity: String(pl.severity || 'Ringan'),
            deadline_date: pl.deadlineDate || null,
            is_resolved: Boolean(pl.isResolved),
            resolved_date: pl.resolvedDate || null,
            verified_by_mk: Boolean(pl.verifiedByMK),
            photo_url: pl.photoUrl || null,
            raw_data: pl,
            updated_at: timestamp,
          };
        });

      if (plRows.length > 0) {
        const { error: plErr } = await supabase
          .from('bast_punch_lists')
          .upsert(plRows, { onConflict: 'id' });
        if (plErr && !isMissingTableError(plErr)) {
          console.warn('[SUPABASE] bast_punch_lists upsert notice:', plErr.message);
        }
      }

      // Hapus punch list lama untuk submission ini yang sudah dihapus dari UI
      const { data: existingPl } = await supabase
        .from('bast_punch_lists')
        .select('id')
        .eq('submission_id', subId);
      if (Array.isArray(existingPl)) {
        const staleIds = existingPl
          .map((r: any) => String(r.id))
          .filter((id) => !validIds.has(id));
        if (staleIds.length > 0) {
          await supabase.from('bast_punch_lists').delete().in('id', staleIds);
        }
      }
    }

    return { success: true };
  } catch (err: any) {
    console.warn('[SUPABASE] bast_submissions upsert error:', err?.message || err);
    return { success: false, errorMessage: err?.message || String(err) };
  }
}

/**
 * Simpan/perbarui seluruh daftar dokumen BAST ke Supabase
 */
export async function upsertBastListToSupabase(
  bastList: any[],
  projectId = DEFAULT_PROJECT_ID
): Promise<SupabaseMutationResult> {
  if (!Array.isArray(bastList) || bastList.length === 0) return { success: true };
  let lastError: SupabaseMutationResult = { success: true };
  for (const sub of bastList) {
    const res = await upsertBastSubmissionToSupabase(sub, projectId);
    if (!res.success) lastError = res;
  }
  return lastError;
}

/**
 * Hapus satu pengajuan BAST (punch list terhapus otomatis via ON DELETE CASCADE)
 */
export async function deleteBastSubmissionFromSupabase(
  submissionId: string
): Promise<SupabaseMutationResult> {
  const supabase = getSupabase();
  if (!supabase) return { success: false, errorMessage: 'Supabase belum terkonfigurasi.' };
  try {
    const { error } = await supabase
      .from('bast_submissions')
      .delete()
      .eq('submission_id', submissionId);
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[SUPABASE] bast_submissions delete notice:', error.message);
      }
      return { success: false, errorCode: error.code, errorMessage: error.message };
    }
    return { success: true };
  } catch (err: any) {
    console.warn('[SUPABASE] bast_submissions delete error:', err?.message || err);
    return { success: false, errorMessage: err?.message || String(err) };
  }
}

/**
 * Push seluruh state aplikasi langsung ke Supabase (Database + Storage).
 */
export async function pushAllDataToSupabase(
  payload: ProjectSyncPayload
): Promise<SupabaseSyncResult> {
  const supabase = getSupabase();
  const timestamp = new Date().toISOString();

  const counts = {
    documents: payload.documents?.length || 0,
    dailyLogs: payload.dailyLogs?.length || 0,
    materials: payload.materials?.length || 0,
    workItems: payload.workItems?.length || 0,
    auditLogs: payload.auditLogs?.length || 0,
  };

  if (!supabase) {
    return {
      success: false,
      message:
        'Supabase tidak tersedia. Data TIDAK disimpan ke localStorage atau server fallback.',
      syncedAt: timestamp,
      counts,
      error: 'SUPABASE_NOT_CONFIGURED',
    };
  }

  const projectId = payload.projectId || DEFAULT_PROJECT_ID;

  try {
    // Upload dokumen & gambar base64/data URL ke Supabase Storage terlebih dahulu
    const resolvedPayload = await resolveMediaPayloadToStorage(payload);
    /**
     * ================================================================
     * 1. MASTER SNAPSHOT (Dengan Retry Otomatis & Toleransi Jaringan)
     * ================================================================
     */
    let snapshotError: any = null;
    const maxRetries = 2;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const { error } = await supabase
          .from('project_snapshots')
          .upsert(
            {
              id: projectId,
              project_id: projectId,
              data: {
                ...resolvedPayload,
                syncedAt: timestamp,
              },
              synced_by: resolvedPayload.syncedBy || 'System',
              updated_at: timestamp,
            },
            {
              onConflict: 'id',
            }
          );

        snapshotError = error;
        if (!snapshotError) {
          break; // Sukses tersimpan!
        }
        console.warn(
          `Percobaan ${attempt + 1} simpan project_snapshots gagal:`,
          snapshotError.message
        );
      } catch (err: any) {
        snapshotError = err;
        console.warn(
          `Percobaan ${attempt + 1} simpan project_snapshots mengalami error jaringan:`,
          err?.message || err
        );
      }

      if (attempt < maxRetries) {
        // Jeda backoff sebelum mencoba kembali (600ms, 1200ms)
        await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
      }
    }

    // Jika simpan langsung dari browser ke Supabase mengalami kendala (misal CORS/adblocker/jaringan/TypeError),
    // gunakan server proxy backend yang memiliki koneksi langsung dan stabil ke Supabase Cloud
    if (snapshotError) {
      console.warn(
        'Direct Supabase save encountered issue, attempting resilient server proxy save...',
        snapshotError?.message || snapshotError
      );
      try {
        const proxyRes = await safeFetchBridgeJson('/api/project/snapshot', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ payload: resolvedPayload }),
        });
        if (proxyRes.ok && proxyRes.data) {
          if (proxyRes.data.success) {
            console.log(
              'Snapshot project_snapshots berhasil disimpan ke Supabase Cloud via server proxy fallback.'
            );
            return {
              success: true,
              message:
                'Data berhasil disimpan ke Supabase Cloud melalui server proxy bridge.',
              syncedAt: timestamp,
              counts,
            };
          } else {
            snapshotError = new Error(
              proxyRes.data.message || 'Gagal menyimpan snapshot via server proxy.'
            );
          }
        } else if (proxyRes.status !== 0 && cloudBridgeAvailable !== false) {
          snapshotError = new Error(
            `Server proxy mengembalikan status ${proxyRes.status}`
          );
        }
      } catch (proxyErr: any) {
        console.warn('Server proxy save also failed:', proxyErr);
      }
    }

    if (snapshotError) {
      const errMsg =
        snapshotError.message ||
        (typeof snapshotError === 'string'
          ? snapshotError
          : 'Koneksi jaringan terputus saat menghubungi Supabase');
      throw new Error(`Gagal menyimpan project_snapshots: ${errMsg}`);
    }

    /**
     * ================================================================
     * 2. PROJECT INFO
     * ================================================================
     */
    if (payload.projectInfo) {
      const project = payload.projectInfo;

      const { error } = await supabase
        .from('project_info')
        .upsert(
          {
            id: project.id || payload.projectId || DEFAULT_PROJECT_ID,
            name: project.name || '',
            code: (project as any).code || null,
            owner: project.owner || '',
            contractor: project.contractor || '',
            consultant: project.consultantMK || (project as any).consultant || '',
            location: project.location || '',
            contract_number: project.contractNumber || null,
            contract_value: Number(project.contractValue || 0),
            start_date: project.startDate || null,
            end_date: project.targetEndDate || (project as any).endDate || null,
            duration_weeks: Number((project as any).durationWeeks || 0),
            status: project.status || 'Berjalan',
            current_week: Number((project as any).currentWeek || 1),
            raw_data: project,
            updated_at: timestamp,
          },
          {
            onConflict: 'id',
          }
        );

      if (error) {
        throw new Error(`Gagal menyimpan project_info: ${error.message}`);
      }
    }

    /**
     * ================================================================
     * 3. DOCUMENTS
     * ================================================================
     */
    if (resolvedPayload.documents?.length) {
      try {
        const documentRows = resolvedPayload.documents.map((d: any) =>
          buildDocumentRow(d, projectId, timestamp, true)
        );

        const { error } = await supabase
          .from('project_documents')
          .upsert(documentRows, {
            onConflict: 'id',
          });

        if (error && isMissingColumnError(error)) {
          const legacyRows = resolvedPayload.documents.map((d: any) =>
            buildDocumentRow(d, projectId, timestamp, false)
          );
          const { error: legacyErr } = await supabase
            .from('project_documents')
            .upsert(legacyRows, { onConflict: 'id' });
          if (legacyErr) {
            console.warn('Peringatan simpan project_documents:', legacyErr.message);
          }
        } else if (error) {
          console.warn('Peringatan simpan project_documents:', error.message);
        }
      } catch (err: any) {
        console.warn('Peringatan simpan project_documents:', err?.message);
      }
    }

    /**
     * ================================================================
     * 3B. PROJECT PHOTOS (GAMBAR & DOKUMENTASI FOTO)
     * ================================================================
     */
    if (resolvedPayload.photos?.length) {
      try {
        const photoRows = resolvedPayload.photos.map((p: any) =>
          buildPhotoRow(p, projectId, timestamp, true)
        );

        const { error } = await supabase
          .from('project_photos')
          .upsert(photoRows, {
            onConflict: 'id',
          });

        if (error && isMissingColumnError(error)) {
          const legacyPhotoRows = resolvedPayload.photos.map((p: any) =>
            buildPhotoRow(p, projectId, timestamp, false)
          );
          const { error: legacyErr } = await supabase
            .from('project_photos')
            .upsert(legacyPhotoRows, { onConflict: 'id' });
          if (legacyErr) {
            console.warn('Peringatan simpan project_photos:', legacyErr.message);
          }
        } else if (error) {
          if (isMissingTableError(error)) {
            console.warn(
              'Peringatan simpan project_photos: tabel belum tersedia. Jalankan supabase_documents_and_images.sql di Supabase SQL Editor.'
            );
          } else {
            console.warn('Peringatan simpan project_photos:', error.message);
          }
        }
      } catch (err: any) {
        console.warn('Peringatan simpan project_photos:', err?.message);
      }
    }

    /**
     * ================================================================
     * 4. DAILY LOGS
     * ================================================================
     */
    if (resolvedPayload.dailyLogs?.length) {
      try {
        const rows = resolvedPayload.dailyLogs.map((r: any) => {
          const cleanRaw = { ...r };
          return {
            id: r.id,
            date: r.date,
            weather: r.weather,
            worker_count: r.workerCount,
            mandor_name: r.mandorName,
            activity_summary: r.activitySummary,
            volume_done: r.volumeDone,
            photos: r.photos || [],
            notes: r.notes,
            created_by: r.createdBy,
            raw_data: cleanRaw,
            updated_at: timestamp,
          };
        });

        const { error } = await supabase
          .from('daily_logs')
          .upsert(rows, {
            onConflict: 'id',
          });

        if (error) {
          console.warn(`Peringatan simpan daily_logs: ${error.message}`);
        }
      } catch (err: any) {
        console.warn(`Peringatan simpan daily_logs:`, err?.message);
      }
    }

    /**
     * ================================================================
     * 5. WORK ITEMS
     * ================================================================
     */
    if (payload.workItems?.length) {
      try {
        const rows = payload.workItems.map((w: any) => ({
          id: w.id,
          code: w.code || `W-${w.no}`,
          name: w.name,
          category: w.category,
          weight: Number(w.weight ?? w.bobotPercent ?? 0),
          unit: w.unit,
          volume: Number(w.volume ?? w.volumeTarget ?? 0),
          price_per_unit: Number(w.pricePerUnit || 0),
          total_price: Number(w.totalPrice || 0),
          weekly_plan: w.weeklyPlan || [],
          weekly_actual: w.weeklyActual || [],
          status: w.status,
          raw_data: w,
          updated_at: timestamp,
        }));

        const { error } = await supabase
          .from('work_items')
          .upsert(rows, {
            onConflict: 'id',
          });

        if (error) {
          console.warn(`Peringatan simpan work_items: ${error.message}`);
        }
      } catch (err: any) {
        console.warn(`Peringatan simpan work_items:`, err?.message);
      }
    }

    /**
     * ================================================================
     * 6. MATERIALS
     * ================================================================
     */
    if (payload.materials?.length) {
      try {
        const rows = payload.materials.map((m: any) => ({
          id: m.id,
          name: m.name,
          category: m.category,
          unit: m.unit,
          total_rab: Number(m.totalRAB ?? m.volumeTotal ?? 0),
          ordered: Number(m.ordered || 0),
          arrived: Number(m.arrived || 0),
          used: Number(m.used ?? m.volumeUsed ?? 0),
          stock: Number(m.stock ?? m.stockRemaining ?? 0),
          status: m.status || m.approvalStatus || 'Tersedia',
          min_threshold: Number(m.minThreshold ?? m.minAlertStock ?? 0),
          supplier: m.supplier,
          last_updated: m.lastUpdated || m.usageDate || m.arrivalDate,
          raw_data: m,
          updated_at: timestamp,
        }));

        const { error } = await supabase
          .from('material_inventory')
          .upsert(rows, {
            onConflict: 'id',
          });

        if (error) {
          console.warn(`Peringatan simpan material_inventory: ${error.message}`);
        }
      } catch (err: any) {
        console.warn(`Peringatan simpan material_inventory:`, err?.message);
      }
    }

    /**
     * ================================================================
     * 7. WORKERS
     * ================================================================
     */
    if (payload.workers?.length) {
      try {
        const rows = payload.workers.map((w: any) => ({
          id: w.id,
          name: w.name,
          trade: w.trade || w.role,
          mandor: w.mandor || '',
          phone: w.phone || '',
          status: w.status,
          daily_rate: Number(w.dailyRate ?? w.dailyWage ?? 0),
          rating: Number(w.rating || 5),
          raw_data: w,
          updated_at: timestamp,
        }));

        const { error } = await supabase
          .from('workers')
          .upsert(rows, {
            onConflict: 'id',
          });

        if (error) {
          console.warn(`Peringatan simpan workers: ${error.message}`);
        }
      } catch (err: any) {
        console.warn(`Peringatan simpan workers:`, err?.message);
      }
    }

    /**
     * ================================================================
     * 8. EQUIPMENTS
     * ================================================================
     */
    if (payload.equipments?.length) {
      try {
        const rows = payload.equipments.map((e: any) => ({
          id: e.id,
          code: e.code || e.id,
          name: e.name,
          category: e.category || 'Alat Berat',
          capacity: e.capacity || '',
          operator: e.operator,
          daily_rent_cost: Number(e.dailyRentCost || 0),
          condition: e.condition,
          location: e.location || '',
          working_hours_today: Number(e.workingHoursToday || 0),
          total_working_hours: Number(e.totalWorkingHours ?? e.workHoursHM ?? 0),
          fuel_level: e.fuelLevel || '100%',
          raw_data: e,
          updated_at: timestamp,
        }));

        const { error } = await supabase
          .from('equipments')
          .upsert(rows, {
            onConflict: 'id',
          });

        if (error) {
          console.warn(`Peringatan simpan equipments: ${error.message}`);
        }
      } catch (err: any) {
        console.warn(`Peringatan simpan equipments:`, err?.message);
      }
    }

    /**
     * ================================================================
     * 9. PAYMENT TERMS
     * ================================================================
     */
    if (payload.paymentTerms?.length) {
      try {
        const rows = payload.paymentTerms.map((p: any) => ({
          term_number: Number(p.termNumber),
          title: p.title,
          percentage: Number(p.percentage ?? p.termValuePercent ?? 0),
          planned_amount: Number(p.plannedAmount ?? p.grossValue ?? 0),
          target_progress: Number(p.targetProgress ?? p.targetProgressPercent ?? 0),
          invoice_number: p.invoiceNumber || `INV-TERM-${p.termNumber}`,
          status: p.status,
          submission_date: p.submissionDate || p.paymentDate,
          verification_date_mk: p.verificationDateMK,
          approval_date_owner: p.approvalDateOwner,
          notes: p.notes,
          raw_data: p,
          updated_at: timestamp,
        }));

        const { error } = await supabase
          .from('payment_terms')
          .upsert(rows, {
            onConflict: 'term_number',
          });

        if (error) {
          console.warn(`Peringatan simpan payment_terms: ${error.message}`);
        }
      } catch (err: any) {
        console.warn(`Peringatan simpan payment_terms:`, err?.message);
      }
    }

    /**
     * ================================================================
     * 10. AUDIT LOGS
     * ================================================================
     */
    if (payload.auditLogs?.length) {
      try {
        const seenIds = new Set<string>();
        const rows = payload.auditLogs
          .filter((a: any) => {
            if (!a?.id || seenIds.has(a.id)) return false;
            seenIds.add(a.id);
            return true;
          })
          .map((a: any) => ({
            id: a.id,
            timestamp: a.timestamp || timestamp,
            action: a.action || 'Aktivitas',
            role: a.role || a.userRole || null,
            user_name: a.userName || null,
            details: a.details || null,
          }));

        if (rows.length > 0) {
          const { error } = await supabase
            .from('audit_logs')
            .upsert(rows, {
              onConflict: 'id',
            });

          if (error) {
            console.warn(`Peringatan simpan audit_logs: ${error.message}`);
          }
        }
      } catch (err: any) {
        console.warn(`Peringatan simpan audit_logs:`, err?.message);
      }
    }

    /**
     * ================================================================
     * 11. SUPPLIER PARTNERS, PURCHASE ORDERS & CONTRACTOR TRANSACTIONS
     * ================================================================
     */
    const validSupplierIds = new Set<string>();
    const validPoIds = new Set<string>();

    if (resolvedPayload.suppliers?.length) {
      try {
        const syncedSuppliers = resolvedPayload.purchaseOrders?.length
          ? recomputeSupplierStats(resolvedPayload.suppliers, resolvedPayload.purchaseOrders)
          : resolvedPayload.suppliers;
        const supRows = dedupeUniqueRows(
          syncedSuppliers.map((s) => buildSupplierRow(s, projectId, timestamp)),
          'id'
        );
        supRows.forEach((s) => validSupplierIds.add(s.id));
        const { error } = await supabase
          .from('supplier_partners')
          .upsert(supRows, { onConflict: 'id' });
        if (error && !isMissingTableError(error)) {
          console.warn('Peringatan simpan supplier_partners:', error.message);
        }
      } catch (err: any) {
        console.warn('Peringatan simpan supplier_partners:', err?.message);
      }
    }

    if (resolvedPayload.purchaseOrders?.length) {
      try {
        const rawPoRows = resolvedPayload.purchaseOrders
          .filter((po) => !validSupplierIds.size || validSupplierIds.has(po.supplierId))
          .map((po) => buildPurchaseOrderRow(po, projectId, timestamp));
        const poRows = dedupeUniqueRows(rawPoRows, 'po_number');
        poRows.forEach((p) => validPoIds.add(p.id));
        if (poRows.length > 0) {
          const { error } = await supabase
            .from('purchase_orders')
            .upsert(poRows, { onConflict: 'id' });
          if (error && !isMissingTableError(error)) {
            console.warn('Peringatan simpan purchase_orders:', error.message);
          }
        }
      } catch (err: any) {
        console.warn('Peringatan simpan purchase_orders:', err?.message);
      }
    }

    if (resolvedPayload.contractorTransactions?.length) {
      try {
        const trxRows = dedupeUniqueRows(
          resolvedPayload.contractorTransactions.map((trx) =>
            buildContractorTransactionRow(trx, projectId, timestamp, true, validPoIds)
          ),
          'transaction_number'
        );
        const { error } = await supabase
          .from('contractor_transactions')
          .upsert(trxRows, { onConflict: 'id' });

        if (error && isMissingColumnError(error)) {
          const legacyTrxRows = dedupeUniqueRows(
            resolvedPayload.contractorTransactions.map((trx) =>
              buildContractorTransactionRow(trx, projectId, timestamp, false, validPoIds)
            ),
            'transaction_number'
          );
          const { error: legacyErr } = await supabase
            .from('contractor_transactions')
            .upsert(legacyTrxRows, { onConflict: 'id' });
          if (legacyErr && !isMissingTableError(legacyErr)) {
            console.warn('Peringatan simpan contractor_transactions:', legacyErr.message);
          }
        } else if (error && !isMissingTableError(error)) {
          console.warn('Peringatan simpan contractor_transactions:', error.message);
        }
      } catch (err: any) {
        console.warn('Peringatan simpan contractor_transactions:', err?.message);
      }
    }

    /**
     * ================================================================
     * 12. DOCUMENT SIGNATURES (VERIFIKASI QR)
     * ================================================================
     */
    if (resolvedPayload.documents?.length) {
      try {
        const sigRows = resolvedPayload.documents.flatMap((d) =>
          buildDocumentSignatureRows(d, projectId)
        );
        if (sigRows.length > 0) {
          const { error } = await supabase
            .from('document_signatures')
            .upsert(sigRows, { onConflict: 'id' });
          if (error && !isMissingTableError(error)) {
            console.warn('Peringatan simpan document_signatures:', error.message);
          }
        }
      } catch (err: any) {
        console.warn('Peringatan simpan document_signatures:', err?.message);
      }
    }

    /**
     * ================================================================
     * SUCCESS
     * ================================================================
     */
    const timeStr = new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    return {
      success: true,
      message:
        'Data berhasil disimpan langsung ke Supabase Cloud. Tidak menggunakan localStorage sebagai database.',
      syncedAt: timeStr,
      counts,
    };
  } catch (error: any) {
    const timeStr = new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    // Fallback: If client direct fetch fails (e.g. CORS or adblocker), sync via server cloud bridge
    try {
      if (typeof window !== 'undefined') {
        const resp = await safeFetchBridgeJson('/api/project/snapshot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ payload }),
        });
        if (resp.ok && resp.data?.success) {
          console.log('[SUPABASE] Saved project data via server cloud bridge');
          return {
            success: true,
            message: 'Data berhasil disinkronkan ke Supabase Cloud melalui server bridge.',
            syncedAt: timeStr,
            counts,
          };
        }
      }
    } catch (bridgeErr) {
      console.warn('Server cloud bridge save error:', bridgeErr);
    }

    return {
      success: false,
      message:
        error?.message ||
        'Gagal menyimpan data ke Supabase Cloud.',
      syncedAt: timeStr,
      counts,
      error: error?.message || 'SUPABASE_SYNC_ERROR',
    };
  }
}

/**
 * Pull seluruh state proyek langsung dari Supabase.
 *
 * Mengambil data secara terstruktur dari seluruh tabel relasional Supabase:
 * 1. project_info
 * 2. work_items
 * 3. daily_logs
 * 4. workers
 * 5. equipments
 * 6. material_inventory
 * 7. payment_terms
 * 8. project_documents
 * 9. project_snapshots (untuk data auxiliary: photos, allocations, dsb.)
 *
 * Alur: Supabase → SELECT → React State → Component → Tampilan
 * Bebas dari ketergantungan localStorage untuk data proyek bersama.
 */
export async function pullAllDataFromSupabase(
  projectId = DEFAULT_PROJECT_ID
): Promise<ProjectSyncPayload | null> {
  const supabase = getSupabase();

  if (!supabase) {
    console.warn(
      'Supabase client tidak tersedia. Menggunakan cloud bridge snapshot.'
    );
  }

  // 0. Primary Resilient Cloud Bridge:
  // Server-side bridge connects directly to Supabase Cloud, bypassing browser CORS / adblocker / sandbox issues
  if (typeof window !== 'undefined' && cloudBridgeAvailable !== false) {
    try {
      const resp = await safeFetchBridgeJson('/api/project/snapshot');
      if (resp.ok && resp.data?.success && resp.data?.data) {
        console.log(
          `[SUPABASE] Berhasil memuat data proyek via cloud bridge (sumber: ${resp.data.source || 'supabase'})`
        );
        return normalizeLegacyPayload(resp.data.data as ProjectSyncPayload);
      }
    } catch {
      // Fall back silently to direct Supabase client query below
    }
  }

  if (!supabase) {
    throw new Error('Supabase client tidak terkonfigurasi');
  }

  try {
    // 0. Cek Auth Session
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    console.log('[AUTH] session:', sessionData?.session ?? null);
    if (sessionErr) {
      console.warn('[AUTH] getSession notice:', sessionErr);
    }

    // 1. Load project_info
    const { data: projectInfoRows, error: projectInfoErr } = await supabase
      .from('project_info')
      .select('*');

    if (projectInfoErr) {
      console.warn('[SUPABASE] project_info fetch notice:', projectInfoErr?.message || projectInfoErr);
      throw projectInfoErr;
    }
    console.log('[SUPABASE] project_info loaded:', projectInfoRows?.length ?? 0);

    // 2. Load work_items
    const { data: workItemsRows, error: workItemsErr } = await supabase
      .from('work_items')
      .select('*');

    if (workItemsErr) {
      console.warn('[SUPABASE] work_items fetch notice:', workItemsErr?.message || workItemsErr);
      throw workItemsErr;
    }
    console.log('[SUPABASE] work_items loaded:', workItemsRows?.length ?? 0);

    // 3. Load daily_logs
    const { data: dailyLogsRows, error: dailyLogsErr } = await supabase
      .from('daily_logs')
      .select('*');

    if (dailyLogsErr) {
      console.warn('[SUPABASE] daily_logs fetch notice:', dailyLogsErr?.message || dailyLogsErr);
      throw dailyLogsErr;
    }
    console.log('[SUPABASE] daily_logs loaded:', dailyLogsRows?.length ?? 0);

    // 4. Load workers
    const { data: workersRows, error: workersErr } = await supabase
      .from('workers')
      .select('*');

    if (workersErr) {
      console.warn('[SUPABASE] workers fetch notice:', workersErr?.message || workersErr);
      throw workersErr;
    }
    console.log('[SUPABASE] workers loaded:', workersRows?.length ?? 0);

    // 5. Load equipments
    const { data: equipmentsRows, error: equipmentsErr } = await supabase
      .from('equipments')
      .select('*');

    if (equipmentsErr) {
      console.warn('[SUPABASE] equipments fetch notice:', equipmentsErr?.message || equipmentsErr);
      throw equipmentsErr;
    }
    console.log('[SUPABASE] equipments loaded:', equipmentsRows?.length ?? 0);

    // 6. Load material_inventory
    const { data: materialsRows, error: materialsErr } = await supabase
      .from('material_inventory')
      .select('*');

    if (materialsErr) {
      console.warn('[SUPABASE] material_inventory fetch notice:', materialsErr?.message || materialsErr);
      throw materialsErr;
    }
    console.log('[SUPABASE] material_inventory loaded:', materialsRows?.length ?? 0);

    // 7. Load payment_terms
    const { data: paymentTermsRows, error: paymentTermsErr } = await supabase
      .from('payment_terms')
      .select('*');

    if (paymentTermsErr) {
      console.warn('[SUPABASE] payment_terms fetch notice:', paymentTermsErr?.message || paymentTermsErr);
      throw paymentTermsErr;
    }
    console.log('[SUPABASE] payment_terms loaded:', paymentTermsRows?.length ?? 0);

    // 8. Load project_documents
    const { data: documentsRows, error: documentsErr } = await supabase
      .from('project_documents')
      .select('*');

    if (documentsErr) {
      console.warn('[SUPABASE] project_documents fetch notice:', documentsErr?.message || documentsErr);
      throw documentsErr;
    }
    console.log('[SUPABASE] project_documents loaded:', documentsRows?.length ?? 0);

    // 8B. Load project_photos (opsional jika tabel sudah dijalankan via SQL)
    let photosRows: any[] = [];
    const { data: fetchedPhotosRows, error: photosErr } = await supabase
      .from('project_photos')
      .select('*');

    if (photosErr) {
      if (isMissingTableError(photosErr)) {
        console.warn('[SUPABASE] Tabel project_photos belum tersedia (jalankan supabase_documents_and_images.sql).');
      } else {
        console.warn('[SUPABASE] project_photos fetch notice:', photosErr?.message || photosErr);
      }
    } else if (Array.isArray(fetchedPhotosRows)) {
      photosRows = fetchedPhotosRows;
      console.log('[SUPABASE] project_photos loaded:', photosRows.length);
    }

    // 8C. Load supplier_partners, purchase_orders, contractor_transactions (opsional jika tabel sudah dijalankan)
    let supplierRows: any[] = [];
    let poRows: any[] = [];
    let trxRows: any[] = [];

    const [supRes, poRes, trxRes] = await Promise.all([
      supabase.from('supplier_partners').select('*'),
      supabase.from('purchase_orders').select('*'),
      supabase.from('contractor_transactions').select('*'),
    ]);

    if (supRes.error) {
      if (!isMissingTableError(supRes.error)) {
        console.warn('[SUPABASE] supplier_partners fetch notice:', supRes.error.message);
      }
    } else if (Array.isArray(supRes.data)) {
      supplierRows = supRes.data;
    }

    if (poRes.error) {
      if (!isMissingTableError(poRes.error)) {
        console.warn('[SUPABASE] purchase_orders fetch notice:', poRes.error.message);
      }
    } else if (Array.isArray(poRes.data)) {
      poRows = poRes.data;
    }

    if (trxRes.error) {
      if (!isMissingTableError(trxRes.error)) {
        console.warn('[SUPABASE] contractor_transactions fetch notice:', trxRes.error.message);
      }
    } else if (Array.isArray(trxRes.data)) {
      trxRows = trxRes.data;
    }

    // 9. Load project_snapshots (untuk auxiliary items seperti photos, calendarEvents, allocations, dsb.)
    const { data: snapshotRows, error: snapshotErr } = await supabase
      .from('project_snapshots')
      .select('*')
      .order('updated_at', { ascending: false });

    if (snapshotErr) {
      console.warn('[SUPABASE] project_snapshots fetch notice:', snapshotErr?.message || snapshotErr);
    } else {
      console.log('[SUPABASE] project_snapshots loaded:', snapshotRows?.length ?? 0);
    }

    // Temukan snapshot yang memiliki data lengkap (seperti PROJ-FORESYNDO-02 atau yang memiliki properti)
    const validSnapshot = snapshotRows?.find(
      (s) => s.data && (s.data.photos || s.data.calendarEvents || s.data.allocations || s.data.rolePins)
    ) || snapshotRows?.[0];
    const snapshotAux = (validSnapshot?.data || {}) as Partial<ProjectSyncPayload>;

    // ============================================================
    // PEMETAAN ENTITAS SUPABASE -> REACT MODEL
    // ============================================================

    // 1. Project Info
    const matchedProjectRow =
      projectInfoRows?.find((r) => r.id === projectId) ||
      projectInfoRows?.find((r) => r.id === 'PROJ-FORESYNDO-02' || r.id === 'FORESYNDO-PROJECT-2') ||
      projectInfoRows?.[0];

    const rawProject = (matchedProjectRow?.raw_data || {}) as Partial<ProjectInfo>;
    const resolvedProjectId = matchedProjectRow?.id || projectId || DEFAULT_PROJECT_ID;

    const projectInfo: ProjectInfo = {
      id: resolvedProjectId,
      name: String(rawProject.name || matchedProjectRow?.name || 'Pembangunan Gedung 7 Lantai (Foresyndo 2)'),
      // Pemilik Proyek (Owner): PT. FORESYNDO GLOBAL INDONESIA
      owner: String(
        rawProject.owner &&
          !rawProject.owner.toLowerCase().includes('gong mbe') &&
          !rawProject.owner.toLowerCase().includes('bangun cipta')
          ? (rawProject.owner.toLowerCase().includes('foresyndo') ? 'PT. FORESYNDO GLOBAL INDONESIA' : rawProject.owner)
          : 'PT. FORESYNDO GLOBAL INDONESIA'
      ),
      location: String(rawProject.location || matchedProjectRow?.location || 'Jatitujuh, Majalengka, Jawa Barat'),
      contractValue: normalizeContractValue(rawProject.contractValue ?? matchedProjectRow?.contract_value),
      startDate: String(
        !isLegacyScheduleDate(rawProject.startDate, 'start')
          ? rawProject.startDate
          : !isLegacyScheduleDate(matchedProjectRow?.start_date, 'start')
          ? matchedProjectRow.start_date
          : OFFICIAL_START_DATE
      ),
      targetEndDate: String(
        !isLegacyScheduleDate(rawProject.targetEndDate, 'end')
          ? rawProject.targetEndDate
          : !isLegacyScheduleDate(matchedProjectRow?.end_date, 'end')
          ? matchedProjectRow.end_date
          : OFFICIAL_END_DATE
      ),
      status: (rawProject.status || matchedProjectRow?.status || 'Belum Mulai') as any,
      logoUrl: String(rawProject.logoUrl || '/assets/logo.png'),
      contractNumber: String(
        rawProject.contractNumber && rawProject.contractNumber !== 'PR-2026-FGI-004'
          ? rawProject.contractNumber
          : matchedProjectRow?.contract_number && matchedProjectRow.contract_number !== 'PR-2026-FGI-004'
          ? matchedProjectRow.contract_number
          : OFFICIAL_CONTRACT_NUMBER
      ),
      // Kontraktor Pelaksana: PT. BUMI KARYA SARANAMAS (sesuai SPK 001/SPK-KONS/FGI-BKS/XII/2026)
      contractor: normalizeContractorName(rawProject.contractor || matchedProjectRow?.contractor),
      contractorProfile: normalizeContractorProfile(rawProject.contractorProfile),
      // Direktur Utama Owner: HASANUDIN (bukan Rohman Priyambodo yang merupakan Direktur Kontraktor)
      director: String(
        rawProject.director &&
          !rawProject.director.toLowerCase().includes('rohman') &&
          !rawProject.director.toLowerCase().includes('eko')
          ? (rawProject.director.toLowerCase().includes('hasanudin') ? 'HASANUDIN' : rawProject.director)
          : 'HASANUDIN'
      ),
      siteManager: String(rawProject.siteManager || 'EKO YULIANTO'),
      qcEngineer: String(rawProject.qcEngineer || 'KIKI'),
      financeAdmin: String(rawProject.financeAdmin || 'COKRO'),
      inspector: String(rawProject.inspector || 'Tamu Pengawas'),
      consultantMK: String(rawProject.consultantMK || matchedProjectRow?.consultant || 'SAEPUL ANWAR'),
      estimator: String(rawProject.estimator || 'IHSAN '),
      projectManager: String(rawProject.projectManager || 'JAKA SEPTIANDANA'),
    };

    // 2. Work Items (14 items)
    const workItems: WorkItem[] = (workItemsRows || []).map((row: any) => {
      const raw = (row.raw_data || {}) as Partial<WorkItem>;
      const codeNum = row.code ? parseInt(String(row.code).replace(/\D/g, ''), 10) : 0;
      const no = Number(raw.no ?? (codeNum > 0 ? codeNum : 1));

      return {
        id: String(row.id || raw.id || `WI-${String(no).padStart(2, '0')}`),
        no,
        name: String(raw.name || row.name || `Sektor ${no}`),
        category: (raw.category || row.category || 'Persiapan') as CategoryPekerjaan,
        startDate: String(raw.startDate || OFFICIAL_START_DATE),
        endDate: String(raw.endDate || OFFICIAL_END_DATE),
        durationDays: Number(raw.durationDays ?? 30),
        bobotPercent: Number(row.weight ?? raw.bobotPercent ?? 0),
        targetProgressPercent: Number(raw.targetProgressPercent ?? 0),
        realizedProgressPercent: Number(raw.realizedProgressPercent ?? 0),
        volumeTarget: Number(row.volume ?? raw.volumeTarget ?? 0),
        volumeRealized: Number(raw.volumeRealized ?? 0),
        unit: String(row.unit || raw.unit || 'Rp'),
        status: (row.status || raw.status || 'Belum Mulai') as any,
        notes: String(raw.notes || ''),
        updatedAt: String(row.updated_at || raw.updatedAt || new Date().toISOString()),
      };
    }).sort((a, b) => a.no - b.no);

    // 3. Daily Logs
    const dailyLogs: DailyLog[] = (dailyLogsRows || []).map((row: any) => {
      const raw = (row.raw_data || {}) as Partial<DailyLog>;
      return {
        id: String(row.id || raw.id),
        date: String(raw.date || row.date || new Date().toISOString().slice(0, 10)),
        weather: (raw.weather || row.weather || 'Cerah') as WeatherCondition,
        workerCount: Number(raw.workerCount ?? row.worker_count ?? 0),
        mandorName: String(raw.mandorName || row.mandor_name || ''),
        activitySummary: String(raw.activitySummary || row.activity_summary || ''),
        volumeDone: String(raw.volumeDone || row.volume_done || ''),
        photos: Array.isArray(raw.photos)
          ? raw.photos
          : (Array.isArray(row.photos) ? row.photos : []),
        notes: String(raw.notes || row.notes || ''),
        createdBy: String(raw.createdBy || row.created_by || ''),
      };
    }).sort((a, b) => b.date.localeCompare(a.date));

    // 4. Workers (6 workers)
    const workers: WorkerItem[] = (workersRows || []).map((row: any) => {
      const raw = (row.raw_data || {}) as Partial<WorkerItem>;
      return {
        id: String(row.id || raw.id),
        name: String(raw.name || row.name || ''),
        role: String(raw.role || row.trade || 'Pekerja'),
        dailyWage: Number(raw.dailyWage ?? row.daily_rate ?? 0),
        daysWorked: Number(raw.daysWorked ?? 10),
        status: (raw.status || row.status || 'Aktif') as any,
      };
    });

    // 5. Equipments (2 equipments)
    const equipments: EquipmentItem[] = (equipmentsRows || []).map((row: any) => {
      const raw = (row.raw_data || {}) as Partial<EquipmentItem>;
      return {
        id: String(row.id || raw.id),
        name: String(raw.name || row.name || ''),
        quantity: Number(raw.quantity ?? 1),
        condition: (raw.condition || row.condition || 'Baik') as any,
        operator: String(raw.operator || row.operator || ''),
        workHoursHM: Number(raw.workHoursHM ?? row.total_working_hours ?? 0),
        lastMaintenance: String(raw.lastMaintenance || OFFICIAL_START_DATE),
        notes: String(raw.notes || row.location || ''),
      };
    });

    // 6. Material Inventory (12 materials)
    const materials: MaterialItem[] = (materialsRows || []).map((row: any) => {
      const raw = (row.raw_data || {}) as Partial<MaterialItem>;
      return {
        id: String(row.id || raw.id),
        name: String(raw.name || row.name || ''),
        volumeTotal: Number(row.total_rab ?? raw.volumeTotal ?? 0),
        volumeUsed: Number(row.used ?? raw.volumeUsed ?? 0),
        unit: String(row.unit || raw.unit || ''),
        pricePerUnit: Number(raw.pricePerUnit || 0),
        supplier: String(row.supplier || raw.supplier || ''),
        arrivalDate: String(raw.arrivalDate || row.last_updated || OFFICIAL_START_DATE),
        usageDate: raw.usageDate,
        stockRemaining: Number(row.stock ?? raw.stockRemaining ?? 0),
        minAlertStock: Number(row.min_threshold ?? raw.minAlertStock ?? 0),
        leadTimeDays: raw.leadTimeDays ? Number(raw.leadTimeDays) : undefined,
        dailyBurnRate: raw.dailyBurnRate ? Number(raw.dailyBurnRate) : undefined,
        relatedSectorNos: Array.isArray(raw.relatedSectorNos) ? raw.relatedSectorNos : undefined,
        category: String(raw.category || row.category || 'Struktur & Sipil'),
        barcode: raw.barcode,
        batchNumber: raw.batchNumber,
        locationRack: raw.locationRack,
        approvalStatus: raw.approvalStatus || 'Disetujui',
        approvedBy: raw.approvedBy,
        approvedAt: raw.approvedAt,
        approvalNotes: raw.approvalNotes,
        rejectionReason: raw.rejectionReason,
        inspectionDocRef: raw.inspectionDocRef,
        submissionDate: raw.submissionDate,
        submittedBy: raw.submittedBy,
      };
    });

    // 7. Payment Terms (support DP + Progres 7 terms & Progres-only 6 terms)
    const paymentTerms: PaymentTerm[] = (paymentTermsRows || []).map((row: any) => {
      const raw = (row.raw_data || {}) as Partial<PaymentTerm>;
      const grossValue = Number(row.planned_amount ?? raw.grossValue ?? 0);
      const termValuePercent = Number(row.percentage ?? raw.termValuePercent ?? 0);
      const dpDeductionValue = Number(raw.dpDeductionValue ?? 0);
      const retentionPercent = Number(raw.retentionPercent ?? 5);
      const retentionValue = Number(
        raw.retentionValue !== undefined
          ? raw.retentionValue
          : (retentionPercent > 0 ? grossValue * (retentionPercent / 100) : 0)
      );
      const netPayableValue = Number(
        raw.netPayableValue !== undefined
          ? raw.netPayableValue
          : Math.max(0, grossValue - dpDeductionValue - retentionValue)
      );

      return {
        termNumber: Number(row.term_number ?? raw.termNumber ?? 1),
        title: String(raw.title || row.title || ''),
        paymentType: raw.paymentType,
        paymentScheme: raw.paymentScheme,
        targetProgressPercent: Number(row.target_progress ?? raw.targetProgressPercent ?? 0),
        termValuePercent,
        grossValue,
        dpDeductionValue,
        retentionPercent,
        retentionValue,
        netPayableValue,
        bapReference: raw.bapReference || undefined,
        status: (row.status || raw.status || 'Belum Dibayar') as any,
        paymentDate: raw.paymentDate || row.submission_date || undefined,
        dueDate: raw.dueDate || undefined,
        invoiceNumber: row.invoice_number || raw.invoiceNumber || undefined,
        proofUrl: raw.proofUrl || undefined,
        notes: raw.notes || row.notes || undefined,
        approvedBy: raw.approvedBy || undefined,
      };
    }).sort((a, b) => a.termNumber - b.termNumber);

    // 8. Project Documents
    const documents: ProjectDocument[] = (documentsRows || []).map((row: any) => {
      const raw = (row.raw_data || {}) as Partial<ProjectDocument>;
      const docInSnapshot = snapshotAux.documents?.find((d) => d.id === row.id);
      let resolvedFileUrl = row.file_url;
      if (!resolvedFileUrl || (typeof resolvedFileUrl === 'string' && resolvedFileUrl.startsWith('['))) {
        resolvedFileUrl = raw.fileUrl;
      }
      if (!resolvedFileUrl || (typeof resolvedFileUrl === 'string' && resolvedFileUrl.startsWith('['))) {
        resolvedFileUrl = docInSnapshot?.fileUrl;
      }
      if (typeof resolvedFileUrl === 'string' && resolvedFileUrl.startsWith('[')) {
        resolvedFileUrl = undefined;
      }

      const parsedStorage = parseSupabaseStorageLocation(resolvedFileUrl);

      return {
        id: String(row.id || raw.id),
        title: String(raw.title || row.title || ''),
        documentNumber: String(row.document_number || raw.documentNumber || ''),
        category: (raw.category || row.category || 'other') as DocumentCategory,
        fileType: (raw.fileType || row.file_type || 'pdf') as any,
        fileSize: String(raw.fileSize || row.file_size || '1.0 MB'),
        fileName: String(row.file_name || raw.fileName || `${row.title || 'Dokumen'}.${row.file_type || 'pdf'}`),
        fileUrl: resolvedFileUrl || undefined,
        storageBucket: row.storage_bucket || raw.storageBucket || parsedStorage?.bucket || undefined,
        storagePath: row.storage_path || raw.storagePath || parsedStorage?.storagePath || undefined,
        mimeType: row.mime_type || raw.mimeType || undefined,
        uploadDate: String(raw.uploadDate || row.upload_date || OFFICIAL_START_DATE),
        uploadedBy: String(raw.uploadedBy || row.uploaded_by || 'Admin'),
        uploadedByRole: (raw.uploadedByRole || row.uploaded_by_role || 'Kontraktor') as any,
        version: String(raw.version || row.version || 'v1.0'),
        status: (raw.status || row.status || 'Approved') as any,
        description: String(raw.description || row.description || ''),
        tags: Array.isArray(row.tags) && row.tags.length > 0
          ? row.tags
          : (Array.isArray(raw.tags) ? raw.tags : []),
        confidentiality: (raw.confidentiality || row.confidentiality || 'Internal Tim Proyek') as any,
        reviewNotes: Array.isArray(raw.reviewNotes) ? raw.reviewNotes : [],
        signatories: Array.isArray(row.signatures) && row.signatures.length > 0
          ? row.signatures
          : (Array.isArray(raw.signatories) ? raw.signatories : []),
      };
    });

    // 8B. Project Photos (prioritaskan tabel public.project_photos, gabungkan sisa dari snapshot)
    const tablePhotoMap = new Map<string, PhotoItem>();
    for (const row of photosRows) {
      const raw = (row.raw_data || {}) as Partial<PhotoItem>;
      const snapPhoto = snapshotAux.photos?.find((p) => p.id === row.id);
      let resolvedUrl = row.url;
      if (!resolvedUrl || (typeof resolvedUrl === 'string' && resolvedUrl.startsWith('['))) {
        resolvedUrl = raw.url;
      }
      if (!resolvedUrl || (typeof resolvedUrl === 'string' && resolvedUrl.startsWith('['))) {
        resolvedUrl = snapPhoto?.url;
      }
      if (typeof resolvedUrl === 'string' && resolvedUrl.startsWith('[')) {
        resolvedUrl = '';
      }
      if (!resolvedUrl) continue;
      const parsedStorage = parseSupabaseStorageLocation(resolvedUrl);
      const item: PhotoItem = {
        id: String(row.id || raw.id),
        date: String(row.date || raw.date || OFFICIAL_START_DATE),
        category: (row.category || raw.category || 'Progress Hari Ini') as any,
        title: String(row.title || raw.title || 'Dokumentasi Proyek'),
        url: resolvedUrl,
        uploadedBy: String(row.uploaded_by || raw.uploadedBy || 'Admin'),
        notes: String(row.notes ?? raw.notes ?? ''),
        storageBucket: row.storage_bucket || raw.storageBucket || parsedStorage?.bucket || undefined,
        storagePath: row.storage_path || raw.storagePath || parsedStorage?.storagePath || undefined,
        mimeType: row.mime_type || raw.mimeType || undefined,
        fileSize: row.file_size || raw.fileSize || undefined,
        dailyLogId: row.daily_log_id || raw.dailyLogId || undefined,
      };
      tablePhotoMap.set(item.id, item);
    }
    for (const snapPhoto of snapshotAux.photos || []) {
      if (snapPhoto?.id && !tablePhotoMap.has(snapPhoto.id)) {
        tablePhotoMap.set(snapPhoto.id, snapPhoto);
      }
    }
    const mergedPhotos = Array.from(tablePhotoMap.values()).sort((a, b) =>
      String(b.date || '').localeCompare(String(a.date || ''))
    );

    // 8C. Suppliers, PO, Contractor Transactions (utamakan tabel SQL langsung bila query sukses)
    const rawMergedSuppliers: SupplierPartner[] | undefined =
      !supRes.error && (supplierRows.length > 0 || !snapshotAux.suppliers?.length)
        ? supplierRows.map(mapSupplierRow)
        : snapshotAux.suppliers;

    const mergedPurchaseOrders: SupplierPurchaseOrder[] | undefined =
      !poRes.error && (poRows.length > 0 || !snapshotAux.purchaseOrders?.length)
        ? poRows
            .map(mapPurchaseOrderRow)
            .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        : snapshotAux.purchaseOrders;

    const mergedSuppliers: SupplierPartner[] | undefined =
      rawMergedSuppliers && mergedPurchaseOrders
        ? recomputeSupplierStats(rawMergedSuppliers, mergedPurchaseOrders)
        : rawMergedSuppliers;

    const mergedTransactions: ContractorTransaction[] | undefined =
      !trxRes.error && (trxRows.length > 0 || !snapshotAux.contractorTransactions?.length)
        ? trxRows
            .map(mapContractorTransactionRow)
            .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        : snapshotAux.contractorTransactions;

    const payload: ProjectSyncPayload = {
      projectId: resolvedProjectId,
      projectInfo,
      workItems,
      dailyLogs,
      workers,
      equipments,
      materials,
      paymentTerms,
      documents,
      photos: mergedPhotos,
      // Auxiliary items dari snapshot / state
      allocations: snapshotAux.allocations || [],
      auditLogs: snapshotAux.auditLogs || [],
      calendarEvents: snapshotAux.calendarEvents || [],
      notifications: snapshotAux.notifications || [],
      customCategories: snapshotAux.customCategories || [],
      customMaterialCategories: snapshotAux.customMaterialCategories || [],
      suppliers: mergedSuppliers,
      purchaseOrders: mergedPurchaseOrders,
      contractorTransactions: mergedTransactions,
      userNames: snapshotAux.userNames,
      rolePins: snapshotAux.rolePins,
      stakeholderProfiles: snapshotAux.stakeholderProfiles,
      bastInspections: snapshotAux.bastInspections,
      bastDocumentData: snapshotAux.bastDocumentData,
      legalDocuments: snapshotAux.legalDocuments,
      hseData: snapshotAux.hseData,
      rfiNcrTickets: Array.isArray(snapshotAux.rfiNcrTickets) ? snapshotAux.rfiNcrTickets : undefined,
      syncedAt: validSnapshot?.updated_at || new Date().toISOString(),
      syncedBy: validSnapshot?.synced_by || 'Supabase Direct Pull',
    };

    return normalizeLegacyPayload(payload);
  } catch (error: any) {
    console.warn('Supabase pullAllDataFromSupabase encountered direct fetch issue:', error?.message || error);

    // Resilient fallback: Try fetching from /api/project/snapshot (which queries Supabase Cloud from the server)
    try {
      if (typeof window !== 'undefined' && cloudBridgeAvailable !== false) {
        const resp = await safeFetchBridgeJson('/api/project/snapshot');
        if (resp.ok && resp.data?.success && resp.data?.data) {
          console.log('[SUPABASE] Successfully pulled project snapshot via server cloud bridge (source:', resp.data.source, ')');
          return normalizeLegacyPayload(resp.data.data as ProjectSyncPayload);
        }
      }
    } catch (fallbackErr) {
      console.warn('Server cloud bridge fallback notice:', fallbackErr);
    }

    throw error;
  }
}

/**
 * Hapus Work Item langsung dari Supabase
 */
export async function deleteWorkItemFromSupabase(id: string): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('work_items').delete().eq('id', id);
    if (error) {
      console.warn('[SUPABASE] work_items delete notice:', error);
      return false;
    }
    console.log('[SUPABASE] work_items deleted:', id);
    return true;
  } catch (err) {
    console.warn('[SUPABASE] work_items delete unexpected notice:', err);
    return false;
  }
}

/**
 * Hapus Dokumen (dan file di Supabase Storage bila ada) langsung dari Supabase
 */
export async function deleteDocumentFromSupabase(
  id: string,
  options?: { fileUrl?: string; storageBucket?: string; storagePath?: string }
): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;
  try {
    const parsedLoc = parseSupabaseStorageLocation(options?.fileUrl);
    const bucket = options?.storageBucket || parsedLoc?.bucket;
    const storagePath = options?.storagePath || parsedLoc?.storagePath;
    if (bucket && storagePath) {
      await deleteFromSupabaseStorage(bucket, storagePath);
    }

    const { error } = await supabase.from('project_documents').delete().eq('id', id);
    if (error) {
      console.warn('[SUPABASE] project_documents delete notice:', error);
      return false;
    }
    console.log('[SUPABASE] project_documents deleted:', id);
    return true;
  } catch (err) {
    console.warn('[SUPABASE] project_documents delete unexpected notice:', err);
    return false;
  }
}

/**
 * Hapus Foto (dan file di Supabase Storage bila ada) langsung dari Supabase
 */
export async function deletePhotoFromSupabase(
  id: string,
  options?: { url?: string; storageBucket?: string; storagePath?: string }
): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;
  try {
    const parsedLoc = parseSupabaseStorageLocation(options?.url);
    const bucket = options?.storageBucket || parsedLoc?.bucket;
    const storagePath = options?.storagePath || parsedLoc?.storagePath;
    if (bucket && storagePath) {
      await deleteFromSupabaseStorage(bucket, storagePath);
    }

    const { error } = await supabase.from('project_photos').delete().eq('id', id);
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[SUPABASE] project_photos delete notice:', error);
      }
      return false;
    }
    console.log('[SUPABASE] project_photos deleted:', id);
    return true;
  } catch (err) {
    console.warn('[SUPABASE] project_photos delete unexpected notice:', err);
    return false;
  }
}

/**
 * Hapus Laporan Harian langsung dari Supabase
 */
export async function deleteDailyLogFromSupabase(id: string): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('daily_logs').delete().eq('id', id);
    if (error) {
      console.warn('[SUPABASE] daily_logs delete notice:', error);
      return false;
    }
    console.log('[SUPABASE] daily_logs deleted:', id);
    return true;
  } catch (err) {
    console.warn('[SUPABASE] daily_logs delete unexpected notice:', err);
    return false;
  }
}

/**
 * Hapus Material langsung dari Supabase
 */
export async function deleteMaterialFromSupabase(id: string): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('material_inventory').delete().eq('id', id);
    if (error) {
      console.warn('[SUPABASE] material_inventory delete notice:', error);
      return false;
    }
    console.log('[SUPABASE] material_inventory deleted:', id);
    return true;
  } catch (err) {
    console.warn('[SUPABASE] material_inventory delete unexpected notice:', err);
    return false;
  }
}

/**
 * Realtime subscription.
 *
 * Perubahan di browser/account lain akan memberitahu aplikasi,
 * lalu App.tsx dapat melakukan pull ulang dari Supabase.
 */
export function subscribeToSupabaseRealtime(
  onUpdate: (payload: any) => void,
  projectId = DEFAULT_PROJECT_ID
): () => void {
  const supabase = getSupabase();

  if (!supabase) {
    console.warn(
      'Supabase tidak tersedia. Realtime subscription tidak dibuat.'
    );
    return () => {};
  }

  try {
    const channel = supabase
      .channel(`foresyndo-realtime-${projectId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'project_snapshots',
          filter: `id=eq.${projectId}`,
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'project_documents',
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'project_photos',
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'daily_logs',
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'work_items',
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'material_inventory',
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'workers',
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'equipments',
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'payment_terms',
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'audit_logs',
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'supplier_partners',
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'purchase_orders',
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'contractor_transactions',
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'document_revisions',
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'document_signatures',
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'daily_attendances',
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'bast_submissions',
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'bast_punch_lists',
        },
        (payload) => {
          onUpdate(payload);
        }
      )
      .subscribe((status, err) => {
        if (
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT'
        ) {
          console.warn(
            `[Supabase Realtime ${status}]`,
            err?.message || err
          );
        }

        if (status === 'SUBSCRIBED') {
          console.log(
            `Supabase Realtime aktif untuk ${projectId}`
          );
        }
      });

    return () => {
      try {
        supabase.removeChannel(channel);
      } catch (error) {
        console.warn(
          'Gagal membersihkan Supabase Realtime channel:',
          error
        );
      }
    };
  } catch (error) {
    console.warn(
      'Realtime subscription gagal dibuat:',
      error
    );

    return () => {};
  }
}