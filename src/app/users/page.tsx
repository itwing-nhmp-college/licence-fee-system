"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Edit3,
  Eye,
  KeyRound,
  Plus,
  Power,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AppShell, useAppSession } from "@/components/ui/AppShell";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency } from "@/lib/client-export";

interface RoleItem {
  id: number;
  name: string;
  slug: string;
}

interface UserRow {
  id: number;
  full_name: string;
  username: string;
  email: string;
  phone_number: string | null;
  role_id: number;
  role_name: string;
  status: "ACTIVE" | "INACTIVE";
  last_login_at: string | null;
  created_at: string;
  created_by_name: string | null;
  transaction_count: number;
}

function UsersContent() {
  const { hasPermission, user: currentUser } = useAppSession();
  const { showToast } = useToast();
  const canManage = hasPermission("users:manage");

  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Create/Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [roleId, setRoleId] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<UserRow | null>(null);
  const [resetMode, setResetMode] = useState<"direct" | "token">("direct");
  const [newPassword, setNewPassword] = useState("");
  const [generatedLink, setGeneratedLink] = useState("");
  const [resetting, setResetting] = useState(false);

  // Details & Activity Modal
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsData, setDetailsData] = useState<{
    user: Record<string, unknown>;
    activityLogs: { id: number; action: string; description: string; ip_address: string; created_at: string }[];
    loginHistory: { id: number; status: string; failure_reason: string | null; ip_address: string; login_at: string; logout_at: string | null }[];
  } | null>(null);

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetch("/api/roles", { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => {
        if (json.success) setRoles(json.data);
      })
      .catch(() => {});
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "20" });
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter) qs.set("status", statusFilter);
      if (roleFilter) qs.set("roleId", roleFilter);

      const res = await fetch(`/api/users?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (json.success) {
        setUsers(json.data.items);
        setTotalPages(json.data.pagination.totalPages);
      } else {
        showToast(json.error?.message || "Failed to load users.", "error");
      }
    } catch {
      showToast("Network error loading users.", "error");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, roleFilter, showToast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openCreateModal = () => {
    setEditingUser(null);
    setFullName("");
    setUsername("");
    setEmail("");
    setPhoneNumber("");
    setRoleId(roles[0] ? String(roles[0].id) : "");
    setStatus("ACTIVE");
    setPassword("");
    setFormOpen(true);
  };

  const openEditModal = (u: UserRow) => {
    setEditingUser(u);
    setFullName(u.full_name);
    setUsername(u.username);
    setEmail(u.email);
    setPhoneNumber(u.phone_number || "");
    setRoleId(String(u.role_id));
    setStatus(u.status);
    setPassword("");
    setFormOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingUser ? `/api/users/${editingUser.id}` : "/api/users";
      const method = editingUser ? "PUT" : "POST";
      const payload = editingUser
        ? {
            fullName: fullName.trim(),
            username: username.trim(),
            email: email.trim(),
            phoneNumber: phoneNumber.trim() || null,
            roleId: Number(roleId),
            status,
          }
        : {
            fullName: fullName.trim(),
            username: username.trim(),
            email: email.trim(),
            phoneNumber: phoneNumber.trim() || null,
            roleId: Number(roleId),
            status,
            password,
          };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to save user.", "error");
        return;
      }
      showToast(json.message, "success");
      setFormOpen(false);
      await loadUsers();
    } catch {
      showToast("Network error saving user.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (u: UserRow) => {
    const next = u.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    try {
      const res = await fetch(`/api/users/${u.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to change status.", "error");
        return;
      }
      showToast(json.message, "success");
      await loadUsers();
    } catch {
      showToast("Network error updating user status.", "error");
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetting(true);
    setGeneratedLink("");
    try {
      const res = await fetch(`/api/users/${resetTarget.id}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          resetMode === "direct" ? { mode: "direct", newPassword } : { mode: "token" }
        ),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to reset password.", "error");
        return;
      }
      showToast(json.message, "success");
      if (resetMode === "token" && json.data?.resetUrlPath) {
        setGeneratedLink(`${window.location.origin}${json.data.resetUrlPath}`);
      } else {
        setResetTarget(null);
        setNewPassword("");
      }
    } catch {
      showToast("Network error resetting password.", "error");
    } finally {
      setResetting(false);
    }
  };

  const openDetailsModal = async (u: UserRow) => {
    setDetailsOpen(true);
    setDetailsLoading(true);
    try {
      const res = await fetch(`/api/users/${u.id}`, { cache: "no-store" });
      const json = await res.json();
      if (json.success) setDetailsData(json.data);
      else showToast(json.error?.message || "Failed to load user details.", "error");
    } catch {
      showToast("Network error loading user details.", "error");
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/users/${deleteTarget.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to delete user.", "error");
        return;
      }
      showToast(json.message, "success");
      setDeleteTarget(null);
      await loadUsers();
    } catch {
      showToast("Network error deleting user.", "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[210px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, username, email..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
          >
            <option value="">All Roles</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#102a56] hover:bg-[#1e3a8a] text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" /> Create New User
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">User ID</th>
                <th className="px-4 py-3">Full Name</th>
                <th className="px-4 py-3">Username</th>
                <th className="px-4 py-3">Email & Phone</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created By / Date</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    Loading users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    No matching users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-slate-500">#{u.id}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{u.full_name}</td>
                    <td className="px-4 py-3 font-mono text-[#102a56]">@{u.username}</td>
                    <td className="px-4 py-3">
                      <div>{u.email}</div>
                      <div className="text-[11px] text-slate-500">{u.phone_number || "—"}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#102a56] text-[11px] font-semibold">
                        {u.role_name}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          u.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-500">
                      <div>{u.created_by_name || "Bootstrap"}</div>
                      <div>{u.created_at}</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openDetailsModal(u)}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                          title="View User Details & Activity"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canManage && (
                          <>
                            <button
                              onClick={() => openEditModal(u)}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                              title="Edit User"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                setResetTarget(u);
                                setResetMode("direct");
                                setNewPassword("");
                                setGeneratedLink("");
                              }}
                              className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50"
                              title="Reset Password"
                            >
                              <KeyRound className="w-4 h-4" />
                            </button>
                            {currentUser?.id !== u.id && (
                              <>
                                <button
                                  onClick={() => handleToggleStatus(u)}
                                  className={`p-1.5 rounded-lg ${
                                    u.status === "ACTIVE"
                                      ? "text-amber-600 hover:bg-amber-50"
                                      : "text-emerald-600 hover:bg-emerald-50"
                                  }`}
                                  title={u.status === "ACTIVE" ? "Deactivate User" : "Activate User"}
                                >
                                  <Power className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => setDeleteTarget(u)}
                                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                                  title="Delete User"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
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

      {/* Create/Edit User Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm">
                {editingUser ? `Edit User: ${editingUser.full_name}` : "Create New User"}
              </h3>
              <button onClick={() => setFormOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveUser} className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Username *</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Role *</label>
                  <select
                    required
                    value={roleId}
                    onChange={(e) => setRoleId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Status *</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE")}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                </div>
              </div>

              {!editingUser && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Initial Password * (min 8 chars, letters + numbers)
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#102a56] hover:bg-[#1e3a8a] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm">
                Reset Password: {resetTarget.full_name}
              </h3>
              <button onClick={() => setResetTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="p-5 space-y-4">
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setResetMode("direct")}
                  className={`flex-1 py-2 rounded-lg font-semibold border ${
                    resetMode === "direct"
                      ? "bg-[#102a56] text-white border-[#102a56]"
                      : "bg-white text-slate-700 border-slate-300"
                  }`}
                >
                  Set Password Directly
                </button>
                <button
                  type="button"
                  onClick={() => setResetMode("token")}
                  className={`flex-1 py-2 rounded-lg font-semibold border ${
                    resetMode === "token"
                      ? "bg-[#102a56] text-white border-[#102a56]"
                      : "bg-white text-slate-700 border-slate-300"
                  }`}
                >
                  Generate Reset Link
                </button>
              </div>

              {resetMode === "direct" ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    New Password * (min 8 chars, letters + numbers)
                  </label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              ) : (
                <p className="text-xs text-slate-600">
                  Generates a one-time 30-minute reset URL you can share securely with the user.
                </p>
              )}

              {generatedLink && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs break-all">
                  <p className="font-semibold text-emerald-900 mb-1">One-Time Reset URL:</p>
                  <code className="text-emerald-800">{generatedLink}</code>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="px-4 py-2 rounded-lg bg-[#102a56] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {resetting
                    ? "Processing..."
                    : resetMode === "direct"
                      ? "Update Password"
                      : "Generate Link"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* User Details & Activity Modal */}
      {detailsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm">User Details & Activity Log</h3>
              <button onClick={() => setDetailsOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              {detailsLoading || !detailsData ? (
                <p className="text-center text-slate-500 py-8">Loading details...</p>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-lg border border-slate-200">
                    <div>
                      <span className="text-slate-500 block">Full Name</span>
                      <strong className="text-slate-900">{String(detailsData.user.full_name)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Username</span>
                      <strong className="font-mono">@{String(detailsData.user.username)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Role</span>
                      <strong>{String(detailsData.user.role_name)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Active Transactions</span>
                      <strong>{String(detailsData.user.active_tx_count)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Recorded Total</span>
                      <strong>{formatCurrency(Number(detailsData.user.total_entered_amount || 0))}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Last Login</span>
                      <strong>{String(detailsData.user.last_login_at || "Never")}</strong>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-800 mb-2">Recent Activity Log</h4>
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-48 overflow-y-auto">
                      {detailsData.activityLogs.length === 0 ? (
                        <p className="p-3 text-slate-400 text-center">No activity logged.</p>
                      ) : (
                        detailsData.activityLogs.map((a) => (
                          <div key={a.id} className="p-2.5 flex justify-between gap-2">
                            <div>
                              <span className="font-semibold text-[#102a56] mr-1.5">[{a.action}]</span>
                              <span>{a.description}</span>
                            </div>
                            <span className="text-slate-400 shrink-0">{a.created_at}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-800 mb-2">Recent Login History</h4>
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-40 overflow-y-auto">
                      {detailsData.loginHistory.length === 0 ? (
                        <p className="p-3 text-slate-400 text-center">No login history.</p>
                      ) : (
                        detailsData.loginHistory.map((l) => (
                          <div key={l.id} className="p-2.5 flex justify-between gap-2">
                            <div>
                              <span className="font-semibold">{l.status}</span>
                              {l.failure_reason && <span className="text-red-600 ml-1">({l.failure_reason})</span>}
                              <span className="text-slate-400 ml-2">{l.ip_address}</span>
                            </div>
                            <span className="text-slate-500">
                              In: {l.login_at} {l.logout_at ? `| Out: ${l.logout_at}` : ""}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete User"
        description={
          deleteTarget && deleteTarget.transaction_count > 0
            ? `User '${deleteTarget.full_name}' has ${deleteTarget.transaction_count} financial transaction(s). They will be soft-deleted and deactivated to preserve financial integrity.`
            : `Soft-delete and deactivate user '${deleteTarget?.full_name}'?`
        }
        confirmLabel="Confirm Delete"
        variant="danger"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteUser}
      />
    </div>
  );
}

export default function UsersPage() {
  return (
    <AppShell
      title="User Management"
      subtitle="Manage application operators, administrators, roles, statuses, and activity logs"
    >
      <UsersContent />
    </AppShell>
  );
}
