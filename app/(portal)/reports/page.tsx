"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCurrency } from "@/components/portal/currency-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Download, Search } from "lucide-react";
import { financialApiFetch } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { MessageKey } from "@/lib/i18n/locale-provider";
import { formatDateTime } from "@/lib/utils";
import type { LedgerRow, ReportSummary } from "@/lib/api/types";
import { ExportReportModal } from "@/components/finance/export-report-modal";

const METHOD_KEYS: Record<string, MessageKey> = {
  cash: "payments.methodCash",
  bankak: "payments.methodBankak",
  fawry: "payments.methodFawry",
  okash: "payments.methodOkash",
  al_mashriq: "payments.methodAlMashriq",
  CASH: "ledger.methodCash",
  BANKAK: "ledger.methodBankak",
  FAWRY: "ledger.methodFawry",
  OKASH: "ledger.methodOkash",
  AL_MASHRIQ: "ledger.methodAlMashriq",
};

type Preset = "today" | "week" | "month" | "custom";

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function presetRange(p: Preset): { from: string; to: string } {
  const now = new Date();
  if (p === "today") {
    const t = isoDay(now);
    return { from: t, to: t };
  }
  if (p === "week") {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    return { from: isoDay(start), to: isoDay(now) };
  }
  return {
    from: `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`,
    to: isoDay(now),
  };
}

function rangeLabel(from: string, to: string): string {
  return from === to ? from : `${from} → ${to}`;
}

const HUB_GROUPS: { title: string; icon: string; count: string; items: string[] }[] = [
  { title: "Fees", icon: "payments", count: "05", items: ["Collection Summary", "Outstanding & Aging", "Installment Compliance", "All Students' Financial Status", "Discounts & Scholarships"] },
  { title: "Cash", icon: "account_balance", count: "03", items: ["Daily Collection & Closing", "Payments by Method", "Cash Flow"] },
  { title: "Expenses", icon: "trending_down", count: "03", items: ["By Category", "Budget vs Actual", "Ledger"] },
  { title: "Payroll, Summary & Audit", icon: "fact_check", count: "05", items: ["Payroll: Monthly Payroll", "Payroll: Payment History", "Summary: Income Statement", "Exams: Blocked Students & Exceptions", "Audit: Financial Activity Log"] },
];

export default function ReportsPage() {
  return (
    <Suspense fallback={<div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>}>
      <ReportsContent />
    </Suspense>
  );
}

