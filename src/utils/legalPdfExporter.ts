import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import {
  ContractAddendumItem,
  ContractDraftData,
  LegalDocumentsBundle,
  LegalSignatureEntry,
  PaymentTerm,
  ProjectInfo,
  SPMKData,
  SPLData,
} from '../types';
import { DRAFT_CONTRACT_META } from '../data/contractTermsData';
import { formatIDR } from './calculations';
import { buildQRSignaturePayload, buildSignatureHash } from '../components/common/QRSignature';

const MARGIN_X = 16;
const TOP_CONTINUATION_Y = 26;
const FOOTER_SAFE_Y = 276;

const NAVY: [number, number, number] = [15, 23, 42];
const SLATE: [number, number, number] = [51, 65, 85];
const MUTED: [number, number, number] = [100, 116, 139];
const BORDER: [number, number, number] = [203, 213, 225];
const BG_LIGHT: [number, number, number] = [248, 250, 252];
const BG_SUBTLE: [number, number, number] = [241, 245, 249];
const ACCENT_SKY: [number, number, number] = [2, 132, 199];
const ACCENT_AMBER: [number, number, number] = [217, 119, 6];
const ACCENT_EMERALD: [number, number, number] = [5, 150, 105];
const WHITE: [number, number, number] = [255, 255, 255];

const ONES = [
  '',
  'Satu',
  'Dua',
  'Tiga',
  'Empat',
  'Lima',
  'Enam',
  'Tujuh',
  'Delapan',
  'Sembilan',
  'Sepuluh',
  'Sebelas',
];

function terbilang(n: number): string {
  const num = Math.floor(Math.abs(n));
  if (num < 12) return ONES[num];
  if (num < 20) return `${terbilang(num - 10)} Belas`;
  if (num < 100) return `${terbilang(Math.floor(num / 10))} Puluh ${terbilang(num % 10)}`.trim();
  if (num < 200) return `Seratus ${terbilang(num - 100)}`.trim();
  if (num < 1000) return `${terbilang(Math.floor(num / 100))} Ratus ${terbilang(num % 100)}`.trim();
  if (num < 2000) return `Seribu ${terbilang(num - 1000)}`.trim();
  if (num < 1_000_000) return `${terbilang(Math.floor(num / 1000))} Ribu ${terbilang(num % 1000)}`.trim();
  if (num < 1_000_000_000) return `${terbilang(Math.floor(num / 1_000_000))} Juta ${terbilang(num % 1_000_000)}`.trim();
  if (num < 1_000_000_000_000)
    return `${terbilang(Math.floor(num / 1_000_000_000))} Miliar ${terbilang(num % 1_000_000_000)}`.trim();
  return `${terbilang(Math.floor(num / 1_000_000_000_000))} Triliun ${terbilang(num % 1_000_000_000_000)}`.trim();
}

function terbilangRupiah(amount: number): string {
  if (!amount || amount <= 0) return 'Nol Rupiah';
  return `${terbilang(amount)} Rupiah`;
}

function formatDateID(isoDate?: string): string {
  if (!isoDate) return '-';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function safeFileName(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
}

function getStatusColors(status: string): {
  bg: [number, number, number];
  fg: [number, number, number];
  border: [number, number, number];
} {
  if (
    status === 'Disetujui' ||
    status === 'Disetujui Owner' ||
    status === 'Diterima Kontraktor' ||
    status === 'Diverifikasi'
  ) {
    return { bg: [236, 253, 245], fg: [6, 95, 70], border: [110, 231, 183] };
  }
  if (status === 'Ditolak') {
    return { bg: [254, 242, 242], fg: [185, 28, 28], border: [252, 165, 165] };
  }
  if (
    status === 'Menunggu Review' ||
    status === 'Diajukan Kontraktor' ||
    status === 'Direview MK' ||
    status === 'Terbit' ||
    status === 'Diserahkan'
  ) {
    return { bg: [239, 246, 255], fg: [30, 64, 175], border: [147, 197, 253] };
  }
  return { bg: [255, 251, 235], fg: [146, 64, 14], border: [252, 211, 77] };
}

function drawQRVector(
  doc: jsPDF,
  payload: string,
  centerX: number,
  topY: number,
  sizeMm = 17
): number {
  const pad = 1.1;
  const boxSize = sizeMm + pad * 2;
  const boxX = centerX - boxSize / 2;

  doc.setFillColor(...WHITE);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);
  doc.roundedRect(boxX, topY, boxSize, boxSize, 1.2, 1.2, 'FD');

  const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
  const count = qr.modules.size;
  const cell = sizeMm / count;
  const startX = boxX + pad;
  const startY = topY + pad;

  doc.setFillColor(...NAVY);
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.modules.get(row, col)) {
        doc.rect(startX + col * cell, startY + row * cell, cell + 0.03, cell + 0.03, 'F');
      }
    }
  }

  let nextY = topY + boxSize + 2.6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  doc.setTextColor(...ACCENT_EMERALD);
  doc.text('TTD QR SAH', centerX, nextY, { align: 'center' });

  nextY += 2.3;
  doc.setFont('courier', 'normal');
  doc.setFontSize(4.6);
  doc.setTextColor(...MUTED);
  doc.text(buildSignatureHash(payload), centerX, nextY, { align: 'center' });

  return nextY;
}

function drawOfficialLetterhead(
  doc: jsPDF,
  companyName: string,
  documentCategory: string,
  documentTitle: string,
  docNumber: string,
  status: string,
  accentColor: [number, number, number]
): number {
  const pageWidth = doc.internal.pageSize.getWidth();

  // Top dark navy banner
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 27, 'F');

  // Accent stripe
  doc.setFillColor(...accentColor);
  doc.rect(0, 27, pageWidth, 1.8, 'F');

  // Left monogram badge
  doc.setFillColor(...accentColor);
  doc.roundedRect(MARGIN_X, 6.2, 13, 13, 2.2, 2.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...WHITE);
  doc.text('F2', MARGIN_X + 6.5, 14.8, { align: 'center' });

  // Company & document category
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(186, 230, 253);
  doc.text(companyName.toUpperCase(), MARGIN_X + 16.5, 10.6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.2);
  doc.setTextColor(...WHITE);
  doc.text(documentCategory.toUpperCase(), MARGIN_X + 16.5, 16.6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`No. Dokumen: ${docNumber}`, MARGIN_X + 16.5, 22);

  // Right status pill
  const sc = getStatusColors(status);
  const pillText = status.toUpperCase();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  const pillW = Math.max(24, doc.getTextWidth(pillText) + 8);
  const pillX = pageWidth - MARGIN_X - pillW;
  doc.setFillColor(...sc.bg);
  doc.setDrawColor(...sc.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(pillX, 10, pillW, 6.5, 3, 3, 'FD');
  doc.setTextColor(...sc.fg);
  doc.text(pillText, pillX + pillW / 2, 14.3, { align: 'center' });

  // Subtle centered document subtitle block below banner
  let y = 37;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(...NAVY);
  doc.text(documentTitle, pageWidth / 2, y, { align: 'center' });

  y += 4.6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...MUTED);
  doc.text(`Nomor: ${docNumber}`, pageWidth / 2, y, { align: 'center' });

  y += 3;
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.5);
  doc.line(MARGIN_X, y, pageWidth - MARGIN_X, y);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.2);
  doc.line(MARGIN_X, y + 1, pageWidth - MARGIN_X, y + 1);

  return y + 7;
}

