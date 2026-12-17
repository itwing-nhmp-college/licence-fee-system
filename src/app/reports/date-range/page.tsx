"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowUpDown, Download, FileText, Printer, Search } from "lucide-react";
import { AppShell, useAppSession } from "@/components/ui/AppShell";
import { useToast } from "@/components/ui/ToastProvider";
import {
  exportTableToExcel,
  exportTableToPdf,
  formatCurrency,
  type ExportColumn,
} from "@/lib/client-export";

interface ReportRow {
  id: number;
  receipt_no: string;
  transaction_date: string;
  applicant_name: string;
  cnic: string;
  category_name_snapshot: string;
  challan_number: string;
  fee_amount: number;
  payment_method: string;
  entered_by_name: string;
}

interface DateRangeData {
  items: ReportRow[];
  summary: {
    totalCollection: number;
    totalTransactions: number;
    totalApplicants: number;
    onlineCollection: number;
    bankCollection: number;
    categoryWiseCollection: { category_name: string; tx_count: number; total_amount: number }[];
  };
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

function getMonthRange() {
  const now = new Date();
  const to = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
  const from = `${to.slice(0, 8)}01`;
  return { from, to };
}

function DateRangeReportContent() {
  const { settings } = useAppSession();
  const { showToast } = useToast();
  const orgName = settings.organization_name || "DLA  Sheikhupura";

  const defaults = getMonthRange();
  const [fromDate, setFromDate] = useState(defaults.from);
  const [toDate, setToDate] = useState(defaults.to);
  const [categoryId, setCategoryId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [enteredBy, setEnteredBy] = useState("");
  const [challanNumber, setChallanNumber] = useState("");
  const [cnic, setCnic] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("transaction_date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const [categories, setCategories] = useState<{ id: number; category_name: string }[]>([]);
  const [operators, setOperators] = useState<{ id: number; full_name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<DateRangeData | null>(null);

  useEffect(() => {
    fetch("/api/categories", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => j.success && setCategories(j.data))
      .catch(() => {});
    fetch("/api/users?pageSize=100", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => j.success && setOperators(j.data.items))
      .catch(() => {});
  }, []);

  const buildQuery = useCallback(
    (exportAll = false) => {
      const qs = new URLSearchParams({
        fromDate,
        toDate,
        sortBy,
        sortDir,
        page: String(page),
        pageSize: "25",
      });
      if (categoryId) qs.set("categoryId", categoryId);
      if (paymentMethod) qs.set("paymentMethod", paymentMethod);
      if (enteredBy) qs.set("enteredBy", enteredBy);
      if (challanNumber.trim()) qs.set("challanNumber", challanNumber.trim());
      if (cnic.trim()) qs.set("cnic", cnic.trim());
      if (search.trim()) qs.set("search", search.trim());
      if (exportAll) qs.set("exportAll", "true");
      return qs.toString();
    },
    [fromDate, toDate, categoryId, paymentMethod, enteredBy, challanNumber, cnic, search, sortBy, sortDir, page]
  );

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/reports/date-range?${buildQuery(false)}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to load report.", "error");
        return;
      }
      setData(json.data);
    } catch {
      showToast("Network error loading date-range report.", "error");
    } finally {
      setLoading(false);
    }
  }, [buildQuery, showToast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const toggleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir("asc");
    }
    setPage(1);
  };

  const columns: ExportColumn[] = [
    { header: "Sr. No.", key: "sr_no", width: 8, align: "center" },
    { header: "Date", key: "transaction_date", width: 20 },
    { header: "Applicant Name", key: "applicant_name", width: 24 },
    { header: "CNIC", key: "cnic", width: 18 },
    { header: "Licence Category", key: "category_name_snapshot", width: 24 },
    { header: "Challan No.", key: "challan_number", width: 16 },
    { header: "Fee Amount", key: "fee_amount", width: 14, align: "right", isCurrency: true },
    { header: "Payment Method", key: "payment_method", width: 14 },
    { header: "Entered By", key: "entered_by_name", width: 20 },
  ];

