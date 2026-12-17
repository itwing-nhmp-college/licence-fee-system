import Link from "next/link";

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-slate-50 py-12 px-4">
      <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-xs p-8 space-y-6">
        <div className="border-b border-slate-200 pb-4">
          <h1 className="text-2xl font-bold text-[#102a56]">Terms of Service</h1>
          <p className="text-xs text-slate-500 mt-1">
            Licence Fee Collection Management System
          </p>
        </div>

        <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
          <h2 className="text-base font-semibold text-slate-900">1. Authorized Use</h2>
          <p>
            This application is an internal administrative and revenue-record management system for
            authorized staff and system developers. All user actions, fee entries, edits, voids, and
            database backups are logged for auditability.
          </p>
        </section>

        <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
          <h2 className="text-base font-semibold text-slate-900">2. Google Drive Backups</h2>
          <p>
            System developers are responsible for ensuring the configured Google Drive folder and
            OAuth credentials belong to an authorized organizational or administrator account and
            that backups are managed in accordance with internal data governance rules.
          </p>
        </section>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
          <Link href="/privacy-policy" className="text-[#102a56] font-semibold hover:underline">
            Privacy Policy
          </Link>
          <Link href="/login" className="text-slate-600 hover:text-[#102a56]">
            Return to Application Login
          </Link>
        </div>
      </div>
    </main>
  );
}
