export type UserRole =
  | 'Owner'
  | 'Konsultan'
  | 'Kontraktor'
  | 'Direktur'
  | 'Site Manager'
  | 'Admin'
  | 'Viewer';

export type ActiveTab =
  | 'dashboard'
  | 'schedule'
  | 'calendar'
  | 'scurve'
  | 'gantt'
  | 'daily'
  | 'photos'
  | 'termin'
  | 'contractor-finance'
  | 'suppliers'
  | 'materials'
  | 'workforce'
  | 'equipment'
  | 'documents'
  | 'contracts'
  | 'hse'
  | 'rfi-ncr'
  | 'reports'
  | 'inspection';

export interface RolePermissions {
  canApproveTermin: boolean; // Pengesahan pencairan dana termin
  canVerifyOpname: boolean; // Verifikasi fisik/opname lapangan
  canSubmitTermin: boolean; // Pengajuan tagihan klaim termin
  canEditSchedule: boolean; // Perubahan jadwal / Time Schedule
  canInputDailyLog: boolean; // Pengisian laporan harian pekerjaan
  canManageMaterial: boolean; // Penerimaan & input stok material
  canManageWorkers: boolean; // Roster & alokasi tenaga kerja
  canManageEquipment: boolean; // Monitoring alat berat
  canConductQCInspection: boolean; // Audit mutu & inspeksi checklist
  canCreatePunchList: boolean; // Penerbitan defect / punch list
  canApproveBAST: boolean; // Pengesahan BAST Serah Terima
  canUploadDocumentation: boolean; // Upload foto dokumentasi progres
  canExportOfficialReports: boolean; // Ekspor laporan PDF / Excel
  canEditProjectBudget: boolean; // Modifikasi RAB & nilai kontrak
  canUploadDocuments: boolean; // Unggah dokumen kontrak, gambar, notulen
  canApproveDocuments: boolean; // Verifikasi & persetujuan dokumen teknis/drawing
  canDeleteDocuments: boolean; // Menghapus dokumen dari repositori proyek
  allowedTabs: ActiveTab[]; // Daftar modul navigasi yang diizinkan untuk diakses
}

export type StakeholderRoleKey = 'Owner' | 'Konsultan' | 'Kontraktor' | 'Viewer';

export interface StakeholderRoleProfile {
  role: StakeholderRoleKey;
  roleName: string; // e.g. "Pemilik Proyek (Owner)", "Konsultan Pengawas / MK", "Kontraktor Pelaksana"
  company: string; // Nama badan usaha / entitas resmi
  personName: string; // Nama personil penanggung jawab + gelar
  position: string; // Jabatan resmi (e.g. Direktur Utama, Team Leader MK, Site Manager)
  email: string;
  phone: string;
  skNumber?: string; // No. SK Penunjukan / Izin Usaha Jasa Konstruksi (IUJK)
  digitalSignatureActive: boolean;
  avatarUrl?: string;
  permissions: RolePermissions;
}

export interface ContractorManagementTeam {
  director: string; // Direktur Utama
  projectManager: string; // Project Manager (PM)
  siteManager: string; // Site Manager (SM) / Kepala Proyek
  qcEngineer: string; // Lead QC Engineer / Pengawas Mutu
  hseOfficer: string; // Ahli K3 Konstruksi / HSE Officer
  estimatorQS: string; // Lead Quantity Surveyor / Estimator RAB
  financeAdmin: string; // Admin Keuangan & Logistik
  siteEngineer?: string; // Site Engineer / Drafter Pelaksana
}

export interface ContractorProfile {
  companyName: string; // Nama Badan Usaha / PT / CV
  brandName?: string; // Nama Merk / Divisi Pelaksana
  address: string; // Alamat Lengkap Kantor
  city: string; // Kota / Kabupaten
  province: string; // Provinsi
  postalCode: string; // Kode Pos
  phone: string; // Nomor Telepon Kantor
  whatsapp?: string; // Nomor WhatsApp Hotline
  email: string; // Email Resmi
  website?: string; // Website Resmi
  npwp: string; // NPWP (Nomor Pokok Wajib Pajak)
  nib: string; // NIB (Nomor Induk Berusaha) OSS
  iujkNumber: string; // No. IUJK / PB-UMKU (Izin Usaha Jasa Konstruksi)
  sbuNumber?: string; // No. Sertifikat Badan Usaha (SBU)
  classification?: string; // Klasifikasi & Kualifikasi (e.g. M1 - BG004)
  logoUrl?: string; // Logo Resmi Kontraktor
  bankName?: string; // Nama Bank
  bankAccountNumber?: string; // Nomor Rekening
  bankAccountHolder?: string; // Atas Nama Rekening
  notes?: string; // Keterangan / Catatan Tambahan
  management: ContractorManagementTeam; // Susunan Nama Tim Manajemen
}