function ReportsContent() {
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const param = searchParams.get("tab");
  const paramTab = param === "ledger" ? "ledger" : "summary";
  const [tab, setTab] = useState(paramTab);
  const [preset, setPreset] = useState<Preset>("month");
  const [from, setFrom] = useState(() => presetRange("month").from);
  const [to, setTo] = useState(() => presetRange("month").to);
  const [exportOpen, setExportOpen] = useState(false);
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [rows, setRows] = useState<LedgerRow[]>([]);
  const [activeReport, setActiveReport] = useState("Outstanding & Aging");
  const [selectedHub, setSelectedHub] = useState<string | null>("Outstanding & Aging");

  useEffect(() => {
    const p = searchParams.get("tab");
    setTab(p === "ledger" ? "ledger" : "summary");
  }, [searchParams]);

  function changeTab(v: string | null) {
    if (!v) return;
    setTab(v);
    router.replace(`/reports?tab=${v}`);
  }

  function changePreset(v: string | null) {
    if (!v || (v !== "today" && v !== "week" && v !== "month" && v !== "custom")) return;
    setPreset(v);
    if (v !== "custom") {
      const r = presetRange(v);
      setFrom(r.from);
      setTo(r.to);
    }
  }

  const qs = useMemo(() => `from=${from}&to=${to}`, [from, to]);

  const loadSummary = useCallback(async () => {
    try {
      const data = await financialApiFetch<ReportSummary>(`/finance/reports/summary?${qs}`);
      setSummary(data);
    } catch {
      setSummary(null);
    }
  }, [qs]);

  const loadLedger = useCallback(async () => {
    try {
      const data = await financialApiFetch<LedgerRow[]>(`/finance/reports/ledger?${qs}`);
      setRows(Array.isArray(data) ? data : []);
    } catch {
      setRows([]);
    }
  }, [qs]);

  useEffect(() => { loadSummary(); loadLedger(); }, [loadSummary, loadLedger]);

  function pickReport(name: string) {
    setSelectedHub(name);
    setActiveReport(name);
  }

  return (
    <div className="space-y-6">
      {/* Reports Hub */}
      <section aria-label="Reports Hub" id="reports-hub-section">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Reports Hub — Grouped by Area</h2>
          <span className="text-[13px] text-muted-foreground">16 Standard Institutional Reports</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {HUB_GROUPS.map((g) => (
            <Card key={g.title}>
              <CardHeader className="flex flex-row items-center justify-between pb-2 border-b">
                <div className="flex items-center gap-2">
                  <span className="text-[18px] text-foreground">{g.icon === "payments" ? "💳" : g.icon === "account_balance" ? "🏦" : g.icon === "trending_down" ? "📉" : "✅"}</span>
                  <CardTitle className="text-[16px] font-semibold">{g.title}</CardTitle>
                </div>
                <span className="font-mono text-[13px] text-muted-foreground">{g.count}</span>
              </CardHeader>
              <CardContent className="p-2">
                <ul className="flex flex-col gap-1">
                  {g.items.map((name) => (
                    <li key={name}>
                      <button
                        type="button"
                        onClick={() => pickReport(name)}
                        className={`w-full text-left px-2 py-1.5 rounded text-[13px] flex items-center justify-between transition-colors ${
                          selectedHub === name
                            ? "bg-muted text-primary font-bold border-l-2 border-primary"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                        }`}
                      >
                        <span>{name}</span>
                        <span className="text-[16px]">›</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Active Report Viewer */}
      <section aria-label="Active Report Viewer" className="bg-card border border-border rounded-lg flex flex-col">
        <div className="p-4 border-b flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Active Report Viewer</span>
              <span className="px-2 py-0.5 rounded border border-border bg-muted text-[11px] font-bold uppercase tracking-[0.05em] text-foreground">LIVE LEDGER</span>
            </div>
            <h2 className="text-2xl font-bold text-foreground" id="active-report-title">{activeReport}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2" id="viewer-actions">
            <Button variant="outline" size="sm" onClick={() => setExportOpen(true)}>
              <Download className="size-4 mr-1" /> Export Excel
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              Print (A4)
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              Save PDF
            </Button>
          </div>
        </div>

        {/* Filters */}
        <div className="p-4 bg-muted border-b grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Period</label>
            <Select value={preset} onValueChange={(v) => { if (v) changePreset(v); }}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="today">{t("reports.presetToday")}</SelectItem>
                <SelectItem value="week">{t("reports.presetWeek")}</SelectItem>
                <SelectItem value="month">{t("reports.presetMonth")}</SelectItem>
                <SelectItem value="custom">{t("reports.presetCustom")}</SelectItem>
              </SelectContent>
            </Select>
            {preset === "custom" && (
              <div className="flex gap-2 mt-1">
                <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
                <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
              </div>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Ledger Type</label>
            <Select value={tab} onValueChange={(v) => { if (v) changeTab(v); }}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="summary">{t("reports.tabSummary")}</SelectItem>
                <SelectItem value="ledger">{t("reports.tabLedger")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Level</label>
            <Select disabled>
              <SelectTrigger><SelectValue placeholder="All Levels" /></SelectTrigger>
              <SelectContent><SelectItem value="all">All Levels</SelectItem></SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Grade / Class</label>
            <Select disabled>
              <SelectTrigger><SelectValue placeholder="All Grades" /></SelectTrigger>
              <SelectContent><SelectItem value="all">All Grades</SelectItem></SelectContent>
            </Select>
          </div>
        </div>

        <Tabs value={tab} onValueChange={(v) => { if (v) changeTab(v); }} className="space-y-4 p-4">
          <TabsContent value="summary">
            <SummaryView summary={summary} />
          </TabsContent>
          <TabsContent value="ledger">
            <LedgerView rows={rows} />
          </TabsContent>
        </Tabs>
      </section>

      <ExportReportModal
        open={exportOpen}
        onOpenChange={setExportOpen}
        rangeLabel={rangeLabel(from, to)}
        summary={summary}
        rows={rows}
      />
    </div>
  );
}

function SummaryView({ summary }: { summary: ReportSummary | null }) {
  const { money } = useCurrency();
  const { t } = useI18n();
  if (!summary) return <div className="text-center py-12 text-muted-foreground">No summary data.</div>;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">{t("reports.totalCollections")}</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold font-mono tabular-nums">{money(summary.collections)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">{t("reports.totalExpenses")}</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold font-mono tabular-nums text-destructive">{money(summary.expenses)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">{t("reports.totalDiscounts")}</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold font-mono tabular-nums text-secondary">{money(summary.discounts)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">{t("reports.netCashFlow")}</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold font-mono tabular-nums">{money(summary.net)}</CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader><CardTitle>{t("reports.methodBreakdown")}</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("reports.colChannel")}</TableHead>
                <TableHead>{t("reports.colTransactions")}</TableHead>
                <TableHead>{t("reports.colTotalRevenue")}</TableHead>
                <TableHead>{t("reports.colShare")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {summary.byMethod.map((m) => (
                <TableRow key={m.method}>
                  <TableCell><Badge variant="secondary">{METHOD_KEYS[m.method] ? t(METHOD_KEYS[m.method]) : m.method}</Badge></TableCell>
                  <TableCell>{m.count}</TableCell>
                  <TableCell className="text-success">{money(m.total)}</TableCell>
                  <TableCell>{m.share}%</TableCell>
                </TableRow>
              ))}
              {summary.byMethod.length === 0 && (
                <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">{t("reports.noneInRange")}</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function LedgerView({ rows }: { rows: LedgerRow[] }) {
  const { money } = useCurrency();
  const { t, locale } = useI18n();
  const [type, setType] = useState("all");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => rows.filter((r) => {
    if (type === "collections" && r.type !== "COLLECTION") return false;
    if (type === "expenses" && r.type !== "EXPENSE" && r.type !== "PAYROLL") return false;
    if (type === "discounts" && r.type !== "DISCOUNT") return false;
    if (search) {
      const hay = `${r.title} ${r.ref} ${r.by}`.toLowerCase();
      if (!hay.includes(search.toLowerCase())) return false;
    }
    return true;
  }), [rows, type, search]);

  const total = useMemo(() => filtered.reduce((s, r) => s + r.amount, 0), [filtered]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Select value={type} onValueChange={(v) => { if (v) setType(v); }}>
          <SelectTrigger className="w-52"><SelectValue placeholder={t("reports.type")} /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("reports.allTypes")}</SelectItem>
            <SelectItem value="collections">{t("reports.typeCollections")}</SelectItem>
            <SelectItem value="expenses">{t("reports.typeExpenses")}</SelectItem>
            <SelectItem value="discounts">{t("reports.typeDiscounts")}</SelectItem>
          </SelectContent>
        </Select>
        <div className="relative flex-1 min-w-52">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder={t("reports.ledgerSearch")} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("reports.colDateTime")}</TableHead>
                <TableHead>{t("reports.colType")}</TableHead>
                <TableHead>{t("reports.colDescription")}</TableHead>
                <TableHead>{t("reports.colChannel")}</TableHead>
                <TableHead className="text-right">{t("reports.colAmount")}</TableHead>
                <TableHead>{t("reports.colRecordedBy")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap">{formatDateTime(r.at, locale)}</TableCell>
                  <TableCell>
                    {r.type === "COLLECTION" && <Badge variant="success">COLLECTION</Badge>}
                    {(r.type === "EXPENSE") && <Badge variant="destructive">{r.type}</Badge>}
                    {r.type === "PAYROLL" && <Badge variant="info">PAYROLL</Badge>}
                    {r.type === "DISCOUNT" && <Badge variant="secondary">DISCOUNT</Badge>}
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">{r.title}</p>
                    {r.ref && <p className="text-xs text-muted-foreground">{r.ref}</p>}
                  </TableCell>
                  <TableCell><Badge variant="outline">{r.channel}</Badge></TableCell>
                  <TableCell className={`text-right font-medium ${r.amount < 0 ? "text-destructive" : "text-success"}`}>{money(r.amount)}</TableCell>
                  <TableCell>{r.by}</TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">{t("reports.noneTransactions")}</TableCell></TableRow>
              )}
            </TableBody>
            <tfoot>
              <TableRow className="bg-muted border-t-2 border-primary font-bold">
                <TableCell colSpan={4} className="text-[11px] font-bold uppercase tracking-[0.05em]">Totals ({filtered.length})</TableCell>
                <TableCell className={`text-right font-mono tabular-nums ${total < 0 ? "text-destructive" : "text-success"}`}>{money(total)}</TableCell>
                <TableCell />
              </TableRow>
            </tfoot>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
