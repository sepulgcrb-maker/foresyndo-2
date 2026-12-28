/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';

import {
  ProjectInfo,
  WorkItem,
  PaymentTerm,
  DailyLog,
  PhotoItem,
  MaterialItem,
  WorkerItem,
  WorkerAllocation,
  EquipmentItem,
  AuditLog,
  NotificationItem,
  UserRole,
  CalendarEvent,
  StakeholderRoleProfile,
  StakeholderRoleKey,
  ProjectDocument,
  AuthSession,
  SupplierPartner,
  SupplierPurchaseOrder,
  ContractorTransaction,
  LegalDocumentsBundle,
  ContractAddendumItem,
  HSEDataBundle,
  RFINCRTicket,
} from './types';
import {
  buildTransactionsFromPendingItems,
  computeResourceCostSyncSummary,
  ResourceSyncSource,
} from './utils/resourceCostSync';
import {
  buildApprovalInboxItems,
  isTermRecordedInFinance,
} from './utils/governanceHelpers';
import { ApprovalInboxDrawer } from './components/common/ApprovalInboxDrawer';

import {
  INITIAL_PROJECT_INFO,
  INITIAL_WORK_ITEMS,
  INITIAL_PAYMENT_TERMS,
  INITIAL_PHOTOS,
  INITIAL_DAILY_LOGS,
  INITIAL_MATERIALS,
  INITIAL_WORKERS,
  INITIAL_WORKER_ALLOCATIONS,
  INITIAL_EQUIPMENT,
  INITIAL_AUDIT_LOGS,
  INITIAL_NOTIFICATIONS,
  INITIAL_CALENDAR_EVENTS,
  INITIAL_STAKEHOLDER_PROFILES,
  ALL_PROJECT_TABS,
  INITIAL_PROJECT_DOCUMENTS,
  INITIAL_CONTRACTOR_PROFILE,
  INITIAL_SUPPLIER_PARTNERS,
  INITIAL_PURCHASE_ORDERS,
  INITIAL_CONTRACTOR_TRANSACTIONS,
} from './data/initialData';

import { Header } from './components/layout/Header';
import {
  Sidebar,
  ActiveTab,
} from './components/layout/Sidebar';
import { AccessRestrictedNotice } from './components/common/AccessRestrictedNotice';
import { ExecutiveDashboard } from './components/dashboard/ExecutiveDashboard';
import { TimeScheduleTable } from './components/schedule/TimeScheduleTable';
import { ProjectCalendar } from './components/calendar/ProjectCalendar';
import { SCurveChart } from './components/schedule/SCurveChart';
import { GanttChart } from './components/schedule/GanttChart';
import { DailyMonitoring } from './components/monitoring/DailyMonitoring';
import { PhotoGallery } from './components/gallery/PhotoGallery';
import { TerminPayments } from './components/finance/TerminPayments';
import { SupplierManagement } from './components/contractor/SupplierManagement';
import { ContractorFinance } from './components/contractor/ContractorFinance';
import { MaterialMonitoring } from './components/inventory/MaterialMonitoring';
import { WorkforceMonitoring } from './components/workforce/WorkforceMonitoring';
import { EquipmentMonitoring } from './components/equipment/EquipmentMonitoring';
import { ContractLegalHub } from './components/contracts/ContractLegalHub';
import { HSESafetyHub } from './components/hse/HSESafetyHub';
import { RFINCRHub } from './components/quality/RFINCRHub';
import { EVMAnalyticsPanel } from './components/schedule/EVMAnalyticsPanel';
import { DocumentManagement } from './components/documents/DocumentManagement';
import { FinalInspection } from './components/inspection/FinalInspection';
import { ReportCenter } from './components/reports/ReportCenter';
import { SupabaseModal } from './components/common/SupabaseModal';
import { NotificationDrawer } from './components/common/NotificationDrawer';
import { ProjectSettingsModal } from './components/common/ProjectSettingsModal';
import { ContractorSettingsModal } from './components/common/ContractorSettingsModal';
import { RoleManagementModal } from './components/common/RoleManagementModal';
import { SyncAlertBanner } from './components/common/SyncAlertBanner';
import { OfflineStatusBanner } from './components/common/OfflineStatusBanner';
import { SyncStatusModal } from './components/common/SyncStatusModal';
import { ProjectQRCodeModal } from './components/common/ProjectQRCodeModal';
import { QRVerificationModal } from './components/common/QRVerificationModal';
import { OfficialRKSViewer } from './components/documents/OfficialRKSViewer';
import { LoginPage } from './components/auth/LoginPage';
import { AppDialogHost, confirmAction, showToast } from './components/common/AppDialogHost';

import { generatePDFReport } from './utils/exportEngine';

import {
  calculatePhysicalProgress,
  calculateTargetProgress,
  calculateDeviation,
  formatIDR,
} from './utils/calculations';
import {
  computeDaysOffset,
  safeShiftDate,
} from './utils/dateScheduleSync';

import { useSyncMonitor } from './hooks/useSyncMonitor';

import {
  pushAllDataToSupabase,
  pullAllDataFromSupabase,
  pullProcurementRealtimeBundle,
  recomputeSupplierStats,
  subscribeToSupabaseRealtime,
  deleteWorkItemFromSupabase,
  deleteDocumentFromSupabase,
  deleteDailyLogFromSupabase,
  deleteMaterialFromSupabase,
  deletePhotoFromSupabase,
  upsertDocumentToSupabase,
  upsertPhotoToSupabase,
  upsertDailyLogToSupabase,
  upsertSupplierToSupabase,
  deleteSupplierFromSupabase,
  upsertPurchaseOrderToSupabase,
  deletePurchaseOrderFromSupabase,
  upsertContractorTransactionToSupabase,
  deleteContractorTransactionFromSupabase,
  recordDocumentRevisionToSupabase,
  syncDocumentSignaturesToSupabase,
} from './lib/supabaseService';
import { supabase } from './lib/supabase';

import {
  sanitizeImageUrl,
} from './components/common/SafeImage';

const PROJECT_ID = 'FORESYNDO-PROJECT-2';

type CloudStatus =
  | 'loading'
  | 'ready'
  | 'error';