function drawContinuationHeader(
  doc: jsPDF,
  companyName: string,
  docLabel: string,
  docNumber: string,
  accentColor: [number, number, number]
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 16, 'F');
  doc.setFillColor(...accentColor);
  doc.rect(0, 16, pageWidth, 1.2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...WHITE);
  doc.text(`${companyName.toUpperCase()}  •  ${docLabel}`, MARGIN_X, 10.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(203, 213, 225);
  doc.text(`No: ${docNumber}`, pageWidth - MARGIN_X, 10.2, { align: 'right' });
}

interface PageMeta {
  pageNumber: number;
  docRef: string;
  label: string;
}

function applyLegalFooters(doc: jsPDF, pageMetas: PageMeta[]) {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const printedAt = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    const meta = pageMetas.find((m) => m.pageNumber === i) || {
      pageNumber: i,
      docRef: '-',
      label: 'Dokumen Legal Proyek',
    };

    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.line(MARGIN_X, pageHeight - 13, pageWidth - MARGIN_X, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...MUTED);
    doc.text(`${meta.label}  •  Ref: ${meta.docRef}`, MARGIN_X, pageHeight - 8.5);
    doc.text(`Dicetak: ${printedAt}`, pageWidth / 2, pageHeight - 8.5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...SLATE);
    doc.text(`Halaman ${i} dari ${totalPages}`, pageWidth - MARGIN_X, pageHeight - 8.5, {
      align: 'right',
    });
  }
}

function drawSignatureBlock(
  doc: jsPDF,
  startY: number,
  docRef: string,
  sectionHeading: string,
  placeDateLine: string,
  slots: Array<{
    title: string;
    roleCode: string;
    entry: LegalSignatureEntry;
  }>,
  ensurePageSpace: (neededHeight: number) => number
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentW = pageWidth - MARGIN_X * 2;
  const cardGap = 4;
  const cardW = (contentW - cardGap * 2) / 3;
  const cardH = 54;
  const needed = cardH + 18;

  let y = ensurePageSpace(needed);

  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.line(MARGIN_X, y, pageWidth - MARGIN_X, y);
  y += 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...NAVY);
  doc.text(sectionHeading, MARGIN_X, y);

  if (placeDateLine) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE);
    doc.text(placeDateLine, pageWidth - MARGIN_X, y, { align: 'right' });
  }

  y += 4;

  slots.forEach((slot, idx) => {
    const x = MARGIN_X + idx * (cardW + cardGap);
    const centerX = x + cardW / 2;

    doc.setFillColor(...BG_LIGHT);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, cardW, cardH, 1.8, 1.8, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...NAVY);
    const titleLines = doc.splitTextToSize(slot.title.toUpperCase(), cardW - 5);
    doc.text(titleLines[0] || slot.title.toUpperCase(), centerX, y + 5.2, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.7);
    doc.setTextColor(...MUTED);
    const posLines = doc.splitTextToSize(slot.entry.position || '-', cardW - 5);
    doc.text(posLines.slice(0, 2), centerX, y + 8.6, { align: 'center' });

    const qrTopY = y + 14.2;
    if (slot.entry.signed) {
      const payload = buildQRSignaturePayload({
        role: slot.roleCode,
        name: slot.entry.name,
        docRef,
        signedAt: slot.entry.signedAt,
      });
      drawQRVector(doc, payload, centerX, qrTopY, 16.5);
    } else {
      const boxW = 30;
      const boxH = 19;
      doc.setFillColor(...WHITE);
      doc.setDrawColor(148, 163, 184);
      doc.setLineDashPattern([1, 1], 0);
      doc.roundedRect(centerX - boxW / 2, qrTopY + 1, boxW, boxH, 1.2, 1.2, 'FD');
      doc.setLineDashPattern([], 0);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(5.6);
      doc.setTextColor(...MUTED);
      doc.text('Ruang TTD / QR', centerX, qrTopY + 11.4, { align: 'center' });
    }

    const nameY = y + cardH - 7.8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...NAVY);
    const displayName = slot.entry.name || '-';
    doc.text(displayName, centerX, nameY, { align: 'center' });

    const nameW = Math.min(cardW - 8, Math.max(22, doc.getTextWidth(displayName) + 2));
    doc.setDrawColor(...NAVY);
    doc.setLineWidth(0.25);
    doc.line(centerX - nameW / 2, nameY + 1.1, centerX + nameW / 2, nameY + 1.1);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.6);
    if (slot.entry.signedAt) {
      doc.setTextColor(...ACCENT_EMERALD);
      doc.text(`Tgl: ${slot.entry.signedAt}`, centerX, y + cardH - 3.2, { align: 'center' });
    } else {
      doc.setTextColor(...MUTED);
      doc.text('Belum Ditandatangani', centerX, y + cardH - 3.2, { align: 'center' });
    }
  });

  return y + cardH + 4;
}

