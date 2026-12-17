import Link from "next/link";
import {
  BarChart3,
  Database,
  FileSpreadsheet,
  HardDrive,
  Lock,
  ReceiptText,
  ShieldCheck,
} from "lucide-react";

export default function PublicHomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Navigation */}
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#102a56] text-white flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <div className="text-sm font-bold text-[#102a56]">
                Licence Fee Collection Management System
              </div>
              <div className="text-[11px] text-slate-500">
                Revenue Accounting, Reporting &amp; Backup Portal
              </div>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-4 text-xs font-semibold">
            <Link href="/home" className="text-[#102a56]">
              Home
            </Link>
            <Link href="/privacy-policy" className="text-slate-600 hover:text-[#102a56]">
              Privacy Policy
            </Link>
            <Link href="/terms" className="text-slate-600 hover:text-[#102a56]">
              Terms of Service
            </Link>
            <Link
              href="/login"
              className="px-3.5 py-2 rounded-lg bg-[#102a56] text-white hover:bg-[#1e3a8a]"
            >
              Staff Sign In
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 max-w-5xl mx-auto w-full px-6 py-12 space-y-10">
        <section className="bg-white border border-slate-200 rounded-2xl shadow-xs p-8 space-y-4">
          <span className="inline-block px-3 py-1 rounded-full bg-blue-50 text-[#102a56] text-xs font-semibold">
            Official Administrative Platform
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Licence Fee Collection Management System
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
            A secure, role-based web platform for recording driving and transport licence challan
            fees, managing applicant records by CNIC, generating official Excel and PDF collection
            reports, maintaining immutable financial audit logs, and automating MySQL database
            backups to an authorized Google Drive folder.
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="px-4 py-2.5 rounded-lg bg-[#102a56] hover:bg-[#1e3a8a] text-white text-xs font-semibold"
            >
              Application Login
            </Link>
            <Link
              href="/developer/login"
              className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
            >
              Developer Portal
            </Link>
            <Link
              href="/privacy-policy"
              className="px-4 py-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
            >
              Read Privacy Policy
            </Link>
          </div>
        </section>

        {/* Core Capabilities */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <ReceiptText className="w-6 h-6 text-[#102a56]" />
            <h2 className="text-sm font-bold text-slate-900">Atomic Fee Data Entry</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Lookup applicants by Pakistani CNIC, select multiple active licence categories, and
              save challan entries inside atomic MySQL transactions.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <BarChart3 className="w-6 h-6 text-[#102a56]" />
            <h2 className="text-sm font-bold text-slate-900">Real-Time Analytics &amp; Reports</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Daily category-grouped collection sheets, date-to-date ledgers, user productivity
              reports, and full transaction audit trails.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <FileSpreadsheet className="w-6 h-6 text-[#102a56]" />
            <h2 className="text-sm font-bold text-slate-900">Excel, PDF &amp; Print Ready</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Export formatted reports directly to Excel (.xlsx) and PDF with automatic category
              subtotals and grand totals.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <Lock className="w-6 h-6 text-[#102a56]" />
            <h2 className="text-sm font-bold text-slate-900">Role-Based Access Control</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Separate permissions for Super Admin, Admin, Data Entry Operator, and Report Viewer,
              plus an isolated Developer Portal.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <Database className="w-6 h-6 text-[#102a56]" />
            <h2 className="text-sm font-bold text-slate-900">Encrypted Credential Vault</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Database and Google OAuth credentials are encrypted at rest with AES-256-GCM and never
              exposed to client browsers.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <HardDrive className="w-6 h-6 text-[#102a56]" />
            <h2 className="text-sm font-bold text-slate-900">Google Drive Daily Backups</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Generates compressed MySQL backups (.sql.gz) and uploads them via OAuth 2.0 solely to
              the developer-assigned Google Drive backup folder.
            </p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 px-6 py-5">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>Licence Fee Collection Management System</span>
          <div className="flex items-center gap-4">
            <Link href="/home" className="hover:text-[#102a56]">
              Home
            </Link>
            <Link href="/privacy-policy" className="hover:text-[#102a56] font-semibold text-slate-700">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-[#102a56] font-semibold text-slate-700">
              Terms of Service
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
