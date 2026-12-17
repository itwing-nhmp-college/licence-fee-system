"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, FileText, Info, Printer } from "lucide-react";
import { AppShell, useAppSession } from "@/components/ui/AppShell";
import { useToast } from "@/components/ui/ToastProvider";
import {
  exportTableToExcel,
  exportTableToPdf,
  formatCurrency,
  type ExportColumn,
} from "@/lib/client-export";

interface UserPerfRow {
  user_id: number;
  user_name: string;
  username: string;
  role_name: string;
  status: string;
  total_applicants_entered: number;
  total_fee_transactions: number;
  learner_licence_entries: number;
  renewal_licence_entries: number;
  other_category_entries: number;
  total_fee_collected: number;
  online_collection: number;
  bank_collection: number;
  last_entry_date: string | null;
}

interface ActivitySummaryRow {
  user_id: number;
  user_name: string;
  username: string;
  last_login_at: string | null;
  last_logout_at: string | null;
  total_entries: number;
  updated_records: number;
  voided_records: number;
  last_activity_at: string | null;
}

interface LoginSessionRow {
  id: number;
  user_name: string;
  username_attempted: string;
  status: string;
  failure_reason: string | null;
  ip_address: string | null;
  login_at: string;
  logout_at: string | null;
}

function getDefaultDates() {
  const now = new Date();
  const to = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
  return { from: `${to.slice(0, 8)}01`, to };
}

