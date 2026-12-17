"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, KeyRound, Mail } from "lucide-react";

export default function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resultMsg, setResultMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setResultMsg("");

    if (!identifier.trim()) {
      setErrorMsg("Enter your username or registered email address.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: identifier.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.error?.message || "Failed to process request.");
        return;
      }
      setResultMsg(json.message);
    } catch {
      setErrorMsg("Network error occurred.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
        <div className="bg-[#102a56] px-6 py-6 text-white flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
            <KeyRound className="w-5 h-5 text-sky-300" />
          </div>
          <div>
            <h1 className="text-base font-bold">Password Recovery</h1>
            <p className="text-xs text-sky-200">Request a secure password reset token</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {errorMsg}
            </div>
          )}
          {resultMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 leading-relaxed">
              {resultMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Username or Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g. op.ahmed or ahmed@licence.local"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#102a56]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-[#102a56] hover:bg-[#1e3a8a] text-white text-sm font-semibold disabled:opacity-60"
          >
            {submitting ? "Generating Reset Token..." : "Request Password Reset"}
          </button>

          <div className="pt-2 flex items-center justify-between text-xs">
            <Link
              href="/login"
              className="inline-flex items-center gap-1 text-slate-600 hover:text-[#102a56] font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Login
            </Link>
            <Link href="/reset-password" className="text-[#102a56] font-semibold hover:underline">
              Have a reset token?
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
