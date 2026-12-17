import Link from "next/link";

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-slate-50 py-12 px-4">
      <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-xs p-8 space-y-6">
        <div className="border-b border-slate-200 pb-4">
          <h1 className="text-2xl font-bold text-[#102a56]">Privacy Policy</h1>
          <p className="text-xs text-slate-500 mt-1">
            Licence Fee Collection Management System — Automated Database Backup Module
          </p>
        </div>

        <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
          <h2 className="text-base font-semibold text-slate-900">1. Purpose of Google Drive Access</h2>
          <p>
            This application connects to Google Drive solely when authorized by an authenticated
            system developer to upload compressed MySQL database backup archives (<code>.sql.gz</code>)
            into the specific Google Drive folder configured in the Developer Portal.
          </p>
        </section>

        <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
          <h2 className="text-base font-semibold text-slate-900">2. Data Accessed & Stored</h2>
          <ul className="list-disc ml-5 space-y-1">
            <li>
              <strong>Google Account Email:</strong> Displayed in the Developer Portal to confirm
              which Google account is connected.
            </li>
            <li>
              <strong>Google Drive Folder & Backup Files:</strong> Used exclusively to verify the
              configured target backup folder, upload database backups, and enforce the configured
              retention count on files created by this application.
            </li>
            <li>
              <strong>Credential Security:</strong> OAuth Client Secrets and Refresh Tokens are
              encrypted at rest using AES-256-GCM on the local server and are never exposed to the
              browser or third parties.
            </li>
          </ul>
        </section>

        <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
          <h2 className="text-base font-semibold text-slate-900">3. Data Sharing & Retention</h2>
          <p>
            No Google user data or database backup content is shared, sold, or transmitted to any
            external service other than your own authorized Google Drive account. You may revoke
            access at any time from the Developer Portal (<strong>Disconnect</strong>) or from your
            Google Account security settings.
          </p>
        </section>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
          <Link href="/terms" className="text-[#102a56] font-semibold hover:underline">
            Terms of Service
          </Link>
          <Link href="/login" className="text-slate-600 hover:text-[#102a56]">
            Return to Application Login
          </Link>
        </div>
      </div>
    </main>
  );
}
