import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import QRCode from 'qrcode';
import {
  ProjectInfo,
  WorkItem,
  PaymentTerm,
  DailyLog,
  MaterialItem,
  BASTSubmissionData,
  ProjectDocument,
  PhotoItem,
  PhotoCategory,
  PDFCustomExportOptions,
  RKSChapter,
  CalendarEvent,
  CalendarEventType,
  SupplierPurchaseOrder,
  WorkerItem,
  WorkerAllocation,
  EquipmentItem,
  ContractorTransaction,
} from '../types';
import { OFFICIAL_RAB_DOCUMENT, OfficialRABDocument, INITIAL_PHOTOS } from '../data/initialData';
import { OFFICIAL_RKS_CHAPTERS, RKS_META_INFO, RKSMetaInfo } from '../data/rksData';
import { buildQRSignaturePayload, buildSignatureHash } from '../components/common/QRSignature';
import {
  formatIDR,
  calculatePhysicalProgress,
  calculateTargetProgress,
  calculateDeviation,
  calculateFinancialSummary,
  generateSCurveData,
} from './calculations';

/**
 * Draw a crisp, scannable vector QR barcode signature directly on a jsPDF page (synchronous).
 * Returns the Y coordinate right below the QR box (+ optional hash caption).
 */
function drawQRSignaturePDF(
  doc: jsPDF,
  payload: string,
  centerX: number,
  topY: number,
  sizeMm = 14,
  options?: { showLabel?: boolean; label?: string; showHash?: boolean }
): number {
  const pad = 0.9;
  const boxSize = sizeMm + pad * 2;
  const boxX = centerX - boxSize / 2;

  // White framed backing for high scanner contrast
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.roundedRect(boxX, topY, boxSize, boxSize, 1, 1, 'FD');

  const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
  const count = qr.modules.size;
  const cell = sizeMm / count;
  const startX = boxX + pad;
  const startY = topY + pad;

  doc.setFillColor(15, 23, 42);
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.modules.get(row, col)) {
        doc.rect(startX + col * cell, startY + row * cell, cell + 0.03, cell + 0.03, 'F');
      }
    }
  }

  let nextY = topY + boxSize;
  const showLabel = options?.showLabel ?? false;
  const showHash = options?.showHash ?? false;

  if (showLabel) {
    nextY += 2.3;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.6);
    doc.setTextColor(4, 120, 87);
    doc.text(options?.label || 'TTD QR Sah', centerX, nextY, { align: 'center' });
  }
  if (showHash) {
    nextY += 2.0;
    doc.setFont('courier', 'normal');
    doc.setFontSize(4.2);
    doc.setTextColor(100, 116, 139);
    doc.text(buildSignatureHash(payload), centerX, nextY, { align: 'center' });
  }

  return nextY;
}


/**
 * Generate official comprehensive Analisis Kurva-S PDF Document with embedded vector plot & weekly progression
 */
