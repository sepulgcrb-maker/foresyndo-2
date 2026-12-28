import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ContractorTransaction,
  HSEDataBundle,
  LegalDocumentsBundle,
  PaymentTerm,
  ProjectInfo,
  PTWPermitItem,
  RFINCRTicket,
  WorkItem,
} from '../types';
import { DRAFT_CONTRACT_META } from '../data/contractTermsData';
import {
  calculatePhysicalProgress,
  calculateTargetProgress,
  formatIDR,
  generateSCurveData,
} from './calculations';
import { computeResourceCostBreakdown } from './resourceCostSync';

const NAVY: [number, number, number] = [15, 23, 42];
const SLATE: [number, number, number] = [51, 65, 85];
const MUTED: [number, number, number] = [100, 116, 139];
const BORDER: [number, number, number] = [203, 213, 225];
const BG_LIGHT: [number, number, number] = [248, 250, 252];
const WHITE: [number, number, number] = [255, 255, 255];
const AMBER: [number, number, number] = [217, 119, 6];
const EMERALD: [number, number, number] = [5, 150, 105];
const ROSE: [number, number, number] = [225, 29, 72];
const SKY: [number, number, number] = [2, 132, 199];

const MARGIN_X = 14;

function safeSlug(text: string): string {
  return (text || 'proyek').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48);
}