export interface ProjectInfo {
  id: string;
  name: string;
  owner: string;
  location: string;
  contractValue: number; // in IDR, e.g. 22380511369
  startDate: string; // ISO date '2027-01-05'
  targetEndDate: string; // ISO date '2028-01-05'
  status: 'Belum Mulai' | 'Perencanaan' | 'Berjalan' | 'Selesai' | 'Ditunda';
  logoUrl?: string;
  contractNumber: string;
  contractor: string;
  contractorProfile?: ContractorProfile;
  director?: string; // Direktur Utama
  siteManager?: string; // Site Manager / Kepala Proyek
  qcEngineer?: string; // Lead QC Engineer / Pengawas Mutu
  financeAdmin?: string; // Admin Logistik & Keuangan
  inspector?: string; // Konsultan Pengawas / Tamu Pengawas
  consultantMK?: string; // Konsultan Pengawas / Manajemen Konstruksi
  estimator?: string; // Lead Quantity Surveyor / Estimator RAB
  projectManager?: string; // Project Manager Lapangan
}

export type CategoryPekerjaan =
  | 'Persiapan'
  | 'Pondasi'
  | 'Struktur'
  | 'Kolom'
  | 'Balok'
  | 'Lantai'
  | 'Tangga'
  | 'Dinding'
  | 'Atap'
  | 'MEP'
  | 'Finishing'
  | 'Landscape'
  | 'Serah Terima';

export interface WorkItem {
  id: string;
  no: number;
  category: CategoryPekerjaan;
  name: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  bobotPercent: number; // weight % of contract value
  targetProgressPercent: number; // target % at current date
  realizedProgressPercent: number; // actual % progress
  volumeTarget: number;
  volumeRealized: number;
  unit: string;
  status: 'Belum Mulai' | 'Berjalan' | 'Terlambat' | 'Selesai';
  notes: string;
  updatedAt: string;
}

export type PhotoCategory =
  | 'Pondasi'
  | 'Struktur'
  | 'Lantai'
  | 'Atap'
  | 'Arsitektur'
  | 'Finishing'
  | 'MEP'
  | 'Progress Hari Ini';

export interface PhotoItem {
  id: string;
  date: string;
  category: PhotoCategory;
  title: string;
  url: string;
  uploadedBy: string;
  notes?: string;
  storageBucket?: string;
  storagePath?: string;
  mimeType?: string;
  fileSize?: string;
  dailyLogId?: string;
}

export type WeatherCondition = 'Cerah' | 'Berawan' | 'Hujan Gerimis' | 'Hujan Lebat';

export interface DailyLog {
  id: string;
  date: string;
  weather: WeatherCondition;
  workerCount: number;
  mandorName: string;
  activitySummary: string;
  volumeDone: string;
  photos: string[];
  notes: string;
  createdBy: string;
}

export type PaymentTermType = 'DP' | 'Progres' | 'Retensi';
export type PaymentSchemeType = 'DP_PROGRES' | 'PROGRES_ONLY';

export interface PaymentTerm {
  termNumber: number; // 1 to 7
  title: string;
  paymentType?: PaymentTermType;
  paymentScheme?: PaymentSchemeType;
  targetProgressPercent: number; // 0 (DP), 25, 50, 75, 85, 100
  termValuePercent: number; // 25%, 10%, or 5%
  grossValue: number; // nilai bruto termin
  dpDeductionValue?: number; // potongan pengembalian uang muka (DP) per termin
  retentionPercent: number; // 5% or 0%
  retentionValue: number; // potongan retensi (0 jika retensi di pos terpisah)
  netPayableValue: number; // grossValue - dpDeductionValue - retentionValue
  bapReference?: string; // BAP Progres 1..5 / Jaminan Uang Muka / BAST 5
  status: 'Belum Dibayar' | 'Menunggu Approval' | 'Dibayar';
  paymentDate?: string;
  dueDate?: string; // Tanggal target jatuh tempo pembayaran
  invoiceNumber?: string; // Nomor invoice / BAP termin resmi
  proofUrl?: string;
  notes?: string;
  approvedBy?: string;
}