export function generateSCurvePDF(
  project: ProjectInfo,
  workItems: WorkItem[],
  viewGranularity: 'Weekly' | 'Monthly' = 'Weekly'
) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const navyColor: [number, number, number] = [15, 23, 42]; // #0F172A
  const orangeColor: [number, number, number] = [249, 115, 22]; // #F97316
  const emeraldColor: [number, number, number] = [16, 185, 129];
  const redColor: [number, number, number] = [239, 68, 68];
  const grayColor: [number, number, number] = [100, 116, 139];

  // Letterhead Header
  doc.setFillColor(...navyColor);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setFillColor(...orangeColor);
  doc.rect(0, 26, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.text(project.contractor || 'PT. BUMI KARYA SARANAMAS', 14, 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Kontraktor Pelaksana Konstruksi Gedung | Proyek: ${project.name}`, 14, 17);
  doc.text(`Pemberi Tugas (Owner): ${project.owner || 'PT. FORESYNDO GLOBAL INDONESIA'} | Kontrak: ${project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}`, 14, 22);

  // Title
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('LAPORAN ANALISIS KURVA-S & EVALUASI SCHEDULE VARIANCE', 14, 37);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...grayColor);
  const printDateStr = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  doc.text(`Tanggal Cetak: ${printDateStr}`, pageWidth - 14, 37, { align: 'right' });

  // Progress metrics
  const realizedFisik = calculatePhysicalProgress(workItems);
  const targetFisik = calculateTargetProgress(workItems);
  const deviasi = calculateDeviation(realizedFisik, targetFisik);
  const spi = targetFisik > 0 ? (realizedFisik / targetFisik).toFixed(2) : '1.00';
  const isDelayed = deviasi < -5;

  // KPI Summary Card Box
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 43, pageWidth - 28, 30, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 43, pageWidth - 28, 30, 2, 2, 'D');

  doc.setFontSize(8.5);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text('Ringkasan Evaluasi Kinerja Jadwal (Earned Value Metrics):', 18, 49);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Target Kumulatif Jadwal: ${targetFisik}%`, 18, 56);
  doc.text(`Realisasi Fisik Terverifikasi: ${realizedFisik}%`, 18, 62);
  doc.text(`Status Waktu: ${isDelayed ? 'Terlambat (>5%) - Perlu Percepatan' : 'Berjalan Sesuai Target'}`, 18, 68);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(isDelayed ? 220 : 16, isDelayed ? 38 : 185, isDelayed ? 38 : 129);
  doc.text(`Deviasi Progres: ${deviasi > 0 ? '+' : ''}${deviasi}% (${isDelayed ? 'KETERLAMBATAN' : 'ON SCHEDULE'})`, 112, 56);

  doc.setTextColor(...navyColor);
  doc.text(`Schedule Performance Index (SPI): ${spi}`, 112, 62);
  doc.setTextColor(...grayColor);
  doc.text(`Target Selesai: ${project.targetEndDate} | Status: ${project.status}`, 112, 68);

  // Vector S-Curve Graphical Plot Area
  const chartX = 14;
  const chartY = 77;
  const chartW = pageWidth - 28;
  const chartH = 68;

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(chartX, chartY, chartW, chartH, 2, 2, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(chartX, chartY, chartW, chartH, 2, 2, 'D');

  // Chart Title
  doc.setFontSize(8);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text('GRAFIK KURVA-S (TARGET RENCANA VS REALISASI FISIK VS DEVIASI)', chartX + 4, chartY + 6);

  // Legend
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setFillColor(...orangeColor);
  doc.circle(chartX + chartW - 75, chartY + 5, 1.5, 'F');
  doc.setTextColor(71, 85, 105);
  doc.text('Target (%)', chartX + chartW - 71, chartY + 6);

  doc.setFillColor(...emeraldColor);
  doc.circle(chartX + chartW - 50, chartY + 5, 1.5, 'F');
  doc.text('Realisasi (%)', chartX + chartW - 46, chartY + 6);

  doc.setFillColor(...redColor);
  doc.rect(chartX + chartW - 25, chartY + 4, 3, 3, 'F');
  doc.text('Deviasi', chartX + chartW - 20, chartY + 6);

  // Plot Coordinates
  const plotLeft = chartX + 14;
  const plotTop = chartY + 12;
  const plotWidth = chartW - 20;
  const plotHeight = chartH - 20;
  const plotBottom = plotTop + plotHeight;

  // Gridlines & Y-Axis labels (0%, 25%, 50%, 75%, 100%)
  doc.setDrawColor(241, 245, 249);
  doc.setLineWidth(0.2);
  doc.setFontSize(6);
  doc.setTextColor(148, 163, 184);

  [0, 25, 50, 75, 100].forEach((pct) => {
    const y = plotBottom - (pct / 100) * plotHeight;
    doc.line(plotLeft, y, plotLeft + plotWidth, y);
    doc.text(`${pct}%`, chartX + 3, y + 1);
  });

  const rawData = generateSCurveData(workItems);
  const numPoints = rawData.length;

  // Draw X-Axis ticks every 5 weeks
  for (let i = 0; i < numPoints; i += 5) {
    const pt = rawData[i];
    const x = plotLeft + (i / (numPoints - 1)) * plotWidth;
    doc.text(pt.weekLabel, x - 2, plotBottom + 4);
  }

  // Draw Deviation Bars
  rawData.forEach((pt, i) => {
    if (pt.deviationPercent !== undefined && pt.deviationPercent !== null) {
      const x = plotLeft + (i / (numPoints - 1)) * plotWidth;
      const barH = Math.min(plotHeight * 0.4, Math.abs(pt.deviationPercent) * 0.5);
      if (barH > 0) {
        doc.setFillColor(pt.deviationPercent < 0 ? 239 : 16, pt.deviationPercent < 0 ? 68 : 185, pt.deviationPercent < 0 ? 68 : 129);
        doc.rect(x - 0.7, plotBottom - barH, 1.4, barH, 'F');
      }
    }
  });

  // Draw Target S-Curve Line (Orange)
  doc.setDrawColor(...orangeColor);
  doc.setLineWidth(0.6);
  for (let i = 0; i < numPoints - 1; i++) {
    const x1 = plotLeft + (i / (numPoints - 1)) * plotWidth;
    const y1 = plotBottom - (rawData[i].targetCumulativePercent / 100) * plotHeight;
    const x2 = plotLeft + ((i + 1) / (numPoints - 1)) * plotWidth;
    const y2 = plotBottom - (rawData[i + 1].targetCumulativePercent / 100) * plotHeight;
    doc.line(x1, y1, x2, y2);
  }

  // Draw Realized S-Curve Line (Emerald Green)
  doc.setDrawColor(...emeraldColor);
  doc.setLineWidth(0.8);
  const realizedPoints = rawData.filter((p) => p.realizedCumulativePercent !== undefined && p.realizedCumulativePercent !== null);
  for (let i = 0; i < realizedPoints.length - 1; i++) {
    const origIndex1 = rawData.indexOf(realizedPoints[i]);
    const origIndex2 = rawData.indexOf(realizedPoints[i + 1]);
    const x1 = plotLeft + (origIndex1 / (numPoints - 1)) * plotWidth;
    const y1 = plotBottom - (realizedPoints[i].realizedCumulativePercent / 100) * plotHeight;
    const x2 = plotLeft + (origIndex2 / (numPoints - 1)) * plotWidth;
    const y2 = plotBottom - (realizedPoints[i + 1].realizedCumulativePercent / 100) * plotHeight;
    doc.line(x1, y1, x2, y2);
  }

  // AutoTable: Progression Table
  const tableStartY = chartY + chartH + 5;

  const tableRows = rawData
    .filter((_, idx) => idx % (viewGranularity === 'Monthly' ? 4 : 2) === 0 || idx === rawData.length - 1)
    .map((pt) => {
      const isDevNeg = pt.deviationPercent !== undefined && pt.deviationPercent < 0;
      const statusText =
        pt.realizedCumulativePercent === undefined
          ? 'Rencana Ke Depan'
          : isDevNeg
          ? `Deviasi ${pt.deviationPercent}% (Perlu Kejar)`
          : 'Sesuai Rencana';

      return [
        pt.weekLabel,
        pt.date,
        `${pt.targetCumulativePercent.toFixed(1)}%`,
        pt.realizedCumulativePercent !== undefined ? `${pt.realizedCumulativePercent.toFixed(1)}%` : '-',
        pt.deviationPercent !== undefined ? `${pt.deviationPercent > 0 ? '+' : ''}${pt.deviationPercent.toFixed(1)}%` : '-',
        statusText,
      ];
    });

  autoTable(doc, {
    startY: tableStartY,
    head: [['Minggu', 'Tanggal Opname', 'Target Kumulatif (%)', 'Realisasi Fisik (%)', 'Deviasi (%)', 'Evaluasi Kinerja']],
    body: tableRows,
    theme: 'grid',
    headStyles: {
      fillColor: navyColor,
      textColor: 255,
      fontSize: 7,
      fontStyle: 'bold',
      halign: 'center',
    },
    bodyStyles: { fontSize: 6.5, textColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 32, halign: 'center' },
      2: { cellWidth: 32, halign: 'right', fontStyle: 'bold', textColor: [234, 88, 12] },
      3: { cellWidth: 32, halign: 'right', fontStyle: 'bold', textColor: [16, 185, 129] },
      4: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
      5: { cellWidth: 44, halign: 'left' },
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 6 : 220;

  if (currentY > pageHeight - 45) {
    doc.addPage();
    currentY = 20;
  }

  // Action Plan Note Box
  doc.setFillColor(254, 242, 242);
  doc.roundedRect(14, currentY, pageWidth - 28, 18, 1.5, 1.5, 'F');
  doc.setDrawColor(254, 202, 202);
  doc.roundedRect(14, currentY, pageWidth - 28, 18, 1.5, 1.5, 'D');

  doc.setFontSize(7.5);
  doc.setTextColor(185, 28, 28);
  doc.setFont('helvetica', 'bold');
  doc.text('CATATAN EVALUASI & REKOMENDASI PERCEPATAN (ACTION PLAN):', 18, currentY + 5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(127, 29, 29);
  doc.text('1. Lakukan penambahan jam kerja lembur malam (shift 2) untuk pekerjaan struktur lantai 2 & dinding.', 18, currentY + 9.5);
  doc.text('2. Prioritaskan pengadaan material besi D10 & Semen PCC melalui modul peringatan dini stok.', 18, currentY + 14);

  // Signatures with QR Barcodes
  let sigY = currentY + 21;
  if (sigY + 34 > pageHeight - 8) {
    doc.addPage();
    sigY = 24;
  }
  const sCurveDocRef = `KURVA-S/${project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}`;
  const sCurveDate = new Date().toISOString().split('T')[0];
  const sCurveCols = [
    {
      x: 40,
      header: 'Dibuat Oleh,',
      role: 'Kontraktor Pelaksana',
      name: project.siteManager || 'EKO YULIANTO',
    },
    {
      x: pageWidth / 2,
      header: 'Diperiksa Oleh,',
      role: 'Konsultan Pengawas (MK)',
      name: project.consultantMK || 'SAEPUL ANWAR',
    },
    {
      x: pageWidth - 40,
      header: 'Disetujui Oleh,',
      role: 'Pemberi Tugas (Owner)',
      name: project.director || 'HASANUDIN',
    },
  ];
  sCurveCols.forEach((col) => {
    doc.setFontSize(7.5);
    doc.setTextColor(...navyColor);
    doc.setFont('helvetica', 'bold');
    doc.text(col.header, col.x, sigY, { align: 'center' });
    doc.text(col.role, col.x, sigY + 3.8, { align: 'center' });
    const qrPayload = buildQRSignaturePayload({
      role: col.role,
      name: col.name,
      docRef: sCurveDocRef,
      signedAt: sCurveDate,
    });
    const afterQrY = drawQRSignaturePDF(doc, qrPayload, col.x, sigY + 5.5, 13, {
      showLabel: true,
      showHash: true,
    });
    doc.setFontSize(7.2);
    doc.setTextColor(...navyColor);
    doc.setFont('helvetica', 'bold');
    doc.text(`( ${col.name} )`, col.x, afterQrY + 3.5, { align: 'center' });
  });

  doc.save(`Analisis_Kurva_S_${project.name.replace(/[^a-zA-Z0-9]/g, '_')}_${viewGranularity}_${new Date().toISOString().split('T')[0]}.pdf`);
}

/**
 * Generate comprehensive Termin Pembayaran PDF Report with official PT. FORESYNDO GLOBAL INDONESIA letterhead
 */
export function generateTerminPDF(
  project: ProjectInfo,
  terms: PaymentTerm[],
  workItems: WorkItem[]
) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const navyColor: [number, number, number] = [15, 23, 42]; // #0F172A
  const orangeColor: [number, number, number] = [249, 115, 22]; // #F97316
  const emeraldColor: [number, number, number] = [16, 185, 129];
  const grayColor: [number, number, number] = [100, 116, 139];

  // Letterhead Header
  doc.setFillColor(...navyColor);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setFillColor(...orangeColor);
  doc.rect(0, 26, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.text(project.contractor || 'PT. BUMI KARYA SARANAMAS', 14, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Pengajuan Pembayaran Termin Konstruksi | Proyek: ${project.name}`, 14, 16.5);
  doc.text(`Pemberi Tugas (Owner): ${project.owner || 'PT. FORESYNDO GLOBAL INDONESIA'} | Lokasi: ${project.location}`, 14, 21.5);

  // Document Title & Timestamp
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('LAPORAN STATUS PEMBAYARAN TERMIN & RETENSI PROYEK', 14, 37);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...grayColor);
  const printDateStr = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  doc.text(`Dicetak pada: ${printDateStr}`, pageWidth - 14, 37, { align: 'right' });

  // Summary Financial Calculations
  const realizedFisik = calculatePhysicalProgress(workItems);
  const targetFisik = calculateTargetProgress(workItems);
  const deviasi = calculateDeviation(realizedFisik, targetFisik);
  const summary = calculateFinancialSummary(project.contractValue, terms);

  // Project & Financial KPI Box
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 43, pageWidth - 28, 38, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 43, pageWidth - 28, 38, 2, 2, 'D');

  doc.setFontSize(9);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text('Ringkasan Informasi & Rekonsiliasi Finansial:', 18, 49);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Nama Proyek: ${project.name}`, 18, 55);
  doc.text(`Kontraktor Pelaksana: ${project.contractor || 'PT. BUMI KARYA SARANAMAS'}`, 18, 60);
  doc.text(`Pemilik (Owner): ${project.owner || 'PT. FORESYNDO GLOBAL INDONESIA'}`, 18, 65);
  const hasDP = terms.some((t) => t.paymentType === 'DP');
  doc.text(
    hasDP
      ? 'Skema Termin: DP 25% + Progres (25%/50%/75%/85%/100%) + Retensi 5%'
      : 'Skema Termin: Progres (25%/50%/75%/85%/100%) + Retensi 5%',
    18,
    70
  );
  doc.text(`Sisa Pembayaran: ${formatIDR(summary.remainingContractValue)}`, 18, 75);

  doc.setFont('helvetica', 'bold');
  doc.text(`Progress Fisik Riil: ${realizedFisik}%`, 112, 55);
  doc.text(`Target S-Curve: ${targetFisik}%`, 112, 60);
  doc.setTextColor(deviasi < -5 ? 220 : 16, deviasi < -5 ? 38 : 185, deviasi < -5 ? 38 : 129);
  doc.text(`Deviasi: ${deviasi > 0 ? '+' : ''}${deviasi}%`, 112, 65);
  
  doc.setTextColor(...navyColor);
  doc.text(`Total Dana Cair (Netto): ${formatIDR(summary.totalPaidNet)}`, 112, 70);
  doc.setTextColor(147, 51, 234); // purple
  doc.text(`Total Retensi Tertahan (5%): ${formatIDR(summary.totalRetentionHeld)}`, 112, 75);

  // Termin Table
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Rincian Jadwal, Nilai & Realisasi Pembayaran Termin:', 14, 88);

  const tableData = terms.map((t) => [
    `T-${t.termNumber} (${t.paymentType || 'Progres'})\n${t.title}`,
    t.paymentType === 'DP'
      ? 'Jaminan DP\n(0%)'
      : `${t.targetProgressPercent}%\n(Riil: ${realizedFisik}%)`,
    formatIDR(t.grossValue),
    (t.dpDeductionValue || 0) > 0 ? `-${formatIDR(t.dpDeductionValue || 0)}` : formatIDR(0),
    t.retentionValue > 0 ? `-${formatIDR(t.retentionValue)}` : formatIDR(0),
    formatIDR(t.netPayableValue),
    t.status,
    t.paymentDate ? `${t.paymentDate}\n${t.approvedBy || '-'}` : 'Belum Dibayar',
  ]);

  autoTable(doc, {
    startY: 92,
    head: [
      [
        'Termin / Jenis',
        'Syarat Progres',
        'Bruto (Rp)',
        'Potongan DP',
        'Retensi (Rp)',
        'Netto Cair (Rp)',
        'Status',
        'Tgl & Otorisasi',
      ],
    ],
    body: tableData,
    theme: 'grid',
    headStyles: {
      fillColor: navyColor,
      textColor: 255,
      fontSize: 7,
      fontStyle: 'bold',
      halign: 'center',
    },
    bodyStyles: { fontSize: 6.5, textColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 36, fontStyle: 'bold' },
      1: { cellWidth: 20, halign: 'center' },
      2: { cellWidth: 24, halign: 'right' },
      3: { cellWidth: 22, halign: 'right', textColor: [14, 165, 233] },
      4: { cellWidth: 20, halign: 'right', textColor: [147, 51, 234] },
      5: { cellWidth: 24, halign: 'right', fontStyle: 'bold', textColor: [16, 140, 90] },
      6: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
      7: { cellWidth: 18, fontSize: 6 },
    },
    didParseCell: function (data) {
      if (data.section === 'body' && data.column.index === 5) {
        const val = data.cell.raw as string;
        if (val === 'Dibayar') {
          data.cell.styles.textColor = [16, 185, 129];
        } else if (val === 'Menunggu Approval') {
          data.cell.styles.textColor = [217, 119, 6];
        } else {
          data.cell.styles.textColor = [100, 116, 139];
        }
      }
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lastTableY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : 170;

  // Terms & Conditions note
  doc.setFillColor(254, 243, 199);
  doc.roundedRect(14, lastTableY, pageWidth - 28, 22, 1.5, 1.5, 'F');
  doc.setDrawColor(245, 158, 11);
  doc.roundedRect(14, lastTableY, pageWidth - 28, 22, 1.5, 1.5, 'D');

  doc.setFontSize(7.5);
  doc.setTextColor(146, 64, 14);
  doc.setFont('helvetica', 'bold');
  doc.text(`Ketentuan & Regulasi Pencairan Termin (${project.owner || 'PT. FORESYNDO GLOBAL INDONESIA'}):`, 18, lastTableY + 5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    '1. Setiap pengajuan termin wajib melampirkan Berita Acara Opname Fisik & Laporan Prestasi Pekerjaan lapangan.',
    18,
    lastTableY + 9.5
  );
  doc.text(
    '2. Retensi 5% dipotong pada setiap termin dan dicairkan pada Termin 5 setelah masa pemeliharaan 180 hari (BAST II).',
    18,
    lastTableY + 14
  );
  doc.text(
    '3. Seluruh pembayaran ditransfer ke Rekening Resmi Perusahaan dan diverifikasi oleh Direktur.',
    18,
    lastTableY + 18.5
  );

  // Signatures Section at bottom with QR Barcodes
  let sigY = lastTableY + 24;
  if (sigY + 38 > pageHeight - 8) {
    doc.addPage();
    sigY = 24;
  }
  const terminDocRef = `TERMIN/${project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}`;
  const terminDate = new Date().toISOString().split('T')[0];

  // Left Signature - Site Manager & Finance
  const leftX = 48;
  doc.setFontSize(7.5);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text('Dibuat & Diajukan Oleh,', leftX, sigY, { align: 'center' });
  doc.text('Kontraktor Pelaksana (Site Manager)', leftX, sigY + 3.8, { align: 'center' });
  const smTerminQR = buildQRSignaturePayload({
    role: 'Kontraktor Pelaksana (Site Manager)',
    name: project.siteManager || 'EKO YULIANTO',
    docRef: terminDocRef,
    signedAt: terminDate,
  });
  const smAfterY = drawQRSignaturePDF(doc, smTerminQR, leftX, sigY + 5.5, 13.5, {
    showLabel: true,
    showHash: true,
  });
  doc.setFontSize(7.5);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text(project.siteManager || 'EKO YULIANTO', leftX, smAfterY + 3.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(...grayColor);
  doc.text(project.contractor || 'PT. BUMI KARYA SARANAMAS', leftX, smAfterY + 6.5, { align: 'center' });

  // Center - Digital Verification QR Stamp
  const centerX = pageWidth / 2;
  const vcrId = `VCR-FGI-${new Date().getFullYear()}-004`;
  const vcrPayload = buildQRSignaturePayload({
    role: 'Verifikasi Dokumen Resmi',
    name: project.owner || 'PT. FORESYNDO GLOBAL INDONESIA',
    docRef: vcrId,
    signedAt: terminDate,
  });
  doc.setFontSize(7);
  doc.setTextColor(...emeraldColor);
  doc.setFont('helvetica', 'bold');
  doc.text('VERIFIKASI DIGITAL', centerX, sigY, { align: 'center' });
  doc.setFontSize(6);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayColor);
  doc.text(`ID: ${vcrId}`, centerX, sigY + 3.8, { align: 'center' });
  const vcrAfterY = drawQRSignaturePDF(doc, vcrPayload, centerX, sigY + 5.5, 13.5, {
    showLabel: true,
    label: 'STATUS: RESMI & SAH',
    showHash: true,
  });
  doc.setFontSize(5.8);
  doc.setTextColor(...grayColor);
  doc.text(project.owner || 'PT. FORESYNDO GLOBAL INDONESIA', centerX, vcrAfterY + 3.5, { align: 'center' });

  // Right Signature - Direktur Owner
  const rightX = pageWidth - 48;
  doc.setFontSize(7.5);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text('Disetujui Oleh,', rightX, sigY, { align: 'center' });
  doc.text('Pemberi Tugas (Owner)', rightX, sigY + 3.8, { align: 'center' });
  const ownerTerminQR = buildQRSignaturePayload({
    role: 'Pemberi Tugas (Owner)',
    name: project.director || 'HASANUDIN',
    docRef: terminDocRef,
    signedAt: terminDate,
  });
  const ownerAfterY = drawQRSignaturePDF(doc, ownerTerminQR, rightX, sigY + 5.5, 13.5, {
    showLabel: true,
    showHash: true,
  });
  doc.setFontSize(7.5);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text(project.director || 'HASANUDIN', rightX, ownerAfterY + 3.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(...grayColor);
  doc.text(project.owner || 'PT. FORESYNDO GLOBAL INDONESIA', rightX, ownerAfterY + 6.5, { align: 'center' });

  doc.save(`Laporan_Termin_Pembayaran_FORESYNDO2_${new Date().toISOString().split('T')[0]}.pdf`);
}

/**
 * Generate official Single Voucher Pencairan Termin PDF
 */
export function generateTerminVoucherPDF(term: PaymentTerm, project: ProjectInfo) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();

  const navyColor: [number, number, number] = [15, 23, 42];
  const orangeColor: [number, number, number] = [249, 115, 22];
  const emeraldColor: [number, number, number] = [16, 185, 129];
  const grayColor: [number, number, number] = [100, 116, 139];

  // Header Box
  doc.setFillColor(...navyColor);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setFillColor(...orangeColor);
  doc.rect(0, 28, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(project.owner || 'PT. FORESYNDO GLOBAL INDONESIA', 14, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Divisi Keuangan & Manajemen Proyek Konstruksi', 14, 18);
  doc.text(`Alamat Proyek: ${project.location}`, 14, 23);

  // Voucher Title
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('VOUCHER PENCAIRAN TERMIN PEMBAYARAN', 14, 40);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayColor);
  doc.text(`No. Voucher: VCR/TRM-${term.termNumber}/FGI/${new Date().getFullYear()}`, 14, 46);
  doc.text(`Tanggal: ${term.paymentDate || new Date().toISOString().split('T')[0]}`, pageWidth - 14, 46, { align: 'right' });

  // Main Info Box
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 52, pageWidth - 28, 56, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 52, pageWidth - 28, 56, 2, 2, 'D');

  doc.setFontSize(9);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text('DATA PENCAIRAN TERMIN:', 18, 59);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Nama Proyek : ${project.name}`, 18, 66);
  doc.text(`Nomor Kontrak : ${project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}`, 18, 72);
  doc.text(`Pemberi Tugas (Owner) : ${project.owner || 'PT. FORESYNDO GLOBAL INDONESIA'}`, 18, 78);
  doc.text(`Bank / Rekening : PT Bank Mandiri (Persero) Tbk - Rek. 131-00-982341-9`, 18, 84);
  doc.text(`Keterangan Termin : ${term.title} (Target Progres Fisik: ${term.targetProgressPercent}%)`, 18, 90);
  doc.text(`Status Verifikasi : ${term.status} (Disetujui: ${term.approvedBy || 'Direktur'})`, 18, 96);
  doc.text(`Catatan Lapangan : ${term.notes || 'Sesuai opname progress fisik konsultan pengawas'}`, 18, 102);

  // Financial Breakdown Box
  doc.setFillColor(...navyColor);
  doc.roundedRect(14, 114, pageWidth - 28, 56, 2, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`RINCIAN PERHITUNGAN DANA TERMIN (${term.paymentType || 'Progres'}):`, 20, 123);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`1. Nilai Bruto Termin (${term.termValuePercent}%):`, 20, 131);
  doc.text(formatIDR(term.grossValue), pageWidth - 20, 131, { align: 'right' });

  doc.setTextColor(125, 211, 252); // sky
  doc.text('2. Potongan Pengembalian Uang Muka (DP):', 20, 138);
  doc.text(
    (term.dpDeductionValue || 0) > 0 ? `-${formatIDR(term.dpDeductionValue || 0)}` : formatIDR(0),
    pageWidth - 20,
    138,
    { align: 'right' }
  );

  doc.setTextColor(251, 146, 60); // orange
  doc.text(`3. Potongan Retensi (${term.retentionPercent}% Masa Pemeliharaan):`, 20, 145);
  doc.text(
    term.retentionValue > 0 ? `-${formatIDR(term.retentionValue)}` : formatIDR(0),
    pageWidth - 20,
    145,
    { align: 'right' }
  );

  // Divider
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.3);
  doc.line(20, 151, pageWidth - 20, 151);

  doc.setTextColor(...emeraldColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('TOTAL NETTO DICAIRKAN / DITERIMA:', 20, 160);
  doc.text(formatIDR(term.netPayableValue), pageWidth - 20, 160, { align: 'right' });

  // Signatures with QR Barcodes
  const sigY = 178;
  const voucherRef = `VOUCHER-TERMIN-${term.termNumber}/${project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}`;
  const voucherDate = term.paymentDate || new Date().toISOString().split('T')[0];

  const vLeftX = 52;
  doc.setFontSize(8.5);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text('Dibuat & Diverifikasi,', vLeftX, sigY, { align: 'center' });
  doc.text('Finance & Site Manager', vLeftX, sigY + 4.5, { align: 'center' });
  const smVoucherQR = buildQRSignaturePayload({
    role: 'Finance & Site Manager',
    name: project.siteManager || 'EKO YULIANTO',
    docRef: voucherRef,
    signedAt: voucherDate,
  });
  const vLeftAfterY = drawQRSignaturePDF(doc, smVoucherQR, vLeftX, sigY + 7, 17, {
    showLabel: true,
    showHash: true,
  });
  doc.setFontSize(8.5);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text(project.siteManager || 'EKO YULIANTO', vLeftX, vLeftAfterY + 4.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...grayColor);
  doc.text(project.contractor || 'PT. BUMI KARYA SARANAMAS', vLeftX, vLeftAfterY + 8, { align: 'center' });

  const vRightX = pageWidth - 52;
  doc.setFontSize(8.5);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text('Disetujui Oleh,', vRightX, sigY, { align: 'center' });
  doc.text('Direktur Utama (Owner)', vRightX, sigY + 4.5, { align: 'center' });
  const ownerVoucherQR = buildQRSignaturePayload({
    role: 'Direktur Utama (Owner)',
    name: term.approvedBy || project.director || 'HASANUDIN',
    docRef: voucherRef,
    signedAt: voucherDate,
  });
  const vRightAfterY = drawQRSignaturePDF(doc, ownerVoucherQR, vRightX, sigY + 7, 17, {
    showLabel: true,
    showHash: true,
  });
  doc.setFontSize(8.5);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text(term.approvedBy || project.director || 'HASANUDIN', vRightX, vRightAfterY + 4.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...grayColor);
  doc.text(project.owner || 'PT. FORESYNDO GLOBAL INDONESIA', vRightX, vRightAfterY + 8, { align: 'center' });

  doc.save(`Voucher_Termin_${term.termNumber}_${project.name.replace(/[^a-zA-Z0-9]/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`);
}

/**
 * Generate official comprehensive Rencana Anggaran Biaya (RAB) PDF Document
 */
export function generateOfficialRABPDF(
  rabDoc: OfficialRABDocument = OFFICIAL_RAB_DOCUMENT,
  project?: ProjectInfo
) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const navyColor: [number, number, number] = [15, 23, 42];
  const orangeColor: [number, number, number] = [249, 115, 22];
  const emeraldColor: [number, number, number] = [16, 185, 129];
  const grayColor: [number, number, number] = [100, 116, 139];

  // Header on Page 1
  doc.setFillColor(...navyColor);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setFillColor(...orangeColor);
  doc.rect(0, 26, pageWidth, 2, 'F');

  const subtotalFisik = rabDoc.subtotalFisik ?? rabDoc.sectors.reduce((sum, s) => sum + s.budget, 0);
  const ppn11 = rabDoc.ppn11Percent ?? Math.round(subtotalFisik * 0.11);
  const mk4 = rabDoc.manajemenKonsultan4Percent ?? 0;
  const grandTotal = rabDoc.totalNominal;
  const rabContractor = rabDoc.contractorName || project?.contractor || 'PT. BUMI KARYA SARANAMAS';
  const rabContractorDir = rabDoc.contractorDirector || 'Ir. SUHADI';
  const rabOwner = rabDoc.developer || project?.owner || 'PT. FORESYNDO GLOBAL INDONESIA';
  const rabOwnerDir = rabDoc.ownerDirector || project?.director || 'HASANUDIN';

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(rabOwner, 14, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`KONTRAKTOR PELAKSANA: ${rabContractor} | Pemilik Proyek (Owner): ${rabOwner}`, 14, 16.5);
  doc.text(`Proyek: ${rabDoc.projectName} | Lokasi: ${rabDoc.auditLocation}`, 14, 21.5);

  // Document Title
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('RENCANA ANGGARAN BIAYA (RAB) — VERSI VALUE ENGINEERING', 14, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...grayColor);
  doc.text(`No. Dokumen: ${project?.contractNumber || rabDoc.contractNumber} | Status: ${rabDoc.statusLabel || 'Budgetary / Value Engineering'}`, 14, 41);
  doc.text(rabDoc.locationDate || `Tanggal: ${rabDoc.issueDate}`, pageWidth - 14, 41, { align: 'right' });

  // RAB Meta Info Box
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 45, pageWidth - 28, 25, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 45, pageWidth - 28, 25, 2, 2, 'D');

  doc.setFontSize(7.3);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text(`Nama Proyek: ${rabDoc.projectName}`, 18, 50.5);
  doc.text(`Pemilik Proyek: ${rabOwner}`, 18, 55.5);
  doc.text(`Basis Kamar / Luas: ${rabDoc.roomBasis || '-'} | ${rabDoc.areaBasis || '-'}`, 18, 60.5);
  doc.text(`Kontraktor Pelaksana: ${rabContractor}`, 18, 65.5);

  doc.text(`Subtotal Fisik: ${formatIDR(subtotalFisik)}`, 122, 50.5);
  doc.text(`PPN 11%: ${formatIDR(ppn11)}`, 122, 55.5);
  doc.text(`MK 4%: ${formatIDR(mk4)}`, 122, 60.5);
  doc.setTextColor(...emeraldColor);
  doc.text(`TOTAL: ${formatIDR(grandTotal)}`, 122, 65.5);

  // Section 1: Rekapitulasi Sektoral
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`I. REKAPITULASI BIAYA PER SEKTOR PEKERJAAN (${rabDoc.sectors.length} SEKTOR):`, 14, 76);

  const sectorTableData = rabDoc.sectors.map((s) => [
    s.codePrefix ? `${s.codePrefix} (${s.sectorNumber})` : `Sektor ${s.sectorNumber}`,
    s.name,
    formatIDR(s.budget),
    `${s.percentage.toFixed(2)}%`,
  ]);

  const sectorFootRows: string[][] = [
    ['', `SUBTOTAL FISIK (${rabDoc.sectors.length} SEKTOR)`, formatIDR(subtotalFisik), `${((subtotalFisik / grandTotal) * 100).toFixed(2)}%`],
    ['', 'PPN 11%', formatIDR(ppn11), `${((ppn11 / grandTotal) * 100).toFixed(2)}%`],
  ];
  if (mk4 > 0) {
    sectorFootRows.push(['', 'MANAJEMEN KONSULTAN 4%', formatIDR(mk4), `${((mk4 / grandTotal) * 100).toFixed(2)}%`]);
  }
  sectorFootRows.push(['', 'GRAND TOTAL RAB RESMI', formatIDR(grandTotal), '100.00%']);

  autoTable(doc, {
    startY: 79,
    head: [['Kode / Sektor', 'Uraian Sektor Pekerjaan', 'Anggaran Sektoral (Rp)', 'Bobot (%)']],
    body: sectorTableData,
    foot: sectorFootRows,
    theme: 'grid',
    headStyles: {
      fillColor: navyColor,
      textColor: 255,
      fontSize: 7,
      fontStyle: 'bold',
      halign: 'center',
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: navyColor,
      fontSize: 7,
      fontStyle: 'bold',
    },
    bodyStyles: { fontSize: 6.5, textColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 90 },
      2: { cellWidth: 40, halign: 'right', fontStyle: 'bold' },
      3: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : 170;

  // Add Section 2: Detailed items table
  if (currentY > pageHeight - 50) {
    doc.addPage();
    currentY = 20;
  }

  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('II. RINCIAN SUB-ITEM PEKERJAAN, HARGA SATUAN & BOBOT PROGRES:', 14, currentY);

  const detailTableData = rabDoc.detailItems.map((item) => [
    item.code,
    `Sektor ${item.sectorNumber}`,
    item.description,
    `${item.volume} ${item.unit}`,
    formatIDR(item.unitPrice),
    formatIDR(item.totalPrice),
    `${item.bobotPercent.toFixed(3)}%`,
    item.targetProgress25Percent ? `${item.targetProgress25Percent}%` : '-',
  ]);

  autoTable(doc, {
    startY: currentY + 3,
    head: [
      [
        'Kode',
        'Sektor',
        'Deskripsi Item Pekerjaan',
        'Volume',
        'Harga Satuan (Rp)',
        'Total Harga (Rp)',
        'Bobot %',
        'Target 25%',
      ],
    ],
    body: detailTableData,
    foot: [
      ['', '', `SUBTOTAL FISIK (${rabDoc.detailItems.length} ITEM)`, '', '', formatIDR(subtotalFisik), `${((subtotalFisik / grandTotal) * 100).toFixed(2)}%`, ''],
      ['', '', 'PPN 11%', '', '', formatIDR(ppn11), `${((ppn11 / grandTotal) * 100).toFixed(2)}%`, ''],
      ...(mk4 > 0 ? [['', '', 'MANAJEMEN KONSULTAN 4%', '', '', formatIDR(mk4), `${((mk4 / grandTotal) * 100).toFixed(2)}%`, '']] : []),
      ['', '', 'GRAND TOTAL NILAI RAB RESMI', '', '', formatIDR(grandTotal), '100.00%', ''],
    ],
    theme: 'grid',
    headStyles: {
      fillColor: navyColor,
      textColor: 255,
      fontSize: 6.5,
      fontStyle: 'bold',
      halign: 'center',
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: navyColor,
      fontSize: 6.5,
      fontStyle: 'bold',
    },
    bodyStyles: { fontSize: 6, textColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 18, halign: 'center' },
      2: { cellWidth: 54 },
      3: { cellWidth: 18, halign: 'center' },
      4: { cellWidth: 24, halign: 'right' },
      5: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
      6: { cellWidth: 15, halign: 'right' },
      7: { cellWidth: 13, halign: 'center', textColor: [234, 88, 12] },
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lastDetailY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : 220;

  // Check if we need new page for signatures
  if (lastDetailY > pageHeight - 56) {
    doc.addPage();
    currentY = 20;
  } else {
    currentY = lastDetailY;
  }

  // Verification & Signatures block with QR Barcodes
  const rabRef = `RAB-RESMI/${project?.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}`;
  const rabSignDate = rabDoc.issueDate || new Date().toISOString().split('T')[0];

  doc.setFontSize(8);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'normal');
  doc.text(rabDoc.locationDate || `Tanggal: ${rabDoc.issueDate}`, pageWidth - 20, currentY + 4, { align: 'right' });

  // Left - Kontraktor Pelaksana
  const rabLeftX = 52;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...navyColor);
  doc.text('Kontraktor Pelaksana', rabLeftX, currentY + 11, { align: 'center' });
  doc.text(rabContractor, rabLeftX, currentY + 15, { align: 'center' });
  const contractorRabQR = buildQRSignaturePayload({
    role: `Kontraktor Pelaksana (${rabContractor})`,
    name: rabContractorDir,
    docRef: rabRef,
    signedAt: rabSignDate,
  });
  const rabLeftAfterY = drawQRSignaturePDF(doc, contractorRabQR, rabLeftX, currentY + 17.5, 16, {
    showLabel: true,
    showHash: true,
  });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...navyColor);
  doc.text(rabContractorDir, rabLeftX, rabLeftAfterY + 3.8, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...grayColor);
  doc.text('Direktur Utama', rabLeftX, rabLeftAfterY + 7.2, { align: 'center' });

  // Right - Pemilik Proyek (Owner)
  const rabRightX = pageWidth - 52;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...navyColor);
  doc.text('Pemilik Proyek', rabRightX, currentY + 11, { align: 'center' });
  doc.text(rabOwner, rabRightX, currentY + 15, { align: 'center' });
  const ownerRabQR = buildQRSignaturePayload({
    role: `Pemilik Proyek (${rabOwner})`,
    name: rabOwnerDir,
    docRef: rabRef,
    signedAt: rabSignDate,
  });
  const rabRightAfterY = drawQRSignaturePDF(doc, ownerRabQR, rabRightX, currentY + 17.5, 16, {
    showLabel: true,
    showHash: true,
  });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...navyColor);
  doc.text(rabOwnerDir, rabRightX, rabRightAfterY + 3.8, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...grayColor);
  doc.text('Direktur Utama', rabRightX, rabRightAfterY + 7.2, { align: 'center' });

  doc.save(`Dokumen_RAB_Resmi_${(project?.name || rabDoc.projectName).replace(/[^a-zA-Z0-9]/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`);
}

/**
 * Helper to fetch image and convert to Data URL for safe embedding in jsPDF
 */
async function fetchImageDataUrl(url: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:image/jpeg') || url.startsWith('data:image/png')) return url;
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const maxW = 600;
          const scale = img.width > maxW ? maxW / img.width : 1;
          canvas.width = Math.round((img.naturalWidth || img.width || 450) * scale);
          canvas.height = Math.round((img.naturalHeight || img.height || 300) * scale);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.85));
            return;
          }
        } catch {
          // ignore canvas taint
        }
        resolve(null);
      };
      img.onerror = () => resolve(null);
      setTimeout(() => resolve(null), 3000);
      img.src = url;
    } catch {
      resolve(null);
    }
  });
}

/**
 * Generate standard Multi-type PDF Report with official PT. FORESYNDO GLOBAL INDONESIA letterhead,
 * customizable date range filtering, and photo documentation summary by category
 */
export async function generatePDFReport(
  reportType: 'Harian' | 'Mingguan' | 'Bulanan' | 'Progress' | 'Termin' | 'Material' | 'Keuangan' | 'RAB' | 'Kurva-S',
  project: ProjectInfo,
  workItems: WorkItem[],
  terms: PaymentTerm[],
  dailyLogs: DailyLog[],
  materials: MaterialItem[],
  rabDoc?: OfficialRABDocument,
  customOptions?: PDFCustomExportOptions,
  photos?: PhotoItem[]
) {
  // If Kurva-S without custom options/photos, default to existing generator
  if (reportType === 'Kurva-S' && !customOptions?.includePhotos && !customOptions?.startDate) {
    generateSCurvePDF(project, workItems, 'Weekly');
    return;
  }

  // If Termin without custom options/photos, default to existing generator
  if (reportType === 'Termin' && !customOptions?.includePhotos && !customOptions?.startDate) {
    generateTerminPDF(project, terms, workItems);
    return;
  }

  // If RAB without custom options/photos, default to existing generator
  if (reportType === 'RAB' && !customOptions?.includePhotos && !customOptions?.startDate) {
    generateOfficialRABPDF(rabDoc || OFFICIAL_RAB_DOCUMENT, project);
    return;
  }

  const orientation = customOptions?.orientation || 'portrait';
  const doc = new jsPDF(orientation === 'landscape' ? 'l' : 'p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Primary Colors (Navy & Dark Slate)
  const navyColor: [number, number, number] = [15, 23, 42]; // #0F172A
  const orangeColor: [number, number, number] = [249, 115, 22]; // #F97316
  const grayColor: [number, number, number] = [100, 116, 139];

  // 1. Filter data based on custom Date Range
  let filteredWorkItems = workItems;
  let filteredDailyLogs = dailyLogs;
  let filteredTerms = terms;
  let filteredMaterials = materials;

  const startDate = customOptions?.startDate;
  const endDate = customOptions?.endDate;
  const hasDateFilter = Boolean(startDate && endDate);

  if (hasDateFilter && startDate && endDate) {
    // Work items overlapping with date range
    filteredWorkItems = workItems.filter(
      (wi) => wi.startDate <= endDate && wi.endDate >= startDate
    );
    if (filteredWorkItems.length === 0) {
      filteredWorkItems = workItems; // fallback if empty
    }

    // Daily logs strictly within date range
    filteredDailyLogs = dailyLogs.filter(
      (log) => log.date >= startDate && log.date <= endDate
    );

    // Terms within date range or all
    const termsInRange = terms.filter(
      (t) => t.paymentDate && t.paymentDate >= startDate && t.paymentDate <= endDate
    );
    if (termsInRange.length > 0) {
      filteredTerms = termsInRange;
    }

    // Materials
    const matsInRange = materials.filter(
      (m) =>
        (m.arrivalDate && m.arrivalDate >= startDate && m.arrivalDate <= endDate) ||
        (m.usageDate && m.usageDate >= startDate && m.usageDate <= endDate)
    );
    if (matsInRange.length > 0) {
      filteredMaterials = matsInRange;
    }
  }

  // 2. Aggregate and filter photo documentation
  let aggregatedPhotos: PhotoItem[] =
    photos && photos.length > 0 ? [...photos] : [...INITIAL_PHOTOS];

  // Also include photos from daily logs if any
  filteredDailyLogs.forEach((dl) => {
    if (dl.photos && dl.photos.length > 0) {
      dl.photos.forEach((photoUrl, pIdx) => {
        if (!aggregatedPhotos.some((p) => p.url === photoUrl)) {
          aggregatedPhotos.push({
            id: `DL-${dl.id}-${pIdx}`,
            date: dl.date,
            category: 'Progress Hari Ini',
            title: `Dokumentasi Harian (${dl.date})`,
            url: photoUrl,
            uploadedBy: dl.mandorName || dl.createdBy || 'Site Manager',
            notes: dl.activitySummary || 'Kegiatan lapangan terverifikasi',
          });
        }
      });
    }
  });

  // Filter photos by date range
  if (hasDateFilter && startDate && endDate) {
    aggregatedPhotos = aggregatedPhotos.filter(
      (p) => p.date >= startDate && p.date <= endDate
    );
  }

  // Filter photos by category
  if (
    customOptions?.photoCategories &&
    customOptions.photoCategories.length > 0 &&
    !(customOptions.photoCategories as string[]).includes('Semua')
  ) {
    aggregatedPhotos = aggregatedPhotos.filter((p) =>
      customOptions.photoCategories!.includes(p.category)
    );
  }

  // Ensure documentation photos are always sorted newest / latest first
  aggregatedPhotos.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  // Letterhead Header
  doc.setFillColor(...navyColor);
  doc.rect(0, 0, pageWidth, 26, 'F');

  // Accent line
  doc.setFillColor(...orangeColor);
  doc.rect(0, 26, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.text(project.contractor || 'PT. BUMI KARYA SARANAMAS', 14, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Kontraktor Pelaksana Konstruksi Gedung | Proyek: ${project.name}`, 14, 16.5);
  doc.text(`Pemberi Tugas (Owner): ${project.owner || 'PT. FORESYNDO GLOBAL INDONESIA'} | Lokasi: ${project.location}`, 14, 21.5);

  // Document Title & Timestamp
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  const titleText = customOptions?.reportTitle || `LAPORAN ${reportType.toUpperCase()} MONITORING PROYEK`;
  doc.text(titleText, 14, 37);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...grayColor);
  const dateStr = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  doc.text(`Dicetak: ${dateStr}`, pageWidth - 14, 37, { align: 'right' });

  // Date Range Subtitle
  let currentY = 43;
  if (hasDateFilter && startDate && endDate) {
    doc.setFillColor(254, 243, 199); // light amber
    doc.roundedRect(14, currentY, pageWidth - 28, 7, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(180, 83, 9); // amber-700
    doc.text(
      `Periode Filter Laporan: ${startDate} s/d ${endDate} | Status Data: Terfilter Berdasarkan Rentang Waktu`,
      18,
      currentY + 4.8
    );
    currentY += 10;
  }

  // Project Info Box
  if (customOptions?.includeProjectInfo !== false) {
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(14, currentY, pageWidth - 28, 28, 2, 2, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(14, currentY, pageWidth - 28, 28, 2, 2, 'D');

    doc.setFontSize(8.5);
    doc.setTextColor(...navyColor);
    doc.setFont('helvetica', 'bold');
    doc.text('Informasi Proyek:', 18, currentY + 6);

    doc.setFont('helvetica', 'normal');
    doc.text(`Nama Proyek: ${project.name}`, 18, currentY + 11);
    doc.text(`Kontraktor Pelaksana: ${project.contractor || 'PT. BUMI KARYA SARANAMAS'}`, 18, currentY + 16);
    doc.text(`Pemilik Proyek (Owner): ${project.owner || 'PT. FORESYNDO GLOBAL INDONESIA'}`, 18, currentY + 21);

    const realizedFisik = calculatePhysicalProgress(workItems);
    const targetFisik = calculateTargetProgress(workItems);
    const deviasi = calculateDeviation(realizedFisik, targetFisik);

    const infoColX = pageWidth > 220 ? 150 : 110;
    doc.setFont('helvetica', 'bold');
    doc.text(`Progress Fisik: ${realizedFisik}%`, infoColX, currentY + 12);
    doc.text(`Target Schedule: ${targetFisik}%`, infoColX, currentY + 17);
    doc.setTextColor(deviasi < -5 ? 220 : 16, deviasi < -5 ? 38 : 185, deviasi < -5 ? 38 : 129);
    doc.text(`Deviasi: ${deviasi > 0 ? '+' : ''}${deviasi}%`, infoColX, currentY + 22);

    currentY += 34;
  }

  // Dynamic Content according to reportType
  if (customOptions?.includeDataTable !== false) {
    if (reportType === 'Progress' || reportType === 'Mingguan' || reportType === 'Bulanan') {
      doc.setTextColor(...navyColor);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.text(
        `Rincian Progress Item Pekerjaan (Time Schedule) - ${filteredWorkItems.length} Pekerjaan`,
        14,
        currentY
      );

      const tableData = filteredWorkItems.map((item) => [
        item.no,
        item.name,
        item.startDate,
        item.endDate,
        `${item.bobotPercent}%`,
        `${item.targetProgressPercent}%`,
        `${item.realizedProgressPercent}%`,
        item.status,
      ]);

      autoTable(doc, {
        startY: currentY + 3,
        head: [['No', 'Item Pekerjaan', 'Mulai', 'Selesai', 'Bobot', 'Target', 'Progress', 'Status']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: navyColor, textColor: 255, fontSize: 8, fontStyle: 'bold' },
        bodyStyles: { fontSize: 7, textColor: [30, 41, 59] },
        columnStyles: {
          0: { cellWidth: 10, halign: 'center' },
          1: { cellWidth: orientation === 'landscape' ? 120 : 65 },
          2: { cellWidth: 20 },
          3: { cellWidth: 20 },
          4: { cellWidth: 15, halign: 'right' },
          5: { cellWidth: 15, halign: 'right' },
          6: { cellWidth: 15, halign: 'right' },
          7: { cellWidth: 22, halign: 'center' },
        },
      });
    } else if (reportType === 'Keuangan' || reportType === 'Termin') {
      doc.setTextColor(...navyColor);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.text('Jadwal & Status Pembayaran Termin Proyek', 14, currentY);

      const tableData = filteredTerms.map((t) => [
        t.title,
        `${t.targetProgressPercent}%`,
        formatIDR(t.grossValue),
        formatIDR(t.retentionValue),
        formatIDR(t.netPayableValue),
        t.status,
        t.paymentDate || '-',
      ]);

      autoTable(doc, {
        startY: currentY + 3,
        head: [['Termin', 'Target Progress', 'Nilai Bruto', 'Retensi (5%)', 'Nilai Netto', 'Status', 'Tgl Bayar']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: navyColor, textColor: 255, fontSize: 8, fontStyle: 'bold' },
        bodyStyles: { fontSize: 7, textColor: [30, 41, 59] },
      });
    } else if (reportType === 'Material') {
      doc.setTextColor(...navyColor);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.text('Laporan Stok & Penggunaan Material Konstruksi', 14, currentY);

      const tableData = filteredMaterials.map((m) => [
        m.name,
        `${m.volumeTotal} ${m.unit}`,
        `${m.volumeUsed} ${m.unit}`,
        `${m.stockRemaining} ${m.unit}`,
        formatIDR(m.pricePerUnit),
        m.supplier,
      ]);

      autoTable(doc, {
        startY: currentY + 3,
        head: [['Material', 'Total Terima', 'Terpakai', 'Sisa Stok', 'Harga Satuan', 'Supplier']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: navyColor, textColor: 255, fontSize: 8, fontStyle: 'bold' },
        bodyStyles: { fontSize: 7, textColor: [30, 41, 59] },
      });
    } else if (reportType === 'Kurva-S') {
      doc.setTextColor(...navyColor);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.text('Analisis Progres Kurva-S Proyek Mingguan', 14, currentY);

      const sData = generateSCurveData(workItems);
      const tableData = sData.slice(0, 16).map((pt) => [
        pt.weekLabel,
        pt.date,
        `${pt.targetCumulativePercent}%`,
        pt.realizedCumulativePercent !== undefined ? `${pt.realizedCumulativePercent}%` : '-',
        pt.deviationPercent !== undefined ? `${pt.deviationPercent > 0 ? '+' : ''}${pt.deviationPercent}%` : '-',
      ]);

      autoTable(doc, {
        startY: currentY + 3,
        head: [['Minggu Ke', 'Tanggal Acuan', 'Target Kumulatif', 'Realisasi Kumulatif', 'Deviasi']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: navyColor, textColor: 255, fontSize: 8, fontStyle: 'bold' },
        bodyStyles: { fontSize: 7, textColor: [30, 41, 59] },
      });
    } else if (reportType === 'RAB') {
      doc.setTextColor(...navyColor);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.text('Rekapitulasi Rencana Anggaran Biaya (RAB) Proyek', 14, currentY);

      const currentRab = rabDoc || OFFICIAL_RAB_DOCUMENT;
      const tableData = currentRab.sectors.map((sec) => [
        `Sektor ${sec.sectorNumber}`,
        sec.name,
        `${sec.percentage.toFixed(2)}%`,
        formatIDR(sec.budget),
      ]);

      autoTable(doc, {
        startY: currentY + 3,
        head: [['Kode', 'Uraian Sektor Pekerjaan', 'Bobot', 'Alokasi Anggaran']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: navyColor, textColor: 255, fontSize: 8, fontStyle: 'bold' },
        bodyStyles: { fontSize: 7, textColor: [30, 41, 59] },
      });
    } else {
      // Daily log summary
      doc.setTextColor(...navyColor);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.text(`Catatan Monitoring Harian (${filteredDailyLogs.length} Laporan)`, 14, currentY);

      const tableData = filteredDailyLogs.map((log) => [
        log.date,
        log.weather,
        `${log.workerCount} Org`,
        log.mandorName,
        log.activitySummary,
        log.volumeDone,
      ]);

      autoTable(doc, {
        startY: currentY + 3,
        head: [['Tanggal', 'Cuaca', 'Pekerja', 'Mandor', 'Kegiatan Utama', 'Volume']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: navyColor, textColor: 255, fontSize: 8, fontStyle: 'bold' },
        bodyStyles: { fontSize: 7, textColor: [30, 41, 59] },
      });
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let nextSectionY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 10 : currentY + 50;

  // Custom Notes / Memo Disposisi
  if (customOptions?.customNotes && customOptions.customNotes.trim().length > 0) {
    if (nextSectionY + 30 > pageHeight - 30) {
      doc.addPage();
      nextSectionY = 20;
    }

    doc.setFillColor(255, 247, 237); // orange-50
    doc.setDrawColor(253, 186, 116); // orange-300
    doc.roundedRect(14, nextSectionY, pageWidth - 28, 22, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(194, 65, 12);
    doc.text('CATATAN KHUSUS & DISPOSISI LAPANGAN:', 18, nextSectionY + 6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    const splitNotes = doc.splitTextToSize(customOptions.customNotes, pageWidth - 36);
    doc.text(splitNotes, 18, nextSectionY + 12);

    nextSectionY += 26;
  }

  // =========================================================================
  // SECTION: DOKUMENTASI FOTO LAPANGAN PER KATEGORI (RINGKASAN & GRID RAPI)
  // =========================================================================
  if (customOptions?.includePhotos !== false && aggregatedPhotos.length > 0) {
    // Distinct known categories
    const knownCategories: PhotoCategory[] = [
      'Pondasi',
      'Struktur',
      'Lantai',
      'Atap',
      'Arsitektur',
      'Finishing',
      'MEP',
      'Progress Hari Ini',
    ];

    const categoryGroups: { category: string; photos: PhotoItem[] }[] = [];

    knownCategories.forEach((cat) => {
      const catPhotos = aggregatedPhotos.filter((p) => p.category === cat);
      if (catPhotos.length > 0) {
        const limit = customOptions?.maxPhotosPerCategory || 12;
        categoryGroups.push({ category: cat, photos: catPhotos.slice(0, limit) });
      }
    });

    // Any other category outside known list
    const remainingPhotos = aggregatedPhotos.filter(
      (p) => !knownCategories.includes(p.category)
    );
    if (remainingPhotos.length > 0) {
      categoryGroups.push({ category: 'Dokumentasi Lainnya', photos: remainingPhotos });
    }

    if (categoryGroups.length > 0) {
      // Start photo documentation section on fresh page
      doc.addPage();

      // Top Header Bar for Photo Documentation Page
      doc.setFillColor(...navyColor);
      doc.rect(0, 0, pageWidth, 20, 'F');
      doc.setFillColor(...orangeColor);
      doc.rect(0, 20, pageWidth, 1.5, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('LAMPIRAN DOKUMENTASI FOTO LAPANGAN RESMI (PROGRESS TERBARU)', 14, 11);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(203, 213, 225);
      doc.text(
        `Proyek: ${project.name} | Kontraktor: ${project.contractor || 'PT. BUMI KARYA SARANAMAS'} | MK: ${project.consultantMK || 'PT. BENNATIN SURYA CIPTA'}`,
        14,
        16.5
      );

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(255, 255, 255);
      doc.text(
        `Total: ${aggregatedPhotos.length} Foto Terarsip`,
        pageWidth - 14,
        12,
        { align: 'right' }
      );

      let photoY = 27;

      // 1. Executive Summary & Statistic Banner
      const summaryBoxH = 22;
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(14, photoY, pageWidth - 28, summaryBoxH, 2, 2, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(14, photoY, pageWidth - 28, summaryBoxH, 2, 2, 'D');

      // Left column: Info & Dates
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...navyColor);
      doc.text('Ringkasan Dokumentasi Visual Lapangan Terkini:', 18, photoY + 6);

      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);

      const latestPhotoDate = aggregatedPhotos[0]?.date || '-';
      const oldestPhotoDate = aggregatedPhotos[aggregatedPhotos.length - 1]?.date || '-';
      doc.text(`Periode Pengambilan: ${oldestPhotoDate} s/d ${latestPhotoDate}`, 18, photoY + 12);
      doc.text(
        `Status Verifikasi: Seluruh foto terverifikasi opname fisik lapangan bersama Konsultan MK`,
        18,
        photoY + 17
      );

      // Right metrics badge
      const badgeColX = pageWidth > 220 ? pageWidth - 80 : pageWidth - 65;
      doc.setFillColor(16, 185, 129); // emerald
      doc.roundedRect(badgeColX, photoY + 4, 50, 6, 1, 1, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(255, 255, 255);
      doc.text('DOKUMENTASI VALID', badgeColX + 25, photoY + 8, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`Kategori: ${categoryGroups.length} Sektor`, badgeColX + 25, photoY + 14, { align: 'center' });
      doc.text(`Dicetak: ${new Date().toISOString().split('T')[0]}`, badgeColX + 25, photoY + 18, { align: 'center' });

      photoY += summaryBoxH + 4;

      // 2. Category Distribution Pills
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(14, photoY, pageWidth - 28, 8, 1.5, 1.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(...navyColor);
      doc.text('Distribusi Kategori:', 18, photoY + 5.2);

      let pillX = 46;
      const categoryColors: Record<string, [number, number, number]> = {
        Pondasi: [2, 132, 199], // sky-600
        Struktur: [37, 99, 235], // blue-600
        Lantai: [13, 148, 136], // teal-600
        Atap: [79, 70, 229], // indigo-600
        Arsitektur: [217, 119, 6], // amber-600
        Finishing: [234, 88, 12], // orange-600
        MEP: [124, 58, 237], // purple-600
        'Progress Hari Ini': [5, 150, 105], // emerald-600
      };

      categoryGroups.forEach((cg) => {
        if (pillX + 26 < pageWidth - 16) {
          const color = categoryColors[cg.category] || [71, 85, 105];
          doc.setFillColor(...color);
          doc.roundedRect(pillX, photoY + 1.5, 24, 5, 1, 1, 'F');
          doc.setTextColor(255, 255, 255);
          doc.setFontSize(6);
          doc.setFont('helvetica', 'bold');
          const catName = cg.category.length > 10 ? cg.category.substring(0, 9) + '.' : cg.category;
          doc.text(`${catName} (${cg.photos.length})`, pillX + 12, photoY + 4.8, { align: 'center' });
          pillX += 26;
        }
      });

      photoY += 13;

      // Columns Configuration: 2 columns in portrait, 3 in landscape
      const cols = orientation === 'landscape' ? 3 : 2;
      const totalWidth = pageWidth - 28;
      const gap = 6;
      const colWidth = (totalWidth - gap * (cols - 1)) / cols;
      const cardHeight = 70; // 38mm photo + 32mm structured text
      const imgH = 38;
      const imgW = colWidth - 4;

      for (const group of categoryGroups) {
        // Ensure category header does not collide with page boundary
        if (photoY + 24 > pageHeight - 25) {
          doc.addPage();
          doc.setFillColor(...navyColor);
          doc.rect(0, 0, pageWidth, 14, 'F');
          doc.setFillColor(...orangeColor);
          doc.rect(0, 14, pageWidth, 1, 'F');

          doc.setTextColor(255, 255, 255);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9.5);
          doc.text(`LAMPIRAN DOKUMENTASI FOTO LAPANGAN (Lanjutan) - ${project.name}`, 14, 9);

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7);
          doc.setTextColor(203, 213, 225);
          doc.text('Dokumentasi Resmi Proyek', pageWidth - 14, 9, { align: 'right' });
          photoY = 20;
        }

        // Category Header Strip
        doc.setFillColor(241, 245, 249);
        doc.roundedRect(14, photoY, pageWidth - 28, 7.5, 1.5, 1.5, 'F');
        doc.setFillColor(...orangeColor);
        doc.rect(14, photoY, 3, 7.5, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(...navyColor);
        doc.text(
          `KATEGORI: ${group.category.toUpperCase()} (${group.photos.length} Foto Dokumentasi Terbaru)`,
          20,
          photoY + 5.2
        );
        photoY += 11;

        // Render photo cards in grid
        for (let i = 0; i < group.photos.length; i++) {
          const photo = group.photos[i];
          const colIndex = i % cols;

          // Check row overflow
          if (colIndex === 0 && photoY + cardHeight > pageHeight - 22) {
            doc.addPage();
            doc.setFillColor(...navyColor);
            doc.rect(0, 0, pageWidth, 14, 'F');
            doc.setFillColor(...orangeColor);
            doc.rect(0, 14, pageWidth, 1, 'F');

            doc.setTextColor(255, 255, 255);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9.5);
            doc.text(`LAMPIRAN DOKUMENTASI FOTO LAPANGAN (Lanjutan) - ${project.name}`, 14, 9);

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7);
            doc.setTextColor(203, 213, 225);
            doc.text('Dokumentasi Resmi Proyek', pageWidth - 14, 9, { align: 'right' });
            photoY = 20;
          }

          const cardX = 14 + colIndex * (colWidth + gap);

          // Card Outer Border
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(226, 232, 240);
          doc.roundedRect(cardX, photoY, colWidth, cardHeight, 2, 2, 'FD');

          // Photo Frame Container
          const imgX = cardX + 2;
          const imgY = photoY + 2;

          let imageDrawn = false;
          try {
            const dataUrl = await fetchImageDataUrl(photo.url);
            if (dataUrl) {
              doc.addImage(dataUrl, 'JPEG', imgX, imgY, imgW, imgH, undefined, 'FAST');
              imageDrawn = true;
            }
          } catch {
            imageDrawn = false;
          }

          if (!imageDrawn) {
            // Elegant blueprint CAD illustration placeholder
            doc.setFillColor(15, 23, 42); // slate-900
            doc.roundedRect(imgX, imgY, imgW, imgH, 1.5, 1.5, 'F');

            // Draw technical grid lines
            doc.setDrawColor(30, 41, 59);
            doc.setLineWidth(0.2);
            for (let gx = imgX + 8; gx < imgX + imgW; gx += 10) {
              doc.line(gx, imgY, gx, imgY + imgH);
            }
            for (let gy = imgY + 6; gy < imgY + imgH; gy += 8) {
              doc.line(imgX, gy, imgX + imgW, gy);
            }

            // Center crosshair / target box
            const cx = imgX + imgW / 2;
            const cy = imgY + imgH / 2;
            doc.setDrawColor(249, 115, 22); // orange
            doc.rect(cx - 8, cy - 6, 16, 12, 'D');

            doc.setTextColor(255, 255, 255);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            doc.text('[DOKUMENTASI TEKNIS]', cx, cy - 1, { align: 'center' });

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(6.5);
            doc.setTextColor(148, 163, 184);
            doc.text(photo.category, cx, cy + 3.5, { align: 'center' });
          }

          // Inner border around image
          doc.setDrawColor(203, 213, 225);
          doc.setLineWidth(0.3);
          doc.rect(imgX, imgY, imgW, imgH, 'D');

          // Top-left Category Pill on photo
          const catBadgeColor = categoryColors[photo.category] || [234, 88, 12];
          doc.setFillColor(...catBadgeColor);
          doc.roundedRect(imgX + 1.5, imgY + 1.5, 22, 4.5, 0.8, 0.8, 'F');
          doc.setTextColor(255, 255, 255);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(5.5);
          const catBadgeText = photo.category.length > 12 ? photo.category.substring(0, 11) : photo.category;
          doc.text(catBadgeText, imgX + 12.5, imgY + 4.5, { align: 'center' });

          // Top-right Date Stamp Pill on photo
          doc.setFillColor(15, 23, 42); // dark navy
          doc.roundedRect(imgX + imgW - 20, imgY + 1.5, 18.5, 4.5, 0.8, 0.8, 'F');
          doc.setTextColor(255, 255, 255);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(5.5);
          doc.text(photo.date, imgX + imgW - 10.75, imgY + 4.5, { align: 'center' });

          // Structured text & info area below photo
          const contentY = imgY + imgH + 2.5;

          // Title
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.5);
          doc.setTextColor(...navyColor);
          const splitTitle = doc.splitTextToSize(photo.title, colWidth - 6);
          const titleLine1 = splitTitle[0] || photo.title;
          doc.text(titleLine1, cardX + 3, contentY + 2);

          // Meta row: Uploader & Status
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6);
          doc.setTextColor(100, 116, 139);
          const uploaderStr = `Oleh: ${photo.uploadedBy || 'Site Manager'}`;
          const truncatedUploader = uploaderStr.length > 32 ? uploaderStr.substring(0, 30) + '..' : uploaderStr;
          doc.text(truncatedUploader, cardX + 3, contentY + 6.5);

          doc.setFont('helvetica', 'bold');
          doc.setTextColor(5, 150, 105); // emerald
          doc.text('✓ Validasi Lapangan', cardX + colWidth - 3, contentY + 6.5, { align: 'right' });

          // Notes / Technical description box
          const notesBoxY = contentY + 8.5;
          const notesBoxH = 15;
          doc.setFillColor(248, 250, 252);
          doc.setDrawColor(241, 245, 249);
          doc.roundedRect(cardX + 2.5, notesBoxY, colWidth - 5, notesBoxH, 1, 1, 'FD');

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(5.5);
          doc.setTextColor(51, 65, 85);
          const noteText = photo.notes || 'Dokumentasi progress fisik terverifikasi tim pengawas teknis di lokasi proyek.';
          const splitNotes = doc.splitTextToSize(noteText, colWidth - 8);
          const displayNotes = splitNotes.slice(0, 2);
          doc.text(displayNotes, cardX + 4.5, notesBoxY + 4);

          // Advance row if last column or last item in category
          if (colIndex === cols - 1 || i === group.photos.length - 1) {
            photoY += cardHeight + 4;
          }
        }

        photoY += 3;
      }

      nextSectionY = photoY + 5;
    }
  }

  // =========================================================================
  // SIGNATURES SECTION
  // =========================================================================
  if (customOptions?.includeSignatures !== false) {
    if (nextSectionY + 48 > pageHeight - 15) {
      doc.addPage();
      nextSectionY = 25;
    }

    const sigY = nextSectionY + 10;
    const reportRef = `LAP-${reportType.toUpperCase()}/${project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}`;
    const reportSignDate = new Date().toISOString().split('T')[0];

    const includeSiteManager = customOptions?.signatories?.siteManager !== false;
    const includeDirector = customOptions?.signatories?.director !== false;
    const includeSupervisoryMK = customOptions?.signatories?.supervisoryMK === true;

    const renderReportSigCol = (
      centerX: number,
      header: string,
      role: string,
      name: string,
      company: string
    ) => {
      doc.setFontSize(8);
      doc.setTextColor(...navyColor);
      doc.setFont('helvetica', 'bold');
      doc.text(header, centerX, sigY, { align: 'center' });
      doc.text(role, centerX, sigY + 4, { align: 'center' });
      const qrPayload = buildQRSignaturePayload({
        role,
        name,
        docRef: reportRef,
        signedAt: reportSignDate,
      });
      const afterQrY = drawQRSignaturePDF(doc, qrPayload, centerX, sigY + 6, 14, {
        showLabel: true,
        showHash: true,
      });
      doc.setFontSize(7.8);
      doc.setTextColor(...navyColor);
      doc.setFont('helvetica', 'bold');
      doc.text(`( ${name} )`, centerX, afterQrY + 3.6, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(...grayColor);
      doc.text(company, centerX, afterQrY + 6.8, { align: 'center' });
    };

    if (includeSupervisoryMK) {
      // 3 Signatures: Kontraktor, Konsultan Pengawas (MK), Owner/Direktur
      const colW = (pageWidth - 28) / 3;
      renderReportSigCol(
        14 + colW * 0.5,
        'Dibuat Oleh,',
        'Kontraktor Pelaksana',
        project.siteManager || 'EKO YULIANTO',
        project.contractor || 'PT. BUMI KARYA SARANAMAS'
      );
      renderReportSigCol(
        14 + colW * 1.5,
        'Diperiksa Oleh,',
        'Konsultan Pengawas (MK)',
        project.consultantMK || 'SAEPUL ANWAR',
        'PT. BENNATIN SURYA CIPTA'
      );
      renderReportSigCol(
        14 + colW * 2.5,
        'Disetujui Oleh,',
        'Pemberi Tugas (Owner)',
        project.director || 'HASANUDIN',
        project.owner || 'PT. FORESYNDO GLOBAL INDONESIA'
      );
    } else {
      // Standard 2 Signatures
      if (includeSiteManager) {
        renderReportSigCol(
          48,
          'Dibuat Oleh,',
          'Kontraktor Pelaksana',
          project.siteManager || 'EKO YULIANTO',
          project.contractor || 'PT. BUMI KARYA SARANAMAS'
        );
      }

      if (includeDirector) {
        renderReportSigCol(
          pageWidth - 48,
          'Disetujui Oleh,',
          'Pemberi Tugas (Owner)',
          project.director || 'HASANUDIN',
          project.owner || 'PT. FORESYNDO GLOBAL INDONESIA'
        );
      }
    }
  }

  // Generate clean filename
  const dateSuffix = hasDateFilter && startDate && endDate ? `_${startDate}_sd_${endDate}` : `_${new Date().toISOString().split('T')[0]}`;
  const fileName = `Laporan_${reportType}_${project.name.replace(/[^a-zA-Z0-9]/g, '_')}${dateSuffix}.pdf`;
  doc.save(fileName);
}


/**
 * Export Excel File (.xlsx)
 */
export function generateExcelReport(
  reportType: 'Harian' | 'Mingguan' | 'Bulanan' | 'Progress' | 'Termin' | 'Material' | 'Keuangan' | 'RAB' | 'Kurva-S',
  project: ProjectInfo,
  workItems: WorkItem[],
  terms: PaymentTerm[],
  dailyLogs: DailyLog[],
  materials: MaterialItem[],
  rabDoc?: OfficialRABDocument
) {
  const wb = XLSX.utils.book_new();
  const rabData = rabDoc || OFFICIAL_RAB_DOCUMENT;

  // Project Info sheet
  const projectSummary = [
    ['RINGKASAN EKSEKUTIF PROYEK', ''],
    ['NAMA PROYEK', project.name],
    ['PEMILIK (OWNER)', project.owner || 'PT. FORESYNDO GLOBAL INDONESIA'],
    ['KONTRAKTOR PELAKSANA', project.contractor || 'PT. BUMI KARYA SARANAMAS'],
    ['LOKASI PROYEK', project.location],
    ['NOMOR KONTRAK', project.contractNumber],
    ['NILAI KONTRAK (RP)', project.contractValue],
    ['TANGGAL MULAI', project.startDate],
    ['TARGET SELESAI', project.targetEndDate],
    ['STATUS PROYEK', project.status],
    ['', ''],
    ['PEJABAT & PENANGGUNG JAWAB RESMI', ''],
    ['DIREKTUR UTAMA (OWNER)', project.director || 'HASANUDIN'],
    ['KONSULTAN PENGAWAS (KUASA DIREKTUR MK)', project.consultantMK || 'SAEPUL ANWAR'],
    ['DIREKTUR UTAMA (KONTRAKTOR)', project.contractorProfile?.management?.director || 'Ir. SUHADI'],
    ['SITE MANAGER (PELAKSANA LAPANGAN)', project.siteManager || 'EKO YULIANTO'],
    ['LEAD QC ENGINEER (MUTU)', project.qcEngineer || 'KIKI'],
    ['ADMIN KEUANGAN & LOGISTIK', project.financeAdmin || 'COKRO'],
    ['LEAD QUANTITY SURVEYOR / ESTIMATOR', project.estimator || 'IHSAN'],
    ['PROJECT MANAGER LAPANGAN', project.projectManager || 'JAKA SEPTIANDANA'],
    ['PENGAWAS EKSTERNAL / MK', project.inspector || 'Tamu Pengawas'],
    ['', ''],
    ['INDIKATOR KINERJA PROYEK', ''],
    ['PROGRESS FISIK REALISASI (%)', calculatePhysicalProgress(workItems)],
    ['TARGET PROGRESS RENCANA (%)', calculateTargetProgress(workItems)],
    ['DEVIASI PROGRESS (%)', calculateDeviation(calculatePhysicalProgress(workItems), calculateTargetProgress(workItems))],
  ];
  const wsInfo = XLSX.utils.aoa_to_sheet(projectSummary);
  XLSX.utils.book_append_sheet(wb, wsInfo, 'Summary Proyek');

  // S-Curve Sheet
  const scurveData = generateSCurveData(workItems);
  const scurveRows = scurveData.map((pt) => ({
    'Minggu': pt.weekLabel,
    'Tanggal Opname': pt.date,
    'Target Kumulatif (%)': pt.targetCumulativePercent,
    'Realisasi Fisik Kumulatif (%)': pt.realizedCumulativePercent ?? '',
    'Deviasi (%)': pt.deviationPercent ?? '',
  }));
  const wsSCurve = XLSX.utils.json_to_sheet(scurveRows);
  XLSX.utils.book_append_sheet(wb, wsSCurve, 'Analisis Kurva-S');

  // RAB Detail Sheet
  const rabSectorRows = rabData.sectors.map((s) => ({
    'No Sektor': s.sectorNumber,
    'Nama Sektor': s.name,
    'Anggaran (Rp)': s.budget,
    'Bobot (%)': s.percentage,
  }));
  const wsRABSectors = XLSX.utils.json_to_sheet(rabSectorRows);
  XLSX.utils.book_append_sheet(wb, wsRABSectors, 'RAB Rekap Sektor');

  const rabItemRows = rabData.detailItems.map((item) => ({
    Kode: item.code,
    'Sektor No': item.sectorNumber,
    'Uraian Pekerjaan': item.description,
    Volume: item.volume,
    Satuan: item.unit,
    'Harga Satuan (Rp)': item.unitPrice,
    'Total Harga (Rp)': item.totalPrice,
    'Bobot (%)': item.bobotPercent,
    'Target 25% (%)': item.targetProgress25Percent || 0,
  }));
  const wsRABItems = XLSX.utils.json_to_sheet(rabItemRows);
  XLSX.utils.book_append_sheet(wb, wsRABItems, 'RAB Rincian Sub-Item');

  // Time Schedule Sheet
  const workScheduleRows = workItems.map((item) => ({
    No: item.no,
    Kategori: item.category,
    'Item Pekerjaan': item.name,
    Mulai: item.startDate,
    Selesai: item.endDate,
    'Durasi (Hari)': item.durationDays,
    'Bobot (%)': item.bobotPercent,
    'Target (%)': item.targetProgressPercent,
    'Realisasi (%)': item.realizedProgressPercent,
    Volume: `${item.volumeRealized} / ${item.volumeTarget} ${item.unit}`,
    Status: item.status,
    Keterangan: item.notes,
  }));
  const wsSchedule = XLSX.utils.json_to_sheet(workScheduleRows);
  XLSX.utils.book_append_sheet(wb, wsSchedule, 'Time Schedule');

  // Payment Terms Sheet
  const termsRows = terms.map((t) => ({
    Termin: t.title,
    'Target Progress': `${t.targetProgressPercent}%`,
    'Nilai Bruto (Rp)': t.grossValue,
    'Retensi 5% (Rp)': t.retentionValue,
    'Nilai Netto (Rp)': t.netPayableValue,
    Status: t.status,
    'Tanggal Bayar': t.paymentDate || '-',
    Catatan: t.notes || '',
  }));
  const wsTerms = XLSX.utils.json_to_sheet(termsRows);
  XLSX.utils.book_append_sheet(wb, wsTerms, 'Pembayaran Termin');

  // Daily Logs Sheet
  const dailyRows = dailyLogs.map((log) => ({
    Tanggal: log.date,
    Cuaca: log.weather,
    'Jumlah Pekerja': log.workerCount,
    Mandor: log.mandorName,
    Kegiatan: log.activitySummary,
    Volume: log.volumeDone,
    Catatan: log.notes,
  }));
  const wsDaily = XLSX.utils.json_to_sheet(dailyRows);
  XLSX.utils.book_append_sheet(wb, wsDaily, 'Monitoring Harian');

  // Materials Sheet
  const matRows = materials.map((m) => ({
    Material: m.name,
    'Total Volume': m.volumeTotal,
    Terpakai: m.volumeUsed,
    'Sisa Stok': m.stockRemaining,
    Satuan: m.unit,
    'Harga Satuan': m.pricePerUnit,
    Supplier: m.supplier,
  }));
  const wsMat = XLSX.utils.json_to_sheet(matRows);
  XLSX.utils.book_append_sheet(wb, wsMat, 'Material');

  XLSX.writeFile(wb, `Monitoring_Proyek_FORESYNDO2_${reportType}_${new Date().toISOString().split('T')[0]}.xlsx`);
}

/**
 * Generate official Berita Acara Serah Terima (BAST-1) PDF Document
 * with comprehensive work details, tripartite parties, and visual digital signatures
 */
export function generateBASTPDF(
  bast: BASTSubmissionData,
  project: ProjectInfo,
  workItems: WorkItem[] = []
) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const navyColor: [number, number, number] = [15, 23, 42]; // #0F172A
  const orangeColor: [number, number, number] = [249, 115, 22]; // #F97316
  const emeraldColor: [number, number, number] = [16, 185, 129]; // #10B981
  const blueColor: [number, number, number] = [29, 78, 216]; // #1D4ED8
  const grayColor: [number, number, number] = [100, 116, 139]; // #64748B
  const redColor: [number, number, number] = [239, 68, 68]; // #EF4444

  // Helper function to render a page header
  const renderHeader = (isFirstPage: boolean = true) => {
    doc.setFillColor(...navyColor);
    doc.rect(0, 0, pageWidth, 24, 'F');
    doc.setFillColor(...orangeColor);
    doc.rect(0, 24, pageWidth, 2, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(project.owner || 'PT. FORESYNDO GLOBAL INDONESIA', 14, 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text('DEVELOPMENT & GENERAL CONTRACTOR - BANDARA KERTAJATI', 14, 15);
    doc.text(`Lokasi: ${project.location} | Sistem ERP Monitoring Proyek Terpadu`, 14, 19.5);

    // Right side badge
    doc.setFillColor(30, 41, 59);
    doc.roundedRect(pageWidth - 68, 4.5, 54, 15, 1.5, 1.5, 'F');
    doc.setDrawColor(51, 65, 85);
    doc.roundedRect(pageWidth - 68, 4.5, 54, 15, 1.5, 1.5, 'D');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...orangeColor);
    doc.text('DOKUMEN RESMI TRIPARTIT', pageWidth - 41, 9.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(255, 255, 255);
    doc.text(`No: ${bast.bastNumber}`, pageWidth - 41, 15.5, { align: 'center' });
  };

  // Render first page header
  renderHeader(true);

  // 1. Title Block
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('BERITA ACARA SERAH TERIMA PERTAMA PEKERJAAN (BAST - 1)', pageWidth / 2, 33, { align: 'center' });

  doc.setFontSize(9);
  doc.setTextColor(...orangeColor);
  doc.text(bast.title || 'Serah Terima Pertama Fisik Proyek (PHO)', pageWidth / 2, 38, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...grayColor);
  doc.text(
    `No. Permohonan: ${bast.submissionNumber} | Kontrak: ${project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}`,
    pageWidth / 2,
    42.5,
    { align: 'center' }
  );

  // 2. Detail Pekerjaan Summary Card
  const infoCardY = 46;
  const infoCardH = 37;
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, infoCardY, pageWidth - 28, infoCardH, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, infoCardY, pageWidth - 28, infoCardH, 2, 2, 'D');

  // Left Column Details
  doc.setFontSize(8.5);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text('Detail & Lingkup Pekerjaan Proyek:', 18, infoCardY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(`Nama Proyek: ${project.name}`, 18, infoCardY + 12);
  doc.text(`Lokasi Fisik: ${project.location}`, 18, infoCardY + 17.5);

  const scope = bast.scopeDescription || 'Seluruh sektor pekerjaan konstruksi fisik sesuai klausul kontrak.';
  const wrappedScope = doc.splitTextToSize(`Lingkup: ${scope}`, 90);
  doc.text(wrappedScope.slice(0, 2), 18, infoCardY + 23);

  const nominalVal = bast.contractNominal || project.contractValue;
  doc.setFont('helvetica', 'bold');
  doc.text(`Nilai Nominal BAST: ${formatIDR(nominalVal)}`, 18, infoCardY + 33);

  // Right Column Details
  doc.setFont('helvetica', 'bold');
  doc.text('Parameter Waktu & Penjaminan:', 114, infoCardY + 6);

  doc.setFont('helvetica', 'normal');
  doc.text(`Tanggal Serah Terima: ${bast.handoverDate || bast.submissionDate}`, 114, infoCardY + 12);
  doc.text(`Progress Fisik: 100.0% (Lulus Uji Teknis & Verifikasi)`, 114, infoCardY + 17.5);

  const retentionVal = bast.retentionValue || nominalVal * 0.05;
  doc.text(`Masa Pemeliharaan: 180 Hari (s/d ${bast.maintenanceEndDate || 'N/A'})`, 114, infoCardY + 23);
  doc.text(`Jaminan Retensi 5%: ${formatIDR(retentionVal)}`, 114, infoCardY + 28.5);

  const stageLabel =
    bast.stage === 'finalized'
      ? 'FINAL SAH (3 PIHAK TTD)'
      : bast.stage === 'owner_approved'
      ? 'DISETUJUI OWNER'
      : bast.stage === 'mk_recommended'
      ? 'DIREKOMENDASIKAN MK'
      : bast.stage === 'submitted'
      ? 'DIAJUKAN KE MK'
      : 'DRAFT PENGAJUAN';

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...(bast.stage === 'finalized' ? emeraldColor : orangeColor));
  doc.text(`Status Dokumen: ${stageLabel}`, 114, infoCardY + 34);

  // 3. Statement & Parties Description
  const stmtY = 87;
  doc.setFontSize(8);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text('Pernyataan Tripartit & Para Pihak Terkait:', 14, stmtY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Pada hari ini, ${bast.handoverDate || bast.submissionDate}, kami yang bertanda tangan di bawah ini secara sah mewakili masing-masing pihak:`,
    14,
    stmtY + 4.5
  );

  const contractorName = bast.contractorSignature.name || project.siteManager || 'EKO YULIANTO';
  const mkName = bast.mkSignature.name || project.consultantMK || 'SAEPUL ANWAR';
  const ownerName = bast.ownerSignature.name || project.director || 'HASANUDIN';

  doc.setFont('helvetica', 'bold');
  doc.text(`1. ${contractorName}`, 16, stmtY + 9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`- Jabatan: ${bast.contractorPosition || 'Site Manager Lapangan'}, bertindak untuk dan atas nama Kontraktor Pelaksana PT. BUMI KARYA SARANAMAS (PIHAK PERTAMA).`, 48, stmtY + 9.5);

  doc.setFont('helvetica', 'bold');
  doc.text(`2. ${mkName}`, 16, stmtY + 14);
  doc.setFont('helvetica', 'normal');
  doc.text(`- Jabatan: Kuasa Direktur PT. BENNATIN SURYA CIPTA, bertindak sebagai Konsultan Manajemen Konstruksi (PIHAK KETIGA).`, 48, stmtY + 14);

  doc.setFont('helvetica', 'bold');
  doc.text(`3. ${ownerName}`, 16, stmtY + 18.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`- Jabatan: Direktur Utama PT. FORESYNDO GLOBAL INDONESIA, bertindak untuk dan atas nama Pemilik Proyek (PIHAK KEDUA).`, 48, stmtY + 18.5);

  // 4. Work Items Table Breakdown
  const tableData =
    workItems.length > 0
      ? workItems.map((wi) => [
          wi.no,
          wi.name,
          formatIDR(wi.volumeTarget),
          '100%',
          '✓ LULUS (Uji Fungsi Selesai)',
          'Sesuai Spesifikasi Teknis',
        ])
      : [
          ['01', 'Pekerjaan Struktur Bawah & Pondasi Tiang Pancang', formatIDR(nominalVal * 0.3), '100%', '✓ LULUS', 'Inspeksi & Tes Beban Ok'],
          ['02', 'Pekerjaan Struktur Utama Beton Bertulang & Baja', formatIDR(nominalVal * 0.35), '100%', '✓ LULUS', 'Uji Kuat Tekan Beton K-350'],
          ['03', 'Pekerjaan Arsitektur, Dinding & Finishing Interior', formatIDR(nominalVal * 0.2), '100%', '✓ LULUS', 'Toleransi Presisi Terpenuhi'],
          ['04', 'Pekerjaan Mekanikal, Elektrikal & Plumbing (MEP)', formatIDR(nominalVal * 0.15), '100%', '✓ LULUS', 'Commissioning Test Selesai'],
        ];

  autoTable(doc, {
    startY: stmtY + 22.5,
    head: [['No', 'Sektor / Lingkup Pekerjaan', 'Anggaran (Rp)', 'Progress', 'Status Uji Mutu', 'Keterangan Audit']],
    body: tableData,
    theme: 'grid',
    headStyles: {
      fillColor: navyColor,
      textColor: 255,
      fontSize: 7,
      fontStyle: 'bold',
      halign: 'center',
    },
    bodyStyles: { fontSize: 6.5, textColor: [30, 41, 59], cellPadding: 1.2 },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 70, fontStyle: 'bold' },
      2: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
      3: { cellWidth: 16, halign: 'center', textColor: [16, 185, 129], fontStyle: 'bold' },
      4: { cellWidth: 32, halign: 'center', textColor: [29, 78, 216], fontStyle: 'bold' },
      5: { cellWidth: 26, fontSize: 6 },
    },
    margin: { left: 14, right: 14 },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 4 : 160;

  // If table went too far down, add page for signatures
  if (currentY > pageHeight - 65) {
    doc.addPage();
    renderHeader(false);
    currentY = 32;
  }

  // 5. Warranty & Maintenance Provision Box
  doc.setFillColor(254, 243, 199);
  doc.roundedRect(14, currentY, pageWidth - 28, 14, 1.5, 1.5, 'F');
  doc.setDrawColor(245, 158, 11);
  doc.roundedRect(14, currentY, pageWidth - 28, 14, 1.5, 1.5, 'D');

  doc.setFontSize(7);
  doc.setTextColor(146, 64, 14);
  doc.setFont('helvetica', 'bold');
  doc.text('Klausul Jaminan Masa Pemeliharaan & Retensi 5%:', 18, currentY + 4.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text(
    `Selama masa pemeliharaan 180 hari kalender (hingga ${bast.maintenanceEndDate || 'berakhirnya masa garansi'}), Kontraktor wajib menuntaskan cacat mutu tersembunyi.`,
    18,
    currentY + 8.5
  );
  doc.text(
    `Dana retensi 5% sebesar ${formatIDR(retentionVal)} akan dicairkan penuh saat penerbitan Berita Acara Serah Terima Akhir (BAST-2 / FHO).`,
    18,
    currentY + 12
  );

  currentY += 18;

  // Check if signatures fit on current page
  const sigHeight = 46;
  if (currentY + sigHeight + 14 > pageHeight) {
    doc.addPage();
    renderHeader(false);
    currentY = 32;
  }

  // 6. Visual Digital Signatures Section (3 Columns)
  doc.setFontSize(8.5);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text('LEMBAR PENGESAHAN TANDA TANGAN DIGITAL TRIPARTIT:', 14, currentY);

  const sigBoxY = currentY + 3.5;
  const colWidth = (pageWidth - 28 - 2 * 4) / 3; // 58 mm each

  // Signature Config
  const sigCols = [
    {
      title: 'PIHAK PERTAMA (KONTRAKTOR)',
      name: contractorName,
      position: bast.contractorPosition || 'Site Manager Lapangan',
      signed: bast.contractorSignature.signed,
      signedAt: bast.contractorSignature.signedAt || '2028-01-03 14:30 WIB',
      signatureData: bast.contractorSignature.signatureData,
      roleTag: 'KONTRAKTOR PELAKSANA',
      hashPrefix: 'KTR',
      accentColor: blueColor,
    },
    {
      title: 'PIHAK KETIGA (PENGAWAS MK)',
      name: mkName,
      position: 'Team Leader Konsultan MK',
      signed: bast.mkSignature.signed,
      signedAt: bast.mkSignature.signedAt || '2028-01-04 10:15 WIB',
      signatureData: bast.mkSignature.signatureData,
      roleTag: 'KONSULTAN MANAJEMEN KONSTRUKSI',
      hashPrefix: 'MK',
      accentColor: orangeColor,
    },
    {
      title: 'PIHAK KEDUA (OWNER / DIREKTUR)',
      name: ownerName,
      position: 'Direktur Utama PT. FORESYNDO GLOBAL INDONESIA',
      signed: bast.ownerSignature.signed,
      signedAt: bast.ownerSignature.signedAt || '2028-01-05 09:00 WIB',
      signatureData: bast.ownerSignature.signatureData,
      roleTag: 'PENGEMBANG & PEMILIK PROYEK',
      hashPrefix: 'DIR',
      accentColor: emeraldColor,
    },
  ];

  sigCols.forEach((sig, idx) => {
    const colX = 14 + idx * (colWidth + 4);

    // Box Container
    doc.setFillColor(sig.signed ? 248 : 254, sig.signed ? 250 : 242, sig.signed ? 252 : 242);
    doc.roundedRect(colX, sigBoxY, colWidth, sigHeight, 2, 2, 'F');
    doc.setDrawColor(sig.signed ? sig.accentColor[0] : 239, sig.signed ? sig.accentColor[1] : 68, sig.signed ? sig.accentColor[2] : 68);
    doc.setLineWidth(0.3);
    doc.roundedRect(colX, sigBoxY, colWidth, sigHeight, 2, 2, 'D');

    // Header strip for this column
    doc.setFillColor(...navyColor);
    doc.rect(colX, sigBoxY, colWidth, 6, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.text(sig.title, colX + colWidth / 2, sigBoxY + 4, { align: 'center' });

    // Signer Name
    doc.setTextColor(...navyColor);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(sig.name, colX + colWidth / 2, sigBoxY + 10, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(...grayColor);
    doc.text(sig.roleTag, colX + colWidth / 2, sigBoxY + 13, { align: 'center' });

    // Signature Area
    const innerSigY = sigBoxY + 15;
    const innerSigH = 21;
    doc.setFillColor(sig.signed ? 255 : 250, sig.signed ? 255 : 245, sig.signed ? 255 : 245);
    doc.roundedRect(colX + 3, innerSigY, colWidth - 6, innerSigH, 1, 1, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(colX + 3, innerSigY, colWidth - 6, innerSigH, 1, 1, 'D');

    if (sig.signed) {
      // Always render a crisp scannable QR barcode digital signature
      const qrPayload = buildQRSignaturePayload({
        role: sig.roleTag,
        name: sig.name,
        docRef: bast.submissionNumber || bast.submissionId,
        signedAt: sig.signedAt,
      });
      drawQRSignaturePDF(doc, qrPayload, colX + colWidth / 2, innerSigY + 1.1, 14.5, {
        showLabel: true,
        label: 'TTD QR Sah',
      });

      // Timestamp & Hash code below signature area
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5);
      doc.setTextColor(...grayColor);
      doc.text(`Waktu: ${sig.signedAt}`, colX + colWidth / 2, sigBoxY + 39, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...navyColor);
      doc.text(`ID: ${buildSignatureHash(qrPayload)}`, colX + colWidth / 2, sigBoxY + 42.5, {
        align: 'center',
      });
    } else {
      // Pending Signature Graphic Box
      doc.setDrawColor(...redColor);
      doc.setLineWidth(0.3);
      doc.line(colX + 8, innerSigY + 5, colX + colWidth - 8, innerSigY + 16);
      doc.line(colX + 8, innerSigY + 16, colX + colWidth - 8, innerSigY + 5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...redColor);
      doc.text('[ BELUM DITANDATANGANI ]', colX + colWidth / 2, innerSigY + 11.5, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.5);
      doc.setTextColor(...grayColor);
      doc.text('Menunggu Pengesahan Berkas', colX + colWidth / 2, sigBoxY + 41, { align: 'center' });
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(71, 85, 105);
    doc.text(sig.position, colX + colWidth / 2, sigBoxY + 45.5, { align: 'center' });
  });

  // 7. Security Footer Certificate Strip
  const footerY = Math.min(pageHeight - 11, sigBoxY + sigHeight + 4);
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(14, footerY, pageWidth - 28, 7.5, 1, 1, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, footerY, pageWidth - 28, 7.5, 1, 1, 'D');

  doc.setFontSize(5.5);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text('SERTIFIKASI KEABSAHAN DOKUMEN ELEKTRONIK (UU ITE NO. 11/2008 & PP NO. 71/2019):', 17, footerY + 3.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5);
  doc.setTextColor(...grayColor);
  const printTimestamp = new Date().toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'medium' });
  doc.text(
    `Keaslian naskah BAST ini dijamin melalui enkripsi SHA-256 digital | Kode Verifikasi: QR-AUTH-BAST-${bast.bastNumber.replace(/[^A-Z0-9]/gi, '')} | Dicetak: ${printTimestamp}`,
    17,
    footerY + 5.8
  );

  // Save the PDF file
  const safeDocName = bast.bastNumber.replace(/[^a-zA-Z0-9]/g, '_');
  doc.save(`BAST_Resmi_${safeDocName}_${new Date().toISOString().split('T')[0]}.pdf`);
}

/**
 * Generate official PDF for any Project Document (DED Drawing, SPK Contract, Meeting Minute, Legal Permit, or Uploaded PDF/Image)
 */
export function generateProjectDocumentPDF(
  docItem: ProjectDocument,
  project?: Partial<ProjectInfo>
) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const navyColor: [number, number, number] = [15, 23, 42]; // #0F172A
  const orangeColor: [number, number, number] = [249, 115, 22]; // #F97316
  const emeraldColor: [number, number, number] = [16, 185, 129];
  const redColor: [number, number, number] = [239, 68, 68];
  const grayColor: [number, number, number] = [100, 116, 139];

  // Letterhead Header
  doc.setFillColor(...navyColor);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setFillColor(...orangeColor);
  doc.rect(0, 26, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(project?.owner || 'PT. FORESYNDO GLOBAL INDONESIA', 14, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Proyek Pembangunan Gedung: ${project?.name || 'Foresyndo 2'}`, 14, 16.5);
  doc.text(
    `Lokasi: ${project?.location || 'Kec. Jatitujuh, Kab. Majalengka, Jawa Barat'} | Kontrak: ${project?.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}`,
    14,
    21.5
  );

  // Document Title Section
  let currentY = 35;
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('LEMBAR ARSIP DOKUMEN RESMI KONSTRUKSI', 14, currentY);

  const printDateStr = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...grayColor);
  doc.text(`Dicetak: ${printDateStr}`, pageWidth - 14, currentY, { align: 'right' });

  // Document Profile Header Card
  currentY += 4;
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, currentY, pageWidth - 28, 22, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, currentY, pageWidth - 28, 22, 2, 2, 'D');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...navyColor);
  const truncatedTitle = docItem.title.length > 70 ? docItem.title.substring(0, 67) + '...' : docItem.title;
  doc.text(truncatedTitle, 18, currentY + 7);

  doc.setFontSize(8.5);
  doc.setTextColor(...orangeColor);
  doc.text(`Nomor Dokumen: ${docItem.documentNumber}`, 18, currentY + 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...grayColor);
  doc.text(
    `Versi: ${docItem.version} | Status: ${docItem.status.toUpperCase()} | Klasifikasi: ${docItem.confidentiality}`,
    18,
    currentY + 18
  );

  currentY += 26;

  // Metadata Table using autoTable
  autoTable(doc, {
    startY: currentY,
    margin: { left: 14, right: 14 },
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.5, font: 'helvetica' },
    headStyles: { fillColor: navyColor, textColor: 255, fontStyle: 'bold' },
    columns: [
      { header: 'Parameter Dokumen', dataKey: 'key' },
      { header: 'Rincian & Informasi Teknis', dataKey: 'value' },
    ],
    body: [
      { key: 'Kategori Dokumen', value: docItem.category.toUpperCase() },
      { key: 'Format & Ukuran Berkas', value: `${docItem.fileType.toUpperCase()} (${docItem.fileSize}) - ${docItem.fileName}` },
      { key: 'Tanggal Penerbitan / Unggah', value: docItem.uploadDate },
      { key: 'Pengunggah Resmi', value: `${docItem.uploadedBy} (${docItem.uploadedByRole})` },
      { key: 'Tingkat Kerahasiaan', value: docItem.confidentiality },
      { key: 'Kata Kunci / Tag Proyek', value: (docItem.tags || []).join(', ') || '-' },
      { key: 'Uraian / Ringkasan Teknis', value: docItem.description || '-' },
    ],
  });

  // @ts-ignore
  currentY = (doc as any).lastAutoTable.finalY + 7;

  // If there is an image (fileUrl is an image data URL or image type)
  if (
    docItem.fileUrl &&
    (docItem.fileType === 'image' ||
      docItem.fileType === 'png' ||
      docItem.fileType === 'jpg' ||
      docItem.fileType === 'jpeg' ||
      docItem.fileUrl.startsWith('data:image'))
  ) {
    if (currentY + 80 > pageHeight - 40) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...navyColor);
    doc.text('LAMPIRAN GAMBAR / DOKUMEN VISUAL RESMI:', 14, currentY);
    currentY += 4;

    try {
      const imgWidth = pageWidth - 28;
      const imgHeight = Math.min(85, pageHeight - currentY - 55);
      doc.addImage(docItem.fileUrl, 'JPEG', 14, currentY, imgWidth, imgHeight, undefined, 'FAST');
      doc.setDrawColor(203, 213, 225);
      doc.rect(14, currentY, imgWidth, imgHeight, 'D');
      currentY += imgHeight + 6;
    } catch {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);
      doc.setTextColor(...grayColor);
      doc.text('[Berkas gambar terdaftar dalam repositori digital]', 14, currentY);
      currentY += 6;
    }
  }

  // Tripartit Signatures Section with QR Barcodes
  if (currentY + 52 > pageHeight - 16) {
    doc.addPage();
    currentY = 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...navyColor);
  doc.text('PENGESAHAN & TANDA TANGAN DIGITAL TRIPARTIT:', 14, currentY);
  currentY += 4;

  const signatories = [
    {
      role: 'Pemberi Tugas (Owner)',
      name: project?.director || 'HASANUDIN',
      position: 'Direktur Utama PT. FORESYNDO GLOBAL INDONESIA',
      signed: true,
      time: docItem.uploadDate + ' 10:00',
    },
    {
      role: 'Konsultan Pengawas (MK)',
      name: project?.consultantMK || 'SAEPUL ANWAR',
      position: 'Kuasa Direktur PT. BENNATIN SURYA CIPTA',
      signed: docItem.status === 'Approved',
      time: docItem.uploadDate + ' 13:45',
    },
    {
      role: 'Kontraktor Pelaksana',
      name: project?.siteManager || 'EKO YULIANTO',
      position: 'Site Manager PT. BUMI KARYA SARANAMAS',
      signed: true,
      time: docItem.uploadDate + ' 09:15',
    },
  ];

  const colWidth = (pageWidth - 28 - 6) / 3;
  const boxHeight = 39;

  signatories.forEach((sig, idx) => {
    const boxX = 14 + idx * (colWidth + 3);
    const colCenterX = boxX + colWidth / 2;
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(boxX, currentY, colWidth, boxHeight, 1.5, 1.5, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(boxX, currentY, colWidth, boxHeight, 1.5, 1.5, 'D');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...navyColor);
    doc.text(sig.role, colCenterX, currentY + 4.5, { align: 'center' });

    if (sig.signed) {
      const qrPayload = buildQRSignaturePayload({
        role: sig.role,
        name: sig.name,
        docRef: docItem.documentNumber || docItem.title,
        signedAt: sig.time,
      });
      drawQRSignaturePDF(doc, qrPayload, colCenterX, currentY + 6.5, 14.5, {
        showLabel: true,
        label: 'TTD QR Sah',
        showHash: true,
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(4.7);
      doc.setTextColor(...grayColor);
      doc.text(`Waktu: ${sig.time}`, colCenterX, currentY + 28.5, { align: 'center' });
    } else {
      doc.setFillColor(254, 242, 242);
      doc.roundedRect(boxX + 4, currentY + 9, colWidth - 8, 12, 1, 1, 'F');
      doc.setDrawColor(...redColor);
      doc.roundedRect(boxX + 4, currentY + 9, colWidth - 8, 12, 1, 1, 'D');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...redColor);
      doc.text('[MENUNGGU APPROVAL]', colCenterX, currentY + 16, { align: 'center' });
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...navyColor);
    doc.text(sig.name, colCenterX, currentY + 32.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.2);
    doc.setTextColor(...grayColor);
    doc.text(sig.position, colCenterX, currentY + 36, { align: 'center' });
  });

  currentY += boxHeight + 6;

  // Review Notes if available
  if (docItem.reviewNotes && docItem.reviewNotes.length > 0) {
    if (currentY + 28 > pageHeight - 20) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...navyColor);
    doc.text('RIWAYAT AUDIT & CATATAN REVIEW TEKNIS:', 14, currentY);
    currentY += 3;

    autoTable(doc, {
      startY: currentY,
      margin: { left: 14, right: 14 },
      theme: 'striped',
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: [51, 65, 85], textColor: 255 },
      columns: [
        { header: 'No', dataKey: 'no' },
        { header: 'Waktu', dataKey: 'timestamp' },
        { header: 'Peninjau', dataKey: 'author' },
        { header: 'Status', dataKey: 'status' },
        { header: 'Catatan Teknis', dataKey: 'comment' },
      ],
      body: docItem.reviewNotes.map((rn, idx) => ({
        no: idx + 1,
        timestamp: rn.timestamp,
        author: `${rn.authorName} (${rn.authorRole})`,
        status: rn.statusChange || '-',
        comment: rn.comment,
      })),
    });

    // @ts-ignore
    currentY = (doc as any).lastAutoTable.finalY + 6;
  }

  // Security Footer Certificate Strip
  const footerY = Math.min(pageHeight - 10, Math.max(currentY + 2, pageHeight - 12));
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(14, footerY, pageWidth - 28, 7.5, 1, 1, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, footerY, pageWidth - 28, 7.5, 1, 1, 'D');

  doc.setFontSize(5.5);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text('SERTIFIKASI KEABSAHAN ARSIP ELEKTRONIK (UU ITE NO. 11/2008 & PP NO. 71/2019):', 17, footerY + 3.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5);
  doc.setTextColor(...grayColor);
  const safeDocNum = docItem.documentNumber.replace(/[^A-Z0-9]/gi, '');
  doc.text(
    `Keaslian arsip dokumen ini terdaftar dalam repositori digital Foresyndo 2 | Kode Verifikasi: DOC-AUTH-${safeDocNum} | Dicetak: ${new Date().toLocaleString('id-ID')}`,
    17,
    footerY + 5.8
  );

  const safeFileName = docItem.documentNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Dokumen_${safeFileName}_${docItem.version.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
}

/**
 * Generate official multi-page comprehensive RKS (Rencana Kerja dan Syarat-Syarat) PDF
 */
export function generateOfficialRKSPDF(
  project?: Partial<ProjectInfo>,
  chapters: RKSChapter[] = OFFICIAL_RKS_CHAPTERS,
  meta: RKSMetaInfo = RKS_META_INFO
) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const navyColor: [number, number, number] = [15, 23, 42]; // #0F172A
  const orangeColor: [number, number, number] = [249, 115, 22]; // #F97316
  const grayColor: [number, number, number] = [100, 116, 139];
  const darkTextColor: [number, number, number] = [30, 41, 59];

  // Helper for official header
  const renderHeader = (pageNumber: number, totalPages?: number) => {
    doc.setFillColor(...navyColor);
    doc.rect(0, 0, pageWidth, 24, 'F');
    doc.setFillColor(...orangeColor);
    doc.rect(0, 24, pageWidth, 2, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(project?.owner || meta.ownerName, 14, 10.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(
      `RENCANA KERJA DAN SYARAT-SYARAT (RKS) & SPESIFIKASI TEKNIS - ${project?.name || meta.projectTitle}`,
      14,
      15.5
    );
    doc.text(
      `No. Dokumen: ${meta.documentNumber} | Durasi: ${meta.durationDays} Hari Kalender | Status: ${meta.revision}`,
      14,
      20.5
    );

    // Page Number
    doc.setFontSize(8);
    doc.text(`Hal ${pageNumber}`, pageWidth - 14, 20.5, { align: 'right' });
  };

  // Helper for official footer
  const renderFooter = () => {
    const footerY = pageHeight - 12;
    doc.setFillColor(248, 250, 252);
    doc.rect(0, footerY, pageWidth, 12, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.line(0, footerY, pageWidth, footerY);

    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...navyColor);
    doc.text('DOKUMEN RESMI TRIPARTIT:', 14, footerY + 4.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(...grayColor);
    doc.text(
      `Dokumen RKS ini mengikat secara hukum antara Pemberi Tugas, Konsultan MK, dan Kontraktor Pelaksana. Kode Verifikasi: RKS-AUTH-2026-FGI`,
      14,
      footerY + 8.5
    );
    doc.text(`Dicetak: ${new Date().toLocaleDateString('id-ID')} WIB`, pageWidth - 14, footerY + 8.5, {
      align: 'right',
    });
  };

  // --- PAGE 1: COVER & METADATA TABLE ---
  renderHeader(1);

  // Document Title Banner
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('BUKU SPESIFIKASI TEKNIS & RKS RESMI', 14, 34);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...grayColor);
  doc.text(
    `Pedoman Standar Teknis Konstruksi, Metode Kerja SNI, Pengawasan Mutu & Administrasi Proyek`,
    14,
    39.5
  );

  // Metadata Table
  autoTable(doc, {
    startY: 44,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: navyColor, textColor: 255, fontStyle: 'bold' },
    head: [['Parameter Proyek', 'Keterangan Rinci']],
    body: [
      ['Nama Proyek', project?.name || meta.projectTitle],
      ['Nomor Kontrak Induk', project?.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'],
      ['Nomor Dokumen RKS', meta.documentNumber],
      ['Pemberi Tugas (Owner)', `${meta.ownerName} (${meta.ownerRepresentative})`],
      ['Konsultan MK / Pengawas', meta.consultantMK],
      ['Kontraktor Pelaksana', `${meta.contractorName} (${meta.contractorSiteManager})`],
      ['Nilai Kontrak Pelaksanaan', formatIDR(project?.contractValue || meta.contractValueIDR)],
      ['Waktu Pelaksanaan', `${meta.durationDays} Hari Kalender (${project?.startDate || '2027-01-05'} s/d ${project?.targetEndDate || '2028-01-05'})`],
      ['Masa Pemeliharaan / Retensi', '180 Hari Kalender (Retensi 5% senilai Rp 1.119.025.568)'],
      ['Cakupan Pekerjaan Fisik', '11 Sektor RAB Value Engineering (A–I, L, M — 154 Item Pekerjaan)'],
    ],
  });

  // Table of Chapters Overview
  // @ts-ignore
  let nextY = (doc as any).lastAutoTable.finalY + 6;

  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('DAFTAR BAB RENCANA KERJA DAN SYARAT-SYARAT (RKS)', 14, nextY);

  const chapterRows = chapters.map((ch) => [
    ch.chapterNumber,
    ch.title,
    ch.category,
    `${ch.clauses.length} Pasal`,
    ch.description.substring(0, 65) + '...',
  ]);

  autoTable(doc, {
    startY: nextY + 3,
    theme: 'striped',
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: orangeColor, textColor: 255, fontStyle: 'bold' },
    head: [['Bab', 'Judul Bab RKS', 'Kategori', 'Jumlah Pasal', 'Ringkasan Ruang Lingkup']],
    body: chapterRows,
  });

  // Tripartite Signatures on Page 1 with QR Barcodes
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sigY = Math.min(pageHeight - 54, Math.max((doc as any).lastAutoTable.finalY + 5, pageHeight - 58));
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, sigY, pageWidth - 28, 41, 2, 2, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, sigY, pageWidth - 28, 41, 2, 2, 'D');

  doc.setFontSize(7.5);
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.text('PERSETUJUAN & PENGESAHAN DOKUMEN RKS TRIPARTIT:', 18, sigY + 5.2);

  const colWidth = (pageWidth - 36) / 3;
  meta.tripartiteSignatories.forEach((sig, idx) => {
    const colCenterX = 18 + idx * colWidth + colWidth / 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...navyColor);
    doc.text(sig.role, colCenterX, sigY + 9.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(...grayColor);
    doc.text(sig.organization, colCenterX, sigY + 12.5, { align: 'center' });

    const rksQrPayload = buildQRSignaturePayload({
      role: sig.role,
      name: sig.name,
      docRef: meta.documentNumber || 'RKS-WISMA-FORESYNDO',
      signedAt: sig.date,
    });
    const afterQrY = drawQRSignaturePDF(doc, rksQrPayload, colCenterX, sigY + 14, 13, {
      showLabel: true,
      label: 'TTD QR Sah',
      showHash: true,
    });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...darkTextColor);
    doc.text(sig.name, colCenterX, afterQrY + 3.0, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.4);
    doc.setTextColor(...grayColor);
    doc.text(`Tanggal: ${sig.date}`, colCenterX, afterQrY + 5.6, { align: 'center' });
  });

  renderFooter();

  // --- SUBSEQUENT PAGES: CHAPTER DETAILS & CLAUSES ---
  let pageIdx = 2;
  chapters.forEach((chapter) => {
    doc.addPage();
    renderHeader(pageIdx);
    pageIdx++;

    doc.setTextColor(...navyColor);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`${chapter.chapterNumber}: ${chapter.title}`, 14, 34);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...grayColor);
    doc.text(`Kategori: ${chapter.category} | ${chapter.description}`, 14, 39, {
      maxWidth: pageWidth - 28,
    });

    const clauseBodyRows: any[] = [];
    chapter.clauses.forEach((cl) => {
      clauseBodyRows.push([
        {
          content: `${cl.number}\n${cl.title}`,
          styles: { fontStyle: 'bold', fillColor: [241, 245, 249] as [number, number, number] },
        },
        {
          content: `${cl.content}\n${
            cl.standards && cl.standards.length > 0 ? `\nStandar Acuan: ${cl.standards.join(', ')}` : ''
          }${
            cl.subClauses && cl.subClauses.length > 0
              ? `\n\nKetentuan Khusus:\n` +
                cl.subClauses
                  .map((sub) => `• (${sub.code}) ${sub.text}${sub.requirement ? ` [Syarat: ${sub.requirement}]` : ''}`)
                  .join('\n')
              : ''
          }`,
        },
      ]);
    });

    autoTable(doc, {
      startY: 44,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2.5 },
      headStyles: { fillColor: navyColor, textColor: 255, fontStyle: 'bold' },
      head: [['Pasal / Butir Spesifikasi', 'Uraian Persyaratan Teknis & Standar Acuan']],
      body: clauseBodyRows,
      columnStyles: {
        0: { cellWidth: 50 },
        1: { cellWidth: 'auto' },
      },
    });

    renderFooter();
  });

  const safeFileName = (project?.name || 'FORESYNDO_2').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Buku_RKS_Resmi_${safeFileName}_Rev01.pdf`);
}

export interface CalendarPDFExportOptions {
  scope: 'month' | 'full';
  activeMonthDate: Date;
  filterSummary?: string;
}

const ID_MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const ID_DAYS_SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function formatIDDateShort(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!Number.isFinite(year) || monthIdx < 0 || monthIdx > 11 || !Number.isFinite(day)) {
    return isoDate;
  }
  return `${String(day).padStart(2, '0')} ${ID_MONTHS[monthIdx].slice(0, 3)} ${year}`;
}

function getCalendarTypeMeta(type: CalendarEventType): {
  label: string;
  bg: [number, number, number];
  fg: [number, number, number];
  border: [number, number, number];
} {
  switch (type) {
    case 'milestone':
      return { label: 'Milestone', bg: [243, 232, 255], fg: [107, 33, 168], border: [216, 180, 254] };
    case 'payment':
      return { label: 'Termin', bg: [209, 250, 229], fg: [6, 95, 70], border: [110, 231, 183] };
    case 'inspection':
      return { label: 'Inspeksi', bg: [219, 234, 254], fg: [30, 64, 175], border: [147, 197, 253] };
    case 'material':
      return { label: 'Material', bg: [254, 243, 199], fg: [146, 64, 14], border: [252, 211, 77] };
    case 'meeting':
    default:
      return { label: 'Rapat/K3', bg: [255, 237, 213], fg: [154, 52, 18], border: [253, 186, 116] };
  }
}

function buildCalendarMonthCells(year: number, monthIdx: number): Date[] {
  const firstOfMonth = new Date(year, monthIdx, 1);
  const lastOfMonth = new Date(year, monthIdx + 1, 0);
  // Monday-first offset: Sun(0) -> 6, Mon(1) -> 0, ...
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const start = new Date(year, monthIdx, 1 - startOffset);
  const endOffset = (7 - ((lastOfMonth.getDay() + 6) % 7) - 1 + 7) % 7;
  const end = new Date(year, monthIdx, lastOfMonth.getDate() + endOffset);

  const cells: Date[] = [];
  const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  while (cur <= end) {
    cells.push(new Date(cur.getFullYear(), cur.getMonth(), cur.getDate()));
    cur.setDate(cur.getDate() + 1);
  }
  return cells;
}

function toIsoYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Generate printable Landscape A4 Project Calendar PDF with monthly grid matrix,
 * full chronological agenda table, and tripartit QR barcode signatures.
 */
export function generateProjectCalendarPDF(
  project: ProjectInfo,
  events: CalendarEvent[],
  options: CalendarPDFExportOptions
) {
  const doc = new jsPDF('l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm
  const marginX = 14;
  const contentW = pageWidth - marginX * 2; // 269mm

  const navyColor: [number, number, number] = [15, 23, 42];
  const orangeColor: [number, number, number] = [249, 115, 22];
  const emeraldColor: [number, number, number] = [16, 185, 129];
  const redColor: [number, number, number] = [220, 38, 38];
  const grayColor: [number, number, number] = [100, 116, 139];
  const borderColor: [number, number, number] = [203, 213, 225];

  const sortedEvents = [...events]
    .filter((e) => e.date && /^\d{4}-\d{2}-\d{2}$/.test(e.date))
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));

  // Group events by YYYY-MM-DD
  const eventsByDay = new Map<string, CalendarEvent[]>();
  sortedEvents.forEach((ev) => {
    const list = eventsByDay.get(ev.date) || [];
    list.push(ev);
    eventsByDay.set(ev.date, list);
  });

  const activeYear = options.activeMonthDate.getFullYear();
  const activeMonthIdx = options.activeMonthDate.getMonth();
  const scopeLabel =
    options.scope === 'month'
      ? `${ID_MONTHS[activeMonthIdx]} ${activeYear}`
      : `Seluruh Periode Proyek (${formatIDDateShort(project.startDate)} – ${formatIDDateShort(project.targetEndDate)})`;

  const calendarDocRef = `KALENDER/${project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}`;
  const printedDate = new Date().toISOString().split('T')[0];

  const renderBanner = (subtitle: string) => {
    doc.setFillColor(...navyColor);
    doc.rect(0, 0, pageWidth, 23, 'F');
    doc.setFillColor(...orangeColor);
    doc.rect(0, 23, pageWidth, 1.5, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.text('KALENDER PROYEK & JADWAL AGENDA PELAKSANAAN', marginX, 9.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `${project.name}  |  Lokasi: ${project.location || 'Jatitujuh, Majalengka'}  |  No. Kontrak: ${project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}`,
      marginX,
      14.5
    );
    doc.text(
      `Owner: ${project.owner || 'PT. FORESYNDO GLOBAL INDONESIA'}  |  Kontraktor: ${project.contractor || 'PT. BUMI KARYA SARANAMAS'}  |  Periode: ${formatIDDateShort(project.startDate)} s/d ${formatIDDateShort(project.targetEndDate)}`,
      marginX,
      19
    );

    // Right badge
    doc.setFillColor(...orangeColor);
    doc.roundedRect(pageWidth - marginX - 66, 6, 66, 12, 1.5, 1.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(subtitle, pageWidth - marginX - 33, 11.2, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.text(
      options.filterSummary ? `Filter: ${options.filterSummary}` : 'Semua Kategori & Status',
      pageWidth - marginX - 33,
      15.5,
      { align: 'center' }
    );
  };

  // Helper to draw one monthly calendar grid page
  const renderMonthMatrixPage = (year: number, monthIdx: number, isFirstPage: boolean) => {
    if (!isFirstPage) doc.addPage('a4', 'l');
    const monthTitle = `${ID_MONTHS[monthIdx]} ${year}`;
    renderBanner(monthTitle.toUpperCase());

    const monthPrefix = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
    const monthEvents = sortedEvents.filter((e) => e.date.startsWith(monthPrefix));
    const critCount = monthEvents.filter((e) => e.status === 'Kritis').length;
    const mileCount = monthEvents.filter((e) => e.type === 'milestone').length;
    const payCount = monthEvents.filter((e) => e.type === 'payment').length;
    const inspCount = monthEvents.filter((e) => e.type === 'inspection').length;
    const matCount = monthEvents.filter((e) => e.type === 'material').length;

    // Compact KPI strip
    const kpiY = 27.5;
    const kpiH = 11.5;
    const kpis = [
      { label: 'TOTAL AGENDA', value: `${monthEvents.length} Event`, color: navyColor },
      { label: 'KRITIS / DEADLINE', value: `${critCount} Item`, color: critCount > 0 ? redColor : emeraldColor },
      { label: 'MILESTONE SEKTOR', value: `${mileCount} Item`, color: [107, 33, 168] as [number, number, number] },
      { label: 'TERMIN PEMBAYARAN', value: `${payCount} Item`, color: emeraldColor },
      { label: 'INSPEKSI & BAST', value: `${inspCount} Item`, color: [30, 64, 175] as [number, number, number] },
      { label: 'PENGIRIMAN MATERIAL', value: `${matCount} Item`, color: [180, 83, 9] as [number, number, number] },
    ];
    const kpiGap = 2.5;
    const kpiW = (contentW - kpiGap * (kpis.length - 1)) / kpis.length;
    kpis.forEach((kpi, idx) => {
      const kx = marginX + idx * (kpiW + kpiGap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(...borderColor);
      doc.setLineWidth(0.25);
      doc.roundedRect(kx, kpiY, kpiW, kpiH, 1.2, 1.2, 'FD');
      doc.setFillColor(...kpi.color);
      doc.rect(kx, kpiY, 1.6, kpiH, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.4);
      doc.setTextColor(...grayColor);
      doc.text(kpi.label, kx + 4, kpiY + 4.2);
      doc.setFontSize(9.5);
      doc.setTextColor(...kpi.color);
      doc.text(kpi.value, kx + 4, kpiY + 9.1);
    });

    // Grid layout
    const cells = buildCalendarMonthCells(year, monthIdx);
    const numRows = Math.ceil(cells.length / 7);
    const gridTop = 42;
    const headerH = 6.5;
    const legendReserved = 13;
    const footerReserved = 10;
    const gridAvailableH = pageHeight - gridTop - headerH - legendReserved - footerReserved;
    const colW = contentW / 7;
    const rowH = gridAvailableH / numRows;

    // Weekday headers (Monday -> Sunday)
    ID_DAYS_SHORT.forEach((dayName, idx) => {
      const hx = marginX + idx * colW;
      doc.setFillColor(idx === 6 ? 153 : 15, idx === 6 ? 27 : 23, idx === 6 ? 27 : 42);
      doc.rect(hx, gridTop, colW, headerH, 'F');
      doc.setDrawColor(71, 85, 105);
      doc.setLineWidth(0.2);
      doc.rect(hx, gridTop, colW, headerH, 'D');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(255, 255, 255);
      doc.text(dayName.toUpperCase(), hx + colW / 2, gridTop + 4.4, { align: 'center' });
    });

    // Day cells
    const maxPills = rowH >= 26 ? 4 : rowH >= 21 ? 3 : 2;
    for (let r = 0; r < numRows; r++) {
      for (let c = 0; c < 7; c++) {
        const cellDate = cells[r * 7 + c];
        const cellIso = toIsoYMD(cellDate);
        const inCurrentMonth = cellDate.getMonth() === monthIdx;
        const isSunday = c === 6;
        const isProjectStart = cellIso === project.startDate;
        const isProjectEnd = cellIso === project.targetEndDate;

        const cx = marginX + c * colW;
        const cy = gridTop + headerH + r * rowH;

        if (!inCurrentMonth) {
          doc.setFillColor(241, 245, 249);
        } else if (isProjectStart || isProjectEnd) {
          doc.setFillColor(255, 247, 237);
        } else if (isSunday) {
          doc.setFillColor(254, 242, 242);
        } else {
          doc.setFillColor(255, 255, 255);
        }
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.2);
        doc.rect(cx, cy, colW, rowH, 'FD');

        // Day number
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        if (!inCurrentMonth) {
          doc.setTextColor(148, 163, 184);
        } else if (isSunday) {
          doc.setTextColor(185, 28, 28);
        } else {
          doc.setTextColor(...navyColor);
        }
        doc.text(String(cellDate.getDate()), cx + 2, cy + 4.3);

        // Start / End project marker badge
        if (isProjectStart || isProjectEnd) {
          const markerLabel = isProjectStart ? 'MULAI' : 'SELESAI';
          doc.setFillColor(...orangeColor);
          doc.roundedRect(cx + colW - 14.5, cy + 1.2, 13, 3.6, 0.8, 0.8, 'F');
          doc.setTextColor(255, 255, 255);
          doc.setFontSize(4.4);
          doc.setFont('helvetica', 'bold');
          doc.text(markerLabel, cx + colW - 8, cy + 3.6, { align: 'center' });
        }

        // Event pills inside day cell
        const dayEvs = eventsByDay.get(cellIso) || [];
        const visibleEvs = dayEvs.slice(0, maxPills);
        let pillY = cy + 6.0;
        const pillH = Math.min(4.6, (rowH - 8.5) / Math.max(maxPills, 1) - 0.5);

        visibleEvs.forEach((ev) => {
          if (pillY + pillH > cy + rowH - 2.6) return;
          const style = getCalendarTypeMeta(ev.type);
          doc.setFillColor(...style.bg);
          doc.setDrawColor(...style.border);
          doc.setLineWidth(0.15);
          doc.roundedRect(cx + 1.2, pillY, colW - 2.4, pillH, 0.6, 0.6, 'FD');

          // Small status dot for Kritis
          if (ev.status === 'Kritis') {
            doc.setFillColor(...redColor);
            doc.circle(cx + 2.6, pillY + pillH / 2, 0.65, 'F');
          }

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(4.6);
          doc.setTextColor(...style.fg);
          const textX = ev.status === 'Kritis' ? cx + 3.9 : cx + 2.1;
          const maxChars = Math.floor((colW - (textX - cx) - 2) / 1.0);
          const shortTitle =
            ev.title.length > maxChars ? ev.title.slice(0, Math.max(6, maxChars - 1)) + '…' : ev.title;
          doc.text(shortTitle, textX, pillY + pillH * 0.68);
          pillY += pillH + 0.6;
        });

        if (dayEvs.length > visibleEvs.length) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(4.5);
          doc.setTextColor(...grayColor);
          doc.text(
            `+${dayEvs.length - visibleEvs.length} agenda lainnya`,
            cx + 2,
            cy + rowH - 1.2
          );
        }
      }
    }

    // Color legend strip
    const legendY = gridTop + headerH + gridAvailableH + 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.setTextColor(...navyColor);
    doc.text('KETERANGAN:', marginX, legendY + 2.8);

    const legendItems: { label: string; type: CalendarEventType }[] = [
      { label: 'Milestone Sektor', type: 'milestone' },
      { label: 'Termin Pembayaran', type: 'payment' },
      { label: 'Inspeksi & BAST', type: 'inspection' },
      { label: 'Pengiriman Material', type: 'material' },
      { label: 'Rapat & K3 Lapangan', type: 'meeting' },
    ];
    let lx = marginX + 22;
    legendItems.forEach((item) => {
      const st = getCalendarTypeMeta(item.type);
      doc.setFillColor(...st.bg);
      doc.setDrawColor(...st.border);
      doc.setLineWidth(0.2);
      doc.roundedRect(lx, legendY, 4.5, 3.6, 0.5, 0.5, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(...navyColor);
      doc.text(item.label, lx + 6, legendY + 2.8);
      lx += 37;
    });

    // Kritis dot legend
    doc.setFillColor(...redColor);
    doc.circle(lx + 1.5, legendY + 1.8, 1.1, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(...navyColor);
    doc.text('Status Kritis / Deadline', lx + 4.5, legendY + 2.8);
  };

  // Determine which months to render
  let monthsToRender: { year: number; monthIdx: number }[] = [];
  if (options.scope === 'month') {
    monthsToRender = [{ year: activeYear, monthIdx: activeMonthIdx }];
  } else {
    const monthSet = new Set<string>();
    const startParts = project.startDate.split('-').map(Number);
    const endParts = project.targetEndDate.split('-').map(Number);
    if (startParts.length === 3 && endParts.length === 3) {
      const cur = new Date(startParts[0], startParts[1] - 1, 1);
      const last = new Date(endParts[0], endParts[1] - 1, 1);
      let guard = 0;
      while (cur <= last && guard < 36) {
        monthSet.add(`${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}`);
        cur.setMonth(cur.getMonth() + 1);
        guard++;
      }
    }
    // Also include any event month outside start/end (e.g. Retention 5% after 180 days)
    sortedEvents.forEach((ev) => {
      monthSet.add(ev.date.slice(0, 7));
    });
    monthsToRender = Array.from(monthSet)
      .sort()
      .map((ym) => {
        const [y, m] = ym.split('-').map(Number);
        return { year: y, monthIdx: m - 1 };
      });
    if (monthsToRender.length === 0) {
      monthsToRender = [{ year: activeYear, monthIdx: activeMonthIdx }];
    }
  }

  // Render monthly matrix pages
  monthsToRender.forEach((m, idx) => {
    renderMonthMatrixPage(m.year, m.monthIdx, idx === 0);
  });

  // Render chronological agenda table page(s)
  const agendaEvents =
    options.scope === 'month'
      ? sortedEvents.filter((e) =>
          e.date.startsWith(`${activeYear}-${String(activeMonthIdx + 1).padStart(2, '0')}`)
        )
      : sortedEvents;

  doc.addPage('a4', 'l');
  renderBanner(
    options.scope === 'month'
      ? `AGENDA ${ID_MONTHS[activeMonthIdx].toUpperCase()} ${activeYear}`
      : 'DAFTAR AGENDA LENGKAP'
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...navyColor);
  doc.text(
    `DAFTAR AGENDA KRONOLOGIS — ${scopeLabel.toUpperCase()} (${agendaEvents.length} Agenda)`,
    marginX,
    31.5
  );

  if (agendaEvents.length === 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(...borderColor);
    doc.roundedRect(marginX, 36, contentW, 20, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(...grayColor);
    doc.text(
      'Tidak ada agenda terjadwal yang sesuai dengan filter pada periode ini.',
      pageWidth / 2,
      48,
      { align: 'center' }
    );
  } else {
    autoTable(doc, {
      startY: 35,
      margin: { left: marginX, right: marginX, top: 29, bottom: 14 },
      theme: 'grid',
      styles: {
        fontSize: 6.8,
        cellPadding: 2.1,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: navyColor,
        textColor: 255,
        fontStyle: 'bold',
        halign: 'center',
        fontSize: 6.8,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      head: [['No', 'Tanggal', 'Kategori', 'Judul Agenda & Keterangan', 'Lokasi', 'PIC / Peran', 'Status']],
      body: agendaEvents.map((ev, idx) => [
        String(idx + 1),
        formatIDDateShort(ev.date),
        getCalendarTypeMeta(ev.type).label,
        ev.description ? `${ev.title}\n${ev.description}` : ev.title,
        ev.location || '-',
        ev.assignedRole || '-',
        ev.status,
      ]),
      columnStyles: {
        0: { cellWidth: 10, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 26, halign: 'center', fontStyle: 'bold' },
        2: { cellWidth: 22, halign: 'center' },
        3: { cellWidth: 'auto' },
        4: { cellWidth: 40 },
        5: { cellWidth: 34 },
        6: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 6) {
          const val = String(data.cell.raw || '');
          if (val === 'Kritis') {
            data.cell.styles.textColor = [185, 28, 28];
            data.cell.styles.fillColor = [254, 242, 242];
          } else if (val === 'Selesai') {
            data.cell.styles.textColor = [6, 95, 70];
            data.cell.styles.fillColor = [236, 253, 245];
          } else if (val === 'Perlu Perhatian') {
            data.cell.styles.textColor = [146, 64, 14];
            data.cell.styles.fillColor = [255, 251, 235];
          } else {
            data.cell.styles.textColor = [30, 64, 175];
          }
        }
        if (data.section === 'body' && data.column.index === 2) {
          const ev = agendaEvents[data.row.index];
          if (ev) {
            const st = getCalendarTypeMeta(ev.type);
            data.cell.styles.textColor = st.fg;
            data.cell.styles.fillColor = st.bg;
            data.cell.styles.fontStyle = 'bold';
          }
        }
      },
      didDrawPage: (data) => {
        if (data.pageNumber > monthsToRender.length + 1) {
          renderBanner(
            options.scope === 'month'
              ? `AGENDA ${ID_MONTHS[activeMonthIdx].toUpperCase()} ${activeYear}`
              : 'DAFTAR AGENDA LENGKAP'
          );
        }
      },
    });
  }

  // Tripartit QR Barcode Signature Block
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const afterTableY = agendaEvents.length === 0 ? 64 : ((doc as any).lastAutoTable?.finalY || 120) + 10;
  let sigY = afterTableY;
  if (sigY + 42 > pageHeight - 12) {
    doc.addPage('a4', 'l');
    renderBanner('PENGESAHAN KALENDER PROYEK');
    sigY = 34;
  }

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(...borderColor);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, sigY, contentW, 40, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...navyColor);
  doc.text('PENGESAHAN JADWAL & KALENDER PROYEK TRIPARTIT:', marginX + 5, sigY + 5.5);

  const sigCols = [
    {
      header: 'Dibuat Oleh — Kontraktor Pelaksana',
      name: project.siteManager || 'EKO YULIANTO',
      org: project.contractor || 'PT. BUMI KARYA SARANAMAS',
      role: 'Kontraktor Pelaksana',
    },
    {
      header: 'Diperiksa Oleh — Konsultan Pengawas (MK)',
      name: project.consultantMK || 'SAEPUL ANWAR',
      org: 'PT. BENNATIN SURYA CIPTA',
      role: 'Konsultan Pengawas (MK)',
    },
    {
      header: 'Disetujui Oleh — Pemberi Tugas (Owner)',
      name: project.director || 'HASANUDIN',
      org: project.owner || 'PT. FORESYNDO GLOBAL INDONESIA',
      role: 'Pemberi Tugas (Owner)',
    },
  ];
  const sigColW = contentW / 3;
  sigCols.forEach((col, idx) => {
    const cx = marginX + sigColW * idx + sigColW / 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...navyColor);
    doc.text(col.header, cx, sigY + 10, { align: 'center' });

    const payload = buildQRSignaturePayload({
      role: col.role,
      name: col.name,
      docRef: calendarDocRef,
      signedAt: printedDate,
    });
    const afterQr = drawQRSignaturePDF(doc, payload, cx, sigY + 11.8, 12.5, {
      showLabel: true,
      label: 'TTD QR Sah',
      showHash: true,
    });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...navyColor);
    doc.text(col.name, cx, afterQr + 3.0, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(...grayColor);
    doc.text(col.org, cx, afterQr + 5.7, { align: 'center' });
  });

  // Add consistent footers with total page count across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...borderColor);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 9.5, pageWidth - marginX, pageHeight - 9.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(...grayColor);
    doc.text(
      `Dokumen Kalender Proyek Resmi  |  ${calendarDocRef}  |  Dicetak: ${formatIDDateShort(printedDate)}  |  Tanda tangan sah terverifikasi Barcode QR`,
      marginX,
      pageHeight - 5.5
    );
    doc.setFont('helvetica', 'bold');
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 5.5, {
      align: 'right',
    });
  }

  const safeProjectName = project.name.replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName =
    options.scope === 'month'
      ? `Kalender_Proyek_${safeProjectName}_${activeYear}_${String(activeMonthIdx + 1).padStart(2, '0')}.pdf`
      : `Kalender_Proyek_Lengkap_${safeProjectName}_${project.startDate}_sd_${project.targetEndDate}.pdf`;
  doc.save(fileName);
}

/**
 * Helper to draw a standard tripartite QR signature footer block on landscape A4 PDFs.
 */
function drawTripartitQRBlockLandscape(
  doc: jsPDF,
  project: ProjectInfo,
  docRef: string,
  title: string,
  startY: number
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentW = pageWidth - marginX * 2;
  const navyColor: [number, number, number] = [15, 23, 42];
  const grayColor: [number, number, number] = [100, 116, 139];
  const borderColor: [number, number, number] = [203, 213, 225];
  const printedDate = new Date().toISOString().split('T')[0];

  let sigY = startY;
  if (sigY + 42 > pageHeight - 12) {
    doc.addPage('a4', 'l');
    sigY = 20;
  }

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(...borderColor);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, sigY, contentW, 40, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...navyColor);
  doc.text(title, marginX + 5, sigY + 5.5);

  const cols = [
    {
      header: 'Dibuat Oleh — Kontraktor Pelaksana',
      name: project.siteManager || 'EKO YULIANTO',
      org: project.contractor || 'PT. BUMI KARYA SARANAMAS',
      role: 'Kontraktor Pelaksana',
    },
    {
      header: 'Diperiksa Oleh — Konsultan Pengawas (MK)',
      name: project.consultantMK || 'SAEPUL ANWAR',
      org: 'PT. BENNATIN SURYA CIPTA',
      role: 'Konsultan Pengawas (MK)',
    },
    {
      header: 'Disetujui Oleh — Pemberi Tugas (Owner)',
      name: project.director || 'HASANUDIN',
      org: project.owner || 'PT. FORESYNDO GLOBAL INDONESIA',
      role: 'Pemberi Tugas (Owner)',
    },
  ];
  const colW = contentW / 3;
  cols.forEach((col, idx) => {
    const cx = marginX + colW * idx + colW / 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...navyColor);
    doc.text(col.header, cx, sigY + 10, { align: 'center' });

    const payload = buildQRSignaturePayload({
      role: col.role,
      name: col.name,
      docRef,
      signedAt: printedDate,
    });
    const afterQr = drawQRSignaturePDF(doc, payload, cx, sigY + 11.8, 12.5, {
      showLabel: true,
      label: 'TTD QR Sah',
      showHash: true,
    });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...navyColor);
    doc.text(col.name, cx, afterQr + 3.0, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(...grayColor);
    doc.text(col.org, cx, afterQr + 5.7, { align: 'center' });
  });
}

/**
 * Helper to apply consistent page footers across all pages.
 */
function applyStandardFooters(doc: jsPDF, docRef: string, label: string) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const totalPages = doc.getNumberOfPages();
  const printedDate = formatIDDateShort(new Date().toISOString().split('T')[0]);
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 9.5, pageWidth - marginX, pageHeight - 9.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${label}  |  ${docRef}  |  Dicetak: ${printedDate}  |  Tanda tangan sah terverifikasi Barcode QR`,
      marginX,
      pageHeight - 5.5
    );
    doc.setFont('helvetica', 'bold');
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 5.5, {
      align: 'right',
    });
  }
}

