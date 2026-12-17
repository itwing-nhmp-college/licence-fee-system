"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Edit3,
  Plus,
  Power,
  Search,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { AppShell, useAppSession } from "@/components/ui/AppShell";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency } from "@/lib/client-export";

interface CategoryItem {
  id: number;
  category_name: string;
  fee_amount: number;
  description: string | null;
  status: "ACTIVE" | "INACTIVE";
  created_by_name: string | null;
  updated_by_name: string | null;
  created_at: string;
  updated_at: string;
  active_tx_count: number;
  total_collected: number;
}

function CategoriesContent() {
  const { hasPermission } = useAppSession();
  const { showToast } = useToast();
  const canManage = hasPermission("categories:manage");

  const [items, setItems] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CategoryItem | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [feeAmount, setFeeAmount] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CategoryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter) qs.set("status", statusFilter);
      const res = await fetch(`/api/categories?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (json.success) setItems(json.data);
      else showToast(json.error?.message || "Failed to load categories.", "error");
    } catch {
      showToast("Network error loading categories.", "error");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, showToast]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const openCreateModal = () => {
    setEditingItem(null);
    setCategoryName("");
    setFeeAmount("");
    setDescription("");
    setStatus("ACTIVE");
    setModalOpen(true);
  };

  const openEditModal = (item: CategoryItem) => {
    setEditingItem(item);
    setCategoryName(item.category_name);
    setFeeAmount(String(item.fee_amount));
    setDescription(item.description || "");
    setStatus(item.status);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingItem ? `/api/categories/${editingItem.id}` : "/api/categories";
      const method = editingItem ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categoryName: categoryName.trim(),
          feeAmount: Number(feeAmount),
          description: description.trim() || null,
          status,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to save category.", "error");
        return;
      }
      showToast(json.message, "success");
      setModalOpen(false);
      await loadCategories();
    } catch {
      showToast("Network error saving category.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (item: CategoryItem) => {
    const nextStatus = item.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    try {
      const res = await fetch(`/api/categories/${item.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to update status.", "error");
        return;
      }
      showToast(json.message, "success");
      await loadCategories();
    } catch {
      showToast("Network error updating category status.", "error");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/categories/${deleteTarget.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to delete category.", "error");
        return;
      }
      showToast(json.message, "success");
      setDeleteTarget(null);
      await loadCategories();
    } catch {
      showToast("Network error deleting category.", "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search categories..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#102a56]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive Only</option>
          </select>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#102a56] hover:bg-[#1e3a8a] text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" /> Add New Category
          </button>
        )}
      </div>

      {/* Categories Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Category Name</th>
                <th className="px-4 py-3 text-right">Fee Amount</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Active Tx</th>
                <th className="px-4 py-3 text-right">Collected</th>
                <th className="px-4 py-3">Created By / Updated</th>
                {canManage && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    Loading licence categories...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    No licence categories found.
                  </td>
                </tr>
              ) : (
                items.map((cat) => (
                  <tr key={cat.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-slate-500">#{cat.id}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{cat.category_name}</td>
                    <td className="px-4 py-3 text-right font-bold text-[#102a56]">
                      {formatCurrency(cat.fee_amount)}
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-xs truncate">
                      {cat.description || "—"}
                    </td>
                    <td className="px-4 py-3">
                      {cat.status === "ACTIVE" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                          <CheckCircle2 className="w-3 h-3" /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold">
                          <XCircle className="w-3 h-3" /> Inactive
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">{cat.active_tx_count}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatCurrency(cat.total_collected)}
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-500">
                      <div>{cat.created_by_name || "System"}</div>
                      <div>{cat.updated_at}</div>
                    </td>
                    {canManage && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => openEditModal(cat)}
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                            title="Edit Category"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleToggleStatus(cat)}
                            className={`p-1.5 rounded-lg ${
                              cat.status === "ACTIVE"
                                ? "text-amber-600 hover:bg-amber-50"
                                : "text-emerald-600 hover:bg-emerald-50"
                            }`}
                            title={cat.status === "ACTIVE" ? "Deactivate" : "Activate"}
                          >
                            <Power className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(cat)}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                            title="Delete Category"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm">
                {editingItem ? "Edit Licence Category" : "Add New Licence Category"}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Category Name *
                </label>
                <input
                  type="text"
                  required
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  placeholder="e.g. Learner Licence"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Fee Amount (PKR) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={feeAmount}
                  onChange={(e) => setFeeAmount(e.target.value)}
                  placeholder="500"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
                {editingItem && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Changing the fee affects new submissions only; existing transactions keep their
                    original fee snapshot.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Description (optional)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE")}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="ACTIVE">Active (available in Data Entry)</option>
                  <option value="INACTIVE">Inactive (hidden from Data Entry)</option>
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#102a56] hover:bg-[#1e3a8a] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Licence Category"
        description={
          deleteTarget && deleteTarget.active_tx_count > 0
            ? `Category '${deleteTarget.category_name}' has ${deleteTarget.active_tx_count} existing transaction(s). It will be soft-deleted so historical records remain intact.`
            : `Delete category '${deleteTarget?.category_name}'?`
        }
        confirmLabel="Delete Category"
        variant="danger"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

export default function CategoriesPage() {
  return (
    <AppShell
      title="Licence Categories"
      subtitle="Manage licence fee schedules, active availability, and category-wise totals"
    >
      <CategoriesContent />
    </AppShell>
  );
}