function renderContractContent(
  doc: jsPDF,
  project: ProjectInfo,
  paymentTerms: PaymentTerm[],
  contract: ContractDraftData,
  durationDays: number,
  pageMetas: PageMeta[]
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentW = pageWidth - MARGIN_X * 2;
  const ownerCompany = project.owner || DRAFT_CONTRACT_META.ownerCompany;
  const contractorCompany = project.contractor || DRAFT_CONTRACT_META.contractorCompany;

  const registerCurrentPage = () => {
    const num = doc.getNumberOfPages();
    if (!pageMetas.some((m) => m.pageNumber === num)) {
      pageMetas.push({
        pageNumber: num,
        docRef: contract.documentNumber,
        label: 'Draft Kontrak Kerjasama (SPK)',
      });
    }
  };

  registerCurrentPage();
  let y = drawOfficialLetterhead(
    doc,
    ownerCompany,
    'Surat Perjanjian Kerja Konstruksi (SPK)',
    'DRAFT KONTRAK KERJASAMA PELAKSANAAN KONSTRUKSI',
    contract.documentNumber,
    contract.status,
    ACCENT_SKY
  );

  const ensureSpace = (needed: number): number => {
    if (y + needed > FOOTER_SAFE_Y) {
      doc.addPage();
      registerCurrentPage();
      drawContinuationHeader(
        doc,
        ownerCompany,
        'DRAFT KONTRAK KERJASAMA (SPK)',
        contract.documentNumber,
        ACCENT_SKY
      );
      y = TOP_CONTINUATION_Y;
    }
    return y;
  };

  // Project Title Subtitle Pill
  doc.setFillColor(...BG_SUBTLE);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);
  doc.roundedRect(MARGIN_X, y, contentW, 10, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text(`Pekerjaan: ${project.name}`, pageWidth / 2, y + 6.3, { align: 'center' });
  y += 14.5;

  // Opening paragraph
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.6);
  doc.setTextColor(...SLATE);
  const opening = `Pada hari ini, tanggal ${formatDateID(contract.signedDate)}, bertempat di ${contract.signedCity}, telah dibuat dan disepakati bersama Surat Perjanjian Kerja Konstruksi (Draft Kontrak) oleh dan antara para pihak di bawah ini:`;
  const openingLines = doc.splitTextToSize(opening, contentW);
  doc.text(openingLines, MARGIN_X, y);
  y += openingLines.length * 4.2 + 3.5;

  // Party Cards (side by side)
  const cardGap = 5;
  const partyW = (contentW - cardGap) / 2;
  const partyH = 26;
  ensureSpace(partyH + 4);

  const drawPartyCard = (
    x: number,
    heading: string,
    company: string,
    rep: string,
    address: string,
    accent: [number, number, number]
  ) => {
    doc.setFillColor(...BG_LIGHT);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, partyW, partyH, 1.5, 1.5, 'FD');
    doc.setFillColor(...accent);
    doc.rect(x, y, 1.8, partyH, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...accent);
    doc.text(heading, x + 4.5, y + 5.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.3);
    doc.setTextColor(...NAVY);
    doc.text(company, x + 4.5, y + 10.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...SLATE);
    doc.text(`Diwakili oleh: ${rep}`, x + 4.5, y + 15);
    const addrLines = doc.splitTextToSize(`Alamat: ${address}`, partyW - 7.5);
    doc.text(addrLines.slice(0, 2), x + 4.5, y + 19.3);
  };

  drawPartyCard(
    MARGIN_X,
    'PIHAK PERTAMA (PEMBERI TUGAS)',
    ownerCompany,
    contract.ownerSignature.name,
    contract.ownerAddress,
    ACCENT_SKY
  );
  drawPartyCard(
    MARGIN_X + partyW + cardGap,
    'PIHAK KEDUA (PELAKSANA / KONTRAKTOR)',
    contractorCompany,
    contract.contractorSignature.name,
    contract.contractorAddress,
    ACCENT_AMBER
  );
  y += partyH + 7;

  // Clause helper
  const drawClause = (title: string, body: string) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.3);
    const bodyLines = doc.splitTextToSize(body, contentW - 2);
    const blockH = 7 + bodyLines.length * 4 + 3.5;
    ensureSpace(blockH);

    doc.setFillColor(...BG_SUBTLE);
    doc.rect(MARGIN_X, y - 3.2, 2.2, 4.6, 'F');
    doc.setFillColor(...ACCENT_SKY);
    doc.rect(MARGIN_X, y - 3.2, 1.4, 4.6, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(...NAVY);
    doc.text(title.toUpperCase(), MARGIN_X + 3.5, y + 0.3);
    y += 5.2;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...SLATE);
    doc.text(bodyLines, MARGIN_X + 1, y);
    y += bodyLines.length * 4 + 4.5;
  };

  drawClause('Pasal 1 — Lingkup Pekerjaan', contract.scopeSummary);
  drawClause('Pasal 2 — Dasar Pelaksanaan Dokumen', contract.legalBasis);

  // Pasal 3 — Highlighted Contract Value Box
  const terbilangText = terbilangRupiah(project.contractValue);
  const terbilangLines = doc.splitTextToSize(`Terbilang: (${terbilangText})`, contentW - 10);
  const valBoxH = 16 + terbilangLines.length * 3.8;
  ensureSpace(valBoxH + 10);

  doc.setFillColor(...ACCENT_SKY);
  doc.rect(MARGIN_X, y - 3.2, 1.4, 4.6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(...NAVY);
  doc.text('PASAL 3 — NILAI KONTRAK BORONGAN', MARGIN_X + 3.5, y + 0.3);
  y += 4.5;

  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(110, 231, 183);
  doc.setLineWidth(0.35);
  doc.roundedRect(MARGIN_X, y, contentW, valBoxH, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(6, 95, 70);
  doc.text('TOTAL NILAI KONTRAK YANG DISEPAKATI (LUMP SUM / BORONGAN)', MARGIN_X + 5, y + 5.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(...NAVY);
  doc.text(formatIDR(project.contractValue), MARGIN_X + 5, y + 11.8);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.8);
  doc.setTextColor(6, 95, 70);
  doc.text(terbilangLines, MARGIN_X + 5, y + 16.6);
  y += valBoxH + 6.5;

  // Pasal 4 — Payment Terms Table
  ensureSpace(28);
  doc.setFillColor(...ACCENT_SKY);
  doc.rect(MARGIN_X, y - 3.2, 1.4, 4.6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(...NAVY);
  doc.text('PASAL 4 — CARA PEMBAYARAN (JADWAL TERMIN)', MARGIN_X + 3.5, y + 0.3);
  y += 4.5;

  const totalTermPercent = paymentTerms.reduce((acc, t) => acc + (t.termValuePercent || 0), 0);
  const totalTermValue = paymentTerms.reduce((acc, t) => acc + (t.netPayableValue || t.grossValue || 0), 0);

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: TOP_CONTINUATION_Y, bottom: 18 },
    theme: 'grid',
    styles: {
      fontSize: 7.4,
      cellPadding: 2.2,
      textColor: SLATE,
      lineColor: BORDER,
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: NAVY,
      textColor: WHITE,
      fontStyle: 'bold',
      halign: 'center',
    },
    alternateRowStyles: {
      fillColor: BG_LIGHT,
    },
    head: [['No', 'Tahap Pembayaran', 'Syarat Progres', 'Bobot', 'Nilai Netto (IDR)', 'Status']],
    body: paymentTerms.map((t, idx) => [
      String(idx + 1),
      t.title,
      `${t.targetProgressPercent}%`,
      `${t.termValuePercent}%`,
      formatIDR(t.netPayableValue || t.grossValue),
      t.status,
    ]),
    foot: [
      [
        { content: 'TOTAL', colSpan: 3, styles: { halign: 'right', fontStyle: 'bold' } },
        { content: `${totalTermPercent.toFixed(0)}%`, styles: { halign: 'right', fontStyle: 'bold' } },
        { content: formatIDR(totalTermValue), styles: { halign: 'right', fontStyle: 'bold' } },
        { content: '', colSpan: 1 },
      ],
    ],
    footStyles: {
      fillColor: BG_SUBTLE,
      textColor: NAVY,
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 'auto', fontStyle: 'bold' },
      2: { cellWidth: 24, halign: 'center' },
      3: { cellWidth: 16, halign: 'right' },
      4: { cellWidth: 37, halign: 'right', fontStyle: 'bold' },
      5: { cellWidth: 26, halign: 'center' },
    },
    didDrawPage: (data) => {
      registerCurrentPage();
      if (data.pageNumber > 1) {
        drawContinuationHeader(
          doc,
          ownerCompany,
          'DRAFT KONTRAK KERJASAMA (SPK)',
          contract.documentNumber,
          ACCENT_SKY
        );
      }
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY || y + 30) + 8;

  // Pasal 5–8
  drawClause(
    'Pasal 5 — Jangka Waktu Pelaksanaan & Masa Pemeliharaan',
    `Jangka waktu pelaksanaan pekerjaan ditetapkan selama ${durationDays} hari kalender terhitung sejak ${formatDateID(project.startDate)} sampai dengan ${formatDateID(project.targetEndDate)}. ${contract.warrantyNotes}`
  );
  drawClause(
    'Pasal 6 — Denda Keterlambatan',
    `Apabila Pihak Kedua mengalami keterlambatan penyelesaian pekerjaan melampaui batas waktu yang telah disepakati tanpa alasan Force Majeure yang disetujui secara tertulis, Pihak Kedua dikenakan denda keterlambatan sebesar ${contract.penaltyRatePerDay} per hari keterlambatan dari nilai kontrak dengan batas maksimum ${contract.maxPenaltyPercent}% dari total nilai kontrak.`
  );
  drawClause('Pasal 7 — Keadaan Kahar (Force Majeure)', contract.forceMajeureNotes);
  drawClause('Pasal 8 — Penyelesaian Perselisihan', contract.disputeResolution);

  // Signature block
  drawSignatureBlock(
    doc,
    y,
    contract.documentNumber,
    'PENGESAHAN PARA PIHAK & SAKSI:',
    `${contract.signedCity}, ${formatDateID(contract.signedDate)}`,
    [
      { title: 'Pihak Pertama / Pemberi Tugas', roleCode: 'Owner', entry: contract.ownerSignature },
      { title: 'Pihak Kedua / Kontraktor', roleCode: 'Kontraktor', entry: contract.contractorSignature },
      { title: 'Saksi / Konsultan MK', roleCode: 'Konsultan MK', entry: contract.mkSignature },
    ],
    ensureSpace
  );
}

