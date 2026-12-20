"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useCurrency } from "@/components/portal/currency-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";

import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import type { Payment } from "@/lib/api/types";
import { useFinanceRealtimeEvent } from "@/lib/realtime/socket";
import { RecordPaymentDialog } from "@/components/finance/record-payment-dialog";
import { formatDate, formatDateTime } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { MessageKey } from "@/lib/i18n/locale-provider";
import { Printer, ChevronRight, Download, Lock } from "lucide-react";

const METHOD_LABELS: Record<string, MessageKey> = {
  cash: "payments.methodCash", bankak: "payments.methodBankak", fawry: "payments.methodFawry", okash: "payments.methodOkash", al_mashriq: "payments.methodAlMashriq",
};

function methodLabel(mt: string, t: (k: MessageKey) => string): string {
  const key = METHOD_LABELS[mt];
  return key ? t(key) : mt;
}

function StatusBadge({ status }: { status?: string }) {
  if (status === "paid_in_full") return <Badge variant="success">Valid</Badge>;
  if (status === "overdue") return <Badge variant="destructive">Overdue</Badge>;
  return <Badge variant="secondary">Valid</Badge>;
}

export default function PaymentsPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Payments and Collection</h1>
          <p className="text-[13px] text-muted-foreground mt-1">
            Record student fee collections, issue official receipts, and reconcile daily cash drawers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => {
            const csv = "Receipt #,Date,Student,Amount (SDG),Method,Status\n";
            const blob = new Blob([csv], { type: "text/csv" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url; a.download = "payments.csv"; a.click();
            URL.revokeObjectURL(url);
          }}>
            <Download className="size-4" /> Export CSV
          </Button>
        </div>
      </div>
      <PaymentsContent />
    </div>
  );
}

