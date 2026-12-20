"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  LogOut,
  User,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/locale-provider";
import { useCurrency } from "@/components/portal/currency-provider";
import { LanguageToggle } from "@/components/portal/language-toggle";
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
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface TopBarProps {
  userName?: string;
  userInitials?: string;
}

function AcademicYearSelect({
  years,
  selectedId,
  onSelect,
  locale,
  loading,
}: {
  years: AcademicYear[];
  selectedId: string;
  onSelect: (id: string) => void;
  locale: string;
  loading: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const yearName = years.find((y) => y.id === selectedId)?.name;

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger className="inline-flex">
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground focus:text-foreground"
        >
          {loading ? (
            <Skeleton className="h-4 w-16" />
          ) : (
            <>
              <span className="text-muted-foreground">{yearName}</span>
              <ChevronDown className="size-3" />
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48 text-sm">
        <DropdownMenuLabel className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          {locale === "ar" ? "العام الدراسي" : "Academic Year"}
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="border-border" />
        {years.map((y) => (
          <DropdownMenuItem
            key={y.id}
            onClick={() => {
              onSelect(y.id);
              setOpen(false);
            }}
            className={cn(
              "text-sm font-medium",
              y.id === selectedId && "text-primary"
            )}
          >
            <span className="flex items-center justify-between gap-2">
              <span>{y.name}</span>
              {y.isCurrent && (
                <Badge
                  variant="secondary"
                  className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0"
                >
                  {locale === "ar" ? "نشط" : "Active"}
                </Badge>
              )}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function TopBar({ userName, userInitials }: TopBarProps) {
  const router = useRouter();
  const { locale } = useI18n();
  const { currency } = useCurrency();
  const [years, setYears] = React.useState<AcademicYear[]>([]);
  const [selectedYearId, setSelectedYearId] = React.useState("");
  const [user, setUser] = React.useState<AuthMe | null>(null);
  const [loadingYears, setLoadingYears] = React.useState(true);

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
          setSelectedYearId(filtered[0]?.id ?? "");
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

  function handleYearSelect(id: string) {
    setSelectedYearId(id);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("fin_academic_year", id);
      } catch {
        // storage unavailable
      }
    }
  }

  const nameSource = userInitials ?? userName ?? "";
  const initials =
    nameSource
      ? nameSource
          .split(" ")
          .slice(0, 2)
          .map((p) => p[0])
          .join("")
          .toUpperCase()
      : "?";

  const displayName =
    userName ?? user?.fullName ?? (locale === "ar" ? "المستخدم" : "User");

  return (
    <div className="hidden lg:flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-2 lg:px-6">
      <div className="flex items-center gap-2">
        <AcademicYearSelect
          years={years}
          selectedId={selectedYearId}
          onSelect={handleYearSelect}
          locale={locale}
          loading={loadingYears}
        />
        <Badge
          variant="outline"
          className={cn(
            "border-success/40 bg-success/5 text-success text-[11px] font-bold uppercase tracking-[0.05em] px-2 py-0",
            locale === "ar" && "rtl:ml-1"
          )}
        >
          {locale === "ar" ? "مباشر" : "Live"}
        </Badge>
      </div>

      <div className="flex items-center gap-2">
        <LanguageToggle className="border-0 bg-transparent shadow-none" />

        {/* Notifications — financial portal has no notification endpoint */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={locale === "ar" ? "الإشعارات" : "Notifications"}
        >
          <Bell className="size-4" />
        </Button>

        {/* User menu */}
        <DropdownMenu>
          <DropdownMenuTrigger className="inline-flex">
            <button
              type="button"
              className="flex items-center gap-2 rounded-full hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Avatar className="size-7 border border-border bg-muted">
                <AvatarFallback className="text-[11px] font-bold">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="hidden sm:block text-left">
                <p className="text-[13px] font-medium leading-none text-foreground">
                  {displayName}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {currency}
                </p>
              </div>
              <ChevronDown className="size-3 text-muted-foreground hidden sm:block" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 text-sm">
            <DropdownMenuLabel className="truncate">
              {user?.fullName ?? displayName}
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="border-border" />
            <DropdownMenuItem
              onClick={() => router.push("/profile")}
            >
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
    </div>
  );
}
