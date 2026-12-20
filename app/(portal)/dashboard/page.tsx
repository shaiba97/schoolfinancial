"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownToLine,
  Plus,
  Printer,
} from "lucide-react";
import { useCurrency } from "@/components/portal/currency-provider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import type { DashboardStats, Position } from "@/lib/api/types";
import { useFinanceRealtimeEvent } from "@/lib/realtime/socket";
import { useI18n } from "@/lib/i18n/locale-provider";

type KpiTone = "neutral" | "good" | "bad" | "warn";

function fmtAt(iso: string | null, locale: string): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString(locale === "ar" ? "ar-u-nu-latn" : "en-GB", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });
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
          <span className={`text-[11px] leading-4 tracking-[0.05em] font-bold uppercase ${toneClass(tone)}`}>
            {badge}
          </span>
        ) : null}
      </div>
      <div className={`text-2xl font-semibold tracking-tight tabular-nums ${toneClass(tone)}`}>
        {value}
        {suffix ? <span className="text-sm font-normal text-muted-foreground"> {suffix}</span> : null}
      </div>
      {note ? <div className="text-[13px] leading-[18px] text-muted-foreground">{note}</div> : null}
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const { money } = useCurrency();
  const { t, locale, setLocale } = useI18n();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [staleBackend, setStaleBackend] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, p] = await Promise.all([
        financialApiFetch<Partial<DashboardStats>>("/finance/dashboard"),
        financialApiFetch<Position[]>("/finance/positions").catch(() => []),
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
      setPositions(Array.isArray(p) ? p.filter((x) => x.isActive) : []);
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

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-lg" />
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
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">
            Financial Affairs / Dashboard
          </p>
          <h1 className="mt-1 text-[32px] leading-[40px] font-bold tracking-[-0.02em] text-foreground">
            Financial Dashboard
          </h1>
          <p className="mt-1 text-[13px] leading-[18px] text-muted-foreground">
            Institutional ledger overview{stats.tenant?.name ? ` • ${stats.tenant.name}` : ""} • Live data
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={() => router.push("/payments")}>
            <Plus className="size-4" />
            Record Payment
          </Button>
          <Button type="button" variant="outline" onClick={() => router.push("/expenses")}>
            Add Expense
          </Button>
          <Button type="button" variant="outline" onClick={() => router.push("/payroll")}>
            Run Payroll
          </Button>
          <Button type="button" variant="outline" onClick={() => router.push("/discounts")}>
            Add Discount
          </Button>
          <Button type="button" variant="outline" onClick={() => window.print()}>
            <Printer className="size-4" />
            Print
          </Button>
        </div>
      </div>

      {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
      {staleBackend ? (
        <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-warning" role="status">
          {t("dashboard.staleBackend")}
        </div>
      ) : null}

      {/* KPI tiles */}
      <section aria-label="Key financial indicators" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiTile
          label="Total Collected"
          value={money(stats.totalCollected)}
          note={stats.collectionsChangePct == null ? "No previous month comparison" : `Compared with last month`}
          badge={stats.collectionsChangePct == null ? undefined : `${stats.collectionsChangePct >= 0 ? "+" : ""}${stats.collectionsChangePct}%`}
          tone={stats.collectionsChangePct == null ? "neutral" : stats.collectionsChangePct >= 0 ? "good" : "bad"}
        />
        <KpiTile
          label="Total Outflows"
          value={money(stats.outflows)}
          note={`Expenses ${money(stats.expenses)} • Payroll ${money(stats.payroll)}`}
          tone="neutral"
        />
        <KpiTile
          label="Net Liquidity"
          value={money(stats.netCashFlow)}
          note={netPositive ? "Positive cash position" : "Negative cash position"}
          badge={netPositive ? "Healthy" : "Deficit"}
          tone={netPositive ? "good" : "bad"}
        />
        <KpiTile
          label="Collections (Last Month)"
          value={money(stats.collectionsLastMonth)}
          note="Previous month collections"
        />
        <KpiTile
          label="Total Students"
          value={String(stats.totalStudents)}
          note="Active student records"
        />
        <KpiTile
          label="Total Teachers"
          value={String(stats.totalTeachers)}
          note="Active teacher records"
        />
        <KpiTile
          label="Monthly In vs Out"
          value={money(stats.totalCollected)}
          suffix={`/ ${money(stats.outflows)}`}
          note={`Net ${money(monthNet)}`}
          badge={monthNet >= 0 ? "Net +" : "Net -"}
          tone={monthNet >= 0 ? "good" : "bad"}
        />
        <KpiTile
          label="Collection Ratio"
          value={collectionRate == null ? "—" : `${collectionRate}%`}
          note="Collected share of (collected + outflows)"
          badge={collectionRate != null && collectionRate >= 50 ? "On Track" : undefined}
          tone={collectionRate != null && collectionRate >= 50 ? "good" : "neutral"}
        />
      </section>

      {/* Charts / summary row */}
      <section aria-label="Financial analytics" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-card border border-border rounded-lg flex flex-col">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
            <h2 className="text-[18px] leading-6 font-semibold text-foreground">Cash Flow Summary</h2>
            <div className="flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">
              <span className="flex items-center gap-1"><span className="size-2.5 bg-primary inline-block" />In</span>
              <span className="flex items-center gap-1"><span className="size-2.5 bg-border inline-block" />Out</span>
            </div>
          </div>
          <div className="p-4 flex-1">
            {(() => {
              const max = Math.max(stats.totalCollected, stats.outflows, stats.collectionsLastMonth, 1);
              const bars = [
                { label: "Last month", inV: stats.collectionsLastMonth, outV: 0 },
                { label: "Collected", inV: stats.totalCollected, outV: 0 },
                { label: "Outflows", inV: 0, outV: stats.outflows },
                { label: "Net", inV: Math.max(stats.netCashFlow, 0), outV: Math.max(-stats.netCashFlow, 0) },
              ];
              return (
                <div className="space-y-4">
                  <div className="grid grid-cols-4 gap-3 items-end h-44 border-b border-border pb-2">
                    {bars.map((b) => (
                      <div key={b.label} className="flex h-full items-end justify-center gap-1">
                        <div
                          className="w-6 bg-primary rounded-t-sm"
                          style={{ height: `${Math.max(4, (b.inV / max) * 100)}%` }}
                          title={`${b.label} in: ${money(b.inV)}`}
                        />
                        <div
                          className="w-6 bg-border rounded-t-sm"
                          style={{ height: `${Math.max(4, (b.outV / max) * 100)}%` }}
                          title={`${b.label} out: ${money(b.outV)}`}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-4 gap-3 text-center text-[11px] font-mono text-muted-foreground">
                    {bars.map((b) => (
                      <span key={b.label}>{b.label}</span>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        <div className="lg:col-span-5 bg-card border border-border rounded-lg flex flex-col">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
            <h2 className="text-[18px] leading-6 font-semibold text-foreground">Positions Summary</h2>
            <Button type="button" variant="ghost" size="sm" onClick={() => router.push("/payroll?tab=positions")}>
              Manage
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-muted text-muted-foreground text-[11px] uppercase tracking-[0.05em] font-bold">
                  <th className="py-2 px-3 border-b border-border">Position</th>
                  <th className="py-2 px-3 border-b border-border text-right">Base Salary</th>
                  <th className="py-2 px-3 border-b border-border text-right">Staff</th>
                </tr>
              </thead>
              <tbody className="text-[13px] divide-y divide-outline-variant">
                {positions.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-3 py-6 text-center text-muted-foreground">
                      No positions configured.
                    </td>
                  </tr>
                ) : (
                  positions.slice(0, 6).map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2 font-medium text-foreground">{p.title}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{money(p.baseSalary, p.currencyCode)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{p.staffCount}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Bottom panels */}
      <section aria-label="Operational panels" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-card border border-border rounded-lg flex flex-col">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
            <h2 className="text-[18px] leading-6 font-semibold text-foreground">Recent Activity</h2>
            <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Live feed</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-muted text-muted-foreground text-[11px] uppercase tracking-[0.05em] font-bold">
                  <th className="py-2 px-3 border-b border-border">Type</th>
                  <th className="py-2 px-3 border-b border-border">Subject</th>
                  <th className="py-2 px-3 border-b border-border text-right">Amount</th>
                  <th className="py-2 px-3 border-b border-border">Method</th>
                  <th className="py-2 px-3 border-b border-border">Date</th>
                </tr>
              </thead>
              <tbody className="text-[13px] divide-y divide-outline-variant">
                {recent.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                      {t("dashboard.noActivity")}
                    </td>
                  </tr>
                ) : (
                  recent.map((a, i) => (
                    <tr key={`${a.type}-${i}`}>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.04em] border ${
                            a.type === "COLLECTION"
                              ? "border-success/40 text-success bg-success/5"
                              : a.type === "EXPENSE"
                                ? "border-destructive/40 text-destructive bg-destructive/5"
                                : "border-border text-muted-foreground bg-muted/50"
                          }`}
                        >
                          {a.type}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-medium text-foreground">{a.title}</td>
                      <td className={`px-3 py-2 text-right font-mono tabular-nums ${a.amount < 0 ? "text-destructive" : "text-success"}`}>
                        {money(a.amount)}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">{a.method}</td>
                      <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{fmtAt(a.at, locale)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-card border border-border rounded-lg flex flex-col">
          <div className="px-4 py-3 border-b border-border">
            <h2 className="text-[18px] leading-6 font-semibold text-foreground">Quick Actions</h2>
          </div>
          <div className="p-4 flex flex-col gap-2">
            {[
              { label: "Record payment", href: "/payments" },
              { label: "Open fee management", href: "/fees" },
              { label: "View students accounts", href: "/students" },
              { label: "Run payroll", href: "/payroll" },
              { label: "Open reports", href: "/reports" },
            ].map((item) => (
              <button
                key={item.href}
                type="button"
                onClick={() => router.push(item.href)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-card hover:bg-muted/50 flex items-center justify-between text-[13px] text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
              >
                <span>{item.label}</span>
                <ArrowDownToLine className="size-4 text-muted-foreground rotate-[-90deg]" aria-hidden />
              </button>
            ))}
            <p className="mt-2 text-[11px] text-muted-foreground">
              Export actions are available in the Reports page.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
