import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDateGH, formatGHS } from './utils';
import { DEFAULT_IMAGES } from './constants';
import { Receipt } from '../types';

export interface ExportBranding {
  logoUrl?: string;
  choirName?: string;
  churchName?: string;
}

let currentBranding: ExportBranding = {
  logoUrl: DEFAULT_IMAGES.logo,
  choirName: 'AESDAC CHOIR',
  churchName: 'Ashongman Estate Seventh-day Adventist Church, Ghana',
};

let cachedLogoSource = '';
let cachedLogoPng: string | null = null;

export function setExportBranding(branding: ExportBranding): void {
  const nextLogo = branding.logoUrl || DEFAULT_IMAGES.logo;
  if (nextLogo !== currentBranding.logoUrl) {
    cachedLogoSource = '';
    cachedLogoPng = null;
  }
  currentBranding = {
    logoUrl: nextLogo,
    choirName: branding.choirName?.trim() || 'AESDAC CHOIR',
    churchName:
      branding.churchName?.trim() ||
      'Ashongman Estate Seventh-day Adventist Church, Ghana',
  };
}

async function loadLogoPngDataUrl(src: string): Promise<string | null> {
  if (!src) return null;
  if (src === cachedLogoSource && cachedLogoPng) return cachedLogoPng;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      if (!src.startsWith('data:') && !src.startsWith('/')) {
        el.crossOrigin = 'anonymous';
      }
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Logo image failed to load'));
      el.src = src;
    });

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // White circular backing so any logo reads crisply on the navy header
    const r = size / 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(r, r, r - 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();

    const padding = 14;
    const box = size - padding * 2;
    const scale = Math.min(box / img.naturalWidth, box / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
    ctx.restore();

    const dataUrl = canvas.toDataURL('image/png');
    cachedLogoSource = src;
    cachedLogoPng = dataUrl;
    return dataUrl;
  } catch {
    return null;
  }
}

export function exportToCSV(
  filename: string,
  rows: Record<string, string | number | boolean | undefined>[]
): void {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(','),
    ...rows.map((row) =>
      headers
        .map((h) => `"${String(row[h] ?? '').replace(/"/g, '""')}"`)
        .join(',')
    ),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
}

export function exportToExcel(
  filename: string,
  sheetName: string,
  rows: Record<string, string | number | boolean | undefined>[]
): void {
  if (rows.length === 0) return;
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  workbook.Props = {
    Title: `${currentBranding.choirName} — ${sheetName}`,
    Author: currentBranding.choirName,
    Company: currentBranding.churchName,
    CreatedDate: new Date(),
  };
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${filename}.xlsx`);
}

export async function exportToPDF(
  filename: string,
  title: string,
  subtitle: string,
  columns: string[],
  rows: (string | number)[][]
): Promise<void> {
  const logoData =
    (await loadLogoPngDataUrl(currentBranding.logoUrl || DEFAULT_IMAGES.logo)) ||
    (currentBranding.logoUrl !== DEFAULT_IMAGES.logo
      ? await loadLogoPngDataUrl(DEFAULT_IMAGES.logo)
      : null);

  const doc = new jsPDF({ orientation: columns.length > 6 ? 'landscape' : 'portrait' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const choirName = currentBranding.choirName || 'AESDAC CHOIR';
  const churchName =
    currentBranding.churchName || 'Ashongman Estate SDA Church, Ghana';

  // Navy header band with Burnished Gold bottom accent rule
  doc.setFillColor(18, 43, 86);
  doc.rect(0, 0, pageWidth, 30, 'F');
  doc.setFillColor(180, 132, 46);
  doc.rect(0, 30, pageWidth, 1.2, 'F');

  const textX = logoData ? 38 : 14;
  const maxTextW = pageWidth - textX - 14;
  if (logoData) {
    doc.addImage(logoData, 'PNG', 14, 5, 20, 20);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(choirName, textX, 11.5, { maxWidth: maxTextW });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  doc.text(churchName, textX, 17.5, { maxWidth: maxTextW });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(235, 220, 184);
  doc.text(title, textX, 24.5, { maxWidth: maxTextW });

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${subtitle} · Generated ${formatDateGH(new Date())} (Africa/Accra)`, 14, 38.5);

  autoTable(doc, {
    startY: 43.5,
    head: [columns],
    body: rows,
    margin: { bottom: 16 },
    styles: { fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [18, 43, 86], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didDrawPage: (data) => {
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `${choirName} · ${churchName}`,
        14,
        pageHeight - 8
      );
      doc.text(
        `Page ${data.pageNumber}`,
        pageWidth - 14,
        pageHeight - 8,
        { align: 'right' }
      );
    },
  });

  doc.save(`${filename}.pdf`);
}

export async function exportReceiptPDF(
  receipt: Receipt,
  momoAccountName: string
): Promise<void> {
  const logoData =
    (await loadLogoPngDataUrl(currentBranding.logoUrl || DEFAULT_IMAGES.logo)) ||
    (currentBranding.logoUrl !== DEFAULT_IMAGES.logo
      ? await loadLogoPngDataUrl(DEFAULT_IMAGES.logo)
      : null);

  const doc = new jsPDF({ orientation: 'portrait', format: 'a5' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  const choirName = currentBranding.choirName || 'AESDAC CHOIR';
  const churchName =
    currentBranding.churchName ||
    'Ashongman Estate Seventh-day Adventist Church, Ghana';

  doc.setFillColor(18, 43, 86);
  doc.rect(0, 0, w, 36, 'F');
  doc.setFillColor(180, 132, 46);
  doc.rect(0, 36, w, 1.2, 'F');

  const textX = logoData ? 36 : 12;
  if (logoData) {
    doc.addImage(logoData, 'PNG', 11, 7.5, 21, 21);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(choirName, textX, 14.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(churchName, textX, 21.5, { maxWidth: w - textX - 10 });
  doc.setTextColor(235, 220, 184);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('OFFICIAL DIGITAL PAYMENT RECEIPT', textX, 30.5);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  const fields: [string, string][] = [
    ['Receipt Number', receipt.receiptNumber],
    ['Date Issued', formatDateGH(receipt.issuedDate)],
    ['Member Name', receipt.memberName || '—'],
    ['Membership ID', receipt.membershipId],
    ['Payment Purpose', receipt.purpose || '—'],
    ['Amount Verified', formatGHS(receipt.amount)],
    ['Transaction Ref', receipt.transactionRef || '—'],
    ['Received Account', momoAccountName],
    ['Verified By', receipt.issuedBy || 'Choir Treasurer'],
  ];

  let y = 50;
  fields.forEach(([label, value]) => {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(label, 12, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(value, w - 12, y, { align: 'right' });
    doc.setDrawColor(226, 232, 240);
    doc.line(12, y + 3, w - 12, y + 3);
    y += 12;
  });

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'This receipt confirms verified receipt of funds by the Choir Treasury.',
    w / 2,
    Math.min(y + 10, h - 10),
    { align: 'center' }
  );
  doc.save(`${receipt.receiptNumber}.pdf`);
}