export type MaterialApprovalStatus = 'Menunggu Approval' | 'Disetujui' | 'Ditolak';

export interface MaterialItem {
  id: string;
  name: string;
  volumeTotal: number;
  volumeUsed: number;
  unit: string;
  pricePerUnit: number;
  supplier: string;
  arrivalDate: string;
  usageDate?: string;
  stockRemaining: number;
  minAlertStock: number;
  leadTimeDays?: number;
  dailyBurnRate?: number;
  relatedSectorNos?: number[];
  category?: string;
  barcode?: string;
  batchNumber?: string;
  locationRack?: string;
  // Alur Approval Konsultan MK sebelum masuk gudang & terbit barcode
  approvalStatus?: MaterialApprovalStatus;
  approvedBy?: string;
  approvedAt?: string;
  approvalNotes?: string;
  rejectionReason?: string;
  inspectionDocRef?: string;
  submissionDate?: string;
  submittedBy?: string;
}

export interface MaterialProjection {
  materialId: string;
  materialName: string;
  unit: string;
  pricePerUnit: number;
  supplier: string;
  currentStock: number;
  minAlertStock: number;
  leadTimeDays: number;
  dailyBurnRate: number;
  relatedWorkItemNames: string[];
  relatedSectors: string[];
  avgRemainingProgressPercent: number;
  projectedTotalDemand: number;
  projectedRemainingDemand: number;
  stockDifference: number; // positive = surplus, negative = deficit
  isDeficit: boolean;
  shortageQuantity: number;
  shortageCostIDR: number;
  daysOfStockRemaining: number; // days until stockout at current burn rate
  estimatedStockoutDate: string;
  recommendedOrderDate: string;
  urgencyStatus: 'Kritis' | 'Waspada' | 'Aman';
  urgencyReason: string;
  recommendedOrderQuantity: number;
}

export interface MaterialProjectionConfig {
  speedMultiplier: number; // e.g. 1.0 (normal), 1.25, 1.5 (lembur/rush)
  wasteContingencyPercent: number; // e.g. 5%
  alertThresholdDays: number; // e.g. 14 days
}

export interface WorkerAllocation {
  id: string;
  workerId: string;
  workerName: string;
  workerRole: string;
  workItemId: string;
  workItemName: string;
  workItemCategory?: string;
  allocatedHours: number;
  assignedDate: string;
  targetOutput: number;
  actualOutput: number;
  unit: string;
  status: 'Dalam Pengerjaan' | 'Selesai' | 'Di Bawah Target' | 'Tertunda';
  notes?: string;
  isValidatedByQR?: boolean;
  qrValidatedAt?: string;
}

export interface WorkerItem {
  id: string;
  name: string;
  role: string; // e.g. Mandor, Tukang Batu, Pekerja, Safety
  dailyWage: number;
  daysWorked: number;
  status: 'Aktif' | 'Cuti' | 'Non-Aktif';
  phone?: string;
  qrCode?: string;
}

export interface DailyAttendance {
  id: string;
  date: string;
  workerId: string;
  workerName: string;
  role: string;
  isPresent: boolean;
  overtimeHours: number;
  checkInTime?: string;
  checkOutTime?: string;
  scanMethod?: 'qr_scanner' | 'manual' | 'nfc';
  validatedAllocationId?: string;
  validatedWorkItemName?: string;
  notes?: string;
}

export interface EquipmentItem {
  id: string;
  name: string;
  quantity: number;
  condition: 'Baik' | 'Perlu Maintenance' | 'Rusak';
  operator: string;
  workHoursHM: number;
  lastMaintenance: string;
  notes: string;
  hourlyRate?: number; // Tarif sewa / operasional per jam HM (Rp)
  fuelCostPerHM?: number; // Estimasi biaya solar/BBM per jam HM (Rp)
}

