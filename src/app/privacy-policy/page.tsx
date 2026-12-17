import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export default function PrivacyPolicyPage() {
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
            <Link href="/privacy-policy" className="text-[#102a56]">
              Privacy Policy
            </Link>
            <Link href="/terms" className="text-slate-600 hover:text-[#102a56]">
              Terms of Service
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 py-10 px-4">
        <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-xs p-8 space-y-6">
          <div className="border-b border-slate-200 pb-4">
            <h1 className="text-2xl font-bold text-[#102a56]">Privacy Policy</h1>
            <p className="text-xs text-slate-500 mt-1">
              Last Updated: December 2026 &mdash; Licence Fee Collection Management System
            </p>
          </div>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-semibold text-slate-900">
              1. Overview &amp; Scope
            </h2>
            <p>
              The Licence Fee Collection Management System is an administrative revenue-record
              application. This Privacy Policy explains how Google user data is accessed, used,
              stored, and protected when an authorized developer connects a Google account inside
              the Developer Portal for automated database backups.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-semibold text-slate-900">
              2. Google Data Accessed &amp; How It Is Used
            </h2>
            <ul className="list-disc ml-5 space-y-1.5">
              <li>
                <strong>Google Account Email (<code>userinfo.email</code>):</strong> Retrieved solely
                to display the connected Google Drive account address inside the Developer Portal.
              </li>
              <li>
                <strong>Google Drive (<code>drive</code>):</strong> Used strictly to verify the
                target backup folder configured by the developer, upload compressed MySQL database
                backups (<code>.sql.gz</code>) into that folder, and delete older backups generated
                by this application when the configured retention limit is exceeded.
              </li>
              <li>
                <strong>No Other Files Modified:</strong> The application does not read, index,
                share, or modify unrelated personal files in your Google Drive.
              </li>
            </ul>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-semibold text-slate-900">
              3. Data Storage &amp; Security
            </h2>
            <p>
              OAuth 2.0 Client Secrets and Refresh Tokens are encrypted at rest using AES-256-GCM in
              the server&apos;s local encrypted configuration vault and are never returned to client
              browsers. Authentication cookies are HTTP-only and signed with server-side JWT
              secrets.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-semibold text-slate-900">
              4. Google API Services User Data Policy (Limited Use)
            </h2>
            <p>
              The Licence Fee Collection Management System&apos;s use and transfer to any other app
              of information received from Google APIs adheres to the Google API Services User Data
              Policy, including the Limited Use requirements. Google user data is never sold, rented,
              used for advertising, or shared with third parties.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-semibold text-slate-900">
              5. Revoking Access &amp; Deletion
            </h2>
            <p>
              You can disconnect Google Drive access at any time by clicking{" "}
              <strong>Disconnect</strong> in the Developer Portal or by removing the application&apos;s
              permissions from your Google Account Security Settings. Disconnecting immediately
              clears the stored OAuth refresh token from the local vault.
            </p>
          </section>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-4">
              <Link href="/home" className="text-[#102a56] font-semibold hover:underline">
                Application Home
              </Link>
              <Link href="/terms" className="text-[#102a56] font-semibold hover:underline">
                Terms of Service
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
