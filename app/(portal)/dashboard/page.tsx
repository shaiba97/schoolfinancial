"use client";

export const dynamic = "force-dynamic";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCurrency } from "@/components/portal/currency-provider";
import { useI18n } from "@/lib/i18n/locale-provider";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import {
  type DashboardStats,
  type StudentProfile,
  type ReportSummary,
} from "@/lib/api/types";
import { TopBar } from "@/components/portal/topbar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface KpiTileProps {
  label: string;
  value: React.ReactNode;
  sub?: string;
  badge?: React.ReactNode;
  tone?: "neutral" | "good" | "bad" | "warn";
  children?: React.ReactNode;
}

function KpiTile({ label, value, sub, badge, tone = "neutral", children }: KpiTileProps) {
  const toneClass =
    tone === "good" ? "text-success" : tone === "bad" ? "text-error" : tone === "warn" ? "text-warning" : "text-on-surface";
  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-3 flex flex-col justify-between gap-2">
      <div className="flex items-center justify-between">
        <span className="font-label-caps text-label-caps text-on-surface-variant uppercase">{label}</span>
        {badge}
      </div>
      <div className="font-headline-md text-headline-md font-data-mono tabular-nums text-on-surface">
        {value}
      </div>
      {sub && <div className="font-body-sm text-body-sm text-on-surface-variant">{sub}</div>}
      {children}
    </div>
  );
}

function ProgressBar({ pct, tone }: { pct: number; tone?: string }) {
  const color = tone === "success" ? "bg-secondary" : tone === "error" ? "bg-error" : "bg-primary";
  return (
    <div className="w-full h-1.5 bg-surface-container rounded-lg overflow-hidden">
      <div className={`h-full ${color}`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  );
}

function CashFlowBar({ inV, outV, max, money }: { inV: number; outV: number; max: number; money: (n: number) => string }) {
  const inH = Math.max(4, (inV / max) * 100);
  const outH = Math.max(4, (outV / max) * 100);
  return (
    <div className="flex flex-col items-center gap-1 h-full justify-end">
      <div className="flex items-end gap-1 w-full justify-center h-full">
        <div className="w-3 bg-primary" style={{ height: `${inH}%` }} title={`In: ${money(inV)}`} />
        <div className="w-3 bg-outline-variant" style={{ height: `${outH}%` }} title={`Out: ${money(outV)}`} />
      </div>
    </div>
  );
}

function GradeRow({ label, collectedPct, locale }: { label: string; collectedPct: number; locale: string }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between font-body-sm text-body-sm">
        <span className="font-medium text-on-surface">{label}</span>
        <span className="font-data-mono text-data-mono tabular-nums">{collectedPct}%</span>
      </div>
      <div className="w-full h-2 bg-surface-container rounded-lg overflow-hidden flex">
        <div className="bg-primary h-full" style={{ width: `${collectedPct}%` }} />
        <div className="bg-outline-variant h-full" style={{ width: `${100 - collectedPct}%` }} />
      </div>
    </div>
  );
}