export interface AuditLog {
  id: string;
  timestamp: string;
  userName: string;
  userRole: UserRole;
  action: string;
  details: string;
}

export interface NotificationItem {
  id: string;
  timestamp: string;
  type: 'warning' | 'alert' | 'reminder' | 'info';
  title: string;
  message: string;
  isRead: boolean;
  category?: 'document' | 'system' | 'progress' | 'schedule';
  documentId?: string;
  uploaderRole?: string;
  uploaderName?: string;
}

export interface SCurveDataPoint {
  weekLabel: string;
  date: string;
  targetCumulativePercent: number;
  realizedCumulativePercent: number;
  deviationPercent: number;
}

export type CalendarEventType =
  | 'milestone'
  | 'payment'
  | 'inspection'
  | 'material'
  | 'meeting';

export type CalendarEventStatus = 'Kritis' | 'Mendatang' | 'Selesai' | 'Perlu Perhatian';

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  endDate?: string;
  type: CalendarEventType;
  status: CalendarEventStatus;
  description?: string;
  location?: string;
  assignedRole?: string;
  isCustom?: boolean;
}

export type DocumentCategory =
  | 'contract' // Kontrak, SPK, Addendum, Syarat Teknis
  | 'rks' // Rencana Kerja dan Syarat-Syarat (RKS) & Spesifikasi Teknis
  | 'drawing' // Gambar DED, Shop Drawing, As-Built Drawing
  | 'meeting_minute' // Notulen Rapat PCM, SCM, Site Coordination
  | 'legal_permit'; // IMB/PBG, Amdal, Legalitas, SK

export interface RKSClause {
  number: string;
  title: string;
  standards?: string[]; // e.g. ["SNI 2847:2019", "ASTM C39"]
  content: string;
  subClauses?: {
    code: string;
    text: string;
    requirement?: string;
  }[];
}

export interface RKSChapter {
  id: string;
  chapterNumber: string; // e.g. "BAB I"
  title: string;
  category: 'Administrasi' | 'K3' | 'Struktur' | 'Arsitektur' | 'MEP' | 'Mutu & Serah Terima';
  description: string;
  clauses: RKSClause[];
}

export type DocumentStatus = 'Approved' | 'Review' | 'Draft' | 'Revision';

export type DocumentConfidentiality =
  | 'Semua Pihak (Publik Proyek)'
  | 'Khusus Tripartit (Owner-MK-Kontraktor)'
  | 'Rahasia (Owner & Konsultan MK)';

export interface DocumentReviewNote {
  id: string;
  authorName: string;
  authorRole: UserRole;
  timestamp: string;
  comment: string;
  statusChange?: DocumentStatus;
}

export interface ProjectDocument {
  id: string;
  title: string;
  documentNumber: string;
  category: DocumentCategory;
  fileType: 'pdf' | 'dwg' | 'xlsx' | 'docx' | 'image' | 'png' | 'jpg' | 'jpeg';
  fileSize: string;
  fileName: string;
  fileUrl?: string;
  storageBucket?: string;
  storagePath?: string;
  mimeType?: string;
  uploadDate: string; // YYYY-MM-DD
  uploadedBy: string;
  uploadedByRole: UserRole;
  version: string; // e.g. "v1.0", "Rev.02"
  status: DocumentStatus;
  description: string;
  tags: string[];
  confidentiality: DocumentConfidentiality;
  reviewNotes?: DocumentReviewNote[];
  signatories?: {
    role: StakeholderRoleKey;
    name: string;
    signed: boolean;
    signedAt?: string;
  }[];
}

export interface AuthAccount {
  role: StakeholderRoleKey;
  pin?: string;
  name: string;
  company: string;
  position: string;
  description: string;
  badgeColor: string;
}

export interface AuthSession {
  isAuthenticated: boolean;
  role: StakeholderRoleKey;
  userName: string;
  loginTime: string;
}

export type BASTWorkflowStage =
  | 'draft' // Kontraktor menyusun kelengkapan berkas
  | 'submitted' // Diajukan Kontraktor ke Konsultan MK
  | 'joint_inspection' // Opname Bersama & Pemeriksaan Cacat Mutu (MK)
  | 'mk_recommended' // Lulus evaluasi MK & rekomendasi diterbitkan
  | 'owner_approved' // Disetujui Owner / Pemberi Tugas
  | 'finalized'; // BAST-1 Sah Ditandatangani 3 Pihak (Tripartit)

