import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export default function TermsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <Link href="/home" className="flex items-center gap-2 text-sm font-bold text-[#102a56]">
            <ShieldCheck className="w-5 h-5" />
            Licence Fee Collection Management System
          </Link>
          <nav className="flex items-center gap-4 text-xs font-semibold">
            <Link href="/home" className="text-slate-600 hover:text-[#102a56]">
              Home
            </Link>
            <Link href="/privacy-policy" className="text-slate-600 hover:text-[#102a56]">
              Privacy Policy
            </Link>
            <Link href="/terms" className="text-[#102a56]">
              Terms of Service
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 py-10 px-4">
        <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-xs p-8 space-y-6">
          <div className="border-b border-slate-200 pb-4">
            <h1 className="text-2xl font-bold text-[#102a56]">Terms of Service</h1>
            <p className="text-xs text-slate-500 mt-1">
              Last Updated: December 2026 &mdash; Licence Fee Collection Management System
            </p>
          </div>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-semibold text-slate-900">1. Authorized Administrative Use</h2>
            <p>
              This application is intended strictly for authorized staff, administrators, and
              system developers managing licence fee records, challan reporting, and database
              backups. Unauthorized access or misuse of applicant records is prohibited.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-semibold text-slate-900">2. Auditability &amp; Financial Records</h2>
            <p>
              All fee transactions, edits, and void actions are permanently logged with user
              attribution and audit reasons. Voided records remain preserved for audit inspection and
              are excluded from active collection totals.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-semibold text-slate-900">3. Google Drive Backup Integration</h2>
            <p>
              By connecting a Google Drive account in the Developer Portal, the system developer
              authorizes the application to upload compressed MySQL backups to the specified folder
              and apply the configured backup retention count. The software is provided &ldquo;as
              is&rdquo; and administrators should periodically verify backup restoration integrity.
            </p>
          </section>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-4">
              <Link href="/home" className="text-[#102a56] font-semibold hover:underline">
                Application Home
              </Link>
              <Link href="/privacy-policy" className="text-[#102a56] font-semibold hover:underline">
                Privacy Policy
              </Link>
            </div>
            <Link href="/login" className="text-slate-600 hover:text-[#102a56]">
              Staff Sign In
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
