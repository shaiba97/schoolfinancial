"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { MessageKey } from "@/lib/i18n/locale-provider";
import {
  LayoutDashboard,
  CreditCard,
  Wallet,
  Receipt,
  Percent,
  TrendingDown,
  Award,
  BarChart3,
  Settings,
  UserRound,
} from "lucide-react";

const navItems: Array<{ href: string; label: MessageKey; icon: typeof LayoutDashboard }> = [
  { href: "/dashboard", label: "nav.dashboard", icon: LayoutDashboard },
  { href: "/fees", label: "nav.fees", icon: CreditCard },
  { href: "/students", label: "nav.students", icon: Wallet },
  { href: "/payments", label: "nav.payments", icon: Receipt },
  { href: "/discounts", label: "nav.discounts", icon: Percent },
  { href: "/expenses", label: "nav.expenses", icon: TrendingDown },
  { href: "/payroll", label: "nav.payroll", icon: Award },
  { href: "/reports", label: "nav.reports", icon: BarChart3 },
];

const bottomItems: Array<{ href: string; label: MessageKey; icon: typeof LayoutDashboard }> = [
  { href: "/settings", label: "nav.settings", icon: Settings },
  { href: "/profile", label: "nav.profile", icon: UserRound },
];

export function Sidebar() {
  const pathname = usePathname();
  const { t } = useI18n();

  return (
    <aside className="hidden lg:flex lg:flex-col lg:w-sidebar-width lg:fixed lg:inset-y-0 border-r border-outline-variant bg-surface-container-lowest flex-col justify-between px-density-comfortable py-density-comfortable z-30">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-3 pb-4 border-b border-outline-variant px-0.5">
          <div className="w-9 h-9 rounded-lg border border-outline-variant object-cover bg-surface-container-low shrink-0 flex items-center justify-center">
            <BarChart3 className="h-5 w-5 text-on-surface" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-title-sm text-title-sm text-on-surface truncate">{t("portal.name")}</span>
            <span className="font-label-caps text-label-caps text-on-surface-variant truncate">{t("portal.subtitle")}</span>
          </div>
        </div>
        <nav className="flex flex-col gap-1 px-0.5" aria-label={t("nav.navLabel")}>
          {navItems.map((item) => {
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 py-2 px-3 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring",
                  isActive
                    ? "border-l-2 border-primary pl-3 bg-surface-container-low text-primary font-bold"
                    : "border-l-2 border-transparent text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
                )}
              >
                <item.icon className={cn("h-5 w-5 shrink-0", isActive && "text-primary")} />
                <span className={cn(
                  "font-body-sm text-body-sm",
                  isActive ? "font-semibold" : ""
                )}>
                  {t(item.label)}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>
      <div className="flex flex-col gap-1 pt-4 border-t border-outline-variant px-0.5">
        {bottomItems.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 py-2 px-3 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring",
                isActive
                  ? "border-l-2 border-primary pl-3 bg-surface-container-low text-primary font-bold"
                  : "border-l-2 border-transparent text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
              )}
            >
              <item.icon className={cn("h-5 w-5 shrink-0", isActive && "text-primary")} />
              <span className={cn(
                "font-body-sm text-body-sm",
                isActive ? "font-semibold" : ""
              )}>
                {t(item.label)}
              </span>
            </Link>
          );
        })}
      </div>
    </aside>
  );
}