export interface BASTAttachmentChecklist {
  id: string;
  name: string;
  description: string;
  fileReference?: string;
  isCompleted: boolean;
  verifiedByMK: boolean;
  required: boolean;
}

export interface BASTPunchListItem {
  id: string;
  sectorName: string;
  description: string;
  severity: 'Ringan' | 'Sedang' | 'Kritis';
  deadlineDate: string;
  isResolved: boolean;
  resolvedDate?: string;
  verifiedByMK: boolean;
  photoUrl?: string;
}

export interface BASTSubmissionData {
  submissionId: string;
  submissionNumber: string; // e.g. 042/FGI-KONT/BAST-1/IX/2026
  submissionDate: string;
  targetHandoverDate: string;
  contractorRepresentative: string;
  contractorPosition: string;
  contractorNotes: string;
  stage: BASTWorkflowStage;
  attachments: BASTAttachmentChecklist[];
  punchList: BASTPunchListItem[];
  mkRecommendationLetterNo?: string;
  mkRecommendationDate?: string;
  mkRecommendationNotes?: string;
  mkVerifiedBy?: string;
  ownerApprovalDate?: string;
  ownerApprovalNotes?: string;
  ownerApprovedBy?: string;
  bastNumber: string;
  title?: string;
  scopeDescription?: string;
  contractNominal?: number;
  handoverDate: string;
  maintenancePeriodDays: number;
  maintenanceEndDate: string;
  retentionPercent: number;
  retentionValue: number;
  contractorSignature: {
    signed: boolean;
    name: string;
    signedAt: string;
    signatureData: string;
  };
  mkSignature: {
    signed: boolean;
    name: string;
    signedAt: string;
    signatureData: string;
  };
  ownerSignature: {
    signed: boolean;
    name: string;
    signedAt: string;
    signatureData: string;
  };
  isCompleted: boolean;
}

export type DateRangePreset = 'all' | 'custom' | 'this_month' | 'last_month' | 'this_week' | 'project_period';

export interface PDFCustomExportOptions {
  reportType?: 'Harian' | 'Mingguan' | 'Bulanan' | 'Progress' | 'Termin' | 'Material' | 'Keuangan' | 'RAB' | 'Kurva-S';
  dateRangePreset?: DateRangePreset;
  startDate?: string;
  endDate?: string;
  includePhotos?: boolean;
  photoCategories?: PhotoCategory[];
  maxPhotosPerCategory?: number;
  includePhotoDetails?: boolean;
  includeProjectInfo?: boolean;
  includeDataTable?: boolean;
  includeSummaryStats?: boolean;
  includeSignatures?: boolean;
  signatories?: {
    siteManager?: boolean;
    director?: boolean;
    supervisoryMK?: boolean;
  };
  orientation?: 'portrait' | 'landscape';
  customNotes?: string;
  reportTitle?: string;
}

export type SupplierCategory =
  | 'Beton & Semen'
  | 'Besi & Baja Tulangan'
  | 'Agregat & Pasir'
  | 'Bata Ringan & Mortar'
  | 'MEP & Elektrikal'
  | 'Alat Berat & Safety Tools'
  | 'Finishing & Keramik/Cat'
  | 'Kayu, Bekisting & Perancah';

export interface SupplierPartner {
  id: string;
  name: string;
  category: SupplierCategory;
  picName: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  address: string;
  city: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountHolder?: string;
  npwp?: string;
  top: string; // Term of Payment e.g. "CBD", "NET 14 Hari", "NET 30 Hari", "DP 30% Sisa COD"
  rating: number; // 1-5
  status: 'Aktif' | 'Prioritas' | 'On Hold';
  notes?: string;
  totalOrdersCount?: number;
  totalSpent?: number;
}

export interface SupplierPurchaseOrder {
  id: string;
  poNumber: string; // PO-BKS/2026/09-001
  supplierId: string;
  supplierName: string;
  date: string;
  deliveryDate?: string;
  materialItem: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalAmount: number;
  paymentStatus: 'Belum Lunas' | 'DP Dibayar' | 'Lunas';
  deliveryStatus: 'Draft' | 'Dipesan' | 'Sebagian Terkirim' | 'Diterima Lengkap' | 'Selesai';
  deliveryOrderRef?: string; // No Surat Jalan
  notes?: string;
  signedBy: string;
}