/**
 * Generate printable Landscape A4 Daily Monitoring Logs PDF with QR barcode signatures.
 */
export function generateDailyLogsPDF(project: ProjectInfo, dailyLogs: DailyLog[]) {
  const doc = new jsPDF('l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentW = pageWidth - marginX * 2;
  const navyColor: [number, number, number] = [15, 23, 42];
  const orangeColor: [number, number, number] = [249, 115, 22];
  const emeraldColor: [number, number, number] = [16, 185, 129];
  const blueColor: [number, number, number] = [37, 99, 235];
  const grayColor: [number, number, number] = [100, 116, 139];
  const docRef = `HARIAN/${project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}`;

  const sorted = [...dailyLogs].sort((a, b) => b.date.localeCompare(a.date));
  const avgWorkers =
    sorted.length > 0
      ? Math.round(sorted.reduce((sum, l) => sum + (Number(l.workerCount) || 0), 0) / sorted.length)
      : 0;
  const sunnyCount = sorted.filter((l) => l.weather === 'Cerah').length;
  const rainCount = sorted.filter(
    (l) => l.weather === 'Hujan Gerimis' || l.weather === 'Hujan Lebat'
  ).length;
  const photoCount = sorted.reduce((sum, l) => sum + (l.photos?.length || 0), 0);

  const renderBanner = () => {
    doc.setFillColor(...navyColor);
    doc.rect(0, 0, pageWidth, 23, 'F');
    doc.setFillColor(...orangeColor);
    doc.rect(0, 23, pageWidth, 1.5, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.text('LAPORAN MONITORING HARIAN PEKERJAAN KONSTRUKSI', marginX, 9.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `${project.name}  |  Lokasi: ${project.location}  |  No. Kontrak: ${project.contractNumber}`,
      marginX,
      14.5
    );
    doc.text(
      `Owner: ${project.owner}  |  Kontraktor: ${project.contractor}  |  Periode: ${formatIDDateShort(project.startDate)} s/d ${formatIDDateShort(project.targetEndDate)}`,
      marginX,
      19
    );
  };

  renderBanner();

  const kpis = [
    { label: 'TOTAL LAPORAN', value: `${sorted.length} Hari`, color: navyColor },
    { label: 'RATA-RATA PEKERJA', value: `${avgWorkers} Org/Hari`, color: orangeColor },
    { label: 'CUACA CERAH', value: `${sunnyCount} Hari`, color: emeraldColor },
    { label: 'CUACA HUJAN', value: `${rainCount} Hari`, color: blueColor },
    { label: 'TOTAL FOTO DOK.', value: `${photoCount} Foto`, color: [107, 33, 168] as [number, number, number] },
  ];
  const gap = 2.5;
  const kw = (contentW - gap * (kpis.length - 1)) / kpis.length;
  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (kw + gap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, 28, kw, 12, 1.2, 1.2, 'FD');
    doc.setFillColor(...kpi.color);
    doc.rect(x, 28, 1.6, 12, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.5);
    doc.setTextColor(...grayColor);
    doc.text(kpi.label, x + 4, 32.3);
    doc.setFontSize(9.5);
    doc.setTextColor(...kpi.color);
    doc.text(kpi.value, x + 4, 37.5);
  });

  if (sorted.length === 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, 45, contentW, 20, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(...grayColor);
    doc.text('Belum ada catatan laporan harian yang tercatat pada proyek ini.', pageWidth / 2, 57, {
      align: 'center',
    });
    drawTripartitQRBlockLandscape(doc, project, docRef, 'PENGESAHAN LAPORAN HARIAN TRIPARTIT:', 74);
  } else {
    autoTable(doc, {
      startY: 44,
      margin: { left: marginX, right: marginX, top: 29, bottom: 14 },
      theme: 'grid',
      styles: { fontSize: 6.8, cellPadding: 2.1, textColor: [30, 41, 59], lineColor: [226, 232, 240] },
      headStyles: { fillColor: navyColor, textColor: 255, fontStyle: 'bold', halign: 'center' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      head: [['No', 'Tanggal', 'Cuaca', 'Pekerja', 'Mandor', 'Ringkasan Aktivitas', 'Volume Selesai', 'Catatan', 'Pelapor']],
      body: sorted.map((l, idx) => [
        String(idx + 1),
        formatIDDateShort(l.date),
        l.weather,
        `${l.workerCount} org`,
        l.mandorName || '-',
        l.activitySummary || '-',
        l.volumeDone || '-',
        l.notes || '-',
        l.createdBy || '-',
      ]),
      columnStyles: {
        0: { cellWidth: 9, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 23, halign: 'center' },
        2: { cellWidth: 21, halign: 'center' },
        3: { cellWidth: 16, halign: 'center' },
        4: { cellWidth: 28 },
        5: { cellWidth: 'auto' },
        6: { cellWidth: 32 },
        7: { cellWidth: 34 },
        8: { cellWidth: 25 },
      },
      didDrawPage: (data) => {
        if (data.pageNumber > 1) renderBanner();
      },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const finalY = ((doc as any).lastAutoTable?.finalY || 120) + 10;
    drawTripartitQRBlockLandscape(doc, project, docRef, 'PENGESAHAN LAPORAN HARIAN TRIPARTIT:', finalY);
  }

  applyStandardFooters(doc, docRef, 'Laporan Monitoring Harian Resmi');
  const safeName = project.name.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Monitoring_Harian_${safeName}_${new Date().toISOString().split('T')[0]}.pdf`);
}

/**
 * Generate printable Landscape A4 Material Inventory PDF with QR barcode signatures.
 */
export function generateMaterialsPDF(project: ProjectInfo, materials: MaterialItem[]) {
  const doc = new jsPDF('l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentW = pageWidth - marginX * 2;
  const navyColor: [number, number, number] = [15, 23, 42];
  const orangeColor: [number, number, number] = [249, 115, 22];
  const emeraldColor: [number, number, number] = [16, 185, 129];
  const redColor: [number, number, number] = [220, 38, 38];
  const amberColor: [number, number, number] = [217, 119, 6];
  const grayColor: [number, number, number] = [100, 116, 139];
  const docRef = `MATERIAL/${project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}`;

  const approvedCount = materials.filter((m) => m.approvalStatus === 'Disetujui').length;
  const pendingCount = materials.filter((m) => !m.approvalStatus || m.approvalStatus === 'Menunggu Approval').length;
  const lowStockCount = materials.filter(
    (m) => m.stockRemaining <= Math.max(1, m.volumeTotal * 0.15)
  ).length;
  const totalValue = materials.reduce((sum, m) => sum + (Number(m.volumeTotal) || 0) * (Number(m.pricePerUnit) || 0), 0);

  const renderBanner = () => {
    doc.setFillColor(...navyColor);
    doc.rect(0, 0, pageWidth, 23, 'F');
    doc.setFillColor(...orangeColor);
    doc.rect(0, 23, pageWidth, 1.5, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.text('LAPORAN INVENTARIS, STOK & APPROVAL MATERIAL KONSTRUKSI', marginX, 9.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `${project.name}  |  Lokasi: ${project.location}  |  No. Kontrak: ${project.contractNumber}`,
      marginX,
      14.5
    );
    doc.text(
      `Owner: ${project.owner}  |  Kontraktor: ${project.contractor}  |  Periode: ${formatIDDateShort(project.startDate)} s/d ${formatIDDateShort(project.targetEndDate)}`,
      marginX,
      19
    );
  };

  renderBanner();

  const kpis = [
    { label: 'TOTAL ITEM MATERIAL', value: `${materials.length} Jenis`, color: navyColor },
    { label: 'DISETUJUI MK', value: `${approvedCount} Item`, color: emeraldColor },
    { label: 'MENUNGGU APPROVAL', value: `${pendingCount} Item`, color: amberColor },
    { label: 'STOK KRITIS / <=15%', value: `${lowStockCount} Item`, color: lowStockCount > 0 ? redColor : emeraldColor },
    { label: 'EST. NILAI MATERIAL', value: formatIDR(totalValue), color: orangeColor },
  ];
  const gap = 2.5;
  const kw = (contentW - gap * (kpis.length - 1)) / kpis.length;
  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (kw + gap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, 28, kw, 12, 1.2, 1.2, 'FD');
    doc.setFillColor(...kpi.color);
    doc.rect(x, 28, 1.6, 12, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.4);
    doc.setTextColor(...grayColor);
    doc.text(kpi.label, x + 4, 32.3);
    doc.setFontSize(idx === 4 ? 7.8 : 9.5);
    doc.setTextColor(...kpi.color);
    doc.text(kpi.value, x + 4, 37.5);
  });

  if (materials.length === 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, 45, contentW, 20, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(...grayColor);
    doc.text('Belum ada data material terdaftar.', pageWidth / 2, 57, { align: 'center' });
    drawTripartitQRBlockLandscape(doc, project, docRef, 'PENGESAHAN DATA MATERIAL TRIPARTIT:', 74);
  } else {
    autoTable(doc, {
      startY: 44,
      margin: { left: marginX, right: marginX, top: 29, bottom: 14 },
      theme: 'grid',
      styles: { fontSize: 6.4, cellPadding: 1.9, textColor: [30, 41, 59], lineColor: [226, 232, 240] },
      headStyles: { fillColor: navyColor, textColor: 255, fontStyle: 'bold', halign: 'center' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      head: [['No', 'Kode / ID', 'Nama Material', 'Kategori', 'Vol. Total', 'Terpakai', 'Sisa Stok', 'Harga Satuan', 'Nilai Total', 'Supplier', 'Status MK']],
      body: materials.map((m, idx) => [
        String(idx + 1),
        m.id,
        m.name,
        m.category || '-',
        `${m.volumeTotal} ${m.unit}`,
        `${m.volumeUsed} ${m.unit}`,
        `${m.stockRemaining} ${m.unit}`,
        formatIDR(m.pricePerUnit || 0),
        formatIDR((m.volumeTotal || 0) * (m.pricePerUnit || 0)),
        m.supplier || '-',
        m.approvalStatus || 'Menunggu Approval',
      ]),
      columnStyles: {
        0: { cellWidth: 8, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 20, halign: 'center' },
        2: { cellWidth: 'auto', fontStyle: 'bold' },
        3: { cellWidth: 24 },
        4: { cellWidth: 20, halign: 'right' },
        5: { cellWidth: 20, halign: 'right' },
        6: { cellWidth: 20, halign: 'right', fontStyle: 'bold' },
        7: { cellWidth: 25, halign: 'right' },
        8: { cellWidth: 27, halign: 'right', fontStyle: 'bold' },
        9: { cellWidth: 31 },
        10: { cellWidth: 26, halign: 'center', fontStyle: 'bold' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 10) {
          const val = String(data.cell.raw || '');
          if (val === 'Disetujui') {
            data.cell.styles.textColor = [6, 95, 70];
            data.cell.styles.fillColor = [236, 253, 245];
          } else if (val === 'Ditolak') {
            data.cell.styles.textColor = [185, 28, 28];
            data.cell.styles.fillColor = [254, 242, 242];
          } else {
            data.cell.styles.textColor = [146, 64, 14];
            data.cell.styles.fillColor = [255, 251, 235];
          }
        }
      },
      didDrawPage: (data) => {
        if (data.pageNumber > 1) renderBanner();
      },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const finalY = ((doc as any).lastAutoTable?.finalY || 120) + 10;
    drawTripartitQRBlockLandscape(doc, project, docRef, 'PENGESAHAN DATA & STOK MATERIAL TRIPARTIT:', finalY);
  }

  applyStandardFooters(doc, docRef, 'Laporan Inventaris & Stok Material Resmi');
  const safeName = project.name.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Monitoring_Material_${safeName}_${new Date().toISOString().split('T')[0]}.pdf`);
}

/**
 * Generate official single Purchase Order (PO) Slip PDF with dual QR barcode signatures.
 */
export function generatePurchaseOrderPDF(project: ProjectInfo, po: SupplierPurchaseOrder) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 16;
  const contentW = pageWidth - marginX * 2;
  const navyColor: [number, number, number] = [15, 23, 42];
  const orangeColor: [number, number, number] = [249, 115, 22];
  const grayColor: [number, number, number] = [100, 116, 139];

  // Header Letterhead
  doc.setFillColor(...navyColor);
  doc.rect(0, 0, pageWidth, 30, 'F');
  doc.setFillColor(...orangeColor);
  doc.rect(0, 30, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(project.contractor || 'PT. BUMI KARYA SARANAMAS', marginX, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  doc.text('Kontraktor Pelaksana — Jl. Setu KM 2 Dusun Pasirangin RT. 001 RW 003, Cileungsi, Bogor', marginX, 16.5);
  doc.text(`Proyek: ${project.name}  |  Owner: ${project.owner}`, marginX, 21.5);
  doc.text(`No. Kontrak: ${project.contractNumber}`, marginX, 26);

  // Title Badge
  doc.setTextColor(...navyColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('PURCHASE ORDER (PO)', marginX, 44);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...grayColor);
  doc.text(`Nomor PO: ${po.poNumber}`, marginX, 50);

  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(pageWidth - marginX - 58, 37, 58, 16, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...grayColor);
  doc.text('STATUS PEMBAYARAN', pageWidth - marginX - 29, 42.5, { align: 'center' });
  doc.setFontSize(9.5);
  doc.setTextColor(...navyColor);
  doc.text(po.paymentStatus.toUpperCase(), pageWidth - marginX - 29, 48.5, { align: 'center' });

  // PO Meta Grid
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, 58, contentW, 29, 2, 2, 'FD');

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...grayColor);
  doc.text('KEPADA VENDOR / SUPPLIER:', marginX + 5, 64);
  doc.setFontSize(10);
  doc.setTextColor(...navyColor);
  doc.text(po.supplierName, marginX + 5, 70);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayColor);
  doc.text(`Alamat Pengiriman: ${project.location}`, marginX + 5, 76);
  doc.text(`Ref. Surat Jalan: ${po.deliveryOrderRef || '-'}`, marginX + 5, 81.5);

  const rightMetaX = pageWidth / 2 + 10;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...grayColor);
  doc.text('Tanggal PO:', rightMetaX, 64);
  doc.text('Target Kirim:', rightMetaX, 70);
  doc.text('Status Kirim:', rightMetaX, 76);
  doc.text('Dipesan Oleh:', rightMetaX, 81.5);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...navyColor);
  doc.text(formatIDDateShort(po.date), rightMetaX + 26, 64);
  doc.text(po.deliveryDate ? formatIDDateShort(po.deliveryDate) : '-', rightMetaX + 26, 70);
  doc.text(po.deliveryStatus, rightMetaX + 26, 76);
  doc.text(po.signedBy || project.siteManager || 'EKO YULIANTO', rightMetaX + 26, 81.5);

  // Item Table
  autoTable(doc, {
    startY: 94,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 3.5, textColor: [30, 41, 59] },
    headStyles: { fillColor: navyColor, textColor: 255, fontStyle: 'bold', halign: 'center' },
    head: [['No', 'Deskripsi Material / Barang', 'Qty', 'Satuan', 'Harga Satuan', 'Jumlah Total']],
    body: [
      [
        '1',
        po.notes ? `${po.materialItem}\nCatatan: ${po.notes}` : po.materialItem,
        String(po.quantity),
        po.unit,
        formatIDR(po.unitPrice),
        formatIDR(po.totalAmount),
      ],
    ],
    foot: [
      [
        { content: 'TOTAL PENGADAAN MATERIAL NETTO', colSpan: 5, styles: { halign: 'right', fontStyle: 'bold' } },
        { content: formatIDR(po.totalAmount), styles: { halign: 'right', fontStyle: 'bold', textColor: [15, 23, 42] } },
      ],
    ],
    footStyles: { fillColor: [241, 245, 249], fontSize: 9.5 },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 'auto', fontStyle: 'bold' },
      2: { cellWidth: 18, halign: 'center' },
      3: { cellWidth: 18, halign: 'center' },
      4: { cellWidth: 34, halign: 'right' },
      5: { cellWidth: 36, halign: 'right', fontStyle: 'bold' },
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const afterTableY = ((doc as any).lastAutoTable?.finalY || 135) + 10;
  doc.setFillColor(255, 247, 237);
  doc.setDrawColor(253, 186, 116);
  doc.roundedRect(marginX, afterTableY, contentW, 20, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(154, 52, 18);
  doc.text('KETENTUAN PENGIRIMAN & PENAGIHAN:', marginX + 4, afterTableY + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(124, 45, 18);
  doc.text('1. Material wajib memenuhi spesifikasi teknis RKS & standar SNI serta disertai Surat Jalan resmi.', marginX + 4, afterTableY + 10.5);
  doc.text('2. Penagihan wajib melampirkan copy PO ini, Surat Jalan bertanda terima gudang, dan faktur resmi.', marginX + 4, afterTableY + 15.5);

  // Dual QR Barcode Signatures
  const sigY = afterTableY + 30;
  const leftX = marginX + contentW * 0.25;
  const rightX = marginX + contentW * 0.75;
  const signerName = po.signedBy || project.siteManager || 'EKO YULIANTO';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...navyColor);
  doc.text('Diterima & Disetujui Vendor,', leftX, sigY, { align: 'center' });
  const vendorQR = buildQRSignaturePayload({
    role: 'Vendor Supplier',
    name: po.supplierName,
    docRef: po.poNumber,
    signedAt: po.date,
  });
  const afterVendor = drawQRSignaturePDF(doc, vendorQR, leftX, sigY + 4, 17, {
    showLabel: true,
    showHash: true,
  });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...navyColor);
  doc.text(po.supplierName, leftX, afterVendor + 4, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...grayColor);
  doc.text('Bagian Penjualan & Logistik', leftX, afterVendor + 7.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...navyColor);
  doc.text('Dipesan Oleh (Kontraktor),', rightX, sigY, { align: 'center' });
  const contractorQR = buildQRSignaturePayload({
    role: 'Site Manager Kontraktor',
    name: signerName,
    docRef: po.poNumber,
    signedAt: po.date,
  });
  const afterContractor = drawQRSignaturePDF(doc, contractorQR, rightX, sigY + 4, 17, {
    showLabel: true,
    showHash: true,
  });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...navyColor);
  doc.text(signerName, rightX, afterContractor + 4, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...grayColor);
  doc.text(`Site Manager ${project.contractor || 'PT. BUMI KARYA SARANAMAS'}`, rightX, afterContractor + 7.5, {
    align: 'center',
  });

  applyStandardFooters(doc, po.poNumber, 'Slip Purchase Order (PO) Resmi');
  const safePO = po.poNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`PO_${safePO}.pdf`);
}

