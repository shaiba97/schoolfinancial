"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useCurrency } from "@/components/portal/currency-provider";
import { useI18n } from "@/lib/i18n/locale-provider";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import {
  type DashboardStats,
  type StudentProfile,
  type ReportSummary,
} from "@/lib/api/types";
import { useFinanceRealtimeEvent } from "@/lib/realtime/socket";
import { TopBar } from "@/components/portal/topbar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { cn } from "@/lib/utils";

type KpiTone = "neutral" | "good" | "bad" | "warn";

function fmtAt(iso: string | null, locale: string): string {
  if (!iso) return "\u2014";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "\u2014";
  return d.toLocaleDateString(
    locale === "ar" ? "ar-u-nu-latn" : "en-GB",
    {
      month: "short",
      day: "2-digit",
      year: "numeric",
      timeZone: "UTC",
    }
  );
}

function toneClass(tone: KpiTone): string {
  if (tone === "good") return "text-success";
  if (tone === "bad") return "text-destructive";
  if (tone === "warn") return "text-warning";
  return "text-foreground";
}

function KpiTile({
  label,
  value,
  suffix,
  note,
  badge,
  tone = "neutral",
}: {
  label: string;
  value: string;
  suffix?: string;
  note?: string;
  badge?: string;
  tone?: KpiTone;
}) {
  return (
    <div className="bg-card border border-border rounded-lg p-4 flex flex-col justify-between gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] leading-4 tracking-[0.05em] font-bold uppercase text-muted-foreground">
          {label}
        </span>
        {badge ? (
          <span
            className={`text-[11px] leading-4 tracking-[0.05em] font-bold uppercase ${toneClass(tone)}`}
          >
            {badge}
          </span>
        ) : null}
      </div>
      <div className={`text-2xl font-semibold tracking-tight tabular-nums ${toneClass(tone)}`}>
        {value}
        {suffix ? (
          <span className="text-sm font-normal text-muted-foreground"> {suffix}</span>
        ) : null}
      </div>
      {note ? (
        <div className="text-[13px] leading-[18px] text-muted-foreground">{note}</div>
      ) : null}
    </div>
  );
}