function PaymentsContent() {
  const { money } = useCurrency();
  const { t, locale } = useI18n();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const [tab, setTab] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [countedCash, setCountedCash] = useState("");
  const [closingOpen, setClosingOpen] = useState(false);
  const [todayStr, setTodayStr] = useState("");
  useEffect(() => { setTodayStr(new Date().toLocaleDateString()); }, []);

  const load = useCallback(async () => {
    try {
      const data = await financialApiFetch<Payment[]>("/finance/payments");
      setPayments(Array.isArray(data) ? data : []);
      setError("");
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  useFinanceRealtimeEvent("payment.recorded", {
    onEvent: () => load(),
    onReconnect: () => load(),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter !== "all") {
        const s = p.status === "paid_in_full" ? "Valid" : "Voided";
        if (s !== statusFilter) return false;
      }
      if (methodFilter !== "all" && p.method !== methodFilter) return false;
      if (q && !`${p.reference ?? ""} ${p.studentName} ${p.grade ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [payments, statusFilter, methodFilter, search]);

  const [todayIso, setTodayIso] = useState("");
  useEffect(() => { setTodayIso(new Date().toISOString().slice(0, 10)); }, []);

  const todayTotal = useMemo(() => {
    if (!todayIso) return 0;
    return payments
      .filter((p) => (p.paidAt ?? "").slice(0, 10) === todayIso)
      .reduce((a, p) => a + (p.amount || 0), 0);
  }, [payments, todayIso]);

  const expectedCash = todayTotal;
  const counted = parseFloat(countedCash) || 0;
  const diff = counted - expectedCash;

  const totalValid = filtered.reduce((a, p) => a + (p.amount || 0), 0);

  function resetFilters() {
    setStatusFilter("all");
    setMethodFilter("all");
    setSearch("");
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <Skeleton className="xl:col-span-8 h-48 rounded-lg" />
          <Skeleton className="xl:col-span-4 h-48 rounded-lg" />
        </div>
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top section: Quick Payment Panel + Daily Cash Closing */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Quick Payment Panel */}
        <div className="xl:col-span-8 bg-card border border-border rounded-lg flex flex-col">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-foreground">Quick Payment Panel</span>
            </div>
            <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Instant Receipting</span>
          </div>
          <div className="p-4">
            <p className="text-[13px] text-muted-foreground mb-3">
              Use the record payment dialog to search a student, enter amount, method, and fee item, then save and print.
            </p>
            <RecordPaymentDialog onCreated={load} triggerLabel="Save & Print" />
          </div>
        </div>

        {/* Daily Cash Closing */}
        <div className="xl:col-span-4 bg-card border border-border rounded-lg flex flex-col justify-between">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <span className="font-semibold text-foreground">Daily Cash Closing</span>
            <span className="font-mono tabular-nums text-[13px] text-muted-foreground">{todayStr}</span>
          </div>
          <div className="p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-muted-foreground">Expected Cash</span>
              <span className="font-mono tabular-nums font-semibold text-foreground">{money(expectedCash)}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <label className="text-[13px] text-muted-foreground shrink-0" htmlFor="counted-cash">Counted Cash</label>
              <Input
                id="counted-cash"
                type="number"
                step="0.01"
                value={countedCash}
                onChange={(e) => setCountedCash(e.target.value)}
                className="w-40 text-right font-mono tabular-nums"
              />
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-border">
              <span className="text-[13px] font-semibold text-foreground">Difference</span>
              <span className={`font-mono tabular-nums font-bold ${diff === 0 ? "text-success" : "text-destructive"}`}>
                {diff > 0 ? "+" : ""}{money(diff)}
              </span>
            </div>
            <Button
              className="mt-1 w-full"
              variant="outline"
              onClick={() => setClosingOpen(true)}
            >
              <Lock className="size-4" /> Close Day
            </Button>
          </div>
        </div>
      </section>

      {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}

      {/* Main section: tabs + filter bar + table */}
      <section className="bg-card border border-border rounded-lg flex flex-col">
        <div className="px-4 border-b border-border flex items-center gap-6 overflow-x-auto">
          {["all", "installment", "semester"].map((tb) => (
            <button
              key={tb}
              type="button"
              onClick={() => setTab(tb)}
              className={`py-3 text-[13px] font-medium whitespace-nowrap border-b-2 transition-colors ${
                tab === tb ? "text-primary border-primary font-bold" : "text-muted-foreground border-transparent hover:text-foreground"
              }`}
            >
              {tb === "all" ? "All payments" : tb === "installment" ? "By installment" : "By year & semester"}
            </button>
          ))}
        </div>

        {/* Filter bar */}
        <div className="p-4 border-b border-border bg-muted/30 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1">Search</label>
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Receipt, student ID..." />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1">Method</label>
            <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)} className="w-full h-9 px-2.5 text-[13px] bg-background border border-input rounded-md">
              <option value="all">All Methods</option>
              <option value="cash">Cash</option>
              <option value="bankak">Bankak</option>
              <option value="fawry">Fawry</option>
              <option value="okash">OKash</option>
              <option value="al_mashriq">Al Mashriq</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1">Status</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-full h-9 px-2.5 text-[13px] bg-background border border-input rounded-md">
              <option value="all">All (Valid / Voided)</option>
              <option value="Valid">Valid</option>
              <option value="Voided">Voided</option>
            </select>
          </div>
          <div className="flex justify-end col-span-2 sm:col-span-1">
            <Button variant="outline" size="sm" className="w-full" onClick={resetFilters}>Reset Filters</Button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto max-h-[480px]">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-muted border-b border-border">
              <tr>
                <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground whitespace-nowrap">Receipt #</th>
                <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground whitespace-nowrap">Date</th>
                <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground whitespace-nowrap">Student</th>
                <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground whitespace-nowrap">Grade</th>
                <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground whitespace-nowrap">Fee Item</th>
                <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground whitespace-nowrap">Installment Applied</th>
                <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right whitespace-nowrap">Amount (SDG)</th>
                <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground whitespace-nowrap">Method</th>
                <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground whitespace-nowrap">Status</th>
                <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-[13px] text-muted-foreground">{t("payments.none")}</td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-3 py-2 font-mono tabular-nums text-[13px] text-foreground whitespace-nowrap">{p.reference || p.id.slice(0, 8)}</td>
                    <td className="px-3 py-2 font-mono tabular-nums text-[13px] text-muted-foreground whitespace-nowrap">{formatDate(p.paidAt, locale)}</td>
                    <td className="px-3 py-2 text-[13px] font-medium text-foreground whitespace-nowrap">{p.studentName}</td>
                    <td className="px-3 py-2 text-[13px] text-muted-foreground whitespace-nowrap">{p.grade != null ? `Grade ${p.grade}` : "—"}</td>
                    <td className="px-3 py-2 text-[13px] text-foreground whitespace-nowrap">{p.allocationTarget || p.allocationKind || "—"}</td>
                    <td className="px-3 py-2 text-[13px] text-muted-foreground whitespace-nowrap">{p.allocationTarget || "—"}</td>
                    <td className="px-3 py-2 font-mono tabular-nums text-[13px] text-foreground text-right whitespace-nowrap">{money(p.amount, p.currencyCode)}</td>
                    <td className="px-3 py-2 text-[13px] text-muted-foreground whitespace-nowrap">{methodLabel(p.method, t)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => setReceipt(p)} className="p-1 rounded text-muted-foreground hover:text-primary hover:bg-muted" title="View">
                          <ChevronRight className="size-4" />
                        </button>
                        <button type="button" onClick={() => setReceipt(p)} className="p-1 rounded text-muted-foreground hover:text-primary hover:bg-muted" title="Reprint">
                          <Printer className="size-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot className="sticky bottom-0 bg-muted border-t-2 border-border">
              <tr>
                <td colSpan={6} className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-foreground">Total Valid Collections ({filtered.length})</td>
                <td className="px-3 py-2.5 font-mono tabular-nums text-[13px] font-bold text-foreground text-right">{money(totalValid)}</td>
                <td colSpan={3} className="px-3 py-2.5 text-[13px] text-muted-foreground">SDG</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Receipt dialog */}
      <Dialog open={!!receipt} onOpenChange={(o) => { if (!o) setReceipt(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Receipt</DialogTitle></DialogHeader>
          {receipt && (
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Student</span><span className="font-medium">{receipt.studentName}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Date</span><span>{formatDateTime(receipt.paidAt, locale)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Method</span><span>{methodLabel(receipt.method, t)}</span></div>
              {receipt.reference && <div className="flex justify-between"><span className="text-muted-foreground">Ref</span><span>{receipt.reference}</span></div>}
              <div className="flex justify-between border-t pt-2 text-base font-semibold">
                <span>Amount</span><span className="tabular-nums">{money(receipt.amount, receipt.currencyCode)}</span>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Closing sheet modal */}
      <Dialog open={closingOpen} onOpenChange={setClosingOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Daily Cash Closing Sheet</DialogTitle></DialogHeader>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Date:</span><span className="font-mono">{todayStr}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Expected Cash:</span><span className="font-mono tabular-nums">{money(expectedCash)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Counted Cash:</span><span className="font-mono tabular-nums">{money(counted)}</span></div>
            <div className="flex justify-between border-t pt-2 font-bold"><span>Difference:</span><span className={`font-mono tabular-nums ${diff === 0 ? "text-success" : "text-destructive"}`}>{diff > 0 ? "+" : ""}{money(diff)}</span></div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setClosingOpen(false)}>Cancel</Button>
            <Button onClick={() => { setClosingOpen(false); }}>Print Closing Sheet</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
