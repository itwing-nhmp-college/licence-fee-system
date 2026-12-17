"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, FileText, Printer, Search } from "lucide-react";
import { AppShell, useAppSession } from "@/components/ui/AppShell";
import { useToast } from "@/components/ui/ToastProvider";
import {
  exportTableToExcel,
  exportTableToPdf,
  formatCurrency,
  type ExportColumn,
} from "@/lib/client-export";

interface ReportConfig {
  title: string;
  subtitle: string;
  columns: ExportColumn[];
  searchPlaceholder?: string;
}

const REPORT_CONFIGS: Record<string, ReportConfig> = {
  "category-wise": {
    title: "Category-wise Collection Report",
    subtitle: "Fee collections grouped by licence category",
    columns: [
      { header: "Licence Category", key: "category_name", width: 28 },
      { header: "Transactions", key: "transaction_count", width: 14, align: "right" },
      { header: "Applicants", key: "applicant_count", width: 14, align: "right" },
      { header: "Online Amount", key: "online_amount", width: 16, align: "right", isCurrency: true },
      { header: "Bank Amount", key: "bank_amount", width: 16, align: "right", isCurrency: true },
      { header: "Total Amount", key: "total_amount", width: 18, align: "right", isCurrency: true },
    ],
  },
  "payment-method": {
    title: "Payment Method Report",
    subtitle: "Online vs Bank fee collection breakdown by date",
    columns: [
      { header: "Date", key: "tx_date", width: 16 },
      { header: "Payment Method", key: "payment_method", width: 16 },
      { header: "Transactions", key: "transaction_count", width: 14, align: "right" },
      { header: "Applicants", key: "applicant_count", width: 14, align: "right" },
      { header: "Total Amount", key: "total_amount", width: 18, align: "right", isCurrency: true },
    ],
  },
  "user-wise": {
    title: "User-wise Collection Report",
    subtitle: "Recorded challan totals grouped by operator/user",
    columns: [
      { header: "User Name", key: "user_name", width: 24 },
      { header: "Username", key: "username", width: 16 },
      { header: "Role", key: "role_name", width: 18 },
      { header: "Transactions", key: "transaction_count", width: 13, align: "right" },
      { header: "Online", key: "online_amount", width: 15, align: "right", isCurrency: true },
      { header: "Bank", key: "bank_amount", width: 15, align: "right", isCurrency: true },
      { header: "Total Recorded", key: "total_amount", width: 17, align: "right", isCurrency: true },
    ],
  },
  "daily-summary": {
    title: "Daily Summary Report",
    subtitle: "Day-by-day collection totals across selected period",
    columns: [
      { header: "Date", key: "summary_date", width: 16 },
      { header: "Transactions", key: "transaction_count", width: 14, align: "right" },
      { header: "Applicants", key: "applicant_count", width: 14, align: "right" },
      { header: "Online", key: "online_amount", width: 16, align: "right", isCurrency: true },
      { header: "Bank", key: "bank_amount", width: 16, align: "right", isCurrency: true },
      { header: "Grand Total", key: "total_amount", width: 18, align: "right", isCurrency: true },
    ],
  },
  "monthly-summary": {
    title: "Monthly Summary Report",
    subtitle: "Month-by-month collection totals",
    columns: [
      { header: "Month", key: "month_label", width: 18 },
      { header: "Transactions", key: "transaction_count", width: 14, align: "right" },
      { header: "Applicants", key: "applicant_count", width: 14, align: "right" },
      { header: "Online", key: "online_amount", width: 16, align: "right", isCurrency: true },
      { header: "Bank", key: "bank_amount", width: 16, align: "right", isCurrency: true },
      { header: "Total Amount", key: "total_amount", width: 18, align: "right", isCurrency: true },
    ],
  },
  "yearly-summary": {
    title: "Yearly Summary Report",
    subtitle: "Annual collection totals",
    columns: [
      { header: "Year", key: "year_num", width: 12 },
      { header: "Transactions", key: "transaction_count", width: 15, align: "right" },
      { header: "Applicants", key: "applicant_count", width: 15, align: "right" },
      { header: "Online", key: "online_amount", width: 18, align: "right", isCurrency: true },
      { header: "Bank", key: "bank_amount", width: 18, align: "right", isCurrency: true },
      { header: "Total Amount", key: "total_amount", width: 20, align: "right", isCurrency: true },
    ],
  },
  "applicant-history": {
    title: "Applicant History Report",
    subtitle: "Search by CNIC or applicant name to inspect all historical fee entries",
    searchPlaceholder: "Enter CNIC (12345-1234567-1) or Applicant Name...",
    columns: [
      { header: "Receipt No.", key: "receipt_no", width: 18 },
      { header: "Date", key: "transaction_date", width: 18 },
      { header: "Applicant Name", key: "applicant_name", width: 22 },
      { header: "CNIC", key: "cnic", width: 17 },
      { header: "Category", key: "category_name_snapshot", width: 22 },
      { header: "Challan No.", key: "challan_number", width: 14 },
      { header: "Method", key: "payment_method", width: 10 },
      { header: "Fee", key: "fee_amount", width: 14, align: "right", isCurrency: true },
      { header: "Status", key: "status", width: 10 },
    ],
  },
  "challan-search": {
    title: "Challan Search Report",
    subtitle: "Search transactions by Challan Number or Receipt Number",
    searchPlaceholder: "Enter Challan No. or Receipt No...",
    columns: [
      { header: "Challan No.", key: "challan_number", width: 16 },
      { header: "Receipt No.", key: "receipt_no", width: 18 },
      { header: "Date", key: "transaction_date", width: 18 },
      { header: "Applicant", key: "applicant_name", width: 22 },
      { header: "CNIC", key: "cnic", width: 17 },
      { header: "Category", key: "category_name_snapshot", width: 20 },
      { header: "Fee", key: "fee_amount", width: 13, align: "right", isCurrency: true },
      { header: "Method", key: "payment_method", width: 10 },
      { header: "Status", key: "status", width: 10 },
    ],
  },
  "date-wise": {
    title: "Date-wise Transaction Report",
    subtitle: "Complete transaction register across date range",
    columns: [
      { header: "Date", key: "transaction_date", width: 18 },
      { header: "Receipt", key: "receipt_no", width: 17 },
      { header: "Applicant", key: "applicant_name", width: 22 },
      { header: "CNIC", key: "cnic", width: 17 },
      { header: "Category", key: "category_name_snapshot", width: 20 },
      { header: "Challan", key: "challan_number", width: 14 },
      { header: "Fee", key: "fee_amount", width: 13, align: "right", isCurrency: true },
      { header: "Method", key: "payment_method", width: 10 },
      { header: "Status", key: "status", width: 10 },
    ],
  },
  cancelled: {
    title: "Cancelled / Void Transaction Report",
    subtitle: "Voided financial entries excluded from totals with cancellation reasons",
    columns: [
      { header: "Receipt", key: "receipt_no", width: 16 },
      { header: "Applicant", key: "applicant_name", width: 20 },
      { header: "CNIC", key: "cnic", width: 17 },
      { header: "Category", key: "category_name_snapshot", width: 18 },
      { header: "Challan", key: "challan_number", width: 14 },
      { header: "Voided Amount", key: "fee_amount", width: 14, align: "right", isCurrency: true },
      { header: "Cancelled By", key: "cancelled_by_name", width: 18 },
      { header: "Cancelled At", key: "cancelled_at", width: 18 },
      { header: "Reason", key: "cancellation_reason", width: 26 },
    ],
  },
  "category-count": {
    title: "Category-wise Transaction Count Report",
    subtitle: "Active vs Void transaction counts per licence category",
    columns: [
      { header: "Licence Category", key: "category_name", width: 28 },
      { header: "Active Count", key: "active_count", width: 14, align: "right" },
      { header: "Void Count", key: "void_count", width: 14, align: "right" },
      { header: "Total Count", key: "total_count", width: 14, align: "right" },
      { header: "Active Collection", key: "active_amount", width: 18, align: "right", isCurrency: true },
    ],
  },
  "audit-trail": {
    title: "Audit Trail Report",
    subtitle: "Complete history of transaction creations, edits, and cancellations",
    columns: [
      { header: "Timestamp", key: "created_at", width: 18 },
      { header: "Action", key: "action", width: 10 },
      { header: "Receipt", key: "receipt_no", width: 17 },
      { header: "Challan", key: "challan_number", width: 14 },
      { header: "Applicant", key: "applicant_name", width: 20 },
      { header: "Performed By", key: "performed_by_name", width: 18 },
      { header: "Audit Reason", key: "reason", width: 28 },
    ],
  },
};

