"use client";

import React, { useEffect, useState } from "react";
import { Save, Shield, UserCheck } from "lucide-react";
import { AppShell, useAppSession } from "@/components/ui/AppShell";
import { useToast } from "@/components/ui/ToastProvider";

function ProfileContent() {
  const { user, settings, refreshSession, hasPermission } = useAppSession();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(user?.fullName || "");
  const [email, setEmail] = useState(user?.email || "");
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Organization Settings
  const [orgName, setOrgName] = useState(settings.organization_name || "");
  const [orgSubtitle, setOrgSubtitle] = useState(settings.organization_subtitle || "");
  const [currencySymbol, setCurrencySymbol] = useState(settings.currency_symbol || "Rs.");
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setEmail(user.email);
      setPhoneNumber(user.phoneNumber || "");
    }
    setOrgName(settings.organization_name || "");
    setOrgSubtitle(settings.organization_subtitle || "");
    setCurrencySymbol(settings.currency_symbol || "Rs.");
  }, [user, settings]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const payload: Record<string, unknown> = {
        fullName: fullName.trim(),
        email: email.trim(),
        phoneNumber: phoneNumber.trim() || null,
      };
      if (newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to update profile.", "error");
        return;
      }
      showToast(json.message, "success");
      setCurrentPassword("");
      setNewPassword("");
      await refreshSession();
    } catch {
      showToast("Network error updating profile.", "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organization_name: orgName.trim(),
          organization_subtitle: orgSubtitle.trim(),
          currency_symbol: currencySymbol.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.error?.message || "Failed to save settings.", "error");
        return;
      }
      showToast("Organization settings updated.", "success");
      await refreshSession();
    } catch {
      showToast("Network error saving settings.", "error");
    } finally {
      setSavingSettings(false);
    }
  };

  if (!user) return null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
          <UserCheck className="w-5 h-5 text-[#102a56]" />
          <h2 className="text-sm font-bold text-slate-900">My Account & Password</h2>
        </div>

        <form onSubmit={handleSaveProfile} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Username</label>
              <input
                type="text"
                readOnly
                value={user.username}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Phone Number</label>
              <input
                type="text"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-3">
            <h3 className="text-xs font-bold uppercase text-slate-500">
              Change Password (optional)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (8+ chars)"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#102a56] hover:bg-[#1e3a8a] text-white text-xs font-semibold disabled:opacity-50"
            >
              <Save className="w-4 h-4" /> {savingProfile ? "Saving..." : "Update Profile"}
            </button>
          </div>
        </form>
      </section>

      <div className="space-y-6">
        <section className="bg-white border border-slate-200 rounded-xl shadow-xs p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-[#102a56]" />
            <h2 className="text-sm font-bold text-slate-900">Role & Assigned Permissions</h2>
          </div>
          <p className="text-xs text-slate-600">
            Assigned Role:{" "}
            <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#102a56] font-bold">
              {user.roleName}
            </span>
          </p>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {user.permissions.map((perm) => (
              <span
                key={perm}
                className="px-2 py-1 rounded bg-slate-100 text-slate-700 font-mono text-[11px]"
              >
                {perm}
              </span>
            ))}
          </div>
        </section>

        {hasPermission("settings:manage") && (
          <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">Organization & Report Branding</h2>
            </div>
            <form onSubmit={handleSaveSettings} className="p-6 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Organization Name
                </label>
                <input
                  type="text"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Report Subtitle
                </label>
                <input
                  type="text"
                  required
                  value={orgSubtitle}
                  onChange={(e) => setOrgSubtitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Currency Prefix
                </label>
                <input
                  type="text"
                  required
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-4 py-2 rounded-lg bg-[#102a56] hover:bg-[#1e3a8a] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {savingSettings ? "Saving..." : "Save Organization Settings"}
                </button>
              </div>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <AppShell title="Profile & Settings" subtitle="Manage account security and system branding">
      <ProfileContent />
    </AppShell>
  );
}
