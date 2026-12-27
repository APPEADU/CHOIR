import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDateGH, formatGHS } from './utils';
import { Receipt } from '../types';

export function exportToCSV(filename: string, rows: Record<string, string | number | boolean | undefined>[]): void {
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
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${filename}.xlsx`);
}

export function exportToPDF(
  filename: string,
  title: string,
  subtitle: string,
  columns: string[],
  rows: (string | number)[][]
): void {
  const doc = new jsPDF({ orientation: columns.length > 6 ? 'landscape' : 'portrait' });
  doc.setFillColor(18, 43, 86);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text('AESDAC CHOIR — Ashongman Estate SDA Church', 14, 11);
  doc.setFontSize(10);
  doc.text(title, 14, 19);

  doc.setTextColor(71, 85, 105);
  doc.setFontSize(9);
  doc.text(`${subtitle} · Generated ${formatDateGH(new Date())} (Africa/Accra)`, 14, 33);

  autoTable(doc, {
    startY: 38,
    head: [columns],
    body: rows,
    styles: { fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [18, 43, 86], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(`${filename}.pdf`);
}

export function exportReceiptPDF(receipt: Receipt, momoAccountName: string): void {
  const doc = new jsPDF({ orientation: 'portrait', format: 'a5' });
  const w = doc.internal.pageSize.getWidth();

  doc.setFillColor(18, 43, 86);
  doc.rect(0, 0, w, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.text('AESDAC CHOIR', 12, 14);
  doc.setFontSize(8.5);
  doc.text('Ashongman Estate Seventh-day Adventist Church, Ghana', 12, 21);
  doc.setTextColor(200, 155, 70);
  doc.setFontSize(9);
  doc.text('OFFICIAL DIGITAL PAYMENT RECEIPT', 12, 29);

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

  let y = 48;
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
  doc.text('This receipt confirms verified receipt of funds by the Choir Treasury.', w / 2, y + 10, {
    align: 'center',
  });
  doc.save(`${receipt.receiptNumber}.pdf`);
}
