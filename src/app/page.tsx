"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Banknote,
  Calendar,
  CreditCard,
  FolderKanban,
  Info,
  Landmark,
  ReceiptText,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/ui/AppShell";
import {
  CategoryBreakdownChart,
  DailyCollectionChart,
  MonthlyTrendsChart,
  PaymentMethodComparisonChart,
} from "@/components/charts/DashboardCharts";
import { formatCurrency } from "@/lib/client-export";
import { useToast } from "@/components/ui/ToastProvider";

interface DashboardPayload {
  filter: {
    preset: string;
    fromDate: string;
    toDate: string;
    today: string;
  };
  cards: {
    todayTotalCollection: number;
    todayTotalTransactions: number;
    todayTotalApplicants: number;
    periodTotalCollection: number;
    periodTotalTransactions: number;
    periodTotalApplicants: number;
    onlineCollection: number;
    bankCollection: number;
    onlineCount: number;
    bankCount: number;
    activeLicenceCategories: number;
    totalRegisteredApplicants: number;
    voidedInPeriod: number;
  };
  charts: {
    dailySeries: {
      day: string;
      total_amount: number;
      online_amount: number;
      bank_amount: number;
      tx_count: number;
    }[];
    dailySeriesRange: { fromDate: string; toDate: string };
    categoryBreakdown: { category_name: string; total_amount: number; tx_count: number }[];
    monthlyTrends: {
      month_key: string;
      month_label: string;
      total_amount: number;
      tx_count: number;
    }[];
  };
  recentTransactions: {
    id: number;
    receipt_no: string;
    applicant_name: string;
    cnic: string;
    category_name_snapshot: string;
    fee_amount: number;
    challan_number: string;
    payment_method: string;
    transaction_date: string;
    entered_by_name: string;
  }[];
}