function UserPerformanceContent() {
  const { settings } = useAppSession();
  const { showToast } = useToast();
  const orgName = settings.organization_name || "DLA  Sheikhupura";

  const defaults = getDefaultDates();
  const [fromDate, setFromDate] = useState(defaults.from);
  const [toDate, setToDate] = useState(defaults.to);
  const [userId, setUserId] = useState("");
  const [categoryId, setCategoryId] = useState("");

  const [users, setUsers] = useState<{ id: number; full_name: string }[]>([]);
  const [categories, setCategories] = useState<{ id: number; category_name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    performance: UserPerfRow[];
    activitySummary: ActivitySummaryRow[];
    loginSessions: LoginSessionRow[];
  } | null>(null);

  useEffect(() => {
    fetch("/api/users?pageSize=100", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => j.success && setUsers(j.data.items))
      .catch(() => {});
    fetch("/api/categories", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => j.success && setCategories(j.data))
      .catch(() => {});
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ fromDate, toDate });
      if (userId) qs.set("userId", userId);
      if (categoryId) qs.set("categoryId", categoryId);
      const res = await fetch(`/api/reports/user-performance?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to load user performance report.", "error");
        return;
      }
      setData(json.data);
    } catch {
      showToast("Network error loading user performance report.", "error");
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, userId, categoryId, showToast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const exportCols: ExportColumn[] = [
    { header: "Sr.", key: "sr_no", width: 6, align: "center" },
    { header: "User Name", key: "user_name", width: 22 },
    { header: "Applicants Entered", key: "total_applicants_entered", width: 14, align: "right" },
    { header: "Fee Transactions", key: "total_fee_transactions", width: 14, align: "right" },
    { header: "Learner Entries", key: "learner_licence_entries", width: 13, align: "right" },
    { header: "Renewal Entries", key: "renewal_licence_entries", width: 13, align: "right" },
    { header: "Other Entries", key: "other_category_entries", width: 12, align: "right" },
    { header: "Online (Recorded)", key: "online_collection", width: 15, align: "right", isCurrency: true },
    { header: "Bank (Recorded)", key: "bank_collection", width: 15, align: "right", isCurrency: true },
    { header: "Total Recorded", key: "total_fee_collected", width: 16, align: "right", isCurrency: true },
    { header: "Last Entry Date", key: "last_entry_date", width: 18 },
  ];

  const handleExport = async (kind: "excel" | "pdf") => {
    if (!data) return;
    const rows = data.performance.map((r, i) => ({
      ...r,
      sr_no: i + 1,
      last_entry_date: r.last_entry_date || "—",
    }));

    if (kind === "excel") {
      await exportTableToExcel({
        filename: `user-performance-${fromDate}-to-${toDate}.xlsx`,
        organizationName: orgName,
        title: "User Activity & Data Entry Performance Report",
        subtitle: `Period: ${fromDate} to ${toDate} | Recorded challan figures only`,
        columns: exportCols,
        rows,
      });
    } else {
      exportTableToPdf({
        filename: `user-performance-${fromDate}-to-${toDate}.pdf`,
        organizationName: orgName,
        title: "User Activity & Data Entry Performance Report",
        subtitle: `Period: ${fromDate} to ${toDate} | Recorded challan figures only`,
        columns: exportCols,
        rows,
        orientation: "landscape",
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-end justify-between gap-3 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">From Date</label>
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
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Specific User
            </label>
            <select
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="">All Users</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Licence Category
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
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
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleExport("excel")}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" /> Excel
          </button>
          <button
            type="button"
            onClick={() => handleExport("pdf")}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-300 bg-red-50 text-red-800 text-xs font-semibold"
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

      {/* Verification Disclaimer */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <p>
          <strong>Audit & Reconciliation Note:</strong> Totals shown in this report reflect{" "}
          <strong>recorded challan transactions</strong> entered by operators into the system, which
          are distinct from independently reconciled bank or treasury settlement receipts.
        </p>
      </div>

      {/* Main Performance Table */}
      <div className="print-container bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-6">
        <div className="text-center border-b border-slate-200 pb-3">
          <h2 className="text-base font-bold text-[#102a56]">{orgName}</h2>
          <p className="text-sm font-semibold text-slate-800">
            User Data Entry Performance & Activity Report
          </p>
          <p className="text-xs text-slate-500">
            Period: {fromDate} to {toDate}
          </p>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-700 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-3 py-2.5">Sr.</th>
                <th className="px-3 py-2.5">User Name</th>
                <th className="px-3 py-2.5 text-right">Applicants</th>
                <th className="px-3 py-2.5 text-right">Transactions</th>
                <th className="px-3 py-2.5 text-right">Learner</th>
                <th className="px-3 py-2.5 text-right">Renewal</th>
                <th className="px-3 py-2.5 text-right">Other</th>
                <th className="px-3 py-2.5 text-right">Online Challans</th>
                <th className="px-3 py-2.5 text-right">Bank Challans</th>
                <th className="px-3 py-2.5 text-right">Recorded Total</th>
                <th className="px-3 py-2.5">Last Entry Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={11} className="px-4 py-8 text-center text-slate-400">
                    Loading performance metrics...
                  </td>
                </tr>
              ) : !data || data.performance.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-8 text-center text-slate-400">
                    No user performance records found.
                  </td>
                </tr>
              ) : (
                data.performance.map((row, idx) => (
                  <tr key={row.user_id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2">{idx + 1}</td>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-slate-900">{row.user_name}</div>
                      <div className="text-[10px] text-slate-500">
                        @{row.username} · {row.role_name}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right font-mono">{row.total_applicants_entered}</td>
                    <td className="px-3 py-2 text-right font-mono font-bold">
                      {row.total_fee_transactions}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">{row.learner_licence_entries}</td>
                    <td className="px-3 py-2 text-right font-mono">{row.renewal_licence_entries}</td>
                    <td className="px-3 py-2 text-right font-mono">{row.other_category_entries}</td>
                    <td className="px-3 py-2 text-right text-sky-700">
                      {formatCurrency(row.online_collection)}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-800">
                      {formatCurrency(row.bank_collection)}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-[#102a56]">
                      {formatCurrency(row.total_fee_collected)}
                    </td>
                    <td className="px-3 py-2 text-slate-500">{row.last_entry_date || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* User Activity Summary */}
        {data && (
          <div className="print-break-inside-avoid space-y-2">
            <h3 className="text-xs font-bold uppercase text-slate-700">
              User Activity Summary (Logins, Edits & Voids)
            </h3>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-700 uppercase text-[11px] border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2">User</th>
                    <th className="px-3 py-2">Last Login</th>
                    <th className="px-3 py-2">Last Logout</th>
                    <th className="px-3 py-2 text-right">Total Entries</th>
                    <th className="px-3 py-2 text-right">Updated Records</th>
                    <th className="px-3 py-2 text-right">Voided Records</th>
                    <th className="px-3 py-2">Last Activity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.activitySummary.map((act) => (
                    <tr key={act.user_id}>
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {act.user_name} <span className="text-slate-400">(@{act.username})</span>
                      </td>
                      <td className="px-3 py-2">{act.last_login_at || "Never"}</td>
                      <td className="px-3 py-2">{act.last_logout_at || "—"}</td>
                      <td className="px-3 py-2 text-right font-mono">{act.total_entries}</td>
                      <td className="px-3 py-2 text-right font-mono">{act.updated_records}</td>
                      <td className="px-3 py-2 text-right font-mono text-red-600">
                        {act.voided_records}
                      </td>
                      <td className="px-3 py-2 text-slate-500">{act.last_activity_at || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Recent Login Sessions */}
        {data && data.loginSessions.length > 0 && (
          <div className="print-break-inside-avoid space-y-2">
            <h3 className="text-xs font-bold uppercase text-slate-700">
              Login / Logout History ({fromDate} to {toDate})
            </h3>
            <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-64 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-700 uppercase text-[11px] border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2">User / Attempted</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">IP Address</th>
                    <th className="px-3 py-2">Login Date/Time</th>
                    <th className="px-3 py-2">Logout Date/Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.loginSessions.map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2 font-medium">{s.user_name}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            s.status === "SUCCESS"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono">{s.ip_address || "—"}</td>
                      <td className="px-3 py-2">{s.login_at}</td>
                      <td className="px-3 py-2">{s.logout_at || "Active / Expired"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function UserPerformanceReportPage() {
  return (
    <AppShell
      title="User Performance & Activity Report"
      subtitle="Operator entry productivity, recorded challan totals, and session audit logs"
    >
      <UserPerformanceContent />
    </AppShell>
  );
}