function renderSPMKContent(
  doc: jsPDF,
  project: ProjectInfo,
  spmk: SPMKData,
  signedCity: string,
  pageMetas: PageMeta[]
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentW = pageWidth - MARGIN_X * 2;
  const ownerCompany = project.owner || DRAFT_CONTRACT_META.ownerCompany;
  const contractorCompany = project.contractor || DRAFT_CONTRACT_META.contractorCompany;

  const registerCurrentPage = () => {
    const num = doc.getNumberOfPages();
    if (!pageMetas.some((m) => m.pageNumber === num)) {
      pageMetas.push({
        pageNumber: num,
        docRef: spmk.letterNumber,
        label: 'Surat Perintah Mulai Kerja (SPMK)',
      });
    }
  };

  registerCurrentPage();
  let y = drawOfficialLetterhead(
    doc,
    ownerCompany,
    'Surat Perintah Mulai Kerja (SPMK)',
    'SURAT PERINTAH MULAI KERJA (SPMK)',
    spmk.letterNumber,
    spmk.status,
    ACCENT_AMBER
  );

  const ensureSpace = (needed: number): number => {
    if (y + needed > FOOTER_SAFE_Y) {
      doc.addPage();
      registerCurrentPage();
      drawContinuationHeader(
        doc,
        ownerCompany,
        'SURAT PERINTAH MULAI KERJA (SPMK)',
        spmk.letterNumber,
        ACCENT_AMBER
      );
      y = TOP_CONTINUATION_Y;
    }
    return y;
  };

  // Summary Info Card via autoTable for crisp alignment
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'plain',
    styles: {
      fontSize: 8,
      cellPadding: { top: 2.2, bottom: 2.2, left: 3, right: 3 },
      textColor: SLATE,
      lineColor: BORDER,
      lineWidth: 0.2,
      fillColor: BG_LIGHT,
    },
    columnStyles: {
      0: { cellWidth: 34, fontStyle: 'bold', textColor: NAVY },
      1: { cellWidth: contentW / 2 - 34 },
      2: { cellWidth: 34, fontStyle: 'bold', textColor: NAVY },
      3: { cellWidth: contentW / 2 - 34 },
    },
    body: [
      ['Kepada Yth.', `: ${contractorCompany}`, 'Tanggal Terbit', `: ${formatDateID(spmk.issueDate)}`],
      ['Nama Proyek', `: ${project.name}`, 'Dasar Kontrak', `: ${spmk.contractRef}`],
      ['Mulai Kerja', `: ${formatDateID(spmk.startDate)}`, 'Nilai Kontrak', `: ${formatIDR(project.contractValue)}`],
      ['Target Selesai', `: ${formatDateID(spmk.endDate)}`, 'Jangka Waktu', `: ${spmk.durationDays} Hari Kalender`],
    ],
    didDrawPage: () => registerCurrentPage(),
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY || y + 32) + 8;

  // Opening paragraph
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.7);
  doc.setTextColor(...SLATE);
  const openingLines = doc.splitTextToSize(spmk.openingParagraph, contentW);
  ensureSpace(openingLines.length * 4.4 + 4);
  doc.text(openingLines, MARGIN_X, y);
  y += openingLines.length * 4.4 + 6;

  // Obligations Heading
  ensureSpace(16);
  doc.setFillColor(...ACCENT_AMBER);
  doc.rect(MARGIN_X, y - 3.2, 1.4, 4.6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...NAVY);
  doc.text('INSTRUKSI & KEWAJIBAN PELAKSANAAN PEKERJAAN:', MARGIN_X + 3.5, y + 0.3);
  y += 4.5;

  // Obligations Table
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: TOP_CONTINUATION_Y, bottom: 18 },
    theme: 'grid',
    styles: {
      fontSize: 8.1,
      cellPadding: 3,
      textColor: SLATE,
      lineColor: BORDER,
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: NAVY,
      textColor: WHITE,
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: BG_LIGHT,
    },
    head: [['No', 'Uraian Instruksi & Kewajiban Kontraktor']],
    body: spmk.obligations.map((ob, idx) => [String(idx + 1), ob]),
    columnStyles: {
      0: { cellWidth: 11, halign: 'center', fontStyle: 'bold', textColor: NAVY },
      1: { cellWidth: 'auto' },
    },
    didDrawPage: (data) => {
      registerCurrentPage();
      if (data.pageNumber > 1) {
        drawContinuationHeader(
          doc,
          ownerCompany,
          'SURAT PERINTAH MULAI KERJA (SPMK)',
          spmk.letterNumber,
          ACCENT_AMBER
        );
      }
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY || y + 40) + 7;

  // Notes callout box
  if (spmk.notes?.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const noteLines = doc.splitTextToSize(`Catatan: ${spmk.notes}`, contentW - 10);
    const noteH = Math.max(12, noteLines.length * 4 + 6);
    ensureSpace(noteH + 6);

    doc.setFillColor(240, 249, 255);
    doc.setDrawColor(125, 211, 252);
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN_X, y, contentW, noteH, 1.5, 1.5, 'FD');
    doc.setFillColor(...ACCENT_SKY);
    doc.rect(MARGIN_X, y, 1.8, noteH, 'F');
    doc.setTextColor(12, 74, 110);
    doc.text(noteLines, MARGIN_X + 5, y + 5.6);
    y += noteH + 8;
  }

  // Closing line
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE);
  const closingText = 'Demikian Surat Perintah Mulai Kerja (SPMK) ini diterbitkan untuk dilaksanakan dengan penuh tanggung jawab sesuai ketentuan kontrak yang berlaku.';
  const closingLines = doc.splitTextToSize(closingText, contentW);
  ensureSpace(closingLines.length * 4 + 6);
  doc.text(closingLines, MARGIN_X, y);
  y += closingLines.length * 4 + 6;

  drawSignatureBlock(
    doc,
    y,
    spmk.letterNumber,
    'PENGESAHAN SURAT PERINTAH MULAI KERJA:',
    `${signedCity}, ${formatDateID(spmk.issueDate)}`,
    [
      { title: 'Pemberi Tugas', roleCode: 'Owner', entry: spmk.ownerSignature },
      { title: 'Penerima Perintah / Kontraktor', roleCode: 'Kontraktor', entry: spmk.contractorSignature },
      { title: 'Tembusan / Konsultan MK', roleCode: 'Konsultan MK', entry: spmk.mkSignature },
    ],
    ensureSpace
  );
}