function DashboardContent() {
  const { showToast } = useToast();
  const [preset, setPreset] = useState<"today" | "yesterday" | "week" | "month" | "custom">("today");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<DashboardPayload | null>(null);

  const loadDashboard = useCallback(
    async (
      selectedPreset: string,
      customFrom?: string,
      customTo?: string
    ) => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({ preset: selectedPreset });
        if (selectedPreset === "custom" && customFrom && customTo) {
          qs.set("fromDate", customFrom);
          qs.set("toDate", customTo);
        }
        const res = await fetch(`/api/dashboard?${qs.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!res.ok || !json.success) {
          showToast(json.error?.message || "Failed to load dashboard metrics.", "error");
          return;
        }
        setData(json.data);
        if (!customFrom) setFromDate(json.data.filter.fromDate);
        if (!customTo) setToDate(json.data.filter.toDate);
      } catch {
        showToast("Network error loading dashboard.", "error");
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    loadDashboard("today");
  }, [loadDashboard]);

  const handlePresetClick = (next: "today" | "yesterday" | "week" | "month" | "custom") => {
    setPreset(next);
    if (next !== "custom") {
      loadDashboard(next);
    }
  };

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromDate || !toDate) {
      showToast("Please select both From and To dates.", "error");
      return;
    }
    loadDashboard("custom", fromDate, toDate);
  };

  const cards = data?.cards;

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 mr-1">
            <Calendar className="w-4 h-4 text-[#102a56]" /> Period Filter:
          </span>
          {(
            [
              { id: "today", label: "Today" },
              { id: "yesterday", label: "Yesterday" },
              { id: "week", label: "This Week" },
              { id: "month", label: "This Month" },
              { id: "custom", label: "Custom Range" },
            ] as const
          ).map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => handlePresetClick(btn.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                preset === btn.id
                  ? "bg-[#102a56] text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        {preset === "custom" ? (
          <form onSubmit={handleApplyCustom} className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-[#102a56] text-white text-xs font-semibold hover:bg-[#1e3a8a]"
            >
              Apply
            </button>
          </form>
        ) : (
          data && (
            <div className="text-xs text-slate-500 font-medium">
              Showing: <span className="text-slate-900">{data.filter.fromDate}</span> to{" "}
              <span className="text-slate-900">{data.filter.toDate}</span>
            </div>
          )
        )}
      </div>

      {/* 7 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Today&apos;s Total Collection
            </span>
            <div className="p-2 rounded-lg bg-blue-50 text-[#102a56]">
              <Banknote className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">
            {loading ? "..." : formatCurrency(cards?.todayTotalCollection || 0)}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Selected period: {formatCurrency(cards?.periodTotalCollection || 0)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Today&apos;s Transactions
            </span>
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-700">
              <ReceiptText className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">
            {loading ? "..." : cards?.todayTotalTransactions ?? 0}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Selected period: {cards?.periodTotalTransactions ?? 0} active ({cards?.voidedInPeriod ?? 0}{" "}
            voided)
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Today&apos;s Applicants
            </span>
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">
            {loading ? "..." : cards?.todayTotalApplicants ?? 0}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Selected period: {cards?.periodTotalApplicants ?? 0} applicants
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Online Collection
            </span>
            <div className="p-2 rounded-lg bg-sky-50 text-sky-600">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">
            {loading ? "..." : formatCurrency(cards?.onlineCollection || 0)}
          </div>
          <p className="text-xs text-slate-500 mt-1">{cards?.onlineCount ?? 0} online challans</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Bank Collection
            </span>
            <div className="p-2 rounded-lg bg-slate-100 text-[#102a56]">
              <Landmark className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">
            {loading ? "..." : formatCurrency(cards?.bankCollection || 0)}
          </div>
          <p className="text-xs text-slate-500 mt-1">{cards?.bankCount ?? 0} bank challans</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Active Licence Categories
            </span>
            <div className="p-2 rounded-lg bg-amber-50 text-amber-700">
              <FolderKanban className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">
            {loading ? "..." : cards?.activeLicenceCategories ?? 0}
          </div>
          <p className="text-xs text-slate-500 mt-1">Available in data entry</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs sm:col-span-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Total Registered Applicants
            </span>
            <div className="p-2 rounded-lg bg-purple-50 text-purple-700">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between mt-2">
            <div className="text-2xl font-bold text-slate-900">
              {loading ? "..." : cards?.totalRegisteredApplicants ?? 0}
            </div>
            <Link
              href="/reports/applicant-history"
              onClick={(e) => {
                e.preventDefault();
                window.location.href = "/reports/additional?type=applicant-history";
              }}
              className="text-xs font-semibold text-[#102a56] hover:underline"
            >
              Search Applicant History &rarr;
            </Link>
          </div>
          <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
            <Info className="w-3.5 h-3.5 text-slate-400" />
            Totals reflect recorded active challan entries (voided entries excluded).
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Daily Fee Collection</h2>
              <p className="text-xs text-slate-500">
                {data?.charts.dailySeriesRange.fromDate} to {data?.charts.dailySeriesRange.toDate}
              </p>
            </div>
          </div>
          <DailyCollectionChart data={data?.charts.dailySeries || []} />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="mb-3">
            <h2 className="text-sm font-bold text-slate-900">Category-wise Collection</h2>
            <p className="text-xs text-slate-500">Selected period breakdown</p>
          </div>
          <CategoryBreakdownChart data={data?.charts.categoryBreakdown || []} />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="mb-3">
            <h2 className="text-sm font-bold text-slate-900">Payment Method Comparison</h2>
            <p className="text-xs text-slate-500">Online vs Bank challan collections</p>
          </div>
          <PaymentMethodComparisonChart
            onlineAmount={cards?.onlineCollection || 0}
            bankAmount={cards?.bankCollection || 0}
            onlineCount={cards?.onlineCount || 0}
            bankCount={cards?.bankCount || 0}
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="mb-2">
            <h2 className="text-sm font-bold text-slate-900">Monthly Collection Trends</h2>
            <p className="text-xs text-slate-500">Rolling 12-month recorded challan trend</p>
          </div>
          <MonthlyTrendsChart data={data?.charts.monthlyTrends || []} />
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Recent Active Transactions</h2>
            <p className="text-xs text-slate-500">Latest recorded licence fee entries</p>
          </div>
          <Link
            href="/transactions"
            className="text-xs font-semibold text-[#102a56] hover:underline"
          >
            View All Transactions &rarr;
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">Receipt</th>
                <th className="px-4 py-3">Applicant</th>
                <th className="px-4 py-3">CNIC</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Challan No.</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3 text-right">Fee</th>
                <th className="px-4 py-3">Entered By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!data || data.recentTransactions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    No active transactions recorded yet.
                  </td>
                </tr>
              ) : (
                data.recentTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#102a56]">
                      {tx.receipt_no}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{tx.applicant_name}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-600">{tx.cnic}</td>
                    <td className="px-4 py-2.5">{tx.category_name_snapshot}</td>
                    <td className="px-4 py-2.5 font-mono">{tx.challan_number}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          tx.payment_method === "Online"
                            ? "bg-sky-50 text-sky-700"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {tx.payment_method}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-slate-900">
                      {formatCurrency(tx.fee_amount)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{tx.entered_by_name}</td>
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

export default function HomePage() {
  return (
    <AppShell
      title="Executive Dashboard"
      subtitle="Live licence fee collection summary, analytics, and recent activity"
    >
      <DashboardContent />
    </AppShell>
  );
}
