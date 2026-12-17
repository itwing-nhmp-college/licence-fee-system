"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  History,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import { AppShell, useAppSession } from "@/components/ui/AppShell";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCnicInput, formatCurrency, isValidCnic } from "@/lib/client-export";
import type { PaymentMethod } from "@/lib/types";

interface ActiveCategory {
  id: number;
  category_name: string;
  fee_amount: number;
}

interface FeeRow {
  rowKey: string;
  licenceCategoryId: string;
  feeAmount: number;
  challanNumber: string;
  paymentMethod: PaymentMethod;
}

interface ApplicantHistoryItem {
  id: number;
  receipt_no: string;
  category_name_snapshot: string;
  fee_amount: number;
  challan_number: string;
  payment_method: string;
  transaction_date: string;
  status: string;
  entered_by_name: string;
}

interface SavedReceipt {
  receiptNo: string;
  transactionDate: string;
  applicant: { id: number; cnic: string; fullName: string };
  enteredBy: { id: number; fullName: string; username: string };
  transactions: {
    id: number;
    receiptNo: string;
    licenceCategoryId: number;
    categoryNameSnapshot: string;
    feeAmount: number;
    challanNumber: string;
    paymentMethod: PaymentMethod;
  }[];
  grandTotal: number;
}

function createEmptyRow(category?: ActiveCategory): FeeRow {
  return {
    rowKey: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    licenceCategoryId: category ? String(category.id) : "",
    feeAmount: category ? Number(category.fee_amount) : 0,
    challanNumber: "",
    paymentMethod: "Online",
  };
}

function createSubmissionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `sub-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function DataEntryContent() {
  const { hasPermission, settings } = useAppSession();
  const { showToast } = useToast();

  const [categories, setCategories] = useState<ActiveCategory[]>([]);
  const [cnic, setCnic] = useState("");
  const [applicantName, setApplicantName] = useState("");
  const [rows, setRows] = useState<FeeRow[]>([]);
  const [allowDuplicateCategories, setAllowDuplicateCategories] = useState(false);
  const [submissionId, setSubmissionId] = useState<string>(() => createSubmissionId());

  const [lookingUp, setLookingUp] = useState(false);
  const [lookupResult, setLookupResult] = useState<{
    found: boolean;
    cnic: string;
    transactions: ApplicantHistoryItem[];
    summary: { totalTransactions: number; activeTransactions: number; activeTotalAmount: number };
  } | null>(null);

  const [validationError, setValidationError] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savedReceipt, setSavedReceipt] = useState<SavedReceipt | null>(null);

  const canAllowDup = hasPermission("data_entry:allow_duplicate_category");

  useEffect(() => {
    fetch("/api/categories?activeOnly=true", { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => {
        if (json.success) {
          setCategories(json.data);
        }
      })
      .catch(() => showToast("Failed to load active licence categories.", "error"));
  }, [showToast]);

  const categoryById = useMemo(() => {
    const map = new Map<number, ActiveCategory>();
    for (const c of categories) map.set(Number(c.id), c);
    return map;
  }, [categories]);

  const totalFee = useMemo(
    () => rows.reduce((sum, r) => sum + Number(r.feeAmount || 0), 0),
    [rows]
  );

  const handleCnicLookup = useCallback(
    async (targetCnic?: string) => {
      const value = (targetCnic ?? cnic).trim();
      if (!isValidCnic(value)) {
        showToast("Enter a valid 13-digit Pakistani CNIC (12345-1234567-1).", "error");
        return;
      }
      setLookingUp(true);
      try {
        const res = await fetch(
          `/api/applicants/lookup?cnic=${encodeURIComponent(value)}`,
          { cache: "no-store" }
        );
        const json = await res.json();
        if (!res.ok || !json.success) {
          showToast(json.error?.message || "CNIC lookup failed.", "error");
          return;
        }
        setLookupResult(json.data);
        if (json.data.found && json.data.applicant) {
          setApplicantName(json.data.applicant.full_name);
          showToast(
            `Existing applicant found: ${json.data.applicant.full_name} (${json.data.summary.activeTransactions} previous active entries).`,
            "info"
          );
        } else {
          showToast("New applicant CNIC — no previous records found.", "info");
        }
      } catch {
        showToast("Network error during CNIC lookup.", "error");
      } finally {
        setLookingUp(false);
      }
    },
    [cnic, showToast]
  );

  const handleCnicChange = (raw: string) => {
    const formatted = formatCnicInput(raw);
    setCnic(formatted);
    if (formatted.length === 15 && isValidCnic(formatted)) {
      handleCnicLookup(formatted);
    }
  };

  const selectedCategoryIds = useMemo(
    () => new Set(rows.map((r) => r.licenceCategoryId).filter(Boolean)),
    [rows]
  );

  const handleToggleCategoryCheckbox = (cat: ActiveCategory) => {
    const idStr = String(cat.id);
    const isChecked = selectedCategoryIds.has(idStr);

    if (isChecked) {
      setRows((prev) => prev.filter((r) => r.licenceCategoryId !== idStr));
    } else {
      setRows((prev) => {
        const cleaned =
          prev.length === 1 && !prev[0].licenceCategoryId ? [] : prev;
        return [...cleaned, createEmptyRow(cat)];
      });
    }
  };

  const handleSelectAllCategories = () => {
    setRows((prev) => {
      const existingMap = new Map<string, FeeRow>();
      for (const r of prev) {
        if (r.licenceCategoryId && !existingMap.has(r.licenceCategoryId)) {
          existingMap.set(r.licenceCategoryId, r);
        }
      }
      return categories.map(
        (cat) => existingMap.get(String(cat.id)) || createEmptyRow(cat)
      );
    });
  };

  const handleClearCategorySelection = () => {
    setRows([]);
  };

  const handleApplyFirstChallanToAll = () => {
    const firstChallan = rows[0]?.challanNumber.trim();
    if (!firstChallan) {
      showToast("Enter a challan number in Row 1 first.", "info");
      return;
    }
    setRows((prev) => prev.map((r) => ({ ...r, challanNumber: firstChallan })));
    showToast(`Applied challan '${firstChallan}' to all ${rows.length} rows.`, "info");
  };

  const handleAddRow = () => {
    setRows((prev) => [...prev, createEmptyRow()]);
  };

  const handleDeleteRow = (rowKey: string) => {
    setRows((prev) => prev.filter((r) => r.rowKey !== rowKey));
  };

  const handleCategoryChange = (rowKey: string, categoryIdStr: string) => {
    const cat = categoryById.get(Number(categoryIdStr));
    setRows((prev) =>
      prev.map((r) =>
        r.rowKey === rowKey
          ? {
              ...r,
              licenceCategoryId: categoryIdStr,
              feeAmount: cat ? Number(cat.fee_amount) : 0,
            }
          : r
      )
    );
  };

  const handleRowFieldChange = (
    rowKey: string,
    field: "challanNumber" | "paymentMethod",
    value: string
  ) => {
    setRows((prev) =>
      prev.map((r) => (r.rowKey === rowKey ? { ...r, [field]: value } : r))
    );
  };

  const validateBeforeConfirm = (): boolean => {
    setValidationError("");
    if (!isValidCnic(cnic)) {
      setValidationError("Valid Pakistani CNIC (12345-1234567-1) is required.");
      return false;
    }
    if (applicantName.trim().length < 2) {
      setValidationError("Applicant full name (at least 2 characters) is required.");
      return false;
    }

    if (rows.length === 0) {
      setValidationError("Please check at least one licence category box.");
      return false;
    }

    const seenCategories = new Set<string>();

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r.licenceCategoryId) {
        setValidationError(`Row ${i + 1}: Please select a licence category.`);
        return false;
      }
      if (r.feeAmount <= 0) {
        setValidationError(`Row ${i + 1}: Fee amount must be greater than zero.`);
        return false;
      }
      if (!r.challanNumber.trim() || r.challanNumber.trim().length < 2) {
        setValidationError(`Row ${i + 1}: Please enter a valid challan number.`);
        return false;
      }
      if (!["Online", "Bank"].includes(r.paymentMethod)) {
        setValidationError(`Row ${i + 1}: Select payment method (Online or Bank).`);
        return false;
      }
      if (seenCategories.has(r.licenceCategoryId) && !(canAllowDup && allowDuplicateCategories)) {
        setValidationError(
          `Duplicate licence category detected in Row ${i + 1}. Remove duplicate or enable administrator override.`
        );
        return false;
      }
      seenCategories.add(r.licenceCategoryId);
    }

    return true;
  };

  const handleSaveClick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateBeforeConfirm()) return;
    setConfirmOpen(true);
  };

  const handleConfirmSave = async () => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/fee-entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cnic: cnic.trim(),
          applicantName: applicantName.trim(),
          allowDuplicateCategories: canAllowDup && allowDuplicateCategories,
          submissionId,
          rows: rows.map((r) => ({
            licenceCategoryId: Number(r.licenceCategoryId),
            challanNumber: r.challanNumber.trim(),
            paymentMethod: r.paymentMethod,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to save fee entries.", "error");
        setConfirmOpen(false);
        return;
      }

      setConfirmOpen(false);
      setSavedReceipt(json.data);
      showToast(json.message || "Licence fee transactions saved successfully!", "success");

      // Clear form for next entry
      setCnic("");
      setApplicantName("");
      setRows([]);
      setAllowDuplicateCategories(false);
      setLookupResult(null);
      setValidationError("");
      setSubmissionId(createSubmissionId());
    } catch {
      showToast("Network error while saving fee entries.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetForm = () => {
    setCnic("");
    setApplicantName("");
    setRows([]);
    setAllowDuplicateCategories(false);
    setLookupResult(null);
    setValidationError("");
    setSubmissionId(createSubmissionId());
  };

  const orgName = settings.organization_name || "DLA  Sheikhupura";

  return (
    <div className="space-y-6">
      {/* Saved Receipt Display & Print Card */}
      {savedReceipt && (
        <div className="print-container bg-white border-2 border-emerald-300 rounded-xl shadow-md overflow-hidden">
          <div className="no-print bg-emerald-50 px-6 py-3.5 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-emerald-900 font-semibold text-sm">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              Receipt {savedReceipt.receiptNo} saved atomically ({savedReceipt.transactions.length}{" "}
              transactions)
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#102a56] text-white text-xs font-semibold hover:bg-[#1e3a8a]"
              >
                <Printer className="w-3.5 h-3.5" /> Print Receipt
              </button>
              <button
                type="button"
                onClick={() => setSavedReceipt(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Dismiss
              </button>
            </div>
          </div>

          <div className="p-6 space-y-4">
            <div className="text-center border-b border-slate-200 pb-3">
              <h2 className="text-base font-bold text-[#102a56]">{orgName}</h2>
              <p className="text-xs text-slate-600">Official Licence Fee Entry Receipt</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-slate-500">Receipt No:</span>{" "}
                <strong className="font-mono">{savedReceipt.receiptNo}</strong>
              </div>
              <div>
                <span className="text-slate-500">Date & Time:</span>{" "}
                <strong>{savedReceipt.transactionDate}</strong>
              </div>
              <div>
                <span className="text-slate-500">Applicant Name:</span>{" "}
                <strong>{savedReceipt.applicant.fullName}</strong>
              </div>
              <div>
                <span className="text-slate-500">CNIC:</span>{" "}
                <strong className="font-mono">{savedReceipt.applicant.cnic}</strong>
              </div>
              <div>
                <span className="text-slate-500">Entered By:</span>{" "}
                <strong>{savedReceipt.enteredBy.fullName}</strong>
              </div>
            </div>

            <table className="w-full text-xs border border-slate-200">
              <thead className="bg-slate-50 text-slate-700">
                <tr>
                  <th className="p-2 border-b text-left">Sr.</th>
                  <th className="p-2 border-b text-left">Licence Category</th>
                  <th className="p-2 border-b text-left">Challan No.</th>
                  <th className="p-2 border-b text-left">Payment Method</th>
                  <th className="p-2 border-b text-right">Fee Amount</th>
                </tr>
              </thead>
              <tbody>
                {savedReceipt.transactions.map((t, idx) => (
                  <tr key={t.id} className="border-b border-slate-100">
                    <td className="p-2">{idx + 1}</td>
                    <td className="p-2 font-medium">{t.categoryNameSnapshot}</td>
                    <td className="p-2 font-mono">{t.challanNumber}</td>
                    <td className="p-2">{t.paymentMethod}</td>
                    <td className="p-2 text-right font-semibold">{formatCurrency(t.feeAmount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 font-bold text-[#102a56]">
                  <td colSpan={4} className="p-2.5 text-right">
                    Grand Total:
                  </td>
                  <td className="p-2.5 text-right">{formatCurrency(savedReceipt.grandTotal)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Main Data Entry Form */}
      <form
        onSubmit={handleSaveClick}
        className="no-print bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden"
      >
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Applicant & Licence Fee Entry</h2>
            <p className="text-xs text-slate-500">
              Each licence category row creates a separate transaction inside one atomic database
              transaction.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetForm}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Form
          </button>
        </div>

        <div className="p-6 space-y-6">
          {validationError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          {/* Applicant Information */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                1. CNIC Number * (Format: 12345-1234567-1)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={cnic}
                  onChange={(e) => handleCnicChange(e.target.value)}
                  placeholder="12345-1234567-1"
                  maxLength={15}
                  className="flex-1 px-3 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#102a56]"
                />
                <button
                  type="button"
                  onClick={() => handleCnicLookup()}
                  disabled={lookingUp}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Search className="w-3.5 h-3.5" />
                  {lookingUp ? "Searching..." : "Lookup"}
                </button>
              </div>
              {cnic && !isValidCnic(cnic) && (
                <p className="text-[11px] text-amber-600 mt-1">
                  Enter 13 digits in 12345-1234567-1 format.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                2. Applicant Name *
              </label>
              <input
                type="text"
                value={applicantName}
                onChange={(e) => setApplicantName(e.target.value)}
                placeholder="e.g. Muhammad Ali"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#102a56]"
              />
            </div>
          </div>

          {/* Admin Duplicate Category Override */}
          {canAllowDup && (
            <div className="flex items-center justify-between p-3 rounded-lg bg-blue-50/70 border border-blue-100">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#102a56] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowDuplicateCategories}
                  onChange={(e) => setAllowDuplicateCategories(e.target.checked)}
                  className="rounded border-slate-300 text-[#102a56]"
                />
                Administrator Override: Permit duplicate licence categories in this submission
              </label>
            </div>
          )}

          {/* Category Checkbox Buttons */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Select Licence Categories ({selectedCategoryIds.size} selected)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Check one or multiple licence categories below to automatically populate fee rows.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAllCategories}
                  disabled={categories.length === 0}
                  className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={handleClearCategorySelection}
                  disabled={rows.length === 0}
                  className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Clear Selection
                </button>
              </div>
            </div>

            {categories.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-slate-300 text-xs text-slate-500 text-center">
                No active licence categories available. Please activate categories first.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {categories.map((cat) => {
                  const checked = selectedCategoryIds.has(String(cat.id));
                  return (
                    <label
                      key={cat.id}
                      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border cursor-pointer transition-all select-none ${
                        checked
                          ? "bg-blue-50/80 border-[#102a56] ring-1 ring-[#102a56] text-[#102a56]"
                          : "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleCategoryCheckbox(cat)}
                          className="sr-only"
                        />
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                            checked
                              ? "bg-[#102a56] border-[#102a56] text-white"
                              : "bg-white border-slate-300"
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        <span className="text-xs font-semibold truncate">{cat.category_name}</span>
                      </div>
                      <span
                        className={`text-xs font-bold shrink-0 ${
                          checked ? "text-[#102a56]" : "text-slate-600"
                        }`}
                      >
                        {formatCurrency(cat.fee_amount)}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Dynamic Fee Rows Table */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Licence Fee Entries ({rows.length})
              </h3>
              <div className="flex items-center gap-2">
                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={handleApplyFirstChallanToAll}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                    title="Copy Row 1 challan number to all rows"
                  >
                    <Copy className="w-3.5 h-3.5" /> Same Challan for All
                  </button>
                )}
                {canAllowDup && allowDuplicateCategories && (
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#102a56] hover:bg-[#1e3a8a] text-white text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Extra Row
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-3 w-14 text-center">Sr. No.</th>
                    <th className="px-3 py-3 min-w-[210px]">Licence Category *</th>
                    <th className="px-3 py-3 w-36 text-right">Fee Amount</th>
                    <th className="px-3 py-3 min-w-[160px]">Challan Number *</th>
                    <th className="px-3 py-3 w-36">Payment Method *</th>
                    <th className="px-3 py-3 w-20 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Select one or more licence category checkboxes above to populate fee rows.
                      </td>
                    </tr>
                  ) : (
                    rows.map((row, index) => (
                      <tr key={row.rowKey} className="hover:bg-slate-50/50">
                        <td className="px-3 py-2.5 text-center font-semibold text-slate-500">
                          {index + 1}
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            value={row.licenceCategoryId}
                            onChange={(e) => handleCategoryChange(row.rowKey, e.target.value)}
                            className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#102a56]"
                          >
                            <option value="">-- Select Active Category --</option>
                            {categories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.category_name} ({formatCurrency(cat.fee_amount)})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900">
                          <input
                            type="text"
                            readOnly
                            value={row.feeAmount > 0 ? formatCurrency(row.feeAmount) : "Rs. 0.00"}
                            className="w-full text-right px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#102a56]"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="text"
                            value={row.challanNumber}
                            onChange={(e) =>
                              handleRowFieldChange(row.rowKey, "challanNumber", e.target.value)
                            }
                            placeholder="e.g. CH001"
                            className="w-full px-2.5 py-2 rounded-lg border border-slate-300 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-[#102a56]"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            value={row.paymentMethod}
                            onChange={(e) =>
                              handleRowFieldChange(row.rowKey, "paymentMethod", e.target.value)
                            }
                            className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#102a56]"
                          >
                            <option value="Online">Online</option>
                            <option value="Bank">Bank</option>
                          </select>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(row.rowKey)}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                            title="Remove row"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot className="bg-slate-50 border-t border-slate-200">
                  <tr>
                    <td colSpan={2} className="px-4 py-3 font-bold text-slate-700">
                      Total Fee Rows: {rows.length}
                    </td>
                    <td className="px-3 py-3 text-right font-bold text-base text-[#102a56]" colSpan={2}>
                      Total Amount: {formatCurrency(totalFee)}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <p className="text-xs text-slate-500">
              All entries save atomically. If any row fails validation or DB checks, all rows roll
              back.
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#102a56] hover:bg-[#1e3a8a] text-white text-sm font-semibold shadow-sm disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              Save Fee Entries ({formatCurrency(totalFee)})
            </button>
          </div>
        </div>
      </form>

      {/* Previous Applicant Transactions Panel */}
      {lookupResult && (
        <div className="no-print bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#102a56]" />
              <h3 className="text-sm font-bold text-slate-900">
                Previous Transactions for CNIC {lookupResult.cnic}
              </h3>
            </div>
            <div className="text-xs font-semibold text-slate-600">
              Active Entries: {lookupResult.summary.activeTransactions} | Total:{" "}
              {formatCurrency(lookupResult.summary.activeTotalAmount)}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-2.5">Receipt</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Challan No.</th>
                  <th className="px-4 py-2.5">Method</th>
                  <th className="px-4 py-2.5 text-right">Fee</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Entered By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lookupResult.transactions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-center text-slate-400">
                      No previous transactions for this CNIC.
                    </td>
                  </tr>
                ) : (
                  lookupResult.transactions.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-2.5 font-mono font-semibold text-[#102a56]">
                        {t.receipt_no}
                      </td>
                      <td className="px-4 py-2.5">{t.transaction_date}</td>
                      <td className="px-4 py-2.5">{t.category_name_snapshot}</td>
                      <td className="px-4 py-2.5 font-mono">{t.challan_number}</td>
                      <td className="px-4 py-2.5">{t.payment_method}</td>
                      <td className="px-4 py-2.5 text-right font-semibold">
                        {formatCurrency(t.fee_amount)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            t.status === "ACTIVE"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">{t.entered_by_name}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Licence Fee Submission"
        description={`Save ${rows.length} fee transaction(s) for ${applicantName} (${cnic}) totaling ${formatCurrency(totalFee)}?`}
        confirmLabel="Confirm & Save"
        loading={submitting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmSave}
      />
    </div>
  );
}

export default function DataEntryPage() {
  return (
    <AppShell
      title="Licence Fee Data Entry"
      subtitle="Enter applicant CNIC, search history, and record multi-category challan fees"
    >
      <DataEntryContent />
    </AppShell>
  );
}