function fmtDateID(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function drawHeaderBand(
  doc: jsPDF,
  accent: [number, number, number],
  category: string,
  title: string,
  project: ProjectInfo
): number {
  const pw = doc.internal.pageSize.getWidth();
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pw, 28, 'F');
  doc.setFillColor(...accent);
  doc.rect(0, 28, pw, 1.8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(186, 230, 253);
  doc.text(`${category.toUpperCase()}  •  ${project.owner || DRAFT_CONTRACT_META.ownerCompany}`, MARGIN_X, 9.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...WHITE);
  doc.text(title, MARGIN_X, 17.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(226, 232, 240);
  doc.text(
    `${project.name}  |  Kontraktor: ${project.contractor || DRAFT_CONTRACT_META.contractorCompany}`,
    MARGIN_X,
    23.5
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Dicetak: ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`,
    pw - MARGIN_X,
    17.5,
    { align: 'right' }
  );

  return 36;
}

function applyFooters(doc: jsPDF, label: string) {
  const total = doc.getNumberOfPages();
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.2);
    doc.line(MARGIN_X, ph - 12, pw - MARGIN_X, ph - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(label, MARGIN_X, ph - 7.5);
    doc.text(`Halaman ${i} / ${total}`, pw - MARGIN_X, ph - 7.5, { align: 'right' });
  }
}

function drawKPIRow(
  doc: jsPDF,
  y: number,
  cards: Array<{ label: string; value: string; sub?: string; color: [number, number, number] }>
): number {
  const pw = doc.internal.pageSize.getWidth();
  const contentW = pw - MARGIN_X * 2;
  const gap = 3.5;
  const cardW = (contentW - gap * (cards.length - 1)) / cards.length;
  const cardH = 19;

  cards.forEach((c, idx) => {
    const x = MARGIN_X + idx * (cardW + gap);
    doc.setFillColor(...BG_LIGHT);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, cardW, cardH, 1.5, 1.5, 'FD');
    doc.setFillColor(...c.color);
    doc.rect(x, y, 1.5, cardH, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...MUTED);
    doc.text(c.label.toUpperCase(), x + 4, y + 5.2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...NAVY);
    doc.text(c.value, x + 4, y + 12.2);
    if (c.sub) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...SLATE);
      doc.text(c.sub, x + 4, y + 16.5);
    }
  });

  return y + cardH + 6;
}

/**
 * Ekspor PDF Resmi: Laporan K3 / SMKK, Inspeksi APD & Surat Izin Kerja (PTW)
 */
export function generateHSEPDF(project: ProjectInfo, hseData: HSEDataBundle) {
  const doc = new jsPDF('p', 'mm', 'a4');
  let y = drawHeaderBand(doc, AMBER, 'Laporan K3 / SMKK', 'REKAP K3, INSPEKSI APD & IZIN KERJA (PTW)', project);

  const inspections = hseData.inspections || [];
  const permits = hseData.permits || [];
  const apdEntries = inspections.filter((i) => typeof i.apdCompliancePercent === 'number');
  const avgApd = apdEntries.length
    ? Math.round(apdEntries.reduce((s, i) => s + (i.apdCompliancePercent || 0), 0) / apdEntries.length)
    : 100;
  const openIncidents = inspections.filter(
    (i) => (i.type === 'Insiden Kerja' || i.type === 'Near Miss') && i.status !== 'Selesai'
  ).length;
  const activePermits = permits.filter((p) => p.status === 'Aktif' || p.status === 'Disetujui MK').length;

  const baseDate = hseData.lastIncidentDate || project.startDate || new Date().toISOString().split('T')[0];
  const zeroAccidentDays = Math.max(
    0,
    Math.floor((Date.now() - new Date(`${baseDate}T00:00:00`).getTime()) / 86400000)
  );

  y = drawKPIRow(doc, y, [
    { label: 'Zero Accident', value: `${zeroAccidentDays} Hari`, sub: `Sejak ${fmtDateID(baseDate)}`, color: EMERALD },
    { label: 'Kepatuhan APD', value: `${avgApd}%`, sub: `${apdEntries.length} inspeksi APD`, color: SKY },
    { label: 'PTW Aktif / Disetujui', value: String(activePermits), sub: `Total ${permits.length} izin`, color: AMBER },
    { label: 'Insiden / Near Miss', value: String(openIncidents), sub: 'Status belum selesai', color: openIncidents > 0 ? ROSE : EMERALD },
  ]);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...NAVY);
  doc.text('A. LOG INSPEKSI K3, APD, TOOLBOX MEETING & INSIDEN', MARGIN_X, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 2.3, textColor: SLATE, lineColor: BORDER, lineWidth: 0.2 },
    headStyles: { fillColor: NAVY, textColor: WHITE, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: BG_LIGHT },
    head: [['Tanggal', 'Jenis', 'Temuan / Aktivitas', 'Lokasi', 'APD', 'Risiko', 'Status']],
    body: inspections.length
      ? inspections.map((it) => [
          fmtDateID(it.date),
          it.type,
          it.title,
          it.location,
          it.apdCompliancePercent !== undefined ? `${it.apdCompliancePercent}%` : '-',
          it.severity,
          it.status,
        ])
      : [['-', '-', 'Belum ada log inspeksi K3 tercatat.', '-', '-', '-', '-']],
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 26 },
      2: { cellWidth: 'auto', fontStyle: 'bold', textColor: NAVY },
      3: { cellWidth: 24 },
      4: { cellWidth: 12, halign: 'center' },
      5: { cellWidth: 16, halign: 'center' },
      6: { cellWidth: 22, halign: 'center' },
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY || y + 25) + 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...NAVY);
  doc.text('B. DAFTAR SURAT IZIN KERJA (PERMIT TO WORK / PTW)', MARGIN_X, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 2.3, textColor: SLATE, lineColor: BORDER, lineWidth: 0.2 },
    headStyles: { fillColor: NAVY, textColor: WHITE, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: BG_LIGHT },
    head: [['Nomor PTW', 'Jenis Pekerjaan', 'Lokasi', 'Masa Berlaku', 'Pekerja', 'Status']],
    body: permits.length
      ? permits.map((p) => [
          p.number,
          p.workType,
          p.location,
          `${fmtDateID(p.startDate)} (${p.startTime}-${p.endTime})`,
          String(p.workersCount),
          p.status,
        ])
      : [['-', '-', 'Belum ada surat izin kerja (PTW) tercatat.', '-', '-', '-']],
    columnStyles: {
      0: { cellWidth: 32, fontStyle: 'bold', textColor: NAVY },
      1: { cellWidth: 34 },
      2: { cellWidth: 'auto' },
      3: { cellWidth: 36 },
      4: { cellWidth: 14, halign: 'center' },
      5: { cellWidth: 22, halign: 'center' },
    },
  });

  applyFooters(doc, `Laporan K3 / SMKK & PTW — ${project.name}`);
  doc.save(`Laporan_K3_SMKK_PTW_${safeSlug(project.name)}.pdf`);
}

/**
 * Ekspor PDF Resmi: Rekap Tiket RFI & NCR (Kontrol Mutu & Dokumen)
 */
export function generateRFINCRPDF(project: ProjectInfo, tickets: RFINCRTicket[]) {
  const doc = new jsPDF('p', 'mm', 'a4');
  let y = drawHeaderBand(doc, SKY, 'Kontrol Mutu & Teknis', 'REKAP TIKET RFI & NCR PROYEK', project);

  const rfiCount = tickets.filter((t) => t.type === 'RFI').length;
  const ncrCount = tickets.filter((t) => t.type === 'NCR').length;
  const openCount = tickets.filter((t) => t.status !== 'Ditutup' && t.status !== 'Ditolak').length;
  const closedCount = tickets.filter((t) => t.status === 'Ditutup').length;

  y = drawKPIRow(doc, y, [
    { label: 'Total Tiket', value: String(tickets.length), sub: 'RFI & NCR tercatat', color: SKY },
    { label: 'Total RFI', value: String(rfiCount), sub: 'Request for Information', color: [79, 70, 229] },
    { label: 'Total NCR', value: String(ncrCount), sub: 'Non-Conformance Report', color: ROSE },
    { label: 'Terbuka / Selesai', value: `${openCount} / ${closedCount}`, sub: 'Status tindak lanjut', color: EMERALD },
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'grid',
    styles: { fontSize: 7.3, cellPadding: 2.3, textColor: SLATE, lineColor: BORDER, lineWidth: 0.2 },
    headStyles: { fillColor: NAVY, textColor: WHITE, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: BG_LIGHT },
    head: [['No. Tiket', 'Jenis', 'Judul & Referensi Dokumen', 'Prioritas', 'Target', 'Status', 'Respon MK / Tindakan']],
    body: tickets.length
      ? tickets.map((t) => [
          t.number,
          t.type,
          `${t.title}${t.linkedDocTitle ? `\n[Dok: ${t.linkedDocTitle}]` : ''}`,
          t.priority,
          fmtDateID(t.dueDate),
          t.status,
          t.responseText || t.correctiveAction || '-',
        ])
      : [['-', '-', 'Belum ada tiket RFI / NCR tercatat.', '-', '-', '-', '-']],
    columnStyles: {
      0: { cellWidth: 25, fontStyle: 'bold', textColor: NAVY },
      1: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
      2: { cellWidth: 46 },
      3: { cellWidth: 15, halign: 'center' },
      4: { cellWidth: 19 },
      5: { cellWidth: 24, halign: 'center' },
      6: { cellWidth: 'auto' },
    },
  });

  applyFooters(doc, `Rekap RFI & NCR — ${project.name}`);
  doc.save(`Laporan_RFI_NCR_${safeSlug(project.name)}.pdf`);
}

export function computeEVMMetrics(
  project: ProjectInfo,
  workItems: WorkItem[],
  contractorTransactions: ContractorTransaction[],
  paymentTerms: PaymentTerm[]
) {
  const bac = Math.max(0, Number(project.contractValue) || 0);
  const targetPct = calculateTargetProgress(workItems);
  const realizedPct = calculatePhysicalProgress(workItems);
  const pv = Math.round((bac * targetPct) / 100);
  const ev = Math.round((bac * realizedPct) / 100);

  const expenseSum = (contractorTransactions || [])
    .filter((t) => t.type === 'Pengeluaran')
    .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  const paidTerminSum = (paymentTerms || [])
    .filter((t) => t.status === 'Dibayar')
    .reduce((sum, t) => sum + (Number(t.grossValue) || Number(t.netPayableValue) || 0), 0);

  const acSource: 'transactions' | 'termin' = expenseSum > 0 ? 'transactions' : 'termin';
  const ac = expenseSum > 0 ? expenseSum : paidTerminSum;
  const acBreakdown = computeResourceCostBreakdown(contractorTransactions || []);

  const sv = ev - pv;
  const cv = ev - ac;
  const spi = pv > 0 ? ev / pv : 1;
  const cpi = ac > 0 ? ev / ac : 1;
  const eac = cpi > 0 ? Math.round(bac / cpi) : bac;
  const etc = Math.max(0, eac - ac);
  const vac = bac - eac;

  return { bac, targetPct, realizedPct, pv, ev, ac, acSource, acBreakdown, sv, cv, spi, cpi, eac, etc, vac };
}

/**
 * Ekspor PDF Resmi: Analisis Earned Value Management (EVM) & Kurva S Biaya
 */
export function generateEVMPDF(
  project: ProjectInfo,
  workItems: WorkItem[],
  contractorTransactions: ContractorTransaction[],
  paymentTerms: PaymentTerm[]
) {
  const doc = new jsPDF('p', 'mm', 'a4');
  let y = drawHeaderBand(doc, EMERALD, 'Analisis Kinerja Biaya & Jadwal', 'LAPORAN EARNED VALUE MANAGEMENT (EVM)', project);

  const m = computeEVMMetrics(project, workItems, contractorTransactions, paymentTerms);

  y = drawKPIRow(doc, y, [
    { label: 'BAC (Nilai Kontrak)', value: formatIDR(m.bac), sub: 'Anggaran total proyek', color: NAVY },
    { label: 'PV (Rencana)', value: formatIDR(m.pv), sub: `Target ${m.targetPct.toFixed(1)}%`, color: SKY },
    { label: 'EV (Nilai Hasil)', value: formatIDR(m.ev), sub: `Realisasi ${m.realizedPct.toFixed(1)}%`, color: EMERALD },
    {
      label: 'AC (Biaya Aktual)',
      value: formatIDR(m.ac),
      sub: m.acSource === 'transactions' ? 'Dari arus kas aktual' : 'Dari termin dibayar',
      color: AMBER,
    },
  ]);

  y = drawKPIRow(doc, y, [
    { label: 'SPI (Indeks Jadwal)', value: m.spi.toFixed(2), sub: m.spi >= 1 ? 'Lebih Cepat / Sesuai' : 'Terlambat', color: m.spi >= 1 ? EMERALD : ROSE },
    { label: 'CPI (Indeks Biaya)', value: m.cpi.toFixed(2), sub: m.cpi >= 1 ? 'Efisien / Hemat' : 'Melebihi Anggaran', color: m.cpi >= 1 ? EMERALD : ROSE },
    { label: 'EAC (Prediksi Akhir)', value: formatIDR(m.eac), sub: `ETC: ${formatIDR(m.etc)}`, color: SKY },
    { label: 'VAC (Varians Akhir)', value: `${m.vac >= 0 ? '+' : '-'}${formatIDR(Math.abs(m.vac))}`, sub: m.vac >= 0 ? 'Proyeksi surplus' : 'Proyeksi defisit', color: m.vac >= 0 ? EMERALD : ROSE },
  ]);

  const series = generateSCurveData(workItems);
  const lastRealIdx = series.reduce((acc, s, idx) => (s.realizedCumulativePercent !== undefined ? idx : acc), 0);

  if (m.acSource === 'transactions') {
    const tot = Math.max(1, m.acBreakdown.totalOutflow);
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X },
      theme: 'grid',
      styles: { fontSize: 7.4, cellPadding: 2.2, textColor: SLATE, lineColor: BORDER, lineWidth: 0.2 },
      headStyles: { fillColor: [15, 118, 110], textColor: WHITE, fontStyle: 'bold' },
      head: [['Komponen Biaya Aktual (AC)', 'Nilai Tercatat (Rp)', 'Porsi (%)']],
      body: [
        ['Material & PO Supplier', formatIDR(m.acBreakdown.materialAndPO), `${((m.acBreakdown.materialAndPO / tot) * 100).toFixed(1)}%`],
        ['Upah Tenaga Kerja & Mandor', formatIDR(m.acBreakdown.labor), `${((m.acBreakdown.labor / tot) * 100).toFixed(1)}%`],
        ['Sewa Alat Berat & BBM', formatIDR(m.acBreakdown.equipment), `${((m.acBreakdown.equipment / tot) * 100).toFixed(1)}%`],
        ['Operasional, K3 & Lainnya', formatIDR(m.acBreakdown.overheadAndOther), `${((m.acBreakdown.overheadAndOther / tot) * 100).toFixed(1)}%`],
      ],
      columnStyles: {
        1: { halign: 'right', fontStyle: 'bold' },
        2: { halign: 'right' },
      },
    });
    y = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY
      ? ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable!.finalY + 6)
      : y + 28;
  }

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 2.2, textColor: SLATE, lineColor: BORDER, lineWidth: 0.2 },
    headStyles: { fillColor: NAVY, textColor: WHITE, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: BG_LIGHT },
    head: [['Periode', 'Tanggal', 'Target (%)', 'PV (Rp)', 'Realisasi (%)', 'EV (Rp)', 'Estimasi AC (Rp)']],
    body: series
      .filter((_, idx) => idx % 3 === 0 || idx === series.length - 1 || idx === lastRealIdx)
      .map((pt) => {
        const pvRow = Math.round((m.bac * pt.targetCumulativePercent) / 100);
        const evRow =
          pt.realizedCumulativePercent !== undefined
            ? Math.round((m.bac * pt.realizedCumulativePercent) / 100)
            : null;
        const acRow =
          evRow !== null && m.realizedPct > 0
            ? Math.round((m.ac * (pt.realizedCumulativePercent || 0)) / m.realizedPct)
            : null;
        return [
          pt.weekLabel,
          fmtDateID(pt.date),
          `${pt.targetCumulativePercent.toFixed(1)}%`,
          formatIDR(pvRow),
          pt.realizedCumulativePercent !== undefined ? `${pt.realizedCumulativePercent.toFixed(1)}%` : '-',
          evRow !== null ? formatIDR(evRow) : '-',
          acRow !== null ? formatIDR(acRow) : '-',
        ];
      }),
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
    },
  });

  applyFooters(doc, `Laporan Analisis EVM — ${project.name}`);
  doc.save(`Laporan_EVM_Kurva_S_Biaya_${safeSlug(project.name)}.pdf`);
}

export interface ExecutiveBoardPackOptions {
  includeEVM?: boolean;
  includeTermin?: boolean;
  includeK3?: boolean;
  includeRfiNcr?: boolean;
  activeTicketsOnly?: boolean;
  executiveNotes?: string;
}

/**
 * Ekspor PDF Ringkasan Eksekutif Gabungan (Board Pack PDF)
 * Menggabungkan Progres Fisik, EVM & Komposisi Biaya, Termin, Addendum/CCO, K3/PTW, dan RFI/NCR.
 */
export function generateExecutiveBoardPackPDF(
  project: ProjectInfo,
  workItems: WorkItem[],
  paymentTerms: PaymentTerm[],
  contractorTransactions: ContractorTransaction[] = [],
  legalDocuments?: LegalDocumentsBundle,
  hseData?: HSEDataBundle,
  rfiNcrTickets: RFINCRTicket[] = [],
  options: ExecutiveBoardPackOptions = {}
) {
  const {
    includeEVM = true,
    includeTermin = true,
    includeK3 = true,
    includeRfiNcr = true,
    activeTicketsOnly = true,
    executiveNotes,
  } = options;

  const doc = new jsPDF('p', 'mm', 'a4');
  let y = drawHeaderBand(
    doc,
    SKY,
    'Executive Board Pack',
    'RINGKASAN EKSEKUTIF GABUNGAN PROYEK',
    project
  );

  const m = computeEVMMetrics(project, workItems, contractorTransactions, paymentTerms);
  const deviasi = Number((m.realizedPct - m.targetPct).toFixed(2));
  const addendums = legalDocuments?.addendums || [];
  const approvedAddendums = addendums.filter((a) => a.status === 'Disetujui Owner');
  const addValDelta = approvedAddendums.reduce((s, a) => s + (a.valueDelta || 0), 0);
  const addTimeDelta = approvedAddendums.reduce((s, a) => s + (a.timeDeltaDays || 0), 0);

  const inspections = hseData?.inspections || [];
  const permits = hseData?.permits || [];
  const apdEntries = inspections.filter((i) => typeof i.apdCompliancePercent === 'number');
  const avgApd = apdEntries.length
    ? Math.round(apdEntries.reduce((s, i) => s + (i.apdCompliancePercent || 0), 0) / apdEntries.length)
    : 100;
  const baseDate = hseData?.lastIncidentDate || project.startDate || new Date().toISOString().split('T')[0];
  const zeroAccidentDays = Math.max(
    0,
    Math.floor((Date.now() - new Date(`${baseDate}T00:00:00`).getTime()) / 86400000)
  );
  const openIncidents = inspections.filter(
    (i) => (i.type === 'Insiden Kerja' || i.type === 'Near Miss') && i.status !== 'Selesai'
  ).length;
  const pendingPtw = permits.filter((p) => p.status === 'Draft' || p.status === 'Diajukan').length;
  const activePtw = permits.filter((p) => p.status === 'Aktif' || p.status === 'Disetujui MK').length;

  const openRfi = rfiNcrTickets.filter((t) => t.type === 'RFI' && t.status !== 'Ditutup' && t.status !== 'Ditolak').length;
  const openNcr = rfiNcrTickets.filter((t) => t.type === 'NCR' && t.status !== 'Ditutup' && t.status !== 'Ditolak').length;
  const paidTerminTotal = paymentTerms
    .filter((t) => t.status === 'Dibayar')
    .reduce((s, t) => s + (t.netPayableValue || t.grossValue || 0), 0);

  // Executive KPI Row
  const kpiCards = [
    {
      label: 'Progres Fisik',
      value: `${m.realizedPct.toFixed(1)}%`,
      sub: `Target ${m.targetPct.toFixed(1)}% (${deviasi >= 0 ? '+' : ''}${deviasi}%)`,
      color: deviasi >= 0 ? EMERALD : ROSE,
    },
  ];
  if (includeEVM) {
    kpiCards.push({
      label: 'SPI / CPI (EVM)',
      value: `${m.spi.toFixed(2)} / ${m.cpi.toFixed(2)}`,
      sub: m.spi >= 1 && m.cpi >= 1 ? 'Sehat & Efisien' : 'Perlu Evaluasi',
      color: m.spi >= 1 && m.cpi >= 1 ? EMERALD : AMBER,
    });
  }
  if (includeK3) {
    kpiCards.push({
      label: 'Zero Accident',
      value: `${zeroAccidentDays} Hari`,
      sub: `APD ${avgApd}% • PTW Aktif ${activePtw}`,
      color: EMERALD,
    });
  }
  if (includeRfiNcr) {
    kpiCards.push({
      label: 'RFI / NCR Terbuka',
      value: `${openRfi} / ${openNcr}`,
      sub: `Total tiket: ${rfiNcrTickets.length}`,
      color: openNcr > 0 ? ROSE : SKY,
    });
  }
  y = drawKPIRow(doc, y, kpiCards);

  if (executiveNotes && executiveNotes.trim()) {
    const contentW = doc.internal.pageSize.getWidth() - MARGIN_X * 2;
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(MARGIN_X, y, contentW, 13, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...NAVY);
    doc.text('Catatan Pengantar Eksekutif:', MARGIN_X + 3, y + 4.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...SLATE);
    const wrapped = doc.splitTextToSize(executiveNotes.trim(), contentW - 6).slice(0, 2);
    doc.text(wrapped, MARGIN_X + 3, y + 8.5);
    y += 17;
  }

  let sectionNo = 1;
  const ensureSpace = (minRemaining = 36) => {
    if (y > 297 - minRemaining) {
      doc.addPage();
      y = 20;
    }
  };

  // Section: EVM & Addendum
  if (includeEVM) {
    ensureSpace(55);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...NAVY);
    doc.text(`${sectionNo++}. KINERJA KEUANGAN, EVM & ADDENDUM KONTRAK`, MARGIN_X, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X },
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2.2, textColor: SLATE, lineColor: BORDER, lineWidth: 0.2 },
      headStyles: { fillColor: NAVY, textColor: WHITE, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: BG_LIGHT },
      head: [['Indikator', 'Nilai / Metrik', 'Keterangan']],
      body: [
        ['Nilai Kontrak (BAC)', formatIDR(m.bac), `Periode: ${fmtDateID(project.startDate)} s/d ${fmtDateID(project.targetEndDate)}`],
        ['Planned Value (PV)', formatIDR(m.pv), `Bobot rencana ${m.targetPct.toFixed(2)}%`],
        ['Earned Value (EV)', formatIDR(m.ev), `Bobot realisasi ${m.realizedPct.toFixed(2)}%`],
        ['Actual Cost (AC)', formatIDR(m.ac), m.acSource === 'transactions' ? 'Dari arus kas pengeluaran proyek' : 'Dari akumulasi termin dibayar'],
        ['SPI / CPI', `${m.spi.toFixed(2)}  /  ${m.cpi.toFixed(2)}`, `SV: ${m.sv >= 0 ? '+' : '-'}${formatIDR(Math.abs(m.sv))} | CV: ${m.cv >= 0 ? '+' : '-'}${formatIDR(Math.abs(m.cv))}`],
        ['EAC / VAC', `${formatIDR(m.eac)}  (${m.vac >= 0 ? '+' : '-'}${formatIDR(Math.abs(m.vac))})`, m.vac >= 0 ? 'Proyeksi surplus anggaran' : 'Proyeksi defisit anggaran'],
        ['Termin Dibayar', formatIDR(paidTerminTotal), `${paymentTerms.filter((t) => t.status === 'Dibayar').length} dari ${paymentTerms.length} tahap termin`],
        ['Addendum & CCO', `${approvedAddendums.length} Disetujui / ${addendums.length} Total`, `Nilai: ${addValDelta >= 0 ? '+' : '-'}${formatIDR(Math.abs(addValDelta))} | EOT: ${addTimeDelta >= 0 ? '+' : ''}${addTimeDelta} hari`],
      ],
      columnStyles: { 0: { cellWidth: 44, fontStyle: 'bold', textColor: NAVY }, 1: { cellWidth: 62, fontStyle: 'bold' } },
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    y = ((doc as any).lastAutoTable?.finalY || y + 36) + 5;

    if (m.acSource === 'transactions') {
      ensureSpace(38);
      const tot = Math.max(1, m.acBreakdown.totalOutflow);
      autoTable(doc, {
        startY: y,
        margin: { left: MARGIN_X, right: MARGIN_X },
        theme: 'grid',
        styles: { fontSize: 7.2, cellPadding: 2, textColor: SLATE, lineColor: BORDER, lineWidth: 0.2 },
        headStyles: { fillColor: [15, 118, 110], textColor: WHITE, fontStyle: 'bold' },
        head: [['Komposisi Biaya Aktual (AC) per Sumber Daya', 'Nominal (Rp)', 'Porsi (%)']],
        body: [
          ['Material & PO Supplier', formatIDR(m.acBreakdown.materialAndPO), `${((m.acBreakdown.materialAndPO / tot) * 100).toFixed(1)}%`],
          ['Upah Tenaga Kerja & Mandor', formatIDR(m.acBreakdown.labor), `${((m.acBreakdown.labor / tot) * 100).toFixed(1)}%`],
          ['Sewa Alat Berat & BBM', formatIDR(m.acBreakdown.equipment), `${((m.acBreakdown.equipment / tot) * 100).toFixed(1)}%`],
          ['Operasional, K3 & Lainnya', formatIDR(m.acBreakdown.overheadAndOther), `${((m.acBreakdown.overheadAndOther / tot) * 100).toFixed(1)}%`],
        ],
        columnStyles: { 1: { halign: 'right', fontStyle: 'bold' }, 2: { halign: 'right', cellWidth: 22 } },
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      y = ((doc as any).lastAutoTable?.finalY || y + 26) + 7;
    } else {
      y += 2;
    }
  }

  // Section: Status Termin
  if (includeTermin) {
    ensureSpace(40);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...NAVY);
    doc.text(`${sectionNo++}. RINGKASAN PEMBAYARAN TERMIN`, MARGIN_X, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X },
      theme: 'grid',
      styles: { fontSize: 7.3, cellPadding: 2.1, textColor: SLATE, lineColor: BORDER, lineWidth: 0.2 },
      headStyles: { fillColor: NAVY, textColor: WHITE, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: BG_LIGHT },
      head: [['Tahap', 'Target Progres', 'Bobot', 'Nilai Netto', 'Status']],
      body: paymentTerms.map((t) => [
        t.title,
        `${t.targetProgressPercent}%`,
        `${t.termValuePercent}%`,
        formatIDR(t.netPayableValue || t.grossValue),
        t.status,
      ]),
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    y = ((doc as any).lastAutoTable?.finalY || y + 26) + 7;
  }

  // Section: K3 & PTW
  if (includeK3) {
    ensureSpace(45);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...NAVY);
    doc.text(`${sectionNo++}. RINGKASAN K3 / SMKK & IZIN KERJA (PTW)`, MARGIN_X, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X },
      theme: 'grid',
      styles: { fontSize: 7.3, cellPadding: 2.1, textColor: SLATE, lineColor: BORDER, lineWidth: 0.2 },
      headStyles: { fillColor: AMBER, textColor: NAVY, fontStyle: 'bold' },
      head: [['Zero Accident', 'Kepatuhan APD', 'PTW Aktif', 'PTW Pending', 'Insiden Terbuka']],
      body: [[`${zeroAccidentDays} Hari`, `${avgApd}%`, String(activePtw), String(pendingPtw), String(openIncidents)]],
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    y = ((doc as any).lastAutoTable?.finalY || y + 16) + 4;

    const recentInspections = inspections.slice(0, 6);
    if (recentInspections.length > 0) {
      ensureSpace(32);
      autoTable(doc, {
        startY: y,
        margin: { left: MARGIN_X, right: MARGIN_X },
        theme: 'grid',
        styles: { fontSize: 7.0, cellPadding: 1.9, textColor: SLATE, lineColor: BORDER, lineWidth: 0.2 },
        headStyles: { fillColor: NAVY, textColor: WHITE, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: BG_LIGHT },
        head: [['Tanggal', 'Jenis Log K3', 'Uraian', 'APD', 'Status']],
        body: recentInspections.map((i) => [
          fmtDateID(i.date),
          i.type,
          i.title,
          typeof i.apdCompliancePercent === 'number' ? `${i.apdCompliancePercent}%` : '-',
          i.status,
        ]),
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      y = ((doc as any).lastAutoTable?.finalY || y + 20) + 4;
    }

    const featuredPermits = permits.filter((p) => p.status !== 'Ditutup' && p.status !== 'Ditolak').slice(0, 6);
    if (featuredPermits.length > 0) {
      ensureSpace(32);
      autoTable(doc, {
        startY: y,
        margin: { left: MARGIN_X, right: MARGIN_X },
        theme: 'grid',
        styles: { fontSize: 7.0, cellPadding: 1.9, textColor: SLATE, lineColor: BORDER, lineWidth: 0.2 },
        headStyles: { fillColor: NAVY, textColor: WHITE, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: BG_LIGHT },
        head: [['No. PTW', 'Pekerjaan & Lokasi', 'Periode', 'Status']],
        body: featuredPermits.map((p) => [
          p.number,
          `${p.workType} — ${p.location}`,
          `${fmtDateID(p.startDate)} s/d ${fmtDateID(p.endDate)}`,
          p.status,
        ]),
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      y = ((doc as any).lastAutoTable?.finalY || y + 20) + 7;
    } else {
      y += 3;
    }
  }

  // Section: RFI & NCR
  if (includeRfiNcr) {
    ensureSpace(40);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...NAVY);
    doc.text(
      `${sectionNo++}. DAFTAR RFI & NCR ${activeTicketsOnly ? 'AKTIF (PRIORITAS TINDAK LANJUT)' : 'LENGKAP'}`,
      MARGIN_X,
      y
    );
    y += 3;

    const filteredTickets = activeTicketsOnly
      ? rfiNcrTickets.filter((t) => t.status !== 'Ditutup' && t.status !== 'Ditolak')
      : rfiNcrTickets;

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X },
      theme: 'grid',
      styles: { fontSize: 7.1, cellPadding: 2, textColor: SLATE, lineColor: BORDER, lineWidth: 0.2 },
      headStyles: { fillColor: NAVY, textColor: WHITE, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: BG_LIGHT },
      head: [['Nomor', 'Jenis', 'Judul', 'Prioritas', 'Target', 'Status']],
      body: filteredTickets.length
        ? filteredTickets.slice(0, 20).map((t) => [t.number, t.type, t.title, t.priority, fmtDateID(t.dueDate), t.status])
        : [['-', '-', 'Tidak ada tiket RFI atau NCR yang sesuai filter.', '-', '-', 'Bersih']],
    });
  }

  applyFooters(doc, `Executive Board Pack — ${project.name}  |  Kontraktor: ${project.contractor}`);
  doc.save(`Executive_Board_Pack_${safeSlug(project.name)}.pdf`);
}

function drawPTWPermitPage(
  doc: jsPDF,
  project: ProjectInfo,
  permit: PTWPermitItem
) {
  let y = drawHeaderBand(
    doc,
    AMBER,
    `Surat Izin Kerja (PTW) — ${permit.status}`,
    `PERMIT TO WORK: ${permit.number}`,
    project
  );

  const pageW = doc.internal.pageSize.getWidth();
  const contentW = pageW - MARGIN_X * 2;

  // Identity & Validity Table
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'grid',
    styles: { fontSize: 7.7, cellPadding: 2.5, textColor: SLATE, lineColor: BORDER, lineWidth: 0.2 },
    headStyles: { fillColor: NAVY, textColor: WHITE, fontStyle: 'bold' },
    head: [['Atribut Izin Kerja', 'Detail Resmi']],
    body: [
      ['Nomor PTW', permit.number],
      ['Jenis Pekerjaan Berisiko', permit.workType],
      ['Lokasi / Area Kerja', permit.location || '-'],
      ['Uraian Pekerjaan', permit.description || '-'],
      [
        'Masa Berlaku',
        `${fmtDateID(permit.startDate)} s/d ${fmtDateID(permit.endDate)} (${permit.startTime || '08:00'} - ${permit.endTime || '17:00'} WIB)`,
      ],
      ['Jumlah Pekerja Terlibat', `${permit.workersCount || 0} orang`],
      ['Pemohon / Penanggung Jawab', permit.requestedBy || '-'],
      ['Status Persetujuan', permit.status],
    ],
    columnStyles: {
      0: { cellWidth: 52, fontStyle: 'bold', textColor: NAVY, fillColor: BG_LIGHT },
      1: { cellWidth: 'auto' },
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY || y + 58) + 6;

  // Hazards & Controls
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...NAVY);
  doc.text('1. IDENTIFIKASI BAHAYA & PENGENDALIAN RISIKO (HIRADC)', MARGIN_X, y);
  y += 2.5;

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2.6, textColor: SLATE, lineColor: BORDER, lineWidth: 0.2 },
    headStyles: { fillColor: AMBER, textColor: NAVY, fontStyle: 'bold' },
    head: [['Potensi Bahaya / Risiko Kerja', 'Tindakan Pengendalian & Mitigasi K3']],
    body: [[permit.hazards || '-', permit.controls || '-']],
    columnStyles: {
      0: { cellWidth: contentW / 2 },
      1: { cellWidth: contentW / 2 },
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY || y + 26) + 6;

  // Safety Checklist
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...NAVY);
  doc.text('2. CHECKLIST VERIFIKASI KESELAMATAN SEBELUM BEKERJA', MARGIN_X, y);
  y += 2.5;

  const checklistRows =
    permit.checklist && permit.checklist.length > 0
      ? permit.checklist.map((item, idx) => [
          String(idx + 1),
          item.label,
          item.checked ? 'YA / AMAN' : 'BELUM',
        ])
      : [['1', 'Verifikasi APD lengkap, kondisi area aman, dan briefing K3 selesai.', '_____']];

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 2.2, textColor: SLATE, lineColor: BORDER, lineWidth: 0.2 },
    headStyles: { fillColor: NAVY, textColor: WHITE, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: BG_LIGHT },
    head: [['No.', 'Poin Pemeriksaan Keselamatan (SMKK)', 'Verifikasi']],
    body: checklistRows,
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 28, halign: 'center', fontStyle: 'bold' },
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY || y + 36) + 9;

  if (y > 235) {
    doc.addPage();
    y = 24;
  }

  // Tripartite Signature Block
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...NAVY);
  doc.text('3. PENGESAHAN & TANDA TANGAN TRIPARTIT', MARGIN_X, y);
  y += 4;

  const sigCols = [
    {
      role: 'Diajukan Oleh (Kontraktor)',
      entry: permit.contractorSignature,
      fallback: project.contractor,
    },
    {
      role: 'Diverifikasi Oleh (Konsultan MK)',
      entry: permit.mkSignature,
      fallback: project.consultantMK,
    },
    {
      role: 'Diketahui Oleh (Owner / Direktur)',
      entry: permit.ownerSignature,
      fallback: project.director,
    },
  ];
  const colW = (contentW - 8) / 3;

  sigCols.forEach((col, i) => {
    const x = MARGIN_X + i * (colW + 4);
    doc.setDrawColor(...BORDER);
    doc.setFillColor(...BG_LIGHT);
    doc.roundedRect(x, y, colW, 38, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.9);
    doc.setTextColor(...NAVY);
    doc.text(col.role, x + colW / 2, y + 5.5, { align: 'center' });

    if (col.entry?.signed) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...EMERALD);
      doc.text('TERTANDATANGANI DIGITAL', x + colW / 2, y + 18, { align: 'center' });
      if (col.entry.signedAt) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.2);
        doc.setTextColor(...MUTED);
        doc.text(fmtDateID(col.entry.signedAt.split('T')[0]), x + colW / 2, y + 22, { align: 'center' });
      }
    } else {
      doc.setDrawColor(148, 163, 184);
      doc.line(x + 8, y + 23, x + colW - 8, y + 23);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(...NAVY);
    doc.text(col.entry?.name || col.fallback || '-', x + colW / 2, y + 30.5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(...MUTED);
    doc.text(col.entry?.position || 'Penanggung Jawab', x + colW / 2, y + 34.5, { align: 'center' });
  });
}

/**
 * Ekspor PDF Resmi Surat Izin Kerja (PTW)
 * - Jika dipilih 1 PTW: 1 dokumen resmi lengkap per izin kerja.
 * - Jika dipilih beberapa PTW: halaman rekap indeks diikuti lembar resmi masing-masing PTW.
 * - Jika daftar kosong: template formulir resmi PTW siap cetak.
 */
export function generatePTWOfficialPDF(
  project: ProjectInfo,
  permits: PTWPermitItem[],
  selectedPermitId?: string
) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const todayIso = new Date().toISOString().split('T')[0];

  const targetPermits =
    selectedPermitId && selectedPermitId !== 'ALL'
      ? permits.filter((p) => p.id === selectedPermitId)
      : permits;

  if (targetPermits.length === 0) {
    const blankTemplate: PTWPermitItem = {
      id: 'TEMPLATE',
      number: 'PTW/PROYEK/____/___',
      workType: 'Kerja di Ketinggian',
      location: '___________________________',
      description: 'Diisi sebelum pekerjaan berisiko tinggi dimulai.',
      startDate: todayIso,
      endDate: todayIso,
      startTime: '08:00',
      endTime: '17:00',
      workersCount: 0,
      hazards: 'Sebutkan potensi bahaya utama di lokasi kerja (jatuh, sengatan listrik, kebakaran, dll.).',
      controls: 'Sebutkan langkah mitigasi, APD wajib, isolasi energi (LOTO), dan pengawasan HSE.',
      checklist: [
        { id: 'c1', label: 'Safety induction & toolbox meeting telah dilaksanakan', checked: false },
        { id: 'c2', label: 'Seluruh pekerja memakai APD wajib sesuai jenis risiko', checked: false },
        { id: 'c3', label: 'Barikade, rambu K3, dan APAR tersedia di area kerja', checked: false },
        { id: 'c4', label: 'Peralatan kerja & perancah telah diinspeksi layak pakai', checked: false },
      ],
      status: 'Draft',
      requestedBy: project.siteManager || '-',
      contractorSignature: { signed: false, name: project.siteManager || '', position: 'Site Manager / Pelaksana' },
      mkSignature: { signed: false, name: project.consultantMK || '', position: 'Konsultan MK / Pengawas' },
      ownerSignature: { signed: false, name: project.director || '', position: 'Owner / Direktur' },
    };
    drawPTWPermitPage(doc, project, blankTemplate);
    applyFooters(doc, `Formulir Resmi Surat Izin Kerja (PTW) — ${project.name}`);
    doc.save(`Template_Resmi_PTW_${safeSlug(project.name)}.pdf`);
    return;
  }

  if (targetPermits.length === 1) {
    drawPTWPermitPage(doc, project, targetPermits[0]);
    applyFooters(doc, `Surat Izin Kerja Resmi ${targetPermits[0].number} — ${project.name}`);
    doc.save(`Surat_Izin_Kerja_${safeSlug(targetPermits[0].number)}.pdf`);
    return;
  }

  // Multi-PTW bundle: Index cover page + each official PTW page
  let y = drawHeaderBand(
    doc,
    AMBER,
    'Bundel Surat Izin Kerja Resmi',
    'REKAPITULASI & DOKUMEN PERMIT TO WORK (PTW)',
    project
  );
  const activeCount = targetPermits.filter((p) => p.status === 'Aktif' || p.status === 'Disetujui MK').length;
  const pendingCount = targetPermits.filter((p) => p.status === 'Draft' || p.status === 'Diajukan').length;
  const closedCount = targetPermits.filter((p) => p.status === 'Ditutup').length;

  y = drawKPIRow(doc, y, [
    { label: 'Total PTW', value: String(targetPermits.length), sub: 'Dokumen izin terlampir', color: NAVY },
    { label: 'Aktif / Disetujui', value: String(activeCount), sub: 'Siap / sedang bekerja', color: EMERALD },
    { label: 'Menunggu Review', value: String(pendingCount), sub: 'Draft / Diajukan', color: AMBER },
    { label: 'Ditutup', value: String(closedCount), sub: 'Pekerjaan selesai', color: SKY },
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 2.3, textColor: SLATE, lineColor: BORDER, lineWidth: 0.2 },
    headStyles: { fillColor: NAVY, textColor: WHITE, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: BG_LIGHT },
    head: [['No.', 'Nomor PTW', 'Jenis Pekerjaan', 'Lokasi', 'Masa Berlaku', 'Pekerja', 'Status']],
    body: targetPermits.map((p, idx) => [
      String(idx + 1),
      p.number,
      p.workType,
      p.location,
      `${fmtDateID(p.startDate)} - ${fmtDateID(p.endDate)}`,
      String(p.workersCount || 0),
      p.status,
    ]),
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 28, fontStyle: 'bold', textColor: NAVY },
      5: { cellWidth: 14, halign: 'center' },
      6: { cellWidth: 24, halign: 'center' },
    },
  });

  targetPermits.forEach((p) => {
    doc.addPage();
    drawPTWPermitPage(doc, project, p);
  });

  applyFooters(doc, `Bundel Surat Izin Kerja Resmi (PTW) — ${project.name}`);
  doc.save(`Bundel_Resmi_PTW_${safeSlug(project.name)}.pdf`);
}