  const handleExport = async (kind: "excel" | "pdf") => {
    const res = await fetch(`/api/reports/date-range?${buildQuery(true)}`, { cache: "no-store" });
    const json = await res.json();
    if (!json.success) {
      showToast("Failed to fetch export rows.", "error");
      return;
    }
    const payload: DateRangeData = json.data;
    const rows = payload.items.map((r, i) => ({ ...r, sr_no: i + 1 }));
    const summaryRows = [
      { label: "Total Applicants", value: String(payload.summary.totalApplicants) },
      { label: "Total Transactions", value: String(payload.summary.totalTransactions) },
      { label: "Online Collection", value: formatCurrency(payload.summary.onlineCollection) },
      { label: "Bank Collection", value: formatCurrency(payload.summary.bankCollection) },
      { label: "Total Collection", value: formatCurrency(payload.summary.totalCollection) },
    ];

    if (kind === "excel") {
      await exportTableToExcel({
        filename: `date-range-report-${fromDate}-to-${toDate}.xlsx`,
        organizationName: orgName,
        title: "Date-to-Date Licence Fee Collection Report",
        subtitle: `Period: ${fromDate} to ${toDate}`,
        columns,
        rows,
        summaryRows,
      });
    } else {
      exportTableToPdf({
        filename: `date-range-report-${fromDate}-to-${toDate}.pdf`,
        organizationName: orgName,
        title: "Date-to-Date Licence Fee Collection Report",
        subtitle: `Period: ${fromDate} to ${toDate}`,
        columns,
        rows,
        summaryRows,
        orientation: "landscape",
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Licence Category
            </label>
            <select
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.category_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Payment Method
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => {
                setPaymentMethod(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="">All Methods</option>
              <option value="Online">Online</option>
              <option value="Bank">Bank</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Data Entry Operator
            </label>
            <select
              value={enteredBy}
              onChange={(e) => {
                setEnteredBy(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="">All Users</option>
              {operators.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Challan Number
            </label>
            <input
              type="text"
              value={challanNumber}
              onChange={(e) => {
                setChallanNumber(e.target.value);
                setPage(1);
              }}
              placeholder="Challan..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">CNIC</label>
            <input
              type="text"
              value={cnic}
              onChange={(e) => {
                setCnic(e.target.value);
                setPage(1);
              }}
              placeholder="12345-1234567-1"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Quick Search
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search any field..."
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => handleExport("excel")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" /> Excel Export
          </button>
          <button
            type="button"
            onClick={() => handleExport("pdf")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 bg-red-50 text-red-800 text-xs font-semibold"
          >
            <FileText className="w-3.5 h-3.5" /> PDF Export
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold"
          >
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
        </div>
      </div>

      {/* Report Content */}
      <div className="print-container bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-5">
        <div className="text-center border-b border-slate-200 pb-3">
          <h2 className="text-base font-bold text-[#102a56]">{orgName}</h2>
          <p className="text-sm font-semibold text-slate-800">
            Date-to-Date Licence Fee Collection Report
          </p>
          <p className="text-xs text-slate-500">
            Period: {fromDate} to {toDate}
          </p>
        </div>

        {/* Summary Cards */}
        {data && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Total Collection</span>
              <strong className="text-sm text-[#102a56]">
                {formatCurrency(data.summary.totalCollection)}
              </strong>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Total Transactions</span>
              <strong className="text-sm text-slate-900">{data.summary.totalTransactions}</strong>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Total Applicants</span>
              <strong className="text-sm text-slate-900">{data.summary.totalApplicants}</strong>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Online Collection</span>
              <strong className="text-sm text-sky-700">
                {formatCurrency(data.summary.onlineCollection)}
              </strong>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Bank Collection</span>
              <strong className="text-sm text-slate-900">
                {formatCurrency(data.summary.bankCollection)}
              </strong>
            </div>
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-700 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-3 py-2.5">Sr. No.</th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort("transaction_date")}
                    className="inline-flex items-center gap-1 font-bold"
                  >
                    Date <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort("applicant_name")}
                    className="inline-flex items-center gap-1 font-bold"
                  >
                    Applicant Name <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5">CNIC</th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort("category_name_snapshot")}
                    className="inline-flex items-center gap-1 font-bold"
                  >
                    Licence Category <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5">Challan No.</th>
                <th className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("fee_amount")}
                    className="inline-flex items-center gap-1 font-bold"
                  >
                    Fee Amount <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5">Method</th>
                <th className="px-3 py-2.5">Entered By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    Loading report...
                  </td>
                </tr>
              ) : !data || data.items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    No active records found for the selected filters.
                  </td>
                </tr>
              ) : (
                data.items.map((r, idx) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2">
                      {(data.pagination.page - 1) * data.pagination.pageSize + idx + 1}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">{r.transaction_date}</td>
                    <td className="px-3 py-2 font-medium text-slate-900">{r.applicant_name}</td>
                    <td className="px-3 py-2 font-mono">{r.cnic}</td>
                    <td className="px-3 py-2">{r.category_name_snapshot}</td>
                    <td className="px-3 py-2 font-mono">{r.challan_number}</td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {formatCurrency(r.fee_amount)}
                    </td>
                    <td className="px-3 py-2">{r.payment_method}</td>
                    <td className="px-3 py-2">{r.entered_by_name}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Category-wise Summary */}
        {data && data.summary.categoryWiseCollection.length > 0 && (
          <div className="print-break-inside-avoid pt-2">
            <h3 className="text-xs font-bold uppercase text-slate-700 mb-2">
              Category-wise Collection Summary
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              {data.summary.categoryWiseCollection.map((c) => (
                <div
                  key={c.category_name}
                  className="p-3 rounded-lg border border-slate-200 flex items-center justify-between"
                >
                  <div>
                    <div className="font-semibold text-slate-800">{c.category_name}</div>
                    <div className="text-[11px] text-slate-500">{c.tx_count} transactions</div>
                  </div>
                  <div className="font-bold text-[#102a56]">{formatCurrency(c.total_amount)}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pagination */}
        {data && data.pagination.totalPages > 1 && (
          <div className="no-print flex items-center justify-between text-xs pt-2">
            <span className="text-slate-500">
              Page {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.total}{" "}
              total rows)
            </span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function DateRangeReportPage() {
  return (
    <AppShell
      title="Date-to-Date Collection Report"
      subtitle="Multi-filter transaction ledger with sorting, pagination, and exports"
    >
      <DateRangeReportContent />
    </AppShell>
  );
}