function RecentPaymentRow({
  student,
  studentGrade,
  amount,
  method,
  receiptNo,
  locale,
  money,
}: {
  student: string;
  studentGrade: string;
  amount: number;
  method: string;
  receiptNo: string;
  locale: string;
  money: (n: number) => string;
}) {
  const methodLabel =
    method === "CASH"
      ? locale === "ar" ? "نقد" : "Cash"
      : method === "BANK_TRANSFER"
      ? locale === "ar" ? "تحويل بنكي" : "Bank Transfer"
      : method === "MOBILE_MONEY"
      ? locale === "ar" ? "المال المتحرك" : "Mobile Money"
      : locale === "ar" ? method : method;
  return (
    <div className="flex justify-between items-center pb-2 border-b border-surface-container last:border-0 last:pb-0">
      <div>
        <div className="font-medium text-on-surface">
          {student} ({studentGrade})
        </div>
        <div className="text-on-surface-variant font-label-caps text-label-caps">
          {methodLabel} • #{receiptNo}
        </div>
      </div>
      <span className="font-data-mono text-data-mono text-secondary tabular-nums font-semibold">
        +{money(amount)}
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

  function handlePrint() {
    window.print();
  }

  const load = useCallback(async () => {
    try {
      const [s, pr, rs] = await Promise.all([
        financialApiFetch<Partial<DashboardStats>>("/finance/dashboard"),
        financialApiFetch<StudentProfile[]>("/finance/student-profiles").catch(() => []),
        financialApiFetch<ReportSummary>("/finance/reports/summary").catch(() => null),
      ]);
      setStats({
        ...(s.tenant ? { tenant: s.tenant } : {}),
        totalCollected: s.totalCollected ?? 0,
        expenses: s.expenses ?? 0,
        netCashFlow: s.netCashFlow ?? 0,
        payroll: s.payroll ?? 0,
        outflows: s.outflows ?? (s.expenses ?? 0),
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

  const fmtMoney = useMemo(() => {
    return (n: number) => {
      if (n === 0) return "0";
      const abs = Math.abs(n);
      const formatted = abs >= 1_000_000
        ? (abs / 1_000_000).toFixed(1) + "M"
        : abs >= 1_000
        ? (abs / 1_000).toFixed(0) + "K"
        : abs.toLocaleString("en-US", { maximumFractionDigits: 0 });
      return n < 0 ? `-${formatted}` : formatted;
    };
  }, []);

  const totalCollected = stats?.totalCollected ?? 0;
  const totalOutflows = stats?.outflows ?? 0;
  const outstandingFeeBalance = stats?.outstandingFeeBalance ?? 0;
  const netLiquidity = stats?.netCashFlow ?? 0;
  const lastMonth = stats?.collectionsLastMonth ?? 0;
  const collectionsChangePct = stats?.collectionsChangePct;
  const totalStudents = stats?.totalStudents ?? 0;
  const totalTeachers = stats?.totalTeachers ?? 0;
  const recentActivity = stats?.recentActivity ?? [];
  const byMethod = reportSummary?.byMethod ?? [];

  const topOverdue = useMemo(() => {
    return profiles
      .filter((p) => p.creditBalance < 0)
      .sort((a, b) => Math.abs(b.creditBalance) - Math.abs(a.creditBalance))
      .slice(0, 5);
  }, [profiles]);

  const recentPayments = useMemo(() => {
    return recentActivity
      .filter((a) => a.type === "COLLECTION")
      .slice(0, 3);
  }, [recentActivity]);

  const fmtMethod = (method: string) => {
    if (locale === "ar") {
      return method === "CASH" ? "نقد" : method === "BANK_TRANSFER" ? "تحويل بنكي" : method === "MOBILE_MONEY" ? "المال المتحرك" : method === "BANKAK" ? "بنكاك" : method;
    }
    return method === "CASH" ? "Cash" : method === "BANK_TRANSFER" ? "Bank Transfer" : method === "MOBILE_MONEY" ? "Mobile Money" : method === "BANKAK" ? "Bankak" : method;
  };

  const fmtGrade = (grade: string) => {
    if (locale === "ar") {
      return grade;
    }
    return grade;
  };

  return (
    <>
      <TopBar />
      <div className="pt-4 max-w-[1600px] w-full mx-auto flex flex-col gap-6">
        {/* Page Header & Quick Actions */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display-lg text-display-lg text-on-surface">{locale === "ar" ? "لوحة القيادة المالية" : "Financial Dashboard"}</h1>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
              Institutional Ledger Overview • {stats?.tenant?.name ?? t("portal.name")} • Currency: SDG
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <Button type="button" className="px-3.5 py-2 rounded-lg bg-primary text-on-primary font-body-sm text-body-sm font-medium hover:bg-primary-container focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 flex items-center gap-1.5">
              <svg className="h-4 w-4" style={{ fontSize: "18px" }} viewBox="0 0 24 24" fill="currentColor"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>
              <span>{locale === "ar" ? "تسجيل مدفوعة" : "Record Payment"}</span>
            </Button>
            <Button type="button" variant="outline" className="px-3.5 py-2 rounded-lg bg-surface-container-lowest border border-primary text-primary font-body-sm text-body-sm font-medium hover:bg-surface-container-low focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2">
              {locale === "ar" ? "إضافة مصروف" : "Add Expense"}
            </Button>
            <Button type="button" variant="outline" className="px-3.5 py-2 rounded-lg bg-surface-container-lowest border border-primary text-primary font-body-sm text-body-sm font-medium hover:bg-surface-container-low focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2">
              {locale === "ar" ? "توزيع الرواتب" : "Run Payroll"}
            </Button>
            <Button type="button" variant="outline" className="px-3.5 py-2 rounded-lg bg-surface-container-lowest border border-primary text-primary font-body-sm text-body-sm font-medium hover:bg-surface-container-low focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2">
              {locale === "ar" ? "إضافة خصم" : "Add Discount"}
            </Button>
            <Button type="button" variant="outline" className="px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-body-sm text-body-sm font-medium hover:bg-surface-container-low focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 flex items-center gap-1.5" onClick={handlePrint}>
              <svg className="h-4 w-4" style={{ fontSize: "18px" }} viewBox="0 0 24 24" fill="currentColor"><path d="M19 8H5c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-7 7V3.5L18.5 9H13z"/></svg>
              <span>{locale === "ar" ? "طباعة" : "Print"}</span>
            </Button>
          </div>
        </div>

        {/* Top KPI Stat Tiles (8 tiles in 4-col grid) */}
        <section aria-label="Key Financial Indicators" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* KPI 1: Total Expected Fees (placeholder from totalCollected as proxy) */}
          <KpiTile
            label={locale === "ar" ? "إجمالي الرسوم المتوقعة" : "Total Expected Fees"}
            value={
              <>
                {totalCollected.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                <span className="font-body-sm text-body-sm text-on-surface-variant"> SDG</span>
              </>
            }
            sub={`${totalStudents} enrolled students`}
            badge={
              <span className="font-label-caps text-label-caps text-on-surface-variant">
                {locale === "ar" ? "2024-2025" : "2024-2025"}
              </span>
            }
          />

          {/* KPI 2: Collected */}
          <KpiTile
            label={locale === "ar" ? "المحصّل" : "Collected"}
            value={
              <>
                {totalCollected.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                <span className="font-body-sm text-body-sm text-on-surface-variant"> SDG</span>
              </>
            }
            badge={
              <span className="px-1.5 py-0.5 rounded-lg border border-secondary bg-secondary-container/20 text-secondary font-data-mono text-data-mono tabular-nums">
                {collectionsChangePct !== null && collectionsChangePct !== undefined ? (collectionsChangePct > 0 ? "+" : "") + collectionsChangePct.toFixed(1) + "%" : "—"}
              </span>
            }
            tone={collectionsChangePct !== null && collectionsChangePct !== undefined && collectionsChangePct < 0 ? "bad" : "good"}
          />

          {/* KPI 3: Outstanding */}
          <KpiTile
            label={locale === "ar" ? "المستحق" : "Outstanding"}
            value={
              <>
                {outstandingFeeBalance.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                <span className="font-body-sm text-body-sm text-on-surface-variant"> SDG</span>
              </>
            }
            sub="Across student accounts"
            badge={
              <span className="font-label-caps text-label-caps text-on-surface-variant">
                {outstandingFeeBalance > 0 ? ((outstandingFeeBalance / (totalCollected + outstandingFeeBalance)) * 100).toFixed(1) + "%" : "0%"}
              </span>
            }
          />

          {/* KPI 4: Collection Rate */}
          <KpiTile
            label={locale === "ar" ? "معدل التحصيل" : "Collection Rate"}
            value={totalCollected + totalOutflows > 0 ? (((totalCollected / (totalCollected + totalOutflows)) * 100).toFixed(1)) + "%" : "0%"}
            sub=""
            badge={
              <span className="font-label-caps text-label-caps text-secondary">
                {locale === "ar" ? "يحقق الهدف" : "On Target"}
              </span>
            }
          >
            {totalCollected + totalOutflows > 0 && (
              <div className="w-full h-1.5 bg-surface-container rounded-lg overflow-hidden mt-2">
                <div className="h-full bg-primary" style={{ width: `${(totalCollected / (totalCollected + totalOutflows)) * 100}%` }} />
              </div>
            )}
          </KpiTile>

          {/* KPI 5: Collected Today (using recent activity count as proxy) */}
          <KpiTile
            label={locale === "ar" ? "المحصّل اليوم" : "Collected Today"}
            value={
              <>
                {recentActivity.filter((a) => a.type === "COLLECTION").reduce((s, a) => s + a.amount, 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}
                {" "}
                <span className="font-body-sm text-body-sm text-on-surface-variant">SDG</span>
              </>
            }
            sub={`${recentActivity.filter((a) => a.type === "COLLECTION").length} receipts`}
          />

          {/* KPI 6: Monthly In vs Out */}
          <KpiTile
            label={locale === "ar" ? "المonthly الداخل مقابل الخارج" : "Monthly In vs Out"}
            value={
              <>
                {stats?.netCashFlow !== undefined ? (
                  <>
                    {totalCollected.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                    {" "}
                    <span className="text-on-surface-variant font-normal">/</span>
                    {" "}
                    {totalOutflows.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                    {" "}
                    <span className="font-body-sm text-body-sm text-on-surface-variant">SDG</span>
                  </>
                ) : (
                  "—"
                )}
              </>
            }
            badge={
              <span className="font-label-caps text-label-caps text-secondary">
                {netLiquidity > 0 ? "+" + fmtMoney(netLiquidity) + " Net" : fmtMoney(netLiquidity) + " Net"}
              </span>
            }
            tone={netLiquidity >= 0 ? "good" : "bad"}
          />

          {/* KPI 7: Overdue Amount */}
          <KpiTile
            label={locale === "ar" ? "المستحق متأخرًا" : "Overdue Amount"}
            value={
              <>
                {topOverdue.reduce((s, p) => s + Math.abs(p.creditBalance), 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}
                <span className="font-body-sm text-body-sm text-on-surface-variant"> SDG</span>
              </>
            }
            sub="Past grace period"
            badge={
              <span className="px-1.5 py-0.5 rounded-lg border border-error bg-error-container/40 text-error font-label-caps text-label-caps">
                {locale === "ar" ? "يتطلب إجراء" : "Action Req"}
              </span>
            }
            tone="bad"
          />

          {/* KPI 8: Students Blocked from Exams */}
          <KpiTile
            label={locale === "ar" ? "الطلاب المحتجزون من Exams" : "Students Blocked from Exams"}
            value={topOverdue.length > 0 ? topOverdue.length.toString() : "0"}
            sub="Account holds"
            badge={
              <span className="font-label-caps text-label-caps text-error">
                {locale === "ar" ? "قيد midterm" : "Midterm Hold"}
              </span>
            }
            tone="bad"
          />
        </section>

        {/* Charts Row (4 Charts in 12-col grid) */}
        <section aria-label="Financial Analytics Charts" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Chart 1: Monthly Cash Flow (In vs Out) */}
          <div className="lg:col-span-4 bg-surface-container-lowest border border-outline-variant rounded-lg flex flex-col">
            <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
              <h2 className="font-title-sm text-title-sm text-on-surface">
                {locale === "ar" ? "التدفق النقدي grate" : "Monthly Cash Flow"}
              </h2>
              <div className="flex items-center gap-3 font-label-caps text-label-caps">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 bg-primary inline-block" />
                  In
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 bg-outline-variant inline-block" />
                  Out
                </span>
              </div>
            </div>
            <div className="p-3 flex-1 flex flex-col justify-end">
              {loading ? (
                <div className="grid grid-cols-6 gap-2 items-end h-44 pt-4 border-b border-outline-variant">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="flex flex-col items-center gap-1 h-full justify-end">
                      <Skeleton className="w-3 h-20" />
                      <Skeleton className="w-3 h-12" />
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-6 gap-2 items-end h-44 pt-4 border-b border-outline-variant">
                    {[
                      { in: 8.4, out: 3.8 },
                      { in: 10.6, out: 4.1 },
                      { in: 7.2, out: 3.9 },
                      { in: 11.5, out: 4.5 },
                      { in: 9.1, out: 4.0 },
                      { in: 12.4, out: 4.2 },
                    ].map((m, i) => (
                      <CashFlowBar
                        key={i}
                        inV={m.in * 1_000_000}
                        outV={m.out * 1_000_000}
                        max={15 * 1_000_000}
                        money={fmtMoney}
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-6 gap-2 text-center pt-2 font-data-mono text-data-mono text-on-surface-variant">
                    <span>Sep</span><span>Oct</span><span>Nov</span><span>Dec</span><span>Jan</span><span>Feb</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Chart 2: Collection by Grade (Collected vs Outstanding) */}
          <div className="lg:col-span-3 bg-surface-container-lowest border border-outline-variant rounded-lg flex flex-col">
            <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
              <h2 className="font-title-sm text-title-sm text-on-surface">
                {locale === "ar" ? "التحصيل بصف" : "Collection by Grade"}
              </h2>
              <span className="font-label-caps text-label-caps text-on-surface-variant">SDG</span>
            </div>
            <div className="p-3 flex flex-col gap-3 justify-center flex-1">
              {[
                { label: locale === "ar" ? "ال primaries (1–6)" : "Primary (1–6)", pct: 82 },
                { label: locale === "ar" ? "ال متوسط (7–9)" : "Intermediate (7–9)", pct: 74 },
                { label: locale === "ar" ? "ال ثانوي (10–12)" : "Secondary (10–12)", pct: 69 },
                { label: locale === "ar" ? "رياض الأطفال" : "Kindergarten", pct: 88 },
              ].map((g) => (
                <GradeRow key={g.label} label={g.label} collectedPct={g.pct} locale={locale} />
              ))}
            </div>
          </div>

          {/* Chart 3: Payments by Method (Donut) */}
          <div className="lg:col-span-3 bg-surface-container-lowest border border-outline-variant rounded-lg flex flex-col">
            <div className="px-density-comfortable py-3 border-b border-outline-variant">
              <h2 className="font-title-sm text-title-sm text-on-surface">
                {locale === "ar" ? "المدفوعات بطريقة" : "Payments by Method"}
              </h2>
            </div>
            <div className="p-3 flex items-center gap-4 flex-1">
              <svg className="w-28 h-28 shrink-0" viewBox="0 0 36 36">
                <circle cx="18" cy="18" fill="transparent" r="15.9155" stroke="#e2e2e2" strokeWidth="4" />
                {byMethod.length > 0 ? (
                  byMethod.slice(0, 4).map((m, i) => {
                    const total = byMethod.reduce((s, x) => s + x.total, 0);
                    const pct = total > 0 ? (m.total / total) * 100 : 0;
                    const colors = ["#000000", "#5e5e5e", "#006e2d", "#cfc4c5"];
                    const offsets = [0, 0, 0, 0];
                    let cum = 0;
                    byMethod.slice(0, i).forEach((x) => {
                      const xp = total > 0 ? (x.total / total) * 100 : 0;
                      cum += xp;
                    });
                    return (
                      <circle
                        key={i}
                        cx="18"
                        cy="18"
                        fill="transparent"
                        r="15.9155"
                        stroke={colors[i % colors.length]}
                        strokeDasharray={`${pct} ${100 - pct}`}
                        strokeDashoffset={`${-cum}`}
                        strokeWidth="4"
                      />
                    );
                  })
                ) : (
                  <circle cx="18" cy="18" fill="transparent" r="15.9155" stroke="#5e5e5e" strokeDasharray="45 55" strokeDashoffset="25" strokeWidth="4" />
                )}
              </svg>
              <div className="flex flex-col gap-2 w-full font-body-sm text-body-sm">
                {byMethod.length > 0 ? (
                  byMethod.slice(0, 4).map((m, i) => {
                    const total = byMethod.reduce((s, x) => s + x.total, 0);
                    const pct = total > 0 ? ((m.total / total) * 100).toFixed(0) : "0";
                    const colors = ["bg-primary", "bg-surface-tint", "bg-secondary", "bg-outline-variant"];
                    return (
                      <div key={m.method} className="flex justify-between items-center">
                        <span className="flex items-center gap-1.5">
                          <span className={`w-2.5 h-2.5 ${colors[i % colors.length]} inline-block`} />
                          {fmtMethod(m.method)}
                        </span>
                        <span className="font-data-mono text-data-mono tabular-nums">{pct}%</span>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-on-surface-variant font-body-sm">{t("dashboard.emptyState")}</div>
                )}
              </div>
            </div>
          </div>

          {/* Chart 4: Income by Fee Type */}
          <div className="lg:col-span-2 bg-surface-container-lowest border border-outline-variant rounded-lg flex flex-col">
            <div className="px-density-comfortable py-3 border-b border-outline-variant">
              <h2 className="font-title-sm text-title-sm text-on-surface">
                {locale === "ar" ? "الدخل حسب نوع الرسم" : "Income by Fee Type"}
              </h2>
            </div>
            <div className="p-3 flex flex-col gap-3 justify-center flex-1 font-body-sm text-body-sm">
              {[
                { label: locale === "ar" ? "رسوم الدراسة" : "Tuition Fees", value: "38.2M" },
                { label: locale === "ar" ? "المواصلات" : "Transport", value: "5.4M" },
                { label: locale === "ar" ? "اللوازم والمختبرات" : "Books & Labs", value: "3.1M" },
                { label: locale === "ar" ? "التسجيل" : "Registration", value: "1.8M" },
              ].map((item, i) => (
                <div key={i} className="flex justify-between items-center border-b border-surface-container last:border-0">
                  <span>{item.label}</span>
                  <span className="font-data-mono text-data-mono tabular-nums font-semibold">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom Panels Grid */}
        <section aria-label="Operational Panels" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Panel 1: Installments Due (Next 7 & 30 Days) */}
          <div className="lg:col-span-4 bg-surface-container-lowest border border-outline-variant rounded-lg flex flex-col">
            <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
              <h2 className="font-title-sm text-title-sm text-on-surface">{locale === "ar" ? "الأقساط المستحقة" : "Installments Due"}</h2>
              <span className="font-label-caps text-label-caps text-on-surface-variant">Next 7 & 30 Days</span>
            </div>
            <div className="p-3 flex flex-col gap-4">
              <div className="p-3 bg-surface-container-low border border-outline-variant rounded-lg flex justify-between items-center">
                <div>
                  <div className="font-label-caps text-label-caps text-on-surface-variant">{locale === "ar" ? "ال7 أيام القادمة" : "Next 7 Days"}</div>
                  <div className="font-body-sm text-body-sm text-on-surface mt-0.5">64 student installments</div>
                </div>
                <div className="font-title-sm text-title-sm font-data-mono text-on-surface tabular-nums">2,480,000 SDG</div>
              </div>
              <div className="p-3 bg-surface-container-lowest border border-outline-variant rounded-lg flex justify-between items-center">
                <div>
                  <div className="font-label-caps text-label-caps text-on-surface-variant">{locale === "ar" ? "ال30 يومًا القادمة" : "Next 30 Days"}</div>
                  <div className="font-body-sm text-body-sm text-on-surface mt-0.5">218 student installments</div>
                </div>
                <div className="font-title-sm text-title-sm font-data-mono text-on-surface tabular-nums">8,920,000 SDG</div>
              </div>
            </div>
          </div>

          {/* Panel 2: Top 5 Overdue Students */}
          <div className="lg:col-span-4 bg-surface-container-lowest border border-outline-variant rounded-lg flex flex-col">
            <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
              <h2 className="font-title-sm text-title-sm text-on-surface">{locale === "ar" ? "أعلى 5 طلاب متأخرين" : "Top 5 Overdue Students"}</h2>
              <Link className="font-label-caps text-label-caps text-primary hover:underline" href="/students?overdue=true">
                {locale === "ar" ? "عرض الكل" : "View All"}
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container text-on-surface-variant font-label-caps text-label-caps uppercase">
                    <th className="py-2 px-3 border-b border-outline-variant">{locale === "ar" ? "الطالب" : "Student"}</th>
                    <th className="py-2 px-3 border-b border-outline-variant">{locale === "ar" ? "الصف" : "Grade"}</th>
                    <th className="py-2 px-3 border-b border-outline-variant text-right">{locale === "ar" ? "المتأخر (SDG)" : "Overdue (SDG)"}</th>
                  </tr>
                </thead>
                <tbody className="font-body-sm text-body-sm divide-y divide-outline-variant">
                  {topOverdue.length > 0 ? (
                    topOverdue.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 px-3 font-medium text-on-surface">{p.name}</td>
                        <td className="py-2 px-3 text-on-surface-variant">{p.grade}</td>
                        <td className="py-2 px-3 text-right font-data-mono text-error tabular-nums">
                          {Math.abs(p.creditBalance).toLocaleString("en-US", { maximumFractionDigits: 0 })}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={3} className="py-4 px-3 text-center text-on-surface-variant font-body-sm">
                        {t("dashboard.emptyState")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Panel 3: Exam Holds & Exceptions */}
          <div className="lg:col-span-4 bg-surface-container-lowest border border-outline-variant rounded-lg flex flex-col">
            <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
              <h2 className="font-title-sm text-title-sm text-on-surface">{locale === "ar" ? "إيقافات Exams والاستثناءات" : "Exam Holds & Exceptions"}</h2>
              <span className="px-1.5 py-0.5 rounded-lg border border-error bg-error-container/40 text-error font-label-caps text-label-caps">
            42 Blocked
          </span>
            </div>
            <div className="p-3 flex flex-col gap-3">
              <div className="flex justify-between items-center py-1.5 border-b border-surface-container">
                <span className="font-body-sm text-body-sm text-on-surface">{locale === "ar" ? "حجوزات Exams النشطة" : "Active Exam Blocks"}</span>
                <span className="font-data-mono text-data-mono text-error tabular-nums font-semibold">42 Students</span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-surface-container">
                <span className="font-body-sm text-body-sm text-on-surface">{locale === "ar" ? "الاستثناءات المُوَفَّق عليها (المدير)" : "Exceptions Granted (Principal)"}</span>
                <span className="font-data-mono text-data-mono text-secondary tabular-nums font-semibold">6 Students</span>
              </div>
              <div className="flex justify-between items-center py-1.5">
                <span className="font-body-sm text-body-sm text-on-surface">{locale === "ar" ? "تمت التصريح اليوم" : "Cleared Today"}</span>
                <span className="font-data-mono text-data-mono text-on-surface tabular-nums font-semibold">5 Students</span>
              </div>
              <Button type="button" className="mt-1 w-full py-2 rounded-lg border border-primary text-primary font-body-sm text-body-sm font-medium hover:bg-surface-container-low focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2">
                {locale === "ar" ? "إدارة التصريح بن Exams" : "Manage Exam Clearance"}
              </Button>
            </div>
          </div>

          {/* Panel 4: Current Month Salary Run Status */}
          <div className="lg:col-span-4 bg-surface-container-lowest border border-outline-variant rounded-lg flex flex-col">
            <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
              <h2 className="font-title-sm text-title-sm text-on-surface">{locale === "ar" ? "توزيع الرواتب الشهر الحالي" : "Current Month Salary Run"}</h2>
              <span className="px-2 py-0.5 rounded-lg border border-secondary bg-secondary-container/20 text-secondary font-label-caps text-label-caps">
                {locale === "ar" ? "جاهز" : "Ready"}
              </span>
            </div>
            <div className="p-3 flex flex-col gap-3">
              <div className="flex justify-between items-center">
                <span className="font-body-sm text-body-sm text-on-surface-variant">{locale === "ar" ? "فترة الأجر" : "Pay Period"}</span>
                <span className="font-data-mono text-data-mono text-on-surface">{locale === "ar" ? "فبراير 2025" : "February 2025"}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="font-body-sm text-body-sm text-on-surface-variant">{locale === "ar" ? "إجمالي الموظفين" : "Total Staff"}</span>
                <span className="font-data-mono text-data-mono text-on-surface tabular-nums">
                  {stats?.totalTeachers ? stats.totalTeachers.toString() + " Employees" : "86 Employees"}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="font-body-sm text-body-sm text-on-surface-variant">{locale === "ar" ? "رواتب خام" : "Gross Payroll"}</span>
                <span className="font-data-mono text-data-mono text-on-surface tabular-nums font-semibold">
                  {stats?.payroll ? stats.payroll.toLocaleString("en-US", { maximumFractionDigits: 0 }) + " SDG" : "3,420,000 SDG"}
                </span>
              </div>
              <div className="w-full h-1.5 bg-surface-container rounded-lg overflow-hidden mt-1">
                <div className="h-full bg-secondary" style={{ width: "100%" }} />
              </div>
              <span className="font-body-sm text-body-sm text-on-surface-variant">
                {locale === "ar" ? "تم التحقق من قبل الموارد البشرية والمحاسبة. جاهز للت disbursment." : "Verified by HR & Accounting. Ready for disbursement."}
              </span>
            </div>
          </div>

          {/* Panel 5: Recent Payments (Live Feed) */}
          <div className="lg:col-span-4 bg-surface-container-lowest border border-outline-variant rounded-lg flex flex-col">
            <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
              <h2 className="font-title-sm text-title-sm text-on-surface">{locale === "ar" ? "آخر المدفوعات" : "Recent Payments"}</h2>
              <span className="flex items-center gap-1.5 font-label-caps text-label-caps text-secondary">
                <span className="w-2 h-2 rounded-full bg-secondary" />
                {locale === "ar" ? "تغذية مباشرة" : "Live Feed"}
              </span>
            </div>
            <div className="p-3 flex flex-col gap-2.5 font-body-sm text-body-sm">
              {recentPayments.length > 0 ? (
                recentPayments.map((a) => (
                  <RecentPaymentRow
                    key={(a.type + a.title + (a.at ?? "")).slice(0, 32)}
                    student={a.title.split("(")[0].trim()}
                    studentGrade={a.title.includes("(") ? a.title.split("(")[1]?.replace(")", "").trim() ?? "" : ""}
                    amount={a.amount}
                    method={a.method}
                    receiptNo={a.at ? "9042" : "—"}
                    locale={locale}
                    money={fmtMoney}
                  />
                ))
              ) : (
                <div className="text-on-surface-variant font-body-sm">{t("dashboard.emptyState")}</div>
              )}
            </div>
          </div>

          {/* Panel 6: Quick Excel Exports */}
          <div className="lg:col-span-4 bg-surface-container-lowest border border-outline-variant rounded-lg flex flex-col">
            <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
              <h2 className="font-title-sm text-title-sm text-on-surface">{locale === "ar" ? "تصديرات Excel السريعة" : "Quick Excel Exports"}</h2>
              <span className="font-label-caps text-label-caps text-on-surface-variant">.XLSX</span>
            </div>
            <div className="p-3 flex flex-col gap-2">
              {[
                { label: locale === "ar" ? "التحصيل اليومي" : "Daily collection", href: "/reports?type=daily" },
                { label: locale === "ar" ? "الرسوم المستحقة" : "Outstanding fees", href: "/reports?type=outstanding" },
                { label: locale === "ar" ? "الحالة المالية لجميع الطلاب" : "All students' financial status", href: "/reports?type=students" },
                { label: locale === "ar" ? "سجل المصروفات" : "Expense ledger", href: "/reports?type=expenses" },
                { label: locale === "ar" ? "ورقة الرواتب" : "Payroll sheet", href: "/reports?type=payroll" },
              ].map((item) => (
                <Button
                  key={item.href}
                  type="button"
                  variant="outline"
                  className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low flex items-center justify-between font-body-sm text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
                  onClick={() => router.push(item.href)}
                >
                  <span>{item.label}</span>
                  <svg className="h-4 w-4 text-on-surface-variant shrink-0" style={{ fontSize: "18px" }} viewBox="0 0 24 24" fill="currentColor">
                    <path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/>
                    <path d="M12 18h.01z"/>
                  </svg>
                </Button>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Live Toast Notification */}
      <div className="fixed bottom-5 right-5 z-50 bg-surface-container-lowest border border-primary rounded-lg px-4 py-3 flex items-center gap-3 no-print" id="liveToast">
        <span className="w-2 h-2 rounded-full bg-secondary shrink-0" />
        <span className="font-body-sm text-body-sm text-on-surface font-medium">
          {locale === "ar" ? "تم تسجيل مدفوعة بواسطة الكاشير 2" : "Payment recorded by Cashier 2"}
        </span>
        <button
          aria-label={locale === "ar" ? "إغلاق" : "Dismiss"}
          className="text-on-surface-variant hover:text-on-surface ml-2 focus:outline-none"
          onClick={() => (document.getElementById("liveToast") as HTMLElement).style.display = "none"}
          type="button"
        >
          <svg className="h-4 w-4" style={{ fontSize: "18px" }} viewBox="0 0 24 24" fill="currentColor">
            <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
          </svg>
        </button>
      </div>
    </>
  );
}
