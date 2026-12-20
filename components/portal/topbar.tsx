"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Search,
  Bell,
  LogOut,
  User,
  Download,
  Settings,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/locale-provider";
import { financialApiFetch } from "@/lib/api/client";
import { getAuthMe } from "@/lib/api/profile";
import type { AcademicYear, AuthMe } from "@/lib/api/types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type FinanceNotification = {
  id: string;
  title: string;
  body: string;
  status: string;
  readAt: string | null;
};

export function TopBar() {
  const router = useRouter();
  const { t, locale, setLocale } = useI18n();
  const [years, setYears] = React.useState<AcademicYear[]>([]);
  const [selectedYearId, setSelectedYearId] = React.useState("");
  const [selectedYearName, setSelectedYearName] = React.useState("");
  const [user, setUser] = React.useState<AuthMe | null>(null);
  const [loadingYears, setLoadingYears] = React.useState(true);
  const [searchValue, setSearchValue] = React.useState("");
  const [notifications, setNotifications] = React.useState<FinanceNotification[]>([]);
  const [loadingNotifications, setLoadingNotifications] = React.useState(false);
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);

  const unreadCount = notifications.filter(
    (n) => !n.readAt && n.status !== "READ"
  ).length;

  const loadNotifications = React.useCallback(async () => {
    setLoadingNotifications(true);
    try {
      const data = await financialApiFetch<FinanceNotification[]>(
        "/notifications/me"
      );
      setNotifications(Array.isArray(data) ? data : []);
    } catch {
      setNotifications([]);
    } finally {
      setLoadingNotifications(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      financialApiFetch<AcademicYear[]>("/finance/academic-years").catch(
        () => []
      ),
      getAuthMe(),
    ])
      .then(([ys, u]) => {
        if (active) {
          setYears(Array.isArray(ys) ? ys : []);
          const filtered = Array.isArray(ys)
            ? ys.filter((y) => y.isCurrent)
            : [];
          const chosen = filtered[0] ?? ys[0];
          if (chosen) {
            setSelectedYearId(chosen.id);
            setSelectedYearName(chosen.name);
          }
          setUser(u);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingYears(false);
      });
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  React.useEffect(() => {
    if (notificationsOpen) void loadNotifications();
  }, [notificationsOpen, loadNotifications]);

  async function markNotificationRead(id: string) {
    try {
      await financialApiFetch(`/notifications/${encodeURIComponent(id)}/read`, {
        method: "PUT",
      });
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === id ? { ...n, status: "READ", readAt: new Date().toISOString() } : n
        )
      );
    } catch {
      // ignore; keep UI state
    }
  }

  function handleYearChange(id: string) {
    const chosen = years.find((y) => y.id === id);
    setSelectedYearId(id);
    setSelectedYearName(chosen?.name ?? "");
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("fin_academic_year", id);
      } catch {
        // storage unavailable
      }
    }
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!searchValue.trim()) return;
    router.push(`/students?search=${encodeURIComponent(searchValue.trim())}`);
  }

  return (
    <header className="sticky top-0 z-30 w-full bg-surface-container-lowest border-b border-outline-variant px-4 lg:px-6 py-1.5 flex justify-between items-center gap-4 hidden lg:flex">
      {/* Left: Breadcrumb + Global Student Search */}
      <div className="flex items-center gap-6 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-title-sm text-title-sm font-bold text-on-surface tracking-tight">
            {locale === "ar" ? "الشؤون المالية / لوحة القيادة" : "Financial Affairs / Dashboard"}
          </span>
        </div>
        <form className="hidden md:flex items-center relative w-72" onSubmit={handleSearch}>
          <Search className="absolute left-2.5 h-4 w-4 text-on-surface-variant pointer-events-none" />
          <input
            className="w-full pl-9 pr-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-lg font-body-sm text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            placeholder={locale === "ar" ? "ابحث برقم الطالب أو اسمه أو رقم الاست receipt…" : "Search student ID, name, or receipt..."}
            type="text"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
          />
        </form>
      </div>

      {/* Right: Academic Year, Live, EN/AR, Notifications, User Menu */}
      <div className="flex items-center gap-3 shrink-0">
        {/* Academic Year Selector */}
        <div className="relative">
          <select
            aria-label={t("header.academicYear")}
            className="appearance-none bg-surface-container-lowest border border-outline-variant rounded-lg pl-3 pr-8 py-1.5 font-data-mono text-data-mono text-on-surface focus:outline-none focus:border-primary cursor-pointer"
            value={selectedYearId}
            onChange={(e) => handleYearChange(e.target.value)}
          >
            {loadingYears ? (
              <option disabled>—</option>
            ) : (
              years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))
            )}
          </select>
          {!loadingYears && years.length > 0 && (
            <svg className="absolute right-1.5 top-1/2 -translate-y-1/2 h-4 w-4 pointer-events-none text-on-surface-variant" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 9l6 6 6-6" />
            </svg>
          )}
        </div>

        {/* Live Indicator */}
        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-secondary bg-secondary-container/20 text-secondary">
          <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
          <span className="font-label-caps text-label-caps">{locale === "ar" ? "مباشر" : "Live"}</span>
        </div>

        {/* EN/AR Toggle */}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="gap-1.5 px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low text-on-surface"
          onClick={() => setLocale(locale === "en" ? "ar" : "en")}
          title={t("header.language")}
        >
          <Download className="h-4 w-4" />
          <span className="font-label-caps text-label-caps">
            {locale === "ar" ? "AR" : "EN"}
          </span>
        </Button>

        {/* Notifications */}
        <DropdownMenu open={notificationsOpen} onOpenChange={setNotificationsOpen}>
          <DropdownMenuTrigger className="inline-flex">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={cn(
                "relative p-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low text-on-surface",
                notificationsOpen && "bg-surface-container-low"
              )}
              aria-label={t("header.notifications")}
              aria-expanded={notificationsOpen}
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-error text-[10px] font-bold text-white flex items-center justify-center">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80 text-sm">
            <DropdownMenuLabel className="flex items-center justify-between">
              <span>{t("header.notifications")}</span>
              {unreadCount > 0 && (
                <span className="text-xs font-normal text-muted-foreground">
                  {unreadCount} unread
                </span>
              )}
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="border-border" />
            {loadingNotifications ? (
              <div className="px-2 py-3 text-sm text-muted-foreground">Loading…</div>
            ) : notifications.length === 0 ? (
              <div className="px-2 py-3 text-sm text-muted-foreground">
                No notifications
              </div>
            ) : (
              notifications.slice(0, 8).map((n) => (
                <DropdownMenuItem
                  key={n.id}
                  className={cn("flex flex-col items-start gap-0.5", !n.readAt && "font-medium")}
                  onClick={() => void markNotificationRead(n.id)}
                >
                  <span className="text-sm">{n.title}</span>
                  {n.body && (
                    <span className="text-xs text-muted-foreground line-clamp-2">
                      {n.body}
                    </span>
                  )}
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger className="inline-flex">
            <button
              type="button"
              className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-lg border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
            >
              <div className="w-7 h-7 rounded-lg object-cover border border-outline-variant bg-surface-container flex items-center justify-center">
                {user?.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.fullName}
                    className="w-full h-full rounded-lg object-cover border border-outline-variant"
                  />
                ) : (
                  <span className="text-[11px] font-bold text-on-surface">
                    {user?.fullName?.charAt(0).toUpperCase() ?? "A"}
                  </span>
                )}
              </div>
              <span className="hidden xl:inline font-body-sm text-body-sm font-medium text-on-surface">
                {user?.fullName ?? (locale === "ar" ? "المستخدم" : "Admin")}
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 text-sm">
            <DropdownMenuLabel className="truncate">
              {user?.fullName ?? (locale === "ar" ? "المستخدم" : "Admin")}
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="border-border" />
            <DropdownMenuItem render={<Link href="/profile" />}>
              <User className="size-4 shrink-0" />
              {locale === "ar" ? "ملفي الشخصي" : "My Profile"}
            </DropdownMenuItem>
            <DropdownMenuSeparator className="border-border" />
            <DropdownMenuItem
              className="text-destructive"
              onClick={() => router.push("/login")}
            >
              <LogOut className="size-4 shrink-0" />
              {locale === "ar" ? "تسجيل الخروج" : "Sign Out"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