function renderSPLContent(
  doc: jsPDF,
  project: ProjectInfo,
  spl: SPLData,
  signedCity: string,
  pageMetas: PageMeta[]
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentW = pageWidth - MARGIN_X * 2;
  const ownerCompany = project.owner || DRAFT_CONTRACT_META.ownerCompany;

  const registerCurrentPage = () => {
    const num = doc.getNumberOfPages();
    if (!pageMetas.some((m) => m.pageNumber === num)) {
      pageMetas.push({
        pageNumber: num,
        docRef: spl.letterNumber,
        label: 'Surat Penyerahan Lapangan (SPL)',
      });
    }
  };

  registerCurrentPage();
  let y = drawOfficialLetterhead(
    doc,
    ownerCompany,
    'Surat Penyerahan Lapangan (SPL)',
    'BERITA ACARA / SURAT PENYERAHAN LAPANGAN (SPL)',
    spl.letterNumber,
    spl.status,
    ACCENT_EMERALD
  );

  const ensureSpace = (needed: number): number => {
    if (y + needed > FOOTER_SAFE_Y) {
      doc.addPage();
      registerCurrentPage();
      drawContinuationHeader(
        doc,
        ownerCompany,
        'SURAT PENYERAHAN LAPANGAN (SPL)',
        spl.letterNumber,
        ACCENT_EMERALD
      );
      y = TOP_CONTINUATION_Y;
    }
    return y;
  };

  // Summary Metadata
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'plain',
    styles: {
      fontSize: 8,
      cellPadding: { top: 2.2, bottom: 2.2, left: 3, right: 3 },
      textColor: SLATE,
      lineColor: BORDER,
      lineWidth: 0.2,
      fillColor: BG_LIGHT,
    },
    columnStyles: {
      0: { cellWidth: 34, fontStyle: 'bold', textColor: NAVY },
      1: { cellWidth: contentW / 2 - 34 },
      2: { cellWidth: 34, fontStyle: 'bold', textColor: NAVY },
      3: { cellWidth: contentW / 2 - 34 },
    },
    body: [
      ['Nama Proyek', `: ${project.name}`, 'Tgl. Penyerahan', `: ${formatDateID(spl.handoverDate)}`],
      ['Ref. Kontrak', `: ${spl.contractRef}`, 'Luas / Area', `: ${spl.landArea}`],
      [{ content: 'Lokasi Lahan', styles: { fontStyle: 'bold', textColor: NAVY } }, { content: `: ${spl.siteLocation}`, colSpan: 3 }],
    ],
    didDrawPage: () => registerCurrentPage(),
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY || y + 26) + 7;

  // Land Boundaries 2x2 Grid
  ensureSpace(34);
  doc.setFillColor(...ACCENT_EMERALD);
  doc.rect(MARGIN_X, y - 3.2, 1.4, 4.6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(...NAVY);
  doc.text('BATAS-BATAS LAHAN PROYEK:', MARGIN_X + 3.5, y + 0.3);
  y += 4.5;

  const bGap = 4;
  const bW = (contentW - bGap) / 2;
  const bH = 11.5;
  const boundaries = [
    { label: 'SEBELAH UTARA', value: spl.boundaryNorth, col: 0, row: 0 },
    { label: 'SEBELAH SELATAN', value: spl.boundarySouth, col: 1, row: 0 },
    { label: 'SEBELAH TIMUR', value: spl.boundaryEast, col: 0, row: 1 },
    { label: 'SEBELAH BARAT', value: spl.boundaryWest, col: 1, row: 1 },
  ];

  boundaries.forEach((b) => {
    const bx = MARGIN_X + b.col * (bW + bGap);
    const by = y + b.row * (bH + 2.5);
    doc.setFillColor(...WHITE);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.roundedRect(bx, by, bW, bH, 1.2, 1.2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...MUTED);
    doc.text(b.label, bx + 3.5, by + 4.3);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...NAVY);
    const valLines = doc.splitTextToSize(b.value || '-', bW - 7);
    doc.text(valLines[0] || '-', bx + 3.5, by + 9);
  });
  y += bH * 2 + 10;

  // Initial Condition
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  const condLines = doc.splitTextToSize(spl.initialCondition, contentW - 2);
  ensureSpace(condLines.length * 4 + 12);
  doc.setFillColor(...ACCENT_EMERALD);
  doc.rect(MARGIN_X, y - 3.2, 1.4, 4.6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(...NAVY);
  doc.text('KONDISI AWAL LAPANGAN:', MARGIN_X + 3.5, y + 0.3);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE);
  doc.text(condLines, MARGIN_X + 1, y);
  y += condLines.length * 4 + 6.5;

  // Checklist Table
  const readyCount = spl.checklist.filter((c) => c.ready).length;
  ensureSpace(22);
  doc.setFillColor(...ACCENT_EMERALD);
  doc.rect(MARGIN_X, y - 3.2, 1.4, 4.6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(...NAVY);
  doc.text('CHECKLIST KESIAPAN PENYERAHAN LAHAN', MARGIN_X + 3.5, y + 0.3);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...ACCENT_EMERALD);
  doc.text(`${readyCount} / ${spl.checklist.length} Item Siap`, pageWidth - MARGIN_X, y + 0.3, {
    align: 'right',
  });
  y += 4.5;

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: TOP_CONTINUATION_Y, bottom: 18 },
    theme: 'grid',
    styles: {
      fontSize: 7.7,
      cellPadding: 2.5,
      textColor: SLATE,
      lineColor: BORDER,
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: NAVY,
      textColor: WHITE,
      fontStyle: 'bold',
      halign: 'center',
    },
    alternateRowStyles: {
      fillColor: BG_LIGHT,
    },
    head: [['No', 'Uraian Kesiapan Lahan', 'Catatan Lapangan', 'Status']],
    body: spl.checklist.map((item, idx) => [
      String(idx + 1),
      item.label,
      item.note || '-',
      item.ready ? 'SIAP' : 'PENDING',
    ]),
    columnStyles: {
      0: { cellWidth: 10, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 'auto', fontStyle: 'bold', textColor: NAVY },
      2: { cellWidth: 46 },
      3: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 3) {
        const val = String(data.cell.raw || '');
        if (val === 'SIAP') {
          data.cell.styles.fillColor = [236, 253, 245];
          data.cell.styles.textColor = [6, 95, 70];
        } else {
          data.cell.styles.fillColor = [255, 251, 235];
          data.cell.styles.textColor = [146, 64, 14];
        }
      }
    },
    didDrawPage: (data) => {
      registerCurrentPage();
      if (data.pageNumber > 1) {
        drawContinuationHeader(
          doc,
          ownerCompany,
          'SURAT PENYERAHAN LAPANGAN (SPL)',
          spl.letterNumber,
          ACCENT_EMERALD
        );
      }
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY || y + 36) + 7;

  // Notes
  if (spl.notes?.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const noteLines = doc.splitTextToSize(`Catatan: ${spl.notes}`, contentW - 10);
    const noteH = Math.max(12, noteLines.length * 4 + 6);
    ensureSpace(noteH + 6);

    doc.setFillColor(240, 249, 255);
    doc.setDrawColor(125, 211, 252);
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN_X, y, contentW, noteH, 1.5, 1.5, 'FD');
    doc.setFillColor(...ACCENT_SKY);
    doc.rect(MARGIN_X, y, 1.8, noteH, 'F');
    doc.setTextColor(12, 74, 110);
    doc.text(noteLines, MARGIN_X + 5, y + 5.6);
    y += noteH + 8;
  }

  drawSignatureBlock(
    doc,
    y,
    spl.letterNumber,
    'PENGESAHAN SERAH TERIMA LAPANGAN:',
    `${signedCity}, ${formatDateID(spl.handoverDate)}`,
    [
      { title: 'Yang Menyerahkan (Owner)', roleCode: 'Owner', entry: spl.ownerSignature },
      { title: 'Yang Menerima (Kontraktor)', roleCode: 'Kontraktor', entry: spl.contractorSignature },
      { title: 'Mengetahui / Konsultan MK', roleCode: 'Konsultan MK', entry: spl.mkSignature },
    ],
    ensureSpace
  );
}

