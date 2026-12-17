"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Database,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  ReceiptText,
  ShieldCheck,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import type { AuthenticatedUser, PermissionCode } from "@/lib/types";
import { useToast } from "./ToastProvider";

interface AppSessionContextValue {
  user: AuthenticatedUser | null;
  settings: Record<string, string>;
  loading: boolean;
  refreshSession: () => Promise<void>;
  hasPermission: (perm: PermissionCode) => boolean;
}

const AppSessionContext = createContext<AppSessionContextValue>({
  user: null,
  settings: {},
  loading: true,
  refreshSession: async () => {},
  hasPermission: () => false,
});

export function useAppSession() {
  return useContext(AppSessionContext);
}

interface ActivityItem {
  id: number;
  action: string;
  description: string;
  created_at: string;
}

export function AppShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();

  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [recentActivity, setRecentActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [dbUnavailable, setDbUnavailable] = useState(false);

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(pathname.startsWith("/reports"));
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      if (res.status === 503) {
        setDbUnavailable(true);
        setLoading(false);
        return;
      }
      const json = await res.json();
      if (json.success) {
        setUser(json.data.user);
        setSettings(json.data.settings || {});
        setRecentActivity(json.data.recentActivity || []);
        setDbUnavailable(false);
      } else {
        router.replace("/login");
      }
    } catch {
      showToast("Failed to verify user session.", "error");
    } finally {
      setLoading(false);
    }
  }, [router, showToast]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      showToast("Signed out successfully.", "success");
      router.replace("/login");
    } catch {
      showToast("Logout failed.", "error");
    }
  };

  const hasPermission = useCallback(
    (perm: PermissionCode) => Boolean(user?.permissions.includes(perm)),
    [user]
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full border-4 border-[#102a56] border-t-transparent animate-spin" />
          <p className="text-sm font-medium text-slate-600">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (dbUnavailable) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="bg-white border border-slate-200 rounded-xl shadow-lg max-w-md w-full p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <Database className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">Database Configuration Required</h1>
          <p className="text-sm text-slate-600">
            MySQL database connectivity is not configured or unreachable. A developer must
            configure and initialize the database in the Developer Portal.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              href="/developer/login"
              className="px-4 py-2 rounded-lg bg-[#102a56] text-white text-sm font-medium hover:bg-[#1e3a8a]"
            >
              Open Developer Portal
            </Link>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!user) return null;

  const orgName = settings.organization_name || "DLA  Sheikhupura";

  const navItems = [
    {
      label: "Dashboard",
      href: "/",
      icon: LayoutDashboard,
      visible: hasPermission("dashboard:view"),
    },
    {
      label: "Data Entry",
      href: "/data-entry",
      icon: PlusCircle,
      visible: hasPermission("data_entry:create"),
    },
    {
      label: "Transactions",
      href: "/transactions",
      icon: ReceiptText,
      visible: hasPermission("transactions:view"),
    },
    {
      label: "Licence Categories",
      href: "/categories",
      icon: FolderKanban,
      visible: hasPermission("categories:view"),
    },
    {
      label: "User Management",
      href: "/users",
      icon: Users,
      visible: hasPermission("users:view"),
    },
  ].filter((item) => item.visible);

  const reportSubItems = [
    { label: "Daily Collection", href: "/reports/daily" },
    { label: "Date-to-Date Collection", href: "/reports/date-range" },
    { label: "Category-wise Report", href: "/reports/additional?type=category-wise" },
    { label: "User Performance", href: "/reports/user-performance" },
    { label: "Payment Method Report", href: "/reports/additional?type=payment-method" },
    { label: "Applicant History", href: "/reports/additional?type=applicant-history" },
    { label: "All & Audit Reports", href: "/reports" },
  ];

  return (
    <AppSessionContext.Provider
      value={{ user, settings, loading, refreshSession, hasPermission }}
    >
      <div className="min-h-screen flex bg-slate-50">
        {/* Mobile Overlay */}
        {mobileOpen && (
          <div
            className="no-print fixed inset-0 bg-slate-900/50 z-30 lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        {/* Sidebar */}
        <aside
          className={`no-print fixed lg:sticky top-0 left-0 z-40 h-screen bg-[#102a56] text-slate-100 flex flex-col transition-all duration-200 ${
            collapsed ? "lg:w-20" : "lg:w-64"
          } ${mobileOpen ? "translate-x-0 w-64" : "-translate-x-full lg:translate-x-0"}`}
        >
          {/* Brand Header */}
          <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-sky-300" />
              </div>
              {!collapsed && (
                <div className="truncate">
                  <div className="text-sm font-bold tracking-tight text-white truncate">
                    Licence Fee MS
                  </div>
                  <div className="text-[11px] text-sky-200/80 truncate">Revenue Portal</div>
                </div>
              )}
            </div>
            <button
              onClick={() => setCollapsed((c) => !c)}
              className="hidden lg:flex p-1.5 rounded-md hover:bg-white/10 text-slate-300"
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-1.5 rounded-md hover:bg-white/10 text-slate-300"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Nav Links */}
          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? "bg-white text-[#102a56] shadow-xs"
                      : "text-slate-200 hover:bg-white/10 hover:text-white"
                  }`}
                  title={collapsed ? item.label : undefined}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}

            {hasPermission("reports:view") && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (collapsed) setCollapsed(false);
                    setReportsOpen((o) => !o);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    pathname.startsWith("/reports")
                      ? "bg-white/15 text-white"
                      : "text-slate-200 hover:bg-white/10 hover:text-white"
                  }`}
                  title={collapsed ? "Reports" : undefined}
                >
                  <div className="flex items-center gap-3 truncate">
                    <BarChart3 className="w-4 h-4 shrink-0" />
                    {!collapsed && <span>Reports</span>}
                  </div>
                  {!collapsed &&
                    (reportsOpen ? (
                      <ChevronUp className="w-4 h-4 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    ))}
                </button>
                {!collapsed && reportsOpen && (
                  <div className="mt-1 ml-4 pl-3 border-l border-white/15 space-y-1">
                    {reportSubItems.map((sub) => {
                      const active = pathname === sub.href.split("?")[0] && sub.href !== "/reports"
                        ? true
                        : pathname === "/reports" && sub.href === "/reports";
                      return (
                        <Link
                          key={sub.href}
                          href={sub.href}
                          onClick={() => setMobileOpen(false)}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                            active
                              ? "bg-white text-[#102a56]"
                              : "text-slate-300 hover:bg-white/10 hover:text-white"
                          }`}
                        >
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{sub.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="pt-3 mt-3 border-t border-white/10 space-y-1">
              <Link
                href="/developer/login"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-sky-200 hover:bg-white/10 hover:text-white transition-colors"
                title={collapsed ? "Developer Settings (Developer Only)" : undefined}
              >
                <Database className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">Developer Settings</span>}
              </Link>

              <Link
                href="/profile"
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  pathname === "/profile"
                    ? "bg-white text-[#102a56]"
                    : "text-slate-200 hover:bg-white/10 hover:text-white"
                }`}
                title={collapsed ? "Profile" : undefined}
              >
                <UserCircle className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">Profile</span>}
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-red-200 hover:bg-red-500/20 hover:text-white transition-colors"
                title={collapsed ? "Logout" : undefined}
              >
                <LogOut className="w-4 h-4 shrink-0" />
                {!collapsed && <span>Logout</span>}
              </button>
            </div>
          </nav>

          {!collapsed && (
            <div className="p-3 border-t border-white/10 text-[11px] text-sky-200/75 truncate">
              {orgName}
            </div>
          )}
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Navigation Bar */}
          <header className="no-print h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between sticky top-0 z-20">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-lg font-bold text-slate-900 truncate">{title}</h1>
                {subtitle && <p className="text-xs text-slate-500 truncate">{subtitle}</p>}
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {hasPermission("data_entry:create") && (
                <Link
                  href="/data-entry"
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#102a56] text-white text-xs font-semibold hover:bg-[#1e3a8a] transition-colors"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  New Fee Entry
                </Link>
              )}

              {/* Notifications Dropdown */}
              <div className="relative">
                <button
                  onClick={() => {
                    setNotifOpen((o) => !o);
                    setProfileMenuOpen(false);
                  }}
                  className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 relative"
                  aria-label="Recent notifications"
                >
                  <Bell className="w-5 h-5" />
                  {recentActivity.length > 0 && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#102a56]" />
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-xl z-30 overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Recent Account Activity
                      </span>
                      <Activity className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {recentActivity.length === 0 ? (
                        <p className="p-4 text-xs text-slate-500 text-center">No recent activity.</p>
                      ) : (
                        recentActivity.slice(0, 6).map((act) => (
                          <div key={act.id} className="px-4 py-2.5 text-xs">
                            <p className="font-medium text-slate-800">{act.description}</p>
                            <p className="text-[11px] text-slate-400 mt-0.5">{act.created_at}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* User Profile Dropdown */}
              <div className="relative">
                <button
                  onClick={() => {
                    setProfileMenuOpen((o) => !o);
                    setNotifOpen(false);
                  }}
                  className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                >
                  <div className="w-7 h-7 rounded-full bg-[#102a56] text-white flex items-center justify-center text-xs font-bold">
                    {user.fullName.charAt(0).toUpperCase()}
                  </div>
                  <div className="hidden md:block text-left">
                    <div className="text-xs font-semibold text-slate-900 leading-tight">
                      {user.fullName}
                    </div>
                    <div className="text-[10px] text-slate-500 leading-tight">{user.roleName}</div>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>
                {profileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-xl z-30 py-1.5">
                    <div className="px-4 py-2 border-b border-slate-100">
                      <p className="text-xs font-semibold text-slate-900">{user.fullName}</p>
                      <p className="text-[11px] text-slate-500">@{user.username}</p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-blue-50 text-[#102a56] text-[10px] font-semibold">
                        {user.roleName}
                      </span>
                    </div>
                    <Link
                      href="/profile"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2 text-xs text-slate-700 hover:bg-slate-50"
                    >
                      <UserCircle className="w-4 h-4" /> My Profile & Password
                    </Link>
                    <Link
                      href="/reports/daily"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2 text-xs text-slate-700 hover:bg-slate-50"
                    >
                      <FileSpreadsheet className="w-4 h-4" /> Daily Collection Report
                    </Link>
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-4 py-2 text-xs text-red-600 hover:bg-red-50 border-t border-slate-100 mt-1"
                    >
                      <LogOut className="w-4 h-4" /> Sign Out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Page Content */}
          <main className="flex-1 p-4 lg:p-6">{children}</main>
        </div>
      </div>
    </AppSessionContext.Provider>
  );
}