/**
 * Generate printable Landscape A4 Recapitulation of all Purchase Orders (PO) with QR barcode signatures.
 */
export function generatePORecapPDF(project: ProjectInfo, purchaseOrders: SupplierPurchaseOrder[]) {
  const doc = new jsPDF('l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentW = pageWidth - marginX * 2;
  const navyColor: [number, number, number] = [15, 23, 42];
  const orangeColor: [number, number, number] = [249, 115, 22];
  const emeraldColor: [number, number, number] = [16, 185, 129];
  const amberColor: [number, number, number] = [217, 119, 6];
  const redColor: [number, number, number] = [220, 38, 38];
  const grayColor: [number, number, number] = [100, 116, 139];
  const docRef = `REKAP-PO/${project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}`;

  const sorted = [...purchaseOrders].sort((a, b) => b.date.localeCompare(a.date));
  const totalAmount = sorted.reduce((sum, p) => sum + (Number(p.totalAmount) || 0), 0);
  const paidCount = sorted.filter((p) => p.paymentStatus === 'Lunas').length;
  const dpCount = sorted.filter((p) => p.paymentStatus === 'DP Dibayar').length;
  const unpaidCount = sorted.filter((p) => p.paymentStatus === 'Belum Lunas').length;

  const renderBanner = () => {
    doc.setFillColor(...navyColor);
    doc.rect(0, 0, pageWidth, 23, 'F');
    doc.setFillColor(...orangeColor);
    doc.rect(0, 23, pageWidth, 1.5, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.text('REKAPITULASI PURCHASE ORDER (PO) & PENGADAAN SUPPLIER', marginX, 9.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `${project.name}  |  Lokasi: ${project.location}  |  No. Kontrak: ${project.contractNumber}`,
      marginX,
      14.5
    );
    doc.text(
      `Owner: ${project.owner}  |  Kontraktor: ${project.contractor}`,
      marginX,
      19
    );
  };

  renderBanner();

  const kpis = [
    { label: 'TOTAL PO TERBIT', value: `${sorted.length} PO`, color: navyColor },
    { label: 'TOTAL NILAI PO', value: formatIDR(totalAmount), color: orangeColor },
    { label: 'LUNAS', value: `${paidCount} PO`, color: emeraldColor },
    { label: 'DP DIBAYAR', value: `${dpCount} PO`, color: amberColor },
    { label: 'BELUM LUNAS', value: `${unpaidCount} PO`, color: unpaidCount > 0 ? redColor : emeraldColor },
  ];
  const gap = 2.5;
  const kw = (contentW - gap * (kpis.length - 1)) / kpis.length;
  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (kw + gap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, 28, kw, 12, 1.2, 1.2, 'FD');
    doc.setFillColor(...kpi.color);
    doc.rect(x, 28, 1.6, 12, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.4);
    doc.setTextColor(...grayColor);
    doc.text(kpi.label, x + 4, 32.3);
    doc.setFontSize(idx === 1 ? 7.8 : 9.5);
    doc.setTextColor(...kpi.color);
    doc.text(kpi.value, x + 4, 37.5);
  });

  if (sorted.length === 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, 45, contentW, 20, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(...grayColor);
    doc.text('Belum ada Purchase Order (PO) yang diterbitkan.', pageWidth / 2, 57, { align: 'center' });
    drawTripartitQRBlockLandscape(doc, project, docRef, 'PENGESAHAN REKAPITULASI PURCHASE ORDER:', 74);
  } else {
    autoTable(doc, {
      startY: 44,
      margin: { left: marginX, right: marginX, top: 29, bottom: 14 },
      theme: 'grid',
      styles: { fontSize: 6.5, cellPadding: 2, textColor: [30, 41, 59], lineColor: [226, 232, 240] },
      headStyles: { fillColor: navyColor, textColor: 255, fontStyle: 'bold', halign: 'center' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      head: [['No', 'Nomor PO', 'Tanggal', 'Supplier / Vendor', 'Material / Barang', 'Qty', 'Harga Satuan', 'Total Nilai', 'Pembayaran', 'Pengiriman']],
      body: sorted.map((p, idx) => [
        String(idx + 1),
        p.poNumber,
        formatIDDateShort(p.date),
        p.supplierName,
        p.materialItem,
        `${p.quantity} ${p.unit}`,
        formatIDR(p.unitPrice),
        formatIDR(p.totalAmount),
        p.paymentStatus,
        p.deliveryStatus,
      ]),
      foot: [
        [
          { content: 'GRAND TOTAL NILAI PURCHASE ORDER', colSpan: 7, styles: { halign: 'right', fontStyle: 'bold' } },
          { content: formatIDR(totalAmount), styles: { halign: 'right', fontStyle: 'bold' } },
          { content: '', colSpan: 2 },
        ],
      ],
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42] },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 32, halign: 'center', fontStyle: 'bold' },
        2: { cellWidth: 22, halign: 'center' },
        3: { cellWidth: 38 },
        4: { cellWidth: 'auto' },
        5: { cellWidth: 20, halign: 'right' },
        6: { cellWidth: 26, halign: 'right' },
        7: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
        8: { cellWidth: 23, halign: 'center', fontStyle: 'bold' },
        9: { cellWidth: 26, halign: 'center' },
      },
      didDrawPage: (data) => {
        if (data.pageNumber > 1) renderBanner();
      },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const finalY = ((doc as any).lastAutoTable?.finalY || 120) + 10;
    drawTripartitQRBlockLandscape(doc, project, docRef, 'PENGESAHAN REKAPITULASI PURCHASE ORDER:', finalY);
  }

  applyStandardFooters(doc, docRef, 'Rekapitulasi Purchase Order (PO) Resmi');
  const safeName = project.name.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Rekap_PO_Supplier_${safeName}_${new Date().toISOString().split('T')[0]}.pdf`);
}

/**
 * Generate printable Landscape A4 Workforce, Allocation & Heatmap Summary PDF with QR barcode signatures.
 */
export function generateWorkforcePDF(
  project: ProjectInfo,
  workers: WorkerItem[],
  allocations: WorkerAllocation[]
) {
  const doc = new jsPDF('l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentW = pageWidth - marginX * 2;
  const navyColor: [number, number, number] = [15, 23, 42];
  const orangeColor: [number, number, number] = [249, 115, 22];
  const emeraldColor: [number, number, number] = [16, 185, 129];
  const blueColor: [number, number, number] = [37, 99, 235];
  const amberColor: [number, number, number] = [217, 119, 6];
  const redColor: [number, number, number] = [220, 38, 38];
  const grayColor: [number, number, number] = [100, 116, 139];
  const docRef = `SDM/${project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}`;

  const activeWorkers = workers.filter((w) => w.status === 'Aktif').length;
  const totalWages = workers.reduce((sum, w) => sum + (Number(w.dailyWage) || 0) * (Number(w.daysWorked) || 0), 0);
  const totalAllocHours = allocations.reduce((sum, a) => sum + (Number(a.allocatedHours) || 0), 0);
  const belowTarget = allocations.filter((a) => a.status === 'Di Bawah Target').length;

  const renderBanner = () => {
    doc.setFillColor(...navyColor);
    doc.rect(0, 0, pageWidth, 23, 'F');
    doc.setFillColor(...orangeColor);
    doc.rect(0, 23, pageWidth, 1.5, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.text('LAPORAN TENAGA KERJA, ALOKASI & HEATMAP KEPADATAN PROYEK', marginX, 9.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `${project.name}  |  Lokasi: ${project.location}  |  No. Kontrak: ${project.contractNumber}`,
      marginX,
      14.5
    );
    doc.text(
      `Owner: ${project.owner}  |  Kontraktor: ${project.contractor}  |  Periode: ${formatIDDateShort(project.startDate)} s/d ${formatIDDateShort(project.targetEndDate)}`,
      marginX,
      19
    );
  };

  renderBanner();

  const kpis = [
    { label: 'TOTAL PERSONEL', value: `${workers.length} Orang`, color: navyColor },
    { label: 'PEKERJA AKTIF', value: `${activeWorkers} Orang`, color: emeraldColor },
    { label: 'TOTAL ALOKASI TUGAS', value: `${allocations.length} Baris`, color: blueColor },
    { label: 'TOTAL JAM KERJA', value: `${totalAllocHours} Jam`, color: amberColor },
    { label: 'DI BAWAH TARGET', value: `${belowTarget} Alokasi`, color: belowTarget > 0 ? redColor : emeraldColor },
    { label: 'EST. TOTAL UPAH', value: formatIDR(totalWages), color: orangeColor },
  ];
  const gap = 2.5;
  const kw = (contentW - gap * (kpis.length - 1)) / kpis.length;
  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (kw + gap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, 28, kw, 12, 1.2, 1.2, 'FD');
    doc.setFillColor(...kpi.color);
    doc.rect(x, 28, 1.6, 12, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.1);
    doc.setTextColor(...grayColor);
    doc.text(kpi.label, x + 3.8, 32.3);
    doc.setFontSize(idx === 5 ? 7.2 : 9.0);
    doc.setTextColor(...kpi.color);
    doc.text(kpi.value, x + 3.8, 37.5);
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...navyColor);
  doc.text('A. DAFTAR ROSTER TENAGA KERJA & ESTIMASI UPAH', marginX, 46);

  autoTable(doc, {
    startY: 48.5,
    margin: { left: marginX, right: marginX, top: 29, bottom: 14 },
    theme: 'grid',
    styles: { fontSize: 6.4, cellPadding: 1.8, textColor: [30, 41, 59], lineColor: [226, 232, 240] },
    headStyles: { fillColor: navyColor, textColor: 255, fontStyle: 'bold', halign: 'center' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    head: [['No', 'ID Pekerja', 'Nama Lengkap', 'Peran / Keahlian', 'No. Telepon', 'Upah / Hari', 'Hari Kerja', 'Total Upah', 'Status']],
    body:
      workers.length > 0
        ? workers.map((w, idx) => [
            String(idx + 1),
            w.id,
            w.name,
            w.role,
            w.phone || '-',
            formatIDR(w.dailyWage || 0),
            `${w.daysWorked || 0} hari`,
            formatIDR((w.dailyWage || 0) * (w.daysWorked || 0)),
            w.status,
          ])
        : [['-', '-', 'Belum ada data roster tenaga kerja', '-', '-', '-', '-', '-', '-']],
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 22, halign: 'center' },
      2: { cellWidth: 'auto', fontStyle: 'bold' },
      3: { cellWidth: 36 },
      4: { cellWidth: 30, halign: 'center' },
      5: { cellWidth: 26, halign: 'right' },
      6: { cellWidth: 20, halign: 'center' },
      7: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
      8: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
    },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) renderBanner();
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let curY = ((doc as any).lastAutoTable?.finalY || 80) + 8;
  if (curY > 155) {
    doc.addPage();
    renderBanner();
    curY = 31;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...navyColor);
  doc.text('B. REKAPITULASI ALOKASI, PRODUKTIVITAS & KEPADATAN HARIAN', marginX, curY);

  const sortedAllocs = [...allocations].sort((a, b) => a.assignedDate.localeCompare(b.assignedDate));
  autoTable(doc, {
    startY: curY + 2.5,
    margin: { left: marginX, right: marginX, top: 29, bottom: 14 },
    theme: 'grid',
    styles: { fontSize: 6.1, cellPadding: 1.6, textColor: [30, 41, 59], lineColor: [226, 232, 240] },
    headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: 'bold', halign: 'center' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    head: [['No', 'Tanggal', 'Pekerja', 'Peran', 'Item Pekerjaan', 'Jam', 'Target', 'Realisasi', 'Rasio', 'Status']],
    body:
      sortedAllocs.length > 0
        ? sortedAllocs.map((a, idx) => {
            const pct = a.targetOutput > 0 ? Math.round((a.actualOutput / a.targetOutput) * 100) : 100;
            return [
              String(idx + 1),
              formatIDDateShort(a.assignedDate),
              a.workerName,
              a.workerRole,
              a.workItemName,
              `${a.allocatedHours} j`,
              `${a.targetOutput} ${a.unit}`,
              `${a.actualOutput} ${a.unit}`,
              `${pct}%`,
              a.status,
            ];
          })
        : [['-', '-', 'Belum ada data alokasi tenaga kerja', '-', '-', '-', '-', '-', '-', '-']],
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 22, halign: 'center' },
      2: { cellWidth: 34, fontStyle: 'bold' },
      3: { cellWidth: 28 },
      4: { cellWidth: 'auto' },
      5: { cellWidth: 14, halign: 'center' },
      6: { cellWidth: 22, halign: 'right' },
      7: { cellWidth: 22, halign: 'right' },
      8: { cellWidth: 15, halign: 'center', fontStyle: 'bold' },
      9: { cellWidth: 26, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 9) {
        const val = String(data.cell.raw || '');
        if (val === 'Di Bawah Target') {
          data.cell.styles.textColor = [185, 28, 28];
          data.cell.styles.fillColor = [254, 242, 242];
        } else if (val === 'Selesai') {
          data.cell.styles.textColor = [6, 95, 70];
          data.cell.styles.fillColor = [236, 253, 245];
        }
      }
    },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) renderBanner();
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const finalY = ((doc as any).lastAutoTable?.finalY || 120) + 10;
  drawTripartitQRBlockLandscape(doc, project, docRef, 'PENGESAHAN LAPORAN TENAGA KERJA & HEATMAP TRIPARTIT:', finalY);

  applyStandardFooters(doc, docRef, 'Laporan Tenaga Kerja, Alokasi & Heatmap Resmi');
  const safeName = project.name.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Laporan_Tenaga_Kerja_${safeName}_${new Date().toISOString().split('T')[0]}.pdf`);
}

