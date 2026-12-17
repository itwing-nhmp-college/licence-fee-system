"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  Ban,
  BarChart2,
  CalendarDays,
  CalendarRange,
  CreditCard,
  FileSearch,
  FileSpreadsheet,
  FolderKanban,
  History,
  Layers,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import { AppShell, useAppSession } from "@/components/ui/AppShell";

const CORE_REPORTS = [
  {
    title: "Daily Fee Collection Report",
    description: "Transactions for a selected date grouped by licence category with subtotals and grand totals.",
    href: "/reports/daily",
    icon: CalendarDays,
  },
  {
    title: "Date-to-Date Collection Report",
    description: "Detailed multi-filter fee ledger between two dates with sorting, pagination, Excel & PDF.",
    href: "/reports/date-range",
    icon: CalendarRange,
  },
  {
    title: "User Performance & Activity Report",
    description: "Operator entry counts (Learner, Renewal, Other), recorded challan totals, and login/logout logs.",
    href: "/reports/user-performance",
    icon: UserCheck,
  },
];

const ADDITIONAL_REPORTS = [
  {
    title: "Category-wise Collection Report",
    type: "category-wise",
    description: "Total fees, Online/Bank split, and applicant counts per licence category.",
    icon: FolderKanban,
  },
  {
    title: "Payment Method Report",
    type: "payment-method",
    description: "Day-by-day comparison of Online vs Bank challan collections.",
    icon: CreditCard,
  },
  {
    title: "User-wise Collection Report",
    type: "user-wise",
    description: "Recorded collection amounts and transaction counts grouped by staff user.",
    icon: Users,
  },
  {
    title: "Daily Summary Report",
    type: "daily-summary",
    description: "Day-by-day summary totals across a date range.",
    icon: BarChart2,
  },
  {
    title: "Monthly Summary Report",
    type: "monthly-summary",
    description: "Month-by-month fee collection summary and method breakdown.",
    icon: TrendingUp,
  },
  {
    title: "Yearly Summary Report",
    type: "yearly-summary",
    description: "Annual fee collection totals and transaction counts.",
    icon: Layers,
  },
  {
    title: "Applicant History Report",
    type: "applicant-history",
    description: "Search applicant by CNIC or name to view complete licence fee history.",
    icon: History,
  },
  {
    title: "Challan Search Report",
    type: "challan-search",
    description: "Lookup transactions by Challan Number or Receipt Number.",
    icon: FileSearch,
  },
  {
    title: "Date-wise Transaction Report",
    type: "date-wise",
    description: "Chronological register of all transactions within selected dates.",
    icon: FileSpreadsheet,
  },
  {
    title: "Cancelled / Void Transaction Report",
    type: "cancelled",
    description: "All voided entries with mandatory cancellation reasons and authorizing admins.",
    icon: Ban,
  },
  {
    title: "Category-wise Transaction Count",
    type: "category-count",
    description: "Active vs Void transaction volume breakdown per licence category.",
    icon: Activity,
  },
  {
    title: "Audit Trail Report",
    type: "audit-trail",
    description: "Complete CREATE, UPDATE, and VOID audit log history.",
    icon: ShieldAlert,
    requiresAudit: true,
  },
];

function ReportsHubContent() {
  const { hasPermission } = useAppSession();

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
          Primary Financial & Performance Reports
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CORE_REPORTS.map((r) => {
            const Icon = r.icon;
            return (
              <Link
                key={r.href}
                href={r.href}
                className="bg-white border border-slate-200 hover:border-[#102a56] rounded-xl p-5 shadow-xs transition-all group"
              >
                <div className="w-10 h-10 rounded-lg bg-blue-50 text-[#102a56] flex items-center justify-center mb-3 group-hover:bg-[#102a56] group-hover:text-white transition-colors">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">{r.title}</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{r.description}</p>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
          Analytical, Search & Audit Reports (12 Essential Reports)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {ADDITIONAL_REPORTS.filter(
            (r) => !r.requiresAudit || hasPermission("audit:view")
          ).map((r) => {
            const Icon = r.icon;
            return (
              <Link
                key={r.type}
                href={`/reports/additional?type=${r.type}`}
                className="bg-white border border-slate-200 hover:border-[#102a56] rounded-xl p-4 shadow-xs transition-all flex items-start gap-3.5"
              >
                <div className="p-2.5 rounded-lg bg-slate-100 text-[#102a56] shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900">{r.title}</h3>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    {r.description}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default function ReportsHubPage() {
  return (
    <AppShell
      title="Reports Center"
      subtitle="Official collection, category, operator performance, and audit reports with Excel & PDF export"
    >
      <ReportsHubContent />
    </AppShell>
  );
}
