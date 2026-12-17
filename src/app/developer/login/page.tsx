"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Database, Key, Lock, ShieldAlert, User } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";

export default function DeveloperLoginPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [checkingBootstrap, setCheckingBootstrap] = useState(true);
  const [hasDeveloper, setHasDeveloper] = useState(true);
  const [tokenHint, setTokenHint] = useState<string | null>(null);

  // Login state
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Bootstrap state
  const [bootstrapToken, setBootstrapToken] = useState("");
  const [devFullName, setDevFullName] = useState("");
  const [devUsername, setDevUsername] = useState("");
  const [devEmail, setDevEmail] = useState("");
  const [devPassword, setDevPassword] = useState("");
  const [devConfirmPassword, setDevConfirmPassword] = useState("");

  const loadBootstrapState = async () => {
    try {
      const res = await fetch("/api/developer/bootstrap", { cache: "no-store" });
      const json = await res.json();
      if (json.success) {
        setHasDeveloper(Boolean(json.data.hasDeveloper));
        setTokenHint(json.data.tokenLocationHint);
      }
    } catch {
      // ignore
    } finally {
      setCheckingBootstrap(false);
    }
  };

  useEffect(() => {
    loadBootstrapState();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/developer/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.error?.message || "Developer authentication failed.");
        return;
      }
      showToast("Developer session authenticated.", "success");
      router.replace("/developer");
    } catch {
      setErrorMsg("Network error during developer login.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (devPassword !== devConfirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/developer/bootstrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bootstrapToken: bootstrapToken.trim(),
          fullName: devFullName.trim(),
          username: devUsername.trim(),
          email: devEmail.trim(),
          password: devPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.error?.message || "Developer bootstrap failed.");
        return;
      }
      showToast("Initial developer account created. Please sign in.", "success");
      setUsername(devUsername.trim());
      setHasDeveloper(true);
    } catch {
      setErrorMsg("Network error during bootstrap.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden">
        <div className="bg-slate-950 px-6 py-6 text-white flex items-center gap-3 border-b border-slate-800">
          <div className="w-11 h-11 rounded-xl bg-sky-500/20 flex items-center justify-center">
            <Database className="w-6 h-6 text-sky-400" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight">Developer & Infrastructure Portal</h1>
            <p className="text-xs text-slate-400">
              {hasDeveloper
                ? "Isolated Developer Authentication"
                : "Secure First-Time Developer Bootstrap"}
            </p>
          </div>
        </div>

        {checkingBootstrap ? (
          <div className="p-8 text-center text-sm text-slate-500">Checking developer vault...</div>
        ) : !hasDeveloper ? (
          <form onSubmit={handleBootstrap} className="p-6 space-y-3.5">
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">No developer account exists yet.</p>
                <p className="mt-0.5 text-amber-800">
                  {tokenHint || "Provide the server bootstrap token or run npm run dev:bootstrap."}
                </p>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Bootstrap Token *
              </label>
              <div className="relative">
                <Key className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bootstrapToken}
                  onChange={(e) => setBootstrapToken(e.target.value)}
                  placeholder="Token from .env or data/bootstrap-token.txt"
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  value={devFullName}
                  onChange={(e) => setDevFullName(e.target.value)}
                  placeholder="Lead Developer"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Username *
                </label>
                <input
                  type="text"
                  value={devUsername}
                  onChange={(e) => setDevUsername(e.target.value)}
                  placeholder="sysdev"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Email (optional)
              </label>
              <input
                type="email"
                value={devEmail}
                onChange={(e) => setDevEmail(e.target.value)}
                placeholder="dev@organization.gov.pk"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Password *
                </label>
                <input
                  type="password"
                  value={devPassword}
                  onChange={(e) => setDevPassword(e.target.value)}
                  placeholder="Min 8 chars + digits"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Confirm *
                </label>
                <input
                  type="password"
                  value={devConfirmPassword}
                  onChange={(e) => setDevConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? "Creating Developer..." : "Create Developer Account"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="p-6 space-y-4">
            {errorMsg && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Developer Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Developer username"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Developer Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Developer password"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? "Authenticating..." : "Sign In to Developer Portal"}
            </button>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <Link
                href="/login"
                className="inline-flex items-center gap-1 text-slate-600 hover:text-[#102a56] font-medium"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Application User Login
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
