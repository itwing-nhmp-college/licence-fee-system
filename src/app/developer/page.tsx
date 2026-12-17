"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Copy,
  Database,
  ExternalLink,
  FolderPlus,
  HardDrive,
  LogOut,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  Unplug,
  UserPlus,
  Wrench,
} from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import type {
  AuthenticatedDeveloper,
  SafeDbConfig,
  SafeGoogleDriveConfig,
} from "@/lib/types";

interface BackupLogItem {
  id: number;
  trigger_type: "MANUAL" | "DAILY_AUTO" | "CLI";
  file_name: string;
  file_size_bytes: number;
  drive_folder_id: string;
  drive_file_id: string | null;
  drive_web_view_link: string | null;
  status: "SUCCESS" | "FAILED";
  error_message: string | null;
  triggered_by_developer: string | null;
  started_at: string;
  completed_at: string | null;
}

interface LiveStatus {
  connected: boolean;
  serverVersion: string | null;
  databaseExists: boolean;
  tablesInitialized: boolean;
  tableCount: number;
  message: string;
}

export default function DeveloperPortalPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [developer, setDeveloper] = useState<AuthenticatedDeveloper | null>(null);
  const [safeConfig, setSafeConfig] = useState<SafeDbConfig | null>(null);
  const [liveStatus, setLiveStatus] = useState<LiveStatus | null>(null);
  const [hasUsers, setHasUsers] = useState(true);

  // DB Config Form
  const [host, setHost] = useState("127.0.0.1");
  const [port, setPort] = useState("3306");
  const [database, setDatabase] = useState("licence_fee_db");
  const [user, setUser] = useState("root");
  const [password, setPassword] = useState("");
  const [keepExistingPassword, setKeepExistingPassword] = useState(true);

  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [initializing, setInitializing] = useState(false);

  // Initial Super Admin Provisioning Form
  const [adminFullName, setAdminFullName] = useState("");
  const [adminUsername, setAdminUsername] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPhone, setAdminPhone] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  // Google Drive Backup State
  const [gdriveConfig, setGdriveConfig] = useState<SafeGoogleDriveConfig | null>(null);
  const [backupLogs, setBackupLogs] = useState<BackupLogItem[]>([]);
  const [folderUrlOrId, setFolderUrlOrId] = useState("");
  const [gdriveClientId, setGdriveClientId] = useState("");
  const [gdriveClientSecret, setGdriveClientSecret] = useState("");
  const [keepExistingSecret, setKeepExistingSecret] = useState(true);
  const [dailyEnabled, setDailyEnabled] = useState(false);
  const [dailyTime, setDailyTime] = useState("02:00");
  const [retentionCount, setRetentionCount] = useState("30");
  const [mysqldumpPath, setMysqldumpPath] = useState("");
  const [redirectUriHint, setRedirectUriHint] = useState("");

  const [savingGdrive, setSavingGdrive] = useState(false);
  const [connectingGdrive, setConnectingGdrive] = useState(false);
  const [testingFolder, setTestingFolder] = useState(false);
  const [backingUpNow, setBackingUpNow] = useState(false);

  const loadSession = useCallback(async () => {
    try {
      const res = await fetch("/api/developer/session", { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/developer/login");
        return;
      }
      const json = await res.json();
      if (json.success) {
        setDeveloper(json.data.developer);
        const cfg: SafeDbConfig = json.data.dbConfig;
        setSafeConfig(cfg);
        setLiveStatus(json.data.liveStatus);
        setHost(cfg.host);
        setPort(String(cfg.port));
        setDatabase(cfg.database);
        setUser(cfg.user);
        setKeepExistingPassword(cfg.hasPassword);

        if (json.data.gdriveConfig) {
          const gd: SafeGoogleDriveConfig = json.data.gdriveConfig;
          setGdriveConfig(gd);
          setFolderUrlOrId(gd.folderUrlOrId || "");
          setGdriveClientId(gd.clientId || "");
          setKeepExistingSecret(gd.hasClientSecret);
          setDailyEnabled(gd.dailyEnabled);
          setDailyTime(gd.dailyTime || "02:00");
          setRetentionCount(String(gd.retentionCount ?? 30));
          setMysqldumpPath(gd.mysqldumpPath || "");
        }
        setBackupLogs(json.data.backupLogs || []);

        const adminCheck = await fetch("/api/developer/bootstrap-admin", { cache: "no-store" });
        const adminJson = await adminCheck.json();
        if (adminJson.success) {
          setHasUsers(Boolean(adminJson.data.hasUsers));
        }
      }
    } catch {
      showToast("Failed to load developer session.", "error");
    } finally {
      setLoading(false);
    }
  }, [router, showToast]);

  useEffect(() => {
    setRedirectUriHint(`${window.location.origin}/api/developer/gdrive/callback`);
    const sp = new URLSearchParams(window.location.search);
    const gdriveStatus = sp.get("gdrive");
    const gdriveEmail = sp.get("gdrive_email");
    const gdriveError = sp.get("gdrive_error");

    if (gdriveStatus === "connected") {
      showToast(
        gdriveEmail
          ? `Connected Google Drive (${gdriveEmail}) successfully!`
          : "Connected Google Drive successfully!",
        "success"
      );
      window.history.replaceState({}, "", "/developer");
    } else if (gdriveError) {
      showToast(gdriveError, "error");
      window.history.replaceState({}, "", "/developer");
    }

    loadSession();
  }, [loadSession, showToast]);

  const handleTestConnection = async () => {
    setTesting(true);
    try {
      const res = await fetch("/api/developer/db-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          host,
          port: Number(port),
          database,
          user,
          password,
          keepExistingPassword: keepExistingPassword && password.length === 0,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Connection test failed.", "error");
        return;
      }
      setLiveStatus(json.data);
      showToast(
        json.data.connected ? "MySQL connection successful!" : "MySQL connection failed.",
        json.data.connected ? "success" : "error"
      );
    } catch {
      showToast("Error testing connection.", "error");
    } finally {
      setTesting(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/developer/db-config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          host,
          port: Number(port),
          database,
          user,
          password,
          keepExistingPassword: keepExistingPassword && password.length === 0,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to save configuration.", "error");
        return;
      }
      setSafeConfig(json.data.dbConfig);
      setLiveStatus(json.data.liveStatus);
      setPassword("");
      setKeepExistingPassword(json.data.dbConfig.hasPassword);
      showToast("Database configuration encrypted and saved.", "success");
    } catch {
      showToast("Network error saving configuration.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleInitializeDb = async () => {
    setInitializing(true);
    try {
      const res = await fetch("/api/developer/db-init", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to initialize database tables.", "error");
        return;
      }
      showToast(json.message, "success");
      setHasUsers(Boolean(json.data.hasUsers));
      await loadSession();
    } catch {
      showToast("Error initializing database.", "error");
    } finally {
      setInitializing(false);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingAdmin(true);
    try {
      const res = await fetch("/api/developer/bootstrap-admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: adminFullName,
          username: adminUsername,
          email: adminEmail,
          phoneNumber: adminPhone || null,
          password: adminPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to create Super Admin.", "error");
        return;
      }
      showToast("Initial Super Admin created! Users can now log in.", "success");
      setHasUsers(true);
    } catch {
      showToast("Network error creating Super Admin.", "error");
    } finally {
      setCreatingAdmin(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/developer/logout", { method: "POST" });
    showToast("Signed out of Developer Portal.", "info");
    router.replace("/developer/login");
  };

  const handleSaveGdriveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGdrive(true);
    try {
      const res = await fetch("/api/developer/gdrive/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          folderUrlOrId: folderUrlOrId.trim(),
          clientId: gdriveClientId.trim(),
          clientSecret: gdriveClientSecret.trim(),
          keepExistingClientSecret: keepExistingSecret && gdriveClientSecret.trim().length === 0,
          dailyEnabled,
          dailyTime,
          retentionCount: Number(retentionCount || 30),
          mysqldumpPath: mysqldumpPath.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to save Google Drive settings.", "error");
        return;
      }
      setGdriveConfig(json.data);
      setGdriveClientSecret("");
      setKeepExistingSecret(json.data.hasClientSecret);
      showToast(json.message, "success");
    } catch {
      showToast("Network error saving Google Drive settings.", "error");
    } finally {
      setSavingGdrive(false);
    }
  };

  const handleConnectGoogleDrive = async () => {
    setConnectingGdrive(true);
    try {
      const res = await fetch("/api/developer/gdrive/auth-url", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Save Client ID and Secret before connecting.", "error");
        setConnectingGdrive(false);
        return;
      }
      window.location.href = json.data.authUrl;
    } catch {
      showToast("Failed to start Google Drive authorization.", "error");
      setConnectingGdrive(false);
    }
  };

  const handleDisconnectGoogleDrive = async () => {
    try {
      const res = await fetch("/api/developer/gdrive/config", { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to disconnect.", "error");
        return;
      }
      setGdriveConfig(json.data);
      showToast("Google Drive account disconnected.", "info");
    } catch {
      showToast("Network error disconnecting Google Drive.", "error");
    }
  };

  const handleTestDriveFolder = async () => {
    setTestingFolder(true);
    try {
      const res = await fetch("/api/developer/gdrive/test-folder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderUrlOrId: folderUrlOrId.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Drive folder verification failed.", "error");
        return;
      }
      setGdriveConfig(json.data.gdriveConfig);
      showToast(json.message, "success");
    } catch {
      showToast("Network error testing Google Drive folder.", "error");
    } finally {
      setTestingFolder(false);
    }
  };

  const handleCreateDriveFolder = async () => {
    setTestingFolder(true);
    try {
      const res = await fetch("/api/developer/gdrive/test-folder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create-folder",
          folderName: `${database || "licence_fee_db"}-backups`,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to create Drive folder.", "error");
        return;
      }
      setGdriveConfig(json.data.gdriveConfig);
      setFolderUrlOrId(json.data.gdriveConfig.folderUrlOrId);
      showToast(json.message, "success");
    } catch {
      showToast("Network error creating Google Drive folder.", "error");
    } finally {
      setTestingFolder(false);
    }
  };

  const handleBackupNow = async () => {
    setBackingUpNow(true);
    try {
      const res = await fetch("/api/developer/gdrive/backup-now", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Backup failed.", "error");
        await loadSession();
        return;
      }
      setGdriveConfig(json.data.gdriveConfig);
      setBackupLogs(json.data.logs || []);
      showToast(json.message, "success");
    } catch {
      showToast("Network error running database backup.", "error");
    } finally {
      setBackingUpNow(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-slate-200 text-sm">
        Loading Developer Portal...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-slate-950 text-white border-b border-slate-800 px-6 py-4">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/20 flex items-center justify-center">
              <Database className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <h1 className="text-base font-bold">Developer Portal — Database & System Setup</h1>
              <p className="text-xs text-slate-400">
                Signed in as {developer?.fullName} (@{developer?.username})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
            >
              Go to User Login
            </Link>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-xs font-medium text-red-200"
            >
              <LogOut className="w-3.5 h-3.5" /> Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6 space-y-6">
        {/* Live Connection Status Card */}
        <div
          className={`rounded-xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            liveStatus?.connected
              ? "bg-emerald-50 border-emerald-200"
              : "bg-amber-50 border-amber-200"
          }`}
        >
          <div className="flex items-start gap-3">
            {liveStatus?.connected ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                MySQL Connection Status:{" "}
                {liveStatus?.connected ? "Connected" : "Disconnected / Unconfigured"}
              </h2>
              <p className="text-xs text-slate-700 mt-0.5">{liveStatus?.message}</p>
              {safeConfig?.updatedAt && (
                <p className="text-[11px] text-slate-500 mt-1">
                  Last saved: {new Date(safeConfig.updatedAt).toLocaleString()} | Credentials
                  encrypted at rest with AES-256-GCM
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadSession}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh Status
            </button>
            <button
              type="button"
              onClick={handleInitializeDb}
              disabled={initializing || !safeConfig?.configured}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#102a56] hover:bg-[#1e3a8a] text-white text-xs font-semibold disabled:opacity-50"
            >
              <Wrench className="w-3.5 h-3.5" />
              {initializing ? "Initializing..." : "Initialize Database Tables"}
            </button>
          </div>
        </div>

        {/* MySQL Configuration Form */}
        <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Server className="w-5 h-5 text-[#102a56]" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  MySQL Connection Configuration
                </h2>
                <p className="text-xs text-slate-500">
                  Passwords are encrypted before storage and never returned to the browser.
                </p>
              </div>
            </div>
            {safeConfig?.configured && (
              <span className="px-2.5 py-1 rounded-full bg-blue-50 text-[#102a56] text-[11px] font-semibold">
                Configuration Active
              </span>
            )}
          </div>

          <form onSubmit={handleSaveConfig} className="p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Database Host *
                </label>
                <input
                  type="text"
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                  placeholder="127.0.0.1"
                  required
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#102a56]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Database Port *
                </label>
                <input
                  type="number"
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                  placeholder="3306"
                  required
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#102a56]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Database Name *
                </label>
                <input
                  type="text"
                  value={database}
                  onChange={(e) => setDatabase(e.target.value)}
                  placeholder="licence_fee_db"
                  required
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#102a56]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Database Username *
                </label>
                <input
                  type="text"
                  value={user}
                  onChange={(e) => setUser(e.target.value)}
                  placeholder="root"
                  required
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#102a56]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Database Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    safeConfig?.hasPassword
                      ? "•••••••• (leave blank to keep existing)"
                      : "Enter database password"
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#102a56]"
                />
                {safeConfig?.hasPassword && (
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 mt-1.5">
                    <input
                      type="checkbox"
                      checked={keepExistingPassword}
                      onChange={(e) => setKeepExistingPassword(e.target.checked)}
                    />
                    Keep existing encrypted password if blank
                  </label>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4 text-[#102a56]" />
                {testing ? "Testing..." : "Test Connection"}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#102a56] hover:bg-[#1e3a8a] text-white text-sm font-semibold disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {saving
                  ? "Saving..."
                  : safeConfig?.configured
                    ? "Update Configuration"
                    : "Save Configuration"}
              </button>
            </div>
          </form>
        </section>

        {/* Initial Super Admin Creation (only when tables initialized and 0 users exist) */}
        {liveStatus?.tablesInitialized && !hasUsers && (
          <section className="bg-white border border-blue-200 rounded-xl shadow-xs overflow-hidden">
            <div className="px-6 py-4 bg-blue-50/70 border-b border-blue-100 flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-[#102a56]" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Provision Initial Super Admin User
                </h2>
                <p className="text-xs text-slate-600">
                  No application users exist yet. Create the first Super Admin account to enable
                  application sign-in.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateAdmin} className="p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={adminFullName}
                    onChange={(e) => setAdminFullName(e.target.value)}
                    placeholder="Super Administrator"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Username *
                  </label>
                  <input
                    type="text"
                    required
                    value={adminUsername}
                    onChange={(e) => setAdminUsername(e.target.value)}
                    placeholder="superadmin"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@licence.gov.pk"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={adminPhone}
                    onChange={(e) => setAdminPhone(e.target.value)}
                    placeholder="0300-1234567"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Password * (minimum 8 chars, letters + numbers)
                  </label>
                  <input
                    type="password"
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Strong password"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={creatingAdmin}
                  className="px-5 py-2 rounded-lg bg-[#102a56] hover:bg-[#1e3a8a] text-white text-sm font-semibold disabled:opacity-50"
                >
                  {creatingAdmin ? "Creating..." : "Create Super Admin"}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Google Drive Daily Backup Configuration */}
        <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <HardDrive className="w-5 h-5 text-[#102a56]" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Google Drive Database Backup (.sql.gz via OAuth 2.0)
                </h2>
                <p className="text-xs text-slate-500">
                  Assign a Google Drive folder link for manual and scheduled daily compressed
                  MySQL backups.
                </p>
              </div>
            </div>

            {gdriveConfig?.connected ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Connected{gdriveConfig.connectedEmail ? `: ${gdriveConfig.connectedEmail}` : ""}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-800 text-xs font-semibold">
                <AlertCircle className="w-3.5 h-3.5" />
                Not Connected
              </span>
            )}
          </div>

          <div className="p-6 space-y-5">
            {/* Setup Guide Box */}
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 text-xs text-slate-700 space-y-2">
              <p className="font-bold text-slate-900">
                Google Cloud OAuth 2.0 Setup Guide (Localhost & Production):
              </p>
              <ol className="list-decimal ml-4 space-y-1">
                <li>
                  In Google Cloud Console, enable <strong>Google Drive API</strong>.
                </li>
                <li>
                  Under <strong>Google Auth Platform &rarr; Audience</strong>:
                  <ul className="list-disc ml-5 mt-0.5 space-y-0.5 text-slate-600">
                    <li>
                      <strong>Local-only (no public domain):</strong> Keep Publishing Status as{" "}
                      <strong>Testing</strong> and add your <code>@gmail.com</code> under{" "}
                      <strong>Test users</strong> (no Privacy Policy/domain required; click{" "}
                      <em>Reconnect Google Drive</em> once every 7 days).
                    </li>
                    <li>
                      <strong>No 7-day expiry (Deploy legal pages to Vercel):</strong> Deploy this
                      project to Vercel (<code>https://your-app.vercel.app</code>), then in Branding
                      set:
                      <div className="mt-1 space-y-0.5 font-mono text-[11px] text-slate-700">
                        <div>Home page: https://your-app.vercel.app/home</div>
                        <div>Privacy policy: https://your-app.vercel.app/privacy-policy</div>
                        <div>Terms: https://your-app.vercel.app/terms</div>
                        <div>Authorized domain 1: your-app.vercel.app</div>
                      </div>
                      Then switch Publishing Status to <strong>In Production</strong> (personal use
                      &lt;100 users works by clicking <em>Advanced &rarr; Go to app</em> once).
                    </li>
                  </ul>
                </li>
                <li>
                  Create an <strong>OAuth Client ID (Web application)</strong> and add this exact
                  Authorized Redirect URI:
                  <div className="mt-1 flex items-center gap-2">
                    <code className="px-2 py-1 rounded bg-white border border-slate-300 font-mono text-[11px] text-[#102a56] break-all">
                      {redirectUriHint || "http://localhost:3000/api/developer/gdrive/callback"}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(redirectUriHint);
                        showToast("Redirect URI copied!", "info");
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold"
                    >
                      <Copy className="w-3 h-3" /> Copy
                    </button>
                  </div>
                </li>
                <li>
                  Paste your <strong>Drive Folder Link</strong>, <strong>Client ID</strong>, and{" "}
                  <strong>Client Secret</strong> below, click <strong>Save Drive Settings</strong>,
                  then click <strong>Connect Google Drive</strong>.
                </li>
              </ol>
            </div>

            {gdriveConfig?.lastBackupStatus && gdriveConfig.lastBackupStatus !== "NEVER" && (
              <div
                className={`p-3.5 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  gdriveConfig.lastBackupStatus === "SUCCESS"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-red-50 border-red-200 text-red-900"
                }`}
              >
                <div>
                  <strong>Last Backup ({gdriveConfig.lastBackupStatus}):</strong>{" "}
                  {gdriveConfig.lastBackupMessage}
                </div>
                {gdriveConfig.lastBackupAt && (
                  <span className="text-[11px] opacity-80">
                    {new Date(gdriveConfig.lastBackupAt).toLocaleString()}
                  </span>
                )}
              </div>
            )}

            <form onSubmit={handleSaveGdriveConfig} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Google Drive Folder Link or Folder ID *
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      required
                      value={folderUrlOrId}
                      onChange={(e) => setFolderUrlOrId(e.target.value)}
                      placeholder="https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp..."
                      className="flex-1 min-w-[240px] px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#102a56]"
                    />
                    {gdriveConfig?.connected && (
                      <>
                        <button
                          type="button"
                          onClick={handleTestDriveFolder}
                          disabled={testingFolder}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-[#102a56]" />
                          {testingFolder ? "Checking..." : "Test Folder"}
                        </button>
                        <button
                          type="button"
                          onClick={handleCreateDriveFolder}
                          disabled={testingFolder}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <FolderPlus className="w-3.5 h-3.5 text-[#102a56]" />
                          New Drive Folder
                        </button>
                      </>
                    )}
                  </div>
                  {gdriveConfig?.folderId && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      Parsed Folder ID:{" "}
                      <code className="font-mono text-slate-700">{gdriveConfig.folderId}</code>
                      {gdriveConfig.folderName ? ` (${gdriveConfig.folderName})` : ""}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Google OAuth Client ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={gdriveClientId}
                    onChange={(e) => setGdriveClientId(e.target.value)}
                    placeholder="1234567890-xxxx.apps.googleusercontent.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#102a56]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Google OAuth Client Secret *
                  </label>
                  <input
                    type="password"
                    value={gdriveClientSecret}
                    onChange={(e) => setGdriveClientSecret(e.target.value)}
                    placeholder={
                      gdriveConfig?.hasClientSecret
                        ? "•••••••• (leave blank to keep existing)"
                        : "Enter OAuth Client Secret"
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#102a56]"
                  />
                  {gdriveConfig?.hasClientSecret && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 mt-1.5">
                      <input
                        type="checkbox"
                        checked={keepExistingSecret}
                        onChange={(e) => setKeepExistingSecret(e.target.checked)}
                      />
                      Keep existing encrypted Client Secret if blank
                    </label>
                  )}
                </div>

                <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <input
                    id="dailyEnabled"
                    type="checkbox"
                    checked={dailyEnabled}
                    onChange={(e) => setDailyEnabled(e.target.checked)}
                    className="rounded border-slate-300 text-[#102a56]"
                  />
                  <label htmlFor="dailyEnabled" className="text-xs font-semibold text-slate-800">
                    Enable Automatic Daily Backup (runs once per day after scheduled time while
                    server is running, or via <code>npm run db:backup</code>)
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      Daily Time (24h)
                    </label>
                    <input
                      type="time"
                      value={dailyTime}
                      onChange={(e) => setDailyTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      Keep Last N Backups
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="365"
                      value={retentionCount}
                      onChange={(e) => setRetentionCount(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Optional mysqldump Path (leave blank to use built-in Node.js SQL exporter)
                  </label>
                  <input
                    type="text"
                    value={mysqldumpPath}
                    onChange={(e) => setMysqldumpPath(e.target.value)}
                    placeholder="C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {gdriveConfig?.configured && (
                    <button
                      type="button"
                      onClick={handleConnectGoogleDrive}
                      disabled={connectingGdrive}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-blue-300 bg-blue-50 text-[#102a56] text-xs font-semibold hover:bg-blue-100 disabled:opacity-50"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      {connectingGdrive
                        ? "Redirecting..."
                        : gdriveConfig.connected
                          ? "Reconnect Google Drive"
                          : "Connect Google Drive"}
                    </button>
                  )}
                  {gdriveConfig?.connected && (
                    <button
                      type="button"
                      onClick={handleDisconnectGoogleDrive}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100"
                    >
                      <Unplug className="w-3.5 h-3.5" /> Disconnect
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingGdrive}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingGdrive ? "Saving..." : "Save Drive Settings"}
                  </button>
                  <button
                    type="button"
                    onClick={handleBackupNow}
                    disabled={
                      backingUpNow || !gdriveConfig?.connected || !liveStatus?.connected
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#102a56] hover:bg-[#1e3a8a] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    {backingUpNow ? "Uploading Backup..." : "Backup Now"}
                  </button>
                </div>
              </div>
            </form>

            {/* Backup Logs History */}
            <div className="pt-2 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Recent Google Drive Backup History
              </h3>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 uppercase text-[11px]">
                    <tr>
                      <th className="px-3 py-2">Started At</th>
                      <th className="px-3 py-2">Trigger</th>
                      <th className="px-3 py-2">Backup File</th>
                      <th className="px-3 py-2 text-right">Size</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Drive Link / Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {backupLogs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                          No Google Drive backups recorded yet.
                        </td>
                      </tr>
                    ) : (
                      backupLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="px-3 py-2 whitespace-nowrap">{log.started_at}</td>
                          <td className="px-3 py-2 font-mono">{log.trigger_type}</td>
                          <td className="px-3 py-2 font-mono">{log.file_name}</td>
                          <td className="px-3 py-2 text-right">
                            {log.file_size_bytes > 0
                              ? `${(log.file_size_bytes / 1024).toFixed(1)} KB`
                              : "—"}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                log.status === "SUCCESS"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-red-50 text-red-700"
                              }`}
                            >
                              {log.status}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            {log.drive_web_view_link ? (
                              <a
                                href={log.drive_web_view_link}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[#102a56] font-semibold hover:underline"
                              >
                                Open in Drive <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : (
                              <span className="text-red-600">{log.error_message || "—"}</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
