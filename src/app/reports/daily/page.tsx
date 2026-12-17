"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Calendar, Download, FileText, Printer } from "lucide-react";
import { AppShell, useAppSession } from "@/components/ui/AppShell";
import { useToast } from "@/components/ui/ToastProvider";
import {
  exportDailyGroupedToExcel,
  exportDailyGroupedToPdf,
  formatCurrency,
} from "@/lib/client-export";

interface DailyRow {
  id: number;
  receipt_no: string;
  applicant_name: string;
  cnic: string;
  challan_number: string;
  fee_amount: number;
  payment_method: string;
  entered_by_name: string;
}

interface DailyGroup {
  categoryName: string;
  rows: DailyRow[];
  categoryTotal: number;
  transactionCount: number;
}

interface DailyReportData {
  date: string;
  groups: DailyGroup[];
  summary: {
    totalApplicants: number;
    totalTransactions: number;
    totalOnlineCollection: number;
    totalBankCollection: number;
    grandTotalCollection: number;
  };
}

function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function DailyReportContent() {
  const { settings } = useAppSession();
  const { showToast } = useToast();

  const [date, setDate] = useState(getTodayStr);
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<DailyReportData | null>(null);

  const orgName = settings.organization_name || "DLA  Sheikhupura";

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/reports/daily?date=${encodeURIComponent(date)}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to load daily report.", "error");
        return;
      }
      setReport(json.data);
    } catch {
      showToast("Network error loading daily report.", "error");
    } finally {
      setLoading(false);
    }
  }, [date, showToast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExcelExport = async () => {
    if (!report) return;
    await exportDailyGroupedToExcel({
      filename: `daily-collection-${report.date}.xlsx`,
      organizationName: orgName,
      date: report.date,
      groups: report.groups.map((g) => ({
        categoryName: g.categoryName,
        categoryTotal: g.categoryTotal,
        rows: g.rows as unknown as Record<string, unknown>[],
      })),
      summary: report.summary,
    });
  };

  const handlePdfExport = () => {
    if (!report) return;
    exportDailyGroupedToPdf({
      filename: `daily-collection-${report.date}.pdf`,
      organizationName: orgName,
      date: report.date,
      groups: report.groups.map((g) => ({
        categoryName: g.categoryName,
        categoryTotal: g.categoryTotal,
        rows: g.rows as unknown as Record<string, unknown>[],
      })),
      summary: report.summary,
    });
  };

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Calendar className="w-4 h-4 text-[#102a56]" /> Select Date:
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
          />
          <button
            type="button"
            onClick={loadReport}
            className="px-3.5 py-2 rounded-lg bg-[#102a56] text-white text-xs font-semibold hover:bg-[#1e3a8a]"
          >
            Generate Report
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExcelExport}
            disabled={!report || report.groups.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" /> Export Excel
          </button>
          <button
            type="button"
            onClick={handlePdfExport}
            disabled={!report || report.groups.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-300 bg-red-50 text-red-800 text-xs font-semibold hover:bg-red-100 disabled:opacity-40"
          >
            <FileText className="w-3.5 h-3.5" /> Export PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900"
          >
            <Printer className="w-3.5 h-3.5" /> Print Report
          </button>
        </div>
      </div>

      {/* Printable Report Body */}
      <div className="print-container bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-6">
        <div className="text-center border-b border-slate-200 pb-4">
          <h2 className="text-lg font-bold text-[#102a56]">{orgName}</h2>
          <p className="text-sm font-semibold text-slate-800 mt-0.5">
            Daily Licence Fee Collection Report (Grouped by Licence Category)
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Report Date: <strong>{date}</strong> | Generated: {new Date().toLocaleString()}
          </p>
        </div>

        {loading ? (
          <p className="text-center py-10 text-sm text-slate-400">Loading daily report...</p>
        ) : !report || report.groups.length === 0 ? (
          <p className="text-center py-10 text-sm text-slate-400">
            No active licence fee transactions recorded on {date}.
          </p>
        ) : (
          <div className="space-y-6">
            {report.groups.map((grp) => (
              <div key={grp.categoryName} className="print-break-inside-avoid space-y-2">
                <div className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                  <h3 className="text-sm font-bold text-[#102a56]">{grp.categoryName}</h3>
                  <span className="text-xs font-semibold text-slate-600">
                    {grp.transactionCount} transaction(s)
                  </span>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700 uppercase text-[11px]">
                      <tr>
                        <th className="px-3 py-2 w-14">Sr. No.</th>
                        <th className="px-3 py-2">Applicant Name</th>
                        <th className="px-3 py-2">CNIC</th>
                        <th className="px-3 py-2">Challan No.</th>
                        <th className="px-3 py-2 text-right">Fee Amount</th>
                        <th className="px-3 py-2">Method</th>
                        <th className="px-3 py-2">Entered By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {grp.rows.map((r, idx) => (
                        <tr key={r.id}>
                          <td className="px-3 py-2">{idx + 1}</td>
                          <td className="px-3 py-2 font-medium text-slate-900">
                            {r.applicant_name}
                          </td>
                          <td className="px-3 py-2 font-mono">{r.cnic}</td>
                          <td className="px-3 py-2 font-mono">{r.challan_number}</td>
                          <td className="px-3 py-2 text-right font-semibold">
                            {formatCurrency(r.fee_amount)}
                          </td>
                          <td className="px-3 py-2">{r.payment_method}</td>
                          <td className="px-3 py-2">{r.entered_by_name}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-blue-50/60 border-t border-slate-200">
                      <tr>
                        <td colSpan={4} className="px-3 py-2 text-right font-bold text-[#102a56]">
                          Category Total:
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-[#102a56]">
                          {formatCurrency(grp.categoryTotal)}
                        </td>
                        <td colSpan={2} />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            ))}

            {/* Bottom Summary */}
            <div className="print-break-inside-avoid bg-slate-50 border border-slate-200 rounded-xl p-5 grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs">
              <div>
                <span className="text-slate-500 block">Total Applicants</span>
                <strong className="text-base text-slate-900">{report.summary.totalApplicants}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Total Transactions</span>
                <strong className="text-base text-slate-900">
                  {report.summary.totalTransactions}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">Total Online Collection</span>
                <strong className="text-base text-sky-700">
                  {formatCurrency(report.summary.totalOnlineCollection)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">Total Bank Collection</span>
                <strong className="text-base text-slate-900">
                  {formatCurrency(report.summary.totalBankCollection)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">Grand Total Collection</span>
                <strong className="text-base text-[#102a56]">
                  {formatCurrency(report.summary.grandTotalCollection)}
                </strong>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function DailyReportPage() {
  return (
    <AppShell
      title="Daily Fee Collection Report"
      subtitle="Category-grouped daily collection ledger with print, Excel, and PDF exports"
    >
      <DailyReportContent />
    </AppShell>
  );
}
