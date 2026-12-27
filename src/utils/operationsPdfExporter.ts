import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ContractorTransaction,
  HSEDataBundle,
  PaymentTerm,
  ProjectInfo,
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

  const sv = ev - pv;
  const cv = ev - ac;
  const spi = pv > 0 ? ev / pv : 1;
  const cpi = ac > 0 ? ev / ac : 1;
  const eac = cpi > 0 ? Math.round(bac / cpi) : bac;
  const etc = Math.max(0, eac - ac);
  const vac = bac - eac;

  return { bac, targetPct, realizedPct, pv, ev, ac, acSource, sv, cv, spi, cpi, eac, etc, vac };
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
