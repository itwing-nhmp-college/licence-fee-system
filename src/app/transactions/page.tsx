"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Ban,
  Edit3,
  Eye,
  Filter,
  History,
  Search,
  X,
} from "lucide-react";
import { AppShell, useAppSession } from "@/components/ui/AppShell";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency } from "@/lib/client-export";
import type { PaymentMethod } from "@/lib/types";

interface TransactionItem {
  id: number;
  receipt_no: string;
  applicant_id: number;
  applicant_name: string;
  cnic: string;
  licence_category_id: number;
  category_name_snapshot: string;
  fee_amount: number;
  challan_number: string;
  payment_method: PaymentMethod;
  transaction_date: string;
  entered_by_name: string;
  status: "ACTIVE" | "VOID";
  cancelled_by_name: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
}

interface CategoryOpt {
  id: number;
  category_name: string;
  fee_amount: number;
  status: string;
}

function TransactionsContent() {
  const { hasPermission } = useAppSession();
  const { showToast } = useToast();

  const canEdit = hasPermission("transactions:edit");
  const canVoid = hasPermission("transactions:void");

  const [items, setItems] = useState<TransactionItem[]>([]);
  const [totals, setTotals] = useState({
    totalRecords: 0,
    activeAmount: 0,
    onlineAmount: 0,
    bankAmount: 0,
    voidCount: 0,
  });
  const [categories, setCategories] = useState<CategoryOpt[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState("");
  const [cnic, setCnic] = useState("");
  const [challan, setChallan] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [status, setStatus] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Details modal
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsData, setDetailsData] = useState<{
    transaction: TransactionItem;
    auditLogs: {
      id: number;
      action: string;
      reason: string | null;
      old_values: unknown;
      new_values: unknown;
      performed_by_name: string;
      created_at: string;
    }[];
    applicantHistory: TransactionItem[];
  } | null>(null);

  // Edit modal
  const [editTarget, setEditTarget] = useState<TransactionItem | null>(null);
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editChallan, setEditChallan] = useState("");
  const [editMethod, setEditMethod] = useState<PaymentMethod>("Bank");
  const [editReason, setEditReason] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Void dialog
  const [voidTarget, setVoidTarget] = useState<TransactionItem | null>(null);
  const [voiding, setVoiding] = useState(false);

  useEffect(() => {
    fetch("/api/categories", { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => {
        if (json.success) setCategories(json.data);
      })
      .catch(() => {});
  }, []);

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "25" });
      if (search.trim()) qs.set("search", search.trim());
      if (cnic.trim()) qs.set("cnic", cnic.trim());
      if (challan.trim()) qs.set("challan", challan.trim());
      if (categoryId) qs.set("categoryId", categoryId);
      if (paymentMethod) qs.set("paymentMethod", paymentMethod);
      if (status) qs.set("status", status);
      if (fromDate) qs.set("fromDate", fromDate);
      if (toDate) qs.set("toDate", toDate);

      const res = await fetch(`/api/transactions?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (json.success) {
        setItems(json.data.items);
        setTotals(json.data.totals);
        setTotalPages(json.data.pagination.totalPages);
      } else {
        showToast(json.error?.message || "Failed to load transactions.", "error");
      }
    } catch {
      showToast("Network error loading transactions.", "error");
    } finally {
      setLoading(false);
    }
  }, [page, search, cnic, challan, categoryId, paymentMethod, status, fromDate, toDate, showToast]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  const openDetails = async (txId: number) => {
    setDetailsOpen(true);
    setDetailsLoading(true);
    try {
      const res = await fetch(`/api/transactions/${txId}`, { cache: "no-store" });
      const json = await res.json();
      if (json.success) setDetailsData(json.data);
      else showToast(json.error?.message || "Failed to load transaction details.", "error");
    } catch {
      showToast("Network error loading transaction details.", "error");
    } finally {
      setDetailsLoading(false);
    }
  };

  const openEdit = (tx: TransactionItem) => {
    setEditTarget(tx);
    setEditCategoryId(String(tx.licence_category_id));
    setEditChallan(tx.challan_number);
    setEditMethod(tx.payment_method);
    setEditReason("");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    if (editReason.trim().length < 5) {
      showToast("Audit reason must be at least 5 characters.", "error");
      return;
    }
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/transactions/${editTarget.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          licenceCategoryId: Number(editCategoryId),
          challanNumber: editChallan.trim(),
          paymentMethod: editMethod,
          reason: editReason.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to update transaction.", "error");
        return;
      }
      showToast(json.message, "success");
      setEditTarget(null);
      await loadTransactions();
    } catch {
      showToast("Network error updating transaction.", "error");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmVoid = async (reason?: string) => {
    if (!voidTarget || !reason) return;
    setVoiding(true);
    try {
      const res = await fetch(`/api/transactions/${voidTarget.id}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to void transaction.", "error");
        return;
      }
      showToast(json.message, "success");
      setVoidTarget(null);
      await loadTransactions();
    } catch {
      showToast("Network error voiding transaction.", "error");
    } finally {
      setVoiding(false);
    }
  };

  const clearFilters = () => {
    setSearch("");
    setCnic("");
    setChallan("");
    setCategoryId("");
    setPaymentMethod("");
    setStatus("");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase">
            <Filter className="w-4 h-4 text-[#102a56]" /> Filter Transactions
          </div>
          <button
            type="button"
            onClick={clearFilters}
            className="text-xs font-semibold text-[#102a56] hover:underline"
          >
            Clear Filters
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, receipt..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <input
            type="text"
            value={cnic}
            onChange={(e) => {
              setCnic(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by CNIC..."
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
          />
          <input
            type="text"
            value={challan}
            onChange={(e) => {
              setChallan(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by Challan No..."
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
          />
          <select
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.category_name}
              </option>
            ))}
          </select>
          <select
            value={paymentMethod}
            onChange={(e) => {
              setPaymentMethod(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
          >
            <option value="">All Payment Methods</option>
            <option value="Online">Online</option>
            <option value="Bank">Bank</option>
          </select>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active Only</option>
            <option value="VOID">Voided / Cancelled</option>
          </select>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
            title="From Date"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
            title="To Date"
          />
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <span className="text-[11px] font-semibold uppercase text-slate-500">
            Active Collection (Filtered)
          </span>
          <div className="text-lg font-bold text-[#102a56] mt-0.5">
            {formatCurrency(totals.activeAmount)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <span className="text-[11px] font-semibold uppercase text-slate-500">Online Total</span>
          <div className="text-lg font-bold text-sky-700 mt-0.5">
            {formatCurrency(totals.onlineAmount)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <span className="text-[11px] font-semibold uppercase text-slate-500">Bank Total</span>
          <div className="text-lg font-bold text-slate-900 mt-0.5">
            {formatCurrency(totals.bankAmount)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <span className="text-[11px] font-semibold uppercase text-slate-500">
            Matching Records
          </span>
          <div className="text-lg font-bold text-slate-900 mt-0.5">
            {totals.totalRecords}{" "}
            <span className="text-xs font-normal text-red-600">({totals.voidCount} void)</span>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-3.5 py-3">Receipt / Date</th>
                <th className="px-3.5 py-3">Applicant</th>
                <th className="px-3.5 py-3">CNIC</th>
                <th className="px-3.5 py-3">Category (Snapshot)</th>
                <th className="px-3.5 py-3">Challan No.</th>
                <th className="px-3.5 py-3">Method</th>
                <th className="px-3.5 py-3 text-right">Fee</th>
                <th className="px-3.5 py-3">Entered By</th>
                <th className="px-3.5 py-3">Status</th>
                <th className="px-3.5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                    Loading transactions...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                    No transactions match your criteria.
                  </td>
                </tr>
              ) : (
                items.map((tx) => (
                  <tr
                    key={tx.id}
                    className={tx.status === "VOID" ? "bg-red-50/30 text-slate-500" : "hover:bg-slate-50/70"}
                  >
                    <td className="px-3.5 py-2.5">
                      <div className="font-mono font-semibold text-[#102a56]">{tx.receipt_no}</div>
                      <div className="text-[11px] text-slate-400">{tx.transaction_date}</div>
                    </td>
                    <td className="px-3.5 py-2.5 font-medium text-slate-900">{tx.applicant_name}</td>
                    <td className="px-3.5 py-2.5 font-mono">{tx.cnic}</td>
                    <td className="px-3.5 py-2.5">{tx.category_name_snapshot}</td>
                    <td className="px-3.5 py-2.5 font-mono">{tx.challan_number}</td>
                    <td className="px-3.5 py-2.5">{tx.payment_method}</td>
                    <td
                      className={`px-3.5 py-2.5 text-right font-semibold ${
                        tx.status === "VOID" ? "line-through text-red-600" : "text-slate-900"
                      }`}
                    >
                      {formatCurrency(tx.fee_amount)}
                    </td>
                    <td className="px-3.5 py-2.5">{tx.entered_by_name}</td>
                    <td className="px-3.5 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          tx.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {tx.status}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openDetails(tx.id)}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                          title="View Details, History & Audit Log"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canEdit && tx.status === "ACTIVE" && (
                          <button
                            onClick={() => openEdit(tx)}
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                            title="Edit Transaction"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {canVoid && tx.status === "ACTIVE" && (
                          <button
                            onClick={() => setVoidTarget(tx)}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                            title="Void / Cancel Transaction"
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Page {page} of {totalPages}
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
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Details & Audit Modal */}
      {detailsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#102a56]" />
                <h3 className="font-bold text-slate-900 text-sm">
                  Transaction Details, Applicant History & Audit Trail
                </h3>
              </div>
              <button onClick={() => setDetailsOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              {detailsLoading || !detailsData ? (
                <p className="text-center py-8 text-slate-500">Loading details...</p>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-lg border border-slate-200">
                    <div>
                      <span className="text-slate-500 block">Receipt No.</span>
                      <strong className="font-mono">{detailsData.transaction.receipt_no}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Applicant</span>
                      <strong>{detailsData.transaction.applicant_name}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">CNIC</span>
                      <strong className="font-mono">{detailsData.transaction.cnic}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Category Snapshot</span>
                      <strong>{detailsData.transaction.category_name_snapshot}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Challan / Method</span>
                      <strong>
                        {detailsData.transaction.challan_number} ({detailsData.transaction.payment_method})
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Fee / Status</span>
                      <strong>
                        {formatCurrency(detailsData.transaction.fee_amount)} ({detailsData.transaction.status})
                      </strong>
                    </div>
                  </div>

                  {detailsData.transaction.status === "VOID" && (
                    <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800">
                      <p className="font-bold">Voided Record Details</p>
                      <p className="mt-1">
                        Cancelled by: {detailsData.transaction.cancelled_by_name} at{" "}
                        {detailsData.transaction.cancelled_at}
                      </p>
                      <p className="mt-0.5">Reason: {detailsData.transaction.cancellation_reason}</p>
                    </div>
                  )}

                  <div>
                    <h4 className="font-bold text-slate-800 mb-2">Audit Trail</h4>
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                      {detailsData.auditLogs.map((log) => (
                        <div key={log.id} className="p-3 space-y-1">
                          <div className="flex justify-between">
                            <span className="font-bold text-[#102a56]">
                              [{log.action}] by {log.performed_by_name}
                            </span>
                            <span className="text-slate-400">{log.created_at}</span>
                          </div>
                          {log.reason && <p className="text-slate-700">Reason: {log.reason}</p>}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-800 mb-2">Applicant Transaction History</h4>
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 text-slate-600">
                          <tr>
                            <th className="p-2">Receipt</th>
                            <th className="p-2">Category</th>
                            <th className="p-2">Challan</th>
                            <th className="p-2 text-right">Fee</th>
                            <th className="p-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {detailsData.applicantHistory.map((h) => (
                            <tr key={h.id}>
                              <td className="p-2 font-mono">{h.receipt_no}</td>
                              <td className="p-2">{h.category_name_snapshot}</td>
                              <td className="p-2 font-mono">{h.challan_number}</td>
                              <td className="p-2 text-right">{formatCurrency(h.fee_amount)}</td>
                              <td className="p-2">{h.status}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Transaction Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm">
                Edit Transaction ({editTarget.receipt_no})
              </h3>
              <button onClick={() => setEditTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Licence Category *
                </label>
                <select
                  value={editCategoryId}
                  onChange={(e) => setEditCategoryId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  {categories
                    .filter((c) => c.status === "ACTIVE")
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.category_name} ({formatCurrency(c.fee_amount)})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Challan Number *
                </label>
                <input
                  type="text"
                  required
                  value={editChallan}
                  onChange={(e) => setEditChallan(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Payment Method *
                </label>
                <select
                  value={editMethod}
                  onChange={(e) => setEditMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="Bank">Bank</option>
                  <option value="Online">Online</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Mandatory Audit Reason *
                </label>
                <textarea
                  rows={2}
                  required
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="Describe why this financial record is being modified..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-lg bg-[#102a56] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {savingEdit ? "Saving..." : "Save & Log Audit"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(voidTarget)}
        title="Void / Cancel Financial Transaction"
        description={`Void transaction ${voidTarget?.receipt_no} (Challan ${voidTarget?.challan_number}, ${formatCurrency(voidTarget?.fee_amount || 0)})? The record will be preserved for audit and excluded from all collection totals.`}
        confirmLabel="Void Transaction"
        variant="danger"
        requireReason
        loading={voiding}
        onCancel={() => setVoidTarget(null)}
        onConfirm={handleConfirmVoid}
      />
    </div>
  );
}

export default function TransactionsPage() {
  return (
    <AppShell
      title="Transaction Management"
      subtitle="Search, inspect, edit, or void licence fee transactions with full audit trails"
    >
      <TransactionsContent />
    </AppShell>
  );
}