/**
 * Generate printable Landscape A4 Heavy Equipment & Site Facilities PDF with QR barcode signatures.
 */
export function generateEquipmentPDF(project: ProjectInfo, equipments: EquipmentItem[]) {
  const doc = new jsPDF('l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentW = pageWidth - marginX * 2;
  const navyColor: [number, number, number] = [15, 23, 42];
  const orangeColor: [number, number, number] = [249, 115, 22];
  const emeraldColor: [number, number, number] = [16, 185, 129];
  const amberColor: [number, number, number] = [217, 119, 6];
  const redColor: [number, number, number] = [220, 38, 38];
  const grayColor: [number, number, number] = [100, 116, 139];
  const docRef = `ALAT/${project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}`;

  const totalUnits = equipments.reduce((sum, e) => sum + (Number(e.quantity) || 0), 0);
  const goodCount = equipments.filter((e) => e.condition === 'Baik').length;
  const maintCount = equipments.filter((e) => e.condition === 'Perlu Maintenance').length;
  const brokenCount = equipments.filter((e) => e.condition === 'Rusak').length;
  const totalHM = equipments.reduce((sum, e) => sum + (Number(e.workHoursHM) || 0), 0);

  const renderBanner = () => {
    doc.setFillColor(...navyColor);
    doc.rect(0, 0, pageWidth, 23, 'F');
    doc.setFillColor(...orangeColor);
    doc.rect(0, 23, pageWidth, 1.5, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.text('LAPORAN MONITORING ALAT BERAT & PERALATAN PROYEK', marginX, 9.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `${project.name}  |  Lokasi: ${project.location}  |  No. Kontrak: ${project.contractNumber}`,
      marginX,
      14.5
    );
    doc.text(
      `Owner: ${project.owner}  |  Kontraktor: ${project.contractor}  |  Periode: ${formatIDDateShort(project.startDate)} s/d ${formatIDDateShort(project.targetEndDate)}`,
      marginX,
      19
    );
  };

  renderBanner();

  const kpis = [
    { label: 'TOTAL JENIS ALAT', value: `${equipments.length} Jenis`, color: navyColor },
    { label: 'TOTAL UNIT', value: `${totalUnits} Unit`, color: orangeColor },
    { label: 'KONDISI BAIK', value: `${goodCount} Jenis`, color: emeraldColor },
    { label: 'PERLU MAINTENANCE', value: `${maintCount} Jenis`, color: amberColor },
    { label: 'RUSAK / NON-AKTIF', value: `${brokenCount} Jenis`, color: brokenCount > 0 ? redColor : emeraldColor },
    { label: 'AKUMULASI JAM HM', value: `${totalHM} HM`, color: navyColor },
  ];
  const gap = 2.5;
  const kw = (contentW - gap * (kpis.length - 1)) / kpis.length;
  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (kw + gap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, 28, kw, 12, 1.2, 1.2, 'FD');
    doc.setFillColor(...kpi.color);
    doc.rect(x, 28, 1.6, 12, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.2);
    doc.setTextColor(...grayColor);
    doc.text(kpi.label, x + 3.8, 32.3);
    doc.setFontSize(9.2);
    doc.setTextColor(...kpi.color);
    doc.text(kpi.value, x + 3.8, 37.5);
  });

  if (equipments.length === 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, 45, contentW, 20, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(...grayColor);
    doc.text('Belum ada data alat berat atau fasilitas site terdaftar.', pageWidth / 2, 57, { align: 'center' });
    drawTripartitQRBlockLandscape(doc, project, docRef, 'PENGESAHAN LAPORAN ALAT BERAT & PERALATAN TRIPARTIT:', 74);
  } else {
    autoTable(doc, {
      startY: 45,
      margin: { left: marginX, right: marginX, top: 29, bottom: 14 },
      theme: 'grid',
      styles: { fontSize: 6.8, cellPadding: 2.2, textColor: [30, 41, 59], lineColor: [226, 232, 240] },
      headStyles: { fillColor: navyColor, textColor: 255, fontStyle: 'bold', halign: 'center' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      head: [['No', 'ID Alat', 'Nama Alat Berat / Fasilitas', 'Qty', 'Kondisi', 'Operator', 'Hour Meter (HM)', 'Maintenance Terakhir', 'Catatan Operasional']],
      body: equipments.map((eq, idx) => [
        String(idx + 1),
        eq.id,
        eq.name,
        `${eq.quantity} Unit`,
        eq.condition,
        eq.operator || '-',
        `${eq.workHoursHM} HM`,
        eq.lastMaintenance ? formatIDDateShort(eq.lastMaintenance) : '-',
        eq.notes || '-',
      ]),
      columnStyles: {
        0: { cellWidth: 9, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 20, halign: 'center' },
        2: { cellWidth: 52, fontStyle: 'bold' },
        3: { cellWidth: 18, halign: 'center' },
        4: { cellWidth: 28, halign: 'center', fontStyle: 'bold' },
        5: { cellWidth: 32 },
        6: { cellWidth: 24, halign: 'right' },
        7: { cellWidth: 28, halign: 'center' },
        8: { cellWidth: 'auto' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 4) {
          const val = String(data.cell.raw || '');
          if (val === 'Baik') {
            data.cell.styles.textColor = [6, 95, 70];
            data.cell.styles.fillColor = [236, 253, 245];
          } else if (val === 'Perlu Maintenance') {
            data.cell.styles.textColor = [146, 64, 14];
            data.cell.styles.fillColor = [255, 251, 235];
          } else {
            data.cell.styles.textColor = [185, 28, 28];
            data.cell.styles.fillColor = [254, 242, 242];
          }
        }
      },
      didDrawPage: (data) => {
        if (data.pageNumber > 1) renderBanner();
      },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const finalY = ((doc as any).lastAutoTable?.finalY || 120) + 10;
    drawTripartitQRBlockLandscape(doc, project, docRef, 'PENGESAHAN LAPORAN ALAT BERAT & PERALATAN TRIPARTIT:', finalY);
  }

  applyStandardFooters(doc, docRef, 'Laporan Monitoring Alat Berat & Peralatan Resmi');
  const safeName = project.name.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Monitoring_Alat_Berat_${safeName}_${new Date().toISOString().split('T')[0]}.pdf`);
}

/**
 * Generate printable Landscape A4 Contractor Cashflow & Finance Report PDF with QR barcode signatures.
 */
export function generateContractorFinancePDF(
  project: ProjectInfo,
  transactions: ContractorTransaction[]
) {
  const doc = new jsPDF('l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentW = pageWidth - marginX * 2;
  const navyColor: [number, number, number] = [15, 23, 42];
  const orangeColor: [number, number, number] = [249, 115, 22];
  const emeraldColor: [number, number, number] = [16, 185, 129];
  const redColor: [number, number, number] = [220, 38, 38];
  const blueColor: [number, number, number] = [37, 99, 235];
  const grayColor: [number, number, number] = [100, 116, 139];
  const docRef = `KAS-BKS/${project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026'}`;

  const totalIn = transactions.filter((t) => t.type === 'Pemasukan').reduce((s, t) => s + t.amount, 0);
  const totalOut = transactions.filter((t) => t.type === 'Pengeluaran').reduce((s, t) => s + t.amount, 0);
  const balance = totalIn - totalOut;
  const verifiedCount = transactions.filter((t) => t.status === 'Terverifikasi').length;

  const renderBanner = () => {
    doc.setFillColor(...navyColor);
    doc.rect(0, 0, pageWidth, 23, 'F');
    doc.setFillColor(...orangeColor);
    doc.rect(0, 23, pageWidth, 1.5, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.text('LAPORAN ARUS KAS & KEUANGAN INTERNAL KONTRAKTOR', marginX, 9.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `${project.name}  |  Pelaksana: ${project.contractor}  |  No. Kontrak: ${project.contractNumber}`,
      marginX,
      14.5
    );
    doc.text(
      `Owner: ${project.owner}  |  Nilai Kontrak: ${formatIDR(project.contractValue)}  |  Periode: ${formatIDDateShort(project.startDate)} s/d ${formatIDDateShort(project.targetEndDate)}`,
      marginX,
      19
    );
  };

  renderBanner();

  const kpis = [
    { label: 'TOTAL TRANSAKSI', value: `${transactions.length} Entri`, color: navyColor },
    { label: 'TERVERIFIKASI', value: `${verifiedCount} Entri`, color: blueColor },
    { label: 'TOTAL KAS MASUK', value: formatIDR(totalIn), color: emeraldColor },
    { label: 'TOTAL KAS KELUAR', value: formatIDR(totalOut), color: redColor },
    { label: 'SALDO KAS BERSIH', value: formatIDR(balance), color: balance >= 0 ? blueColor : redColor },
  ];
  const gap = 2.5;
  const kw = (contentW - gap * (kpis.length - 1)) / kpis.length;
  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (kw + gap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, 28, kw, 12, 1.2, 1.2, 'FD');
    doc.setFillColor(...kpi.color);
    doc.rect(x, 28, 1.6, 12, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.2);
    doc.setTextColor(...grayColor);
    doc.text(kpi.label, x + 3.8, 32.3);
    doc.setFontSize(idx >= 2 ? 7.6 : 9.4);
    doc.setTextColor(...kpi.color);
    doc.text(kpi.value, x + 3.8, 37.5);
  });

  if (transactions.length === 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, 45, contentW, 20, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(...grayColor);
    doc.text('Belum ada transaksi kas kontraktor tercatat.', pageWidth / 2, 57, { align: 'center' });
    drawTripartitQRBlockLandscape(doc, project, docRef, 'PENGESAHAN LAPORAN ARUS KAS KONTRAKTOR:', 74);
  } else {
    const sorted = [...transactions].sort((a, b) => b.date.localeCompare(a.date));
    autoTable(doc, {
      startY: 45,
      margin: { left: marginX, right: marginX, top: 29, bottom: 14 },
      theme: 'grid',
      styles: { fontSize: 6.2, cellPadding: 1.8, textColor: [30, 41, 59], lineColor: [226, 232, 240] },
      headStyles: { fillColor: navyColor, textColor: 255, fontStyle: 'bold', halign: 'center' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      head: [['No', 'No. Transaksi', 'Tanggal', 'Jenis', 'Kategori', 'Uraian', 'Pihak Terkait', 'Metode', 'Nominal', 'Status']],
      body: sorted.map((t, idx) => [
        String(idx + 1),
        t.transactionNumber,
        formatIDDateShort(t.date),
        t.type,
        t.category,
        t.description,
        t.recipientOrPayer || '-',
        t.paymentMethod,
        `${t.type === 'Pemasukan' ? '+' : '-'} ${formatIDR(t.amount)}`,
        t.status,
      ]),
      foot: [
        [
          { content: 'SALDO KAS BERSIH (MASUK - KELUAR)', colSpan: 8, styles: { halign: 'right', fontStyle: 'bold' } },
          { content: formatIDR(balance), styles: { halign: 'right', fontStyle: 'bold' } },
          { content: '', colSpan: 1 },
        ],
      ],
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42] },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 28, halign: 'center', fontStyle: 'bold' },
        2: { cellWidth: 20, halign: 'center' },
        3: { cellWidth: 19, halign: 'center', fontStyle: 'bold' },
        4: { cellWidth: 32 },
        5: { cellWidth: 'auto' },
        6: { cellWidth: 28 },
        7: { cellWidth: 22, halign: 'center' },
        8: { cellWidth: 30, halign: 'right', fontStyle: 'bold' },
        9: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 3) {
          const val = String(data.cell.raw || '');
          if (val === 'Pemasukan') {
            data.cell.styles.textColor = [6, 95, 70];
            data.cell.styles.fillColor = [236, 253, 245];
          } else {
            data.cell.styles.textColor = [185, 28, 28];
            data.cell.styles.fillColor = [254, 242, 242];
          }
        }
      },
      didDrawPage: (data) => {
        if (data.pageNumber > 1) renderBanner();
      },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const finalY = ((doc as any).lastAutoTable?.finalY || 120) + 10;
    drawTripartitQRBlockLandscape(doc, project, docRef, 'PENGESAHAN LAPORAN ARUS KAS & KEUANGAN KONTRAKTOR:', finalY);
  }

  applyStandardFooters(doc, docRef, 'Laporan Arus Kas & Keuangan Internal Kontraktor Resmi');
  const safeName = project.name.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Arus_Kas_Kontraktor_${safeName}_${new Date().toISOString().split('T')[0]}.pdf`);
}