/**
 * Ekspor PDF Resmi: Draft Kontrak Kerjasama (SPK)
 */
export function generateContractDraftPDF(
  project: ProjectInfo,
  paymentTerms: PaymentTerm[],
  contractDraft: ContractDraftData,
  durationDays = 365
) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageMetas: PageMeta[] = [];
  renderContractContent(doc, project, paymentTerms, contractDraft, durationDays, pageMetas);
  applyLegalFooters(doc, pageMetas);

  const fileSlug = safeFileName(contractDraft.documentNumber || project.name);
  doc.save(`Draft_Kontrak_SPK_${fileSlug}.pdf`);
}

/**
 * Ekspor PDF Resmi: Surat Perintah Mulai Kerja (SPMK)
 */
export function generateSPMKPDF(
  project: ProjectInfo,
  spmk: SPMKData,
  signedCity = 'Majalengka'
) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageMetas: PageMeta[] = [];
  renderSPMKContent(doc, project, spmk, signedCity, pageMetas);
  applyLegalFooters(doc, pageMetas);

  const fileSlug = safeFileName(spmk.letterNumber || project.name);
  doc.save(`SPMK_${fileSlug}.pdf`);
}

/**
 * Ekspor PDF Resmi: Surat Penyerahan Lapangan (SPL)
 */
export function generateSPLPDF(
  project: ProjectInfo,
  spl: SPLData,
  signedCity = 'Majalengka'
) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageMetas: PageMeta[] = [];
  renderSPLContent(doc, project, spl, signedCity, pageMetas);
  applyLegalFooters(doc, pageMetas);

  const fileSlug = safeFileName(spl.letterNumber || project.name);
  doc.save(`SPL_${fileSlug}.pdf`);
}

/**
 * Ekspor PDF Bundel Lengkap: Cover + Draft Kontrak (SPK) + SPMK + SPL
 */
export function generateLegalBundlePDF(
  project: ProjectInfo,
  paymentTerms: PaymentTerm[],
  bundle: LegalDocumentsBundle
) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentW = pageWidth - MARGIN_X * 2;
  const ownerCompany = project.owner || DRAFT_CONTRACT_META.ownerCompany;
  const contractorCompany = project.contractor || DRAFT_CONTRACT_META.contractorCompany;

  const pageMetas: PageMeta[] = [
    {
      pageNumber: 1,
      docRef: bundle.contractDraft.documentNumber,
      label: 'Bundel Dokumen Legal Proyek (SPK, SPMK & SPL)',
    },
  ];

  // Executive Cover Page
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 108, 'F');
  doc.setFillColor(...ACCENT_AMBER);
  doc.rect(0, 108, pageWidth, 3, 'F');

  doc.setFillColor(...ACCENT_SKY);
  doc.roundedRect(MARGIN_X, 24, 18, 18, 3, 3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...WHITE);
  doc.text('F2', MARGIN_X + 9, 35.6, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(186, 230, 253);
  doc.text(ownerCompany.toUpperCase(), MARGIN_X, 54);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...WHITE);
  doc.text('BUNDEL DOKUMEN', MARGIN_X, 68);
  doc.text('LEGALITAS PROYEK', MARGIN_X, 78);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(226, 232, 240);
  doc.text('Draft Kontrak Kerjasama (SPK)  •  SPMK  •  SPL', MARGIN_X, 89);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(253, 224, 71);
  doc.text(project.name, MARGIN_X, 99);

  // Project Overview Box
  let y = 128;
  doc.setFillColor(...BG_LIGHT);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.35);
  doc.roundedRect(MARGIN_X, y, contentW, 56, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...NAVY);
  doc.text('RINGKASAN INFORMASI PROYEK', MARGIN_X + 6, y + 8);
  doc.setDrawColor(...BORDER);
  doc.line(MARGIN_X + 6, y + 11, pageWidth - MARGIN_X - 6, y + 11);

  const infoRows: Array<[string, string]> = [
    ['Pemberi Tugas (Owner)', ownerCompany],
    ['Kontraktor Pelaksana', contractorCompany],
    ['Konsultan Pengawas / MK', project.consultantMK || '-'],
    ['Lokasi Proyek', project.location || '-'],
    ['Nilai Kontrak', `${formatIDR(project.contractValue)} (${terbilangRupiah(project.contractValue)})`],
    ['Periode Pelaksanaan', `${formatDateID(project.startDate)} s/d ${formatDateID(project.targetEndDate)} (${bundle.spmk.durationDays} hari kalender)`],
  ];

  let ry = y + 18;
  infoRows.forEach(([label, value]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...MUTED);
    doc.text(label, MARGIN_X + 6, ry);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...NAVY);
    const valLines = doc.splitTextToSize(`:  ${value}`, contentW - 58);
    doc.text(valLines[0] || `:  ${value}`, MARGIN_X + 50, ry);
    ry += 6.2;
  });

  // Table of Contents
  y += 68;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY);
  doc.text('DAFTAR ISI BUNDEL DOKUMEN', MARGIN_X, y);
  y += 4;

  const sigCount = (s1: LegalSignatureEntry, s2: LegalSignatureEntry, s3: LegalSignatureEntry) =>
    `${[s1, s2, s3].filter((s) => s.signed).length}/3 TTD`;

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 3.5,
      textColor: SLATE,
      lineColor: BORDER,
      lineWidth: 0.25,
    },
    headStyles: {
      fillColor: NAVY,
      textColor: WHITE,
      fontStyle: 'bold',
    },
    head: [['Bagian', 'Nama Dokumen', 'Nomor Surat / Ref.', 'Status', 'Pengesahan']],
    body: [
      [
        'I',
        'Draft Kontrak Kerjasama (SPK)',
        bundle.contractDraft.documentNumber,
        bundle.contractDraft.status,
        sigCount(
          bundle.contractDraft.ownerSignature,
          bundle.contractDraft.contractorSignature,
          bundle.contractDraft.mkSignature
        ),
      ],
      [
        'II',
        'Surat Perintah Mulai Kerja (SPMK)',
        bundle.spmk.letterNumber,
        bundle.spmk.status,
        sigCount(bundle.spmk.ownerSignature, bundle.spmk.contractorSignature, bundle.spmk.mkSignature),
      ],
      [
        'III',
        'Surat Penyerahan Lapangan (SPL)',
        bundle.spl.letterNumber,
        bundle.spl.status,
        sigCount(bundle.spl.ownerSignature, bundle.spl.contractorSignature, bundle.spl.mkSignature),
      ],
      ...(bundle.addendums && bundle.addendums.length > 0
        ? [
            [
              'IV',
              'Rekap Addendum Kontrak & CCO',
              `${bundle.addendums.length} Dokumen Addendum`,
              `${bundle.addendums.filter((a) => a.status === 'Disetujui Owner').length} Disetujui`,
              bundle.addendums.some((a) => a.appliedToProject) ? 'Tersinkron' : 'Draft',
            ],
          ]
        : []),
    ],
    columnStyles: {
      0: { cellWidth: 16, halign: 'center', fontStyle: 'bold', textColor: NAVY },
      1: { cellWidth: 56, fontStyle: 'bold', textColor: NAVY },
      2: { cellWidth: 'auto' },
      3: { cellWidth: 28, halign: 'center' },
      4: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
    },
  });

  // Subtle verification note at bottom of cover
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.4);
  doc.setTextColor(...MUTED);
  doc.text(
    'Dokumen ini dilengkapi tanda tangan digital berbasis QR Code yang dapat diverifikasi untuk setiap pihak yang telah menandatangani.',
    pageWidth / 2,
    pageHeight - 24,
    { align: 'center' }
  );

  // Part I: Draft Kontrak
  doc.addPage();
  renderContractContent(
    doc,
    project,
    paymentTerms,
    bundle.contractDraft,
    bundle.spmk.durationDays,
    pageMetas
  );

  // Part II: SPMK
  doc.addPage();
  renderSPMKContent(doc, project, bundle.spmk, bundle.contractDraft.signedCity, pageMetas);

  // Part III: SPL
  doc.addPage();
  renderSPLContent(doc, project, bundle.spl, bundle.contractDraft.signedCity, pageMetas);

  // Part IV: Addendum & CCO (when present)
  if (bundle.addendums && bundle.addendums.length > 0) {
    bundle.addendums.forEach((add) => {
      doc.addPage();
      renderAddendumContent(doc, project, add, bundle.contractDraft.signedCity, pageMetas);
    });
  }

  applyLegalFooters(doc, pageMetas);
  const fileSlug = safeFileName(project.name || 'Foresyndo_2');
  doc.save(`Bundel_Legal_SPK_SPMK_SPL_${fileSlug}.pdf`);
}

