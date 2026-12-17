"use client";

import ExcelJS from "exceljs";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export function formatCurrency(amount: number | string, symbol = "Rs."): string {
  const num = Number(amount || 0);
  return `${symbol} ${num.toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatCnicInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12, 13)}`;
}

export function isValidCnic(raw: string): boolean {
  const digits = raw.replace(/-/g, "").trim();
  if (!/^\d{13}$/.test(digits)) return false;
  if (raw.includes("-")) {
    return /^\d{5}-\d{7}-\d{1}$/.test(raw.trim());
  }
  return true;
}

export interface ExportColumn {
  header: string;
  key: string;
  width?: number;
  align?: "left" | "right" | "center";
  isCurrency?: boolean;
}

export async function exportTableToExcel(params: {
  filename: string;
  organizationName: string;
  title: string;
  subtitle?: string;
  columns: ExportColumn[];
  rows: Record<string, unknown>[];
  summaryRows?: { label: string; value: string }[];
}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Licence Fee Collection Management System";
  wb.created = new Date();

  const ws = wb.addWorksheet("Report");

  // Organization Title
  const colCount = Math.max(1, params.columns.length);
  ws.mergeCells(1, 1, 1, colCount);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = params.organizationName;
  titleCell.font = { size: 14, bold: true, color: { argb: "FF102A56" } };
  titleCell.alignment = { horizontal: "center" };

  ws.mergeCells(2, 1, 2, colCount);
  const reportTitleCell = ws.getCell(2, 1);
  reportTitleCell.value = params.title;
  reportTitleCell.font = { size: 12, bold: true };
  reportTitleCell.alignment = { horizontal: "center" };

  ws.mergeCells(3, 1, 3, colCount);
  const subCell = ws.getCell(3, 1);
  subCell.value = params.subtitle || `Generated: ${new Date().toLocaleString()}`;
  subCell.font = { size: 10, italic: true, color: { argb: "FF475569" } };
  subCell.alignment = { horizontal: "center" };

  const headerRowIdx = 5;
  const headerRow = ws.getRow(headerRowIdx);
  params.columns.forEach((col, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = col.header;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF102A56" },
    };
    cell.alignment = { horizontal: col.align || "left", vertical: "middle" };
    ws.getColumn(i + 1).width = col.width || 18;
  });

  params.rows.forEach((rowObj, idx) => {
    const row = ws.getRow(headerRowIdx + 1 + idx);
    params.columns.forEach((col, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      const val = rowObj[col.key];
      if (col.isCurrency && val !== null && val !== undefined && val !== "") {
        cell.value = Number(val);
        cell.numFmt = "#,##0.00";
      } else {
        cell.value = val === null || val === undefined ? "" : String(val);
      }
      cell.alignment = { horizontal: col.align || "left" };
    });
  });

  if (params.summaryRows && params.summaryRows.length > 0) {
    let sumIdx = headerRowIdx + params.rows.length + 2;
    for (const s of params.summaryRows) {
      const r = ws.getRow(sumIdx++);
      r.getCell(1).value = s.label;
      r.getCell(1).font = { bold: true };
      r.getCell(2).value = s.value;
      r.getCell(2).font = { bold: true };
    }
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = params.filename.endsWith(".xlsx") ? params.filename : `${params.filename}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportTableToPdf(params: {
  filename: string;
  organizationName: string;
  title: string;
  subtitle?: string;
  columns: ExportColumn[];
  rows: Record<string, unknown>[];
  summaryRows?: { label: string; value: string }[];
  orientation?: "portrait" | "landscape";
}) {
  const doc = new jsPDF({
    orientation: params.orientation || "landscape",
    unit: "pt",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFontSize(14);
  doc.setTextColor(16, 42, 86);
  doc.text(params.organizationName, pageWidth / 2, 34, { align: "center" });

  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(params.title, pageWidth / 2, 52, { align: "center" });

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(params.subtitle || `Generated: ${new Date().toLocaleString()}`, pageWidth / 2, 68, {
    align: "center",
  });

  const head = [params.columns.map((c) => c.header)];
  const body = params.rows.map((r) =>
    params.columns.map((c) => {
      const v = r[c.key];
      if (c.isCurrency && v !== null && v !== undefined && v !== "") {
        return formatCurrency(Number(v));
      }
      return v === null || v === undefined ? "" : String(v);
    })
  );

  autoTable(doc, {
    startY: 82,
    head,
    body,
    theme: "grid",
    headStyles: { fillColor: [16, 42, 86], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8, textColor: [15, 23, 42] },
    styles: { cellPadding: 4 },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(100);
      doc.text(
        `Page ${data.pageNumber} of ${pageCount}`,
        pageWidth - 40,
        doc.internal.pageSize.getHeight() - 18,
        { align: "right" }
      );
    },
  });

  if (params.summaryRows && params.summaryRows.length > 0) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 120;
    let y = finalY + 20;
    doc.setFontSize(9.5);
    doc.setTextColor(16, 42, 86);
    for (const s of params.summaryRows) {
      if (y > doc.internal.pageSize.getHeight() - 40) {
        doc.addPage();
        y = 40;
      }
      doc.text(`${s.label}: ${s.value}`, 40, y);
      y += 15;
    }
  }

  doc.save(params.filename.endsWith(".pdf") ? params.filename : `${params.filename}.pdf`);
}

export async function exportDailyGroupedToExcel(params: {
  filename: string;
  organizationName: string;
  date: string;
  groups: {
    categoryName: string;
    categoryTotal: number;
    rows: Record<string, unknown>[];
  }[];
  summary: {
    totalApplicants: number;
    totalTransactions: number;
    totalOnlineCollection: number;
    totalBankCollection: number;
    grandTotalCollection: number;
  };
}) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Daily Collection");

  ws.mergeCells("A1:G1");
  ws.getCell("A1").value = params.organizationName;
  ws.getCell("A1").font = { size: 14, bold: true, color: { argb: "FF102A56" } };
  ws.getCell("A1").alignment = { horizontal: "center" };

  ws.mergeCells("A2:G2");
  ws.getCell("A2").value = `Daily Fee Collection Report - Date: ${params.date}`;
  ws.getCell("A2").font = { size: 11, bold: true };
  ws.getCell("A2").alignment = { horizontal: "center" };

  const widths = [8, 24, 18, 16, 14, 12, 20];
  widths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });

  let rowPtr = 4;
  for (const grp of params.groups) {
    ws.mergeCells(rowPtr, 1, rowPtr, 7);
    const catCell = ws.getCell(rowPtr, 1);
    catCell.value = grp.categoryName;
    catCell.font = { bold: true, size: 11, color: { argb: "FF102A56" } };
    rowPtr++;

    const hdr = ws.getRow(rowPtr++);
    ["Sr. No.", "Applicant Name", "CNIC", "Challan No.", "Fee Amount", "Method", "Entered By"].forEach(
      (h, i) => {
        const c = hdr.getCell(i + 1);
        c.value = h;
        c.font = { bold: true, color: { argb: "FFFFFFFF" } };
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF102A56" } };
      }
    );

    grp.rows.forEach((r, idx) => {
      const dr = ws.getRow(rowPtr++);
      dr.getCell(1).value = idx + 1;
      dr.getCell(2).value = String(r.applicant_name || "");
      dr.getCell(3).value = String(r.cnic || "");
      dr.getCell(4).value = String(r.challan_number || "");
      dr.getCell(5).value = Number(r.fee_amount || 0);
      dr.getCell(5).numFmt = "#,##0.00";
      dr.getCell(6).value = String(r.payment_method || "");
      dr.getCell(7).value = String(r.entered_by_name || "");
    });

    const totRow = ws.getRow(rowPtr++);
    totRow.getCell(4).value = "Category Total:";
    totRow.getCell(4).font = { bold: true };
    totRow.getCell(5).value = grp.categoryTotal;
    totRow.getCell(5).font = { bold: true };
    totRow.getCell(5).numFmt = "#,##0.00";
    rowPtr++;
  }

  const summaryItems = [
    ["Total Applicants", params.summary.totalApplicants],
    ["Total Transactions", params.summary.totalTransactions],
    ["Total Online Collection", formatCurrency(params.summary.totalOnlineCollection)],
    ["Total Bank Collection", formatCurrency(params.summary.totalBankCollection)],
    ["Grand Total Collection", formatCurrency(params.summary.grandTotalCollection)],
  ];
  for (const [k, v] of summaryItems) {
    const r = ws.getRow(rowPtr++);
    r.getCell(1).value = k;
    r.getCell(1).font = { bold: true };
    r.getCell(2).value = v;
    r.getCell(2).font = { bold: true };
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = params.filename.endsWith(".xlsx") ? params.filename : `${params.filename}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportDailyGroupedToPdf(params: {
  filename: string;
  organizationName: string;
  date: string;
  groups: {
    categoryName: string;
    categoryTotal: number;
    rows: Record<string, unknown>[];
  }[];
  summary: {
    totalApplicants: number;
    totalTransactions: number;
    totalOnlineCollection: number;
    totalBankCollection: number;
    grandTotalCollection: number;
  };
}) {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFontSize(14);
  doc.setTextColor(16, 42, 86);
  doc.text(params.organizationName, pageWidth / 2, 34, { align: "center" });
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`Daily Fee Collection Report — ${params.date}`, pageWidth / 2, 52, {
    align: "center",
  });

  let startY = 72;

  for (const grp of params.groups) {
    if (startY > doc.internal.pageSize.getHeight() - 100) {
      doc.addPage();
      startY = 40;
    }
    doc.setFontSize(10.5);
    doc.setTextColor(16, 42, 86);
    doc.text(grp.categoryName, 40, startY);
    startY += 8;

    autoTable(doc, {
      startY,
      head: [["Sr.", "Applicant Name", "CNIC", "Challan No.", "Fee Amount", "Method", "Entered By"]],
      body: grp.rows.map((r, idx) => [
        idx + 1,
        String(r.applicant_name || ""),
        String(r.cnic || ""),
        String(r.challan_number || ""),
        formatCurrency(Number(r.fee_amount || 0)),
        String(r.payment_method || ""),
        String(r.entered_by_name || ""),
      ]),
      foot: [["", "", "", "Category Total", formatCurrency(grp.categoryTotal), "", ""]],
      theme: "grid",
      headStyles: { fillColor: [16, 42, 86], textColor: 255, fontSize: 8 },
      footStyles: { fillColor: [241, 245, 249], textColor: [16, 42, 86], fontStyle: "bold", fontSize: 8.5 },
      bodyStyles: { fontSize: 8 },
      styles: { cellPadding: 4 },
      didDrawPage: (data) => {
        const pageCount = doc.getNumberOfPages();
        doc.setFontSize(8);
        doc.setTextColor(100);
        doc.text(
          `Page ${data.pageNumber} of ${pageCount}`,
          pageWidth - 40,
          doc.internal.pageSize.getHeight() - 18,
          { align: "right" }
        );
      },
    });

    startY =
      ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || startY) +
      22;
  }

  if (startY > doc.internal.pageSize.getHeight() - 110) {
    doc.addPage();
    startY = 40;
  }

  doc.setFontSize(10);
  doc.setTextColor(16, 42, 86);
  const lines = [
    `Total Applicants: ${params.summary.totalApplicants}`,
    `Total Transactions: ${params.summary.totalTransactions}`,
    `Total Online Collection: ${formatCurrency(params.summary.totalOnlineCollection)}`,
    `Total Bank Collection: ${formatCurrency(params.summary.totalBankCollection)}`,
    `Grand Total Collection: ${formatCurrency(params.summary.grandTotalCollection)}`,
  ];
  for (const line of lines) {
    doc.text(line, 40, startY);
    startY += 15;
  }

  doc.save(params.filename.endsWith(".pdf") ? params.filename : `${params.filename}.pdf`);
}