export default function App() {
  // ============================================================
  // UI STATE
  // ============================================================

  const [activeTab, setActiveTab] =
    useState<ActiveTab>('dashboard');

  const [darkMode, setDarkMode] =
    useState<boolean>(() => {
      try {
        const saved =
          localStorage.getItem(
            'FORESYNDO_DARK_MODE'
          );

        return saved
          ? JSON.parse(saved)
          : false;
      } catch {
        return false;
      }
    });

  useEffect(() => {
    try {
      localStorage.setItem(
        'FORESYNDO_DARK_MODE',
        JSON.stringify(darkMode)
      );
    } catch {
      // UI preference only.
    }

    if (darkMode) {
      document.documentElement.classList.add(
        'dark'
      );
    } else {
      document.documentElement.classList.remove(
        'dark'
      );
    }
  }, [darkMode]);

  // ============================================================
  // REMOVE LEGACY PROJECT LOCALSTORAGE
  //
  // These keys may still exist from the old application version.
  // They are removed only to free browser quota.
  //
  // Authentication/session/UI settings are NOT removed.
  // ============================================================

  useEffect(() => {
    const legacyProjectStorageKeys = [
      'FORESYNDO_V3_PROJECT_INFO',
      'FORESYNDO_V3_WORK_ITEMS',
      'FORESYNDO_V3_PAYMENT_TERMS',
      'FORESYNDO_V3_DAILY_LOGS',
      'FORESYNDO_V3_PHOTOS',
      'FORESYNDO_V3_MATERIALS',
      'FORESYNDO_V3_WORKERS',
      'FORESYNDO_V3_ALLOCATIONS',
      'FORESYNDO_V3_EQUIPMENT',
      'FORESYNDO_V3_AUDIT_LOGS',
      'FORESYNDO_V3_NOTIFICATIONS',
      'FORESYNDO_V3_CALENDAR_EVENTS',
      'FORESYNDO_V3_PROJECT_DOCUMENTS',
      'FORESYNDO_CUSTOM_MATERIAL_CATEGORIES',
    ];

    try {
      legacyProjectStorageKeys.forEach(
        (key) => {
          localStorage.removeItem(key);
        }
      );
    } catch {
      // Never crash application because of storage cleanup.
    }
  }, []);

  // ============================================================
  // AUTH SESSION
  //
  // Session data is small and is NOT project business data.
  // ============================================================

  const [authSession, setAuthSession] =
    useState<AuthSession>(() => {
      try {
        const isSessionActive =
          sessionStorage.getItem(
            'FORESYNDO_SESSION_ACTIVE'
          ) === 'true';

        if (isSessionActive) {
          const saved =
            localStorage.getItem(
              'FORESYNDO_AUTH_SESSION'
            );

          if (saved) {
            const parsed =
              JSON.parse(saved);

            if (
              parsed &&
              typeof parsed.isAuthenticated ===
                'boolean' &&
              parsed.isAuthenticated
            ) {
              return parsed;
            }
          }
        }
      } catch {
        // Fall through.
      }

      return {
        isAuthenticated: false,
        role: 'Kontraktor',
        userName: '',
        loginTime: '',
      };
    });

  const [currentRole, setCurrentRole] =
    useState<UserRole>(() => {
      try {
        const isSessionActive =
          sessionStorage.getItem(
            'FORESYNDO_SESSION_ACTIVE'
          ) === 'true';

        if (isSessionActive) {
          const saved =
            localStorage.getItem(
              'FORESYNDO_AUTH_SESSION'
            );

          if (saved) {
            const parsed =
              JSON.parse(saved);

            if (
              parsed?.role &&
              parsed?.isAuthenticated
            ) {
              return parsed.role as UserRole;
            }
          }
        }
      } catch {
        // Fall through.
      }

      return 'Kontraktor';
    });

  // ============================================================
  // CLOUD STATE
  // ============================================================

  const [cloudStatus, setCloudStatus] =
    useState<CloudStatus>('loading');

  const [cloudError, setCloudError] =
    useState<string | null>(null);

  const [isSavingToCloud, setIsSavingToCloud] =
    useState(false);

  const [lastSupabaseSync, setLastSupabaseSync] =
    useState<string | null>(null);

  const cloudHydratedRef =
    useRef(false);

  const skipNextAutoSyncRef =
    useRef(false);

  const autoSyncTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(
      null
    );

  const saveSequenceRef =
    useRef(0);

  const isSavingRef =
    useRef(false);

  const pendingSyncRef =
    useRef(false);

  const lastLocalProcurementMutationRef =
    useRef<number>(0);

  const procurementRealtimeTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(
      null
    );

  const [bastInspections, setBastInspections] =
    useState<Record<string, any> | undefined>(undefined);

  const [bastDocumentData, setBastDocumentData] =
    useState<Record<string, any> | undefined>(undefined);

  const handleSyncBastInspections = useCallback(
    (next: Record<string, any>) => {
      setBastInspections((prev) => {
        try {
          if (JSON.stringify(prev) === JSON.stringify(next)) return prev;
        } catch {
          // ignore
        }
        return next;
      });
    },
    []
  );

  const handleSyncBastDocumentData = useCallback(
    (next: Record<string, any>) => {
      setBastDocumentData((prev) => {
        try {
          if (JSON.stringify(prev) === JSON.stringify(next)) return prev;
        } catch {
          // ignore
        }
        return next;
      });
    },
    []
  );

  // ============================================================
  // MODALS
  // ============================================================

  const [
    isSupabaseModalOpen,
    setIsSupabaseModalOpen,
  ] = useState(false);

  const [
    isNotificationsOpen,
    setIsNotificationsOpen,
  ] = useState(false);

  const [
    isSettingsModalOpen,
    setIsSettingsModalOpen,
  ] = useState(false);

  const [
    isContractorSettingsModalOpen,
    setIsContractorSettingsModalOpen,
  ] = useState(false);

  const [
    isRoleModalOpen,
    setIsRoleModalOpen,
  ] = useState(false);

  const [
    isSyncModalOpen,
    setIsSyncModalOpen,
  ] = useState(false);

  const [
    isQrModalOpen,
    setIsQrModalOpen,
  ] = useState(false);

  const [
    isQrVerifierOpen,
    setIsQrVerifierOpen,
  ] = useState(false);

  const [
    isRKSModalOpen,
    setIsRKSModalOpen,
  ] = useState(false);

  const [
    roleModalTab,
    setRoleModalTab,
  ] = useState<
    | 'profiles'
    | 'permissions'
    | 'matrix'
    | 'workflow'
    | 'pins'
  >('profiles');

  // ============================================================
  // ROLE SECURITY
  // ============================================================

  const [rolePins, setRolePins] =
    useState<
      Record<
        StakeholderRoleKey,
        string
      >
    >({
      Owner: '889900',
      Konsultan: '776622',
      Kontraktor: '554433',
      Viewer: '112233',
    });

  // ============================================================
  // STAKEHOLDER PROFILES
  // ============================================================

  const [
    stakeholderProfiles,
    setStakeholderProfiles,
  ] = useState<
    Record<
      StakeholderRoleKey,
      StakeholderRoleProfile
    >
  >(() => {
    const merged = {
      ...INITIAL_STAKEHOLDER_PROFILES,
    };

    (
      [
        'Owner',
        'Konsultan',
        'Kontraktor',
        'Viewer',
      ] as const
    ).forEach((role) => {
      if (!merged[role]) return;

      const initPerms =
        INITIAL_STAKEHOLDER_PROFILES[
          role
        ].permissions;

      if (!merged[role].permissions) {
        merged[role].permissions = {
          ...initPerms,
          allowedTabs: [
            ...initPerms.allowedTabs,
          ],
        };
      } else {
        if (
          merged[role].permissions
            .canUploadDocuments ===
          undefined
        ) {
          merged[
            role
          ].permissions.canUploadDocuments =
            initPerms.canUploadDocuments;
        }

        if (
          merged[role].permissions
            .canApproveDocuments ===
          undefined
        ) {
          merged[
            role
          ].permissions.canApproveDocuments =
            initPerms.canApproveDocuments;
        }

        if (
          merged[role].permissions
            .canDeleteDocuments ===
          undefined
        ) {
          merged[
            role
          ].permissions.canDeleteDocuments =
            initPerms.canDeleteDocuments;
        }

        if (
          !merged[role].permissions
            .allowedTabs
        ) {
          merged[
            role
          ].permissions.allowedTabs = [
            ...initPerms.allowedTabs,
          ];
        } else {
          if (
            !merged[
              role
            ].permissions.allowedTabs.includes(
              'documents'
            )
          ) {
            merged[
              role
            ].permissions.allowedTabs.push(
              'documents'
            );
          }
          if (
            !merged[
              role
            ].permissions.allowedTabs.includes(
              'contracts'
            )
          ) {
            merged[
              role
            ].permissions.allowedTabs.push(
              'contracts'
            );
          }
          if (
            !merged[
              role
            ].permissions.allowedTabs.includes(
              'hse'
            )
          ) {
            merged[
              role
            ].permissions.allowedTabs.push(
              'hse'
            );
          }
          if (
            !merged[
              role
            ].permissions.allowedTabs.includes(
              'rfi-ncr'
            )
          ) {
            merged[
              role
            ].permissions.allowedTabs.push(
              'rfi-ncr'
            );
          }
        }
      }
    });

    if (
      merged.Konsultan?.permissions
    ) {
      merged.Konsultan.permissions.canInputDailyLog =
        true;
      merged.Konsultan.permissions.canManageMaterial =
        true;
      merged.Konsultan.permissions.canManageWorkers =
        true;
      merged.Konsultan.permissions.canManageEquipment =
        true;
      merged.Konsultan.permissions.canEditSchedule =
        true;
    }

    if (
      merged.Kontraktor?.permissions
    ) {
      merged.Kontraktor.permissions.canInputDailyLog =
        true;
      merged.Kontraktor.permissions.canManageMaterial =
        true;
      merged.Kontraktor.permissions.canManageWorkers =
        true;
      merged.Kontraktor.permissions.canManageEquipment =
        true;
      merged.Kontraktor.permissions.canEditSchedule =
        true;
    }

    if (
      merged.Owner?.permissions
    ) {
      merged.Owner.permissions.canInputDailyLog =
        true;
      merged.Owner.permissions.canManageMaterial =
        true;
      merged.Owner.permissions.canManageWorkers =
        true;
      merged.Owner.permissions.canManageEquipment =
        true;
      merged.Owner.permissions.canEditSchedule =
        true;
    }

    return merged;
  });

  // ============================================================
  // USER NAMES
  // ============================================================

  const [userNameMap, setUserNameMap] =
    useState<Record<UserRole, string>>({
      Owner: 'HASANUDIN',
      Konsultan: 'SAEPUL ANWAR',
      Kontraktor: 'EKO YULIANTO',
      Direktur: 'HASANUDIN',
      'Site Manager': 'EKO YULIANTO',
      Admin: 'COKRO',
      Viewer: 'Tamu Pengawas',
    });

  // ============================================================
  // CUSTOM CATEGORIES
  //
  // IMPORTANT:
  // This is now React/cloud state.
  // It is NOT stored in localStorage.
  // ============================================================

  const [
    customCategories,
    setCustomCategories,
  ] = useState<string[]>([]);

  const [
    customMaterialCategories,
    setCustomMaterialCategories,
  ] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('FORESYNDO_CUSTOM_MATERIAL_CATEGORIES');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [isApprovalInboxOpen, setIsApprovalInboxOpen] = useState(false);

  const handleSyncCustomMaterialCategories = useCallback((nextCats: string[]) => {
    setCustomMaterialCategories(nextCats);
    try {
      localStorage.setItem('FORESYNDO_CUSTOM_MATERIAL_CATEGORIES', JSON.stringify(nextCats));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const [
    legalDocuments,
    setLegalDocuments,
  ] = useState<LegalDocumentsBundle | undefined>(() => {
    try {
      const saved = localStorage.getItem('FORESYNDO_LEGAL_DOCUMENTS');
      return saved ? JSON.parse(saved) : undefined;
    } catch {
      return undefined;
    }
  });

  const handleUpdateLegalDocuments = useCallback((nextDocs: LegalDocumentsBundle) => {
    setLegalDocuments(nextDocs);
    try {
      localStorage.setItem('FORESYNDO_LEGAL_DOCUMENTS', JSON.stringify(nextDocs));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const [hseData, setHseData] = useState<HSEDataBundle>(() => {
    try {
      const saved = localStorage.getItem('FORESYNDO_HSE_DATA');
      return saved ? JSON.parse(saved) : { inspections: [], permits: [] };
    } catch {
      return { inspections: [], permits: [] };
    }
  });

  const handleUpdateHSEData = useCallback((next: HSEDataBundle) => {
    setHseData(next);
    try {
      localStorage.setItem('FORESYNDO_HSE_DATA', JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const [rfiNcrTickets, setRfiNcrTickets] = useState<RFINCRTicket[]>(() => {
    try {
      const saved = localStorage.getItem('FORESYNDO_RFI_NCR_DATA');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const handleUpdateRfiNcrTickets = useCallback((next: RFINCRTicket[]) => {
    setRfiNcrTickets(next);
    try {
      localStorage.setItem('FORESYNDO_RFI_NCR_DATA', JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const handleApplyAddendumToProject = useCallback((addendum: ContractAddendumItem) => {
    const prevContractVal = addendum.previousContractValue || 0;
    const newContractVal = Math.max(0, addendum.newContractValue);
    const linkedWorkItems = (addendum.items || []).filter(
      (i) => i.sourceType === 'WorkItem' && i.sourceRef
    );
    const shouldRecalcTermin =
      addendum.recalculateTermin !== false && addendum.valueDelta !== 0 && newContractVal >= 0;

    setProject((prev) => ({
      ...prev,
      contractValue: newContractVal,
      targetEndDate: addendum.newEndDate || prev.targetEndDate,
    }));

    if (linkedWorkItems.length > 0) {
      const nowIso = new Date().toISOString();
      setWorkItems((prev) =>
        prev.map((wi) => {
          const matches = linkedWorkItems.filter((it) => it.sourceRef === wi.id);
          if (matches.length === 0) return wi;
          let targetVol = wi.volumeTarget ?? 0;
          matches.forEach((m) => {
            if (typeof m.finalVolume === 'number' && Number.isFinite(m.finalVolume)) {
              targetVol = Math.max(0, m.finalVolume);
            } else {
              const signed = m.changeKind === 'Tambah' ? Number(m.volume) || 0 : -(Number(m.volume) || 0);
              targetVol = Math.max(0, Number((targetVol + signed).toFixed(4)));
            }
          });
          return { ...wi, volumeTarget: targetVol, updatedAt: nowIso };
        })
      );
    }

    if (shouldRecalcTermin) {
      setPaymentTerms((prev) =>
        prev.map((t) => {
          if (t.status === 'Dibayar') return t;
          const newGross = Math.round((newContractVal * (t.termValuePercent || 0)) / 100);
          const newDpDed =
            t.dpDeductionValue && prevContractVal > 0
              ? Math.round((t.dpDeductionValue / prevContractVal) * newContractVal)
              : t.dpDeductionValue || 0;
          const newRetention = Math.round((newGross * (t.retentionPercent || 0)) / 100);
          const newNet = Math.max(0, newGross - newDpDed - newRetention);
          return {
            ...t,
            grossValue: newGross,
            dpDeductionValue: newDpDed,
            retentionValue: newRetention,
            netPayableValue: newNet,
          };
        })
      );
    }

    if (addendum.timeDeltaDays !== 0) {
      setLegalDocuments((prevDocs) => {
        if (!prevDocs) return prevDocs;
        const nextDocs: LegalDocumentsBundle = {
          ...prevDocs,
          spmk: {
            ...prevDocs.spmk,
            endDate: addendum.newEndDate || prevDocs.spmk.endDate,
            durationDays: Math.max(1, (prevDocs.spmk.durationDays || 365) + addendum.timeDeltaDays),
          },
        };
        try {
          localStorage.setItem('FORESYNDO_LEGAL_DOCUMENTS', JSON.stringify(nextDocs));
        } catch {
          // ignore
        }
        return nextDocs;
      });
    }

    const extraNotes = [
      shouldRecalcTermin ? 'Termin belum dibayar dihitung ulang proporsional' : null,
      linkedWorkItems.length > 0 ? `${linkedWorkItems.length} item jadwal diperbarui` : null,
    ].filter(Boolean);

    setNotifications((prev) => [
      {
        id: `notif-add-${Date.now()}`,
        title: `Addendum ${addendum.number} Disetujui`,
        message: `Nilai kontrak diperbarui ke ${new Intl.NumberFormat('id-ID', {
          style: 'currency',
          currency: 'IDR',
          maximumFractionDigits: 0,
        }).format(newContractVal)} dan target selesai menjadi ${addendum.newEndDate}${
          extraNotes.length > 0 ? ` (${extraNotes.join(', ')}).` : '.'
        }`,
        type: 'success',
        date: new Date().toISOString().split('T')[0],
        isRead: false,
      },
      ...prev,
    ]);
  }, []);

  // ============================================================
  // CORE PROJECT DATA
  //
  // Initial values are temporary only.
  // Supabase MUST hydrate them before application renders.
  // ============================================================

  const [project, setProject] =
    useState<ProjectInfo>(
      INITIAL_PROJECT_INFO
    );

  const [workItems, setWorkItems] =
    useState<WorkItem[]>(
      INITIAL_WORK_ITEMS
    );

  const [paymentTerms, setPaymentTerms] =
    useState<PaymentTerm[]>(
      INITIAL_PAYMENT_TERMS
    );

  const [dailyLogs, setDailyLogs] =
    useState<DailyLog[]>(
      INITIAL_DAILY_LOGS.map(
        (log) => ({
          ...log,
          photos: (
            log.photos || []
          ).map((p) =>
            sanitizeImageUrl(p)
          ),
        })
      )
    );

  const [photos, setPhotos] =
    useState<PhotoItem[]>(
      INITIAL_PHOTOS.map(
        (photo) => ({
          ...photo,
          url: sanitizeImageUrl(
            photo.url
          ),
        })
      )
    );

  const [materials, setMaterials] =
    useState<MaterialItem[]>(
      INITIAL_MATERIALS
    );

  const [workers, setWorkers] =
    useState<WorkerItem[]>(
      INITIAL_WORKERS
    );

  const [allocations, setAllocations] =
    useState<WorkerAllocation[]>(
      INITIAL_WORKER_ALLOCATIONS
    );

  const [equipments, setEquipments] =
    useState<EquipmentItem[]>(
      INITIAL_EQUIPMENT
    );

  const [auditLogs, setAuditLogs] =
    useState<AuditLog[]>(
      INITIAL_AUDIT_LOGS
    );

  const [notifications, setNotifications] =
    useState<NotificationItem[]>(
      INITIAL_NOTIFICATIONS
    );

  const [calendarEvents, setCalendarEvents] =
    useState<CalendarEvent[]>(
      INITIAL_CALENDAR_EVENTS
    );

  const [documents, setDocuments] =
    useState<ProjectDocument[]>(
      INITIAL_PROJECT_DOCUMENTS
    );

  const [suppliers, setSuppliers] =
    useState<SupplierPartner[]>(
      INITIAL_SUPPLIER_PARTNERS
    );

  const [purchaseOrders, setPurchaseOrders] =
    useState<SupplierPurchaseOrder[]>(
      INITIAL_PURCHASE_ORDERS
    );

  const [contractorTransactions, setContractorTransactions] =
    useState<ContractorTransaction[]>(
      INITIAL_CONTRACTOR_TRANSACTIONS
    );

  const getNextTransactionNumber = (
    list: ContractorTransaction[],
    dateStr?: string
  ) => {
    const refDate = dateStr ? new Date(dateStr) : new Date();
    const year = Number.isNaN(refDate.getTime()) ? 2027 : refDate.getFullYear();
    const month = Number.isNaN(refDate.getTime())
      ? 1
      : refDate.getMonth() + 1;
    const prefix = `TRX-BKS/${year}/${String(month).padStart(2, '0')}-`;
    let maxSeq = 0;
    for (const item of list) {
      if (item.transactionNumber?.startsWith(prefix)) {
        const suffix = item.transactionNumber.slice(prefix.length);
        const parsed = parseInt(suffix.split('-')[0], 10);
        if (Number.isFinite(parsed) && parsed > maxSeq) maxSeq = parsed;
      }
    }
    return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
  };

  const syncCashflowForPO = async (po: SupplierPurchaseOrder) => {
    const projectId = project.id || PROJECT_ID;
    if (po.paymentStatus === 'Belum Lunas') return;

    const existingLinked = contractorTransactions.find(
      (t) => t.poId === po.id || t.notes?.includes(po.poNumber)
    );

    const targetAmount =
      po.paymentStatus === 'Lunas'
        ? po.totalAmount
        : Math.round(po.totalAmount * 0.3);

    if (existingLinked) {
      // Hanya perbarui otomatis jika jumlah sebelumnya belum penuh dan PO berubah menjadi Lunas
      if (
        po.paymentStatus === 'Lunas' &&
        existingLinked.type === 'Pengeluaran' &&
        existingLinked.amount < po.totalAmount
      ) {
        const updatedTrx: ContractorTransaction = {
          ...existingLinked,
          poId: po.id,
          amount: po.totalAmount,
          description: `Pelunasan ${po.poNumber}: ${po.materialItem} (${po.supplierName})`,
          notes: existingLinked.notes
            ? `${existingLinked.notes} • Disinkronkan Lunas dari PO ${po.poNumber}.`
            : `Disinkronkan otomatis Lunas dari PO ${po.poNumber}.`,
        };
        lastLocalProcurementMutationRef.current = Date.now();
        setContractorTransactions((prev) =>
          prev.map((t) => (t.id === updatedTrx.id ? updatedTrx : t))
        );
        const res = await upsertContractorTransactionToSupabase(updatedTrx, projectId);
        if (res.success) {
          showToast(
            `Arus kas ${updatedTrx.transactionNumber} diperbarui otomatis mengikuti pelunasan ${po.poNumber}.`,
            'info'
          );
        }
      }
      return;
    }

    const trxNumber = getNextTransactionNumber(contractorTransactions, po.date);
    const newTrx: ContractorTransaction = {
      id: `TRX-${Date.now().toString().slice(-5)}`,
      transactionNumber: trxNumber,
      date: po.date || new Date().toISOString().split('T')[0],
      type: 'Pengeluaran',
      category: 'Pengadaan Material & Supplier',
      description:
        po.paymentStatus === 'Lunas'
          ? `Pembayaran Lunas ${po.poNumber}: ${po.materialItem}`
          : `Uang Muka (DP 30%) ${po.poNumber}: ${po.materialItem}`,
      amount: targetAmount,
      paymentMethod: 'Transfer Bank',
      recipientOrPayer: po.supplierName,
      receiptRef: po.deliveryOrderRef || po.poNumber,
      approvedBy: po.signedBy || project.siteManager || 'EKO YULIANTO',
      status: 'Terverifikasi',
      notes: `Dibuat otomatis dari sinkronisasi ${po.poNumber} (${po.paymentStatus}).`,
      poId: po.id,
    };

    lastLocalProcurementMutationRef.current = Date.now();
    setContractorTransactions((prev) => [newTrx, ...prev]);
    const res = await upsertContractorTransactionToSupabase(newTrx, projectId);
    if (res.success) {
      showToast(
        `Pengeluaran arus kas ${trxNumber} tercatat otomatis dari ${po.poNumber}.`,
        'success'
      );
    }
  };

  const handleAddSupplier = (supplier: SupplierPartner) => {
    lastLocalProcurementMutationRef.current = Date.now();
    setSuppliers((prev) => [supplier, ...prev]);
    void upsertSupplierToSupabase(supplier, project.id || PROJECT_ID).then((res) => {
      if (!res.success && res.errorCode) {
        showToast(`Gagal menyinkronkan supplier ke Supabase: ${res.errorMessage}`, 'warning');
      }
    });
  };

  const handleUpdateSupplier = (supplier: SupplierPartner) => {
    lastLocalProcurementMutationRef.current = Date.now();
    setSuppliers((prev) => prev.map((s) => (s.id === supplier.id ? supplier : s)));
    void upsertSupplierToSupabase(supplier, project.id || PROJECT_ID).then((res) => {
      if (!res.success && res.errorCode) {
        showToast(`Gagal memperbarui supplier di Supabase: ${res.errorMessage}`, 'warning');
      }
    });
  };

  const handleDeleteSupplier = async (id: string) => {
    const linkedPOs = purchaseOrders.filter((po) => po.supplierId === id);
    if (linkedPOs.length > 0) {
      showToast(
        `Supplier tidak dapat dihapus karena masih memiliki ${linkedPOs.length} Purchase Order (PO) terkait.`,
        'warning'
      );
      return;
    }

    const previousSuppliers = suppliers;
    lastLocalProcurementMutationRef.current = Date.now();
    setSuppliers((prev) => prev.filter((s) => s.id !== id));
    const res = await deleteSupplierFromSupabase(id);
    if (!res.success && res.errorCode === '23503') {
      setSuppliers(previousSuppliers);
      showToast(
        'Supplier masih terikat data Purchase Order di Supabase. Hapus PO terkait terlebih dahulu.',
        'warning'
      );
    }
  };

  const syncMaterialStockFromPO = (
    po: SupplierPurchaseOrder,
    previousDeliveryStatus?: SupplierPurchaseOrder['deliveryStatus']
  ) => {
    const isCompleted =
      po.deliveryStatus === 'Diterima Lengkap' || po.deliveryStatus === 'Selesai';
    const wasCompleted =
      previousDeliveryStatus === 'Diterima Lengkap' ||
      previousDeliveryStatus === 'Selesai';
    if (!isCompleted || wasCompleted) return;
    const qty = Number(po.quantity || 0);
    if (qty <= 0) return;

    const normalize = (value: string) =>
      String(value || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const poNorm = normalize(po.materialItem);
    const poTokens = poNorm.split(' ').filter((tok) => tok.length >= 3);

    let matchedMaterial: MaterialItem | undefined = materials.find(
      (m) => normalize(m.name) === poNorm
    );

    if (!matchedMaterial && poNorm) {
      matchedMaterial = materials.find((m) => {
        const matNorm = normalize(m.name);
        return matNorm.includes(poNorm) || poNorm.includes(matNorm);
      });
    }

    if (!matchedMaterial && poTokens.length > 0) {
      let bestScore = 0;
      for (const m of materials) {
        const matTokens = new Set(
          normalize(m.name)
            .split(' ')
            .filter((tok) => tok.length >= 3)
        );
        const hits = poTokens.filter((tok) => matTokens.has(tok)).length;
        const score = hits / Math.min(poTokens.length, Math.max(matTokens.size, 1));
        if (hits >= 1 && score >= 0.5 && score > bestScore) {
          bestScore = score;
          matchedMaterial = m;
        }
      }
    }

    if (!matchedMaterial) {
      showToast(
        `PO ${po.poNumber} diterima lengkap. Tidak ditemukan item material serupa untuk "${po.materialItem}" — silakan tambah stok manual di Monitoring Material.`,
        'info'
      );
      return;
    }

    const updatedStock = Number(matchedMaterial.stockRemaining || 0) + qty;
    const updatedMat: MaterialItem = {
      ...matchedMaterial,
      stockRemaining: updatedStock,
      arrivalDate: po.deliveryDate || new Date().toISOString().split('T')[0],
      supplier: po.supplierName || matchedMaterial.supplier,
    };

    setMaterials((prev) =>
      prev.map((m) => (m.id === updatedMat.id ? updatedMat : m))
    );
    addAuditLog(
      'Sinkronisasi Stok PO',
      `PO ${po.poNumber} (${po.deliveryStatus}) otomatis menambah stok "${matchedMaterial.name}" +${qty} ${po.unit || matchedMaterial.unit} (Sisa: ${updatedStock} ${matchedMaterial.unit}).`
    );
    showToast(
      `Stok "${matchedMaterial.name}" bertambah +${qty} ${po.unit || matchedMaterial.unit} dari ${po.poNumber}.`,
      'success'
    );
  };

  const handleAddPurchaseOrder = (po: SupplierPurchaseOrder) => {
    const projectId = project.id || PROJECT_ID;
    lastLocalProcurementMutationRef.current = Date.now();
    const nextPOs = [po, ...purchaseOrders];
    setPurchaseOrders(nextPOs);
    setSuppliers((prev) => recomputeSupplierStats(prev, nextPOs));
    syncMaterialStockFromPO(po, undefined);
    void upsertPurchaseOrderToSupabase(po, projectId).then(async (res) => {
      if (!res.success && res.errorCode) {
        showToast(`Gagal menyimpan PO ke Supabase: ${res.errorMessage}`, 'warning');
        return;
      }
      if (po.paymentStatus === 'Lunas' || po.paymentStatus === 'DP Dibayar') {
        await syncCashflowForPO(po);
      }
    });
  };

  const handleUpdatePOStatus = (
    id: string,
    paymentStatus: SupplierPurchaseOrder['paymentStatus'],
    deliveryStatus: SupplierPurchaseOrder['deliveryStatus']
  ) => {
    const existing = purchaseOrders.find((po) => po.id === id);
    if (!existing) return;
    const updatedPO: SupplierPurchaseOrder = {
      ...existing,
      paymentStatus,
      deliveryStatus,
    };
    const projectId = project.id || PROJECT_ID;
    lastLocalProcurementMutationRef.current = Date.now();
    const nextPOs = purchaseOrders.map((po) => (po.id === id ? updatedPO : po));
    setPurchaseOrders(nextPOs);
    setSuppliers((prev) => recomputeSupplierStats(prev, nextPOs));
    syncMaterialStockFromPO(updatedPO, existing.deliveryStatus);
    void upsertPurchaseOrderToSupabase(updatedPO, projectId).then(async (res) => {
      if (!res.success && res.errorCode) {
        showToast(`Gagal memperbarui status PO di Supabase: ${res.errorMessage}`, 'warning');
        return;
      }
      if (paymentStatus === 'Lunas' || paymentStatus === 'DP Dibayar') {
        await syncCashflowForPO(updatedPO);
      }
    });
  };

  const handleUpdatePO = (updatedPO: SupplierPurchaseOrder) => {
    const existing = purchaseOrders.find((po) => po.id === updatedPO.id);
    const projectId = project.id || PROJECT_ID;
    lastLocalProcurementMutationRef.current = Date.now();
    const nextPOs = purchaseOrders.map((po) => (po.id === updatedPO.id ? updatedPO : po));
    setPurchaseOrders(nextPOs);
    setSuppliers((prev) => recomputeSupplierStats(prev, nextPOs));
    syncMaterialStockFromPO(updatedPO, existing?.deliveryStatus);
    void upsertPurchaseOrderToSupabase(updatedPO, projectId).then(async (res) => {
      if (!res.success && res.errorCode) {
        showToast(`Gagal memperbarui PO di Supabase: ${res.errorMessage}`, 'warning');
        return;
      }
      if (updatedPO.paymentStatus === 'Lunas' || updatedPO.paymentStatus === 'DP Dibayar') {
        await syncCashflowForPO(updatedPO);
      }
    });
  };

  const handleDeletePurchaseOrder = async (id: string) => {
    const targetPO = purchaseOrders.find((po) => po.id === id);
    const previousPOs = purchaseOrders;
    const previousSuppliers = suppliers;
    const previousTrx = contractorTransactions;

    lastLocalProcurementMutationRef.current = Date.now();
    const nextPOs = purchaseOrders.filter((po) => po.id !== id);
    setPurchaseOrders(nextPOs);
    setSuppliers((prev) => recomputeSupplierStats(prev, nextPOs));
    setContractorTransactions((prev) =>
      prev.map((t) => (t.poId === id ? { ...t, poId: undefined } : t))
    );

    const res = await deletePurchaseOrderFromSupabase(id);
    if (!res.success && res.errorCode && res.errorCode !== 'PGRST205') {
      setPurchaseOrders(previousPOs);
      setSuppliers(previousSuppliers);
      setContractorTransactions(previousTrx);
      showToast(`Gagal menghapus PO di Supabase: ${res.errorMessage}`, 'warning');
      return;
    }

    if (targetPO) {
      addAuditLog('DELETE_PO', `Menghapus Purchase Order ${targetPO.poNumber} (${targetPO.supplierName})`);
      showToast(`Purchase Order ${targetPO.poNumber} berhasil dihapus.`, 'success');
    }
  };

  const syncPOFromTransaction = async (trx: ContractorTransaction) => {
    if (!trx.poId || trx.type !== 'Pengeluaran' || trx.status !== 'Terverifikasi') return;
    const linkedPO = purchaseOrders.find((po) => po.id === trx.poId);
    if (!linkedPO) return;

    const totalPaidForPO = contractorTransactions
      .filter((t) => t.id !== trx.id && t.poId === trx.poId && t.type === 'Pengeluaran')
      .reduce((acc, t) => acc + Number(t.amount || 0), 0) + Number(trx.amount || 0);

    const nextPaymentStatus: SupplierPurchaseOrder['paymentStatus'] =
      totalPaidForPO >= linkedPO.totalAmount
        ? 'Lunas'
        : totalPaidForPO > 0
        ? 'DP Dibayar'
        : 'Belum Lunas';

    if (nextPaymentStatus !== linkedPO.paymentStatus) {
      const updatedPO: SupplierPurchaseOrder = {
        ...linkedPO,
        paymentStatus: nextPaymentStatus,
      };
      lastLocalProcurementMutationRef.current = Date.now();
      setPurchaseOrders((prev) =>
        prev.map((po) => (po.id === updatedPO.id ? updatedPO : po))
      );
      const res = await upsertPurchaseOrderToSupabase(updatedPO, project.id || PROJECT_ID);
      if (res.success) {
        showToast(
          `Status bayar ${updatedPO.poNumber} diperbarui otomatis menjadi "${nextPaymentStatus}".`,
          'info'
        );
      }
    }
  };

  const handleAddContractorTransaction = (trx: ContractorTransaction) => {
    const projectId = project.id || PROJECT_ID;
    lastLocalProcurementMutationRef.current = Date.now();
    setContractorTransactions((prev) => [trx, ...prev]);
    void upsertContractorTransactionToSupabase(trx, projectId).then(async (res) => {
      if (!res.success && res.errorCode) {
        showToast(`Gagal menyimpan transaksi kas ke Supabase: ${res.errorMessage}`, 'warning');
        return;
      }
      await syncPOFromTransaction(trx);
    });
  };

  const handleUpdateContractorTransaction = (trx: ContractorTransaction) => {
    const projectId = project.id || PROJECT_ID;
    lastLocalProcurementMutationRef.current = Date.now();
    setContractorTransactions((prev) => prev.map((t) => (t.id === trx.id ? trx : t)));
    void upsertContractorTransactionToSupabase(trx, projectId).then(async (res) => {
      if (!res.success && res.errorCode) {
        showToast(`Gagal memperbarui transaksi kas di Supabase: ${res.errorMessage}`, 'warning');
        return;
      }
      await syncPOFromTransaction(trx);
    });
  };

  const handleDeleteContractorTransaction = (id: string) => {
    const deletedTrx = contractorTransactions.find((t) => t.id === id);
    lastLocalProcurementMutationRef.current = Date.now();
    const remaining = contractorTransactions.filter((t) => t.id !== id);
    setContractorTransactions(remaining);
    void deleteContractorTransactionFromSupabase(id).then(async (res) => {
      if (!res.success && res.errorCode) {
        showToast(`Gagal menghapus transaksi kas di Supabase: ${res.errorMessage}`, 'warning');
        return;
      }
      if (deletedTrx?.poId) {
        const linkedPO = purchaseOrders.find((po) => po.id === deletedTrx.poId);
        if (linkedPO) {
          const totalRemainingPaid = remaining
            .filter((t) => t.poId === deletedTrx.poId && t.type === 'Pengeluaran')
            .reduce((acc, t) => acc + Number(t.amount || 0), 0);
          const nextStatus: SupplierPurchaseOrder['paymentStatus'] =
            totalRemainingPaid >= linkedPO.totalAmount
              ? 'Lunas'
              : totalRemainingPaid > 0
              ? 'DP Dibayar'
              : 'Belum Lunas';
          if (nextStatus !== linkedPO.paymentStatus) {
            const updatedPO: SupplierPurchaseOrder = {
              ...linkedPO,
              paymentStatus: nextStatus,
            };
            setPurchaseOrders((prev) =>
              prev.map((po) => (po.id === updatedPO.id ? updatedPO : po))
            );
            await upsertPurchaseOrderToSupabase(updatedPO, project.id || PROJECT_ID);
          }
        }
      }
    });
  };

  // ============================================================
  // EFFECTIVE ROLE / PERMISSIONS
  // ============================================================

  const getEffectiveRoleKey = (
    role: UserRole
  ): StakeholderRoleKey => {
    if (
      role === 'Owner' ||
      role === 'Direktur'
    ) {
      return 'Owner';
    }

    if (role === 'Konsultan') {
      return 'Konsultan';
    }

    if (
      role === 'Kontraktor' ||
      role === 'Site Manager' ||
      role === 'Admin'
    ) {
      return 'Kontraktor';
    }

    return 'Viewer';
  };

  const effectiveRoleKey =
    getEffectiveRoleKey(
      currentRole
    );

  const currentProfile =
    stakeholderProfiles[
      effectiveRoleKey
    ] ||
    INITIAL_STAKEHOLDER_PROFILES[
      effectiveRoleKey
    ];

  const currentPermissions =
    currentProfile?.permissions ||
    INITIAL_STAKEHOLDER_PROFILES.Owner
      .permissions;

  const allowedTabs =
    currentPermissions?.allowedTabs ||
    ALL_PROJECT_TABS;

  const isCurrentTabRestricted =
    !allowedTabs.includes(
      activeTab
    );

  // ============================================================
  // APPLY CLOUD DATA
  // ============================================================

  const applyRemoteData =
    useCallback((remoteData: any) => {
      if (!remoteData) {
        throw new Error(
          'Tidak ada data proyek yang dikembalikan dari Supabase.'
        );
      }

      const OFFICIAL_START = '2027-01-05';
      const OFFICIAL_END = '2028-01-05';
      let scheduleOffsetDays = 0;

      if (
        remoteData.projectInfo
      ) {
        const remoteProject = {
          ...remoteData.projectInfo,
        };

        if (
          !remoteProject.logoUrl ||
          remoteProject.logoUrl.includes(
            'unsplash.com'
          )
        ) {
          remoteProject.logoUrl =
            '/assets/logo.png';
        }

        if (
          !remoteProject.contractorProfile
        ) {
          remoteProject.contractorProfile =
            INITIAL_CONTRACTOR_PROFILE;
        }

        if (
          remoteProject.startDate &&
          remoteProject.startDate < OFFICIAL_START
        ) {
          scheduleOffsetDays = computeDaysOffset(
            remoteProject.startDate,
            OFFICIAL_START
          );
          remoteProject.startDate = OFFICIAL_START;
          remoteProject.targetEndDate = OFFICIAL_END;
          skipNextAutoSyncRef.current = false;
        } else if (
          !remoteProject.targetEndDate ||
          remoteProject.targetEndDate < OFFICIAL_END
        ) {
          if (remoteProject.startDate === OFFICIAL_START) {
            remoteProject.targetEndDate = OFFICIAL_END;
            skipNextAutoSyncRef.current = false;
          }
        }

        setProject(
          remoteProject
        );
      }

      if (
        Array.isArray(
          remoteData.workItems
        )
      ) {
        const rawItems: WorkItem[] = remoteData.workItems;
        const earliestItemStart = rawItems
          .map((w) => w.startDate)
          .filter(Boolean)
          .sort()[0];
        const wiOffset =
          scheduleOffsetDays > 0
            ? scheduleOffsetDays
            : earliestItemStart && earliestItemStart < OFFICIAL_START
            ? computeDaysOffset(earliestItemStart, OFFICIAL_START)
            : 0;

        if (wiOffset !== 0) {
          skipNextAutoSyncRef.current = false;
          setWorkItems(
            rawItems.map((wi) => ({
              ...wi,
              startDate: safeShiftDate(wi.startDate, wiOffset),
              endDate: safeShiftDate(wi.endDate, wiOffset),
            }))
          );
        } else {
          setWorkItems(rawItems);
        }
      }

      if (
        Array.isArray(
          remoteData.paymentTerms
        )
      ) {
        const rawTerms: PaymentTerm[] = remoteData.paymentTerms;
        if (scheduleOffsetDays > 0) {
          setPaymentTerms(
            rawTerms.map((pt) => ({
              ...pt,
              paymentDate:
                pt.paymentDate && pt.paymentDate < OFFICIAL_START
                  ? safeShiftDate(pt.paymentDate, scheduleOffsetDays)
                  : pt.paymentDate,
            }))
          );
        } else {
          setPaymentTerms(rawTerms);
        }
      }

      if (
        Array.isArray(
          remoteData.dailyLogs
        )
      ) {
        setDailyLogs(
          remoteData.dailyLogs.map(
            (
              log: DailyLog
            ) => ({
              ...log,
              photos: (
                log.photos || []
              ).map((p) =>
                sanitizeImageUrl(p)
              ),
            })
          )
        );
      }

      if (
        Array.isArray(
          remoteData.photos
        )
      ) {
        setPhotos(
          remoteData.photos.map(
            (
              photo: PhotoItem
            ) => ({
              ...photo,
              url: sanitizeImageUrl(
                photo.url
              ),
            })
          )
        );
      }

      if (
        Array.isArray(
          remoteData.materials
        )
      ) {
        const rawMaterials: MaterialItem[] = remoteData.materials;
        if (scheduleOffsetDays > 0) {
          setMaterials(
            rawMaterials.map((m) => ({
              ...m,
              arrivalDate:
                m.arrivalDate && m.arrivalDate < OFFICIAL_START
                  ? safeShiftDate(m.arrivalDate, scheduleOffsetDays)
                  : m.arrivalDate,
              usageDate:
                m.usageDate && m.usageDate < OFFICIAL_START
                  ? safeShiftDate(m.usageDate, scheduleOffsetDays)
                  : m.usageDate,
            }))
          );
        } else {
          setMaterials(rawMaterials);
        }
      }

      if (
        Array.isArray(
          remoteData.workers
        )
      ) {
        setWorkers(
          remoteData.workers
        );
      }

      if (
        Array.isArray(
          remoteData.allocations
        )
      ) {
        const rawAllocs: WorkerAllocation[] = remoteData.allocations;
        if (scheduleOffsetDays > 0) {
          setAllocations(
            rawAllocs.map((a) => ({
              ...a,
              assignedDate:
                a.assignedDate && a.assignedDate < OFFICIAL_START
                  ? safeShiftDate(a.assignedDate, scheduleOffsetDays)
                  : a.assignedDate,
            }))
          );
        } else {
          setAllocations(rawAllocs);
        }
      }

      if (
        Array.isArray(
          remoteData.equipments
        )
      ) {
        setEquipments(
          remoteData.equipments
        );
      }

      if (
        Array.isArray(
          remoteData.auditLogs
        )
      ) {
        setAuditLogs(
          remoteData.auditLogs
        );
      }

      if (
        Array.isArray(
          remoteData.notifications
        )
      ) {
        setNotifications(
          remoteData.notifications
        );
      }

      if (
        Array.isArray(
          remoteData.calendarEvents
        )
      ) {
        const rawEvents: CalendarEvent[] = remoteData.calendarEvents;
        const earliestEvDate = rawEvents
          .map((e) => e.date)
          .filter(Boolean)
          .sort()[0];
        const evOffset =
          scheduleOffsetDays > 0
            ? scheduleOffsetDays
            : earliestEvDate && earliestEvDate < '2026-12-22'
            ? computeDaysOffset(earliestEvDate, OFFICIAL_START)
            : 0;

        if (evOffset !== 0) {
          skipNextAutoSyncRef.current = false;
          setCalendarEvents(
            rawEvents.map((ev) => ({
              ...ev,
              date: safeShiftDate(ev.date, evOffset),
              endDate: ev.endDate ? safeShiftDate(ev.endDate, evOffset) : undefined,
            }))
          );
        } else {
          setCalendarEvents(rawEvents);
        }
      }

      if (
        Array.isArray(
          remoteData.documents
        )
      ) {
        setDocuments(
          remoteData.documents
        );
      }

      if (
        Array.isArray(
          remoteData.suppliers
        )
      ) {
        setSuppliers(
          remoteData.suppliers
        );
      }

      if (
        Array.isArray(
          remoteData.purchaseOrders
        )
      ) {
        setPurchaseOrders(
          remoteData.purchaseOrders
        );
      }

      if (
        Array.isArray(
          remoteData.contractorTransactions
        )
      ) {
        setContractorTransactions(
          remoteData.contractorTransactions
        );
      }

      if (
        remoteData.userNames &&
        typeof remoteData.userNames ===
          'object'
      ) {
        setUserNameMap(
          (prev) => ({
            ...prev,
            ...remoteData.userNames,
          })
        );
      }

      if (
        remoteData.rolePins &&
        typeof remoteData.rolePins ===
          'object'
      ) {
        setRolePins(
          (prev) => ({
            ...prev,
            ...remoteData.rolePins,
          })
        );
      }

      if (
        remoteData.stakeholderProfiles &&
        typeof remoteData.stakeholderProfiles ===
          'object'
      ) {
        setStakeholderProfiles(
          (prev) => ({
            ...prev,
            ...remoteData.stakeholderProfiles,
          })
        );
      }

      if (
        Array.isArray(
          remoteData.customCategories
        )
      ) {
        setCustomCategories(
          remoteData.customCategories
        );
      }

      if (
        Array.isArray(
          remoteData.customMaterialCategories
        )
      ) {
        setCustomMaterialCategories(remoteData.customMaterialCategories);
        try {
          localStorage.setItem(
            'FORESYNDO_CUSTOM_MATERIAL_CATEGORIES',
            JSON.stringify(remoteData.customMaterialCategories)
          );
        } catch {
          // ignore
        }
      }

      if (
        remoteData.bastInspections &&
        typeof remoteData.bastInspections === 'object'
      ) {
        setBastInspections(remoteData.bastInspections);
      }

      if (
        remoteData.bastDocumentData &&
        typeof remoteData.bastDocumentData === 'object'
      ) {
        setBastDocumentData(remoteData.bastDocumentData);
      }

      if (
        remoteData.legalDocuments &&
        typeof remoteData.legalDocuments === 'object'
      ) {
        setLegalDocuments(remoteData.legalDocuments);
        try {
          localStorage.setItem(
            'FORESYNDO_LEGAL_DOCUMENTS',
            JSON.stringify(remoteData.legalDocuments)
          );
        } catch {
          // ignore
        }
      }

      if (
        remoteData.hseData &&
        typeof remoteData.hseData === 'object'
      ) {
        setHseData(remoteData.hseData);
        try {
          localStorage.setItem(
            'FORESYNDO_HSE_DATA',
            JSON.stringify(remoteData.hseData)
          );
        } catch {
          // ignore
        }
      }

      if (Array.isArray(remoteData.rfiNcrTickets)) {
        setRfiNcrTickets(remoteData.rfiNcrTickets);
        try {
          localStorage.setItem(
            'FORESYNDO_RFI_NCR_DATA',
            JSON.stringify(remoteData.rfiNcrTickets)
          );
        } catch {
          // ignore
        }
      }

      console.log('[SUPABASE -> REACT] project_info loaded into state:', remoteData.projectInfo?.name);
      console.log('[SUPABASE -> REACT] work_items loaded into state:', remoteData.workItems?.length ?? 0);
      console.log('[SUPABASE -> REACT] daily_logs loaded into state:', remoteData.dailyLogs?.length ?? 0);
      console.log('[SUPABASE -> REACT] workers loaded into state:', remoteData.workers?.length ?? 0);
      console.log('[SUPABASE -> REACT] equipments loaded into state:', remoteData.equipments?.length ?? 0);
      console.log('[SUPABASE -> REACT] material_inventory loaded into state:', remoteData.materials?.length ?? 0);
      console.log('[SUPABASE -> REACT] payment_terms loaded into state:', remoteData.paymentTerms?.length ?? 0);
      console.log('[SUPABASE -> REACT] project_documents loaded into state:', remoteData.documents?.length ?? 0);
    }, []);

  // ============================================================
  // CLOUD LOAD
  // ============================================================

  const loadCloudData =
    useCallback(
      async (
        showLoading = true
      ): Promise<boolean> => {
        const isInitialLoad =
          !cloudHydratedRef.current;

        if (
          showLoading &&
          isInitialLoad
        ) {
          setCloudStatus(
            'loading'
          );
        }

        setCloudError(null);

        try {
          /*
           * IMPORTANT:
           * Do NOT call isSupabaseConnected().
           *
           * supabase.ts is responsible for validating:
           * VITE_SUPABASE_URL
           * VITE_SUPABASE_ANON_KEY
           *
           * pullAllDataFromSupabase() must use the direct
           * Supabase client and MUST NOT fallback to
           * /api/project/snapshot or localStorage.
           */

          const remoteData =
            await pullAllDataFromSupabase(
              PROJECT_ID
            );

          if (!remoteData) {
            throw new Error(
              `Gagal memuat data proyek dari server Supabase.`
            );
          }

          /*
           * The downloaded cloud state must never be immediately
           * uploaded again by the autosave effect.
           */
          skipNextAutoSyncRef.current =
            true;

          applyRemoteData(
            remoteData
          );

          const timeStr =
            new Date().toLocaleTimeString(
              'id-ID',
              {
                hour: '2-digit',
                minute: '2-digit',
              }
            ) + ' WIB';

          setLastSupabaseSync(
            timeStr
          );

          /*
           * Small UI metadata only.
           * This is NOT project data.
           */
          try {
            localStorage.setItem(
              'FORESYNDO_LAST_SUPABASE_SYNC',
              timeStr
            );
          } catch {
            // Ignore.
          }

          cloudHydratedRef.current =
            true;

          setCloudStatus(
            'ready'
          );

          return true;
        } catch (error: any) {
          console.warn(
            'FORESYNDO Supabase load notice (recovering gracefully):',
            error?.message || error
          );

          /*
           * VERY IMPORTANT:
           *
           * If the application has already been hydrated,
           * do not destroy the current UI just because a
           * background refresh failed.
           */
          if (
            !cloudHydratedRef.current
          ) {
            setCloudStatus(
              'error'
            );
          } else {
            setCloudStatus(
              'ready'
            );
          }

          setCloudError(
            error?.message ||
              'Data gagal dimuat dari Supabase.'
          );

          return false;
        }
      },
      [applyRemoteData]
    );

  // ============================================================
  // INITIAL CLOUD HYDRATION
  // ============================================================

  useEffect(() => {
    try {
      const saved =
        localStorage.getItem(
          'FORESYNDO_LAST_SUPABASE_SYNC'
        );

      if (saved) {
        setLastSupabaseSync(
          saved
        );
      }
    } catch {
      // Ignore.
    }

    void loadCloudData(
      true
    );
  }, [loadCloudData]);

  // ============================================================
  // VISIBILITY REFRESH
  // ============================================================

  useEffect(() => {
    const handleVisibilityChange =
      () => {
        if (
          document.visibilityState !==
          'visible'
        ) {
          return;
        }

        if (
          !cloudHydratedRef.current
        ) {
          return;
        }

        /*
         * Do not overwrite an edit that is waiting to be
         * uploaded or currently being uploaded.
         */
        if (
          isSavingToCloud ||
          autoSyncTimerRef.current
        ) {
          return;
        }

        void loadCloudData(
          false
        );
      };

    document.addEventListener(
      'visibilitychange',
      handleVisibilityChange
    );

    return () => {
      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange
      );
    };
  }, [
    loadCloudData,
    isSavingToCloud,
  ]);

  // ============================================================
  // BUILD CLOUD PAYLOAD
  // ============================================================

  const buildCloudPayload =
    useCallback(() => {
      return {
        projectId:
          project.id ||
          PROJECT_ID,

        projectInfo:
          project,

        documents,

        dailyLogs,

        materials,

        workItems,

        workers,

        allocations,

        equipments,

        auditLogs,

        paymentTerms,

        photos,

        calendarEvents,

        notifications,

        /*
         * Cloud state.
         * NEVER localStorage.
         */
        customCategories,

        customMaterialCategories,

        suppliers,

        purchaseOrders,

        contractorTransactions,

        userNames:
          userNameMap,

        rolePins,

        stakeholderProfiles,

        bastInspections,

        bastDocumentData,

        legalDocuments,

        hseData,

        rfiNcrTickets,

        syncedBy: `${
          currentRole
        } - ${
          userNameMap[
            currentRole
          ] || 'User'
        }`,
      };
    }, [
      project,
      documents,
      dailyLogs,
      materials,
      workItems,
      workers,
      allocations,
      equipments,
      auditLogs,
      paymentTerms,
      photos,
      calendarEvents,
      notifications,
      customCategories,
      customMaterialCategories,
      suppliers,
      purchaseOrders,
      contractorTransactions,
      userNameMap,
      rolePins,
      stakeholderProfiles,
      bastInspections,
      bastDocumentData,
      legalDocuments,
      hseData,
      rfiNcrTickets,
      currentRole,
    ]);

  // ============================================================
  // AUTO SAVE TO SUPABASE
  // ============================================================

  useEffect(() => {
    if (
      !cloudHydratedRef.current ||
      cloudStatus !== 'ready'
    ) {
      return;
    }

    /*
     * Ignore the first render after a cloud pull.
     */
    if (
      skipNextAutoSyncRef.current
    ) {
      skipNextAutoSyncRef.current =
        false;

      return;
    }

    if (
      autoSyncTimerRef.current
    ) {
      clearTimeout(
        autoSyncTimerRef.current
      );
    }

    const saveSequence =
      ++saveSequenceRef.current;

    autoSyncTimerRef.current =
      setTimeout(
        async () => {
          if (
            !cloudHydratedRef.current ||
            cloudStatus !== 'ready'
          ) {
            return;
          }

          // Jika penyimpanan sebelumnya masih berjalan, antrekan untuk batch berikutnya
          if (isSavingRef.current) {
            pendingSyncRef.current = true;
            return;
          }

          const executeSave = async () => {
            isSavingRef.current = true;
            setIsSavingToCloud(true);

            try {
              const payload =
                buildCloudPayload();

              const result =
                await pushAllDataToSupabase(
                  payload
                );

              /*
               * Abaikan respons jika urutan penyimpanan sudah usang
               * dan tidak ada antrean pending.
               */
              if (
                saveSequence !==
                saveSequenceRef.current &&
                !pendingSyncRef.current
              ) {
                return;
              }

              if (
                !result?.success
              ) {
                throw new Error(
                  result?.message ||
                    'Gagal menyimpan data ke Supabase.'
                );
              }

              const timeStr =
                new Date().toLocaleTimeString(
                  'id-ID',
                  {
                    hour: '2-digit',
                    minute: '2-digit',
                  }
                ) + ' WIB';

              setLastSupabaseSync(
                timeStr
              );

              try {
                localStorage.setItem(
                  'FORESYNDO_LAST_SUPABASE_SYNC',
                  timeStr
                );
              } catch {
                // Ignore.
              }

              setCloudError(
                null
              );
            } catch (error: any) {
              console.warn(
                'Auto Supabase save notice:',
                error?.message || error
              );

              setCloudError(
                error?.message ||
                  'Perubahan belum berhasil disimpan ke Supabase.'
              );
            } finally {
              isSavingRef.current = false;
              setIsSavingToCloud(false);

              // Jika ada perubahan selama proses simpan berlangsung, proses segera
              if (pendingSyncRef.current) {
                pendingSyncRef.current = false;
                setTimeout(() => {
                  if (
                    cloudHydratedRef.current &&
                    cloudStatus === 'ready' &&
                    !isSavingRef.current
                  ) {
                    void executeSave();
                  }
                }, 400);
              }
            }
          };

          await executeSave();
        },
        1500
      );

    return () => {
      if (
        autoSyncTimerRef.current
      ) {
        clearTimeout(
          autoSyncTimerRef.current
        );

        autoSyncTimerRef.current =
          null;
      }
    };
  }, [
    project,
    workItems,
    paymentTerms,
    dailyLogs,
    photos,
    materials,
    workers,
    allocations,
    equipments,
    auditLogs,
    notifications,
    calendarEvents,
    documents,
    customCategories,
    customMaterialCategories,
    suppliers,
    purchaseOrders,
    contractorTransactions,
    userNameMap,
    rolePins,
    stakeholderProfiles,
    bastInspections,
    bastDocumentData,
    legalDocuments,
    hseData,
    rfiNcrTickets,
    cloudStatus,
    buildCloudPayload,
  ]);

  // ============================================================
  // SYNC MONITOR
  //
  // The monitor is retained for the existing UI.
  // Cloud data remains authoritative.
  // ============================================================

  const handleReloadFromSnapshot =
    useCallback(
      (_snapshot: any) => {
        /*
         * Do NOT apply localStorage snapshot data.
         *
         * Always reload the authoritative state from Supabase.
         */
        void loadCloudData(
          false
        );
      },
      [loadCloudData]
    );

  const {
    isOutOfSync,
    syncStatus,
    sessionVersion,
    isChecking,
    lastSyncCheckedAt,
    syncWithPrimaryState,
    dismissOutOfSync,
    checkStatus,
    markLocalEdit,
  } = useSyncMonitor({
    onSyncReload:
      handleReloadFromSnapshot,
  });

  // Prevent unused-variable TypeScript errors if the current
  // hook exposes these values but the existing UI doesn't need them.
  void isOutOfSync;
  void sessionVersion;

  // ============================================================
  // AUDIT LOG
  // ============================================================

  const addAuditLog = (
    action: string,
    details: string
  ) => {
    const actorName =
      userNameMap[
        currentRole
      ] ||
      (
        currentRole ===
        'Direktur'
          ? 'HASANUDIN'
          : currentRole ===
            'Site Manager'
          ? 'EKO YULIANTO'
          : currentRole ===
            'Konsultan'
          ? 'SAEPUL ANWAR'
          : currentRole ===
            'Kontraktor'
          ? 'EKO YULIANTO'
          : currentRole ===
            'Owner'
          ? 'HASANUDIN'
          : 'Tamu Pengawas'
      );

    const newLog:
      AuditLog = {
      id: `AUD-${Date.now()}`,
      timestamp:
        new Date().toLocaleString(
          'id-ID'
        ),
      userName:
        actorName,
      userRole:
        currentRole,
      action,
      details,
    };

    setAuditLogs(
      (prev) => [
        newLog,
        ...prev,
      ]
    );

    /*
     * IMPORTANT:
     *
     * We no longer call recordPrimaryStateUpdate().
     * That old function could write project state to
     * localStorage and create a second source of truth.
     *
     * markLocalEdit() is retained only for the existing
     * sync-monitor UI.
     */
    try {
      markLocalEdit(
        Date.now()
      );
    } catch {
      // Sync monitor must never break the application.
    }
  };

  // ============================================================
  // AUTH HANDLERS
  // ============================================================

  const handleLogin = (
    role: StakeholderRoleKey,
    userName: string
  ) => {
    const newSession:
      AuthSession = {
      isAuthenticated:
        true,
      role,
      userName,
      loginTime:
        new Date().toISOString(),
    };

    setAuthSession(
      newSession
    );

    setCurrentRole(
      role as UserRole
    );

    try {
      localStorage.setItem(
        'FORESYNDO_AUTH_SESSION',
        JSON.stringify(
          newSession
        )
      );

      sessionStorage.setItem(
        'FORESYNDO_SESSION_ACTIVE',
        'true'
      );
    } catch {
      // Session only.
    }

    addAuditLog(
      'Login Berhasil',
      `Pengguna ${userName} masuk dengan peran ${role}`
    );

    const rolePerms =
      stakeholderProfiles[
        role
      ]?.permissions;

    if (
      rolePerms &&
      !rolePerms.allowedTabs.includes(
        activeTab
      )
    ) {
      setActiveTab(
        'dashboard'
      );
    }

    // Refresh data dari Supabase saat login
    void loadCloudData(false);
  };

  const handleLogout =
    () => {
      const loggedOutSession:
        AuthSession = {
        isAuthenticated:
          false,
        role:
          'Kontraktor',
        userName: '',
        loginTime: '',
      };

      setAuthSession(
        loggedOutSession
      );

      try {
        localStorage.removeItem(
          'FORESYNDO_AUTH_SESSION'
        );

        sessionStorage.removeItem(
          'FORESYNDO_SESSION_ACTIVE'
        );
      } catch {
        // Ignore.
      }

      addAuditLog(
        'Logout Sistem',
        `Sesi pengguna (${currentRole}) telah keluar.`
      );
    };

  const handleRoleChange =
    (newRole: UserRole) => {
      if (
        (
          currentRole ===
            'Kontraktor' ||
          currentRole ===
            'Site Manager'
        ) &&
        (
          newRole === 'Owner' ||
          newRole ===
            'Konsultan' ||
          newRole ===
            'Direktur'
        )
      ) {
        return;
      }

      setCurrentRole(
        newRole
      );

      const mappedKey:
        StakeholderRoleKey =
        newRole === 'Owner' ||
        newRole ===
          'Direktur'
          ? 'Owner'
          : newRole ===
            'Konsultan'
          ? 'Konsultan'
          : newRole ===
                'Kontraktor' ||
              newRole ===
                'Site Manager'
          ? 'Kontraktor'
          : 'Viewer';

      const uName =
        stakeholderProfiles[
          mappedKey
        ]?.personName ||
        userNameMap[
          newRole
        ];

      const updatedSession:
        AuthSession = {
        isAuthenticated:
          true,
        role:
          mappedKey,
        userName:
          uName,
        loginTime:
          new Date().toISOString(),
      };

      setAuthSession(
        updatedSession
      );

      try {
        localStorage.setItem(
          'FORESYNDO_AUTH_SESSION',
          JSON.stringify(
            updatedSession
          )
        );
      } catch {
        // Ignore.
      }

      addAuditLog(
        'Ganti Peran',
        `Beralih ke peran ${newRole}`
      );
    };

  // ============================================================
  // PROJECT HANDLERS
  // ============================================================

  const handleUpdateProjectStatus =
    (
      status: ProjectInfo['status']
    ) => {
      setProject(
        (prev) => ({
          ...prev,
          status,
        })
      );
    };

  // ============================================================
  // WORK ITEM HANDLERS
  // ============================================================

  const handleUpdateWorkItem =
    (updated: WorkItem) => {
      setWorkItems(
        (prev) =>
          prev.map(
            (item) =>
              item.id ===
              updated.id
                ? updated
                : item
          )
      );

      addAuditLog(
        'Update Progress Time Schedule',
        `Memperbarui ${updated.name} (Progress: ${updated.realizedProgressPercent}%, Status: ${updated.status})`
      );
    };

  const handleAddWorkItem =
    (
      newItemData: Omit<
        WorkItem,
        'id'
      >
    ) => {
      const newItem:
        WorkItem = {
        ...newItemData,
        id: `WI-${Date.now()}`,
      };

      setWorkItems(
        (prev) => [
          ...prev,
          newItem,
        ]
      );

      addAuditLog(
        'Tambah Pekerjaan',
        `Menambahkan item pekerjaan baru: ${newItem.name} (Bobot: ${newItem.bobotPercent}%)`
      );
    };

  const handleDeleteWorkItem =
    (id: string) => {
      const item =
        workItems.find(
          (w) => w.id === id
        );

      setWorkItems(
        (prev) =>
          prev.filter(
            (w) => w.id !== id
          )
      );

      // Hapus langsung dari Supabase
      void deleteWorkItemFromSupabase(id);

      if (item) {
        addAuditLog(
          'Hapus Pekerjaan',
          `Menghapus item pekerjaan: ${item.name}`
        );
      }
    };

  const handleReorderWorkItems =
    (
      reorderedItems: WorkItem[]
    ) => {
      setWorkItems(
        reorderedItems
      );

      addAuditLog(
        'Re-order Time Schedule',
        'Mengubah urutan sekuensi tahapan pekerjaan (Drag & Drop / Re-sequence)'
      );
    };

  const handleApplyStartDateSync = (syncResult: {
    offsetDays: number;
    updatedProject: ProjectInfo;
    updatedWorkItems: WorkItem[];
    updatedCalendarEvents: CalendarEvent[];
    updatedPaymentTerms: PaymentTerm[];
    updatedMaterials: MaterialItem[];
    updatedAllocations: WorkerAllocation[];
    updatedDailyLogs: DailyLog[];
    summary: any;
  }) => {
    setProject(syncResult.updatedProject);
    setWorkItems(syncResult.updatedWorkItems);
    setCalendarEvents(syncResult.updatedCalendarEvents);
    setPaymentTerms(syncResult.updatedPaymentTerms);
    setMaterials(syncResult.updatedMaterials);
    setAllocations(syncResult.updatedAllocations);
    if (syncResult.updatedDailyLogs && syncResult.updatedDailyLogs.length > 0) {
      setDailyLogs(syncResult.updatedDailyLogs);
    }

    const sign = syncResult.offsetDays > 0 ? '+' : '';
    addAuditLog(
      'Sinkronisasi Jadwal Tanggal Mulai Proyek',
      `Tanggal mulai disesuaikan dari ${syncResult.summary.oldStartDate} menjadi ${syncResult.summary.newStartDate} (${sign}${syncResult.offsetDays} hari). Target selesai baru: ${syncResult.summary.newTargetEndDate}. Sebanyak ${syncResult.summary.workItemsShifted} item pekerjaan, ${syncResult.summary.eventsShifted} agenda kalender, dan ${syncResult.summary.paymentTermsShifted} termin pembayaran berhasil disinkronkan.`
    );
  };

  const handleApplyProgress25Percent =
    () => {
      setWorkItems(
        (prev) =>
          prev.map(
            (item) => {
              if (
                item.id ===
                  'WI-01' ||
                item.no === 1
              ) {
                return {
                  ...item,
                  realizedProgressPercent:
                    100,
                  volumeRealized:
                    item.volumeTarget,
                  status:
                    'Selesai',
                  updatedAt:
                    new Date()
                      .toISOString()
                      .split(
                        'T'
                      )[0],
                };
              }

              if (
                item.id ===
                  'WI-02' ||
                item.no === 2
              ) {
                return {
                  ...item,
                  realizedProgressPercent:
                    100,
                  volumeRealized:
                    item.volumeTarget,
                  status:
                    'Selesai',
                  updatedAt:
                    new Date()
                      .toISOString()
                      .split(
                        'T'
                      )[0],
                };
              }

              if (
                item.id ===
                  'WI-03' ||
                item.no === 3
              ) {
                return {
                  ...item,
                  realizedProgressPercent:
                    83.45,
                  volumeRealized:
                    Math.round(
                      item.volumeTarget *
                        0.8345
                    ),
                  status:
                    'Dalam Proses',
                  updatedAt:
                    new Date()
                      .toISOString()
                      .split(
                        'T'
                      )[0],
                };
              }

              return item;
            }
          )
      );

      setProject(
        (prev) => ({
          ...prev,
          status:
            'Dalam Pengerjaan',
        })
      );

      addAuditLog(
        'Audit RAB & Penerapan Progress 25%',
        'Capaian fisik proyek disesuaikan ke target milestone 25.0% (Termin 1 - Rp 5.595.127.842) berdasarkan Audit RAB Resmi.'
      );
    };

  // ============================================================
  // PAYMENT HANDLERS
  // ============================================================

  const handleUpdateTermStatus =
    (
      termNumber: number,
      status: PaymentTerm['status'],
      paymentDate?: string,
      proofUrl?: string,
      approvedBy?: string,
      paymentType?: PaymentTerm['paymentType']
    ) => {
      const targetTerm = paymentTerms.find((t) => t.termNumber === termNumber);
      const effectiveDate =
        paymentDate ||
        targetTerm?.paymentDate ||
        new Date().toISOString().split('T')[0];

      setPaymentTerms(
        (prev) =>
          prev.map(
            (t) =>
              t.termNumber ===
              termNumber
                ? {
                    ...t,
                    status,
                    paymentType:
                      paymentType ||
                      t.paymentType,
                    paymentDate:
                      status === 'Dibayar'
                        ? effectiveDate
                        : paymentDate || t.paymentDate,
                    proofUrl:
                      proofUrl ||
                      t.proofUrl,
                    approvedBy:
                      approvedBy ||
                      t.approvedBy,
                  }
                : t
          )
      );

      // Auto-record Pemasukan in Contractor Cashflow when Termin is marked Dibayar
      if (status === 'Dibayar' && targetTerm) {
        const netAmount = Number(
          targetTerm.netPayableValue || targetTerm.grossValue || 0
        );
        const termTag = `[TERMIN-${termNumber}]`;
        const termRegex = new RegExp(`\\bTermin\\s+${termNumber}\\b`, 'i');
        const alreadyRecorded = contractorTransactions.some(
          (t) =>
            t.type === 'Pemasukan' &&
            t.category === 'Penerimaan Termin Owner' &&
            (t.notes?.includes(termTag) ||
              (targetTerm.invoiceNumber && t.receiptRef === targetTerm.invoiceNumber) ||
              termRegex.test(t.description))
        );

        if (!alreadyRecorded && netAmount > 0) {
          const trxNumber = getNextTransactionNumber(
            contractorTransactions,
            effectiveDate
          );
          const newTrx: ContractorTransaction = {
            id: `TRX-${Date.now().toString().slice(-6)}`,
            transactionNumber: trxNumber,
            date: effectiveDate,
            type: 'Pemasukan',
            category: 'Penerimaan Termin Owner',
            description: `Pencairan Termin ${termNumber}: ${targetTerm.title}`,
            amount: netAmount,
            paymentMethod: 'Transfer Bank',
            recipientOrPayer: project.owner || 'PT. FORESYNDO GLOBAL INDONESIA',
            receiptRef:
              targetTerm.invoiceNumber ||
              targetTerm.bapReference ||
              `BAP-TERMIN-${termNumber}`,
            approvedBy:
              approvedBy ||
              targetTerm.approvedBy ||
              project.director ||
              'HASANUDIN',
            status: 'Terverifikasi',
            notes: `Dicatat otomatis dari pencairan Termin ${termNumber} (${targetTerm.termValuePercent}%) ${termTag}.`,
          };
          lastLocalProcurementMutationRef.current = Date.now();
          setContractorTransactions((prev) => [newTrx, ...prev]);
          void upsertContractorTransactionToSupabase(
            newTrx,
            project.id || PROJECT_ID
          ).then((res) => {
            if (res.success) {
              showToast(
                `Pemasukan arus kas ${trxNumber} otomatis tercatat dari pencairan Termin ${termNumber}.`,
                'success'
              );
            } else if (res.errorCode && res.errorCode !== 'PGRST205') {
              showToast(
                `Gagal menyinkronkan arus kas Termin ${termNumber}: ${res.errorMessage}`,
                'warning'
              );
            }
          });
        }
      }

      addAuditLog(
        `Status Termin ${termNumber}: ${status}`,
        `Pencairan Termin ${termNumber}${paymentType ? ` [${paymentType}]` : ''} diperbarui menjadi ${status}${
          approvedBy
            ? ` (Approved: ${approvedBy})`
            : ''
        }`
      );
    };

  const handleUpdateTermDetails = (
    termNumber: number,
    details: {
      invoiceNumber?: string;
      dueDate?: string;
      notes?: string;
      bapReference?: string;
    }
  ) => {
    setPaymentTerms((prev) =>
      prev.map((t) =>
        t.termNumber === termNumber
          ? {
              ...t,
              invoiceNumber: details.invoiceNumber,
              dueDate: details.dueDate,
              notes: details.notes,
              bapReference: details.bapReference,
            }
          : t
      )
    );
    addAuditLog(
      `Edit Detail Termin ${termNumber}`,
      `Memperbarui invoice (${details.invoiceNumber || '-'}), jatuh tempo (${details.dueDate || '-'}), atau catatan pada Termin ${termNumber}.`
    );
    showToast(`Detail Termin ${termNumber} berhasil diperbarui.`, 'success');
  };

  // Auto-notify when physical progress reaches a Termin target milestone
  const notifiedTerminRef = useRef<Set<number>>(new Set());
  useEffect(() => {
    if (!cloudHydratedRef.current) return;
    if (!workItems.length || !paymentTerms.length) return;
    const progressPct = calculatePhysicalProgress(workItems);
    const newlyEligible = paymentTerms.filter((term) => {
      if (term.status !== 'Belum Dibayar') return false;
      const isDP =
        term.paymentType === 'DP' ||
        term.title.toLowerCase().includes('down payment') ||
        term.title.toLowerCase().includes('(dp');
      if (isDP || term.targetProgressPercent <= 0) return false;
      if (progressPct < term.targetProgressPercent) return false;
      if (notifiedTerminRef.current.has(term.termNumber)) return false;
      const tag = `[AUTO-TERMIN-${term.termNumber}]`;
      const existsInNotif = notifications.some(
        (n) => n.message.includes(tag) || n.title.includes(`Termin ${term.termNumber} Siap`)
      );
      return !existsInNotif;
    });

    if (newlyEligible.length === 0) return;
    newlyEligible.forEach((t) => notifiedTerminRef.current.add(t.termNumber));
    const nowStr = new Date().toLocaleString('id-ID');
    const createdNotifs: NotificationItem[] = newlyEligible.map((term) => ({
      id: `NOTIF-TERM-${term.termNumber}-${Date.now()}`,
      timestamp: nowStr,
      type: 'reminder',
      title: `Termin ${term.termNumber} Siap Ditagih`,
      message: `Progres fisik telah mencapai ${progressPct}% (target syarat: ${term.targetProgressPercent}%). "${term.title}" siap diajukan / diverifikasi MK. [AUTO-TERMIN-${term.termNumber}]`,
      isRead: false,
      category: 'progress',
    }));
    setNotifications((prev) => [...createdNotifs, ...prev]);
    if (newlyEligible.length === 1) {
      showToast(
        `Termin ${newlyEligible[0].termNumber} (${newlyEligible[0].title}) telah memenuhi syarat progres ${progressPct}% dan siap diajukan!`,
        'info'
      );
    }
  }, [workItems, paymentTerms, notifications]);

  const handleSwitchPaymentScheme = (newTerms: PaymentTerm[], schemeLabel: string) => {
    setPaymentTerms(newTerms);
    addAuditLog(
      `Ubah Skema Pembayaran Termin`,
      `Skema termin diubah ke "${schemeLabel}" (${newTerms.length} tahap) sesuai Draft Kontrak 001/SPK-KONS/FGI-BKS/XII/2026.`
    );
  };

  // ============================================================
  // DAILY LOG
  // ============================================================

  const handleAddDailyLog =
    (
      logData: Omit<
        DailyLog,
        'id'
      >
    ) => {
      const newLog:
        DailyLog = {
        ...logData,
        id: `LOG-${Date.now()}`,
      };

      setDailyLogs(
        (prev) => [
          newLog,
          ...prev,
        ]
      );

      if (
        logData.photos &&
        logData.photos.length >
          0
      ) {
        const newPhotoItems:
          PhotoItem[] =
          logData.photos.map(
            (url, idx) => ({
              id: `PHT-${Date.now()}-${idx}`,
              date:
                logData.date,
              category:
                'Progress Hari Ini',
              title: `Dokumentasi Laporan Harian ${logData.date}${
                logData.photos
                  .length > 1
                  ? ` (Foto #${
                      idx + 1
                    })`
                  : ''
              }`,
              url,
              uploadedBy:
                currentRole,
              notes:
                logData.activitySummary,
              dailyLogId:
                newLog.id,
            })
          );

        setPhotos(
          (prev) => [
            ...newPhotoItems,
            ...prev,
          ]
        );

        newPhotoItems.forEach((item) => {
          void upsertPhotoToSupabase(item, project.id || PROJECT_ID);
        });
      }

      addAuditLog(
        'Input Laporan Harian',
        `Pencatatan kegiatan harian tanggal ${logData.date} (${logData.workerCount} pekerja)`
      );
    };

  // ============================================================
  // PHOTO
  // ============================================================

  const handleAddPhoto =
    (
      photoData: Omit<
        PhotoItem,
        'id'
      >
    ) => {
      const newPht:
        PhotoItem = {
        ...photoData,
        id: `PHT-${Date.now()}`,
      };

      setPhotos(
        (prev) => [
          newPht,
          ...prev,
        ]
      );

      void upsertPhotoToSupabase(newPht, project.id || PROJECT_ID);

      addAuditLog(
        'Upload Dokumentasi Foto',
        `Mengunggah foto kategori ${photoData.category}: ${photoData.title}`
      );
    };

  const handleUpdateDailyLog = (updatedLog: DailyLog) => {
    setDailyLogs((prev) =>
      prev.map((l) => (l.id === updatedLog.id ? updatedLog : l))
    );
    void upsertDailyLogToSupabase(updatedLog);
    addAuditLog(
      'Edit Laporan Harian',
      `Memperbarui laporan harian tanggal ${updatedLog.date} (${updatedLog.workerCount} pekerja)`
    );
  };

  const handleDeleteDailyLog = (id: string) => {
    const target = dailyLogs.find((l) => l.id === id);
    setDailyLogs((prev) => prev.filter((l) => l.id !== id));
    void deleteDailyLogFromSupabase(id);
    addAuditLog(
      'Hapus Laporan Harian',
      `Menghapus laporan harian ${target ? `tanggal ${target.date}` : id}`
    );
  };

  const handleUpdatePhoto = (updatedPhoto: PhotoItem) => {
    setPhotos((prev) =>
      prev.map((p) => (p.id === updatedPhoto.id ? updatedPhoto : p))
    );
    void upsertPhotoToSupabase(updatedPhoto, project.id || PROJECT_ID);
    addAuditLog(
      'Edit Dokumentasi Foto',
      `Memperbarui foto kategori ${updatedPhoto.category}: ${updatedPhoto.title}`
    );
  };

  const handleDeletePhoto = (id: string) => {
    const target = photos.find((p) => p.id === id);
    setPhotos((prev) => prev.filter((p) => p.id !== id));
    void deletePhotoFromSupabase(id, {
      url: target?.url,
      storageBucket: target?.storageBucket,
      storagePath: target?.storagePath,
    });
    addAuditLog(
      'Hapus Dokumentasi Foto',
      `Menghapus foto ${target ? `"${target.title}"` : id}`
    );
  };

  // ============================================================
  // MATERIAL
  // ============================================================

  const handleAddMaterial =
    (
      matData: Omit<
        MaterialItem,
        'id'
      >
    ) => {
      const newMat:
        MaterialItem = {
        ...matData,
        id: `MAT-${Date.now()}`,
      };

      setMaterials(
        (prev) => [
          ...prev,
          newMat,
        ]
      );

      addAuditLog(
        'Tambah Stok Material',
        `Menambahkan material baru: ${matData.name} dari ${matData.supplier}`
      );
    };

  const handleUpdateMaterial =
    (
      updatedMat: MaterialItem
    ) => {
      setMaterials(
        (prev) =>
          prev.map(
            (m) =>
              m.id ===
              updatedMat.id
                ? updatedMat
                : m
          )
      );

      addAuditLog(
        'Update Stok Material',
        `Memperbarui data/stok material ${updatedMat.name} (Sisa: ${updatedMat.stockRemaining} ${updatedMat.unit})`
      );
    };

  const handleDeleteMaterial = async (id: string) => {
    const target = materials.find((m) => m.id === id);
    if (!target) return;
    const ok = await confirmAction(
      `Hapus material "${target.name}" (${target.id}) dari inventaris proyek?`,
      {
        title: 'Hapus Material',
        confirmLabel: 'Ya, Hapus',
        danger: true,
      }
    );
    if (!ok) return;
    setMaterials((prev) => prev.filter((m) => m.id !== id));
    addAuditLog(
      'Hapus Material',
      `Menghapus material "${target.name}" (${target.id}) dari inventaris gudang.`
    );
    showToast(`Material "${target.name}" berhasil dihapus.`, 'success');
  };

  const handleCreatePOFromLowStock = (
    material: MaterialItem,
    suggestedQuantity?: number
  ) => {
    const qty = Math.max(
      1,
      Math.ceil(
        suggestedQuantity ||
          Math.max(
            (material.minAlertStock || 20) * 2 - Number(material.stockRemaining || 0),
            material.minAlertStock || 10
          )
      )
    );
    const today = new Date().toISOString().split('T')[0];
    const yearMonth = today.slice(0, 7).replace('-', '/');
    const existingNums = purchaseOrders
      .map((p) => {
        const m = String(p.poNumber || '').match(/(\d+)$/);
        return m ? parseInt(m[1], 10) : 0;
      })
      .filter((n) => !Number.isNaN(n));
    const nextSeq = String((existingNums.length ? Math.max(...existingNums) : 0) + 1).padStart(3, '0');
    const poNumber = `PO-BKS/${yearMonth}-${nextSeq}`;

    const matSupplierNorm = String(material.supplier || '').toLowerCase().trim();
    const matchedSupplier =
      suppliers.find((s) => s.name.toLowerCase().includes(matSupplierNorm) || matSupplierNorm.includes(s.name.toLowerCase())) ||
      suppliers[0];

    const newPO: SupplierPurchaseOrder = {
      id: `PO-${Date.now().toString().slice(-6)}`,
      poNumber,
      supplierId: matchedSupplier?.id || 'SUP-AUTO',
      supplierName: matchedSupplier?.name || material.supplier || 'Supplier Utama',
      date: today,
      deliveryDate: new Date(Date.now() + (material.leadTimeDays || 3) * 86400000)
        .toISOString()
        .split('T')[0],
      materialItem: material.name,
      quantity: qty,
      unit: material.unit,
      unitPrice: Number(material.pricePerUnit || 0),
      totalAmount: qty * Number(material.pricePerUnit || 0),
      paymentStatus: 'Belum Lunas',
      deliveryStatus: 'Draft',
      notes: `Draft PO otomatis dibuat dari Reorder Alert "${material.name}" (Sisa stok: ${material.stockRemaining} ${material.unit}, Min Alert: ${material.minAlertStock} ${material.unit}).`,
      signedBy: userNameMap[currentRole] || project.siteManager || 'EKO YULIANTO',
    };

    handleAddPurchaseOrder(newPO);
    addAuditLog(
      'Draft PO Otomatis Stok Menipis',
      `Membuat Draft PO ${poNumber} untuk "${material.name}" sebanyak ${qty} ${material.unit} (Supplier: ${newPO.supplierName}).`
    );
    showToast(
      `Draft PO ${poNumber} berhasil dibuat untuk "${material.name}" (${qty} ${material.unit}).`,
      'success'
    );
    setActiveTab('suppliers');
  };

  // ============================================================
  // WORKERS
  // ============================================================

  const handleAddWorker =
    (
      workerData: Omit<
        WorkerItem,
        'id'
      >
    ) => {
      const newWrk:
        WorkerItem = {
        ...workerData,
        id: `WRK-${Date.now()}`,
      };

      setWorkers(
        (prev) => [
          ...prev,
          newWrk,
        ]
      );

      addAuditLog(
        'Tambah Tenaga Kerja',
        `Menambahkan pekerja baru: ${workerData.name} (${workerData.role})`
      );
    };

  const handleUpdateWorker = (updatedWorker: WorkerItem) => {
    setWorkers((prev) =>
      prev.map((w) => (w.id === updatedWorker.id ? updatedWorker : w))
    );
    // Sync worker name/role in existing allocations
    setAllocations((prev) =>
      prev.map((a) =>
        a.workerId === updatedWorker.id
          ? {
              ...a,
              workerName: updatedWorker.name,
              workerRole: updatedWorker.role,
            }
          : a
      )
    );
    addAuditLog(
      'Edit Tenaga Kerja',
      `Memperbarui data pekerja: ${updatedWorker.name} (${updatedWorker.role}, Status: ${updatedWorker.status})`
    );
    showToast(`Data pekerja "${updatedWorker.name}" berhasil diperbarui.`, 'success');
  };

  const handleDeleteWorker = async (id: string) => {
    const target = workers.find((w) => w.id === id);
    if (!target) return;
    const relatedAllocs = allocations.filter((a) => a.workerId === id).length;
    const ok = await confirmAction(
      `Hapus pekerja "${target.name}" (${target.role})?${
        relatedAllocs > 0
          ? ` ${relatedAllocs} penugasan terkait juga akan dihapus.`
          : ''
      }`,
      {
        title: 'Hapus Pekerja',
        confirmLabel: 'Ya, Hapus',
        danger: true,
      }
    );
    if (!ok) return;
    setWorkers((prev) => prev.filter((w) => w.id !== id));
    if (relatedAllocs > 0) {
      setAllocations((prev) => prev.filter((a) => a.workerId !== id));
    }
    addAuditLog(
      'Hapus Tenaga Kerja',
      `Menghapus pekerja "${target.name}" (${target.id}) beserta ${relatedAllocs} alokasi terkait.`
    );
    showToast(`Pekerja "${target.name}" berhasil dihapus.`, 'success');
  };

  const handleAddAllocation =
    (
      allocData: Omit<
        WorkerAllocation,
        'id'
      >
    ) => {
      const newAlloc:
        WorkerAllocation = {
        ...allocData,
        id: `ALLOC-${Date.now()}`,
      };

      setAllocations(
        (prev) => [
          newAlloc,
          ...prev,
        ]
      );

      addAuditLog(
        'Alokasi Pekerja Baru',
        `Mengalokasikan ${allocData.workerName} ke ${allocData.workItemName}`
      );
    };

  const handleUpdateAllocation =
    (
      updated: WorkerAllocation
    ) => {
      setAllocations(
        (prev) =>
          prev.map(
            (a) =>
              a.id === updated.id
                ? updated
                : a
          )
      );

      addAuditLog(
        'Update Alokasi Pekerja',
        `Memperbarui output/status alokasi ${updated.workerName}`
      );
    };

  const handleDeleteAllocation =
    (id: string) => {
      const target =
        allocations.find(
          (a) => a.id === id
        );

      setAllocations(
        (prev) =>
          prev.filter(
            (a) => a.id !== id
          )
      );

      if (target) {
        addAuditLog(
          'Hapus Alokasi Pekerja',
          `Menghapus alokasi ${target.workerName} dari ${target.workItemName}`
        );
      }
    };

  // ============================================================
  // EQUIPMENT
  // ============================================================

  const handleAddEquipment =
    (
      eqData: Omit<
        EquipmentItem,
        'id'
      >
    ) => {
      const newEq:
        EquipmentItem = {
        ...eqData,
        id: `EQP-${Date.now()}`,
      };

      setEquipments(
        (prev) => [
          ...prev,
          newEq,
        ]
      );

      addAuditLog(
        'Tambah Unit Alat',
        `Menambahkan alat berat baru: ${eqData.name}`
      );
    };

  const handleUpdateEquipment = (updatedEq: EquipmentItem) => {
    setEquipments((prev) =>
      prev.map((eq) => (eq.id === updatedEq.id ? updatedEq : eq))
    );
    addAuditLog(
      'Edit Unit Alat',
      `Memperbarui data alat berat "${updatedEq.name}" (Kondisi: ${updatedEq.condition}, HM: ${updatedEq.workHoursHM})`
    );
    showToast(`Data alat "${updatedEq.name}" berhasil diperbarui.`, 'success');
  };

  const handleDeleteEquipment = async (id: string) => {
    const target = equipments.find((eq) => eq.id === id);
    if (!target) return;
    const ok = await confirmAction(
      `Hapus unit alat berat "${target.name}" dari daftar peralatan proyek?`,
      {
        title: 'Hapus Alat Berat',
        confirmLabel: 'Ya, Hapus',
        danger: true,
      }
    );
    if (!ok) return;
    setEquipments((prev) => prev.filter((eq) => eq.id !== id));
    addAuditLog(
      'Hapus Unit Alat',
      `Menghapus alat berat "${target.name}" (${target.id}) dari daftar peralatan.`
    );
    showToast(`Unit alat "${target.name}" berhasil dihapus.`, 'success');
  };

  // ============================================================
  // CALENDAR
  // ============================================================

  const handleAddCalendarEvent =
    (
      eData: Omit<
        CalendarEvent,
        'id'
      >
    ) => {
      const newEvt:
        CalendarEvent = {
        ...eData,
        id: `CAL-${Date.now()}`,
        isCustom: true,
      };

      setCalendarEvents(
        (prev) => [
          newEvt,
          ...prev,
        ]
      );

      addAuditLog(
        'Tambah Event Kalender',
        `Menambahkan event baru: ${eData.title} (${eData.date})`
      );
    };

  const handleDeleteCalendarEvent =
    (id: string) => {
      const target =
        calendarEvents.find(
          (e) => e.id === id
        );

      setCalendarEvents(
        (prev) =>
          prev.filter(
            (e) => e.id !== id
          )
      );

      if (target) {
        addAuditLog(
          'Hapus Event Kalender',
          `Menghapus event: ${target.title}`
        );
      }
    };

  const handleUpdateCalendarEvent =
    (
      updated: CalendarEvent
    ) => {
      setCalendarEvents(
        (prev) =>
          prev.map(
            (e) =>
              e.id === updated.id
                ? updated
                : e
          )
      );

      addAuditLog(
        'Update Event Kalender',
        `Memperbarui event: ${updated.title}`
      );
    };

  // ============================================================
  // NOTIFICATIONS
  // ============================================================

  const handleMarkAllNotificationsRead =
    () => {
      setNotifications(
        (prev) =>
          prev.map(
            (n) => ({
              ...n,
              isRead: true,
            })
          )
      );
    };

  const handleMarkNotificationItemRead =
    (id: string) => {
      setNotifications(
        (prev) =>
          prev.map(
            (n) =>
              n.id === id
                ? {
                    ...n,
                    isRead: true,
                  }
                : n
          )
      );
    };

  const handleAddNotification =
    (
      newNotif: Omit<
        NotificationItem,
        'id' |
          'timestamp' |
          'isRead'
      >
    ) => {
      const item:
        NotificationItem = {
        ...newNotif,
        id: `NOTIF-${Date.now()}`,
        timestamp:
          new Date().toLocaleString(
            'id-ID',
            {
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            }
          ),
        isRead: false,
      };

      setNotifications(
        (prev) => [
          item,
          ...prev,
        ]
      );
    };

  // ============================================================
  // AUTOMATED PO DELIVERY OVERDUE NOTIFICATION SYSTEM
  // ============================================================

  useEffect(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    purchaseOrders.forEach((po) => {
      if (
        po.deliveryDate &&
        po.deliveryStatus !== 'Diterima Lengkap' &&
        po.deliveryStatus !== 'Selesai'
      ) {
        const dDate = new Date(po.deliveryDate);
        dDate.setHours(0, 0, 0, 0);
        const diffTime = today.getTime() - dDate.getTime();
        const daysOverdue = Math.floor(diffTime / (1000 * 60 * 60 * 24));

        if (daysOverdue > 0) {
          const sessionKey = `fgi_po_overdue_notif_${po.id}_${po.deliveryDate}`;
          const alreadyNotified = sessionStorage.getItem(sessionKey);

          if (!alreadyNotified) {
            sessionStorage.setItem(sessionKey, 'true');
            handleAddNotification({
              title: `🚨 PO Terlambat: ${po.poNumber} (${po.supplierName})`,
              message: `Material "${po.materialItem}" (Volume: ${po.quantity.toLocaleString('id-ID')} ${po.unit}) belum dikirim supplier setelah melewati batas waktu estimasi kedatangan ${po.deliveryDate} (Terlambat ${daysOverdue} hari). Segera tindak lanjuti!`,
              type: 'alert',
              category: 'schedule',
            });
          }
        }
      }
    });
  }, [purchaseOrders]);

  // ============================================================
  // DOCUMENTS
  // ============================================================

  const handleAddDocument =
    (
      newDoc: ProjectDocument
    ) => {
      setDocuments(
        (prev) => [
          newDoc,
          ...prev,
        ]
      );

      void upsertDocumentToSupabase(newDoc, project.id || PROJECT_ID);
      void syncDocumentSignaturesToSupabase(newDoc, project.id || PROJECT_ID);
      void recordDocumentRevisionToSupabase(
        newDoc,
        `Dokumen diterbitkan (${newDoc.version})`,
        newDoc.uploadedBy,
        newDoc.uploadedByRole,
        project.id || PROJECT_ID
      );

      const isMK =
        newDoc.uploadedByRole ===
        'Konsultan';

      const isOwner =
        newDoc.uploadedByRole ===
          'Owner' ||
        newDoc.uploadedByRole ===
          'Direktur';

      let notifTitle =
        '📄 Dokumen Baru Diunggah';

      let notifType:
        NotificationItem['type'] =
        'info';

      if (isMK) {
        notifTitle =
          '📄 Dokumen Baru dari Konsultan MK';
        notifType =
          'reminder';
      } else if (isOwner) {
        notifTitle =
          '📄 Dokumen Baru dari Owner Proyek';
        notifType =
          'reminder';
      }

      handleAddNotification({
        title:
          notifTitle,
        message: `Dokumen "${newDoc.documentNumber}: ${newDoc.title}" (${newDoc.version}) diterbitkan oleh ${newDoc.uploadedBy} [${newDoc.uploadedByRole}].`,
        type:
          notifType,
        category:
          'document',
        documentId:
          newDoc.id,
        uploaderRole:
          newDoc.uploadedByRole,
        uploaderName:
          newDoc.uploadedBy,
      });
    };

  const handleSimulateMKDocument =
    () => {
      const timestamp =
        Date.now()
          .toString()
          .slice(-4);

      const mockMKDoc:
        ProjectDocument = {
        id: `DOC-MK-${Date.now()}`,
        title:
          'Shop Drawing Revisi Penulangan Balok & Kolom Sektor 2',
        documentNumber:
          `SHD-MK-${timestamp}`,
        category:
          'drawing',
        fileType:
          'pdf',
        fileSize:
          '4.2 MB',
        fileName:
          `SHD-MK-${timestamp}-Revisi-Struktur.pdf`,
        uploadDate:
          new Date()
            .toISOString()
            .split('T')[0],
        uploadedBy:
          'PT Bina Mandiri Konsultan (MK)',
        uploadedByRole:
          'Konsultan',
        version:
          'Rev.02',
        status:
          'Approved',
        description:
          'Review komprehensif penulangan balok B1 & kolom K2 serta rekomendasi perbaikan pembesian lapangan oleh Konsultan MK.',
        tags: [
          'Struktur',
          'Shop Drawing',
          'Konsultan MK',
        ],
        confidentiality:
          'Khusus Tripartit (Owner-MK-Kontraktor)',
        signatories: [
          {
            role:
              'Konsultan',
            name:
              'SAEPUL ANWAR (Kuasa Direktur MK)',
            signed:
              true,
            signedAt:
              new Date()
                .toISOString()
                .replace(
                  'T',
                  ' '
                )
                .substring(
                  0,
                  16
                ),
          },
        ],
        reviewNotes: [
          {
            id: `REV-MK-${Date.now()}`,
            authorName:
              'SAEPUL ANWAR',
            authorRole:
              'Konsultan',
            timestamp:
              new Date()
                .toISOString()
                .replace(
                  'T',
                  ' '
                )
                .substring(
                  0,
                  16
                ),
            statusChange:
              'Approved',
            comment:
              'Disetujui untuk dilaksanakan dengan memperhatikan selimut beton minimal 30 mm.',
          },
        ],
      };

      handleAddDocument(
        mockMKDoc
      );

      addAuditLog(
        'Unggah Dokumen MK',
        `Konsultan MK menerbitkan gambar kerja baru: ${mockMKDoc.documentNumber} - ${mockMKDoc.title}`
      );
    };

  const handleSimulateOwnerDocument =
    () => {
      const timestamp =
        Date.now()
          .toString()
          .slice(-4);

      const mockOwnerDoc:
        ProjectDocument = {
        id: `DOC-OWNER-${Date.now()}`,
        title:
          'Surat Instruksi Lapangan & Addendum Spek Material Finishing',
        documentNumber:
          `INST-OWNER-${timestamp}`,
        category:
          'contract',
        fileType:
          'pdf',
        fileSize:
          '1.8 MB',
        fileName:
          `INST-OWNER-${timestamp}-Instruksi.pdf`,
        uploadDate:
          new Date()
            .toISOString()
            .split('T')[0],
        uploadedBy:
          'HASANUDIN (Owner / Direktur)',
        uploadedByRole:
          'Owner',
        version:
          'v1.0',
        status:
          'Approved',
        description:
          'Instruksi resmi Owner terkait penyesuaian spesifikasi granit lantai dan armature pencahayaan koridor.',
        tags: [
          'Instruksi Owner',
          'Addendum',
          'Finishing',
        ],
        confidentiality:
          'Khusus Tripartit (Owner-MK-Kontraktor)',
        signatories: [
          {
            role:
              'Owner',
            name:
              'HASANUDIN',
            signed:
              true,
            signedAt:
              new Date()
                .toISOString()
                .replace(
                  'T',
                  ' '
                )
                .substring(
                  0,
                  16
                ),
          },
        ],
        reviewNotes: [],
      };

      handleAddDocument(
        mockOwnerDoc
      );

      addAuditLog(
        'Unggah Dokumen Owner',
        `Owner menerbitkan dokumen instruksi baru: ${mockOwnerDoc.documentNumber} - ${mockOwnerDoc.title}`
      );
    };

  const handleUpdateDocument =
    (
      updatedDoc: ProjectDocument
    ) => {
      setDocuments(
        (prev) =>
          prev.map(
            (d) =>
              d.id ===
              updatedDoc.id
                ? updatedDoc
                : d
          )
      );

      void upsertDocumentToSupabase(updatedDoc, project.id || PROJECT_ID);
      void syncDocumentSignaturesToSupabase(updatedDoc, project.id || PROJECT_ID);
      const latestNote = updatedDoc.reviewNotes?.[updatedDoc.reviewNotes.length - 1];
      void recordDocumentRevisionToSupabase(
        updatedDoc,
        latestNote?.comment || `Status diperbarui ke ${updatedDoc.status}`,
        latestNote?.authorName || userNameMap[currentRole] || currentRole,
        latestNote?.authorRole || currentRole,
        project.id || PROJECT_ID
      );

      handleAddNotification({
        title:
          'Status Dokumen Diperbarui',
        message: `${updatedDoc.documentNumber} berstatus "${updatedDoc.status}"`,
        type:
          updatedDoc.status ===
          'Revision'
            ? 'warning'
            : 'info',
      });
    };

  const handleDeleteDocument =
    (id: string) => {
      const targetDoc = documents.find((d) => d.id === id);
      setDocuments(
        (prev) =>
          prev.filter(
            (d) => d.id !== id
          )
      );

      // Hapus langsung dari Supabase (tabel & file Storage bila ada)
      void deleteDocumentFromSupabase(id, {
        fileUrl: targetDoc?.fileUrl,
        storageBucket: targetDoc?.storageBucket,
        storagePath: targetDoc?.storagePath,
      });
    };

  // ============================================================
  // MANUAL PUSH
  // ============================================================

  const handlePushToSupabase =
    async () => {
      try {
        setIsSavingToCloud(
          true
        );

        setCloudError(
          null
        );

        const result =
          await pushAllDataToSupabase(
            buildCloudPayload()
          );

        if (
          !result?.success
        ) {
          throw new Error(
            result?.message ||
              'Gagal mengunggah data ke Supabase.'
          );
        }

        const timeStr =
          new Date().toLocaleTimeString(
            'id-ID',
            {
              hour: '2-digit',
              minute: '2-digit',
            }
          ) + ' WIB';

        setLastSupabaseSync(
          timeStr
        );

        try {
          localStorage.setItem(
            'FORESYNDO_LAST_SUPABASE_SYNC',
            timeStr
          );
        } catch {
          // Ignore.
        }

        /*
         * IMPORTANT:
         *
         * Do NOT call addAuditLog() here.
         * Do NOT call handleAddNotification() here.
         *
         * Doing so would modify React state AFTER the push
         * and trigger another automatic cloud save.
         */
        setCloudError(
          null
        );

        return result;
      } catch (error: any) {
        const message =
          error?.message ||
          'Gagal menyimpan data ke Supabase.';

        setCloudError(
          message
        );

        return {
          success: false,
          message,
        };
      } finally {
        setIsSavingToCloud(
          false
        );
      }
    };

  // ============================================================
  // MANUAL PULL
  // ============================================================

  const handlePullFromSupabase =
    async () => {
      /*
       * Reuse the same authoritative cloud-loading process.
       *
       * Because the application has already been hydrated,
       * this does NOT replace the entire application with
       * the loading screen.
       */
      const success =
        await loadCloudData(
          false
        );

      if (success) {
        return {
          success: true,
          message:
            'Data proyek berhasil diperbarui dari Supabase.',
        };
      }

      return {
        success: false,
        message:
          cloudError ||
          'Gagal menarik data dari Supabase.',
      };
    };

  // ============================================================
  // REALTIME
  // ============================================================

  useEffect(() => {
    /*
     * IMPORTANT FIX:
     *
     * The old code checked cloudHydratedRef but only depended
     * on loadCloudData. Because refs do not trigger effects,
     * realtime could fail to subscribe after initial hydration.
     *
     * cloudStatus is now a dependency.
     */
    if (
      !cloudHydratedRef.current ||
      cloudStatus !== 'ready'
    ) {
      return;
    }

    const PROCUREMENT_TABLES = new Set([
      'supplier_partners',
      'purchase_orders',
      'contractor_transactions',
    ]);

    const unsubscribe =
      subscribeToSupabaseRealtime(
        async (payload) => {
          const tableName = String(payload?.table || '');
          console.log(
            'Supabase Realtime event:',
            tableName,
            payload?.eventType || payload
          );

          // Fast path untuk tabel Supplier, PO & Arus Kas Kontraktor
          if (PROCUREMENT_TABLES.has(tableName)) {
            const elapsedSinceLocal =
              Date.now() - lastLocalProcurementMutationRef.current;
            if (elapsedSinceLocal < 1200) {
              // Abaikan echo event dari mutasi lokal yang baru saja dikirim
              return;
            }

            if (procurementRealtimeTimerRef.current) {
              clearTimeout(procurementRealtimeTimerRef.current);
            }

            procurementRealtimeTimerRef.current = setTimeout(async () => {
              try {
                const bundle = await pullProcurementRealtimeBundle(PROJECT_ID);
                if (!bundle) return;

                skipNextAutoSyncRef.current = true;
                if (bundle.suppliers) {
                  setSuppliers(bundle.suppliers);
                }
                if (bundle.purchaseOrders) {
                  setPurchaseOrders(bundle.purchaseOrders);
                }
                if (bundle.contractorTransactions) {
                  setContractorTransactions(bundle.contractorTransactions);
                }
              } catch (error) {
                console.warn('Procurement realtime refresh notice:', error);
              }
            }, 250);
            return;
          }

          // Fast path untuk absensi harian & BAST agar tidak memicu full reload berat
          if (tableName === 'daily_attendances') {
            window.dispatchEvent(new CustomEvent('foresyndo:attendance-realtime'));
            return;
          }

          if (
            tableName === 'bast_submissions' ||
            tableName === 'bast_punch_lists'
          ) {
            window.dispatchEvent(new CustomEvent('foresyndo:bast-realtime'));
            return;
          }

          /*
           * Always pull the complete authoritative cloud state for non-procurement tables.
           */
          try {
            await loadCloudData(
              false
            );
          } catch (error) {
            console.warn(
              'Realtime refresh notice:',
              error
            );
          }
        },
        PROJECT_ID
      );

    return () => {
      if (procurementRealtimeTimerRef.current) {
        clearTimeout(procurementRealtimeTimerRef.current);
        procurementRealtimeTimerRef.current = null;
      }
      try {
        unsubscribe();
      } catch (error) {
        console.warn(
          'Supabase realtime unsubscribe notice:',
          error
        );
      }
    };
  }, [
    cloudStatus,
    loadCloudData,
  ]);

  // ============================================================
  // RESET PROJECT
  // ============================================================

  const handleResetProject =
    async () => {
      const confirmed = await confirmAction(
        'Apakah Anda yakin ingin mereset data proyek ke status BELUM MULAI (Progress 0%)? Data Supabase akan ikut diperbarui.',
        {
          title: 'Reset Data Proyek',
          confirmLabel: 'Ya, Reset Proyek',
          danger: true,
        }
      );
      if (!confirmed) {
        return;
      }

      setProject(
        INITIAL_PROJECT_INFO
      );

      setWorkItems(
        INITIAL_WORK_ITEMS
      );

      setPaymentTerms(
        INITIAL_PAYMENT_TERMS
      );

      setDailyLogs(
        INITIAL_DAILY_LOGS.map(
          (log) => ({
            ...log,
            photos: (
              log.photos || []
            ).map((p) =>
              sanitizeImageUrl(p)
            ),
          })
        )
      );

      setPhotos(
        INITIAL_PHOTOS.map(
          (photo) => ({
            ...photo,
            url: sanitizeImageUrl(
              photo.url
            ),
          })
        )
      );

      setMaterials(
        INITIAL_MATERIALS
      );

      setWorkers(
        INITIAL_WORKERS
      );

      setAllocations(
        INITIAL_WORKER_ALLOCATIONS
      );

      setEquipments(
        INITIAL_EQUIPMENT
      );

      setAuditLogs(
        INITIAL_AUDIT_LOGS
      );

      setNotifications(
        INITIAL_NOTIFICATIONS
      );

      setCalendarEvents(
        INITIAL_CALENDAR_EVENTS
      );

      setDocuments(
        INITIAL_PROJECT_DOCUMENTS
      );

      setCustomCategories(
        []
      );

      /*
       * DO NOT localStorage.clear().
       *
       * React state above becomes the new authoritative
       * project state and the autosave effect writes it
       * to Supabase.
       */
    };

  // ============================================================
  // CALCULATIONS
  // ============================================================

  const physicalProgress =
    calculatePhysicalProgress(
      workItems
    );

  const targetProgress =
    calculateTargetProgress(
      workItems
    );

  const deviation =
    calculateDeviation(
      physicalProgress,
      targetProgress
    );

  const resourceCostSyncSummary = useMemo(
    () =>
      computeResourceCostSyncSummary(
        workers,
        equipments,
        purchaseOrders,
        contractorTransactions
      ),
    [workers, equipments, purchaseOrders, contractorTransactions]
  );

  const handleSyncResourceCosts = (source?: ResourceSyncSource) => {
    const items = source
      ? resourceCostSyncSummary.allPendingItems.filter((i) => i.source === source)
      : resourceCostSyncSummary.allPendingItems;

    if (items.length === 0) {
      showToast('Seluruh biaya sumber daya sudah tersinkronisasi dengan Keuangan Proyek.', 'info');
      return;
    }

    const created = buildTransactionsFromPendingItems(
      items,
      contractorTransactions.length,
      userNameMap[currentRole] || currentRole
    );
    const projectId = project.id || PROJECT_ID;
    lastLocalProcurementMutationRef.current = Date.now();
    setContractorTransactions((prev) => [...created, ...prev]);

    void Promise.all(
      created.map((trx) => upsertContractorTransactionToSupabase(trx, projectId))
    ).then((results) => {
      const failed = results.find((r) => !r.success && r.errorCode);
      if (failed) {
        showToast(
          `Sebagian transaksi gagal disimpan ke Supabase: ${failed.errorMessage}`,
          'warning'
        );
      }
    });

    const totalAmt = created.reduce((s, t) => s + t.amount, 0);
    const scopeLabel =
      source === 'workforce'
        ? 'Upah Tenaga Kerja'
        : source === 'equipment'
        ? 'Biaya Alat Berat'
        : source === 'po'
        ? 'PO Supplier'
        : 'Tenaga Kerja, Alat & PO';

    addAuditLog(
      'Sinkronisasi Biaya ke EVM',
      `Mencatat otomatis ${created.length} transaksi (${scopeLabel}) senilai ${formatIDR(totalAmt)} ke Keuangan Proyek & AC EVM.`
    );
    showToast(
      `${created.length} biaya (${scopeLabel}) senilai ${formatIDR(totalAmt)} berhasil disinkronkan ke Keuangan & EVM.`,
      'success'
    );
  };

  const sidebarActionBadges = useMemo(() => {
    const todayIso = new Date().toISOString().split('T')[0];
    const badges: Partial<
      Record<ActiveTab, { count: number; title?: string; tone?: 'amber' | 'rose' | 'sky' }>
    > = {};

    if (resourceCostSyncSummary.totalPendingCount > 0) {
      badges['contractor-finance'] = {
        count: resourceCostSyncSummary.totalPendingCount,
        title: `${resourceCostSyncSummary.totalPendingCount} biaya sumber daya siap disinkronkan ke Keuangan & EVM`,
        tone: 'amber',
      };
    }
    if (resourceCostSyncSummary.workforce.pendingItems.length > 0) {
      badges.workforce = {
        count: resourceCostSyncSummary.workforce.pendingItems.length,
        title: `${resourceCostSyncSummary.workforce.pendingItems.length} upah pekerja belum dicatat ke Keuangan Proyek`,
        tone: 'amber',
      };
    }
    if (resourceCostSyncSummary.equipment.pendingItems.length > 0) {
      badges.equipment = {
        count: resourceCostSyncSummary.equipment.pendingItems.length,
        title: `${resourceCostSyncSummary.equipment.pendingItems.length} biaya alat berat belum dicatat ke Keuangan Proyek`,
        tone: 'amber',
      };
    }
    const supplierBadgeCount =
      resourceCostSyncSummary.po.pendingItems.length + resourceCostSyncSummary.po.unpaidCount;
    if (supplierBadgeCount > 0) {
      badges.suppliers = {
        count: supplierBadgeCount,
        title: `${resourceCostSyncSummary.po.pendingItems.length} PO belum dicatat • ${resourceCostSyncSummary.po.unpaidCount} PO belum lunas`,
        tone: resourceCostSyncSummary.po.unpaidCount > 0 ? 'sky' : 'amber',
      };
    }

    const pendingPtw = (hseData?.permits || []).filter(
      (p) => p.status === 'Draft' || p.status === 'Diajukan'
    ).length;
    const openIncidents = (hseData?.inspections || []).filter(
      (i) => (i.type === 'Insiden Kerja' || i.type === 'Near Miss') && i.status !== 'Selesai'
    ).length;
    if (pendingPtw + openIncidents > 0) {
      badges.hse = {
        count: pendingPtw + openIncidents,
        title: `${pendingPtw} PTW menunggu persetujuan • ${openIncidents} insiden terbuka`,
        tone: openIncidents > 0 ? 'rose' : 'amber',
      };
    }

    const openTickets = (rfiNcrTickets || []).filter(
      (t) => t.status !== 'Ditutup' && t.status !== 'Ditolak'
    );
    const urgentTickets = openTickets.filter(
      (t) =>
        (t.dueDate && t.dueDate < todayIso) ||
        (t.type === 'NCR' && (t.priority === 'Kritis' || t.priority === 'Tinggi'))
    ).length;
    if (urgentTickets > 0) {
      badges['rfi-ncr'] = {
        count: urgentTickets,
        title: `${urgentTickets} tiket NCR kritis / lewat tenggat`,
        tone: 'rose',
      };
    }

    return badges;
  }, [resourceCostSyncSummary, hseData, rfiNcrTickets]);

  const approvalInboxItems = useMemo(
    () =>
      buildApprovalInboxItems({
        paymentTerms,
        rfiNcrTickets,
        hseData,
        legalDocuments,
        purchaseOrders,
      }),
    [paymentTerms, rfiNcrTickets, hseData, legalDocuments, purchaseOrders]
  );

  const handleSyncPaidTermsToFinance = () => {
    const unsynced = paymentTerms.filter(
      (t) => t.status === 'Dibayar' && !isTermRecordedInFinance(t, contractorTransactions)
    );
    if (unsynced.length === 0) {
      showToast('Semua Termin berstatus Dibayar sudah tercatat di Keuangan Proyek.', 'info');
      return;
    }
    const projectId = project.id || PROJECT_ID;
    const stamp = Date.now();
    const created: ContractorTransaction[] = unsynced.map((term, idx) => {
      const effectiveDate = term.paymentDate || new Date().toISOString().split('T')[0];
      const [yr, mo] = effectiveDate.split('-');
      const seq = String(contractorTransactions.length + idx + 1).padStart(3, '0');
      const netAmount = Number(term.netPayableValue || term.grossValue || 0);
      return {
        id: `TRX-TERM-${term.termNumber}-${stamp}-${idx}`,
        transactionNumber: `TRX-IN/${yr}/${mo}-${seq}`,
        date: effectiveDate,
        type: 'Pemasukan',
        category: 'Penerimaan Termin Owner',
        description: `Pencairan Termin ${term.termNumber}: ${term.title}`,
        amount: netAmount,
        paymentMethod: 'Transfer Bank',
        recipientOrPayer: project.owner || 'PT. FORESYNDO GLOBAL INDONESIA',
        receiptRef:
          term.invoiceNumber || term.bapReference || `BAP-TERMIN-${term.termNumber}`,
        approvedBy: term.approvedBy || project.director || 'HASANUDIN',
        status: 'Terverifikasi',
        notes: `Sinkronisasi otomatis dari Termin ${term.termNumber} (${term.termValuePercent}%) [TERMIN-${term.termNumber}].`,
      };
    });

    lastLocalProcurementMutationRef.current = Date.now();
    setContractorTransactions((prev) => [...created, ...prev]);
    void Promise.all(
      created.map((trx) => upsertContractorTransactionToSupabase(trx, projectId))
    ).then((results) => {
      const failed = results.find((r) => !r.success && r.errorCode);
      if (failed) {
        showToast(
          `Sebagian pemasukan Termin gagal disimpan ke Supabase: ${failed.errorMessage}`,
          'warning'
        );
      }
    });

    const totalAmt = created.reduce((s, t) => s + t.amount, 0);
    addAuditLog(
      'Sinkronisasi Kas Masuk Termin',
      `Mencatat otomatis ${created.length} pemasukan Termin dibayar senilai ${formatIDR(totalAmt)} ke Keuangan Proyek.`
    );
    showToast(
      `${created.length} pemasukan Termin (${formatIDR(totalAmt)}) berhasil disinkronkan ke Keuangan Proyek.`,
      'success'
    );
  };

  const unreadDocCount =
    notifications.filter(
      (n) =>
        !n.isRead &&
        (
          n.category ===
            'document' ||
          n.title
            .toLowerCase()
            .includes(
              'dokumen'
            ) ||
          n.message
            .toLowerCase()
            .includes(
              'dokumen'
            ) ||
          n.uploaderRole ===
            'Owner' ||
          n.uploaderRole ===
            'Direktur' ||
          n.uploaderRole ===
            'Konsultan'
        )
    ).length;

  const isOwner =
    currentRole ===
      'Owner' ||
    currentRole ===
      'Direktur';

  // ============================================================
  // CLOUD LOADING SCREEN
  // ============================================================

  if (
    cloudStatus ===
    'loading'
  ) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-white via-sky-50 to-blue-100 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl bg-white shadow-xl border border-slate-200 p-8 text-center">
          <div className="mx-auto mb-5 h-12 w-12 rounded-full border-4 border-sky-200 border-t-sky-600 animate-spin" />

          <h1 className="text-xl font-bold text-slate-800">
            Menghubungkan ke Supabase
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Memuat data proyek
            FORESYNDO-PROJECT-2
            dari database cloud.
          </p>

          <div className="mt-5 rounded-xl bg-sky-50 border border-sky-100 p-3 text-xs text-sky-700">
            Data aplikasi tidak
            diambil dari
            localStorage.
          </div>
        </div>
      </div>
    );
  }

  // ============================================================
  // INITIAL CLOUD ERROR
  // ============================================================

  if (
    cloudStatus ===
      'error' &&
    !cloudHydratedRef.current
  ) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-white via-red-50 to-orange-50 flex items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-red-200 p-8">
          <div className="flex items-center justify-center mx-auto mb-5 h-14 w-14 rounded-full bg-red-100 text-red-600 text-2xl">
            !
          </div>

          <h1 className="text-xl font-bold text-slate-800 text-center">
            Data gagal dimuat
          </h1>

          <p className="mt-2 text-sm text-slate-500 text-center">
            Aplikasi tidak dapat
            memuat data proyek
            dari Supabase.
          </p>

          <div className="mt-5 rounded-xl bg-red-50 border border-red-200 p-4">
            <p className="text-xs font-semibold text-red-700 mb-1">
              Detail error
            </p>

            <p className="text-sm text-red-800 break-words">
              {cloudError ||
                'Terjadi kesalahan koneksi Supabase.'}
            </p>
          </div>

          <div className="mt-5 rounded-xl bg-slate-50 border border-slate-200 p-4">
            <p className="text-xs font-semibold text-slate-700">
              Project ID
            </p>

            <p className="text-sm text-slate-600 mt-1">
              {PROJECT_ID}
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              void loadCloudData(
                true
              )
            }
            className="mt-6 w-full rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold py-3 transition"
          >
            Coba Lagi
          </button>

          <p className="mt-4 text-[11px] text-center text-slate-400">
            Pastikan
            VITE_SUPABASE_URL
            dan
            VITE_SUPABASE_ANON_KEY
            tersedia saat
            proses
            build/deploy.
          </p>
        </div>
      </div>
    );
  }

  // ============================================================
  // LOGIN
  // ============================================================

  if (
    !authSession.isAuthenticated
  ) {
    return (
      <LoginPage
        onLogin={
          handleLogin
        }
        stakeholderProfiles={
          stakeholderProfiles
        }
        projectName={
          project.name
        }
        projectLocation={
          project.location
        }
        rolePins={
          rolePins
        }
      />
    );
  }

  // ============================================================
  // MAIN APPLICATION
  // ============================================================

  return (
    <div
      className={`min-h-screen ${
        darkMode
          ? 'dark bg-slate-950 text-slate-100'
          : 'bg-gradient-to-br from-white via-sky-50/70 to-blue-100/60 text-slate-800'
      } font-sans flex flex-col transition-colors duration-200`}
    >
      <OfflineStatusBanner
        onOpenDiagnostics={() =>
          setIsSyncModalOpen(
            true
          )
        }
      />

      <Header
        project={project}
        currentRole={
          currentRole
        }
        onRoleChange={
          handleRoleChange
        }
        darkMode={
          darkMode
        }
        onToggleDarkMode={() =>
          setDarkMode(
            !darkMode
          )
        }
        notifications={
          notifications
        }
        onOpenNotifications={() =>
          setIsNotificationsOpen(
            true
          )
        }
        approvalInboxCount={approvalInboxItems.length}
        onOpenApprovalInbox={() => setIsApprovalInboxOpen(true)}
        onOpenSupabaseModal={() =>
          setIsSupabaseModalOpen(
            true
          )
        }
        onQuickExport={() =>
          generatePDFReport(
            'Progress',
            project,
            workItems,
            paymentTerms,
            dailyLogs,
            materials,
            undefined,
            undefined,
            photos
          )
        }
        onResetProject={
          isOwner
            ? handleResetProject
            : undefined
        }
        onOpenSettingsModal={
          isOwner
            ? () =>
                setIsSettingsModalOpen(
                  true
                )
            : undefined
        }
        onOpenContractorModal={() =>
          setIsContractorSettingsModalOpen(
            true
          )
        }
        onOpenRoleModal={
          isOwner
            ? (subTab) => {
                setRoleModalTab(
                  subTab ||
                    'profiles'
                );

                setIsRoleModalOpen(
                  true
                );
              }
            : undefined
        }
        activeUserName={
          userNameMap[
            currentRole
          ]
        }
        onLogout={
          handleLogout
        }
        syncStatus={
          syncStatus
        }
        onOpenSyncModal={() =>
          setIsSyncModalOpen(
            true
          )
        }
        onOpenQrModal={() =>
          setIsQrModalOpen(
            true
          )
        }
        onOpenQrVerifier={() =>
          setIsQrVerifierOpen(
            true
          )
        }
        onOpenRksModal={() =>
          setIsRKSModalOpen(
            true
          )
        }
      />

      {cloudError && (
        <div className="mx-4 mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 flex items-center justify-between gap-4">
          <span>
            Perubahan belum
            berhasil
            disimpan ke
            Supabase:{' '}
            {cloudError}
          </span>

          <button
            type="button"
            onClick={() =>
              setCloudError(
                null
              )
            }
            className="text-xs font-semibold underline"
          >
            Tutup
          </button>
        </div>
      )}

      {isSavingToCloud && (
        <div className="mx-4 mt-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs text-sky-700">
          Menyimpan perubahan
          ke Supabase...
        </div>
      )}

      <SyncAlertBanner
        syncStatus={
          syncStatus
        }
        isChecking={
          isChecking
        }
        onSync={
          syncWithPrimaryState
        }
        onDismiss={
          dismissOutOfSync
        }
      />

      <div className="flex-1 max-w-7xl w-full mx-auto flex flex-col md:flex-row">
        <Sidebar
          activeTab={
            activeTab
          }
          onSelectTab={
            setActiveTab
          }
          hasDeviasiWarning={
            deviation < -5
          }
          darkMode={
            darkMode
          }
          unreadDocCount={
            unreadDocCount
          }
          actionBadges={sidebarActionBadges}
          onOpenSettingsModal={
            isOwner
              ? () =>
                  setIsSettingsModalOpen(
                    true
                  )
              : undefined
          }
          onOpenContractorModal={() =>
            setIsContractorSettingsModalOpen(
              true
            )
          }
          onOpenQrModal={() =>
            setIsQrModalOpen(
              true
            )
          }
          onOpenRoleModal={
            isOwner
              ? (subTab) => {
                  setRoleModalTab(
                    subTab ||
                      'profiles'
                  );

                  setIsRoleModalOpen(
                    true
                  );
                }
              : undefined
          }
          activeUserName={
            userNameMap[
              currentRole
            ]
          }
          projectName={
            project.name
          }
          allowedTabs={
            allowedTabs
          }
          currentRole={
            currentRole
          }
          onLogout={
            handleLogout
          }
        />

        <main className="flex-1 p-4 sm:p-6 overflow-y-auto">
          {isCurrentTabRestricted ? (
            <AccessRestrictedNotice
              tab={
                activeTab
              }
              currentRole={
                currentRole
              }
              ownerName={
                stakeholderProfiles
                  .Owner
                  ?.personName
              }
              onGoBackToDashboard={() =>
                setActiveTab(
                  'dashboard'
                )
              }
              onSwitchToOwner={() => {
                setCurrentRole(
                  'Owner'
                );

                setRoleModalTab(
                  'permissions'
                );

                setIsRoleModalOpen(
                  true
                );
              }}
              onOpenRoleModal={() => {
                setRoleModalTab(
                  'permissions'
                );

                setIsRoleModalOpen(
                  true
                );
              }}
            />
          ) : (
            <>
              {activeTab ===
                'dashboard' && (
                <ExecutiveDashboard
                  project={
                    project
                  }
                  workItems={
                    workItems
                  }
                  paymentTerms={
                    paymentTerms
                  }
                  auditLogs={
                    auditLogs
                  }
                  notifications={
                    notifications
                  }
                  dailyLogs={
                    dailyLogs
                  }
                  purchaseOrders={
                    purchaseOrders
                  }
                  suppliers={
                    suppliers
                  }
                  currentRole={
                    currentRole
                  }
                  onNavigateTab={
                    setActiveTab
                  }
                  onAddNotification={
                    handleAddNotification
                  }
                  onAddAuditLog={
                    addAuditLog
                  }
                  darkMode={
                    darkMode
                  }
                  onOpenQrModal={() =>
                    setIsQrModalOpen(
                      true
                    )
                  }
                  hseData={hseData}
                  rfiNcrTickets={rfiNcrTickets}
                  contractorTransactions={contractorTransactions}
                  legalDocuments={legalDocuments}
                  workers={workers}
                  equipments={equipments}
                  onSyncResourceCosts={handleSyncResourceCosts}
                />
              )}

              {activeTab ===
                'schedule' && (
                <TimeScheduleTable
                  workItems={
                    workItems
                  }
                  userRole={
                    currentRole
                  }
                  permissions={
                    currentPermissions
                  }
                  project={
                    project
                  }
                  calendarEvents={
                    calendarEvents
                  }
                  paymentTerms={
                    paymentTerms
                  }
                  materials={
                    materials
                  }
                  allocations={
                    allocations
                  }
                  dailyLogs={
                    dailyLogs
                  }
                  onUpdateWorkItem={
                    handleUpdateWorkItem
                  }
                  onAddWorkItem={
                    handleAddWorkItem
                  }
                  onDeleteWorkItem={
                    handleDeleteWorkItem
                  }
                  onReorderWorkItems={
                    handleReorderWorkItems
                  }
                  onApplyStartDateSync={
                    handleApplyStartDateSync
                  }
                />
              )}

              {activeTab ===
                'calendar' && (
                <ProjectCalendar
                  project={
                    project
                  }
                  workItems={
                    workItems
                  }
                  paymentTerms={
                    paymentTerms
                  }
                  materials={
                    materials
                  }
                  calendarEvents={
                    calendarEvents
                  }
                  userRole={
                    currentRole
                  }
                  permissions={
                    currentPermissions
                  }
                  onAddCalendarEvent={
                    handleAddCalendarEvent
                  }
                  onDeleteCalendarEvent={
                    handleDeleteCalendarEvent
                  }
                  onUpdateCalendarEvent={
                    handleUpdateCalendarEvent
                  }
                  hseData={hseData}
                  rfiNcrTickets={rfiNcrTickets}
                  onNavigateTab={(tab) => setActiveTab(tab)}
                />
              )}

              {activeTab ===
                'scurve' && (
                <>
                  <SCurveChart
                    workItems={
                      workItems
                    }
                    project={
                      project
                    }
                    onAddAuditLog={
                      addAuditLog
                    }
                  />
                  <EVMAnalyticsPanel
                    project={project}
                    workItems={workItems}
                    contractorTransactions={contractorTransactions}
                    paymentTerms={paymentTerms}
                    workers={workers}
                    equipments={equipments}
                    purchaseOrders={purchaseOrders}
                    canSyncCosts={
                      currentRole === 'Kontraktor' ||
                      currentRole === 'Konsultan' ||
                      currentRole === 'Owner' ||
                      currentRole === 'Direktur' ||
                      currentRole === 'Site Manager' ||
                      currentRole === 'Admin'
                    }
                    onSyncResourceCosts={handleSyncResourceCosts}
                    onNavigateTab={setActiveTab}
                    onAddAuditLog={addAuditLog}
                  />
                </>
              )}

              {activeTab ===
                'gantt' && (
                <GanttChart
                  workItems={
                    workItems
                  }
                  project={
                    project
                  }
                  onUpdateWorkItem={
                    handleUpdateWorkItem
                  }
                />
              )}

              {activeTab ===
                'daily' && (
                <DailyMonitoring
                  dailyLogs={
                    dailyLogs
                  }
                  project={
                    project
                  }
                  userRole={
                    currentRole
                  }
                  permissions={
                    currentPermissions
                  }
                  activeUserName={
                    userNameMap[
                      currentRole
                    ]
                  }
                  onAddDailyLog={
                    handleAddDailyLog
                  }
                  onUpdateDailyLog={
                    handleUpdateDailyLog
                  }
                  onDeleteDailyLog={
                    handleDeleteDailyLog
                  }
                  hseData={hseData}
                  onOpenHSETab={() => setActiveTab('hse')}
                  onQuickAddHSE={(item) => {
                    const created = { ...item, id: `HSE-${Date.now()}` };
                    handleUpdateHSEData({
                      ...hseData,
                      inspections: [created, ...(hseData.inspections || [])],
                      lastIncidentDate:
                        item.type === 'Insiden Kerja' &&
                        (!hseData.lastIncidentDate || item.date > hseData.lastIncidentDate)
                          ? item.date
                          : hseData.lastIncidentDate,
                    });
                    addAuditLog(
                      'Log K3 Harian',
                      `Mencatat ${item.type}: "${item.title}" dari Monitoring Harian.`
                    );
                  }}
                />
              )}

              {activeTab ===
                'photos' && (
                <PhotoGallery
                  photos={
                    photos
                  }
                  userRole={
                    currentRole
                  }
                  permissions={
                    currentPermissions
                  }
                  activeUserName={
                    userNameMap[
                      currentRole
                    ]
                  }
                  onAddPhoto={
                    handleAddPhoto
                  }
                  onUpdatePhoto={
                    handleUpdatePhoto
                  }
                  onDeletePhoto={
                    handleDeletePhoto
                  }
                />
              )}

              {activeTab ===
                'termin' && (
                <TerminPayments
                  project={
                    project
                  }
                  paymentTerms={
                    paymentTerms
                  }
                  workItems={
                    workItems
                  }
                  userRole={
                    currentRole
                  }
                  permissions={
                    currentPermissions
                  }
                  onUpdateTermStatus={
                    handleUpdateTermStatus
                  }
                  onUpdateTermDetails={
                    handleUpdateTermDetails
                  }
                  onSwitchPaymentScheme={
                    handleSwitchPaymentScheme
                  }
                  onApplyProgress25={
                    handleApplyProgress25Percent
                  }
                  rfiNcrTickets={rfiNcrTickets}
                  hseData={hseData}
                  contractorTransactions={contractorTransactions}
                  legalDocuments={legalDocuments}
                  onSyncPaidTermsToFinance={handleSyncPaidTermsToFinance}
                  onAddAuditLog={addAuditLog}
                  onNavigateTab={setActiveTab}
                />
              )}

              {activeTab ===
                'contractor-finance' && (
                <ContractorFinance
                  project={project}
                  transactions={contractorTransactions}
                  paymentTerms={paymentTerms}
                  purchaseOrders={purchaseOrders}
                  workers={workers}
                  equipments={equipments}
                  userRole={currentRole}
                  activeUserName={userNameMap[currentRole]}
                  onAddTransaction={handleAddContractorTransaction}
                  onUpdateTransaction={handleUpdateContractorTransaction}
                  onDeleteTransaction={handleDeleteContractorTransaction}
                  onSyncResourceCosts={handleSyncResourceCosts}
                  onAddAuditLog={addAuditLog}
                  onNavigateTab={(tab) => setActiveTab(tab)}
                />
              )}

              {activeTab ===
                'suppliers' && (
                <SupplierManagement
                  suppliers={suppliers}
                  purchaseOrders={purchaseOrders}
                  contractorTransactions={contractorTransactions}
                  userRole={currentRole}
                  activeUserName={userNameMap[currentRole]}
                  project={project}
                  onAddSupplier={handleAddSupplier}
                  onUpdateSupplier={handleUpdateSupplier}
                  onDeleteSupplier={handleDeleteSupplier}
                  onAddPurchaseOrder={handleAddPurchaseOrder}
                  onUpdatePOStatus={handleUpdatePOStatus}
                  onUpdatePO={handleUpdatePO}
                  onDeletePO={handleDeletePurchaseOrder}
                  onAddNotification={handleAddNotification}
                  onAddAuditLog={addAuditLog}
                />
              )}

              {activeTab ===
                'materials' && (
                <MaterialMonitoring
                  materials={
                    materials
                  }
                  workItems={
                    workItems
                  }
                  project={
                    project
                  }
                  userRole={
                    currentRole
                  }
                  permissions={
                    currentPermissions
                  }
                  customCategoriesProp={customMaterialCategories}
                  onSyncCustomCategories={handleSyncCustomMaterialCategories}
                  onAddMaterial={
                    handleAddMaterial
                  }
                  onUpdateMaterial={
                    handleUpdateMaterial
                  }
                  onDeleteMaterial={
                    handleDeleteMaterial
                  }
                  onCreatePOFromMaterial={
                    handleCreatePOFromLowStock
                  }
                  onAddAuditLog={
                    addAuditLog
                  }
                />
              )}

              {activeTab ===
                'workforce' && (
                <WorkforceMonitoring
                  workers={
                    workers
                  }
                  workItems={
                    workItems
                  }
                  allocations={
                    allocations
                  }
                  project={
                    project
                  }
                  userRole={
                    currentRole
                  }
                  permissions={
                    currentPermissions
                  }
                  onAddWorker={
                    handleAddWorker
                  }
                  onUpdateWorker={
                    handleUpdateWorker
                  }
                  onDeleteWorker={
                    handleDeleteWorker
                  }
                  onAddAllocation={
                    handleAddAllocation
                  }
                  onUpdateAllocation={
                    handleUpdateAllocation
                  }
                  onDeleteAllocation={
                    handleDeleteAllocation
                  }
                  pendingWageSyncCount={resourceCostSyncSummary.workforce.pendingItems.length}
                  pendingWageSyncAmount={resourceCostSyncSummary.workforce.pendingAmount}
                  onSyncWorkforceWages={() => handleSyncResourceCosts('workforce')}
                />
              )}

              {activeTab ===
                'equipment' && (
                <EquipmentMonitoring
                  equipments={
                    equipments
                  }
                  project={
                    project
                  }
                  userRole={
                    currentRole
                  }
                  permissions={
                    currentPermissions
                  }
                  onAddEquipment={
                    handleAddEquipment
                  }
                  onUpdateEquipment={
                    handleUpdateEquipment
                  }
                  onDeleteEquipment={
                    handleDeleteEquipment
                  }
                  pendingCostSyncCount={resourceCostSyncSummary.equipment.pendingItems.length}
                  pendingCostSyncAmount={resourceCostSyncSummary.equipment.pendingAmount}
                  onSyncEquipmentCosts={() => handleSyncResourceCosts('equipment')}
                />
              )}

              {activeTab ===
                'contracts' && (
                <ContractLegalHub
                  project={
                    project
                  }
                  workItems={
                    workItems
                  }
                  paymentTerms={
                    paymentTerms
                  }
                  legalDocuments={
                    legalDocuments
                  }
                  userRole={
                    currentRole
                  }
                  activeUserName={
                    userNameMap[
                      currentRole
                    ]
                  }
                  onUpdateLegalDocuments={
                    handleUpdateLegalDocuments
                  }
                  onApplyAddendumToProject={
                    handleApplyAddendumToProject
                  }
                  onAddAuditLog={
                    addAuditLog
                  }
                  onNavigateTab={(tab) =>
                    setActiveTab(tab)
                  }
                />
              )}

              {activeTab ===
                'documents' && (
                <DocumentManagement
                  documents={
                    documents
                  }
                  userRole={
                    currentRole
                  }
                  permissions={
                    currentPermissions
                  }
                  activeUserName={
                    userNameMap[
                      currentRole
                    ]
                  }
                  project={
                    project
                  }
                  onAddDocument={
                    handleAddDocument
                  }
                  onUpdateDocument={
                    handleUpdateDocument
                  }
                  onDeleteDocument={
                    handleDeleteDocument
                  }
                  onAddAuditLog={
                    addAuditLog
                  }
                  onSimulateMKDocument={
                    handleSimulateMKDocument
                  }
                  onSimulateOwnerDocument={
                    handleSimulateOwnerDocument
                  }
                />
              )}

              {activeTab ===
                'inspection' && (
                <FinalInspection
                  project={
                    project
                  }
                  workItems={
                    workItems
                  }
                  userRole={
                    currentRole
                  }
                  permissions={
                    currentPermissions
                  }
                  activeUserName={
                    userNameMap[
                      currentRole
                    ]
                  }
                  onUpdateProjectStatus={
                    handleUpdateProjectStatus
                  }
                  onAddAuditLog={
                    addAuditLog
                  }
                  onOpenContractorSettings={() =>
                    setIsContractorSettingsModalOpen(
                      true
                    )
                  }
                  onOpenQrModal={() =>
                    setIsQrModalOpen(
                      true
                    )
                  }
                  initialBastInspections={bastInspections}
                  initialBastDocumentData={bastDocumentData}
                  onSyncBastInspections={handleSyncBastInspections}
                  onSyncBastDocumentData={handleSyncBastDocumentData}
                  rfiNcrTickets={rfiNcrTickets}
                  hseData={hseData}
                  paymentTerms={paymentTerms}
                  legalDocuments={legalDocuments}
                  onNavigateTab={setActiveTab}
                />
              )}

              {activeTab ===
                'reports' && (
                <ReportCenter
                  project={
                    project
                  }
                  workItems={
                    workItems
                  }
                  paymentTerms={
                    paymentTerms
                  }
                  dailyLogs={
                    dailyLogs
                  }
                  materials={
                    materials
                  }
                  photos={
                    photos
                  }
                  legalDocuments={
                    legalDocuments
                  }
                  hseData={hseData}
                  rfiNcrTickets={rfiNcrTickets}
                  contractorTransactions={contractorTransactions}
                  onAddAuditLog={
                    addAuditLog
                  }
                  onOpenContractsTab={() =>
                    setActiveTab('contracts')
                  }
                  onNavigateTab={(tab) => setActiveTab(tab)}
                />
              )}

              {activeTab === 'hse' && (
                <HSESafetyHub
                  project={project}
                  hseData={hseData}
                  userRole={currentRole}
                  activeUserName={userNameMap[currentRole]}
                  onUpdateHSEData={(next, auditTitle, auditDetail) => {
                    handleUpdateHSEData(next);
                    addAuditLog(auditTitle, auditDetail);
                  }}
                  onAddAuditLog={addAuditLog}
                />
              )}

              {activeTab === 'rfi-ncr' && (
                <RFINCRHub
                  project={project}
                  documents={documents}
                  workItems={workItems}
                  tickets={rfiNcrTickets}
                  userRole={currentRole}
                  activeUserName={userNameMap[currentRole]}
                  onUpdateTickets={(next, auditTitle, auditDetail) => {
                    handleUpdateRfiNcrTickets(next);
                    addAuditLog(auditTitle, auditDetail);
                  }}
                  onOpenDocumentsTab={() => setActiveTab('documents')}
                  onAddAuditLog={addAuditLog}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* ========================================================
          SUPABASE MODAL
      ======================================================== */}

      <SupabaseModal
        isOpen={
          isSupabaseModalOpen
        }
        onClose={() =>
          setIsSupabaseModalOpen(
            false
          )
        }
        onPushToSupabase={
          handlePushToSupabase
        }
        onPullFromSupabase={
          handlePullFromSupabase
        }
        lastSyncedAt={
          lastSupabaseSync
        }
        documentsCount={
          documents.length
        }
        reportsCount={
          dailyLogs.length
        }
        issuesCount={
          0
        }
      />

      {/* ========================================================
          NOTIFICATION DRAWER
      ======================================================== */}

      <NotificationDrawer
        isOpen={
          isNotificationsOpen
        }
        onClose={() =>
          setIsNotificationsOpen(
            false
          )
        }
        notifications={
          notifications
        }
        onMarkAllRead={
          handleMarkAllNotificationsRead
        }
        onMarkItemRead={
          handleMarkNotificationItemRead
        }
        onNavigateToDocument={() => {
          setActiveTab(
            'documents'
          );

          setIsNotificationsOpen(
            false
          );
        }}
        onNavigateToSuppliers={() => {
          setActiveTab(
            'suppliers'
          );

          setIsNotificationsOpen(
            false
          );
        }}
        onSimulateMKDocument={
          handleSimulateMKDocument
        }
        onSimulateOwnerDocument={
          handleSimulateOwnerDocument
        }
        darkMode={
          darkMode
        }
      />

      {/* ========================================================
          PROJECT SETTINGS
      ======================================================== */}

      <ProjectSettingsModal
        isOpen={
          isSettingsModalOpen
        }
        onClose={() =>
          setIsSettingsModalOpen(
            false
          )
        }
        project={
          project
        }
        onUpdateProject={
          setProject
        }
        currentRole={
          currentRole
        }
        userNameMap={
          userNameMap
        }
        onUpdateUserNameMap={
          setUserNameMap
        }
        onAddAuditLog={
          addAuditLog
        }
        workItems={
          workItems
        }
        calendarEvents={
          calendarEvents
        }
        paymentTerms={
          paymentTerms
        }
        materials={
          materials
        }
        allocations={
          allocations
        }
        dailyLogs={
          dailyLogs
        }
        onApplyStartDateSync={
          handleApplyStartDateSync
        }
      />

      {/* ========================================================
          CONTRACTOR SETTINGS
      ======================================================== */}

      <ContractorSettingsModal
        isOpen={
          isContractorSettingsModalOpen
        }
        onClose={() =>
          setIsContractorSettingsModalOpen(
            false
          )
        }
        project={
          project
        }
        onUpdateProject={
          (updated) =>
            setProject(
              updated
            )
        }
        currentRole={
          currentRole
        }
        onAddAuditLog={
          addAuditLog
        }
        userNameMap={
          userNameMap
        }
        onUpdateUserNameMap={
          setUserNameMap
        }
        darkMode={
          darkMode
        }
      />

      {/* ========================================================
          ROLE MANAGEMENT
      ======================================================== */}

      <RoleManagementModal
        isOpen={
          isRoleModalOpen &&
          isOwner
        }
        onClose={() =>
          setIsRoleModalOpen(
            false
          )
        }
        currentRole={
          currentRole
        }
        onRoleChange={
          handleRoleChange
        }
        initialSubTab={
          roleModalTab
        }
        profiles={
          stakeholderProfiles
        }
        onUpdateProfiles={(
          newProfiles
        ) => {
          setStakeholderProfiles(
            newProfiles
          );

          setUserNameMap(
            (prev) => ({
              ...prev,
              Owner:
                newProfiles
                  .Owner
                  ?.personName ||
                prev.Owner,
              Konsultan:
                newProfiles
                  .Konsultan
                  ?.personName ||
                prev.Konsultan,
              Kontraktor:
                newProfiles
                  .Kontraktor
                  ?.personName ||
                prev.Kontraktor,
              Direktur:
                newProfiles
                  .Owner
                  ?.personName ||
                prev.Direktur,
              'Site Manager':
                newProfiles
                  .Kontraktor
                  ?.personName ||
                prev[
                  'Site Manager'
                ],
              Viewer:
                newProfiles
                  .Viewer
                  ?.personName ||
                prev.Viewer,
            })
          );
        }}
        project={
          project
        }
        onUpdateProjectSignatories={(
          signatories
        ) => {
          setProject(
            (prev) => ({
              ...prev,
              ...signatories,
            })
          );
        }}
        onAddAuditLog={
          addAuditLog
        }
        rolePins={
          rolePins
        }
        onUpdateRolePins={
          setRolePins
        }
      />

      {/* ========================================================
          SYNC STATUS
      ======================================================== */}

      <SyncStatusModal
        isOpen={
          isSyncModalOpen
        }
        onClose={() =>
          setIsSyncModalOpen(
            false
          )
        }
        syncStatus={
          syncStatus
        }
        lastSyncCheckedAt={
          lastSyncCheckedAt
        }
        isChecking={
          isChecking
        }
        onCheckSync={
          checkStatus
        }
        onForceSync={() => {
          syncWithPrimaryState();

          setIsSyncModalOpen(
            false
          );
        }}
      />

      {/* ========================================================
          QR CODE
      ======================================================== */}

      <ProjectQRCodeModal
        isOpen={
          isQrModalOpen
        }
        onClose={() =>
          setIsQrModalOpen(
            false
          )
        }
        project={
          project
        }
      />

      <QRVerificationModal
        isOpen={
          isQrVerifierOpen
        }
        onClose={() =>
          setIsQrVerifierOpen(
            false
          )
        }
        project={
          project
        }
      />

      {/* ========================================================
          BUKU RKS RESMI & SPESIFIKASI TEKNIS
      ======================================================== */}

      {isRKSModalOpen && (
        <OfficialRKSViewer
          onClose={() =>
            setIsRKSModalOpen(
              false
            )
          }
          project={
            project
          }
          userRole={
            currentRole
          }
          onAddAuditLog={
            addAuditLog
          }
        />
      )}
      <ApprovalInboxDrawer
        isOpen={isApprovalInboxOpen}
        onClose={() => setIsApprovalInboxOpen(false)}
        items={approvalInboxItems}
        currentRole={currentRole}
        onNavigateTab={setActiveTab}
      />
      <AppDialogHost />
    </div>
  );
}