const ACCENT_VIOLET: [number, number, number] = [109, 40, 217];

function renderAddendumContent(
  doc: jsPDF,
  project: ProjectInfo,
  addendum: ContractAddendumItem,
  signedCity: string,
  pageMetas: PageMeta[]
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentW = pageWidth - MARGIN_X * 2;
  const ownerCompany = project.owner || DRAFT_CONTRACT_META.ownerCompany;
  const contractorCompany = project.contractor || DRAFT_CONTRACT_META.contractorCompany;

  const registerCurrentPage = () => {
    const num = doc.getNumberOfPages();
    if (!pageMetas.some((m) => m.pageNumber === num)) {
      pageMetas.push({
        pageNumber: num,
        docRef: addendum.number,
        label: 'Addendum Kontrak / CCO',
      });
    }
  };

  registerCurrentPage();
  let y = drawOfficialLetterhead(
    doc,
    ownerCompany,
    'Addendum Kontrak / CCO',
    addendum.title.toUpperCase(),
    addendum.number,
    addendum.status,
    ACCENT_VIOLET
  );

  const ensureSpace = (needed: number): number => {
    if (y + needed > FOOTER_SAFE_Y) {
      doc.addPage();
      registerCurrentPage();
      drawContinuationHeader(
        doc,
        ownerCompany,
        'ADDENDUM KONTRAK / CCO',
        addendum.number,
        ACCENT_VIOLET
      );
      y = TOP_CONTINUATION_Y;
    }
    return y;
  };

  // Summary Info Table
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'plain',
    styles: {
      fontSize: 7.9,
      cellPadding: { top: 2.1, bottom: 2.1, left: 3, right: 3 },
      textColor: SLATE,
      fillColor: BG_LIGHT,
    },
    columnStyles: {
      0: { cellWidth: 34, fontStyle: 'bold', textColor: NAVY },
      1: { cellWidth: contentW / 2 - 34 },
      2: { cellWidth: 34, fontStyle: 'bold', textColor: NAVY },
      3: { cellWidth: contentW / 2 - 34 },
    },
    body: [
      ['Nama Proyek', `: ${project.name}`, 'Tanggal Addendum', `: ${formatDateID(addendum.date)}`],
      ['Ref. Kontrak', `: ${addendum.contractRef}`, 'Jenis Perubahan', `: ${addendum.type}`],
      ['Kontraktor', `: ${contractorCompany}`, 'Sinkron Proyek', `: ${addendum.appliedToProject ? 'Sudah Disinkronkan' : 'Belum Diterapkan'}`],
    ],
    didDrawPage: () => registerCurrentPage(),
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY || y + 24) + 6;

  // Before / After Impact Cards
  const cardGap = 4;
  const cardW = (contentW - cardGap) / 2;
  const cardH = 22;
  ensureSpace(cardH + 4);

  const deltaLabel =
    addendum.valueDelta >= 0
      ? `+ ${formatIDR(addendum.valueDelta)}`
      : `- ${formatIDR(Math.abs(addendum.valueDelta))}`;
  const timeDeltaLabel =
    addendum.timeDeltaDays === 0
      ? 'Tetap (0 hari)'
      : addendum.timeDeltaDays > 0
      ? `+${addendum.timeDeltaDays} hari kalender`
      : `${addendum.timeDeltaDays} hari kalender`;

  // Financial Impact Box
  doc.setFillColor(...BG_LIGHT);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);
  doc.roundedRect(MARGIN_X, y, cardW, cardH, 1.5, 1.5, 'FD');
  doc.setFillColor(...ACCENT_VIOLET);
  doc.rect(MARGIN_X, y, 1.8, cardH, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(...ACCENT_VIOLET);
  doc.text('DAMPAK NILAI KONTRAK', MARGIN_X + 4.5, y + 5);
  doc.setFontSize(7.4);
  doc.setTextColor(...MUTED);
  doc.text(`Semula: ${formatIDR(addendum.previousContractValue)}`, MARGIN_X + 4.5, y + 9.6);
  doc.setTextColor(...NAVY);
  doc.setFontSize(8.8);
  doc.text(`Menjadi: ${formatIDR(addendum.newContractValue)}`, MARGIN_X + 4.5, y + 14.5);
  doc.setFontSize(7.2);
  doc.setTextColor(...(addendum.valueDelta > 0 ? ACCENT_AMBER : ACCENT_EMERALD));
  doc.text(`Selisih: ${deltaLabel}`, MARGIN_X + 4.5, y + 19.2);

  // Schedule Impact Box
  const sx = MARGIN_X + cardW + cardGap;
  doc.setFillColor(...BG_LIGHT);
  doc.setDrawColor(...BORDER);
  doc.roundedRect(sx, y, cardW, cardH, 1.5, 1.5, 'FD');
  doc.setFillColor(...ACCENT_SKY);
  doc.rect(sx, y, 1.8, cardH, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(...ACCENT_SKY);
  doc.text('DAMPAK WAKTU PELAKSANAAN (EOT)', sx + 4.5, y + 5);
  doc.setFontSize(7.4);
  doc.setTextColor(...MUTED);
  doc.text(`Selesai Semula: ${formatDateID(addendum.previousEndDate)}`, sx + 4.5, y + 9.6);
  doc.setTextColor(...NAVY);
  doc.setFontSize(8.8);
  doc.text(`Selesai Baru: ${formatDateID(addendum.newEndDate)}`, sx + 4.5, y + 14.5);
  doc.setFontSize(7.2);
  doc.setTextColor(...ACCENT_SKY);
  doc.text(`Perubahan Waktu: ${timeDeltaLabel}`, sx + 4.5, y + 19.2);

  y += cardH + 7;

  // Justification / Reason
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  const reasonLines = doc.splitTextToSize(addendum.reason || '-', contentW - 2);
  ensureSpace(reasonLines.length * 4 + 12);
  doc.setFillColor(...ACCENT_VIOLET);
  doc.rect(MARGIN_X, y - 3.2, 1.4, 4.6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...NAVY);
  doc.text('DASAR & ALASAN TEKNIS PERUBAHAN:', MARGIN_X + 3.5, y + 0.3);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE);
  doc.text(reasonLines, MARGIN_X + 1, y);
  y += reasonLines.length * 4 + 6.5;

  // Itemized CCO Table
  if (addendum.items.length > 0) {
    ensureSpace(24);
    doc.setFillColor(...ACCENT_VIOLET);
    doc.rect(MARGIN_X, y - 3.2, 1.4, 4.6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...NAVY);
    doc.text('RINCIAN PEKERJAAN TAMBAH / KURANG (CCO):', MARGIN_X + 3.5, y + 0.3);
    y += 4.5;

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: TOP_CONTINUATION_Y, bottom: 18 },
      theme: 'grid',
      styles: {
        fontSize: 7.4,
        cellPadding: 2.3,
        textColor: SLATE,
        lineColor: BORDER,
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: NAVY,
        textColor: WHITE,
        fontStyle: 'bold',
        halign: 'center',
      },
      alternateRowStyles: {
        fillColor: BG_LIGHT,
      },
      head: [['No', 'Uraian Item Perubahan', 'Jenis', 'Vol', 'Satuan', 'Harga Satuan', 'Subtotal']],
      body: addendum.items.map((it, idx) => {
        const sub = it.volume * it.unitPrice;
        const metaParts: string[] = [];
        if (it.sourceRef) {
          metaParts.push(`Ref: ${it.sourceType === 'WorkItem' ? 'Jadwal' : 'RAB'} ${it.sourceRef}`);
        }
        if (it.originalVolume !== undefined) {
          const finalVol =
            it.finalVolume ??
            Math.max(
              0,
              Number(
                (it.changeKind === 'Tambah'
                  ? it.originalVolume + it.volume
                  : it.originalVolume - it.volume
                ).toFixed(4)
              )
            );
          metaParts.push(`Vol: ${it.originalVolume} -> ${finalVol} ${it.unit}`);
        }
        const descText =
          metaParts.length > 0 ? `${it.description}\n[${metaParts.join(' | ')}]` : it.description;
        return [
          String(idx + 1),
          descText,
          it.changeKind,
          `${it.changeKind === 'Tambah' ? '+' : '-'}${it.volume}`,
          it.unit,
          formatIDR(it.unitPrice),
          `${it.changeKind === 'Tambah' ? '+' : '-'} ${formatIDR(sub)}`,
        ];
      }),
      foot: [
        [
          { content: 'TOTAL DAMPAK NILAI (NETTO)', colSpan: 6, styles: { halign: 'right', fontStyle: 'bold' } },
          { content: deltaLabel, styles: { halign: 'right', fontStyle: 'bold' } },
        ],
      ],
      footStyles: { fillColor: BG_SUBTLE, textColor: NAVY, fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center' },
        1: { cellWidth: 'auto', fontStyle: 'bold', textColor: NAVY },
        2: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
        3: { cellWidth: 13, halign: 'right' },
        4: { cellWidth: 15, halign: 'center' },
        5: { cellWidth: 28, halign: 'right' },
        6: { cellWidth: 32, halign: 'right', fontStyle: 'bold' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 2) {
          const val = String(data.cell.raw || '');
          if (val === 'Tambah') {
            data.cell.styles.textColor = [6, 95, 70];
            data.cell.styles.fillColor = [236, 253, 245];
          } else {
            data.cell.styles.textColor = [185, 28, 28];
            data.cell.styles.fillColor = [254, 242, 242];
          }
        }
      },
      didDrawPage: (data) => {
        registerCurrentPage();
        if (data.pageNumber > 1) {
          drawContinuationHeader(
            doc,
            ownerCompany,
            'ADDENDUM KONTRAK / CCO',
            addendum.number,
            ACCENT_VIOLET
          );
        }
      },
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    y = ((doc as any).lastAutoTable?.finalY || y + 30) + 7;
  }

  // Notes
  if (addendum.notes?.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const noteLines = doc.splitTextToSize(`Catatan: ${addendum.notes}`, contentW - 10);
    const noteH = Math.max(12, noteLines.length * 4 + 6);
    ensureSpace(noteH + 6);
    doc.setFillColor(245, 243, 255);
    doc.setDrawColor(196, 181, 253);
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN_X, y, contentW, noteH, 1.5, 1.5, 'FD');
    doc.setFillColor(...ACCENT_VIOLET);
    doc.rect(MARGIN_X, y, 1.8, noteH, 'F');
    doc.setTextColor(76, 29, 149);
    doc.text(noteLines, MARGIN_X + 5, y + 5.6);
    y += noteH + 8;
  }

  drawSignatureBlock(
    doc,
    y,
    addendum.number,
    'PENGESAHAN ADDENDUM KONTRAK / CCO:',
    `${signedCity}, ${formatDateID(addendum.date)}`,
    [
      { title: 'Pihak Pertama / Owner', roleCode: 'Owner', entry: addendum.ownerSignature },
      { title: 'Pihak Kedua / Kontraktor', roleCode: 'Kontraktor', entry: addendum.contractorSignature },
      { title: 'Diverifikasi / Konsultan MK', roleCode: 'Konsultan MK', entry: addendum.mkSignature },
    ],
    ensureSpace
  );
}

/**
 * Ekspor PDF Resmi: Addendum Kontrak / CCO / Perpanjangan Waktu (EOT)
 */
export function generateAddendumPDF(
  project: ProjectInfo,
  addendum: ContractAddendumItem,
  signedCity = 'Majalengka'
) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageMetas: PageMeta[] = [];
  renderAddendumContent(doc, project, addendum, signedCity, pageMetas);
  applyLegalFooters(doc, pageMetas);

  const fileSlug = safeFileName(addendum.number || addendum.title);
  doc.save(`Addendum_CCO_${fileSlug}.pdf`);
}