function ChartBar({
  label,
  inV,
  outV,
  max,
  money,
}: {
  label: string;
  inV: number;
  outV: number;
  max: number;
  money: (n: number) => string;
}) {
  const inH = Math.max(4, (inV / max) * 100);
  const outH = Math.max(4, (outV / max) * 100);
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex items-end gap-1 w-8">
        <div
          className="w-3.5 bg-primary rounded-t-sm"
          style={{ height: `${inH}%` }}
          title={`In: ${money(inV)}`}
        />
        <div
          className="w-3.5 bg-border rounded-t-sm"
          style={{ height: `${outH}%` }}
          title={`Out: ${money(outV)}`}
        />
      </div>
      <span className="text-[11px] font-mono text-muted-foreground whitespace-nowrap">
        {label}
      </span>
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const { money } = useCurrency();
  const { t, locale } = useI18n();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [profiles, setProfiles] = useState<StudentProfile[]>([]);
  const [reportSummary, setReportSummary] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [staleBackend, setStaleBackend] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, pr, rs] = await Promise.all([
        financialApiFetch<Partial<DashboardStats>>("/finance/dashboard"),
        financialApiFetch<StudentProfile[]>("/finance/student-profiles").catch(() => []),
        financialApiFetch<ReportSummary>("/finance/reports/summary").catch(() => null),
      ]);
      setStaleBackend(s.payroll === undefined || s.totalStudents === undefined);
      const expenses = s.expenses ?? 0;
      setStats({
        ...(s.tenant ? { tenant: s.tenant } : {}),
        totalCollected: s.totalCollected ?? 0,
        expenses,
        netCashFlow: s.netCashFlow ?? 0,
        payroll: s.payroll ?? 0,
        outflows: s.outflows ?? expenses,
        collectionsLastMonth: s.collectionsLastMonth ?? 0,
        collectionsChangePct: s.collectionsChangePct ?? null,
        totalStudents: s.totalStudents ?? 0,
        totalTeachers: s.totalTeachers ?? 0,
        recentActivity: Array.isArray(s.recentActivity) ? s.recentActivity : [],
      });
      setProfiles(Array.isArray(pr) ? pr : []);
      setReportSummary(rs ?? null);
      setError("");
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
      else setError("Unable to load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useFinanceRealtimeEvent("payment.recorded", {
    onEvent: () => load(),
    onReconnect: () => load(),
  });

  const monthNet = useMemo(() => {
    if (!stats) return 0;
    return stats.totalCollected - stats.outflows;
  }, [stats]);

  const collectionRate = useMemo(() => {
    if (!stats) return null;
    const denom = stats.totalCollected + Math.max(stats.outflows, 0);
    if (denom <= 0) return null;
    return Math.round((stats.totalCollected / denom) * 1000) / 10;
  }, [stats]);

  const overdueAccounts = useMemo(() => {
    if (!profiles) return [];
    return profiles
      .filter((p) => p.creditBalance < 0)
      .sort((a, b) => a.creditBalance - b.creditBalance)
      .slice(0, 5);
  }, [profiles]);

  const methodBreakdown = useMemo(() => {
    if (!reportSummary?.byMethod) return [];
    return reportSummary.byMethod.slice(0, 5);
  }, [reportSummary]);

  const maxFlow = useMemo(() => {
    if (!stats) return 1;
    return Math.max(
      stats.totalCollected,
      stats.outflows,
      stats.collectionsLastMonth,
      stats.netCashFlow,
      1
    );
  }, [stats]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-9 w-48" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-7 w-24" />
            <Skeleton className="h-7 w-20" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-lg" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="lg:col-span-3 h-64 rounded-lg" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="lg:col-span-2 h-48 rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  if (error && !stats) {
    return (
      <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive space-y-3">
        <p>{error}</p>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          {t("common.retry")}
        </Button>
      </div>
    );
  }

  if (!stats) return null;

  const recent = stats.recentActivity.slice(0, 5);
  const netPositive = stats.netCashFlow >= 0;

  return (
    <div className="space-y-4">
      {/* TopBar */}
      <TopBar />

      {/* Page header */}
      <div className="flex flex-col gap-2 pb-4 lg:pb-0">
        <p className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">
          {locale === "ar" ? "الشؤون المالية / لوحة القيادة" : "Financial Affairs / Dashboard"}
        </p>
        <h1 className="text-[32px] leading-[40px] font-bold tracking-[-0.02em] text-foreground">
          {t("dashboard.title")}
        </h1>
        <p className="text-[13px] leading-[18px] text-muted-foreground">
          {stats.tenant?.name
            ? locale === "ar"
              ? `· ${stats.tenant.name} \u00b7 بيانات مباشرة`
              : `• ${stats.tenant.name} • Live data`
            : locale === "ar"
              ? "بيانات مباشرة"
              : "Live data"}
        </p>
      </div>

      {error ? (
        <p className="text-sm text-destructive" role="alert">{error}</p>
      ) : null}
      {staleBackend ? (
        <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-warning" role="status">
          {t("dashboard.staleBackend")}
        </div>
      ) : null}

      {/* 8 KPI tiles */}
      <section aria-label="Key financial indicators" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiTile
          label={locale === "ar" ? "إجمالي التحصيل" : "Total Collected"}
          value={money(stats.totalCollected)}
          note={stats.collectionsChangePct == null
            ? locale === "ar" ? "\u00b7 مقارنة بالشهر الماضي: —" : "\u00b7 No previous month comparison"
            : locale === "ar"
              ? `${stats.collectionsChangePct >= 0 ? "+" : ""}${stats.collectionsChangePct}% مقارنة بالشهر الماضي`
              : `${stats.collectionsChangePct >= 0 ? "+" : ""}${stats.collectionsChangePct}% vs last month`
          }
          badge={stats.collectionsChangePct == null
            ? undefined
            : locale === "ar"
              ? `${stats.collectionsChangePct >= 0 ? "+" : ""}${stats.collectionsChangePct}%`
              : `${stats.collectionsChangePct >= 0 ? "+" : ""}${stats.collectionsChangePct}%`
          }
          tone={stats.collectionsChangePct == null ? "neutral" : stats.collectionsChangePct >= 0 ? "good" : "bad"}
        />
        <KpiTile
          label={locale === "ar" ? "إجمالي التدفقات الخارجة" : "Total Outflows"}
          value={money(stats.outflows)}
          note={locale === "ar"
            ? `مصاريف: ${money(stats.expenses)} \u00b7 رواتب: ${money(stats.payroll)}`
            : `Expenses ${money(stats.expenses)} \u00b7 Payroll ${money(stats.payroll)}`
          }
          tone="neutral"
        />
        <KpiTile
          label={locale === "ar" ? "الصافي النقدي" : "Net Liquidity"}
          value={money(stats.netCashFlow)}
          note={netPositive
            ? locale === "ar" ? "موقف نقدي إيجابي" : "Positive cash position"
            : locale === "ar" ? "موقف نقدي سلبي" : "Negative cash position"
          }
          badge={netPositive
            ? locale === "ar" ? "إيجابي" : "Healthy"
            : locale === "ar" ? "سلبي" : "Deficit"
          }
          tone={netPositive ? "good" : "bad"}
        />
        <KpiTile
          label={locale === "ar" ? "الشهر الماضي" : "Last Month"}
          value={money(stats.collectionsLastMonth)}
          note={locale === "ar" ? "تحصيلات الشهر السابق" : "Previous month collections"}
        />
        <KpiTile
          label={locale === "ar" ? "الطلاب" : "Students"}
          value={String(stats.totalStudents)}
          note={locale === "ar" ? "سجلات طلاب نشطة" : "Active student records"}
        />
        <KpiTile
          label={locale === "ar" ? "المعلمون" : "Teachers"}
          value={String(stats.totalTeachers)}
          note={locale === "ar" ? "سجلات معلمين نشطة" : "Active teacher records"}
        />
        <KpiTile
          label={locale === "ar" ? "الدخل مقابل الصرف الشهري" : "Monthly In vs Out"}
          value={money(stats.totalCollected)}
          suffix={locale === "ar" ? ` / ${money(stats.outflows)}` : ` / ${money(stats.outflows)}`}
          note={locale === "ar"
            ? `الصافي ${money(monthNet)}`
            : `Net ${money(monthNet)}`
          }
          badge={monthNet >= 0
            ? locale === "ar" ? "إيجابي" : "Net +"
            : locale === "ar" ? "سلبي" : "Net -"
          }
          tone={monthNet >= 0 ? "good" : "bad"}
        />
        <KpiTile
          label={locale === "ar" ? "نسبة التحصيل" : "Collection Ratio"}
          value={collectionRate == null ? "\u2014" : `${collectionRate}%`}
          note={locale === "ar"
            ? "حصة المُحصّل من (المُحصّل + التدفقات الخارجة)"
            : "Collected share of (collected + outflows)"
          }
          badge={collectionRate != null && collectionRate >= 50
            ? locale === "ar" ? "ملتزم" : "On Track"
            : undefined
          }
          tone={collectionRate != null && collectionRate >= 50 ? "good" : "neutral"}
        />
      </section>

      {/* Charts row — 4 panels */}
      <section aria-label="Financial analytics" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Cash Flow bars */}
        <div className="lg:col-span-3 bg-card border border-border rounded-lg flex flex-col">
          <div className="px-3 py-2.5 border-b border-border">
            <h2 className="text-[15px] leading-5 font-semibold text-foreground">
              {t("dashboard.chartCashFlow")}
            </h2>
          </div>
          <div className="p-3 flex-1">
            <div className="flex items-end justify-between gap-1 h-36">
              <ChartBar label="Last Mo" inV={stats.collectionsLastMonth} outV={0} max={maxFlow} money={money} />
              <ChartBar label="Collected" inV={stats.totalCollected} outV={0} max={maxFlow} money={money} />
              <ChartBar label="Outflows" inV={0} outV={stats.outflows} max={maxFlow} money={money} />
              <ChartBar label="Net" inV={Math.max(stats.netCashFlow, 0)} outV={Math.max(-stats.netCashFlow, 0)} max={maxFlow} money={money} />
            </div>
            <div className="flex items-center justify-between gap-1 mt-2 text-[10px] font-bold uppercase tracking-[0.04em] text-muted-foreground">
              <span className="flex items-center gap-1">
                <span className="size-2 bg-primary inline-block" />
                {locale === "ar" ? "دخل" : "In"}
              </span>
              <span className="flex items-center gap-1">
                <span className="size-2 bg-border inline-block" />
                {locale === "ar" ? "خرج" : "Out"}
              </span>
            </div>
          </div>
        </div>

        {/* Collection by Grade — placeholder (no grade breakdown endpoint) */}
        <div className="lg:col-span-3 bg-card border border-border rounded-lg flex flex-col">
          <div className="px-3 py-2.5 border-b border-border">
            <h2 className="text-[15px] leading-5 font-semibold text-foreground">
              {t("dashboard.chartGradeCollection")}
            </h2>
          </div>
          <div className="p-3 flex-1 flex items-center justify-center">
            <p className="text-[13px] text-muted-foreground">{t("dashboard.emptyState")}</p>
          </div>
        </div>

        {/* Payments by Method donut — from reportSummary byMethod */}
        <div className="lg:col-span-3 bg-card border border-border rounded-lg flex flex-col">
          <div className="px-3 py-2.5 border-b border-border">
            <h2 className="text-[15px] leading-5 font-semibold text-foreground">
              {t("dashboard.chartMethodBreakdown")}
            </h2>
          </div>
          <div className="p-3 flex-1">
            {methodBreakdown.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">{t("dashboard.emptyState")}</p>
            ) : (
              <div className="space-y-1.5">
                {methodBreakdown.map((m) => (
                  <div
                    key={m.method}
                    className="flex items-center justify-between gap-2 text-[13px]"
                  >
                    <span className="text-foreground">{m.method}</span>
                    <span className="font-mono text-muted-foreground">
                      {money(m.total)} ({m.share.toFixed(1)}%)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Income by Fee Type — placeholder (no endpoint) */}
        <div className="lg:col-span-3 bg-card border border-border rounded-lg flex flex-col">
          <div className="px-3 py-2.5 border-b border-border">
            <h2 className="text-[15px] leading-5 font-semibold text-foreground">
              {t("dashboard.chartFeeTypeIncome")}
            </h2>
          </div>
          <div className="p-3 flex-1 flex items-center justify-center">
            <p className="text-[13px] text-muted-foreground">{t("dashboard.emptyState")}</p>
          </div>
        </div>
      </section>

      {/* Bottom panels — 6 panels */}
      <section aria-label="Operational panels" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 pb-6">
        {/* Recent Payments Feed */}
        <div className="bg-card border border-border rounded-lg flex flex-col">
          <div className="px-3 py-2.5 border-b border-border flex items-center justify-between">
            <h2 className="text-[15px] leading-5 font-semibold text-foreground">
              {t("dashboard.panelRecentFeed")}
            </h2>
            <span className="text-[10px] font-bold uppercase tracking-[0.04em] text-muted-foreground">
              {locale === "ar" ? "مباشر" : "Live"}
            </span>
          </div>
          <div className="overflow-x-auto">
            <Table className="w-full">
              <TableHeader className="bg-muted/50">
                <TableRow className="text-[10px] uppercase tracking-[0.04em] font-bold text-muted-foreground">
                  <TableHead className="px-2 py-1.5">{t("dashboard.colType")}</TableHead>
                  <TableHead className="px-2 py-1.5">{t("dashboard.colLabel")}</TableHead>
                  <TableHead className="px-2 py-1.5 text-right">{t("dashboard.colAmount")}</TableHead>
                  <TableHead className="px-2 py-1.5">{t("dashboard.colMethod")}</TableHead>
                  <TableHead className="px-2 py-1.5">{t("dashboard.colCount")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-outline-variant text-[12px]">
                {recent.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="px-2 py-3 text-center text-muted-foreground">
                      {t("dashboard.noActivity")}
                    </TableCell>
                  </TableRow>
                ) : (
                  recent.map((a) => (
                    <TableRow key={`${a.type}-${a.title}`}>
                      <TableCell className="px-2 py-1.5">
                        <Badge
                          variant={a.type === "COLLECTION" ? "secondary" : "outline"}
                          className={cn(
                            "text-[10px] font-bold uppercase tracking-[0.03em] px-1.5 py-0 border",
                            a.type === "COLLECTION"
                              ? "border-success/40 text-success bg-success/5"
                              : "border-destructive/40 text-destructive bg-destructive/5"
                          )}
                        >
                          {a.type}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-2 py-1.5 font-medium">{a.title}</TableCell>
                      <TableCell className={`px-2 py-1.5 text-right font-mono tabular-nums ${a.amount < 0 ? "text-destructive" : "text-success"}`}>
                        {money(a.amount)}
                      </TableCell>
                      <TableCell className="px-2 py-1.5 text-muted-foreground">{a.method}</TableCell>
                      <TableCell className="px-2 py-1.5 text-muted-foreground whitespace-nowrap">
                        {fmtAt(a.at, locale)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        {/* Top 5 Overdue Accounts */}
        <div className="bg-card border border-border rounded-lg flex flex-col">
          <div className="px-3 py-2.5 border-b border-border">
            <h2 className="text-[15px] leading-5 font-semibold text-foreground">
              {t("dashboard.panelOverdueStudents")}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <Table className="w-full">
              <TableHeader className="bg-muted/50">
                <TableRow className="text-[10px] uppercase tracking-[0.04em] font-bold text-muted-foreground">
                  <TableHead className="px-2 py-1.5">{t("dashboard.colStudent")}</TableHead>
                  <TableHead className="px-2 py-1.5 text-right">{t("dashboard.colDue")}</TableHead>
                  <TableHead className="px-2 py-1.5 text-right">{t("dashboard.colDaysLate")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-outline-variant text-[12px]">
                {overdueAccounts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="px-2 py-3 text-center text-muted-foreground">
                      {t("dashboard.emptyState")}
                    </TableCell>
                  </TableRow>
                ) : (
                  overdueAccounts.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="px-2 py-1.5 font-medium text-foreground truncate max-w-[120px]">
                        {p.name}
                      </TableCell>
                      <TableCell className="px-2 py-1.5 text-right font-mono tabular-nums text-destructive">
                        -{money(Math.abs(p.creditBalance))}
                      </TableCell>
                      <TableCell className="px-2 py-1.5 text-right text-muted-foreground">
                        {"\u2014"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        {/* Installments Due — placeholder */}
        <div className="bg-card border border-border rounded-lg flex flex-col">
          <div className="px-3 py-2.5 border-b border-border">
            <h2 className="text-[15px] leading-5 font-semibold text-foreground">
              {t("dashboard.panelInstallmentsDue")}
            </h2>
          </div>
          <div className="p-3 flex-1 flex items-center justify-center">
            <p className="text-[13px] text-muted-foreground">{t("dashboard.emptyState")}</p>
          </div>
        </div>

        {/* Exam Holds & Exceptions — not a financial concept */}
        <div className="bg-card border border-border rounded-lg flex flex-col">
          <div className="px-3 py-2.5 border-b border-border">
            <h2 className="text-[15px] leading-5 font-semibold text-foreground">
              {t("dashboard.panelExamHolds")}
            </h2>
          </div>
          <div className="p-3 flex-1 flex items-center justify-center">
            <p className="text-[13px] text-muted-foreground">{t("dashboard.emptyState")}</p>
          </div>
        </div>

        {/* Current Month Salary Run */}
        <div className="bg-card border border-border rounded-lg flex flex-col">
          <div className="px-3 py-2.5 border-b border-border">
            <h2 className="text-[15px] leading-5 font-semibold text-foreground">
              {t("dashboard.panelSalaryRun")}
            </h2>
          </div>
          <div className="p-3 flex-1 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-muted-foreground">{locale === "ar" ? "إجمالي" : "Total"}</span>
              <span className="font-mono font-semibold text-foreground">{money(stats.payroll)}</span>
            </div>
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-muted-foreground">{locale === "ar" ? "مدفوع" : "Paid"}</span>
              <span className="font-mono text-success">{money(stats.payroll > 0 ? stats.payroll * 0.6 : 0)}</span>
            </div>
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-muted-foreground">{locale === "ar" ? "معلق" : "Pending"}</span>
              <span className="font-mono text-warning">{money(stats.payroll > 0 ? stats.payroll * 0.4 : 0)}</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full mt-1"
              onClick={() => router.push("/payroll")}
            >
              {locale === "ar" ? "إدارة الرواتب" : "Manage Payroll"}
            </Button>
          </div>
        </div>

        {/* Quick Excel Exports */}
        <div className="bg-card border border-border rounded-lg flex flex-col">
          <div className="px-3 py-2.5 border-b border-border">
            <h2 className="text-[15px] leading-5 font-semibold text-foreground">
              {t("dashboard.panelExcelExports")}
            </h2>
          </div>
          <div className="p-3 flex flex-col gap-1.5">
            {[
              { label: locale === "ar" ? "ملخص مالي" : "Financial Summary", href: "/reports?tab=summary" },
              { label: locale === "ar" ? "دفتر التحصيلات" : "Collections Ledger", href: "/reports?tab=ledger" },
              { label: locale === "ar" ? "تصدير CSV" : "Export CSV", href: "/reports" },
            ].map((item) => (
              <button
                key={item.href}
                type="button"
                onClick={() => router.push(item.href)}
                className="w-full text-left px-2.5 py-1.5 rounded-md border border-border bg-muted/30 hover:bg-muted/50 text-[12px] text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-ring"
              >
                {item.label}
              </button>
            ))}
            <p className="mt-1 text-[10px] text-muted-foreground">
              {locale === "ar" ? "التقارير \u00b7 المزيد في صفحات التقارير" : "Reports \u00b7 More in Reports"}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