function getMonthRange() {
  const now = new Date();
  const to = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
  return { from: `${to.slice(0, 8)}01`, to };
}

function AdditionalReportInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { settings } = useAppSession();
  const { showToast } = useToast();

  const type = searchParams.get("type") || "category-wise";
  const cfg = REPORT_CONFIGS[type] || REPORT_CONFIGS["category-wise"];
  const orgName = settings.organization_name || "DLA  Sheikhupura";

  const defaults = getMonthRange();
  const [fromDate, setFromDate] = useState(defaults.from);
  const [toDate, setToDate] = useState(defaults.to);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ type, fromDate, toDate });
      if (search.trim()) qs.set("search", search.trim());
      const res = await fetch(`/api/reports/additional?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to load report.", "error");
        setRows([]);
        return;
      }
      setRows(json.data.rows || []);
    } catch {
      showToast("Network error loading report.", "error");
    } finally {
      setLoading(false);
    }
  }, [type, fromDate, toDate, search, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleExport = async (kind: "excel" | "pdf") => {
    if (kind === "excel") {
      await exportTableToExcel({
        filename: `${type}-report-${fromDate}-to-${toDate}.xlsx`,
        organizationName: orgName,
        title: cfg.title,
        subtitle: `Period: ${fromDate} to ${toDate}`,
        columns: cfg.columns,
        rows,
      });
    } else {
      exportTableToPdf({
        filename: `${type}-report-${fromDate}-to-${toDate}.pdf`,
        organizationName: orgName,
        title: cfg.title,
        subtitle: `Period: ${fromDate} to ${toDate}`,
        columns: cfg.columns,
        rows,
        orientation: "landscape",
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Report Type
              </label>
              <select
                value={type}
                onChange={(e) => router.push(`/reports/additional?type=${e.target.value}`)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white font-semibold"
              >
                {Object.entries(REPORT_CONFIGS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                From Date
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">To Date</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Search</label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={cfg.searchPlaceholder || "Filter results..."}
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleExport("excel")}
              disabled={rows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" /> Excel
            </button>
            <button
              type="button"
              onClick={() => handleExport("pdf")}
              disabled={rows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-300 bg-red-50 text-red-800 text-xs font-semibold disabled:opacity-40"
            >
              <FileText className="w-3.5 h-3.5" /> PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-white text-xs font-semibold"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        </div>
      </div>

      {/* Printable Report */}
      <div className="print-container bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-4">
        <div className="text-center border-b border-slate-200 pb-3">
          <h2 className="text-base font-bold text-[#102a56]">{orgName}</h2>
          <p className="text-sm font-semibold text-slate-800">{cfg.title}</p>
          <p className="text-xs text-slate-500">
            {cfg.subtitle} | Period: {fromDate} to {toDate}
          </p>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-700 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-3 py-2.5 w-12">Sr.</th>
                {cfg.columns.map((c) => (
                  <th
                    key={c.key}
                    className={`px-3 py-2.5 ${c.align === "right" ? "text-right" : ""}`}
                  >
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={cfg.columns.length + 1} className="px-4 py-8 text-center text-slate-400">
                    Loading report data...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={cfg.columns.length + 1} className="px-4 py-8 text-center text-slate-400">
                    No records found for this report.
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 text-slate-500">{idx + 1}</td>
                    {cfg.columns.map((c) => {
                      const val = r[c.key];
                      return (
                        <td
                          key={c.key}
                          className={`px-3 py-2 ${c.align === "right" ? "text-right font-semibold" : ""}`}
                        >
                          {c.isCurrency
                            ? formatCurrency(Number(val || 0))
                            : val === null || val === undefined
                              ? "—"
                              : String(val)}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function AdditionalReportPage() {
  return (
    <AppShell
      title="Analytical & Audit Reports"
      subtitle="Detailed category, payment method, applicant history, challan, and audit reports"
    >
      <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading report...</div>}>
        <AdditionalReportInner />
      </Suspense>
    </AppShell>
  );
}