export type ContractorTransactionType = 'Pemasukan' | 'Pengeluaran';

export type ContractorExpenseCategory =
  | 'Penerimaan Termin Owner'
  | 'Modal Awal / Kas Kontraktor'
  | 'Pengadaan Material & Supplier'
  | 'Upah Tenaga Kerja & Mandor'
  | 'Sewa Alat Berat & Solar BBM'
  | 'Operasional Lapangan & Site Office'
  | 'Kasbon Mandor & Subkontraktor'
  | 'K3, Perizinan & Biaya QA/QC';

export interface ContractorTransaction {
  id: string;
  transactionNumber: string; // TRX-BKS/2026/09-001
  date: string;
  type: ContractorTransactionType;
  category: ContractorExpenseCategory;
  description: string;
  amount: number;
  paymentMethod: 'Transfer Bank' | 'Tunai / Kas Kecil' | 'Cek / Bilyet Giro';
  recipientOrPayer: string;
  receiptRef?: string; // No Kuitansi / Bukti Transfer
  approvedBy: string;
  status: 'Terverifikasi' | 'Menunggu Verifikasi' | 'Draf';
  notes?: string;
  poId?: string; // Relasi opsional ke public.purchase_orders(id)
  sourceModule?: 'manual' | 'po' | 'workforce' | 'equipment';
  sourceRefId?: string; // Referensi unik untuk sinkronisasi idempoten
}

export interface LegalSignatureEntry {
  signed: boolean;
  name: string;
  position: string;
  signedAt?: string;
}

export interface ContractDraftData {
  documentNumber: string;
  signedDate: string;
  signedCity: string;
  status: 'Draft' | 'Menunggu Review' | 'Disetujui';
  scopeSummary: string;
  legalBasis: string;
  penaltyRatePerDay: string;
  maxPenaltyPercent: number;
  maintenanceDays: number;
  warrantyNotes: string;
  forceMajeureNotes: string;
  disputeResolution: string;
  ownerAddress: string;
  contractorAddress: string;
  ownerSignature: LegalSignatureEntry;
  contractorSignature: LegalSignatureEntry;
  mkSignature: LegalSignatureEntry;
  updatedAt?: string;
}

export interface SPMKData {
  letterNumber: string;
  issueDate: string;
  contractRef: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  status: 'Draft' | 'Terbit' | 'Diterima Kontraktor';
  openingParagraph: string;
  obligations: string[];
  notes: string;
  ownerSignature: LegalSignatureEntry;
  contractorSignature: LegalSignatureEntry;
  mkSignature: LegalSignatureEntry;
  updatedAt?: string;
}

export interface SPLChecklistItem {
  id: string;
  label: string;
  ready: boolean;
  note?: string;
}

export interface SPLData {
  letterNumber: string;
  handoverDate: string;
  contractRef: string;
  siteLocation: string;
  landArea: string;
  boundaryNorth: string;
  boundarySouth: string;
  boundaryEast: string;
  boundaryWest: string;
  status: 'Draft' | 'Diserahkan' | 'Diverifikasi';
  initialCondition: string;
  checklist: SPLChecklistItem[];
  notes: string;
  ownerSignature: LegalSignatureEntry;
  contractorSignature: LegalSignatureEntry;
  mkSignature: LegalSignatureEntry;
  updatedAt?: string;
}

export type AddendumType =
  | 'CCO (Kerja Tambah/Kurang)'
  | 'Perpanjangan Waktu (EOT)'
  | 'Perubahan Spesifikasi'
  | 'Gabungan (CCO + EOT)';

export type AddendumStatus =
  | 'Draft'
  | 'Diajukan Kontraktor'
  | 'Direview MK'
  | 'Disetujui Owner'
  | 'Ditolak';

export interface AddendumLineItem {
  id: string;
  description: string;
  changeKind: 'Tambah' | 'Kurang';
  volume: number;
  unit: string;
  unitPrice: number;
  sourceType?: 'RAB' | 'WorkItem' | 'Custom';
  sourceRef?: string;
  originalVolume?: number;
  finalVolume?: number;
}

export interface ContractAddendumItem {
  id: string;
  number: string;
  title: string;
  type: AddendumType;
  date: string;
  contractRef: string;
  reason: string;
  items: AddendumLineItem[];
  valueDelta: number; // Positive = tambah, Negative = kurang
  timeDeltaDays: number; // Positive = perpanjangan hari kalender
  previousContractValue: number;
  newContractValue: number;
  previousEndDate: string;
  newEndDate: string;
  status: AddendumStatus;
  recalculateTermin?: boolean;
  appliedToProject?: boolean;
  appliedAt?: string;
  ownerSignature: LegalSignatureEntry;
  contractorSignature: LegalSignatureEntry;
  mkSignature: LegalSignatureEntry;
  notes?: string;
  updatedAt?: string;
}

export interface LegalDocumentsBundle {
  contractDraft: ContractDraftData;
  spmk: SPMKData;
  spl: SPLData;
  addendums?: ContractAddendumItem[];
}

// ============================================================
// K3 / SMKK, INSPEKSI APD & SURAT IZIN KERJA (PTW)
// ============================================================

export type HSEInspectionType =
  | 'Inspeksi APD'
  | 'Inspeksi Area'
  | 'Toolbox Meeting'
  | 'Insiden Kerja'
  | 'Near Miss';

export type HSESeverity = 'Rendah' | 'Sedang' | 'Tinggi' | 'Kritis';

export type HSEInspectionStatus = 'Terbuka' | 'Proses Perbaikan' | 'Selesai';

export interface HSEInspectionItem {
  id: string;
  date: string;
  type: HSEInspectionType;
  location: string;
  title: string;
  description: string;
  apdCompliancePercent?: number;
  severity: HSESeverity;
  status: HSEInspectionStatus;
  inspector: string;
  correctiveAction?: string;
  participantsCount?: number;
  updatedAt?: string;
}

export type PTWWorkType =
  | 'Kerja di Ketinggian'
  | 'Pekerjaan Panas / Las'
  | 'Galian Dalam'
  | 'Listrik Tegangan'
  | 'Angkat Berat / Crane'
  | 'Ruang Terbatas';

export type PTWStatus =
  | 'Draft'
  | 'Diajukan'
  | 'Disetujui MK'
  | 'Aktif'
  | 'Ditutup'
  | 'Ditolak';

export interface PTWChecklistItem {
  id: string;
  label: string;
  checked: boolean;
}

export interface PTWPermitItem {
  id: string;
  number: string;
  workType: PTWWorkType;
  location: string;
  description: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  workersCount: number;
  hazards: string;
  controls: string;
  checklist: PTWChecklistItem[];
  status: PTWStatus;
  requestedBy: string;
  contractorSignature: LegalSignatureEntry;
  mkSignature: LegalSignatureEntry;
  ownerSignature: LegalSignatureEntry;
  updatedAt?: string;
}

export interface HSEDataBundle {
  inspections: HSEInspectionItem[];
  permits: PTWPermitItem[];
  lastIncidentDate?: string;
}

// ============================================================
// RFI (REQUEST FOR INFORMATION) & NCR (NON-CONFORMANCE REPORT)
// ============================================================

export type RFINCRType = 'RFI' | 'NCR';

export type RFINCRPriority = 'Rendah' | 'Sedang' | 'Tinggi' | 'Kritis';

export type RFINCRStatus =
  | 'Terbuka'
  | 'Ditindaklanjuti'
  | 'Menunggu Verifikasi MK'
  | 'Ditutup'
  | 'Ditolak';

export interface RFINCRTicket {
  id: string;
  number: string;
  type: RFINCRType;
  title: string;
  location: string;
  description: string;
  priority: RFINCRPriority;
  status: RFINCRStatus;
  linkedDocId?: string;
  linkedDocTitle?: string;
  linkedWorkItemId?: string;
  linkedWorkItemName?: string;
  raisedBy: string;
  raisedByRole: UserRole;
  assignedTo: string;
  dueDate: string;
  responseText?: string;
  responseBy?: string;
  respondedAt?: string;
  correctiveAction?: string;
  createdAt: string;
  updatedAt?: string;
  closedAt?: string;
}



