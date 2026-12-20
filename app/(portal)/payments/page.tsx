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
import {
  Download, Lock, Printer, ChevronRight, Plus, Search,
  PointOfSale, AccountBalanceWallet, Visibility, Block,
  PersonSearch, Person,
} from "lucide-react";

const METHOD_LABELS: Record<string, MessageKey> = {
  cash: "payments.methodCash", bankak: "payments.methodBankak", fawry: "payments.methodFawry", okash: "payments.methodOkash", al_mashriq: "payments.methodAlMashriq",
};

function methodLabel(mt: string, t: (k: MessageKey) => string): string {
  const key = METHOD_LABELS[mt];
  return key ? t(key) : mt;
}

function StatusBadge({ status }: { status?: string }) {
  if (status === "paid_in_full") return (
    <span className="inline-flex items-center px-2 py-0.5 rounded border border-secondary bg-secondary/10 text-secondary font-label-caps text-label-caps">Valid</span>
  );
  if (status === "overdue") return (
    <span className="inline-flex items-center px-2 py-0.5 rounded border border-error bg-error/10 text-error font-label-caps text-label-caps">Overdue</span>
  );
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded border border-secondary bg-secondary/10 text-secondary font-label-caps text-label-caps">Valid</span>
  );
}

export default function PaymentsPage() {
  const { t, locale } = useI18n();
  const isAr = locale === "ar";
  return (
    <div className="flex flex-col gap-gutter max-w-[1600px] w-full mx-auto">
      {/* Page Title & Quick Context */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="font-headline-md text-headline-md text-on-surface">Payments and Collection</h1>
          <p className="font-body-sm text-body-sm text-on-surface-variant">Record student fee collections, issue official receipts, and reconcile daily cash drawers.</p>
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
  const isAr = locale === "ar";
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
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter">
          <Skeleton className="xl:col-span-8 h-48 rounded-lg" />
          <Skeleton className="xl:col-span-4 h-48 rounded-lg" />
        </div>
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    );
  }

  return (
    <div className="space-y-gutter">
      {/* Top section: Quick Payment Panel + Daily Cash Closing */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-gutter">
        {/* Quick Payment Panel */}
        <div className="xl:col-span-8 bg-surface-container-lowest border border-outline-variant rounded-lg flex flex-col">
          <div className="px-density-comfortable py-3 border-b border-outline-variant flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PointOfSale className="size-5 text-primary" />
              <h2 className="font-title-sm text-title-sm text-on-surface">Quick Payment Panel</h2>
            </div>
            <span className="font-label-caps text-label-caps text-on-surface-variant uppercase">Instant Receipting</span>
          </div>
          <div className="p-density-comfortable">
            <p className="font-body-sm text-body-sm text-on-surface-variant mb-3">
              Use the record payment dialog to search a student, enter amount, method, and fee item, then save and print.
            </p>
            <RecordPaymentDialog onCreated={load} triggerLabel="Save & Print" />
          </div>
        </div>

        {/* Daily Cash Closing */}
        <div className="xl:col-span-4 bg-surface-container-lowest border border-outline-variant rounded-lg flex flex-col justify-between">
          <div className="px-density-comfortable py-3 border-b border-outline-variant flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AccountBalanceWallet className="size-5 text-primary" />
              <h2 className="font-title-sm text-title-sm text-on-surface">Daily Cash Closing</h2>
            </div>
            <span className="font-data-mono text-data-mono text-on-surface-variant">{todayStr}</span>
          </div>
          <div className="p-density-comfortable flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-body-sm text-body-sm text-on-surface-variant">Expected Cash</span>
              <span className="font-data-mono text-data-mono font-semibold text-on-surface tabular-nums">{money(expectedCash)}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <label className="font-body-sm text-body-sm text-on-surface-variant shrink-0" htmlFor="counted-cash">Counted Cash</label>
              <Input
                id="counted-cash"
                type="number"
                step="0.01"
                value={countedCash}
                onChange={(e) => setCountedCash(e.target.value)}
                className="w-40 text-right font-data-mono tabular-nums"
              />
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-outline-variant">
              <span className="font-body-sm text-body-sm font-semibold text-on-surface">Difference</span>
              <span className={`font-data-mono text-data-mono font-bold tabular-nums ${diff === 0 ? "text-secondary" : "text-error"}`}>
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

      {error ? <p className="font-body-sm text-body-sm text-error" role="alert">{error}</p> : null}

      {/* Main section: tabs + filter bar + table */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-lg flex flex-col">
        {/* Tabs */}
        <div className="px-density-comfortable border-b border-outline-variant flex items-center gap-6 overflow-x-auto">
          {["all", "installment", "semester"].map((tb) => (
            <button
              key={tb}
              type="button"
              onClick={() => setTab(tb)}
              className={`py-3 font-body-md text-body-md whitespace-nowrap border-b-2 transition-colors focus:outline-none ${
                tab === tb ? "font-bold text-primary border-primary" : "text-on-surface-variant border-transparent hover:text-on-surface"
              }`}
            >
              {tb === "all" ? "All payments" : tb === "installment" ? "By installment" : "By year & semester"}
            </button>
          ))}
        </div>

        {/* Filter bar */}
        <div className="p-density-comfortable border-b border-outline-variant bg-surface-container-low/50 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label className="block font-label-caps text-label-caps text-on-surface-variant uppercase mb-1">Search</label>
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Receipt, student ID..." />
          </div>
          <div>
            <label className="block font-label-caps text-label-caps text-on-surface-variant uppercase mb-1">Method</label>
            <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)} className="w-full h-9 px-2.5 bg-surface-container-lowest border border-outline-variant rounded-lg font-body-sm text-body-sm text-on-surface focus:outline-none focus:border-primary">
              <option value="all">All Methods</option>
              <option value="cash">Cash</option>
              <option value="bankak">Bankak</option>
              <option value="fawry">Fawry</option>
              <option value="okash">OKash</option>
              <option value="al_mashriq">Al Mashriq</option>
            </select>
          </div>
          <div>
            <label className="block font-label-caps text-label-caps text-on-surface-variant uppercase mb-1">Status</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-full h-9 px-2.5 bg-surface-container-lowest border border-outline-variant rounded-lg font-body-sm text-body-sm text-on-surface focus:outline-none focus:border-primary">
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
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-surface-container border-b border-outline-variant">
              <tr>
                <th className="px-3 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase whitespace-nowrap">Receipt #</th>
                <th className="px-3 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase whitespace-nowrap">Date</th>
                <th className="px-3 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase whitespace-nowrap">Student</th>
                <th className="px-3 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase whitespace-nowrap">Grade</th>
                <th className="px-3 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase whitespace-nowrap">Fee Item</th>
                <th className="px-3 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase whitespace-nowrap">Installment Applied</th>
                <th className="px-3 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase whitespace-nowrap text-right">Amount (SDG)</th>
                <th className="px-3 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase whitespace-nowrap">Method</th>
                <th className="px-3 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase whitespace-nowrap">Status</th>
                <th className="px-3 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase whitespace-nowrap text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant font-body-sm text-body-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center font-body-sm text-body-sm text-on-surface-variant">No payments yet</td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-surface-container-low/60 transition-colors">
                    <td className="px-3 py-2 font-data-mono text-data-mono text-on-surface whitespace-nowrap">{p.reference || p.id.slice(0, 8)}</td>
                    <td className="px-3 py-2 font-data-mono text-data-mono text-on-surface-variant whitespace-nowrap">{formatDate(p.paidAt, locale)}</td>
                    <td className="px-3 py-2 font-medium text-on-surface whitespace-nowrap">{p.studentName}</td>
                    <td className="px-3 py-2 text-on-surface-variant whitespace-nowrap">{p.grade != null ? `Grade ${p.grade}` : "—"}</td>
                    <td className="px-3 py-2 text-on-surface whitespace-nowrap">{p.allocationTarget || p.allocationKind || "—"}</td>
                    <td className="px-3 py-2 text-on-surface-variant whitespace-nowrap">{p.allocationTarget || "—"}</td>
                    <td className="px-3 py-2 font-data-mono text-data-mono text-right tabular-nums text-on-surface whitespace-nowrap">{money(p.amount, p.currencyCode)}</td>
                    <td className="px-3 py-2 text-on-surface-variant whitespace-nowrap">{methodLabel(p.method, t)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => setReceipt(p)} className="p-1 rounded text-on-surface hover:bg-surface-container" title="View">
                          <Visibility className="size-4" />
                        </button>
                        <button type="button" onClick={() => setReceipt(p)} className="p-1 rounded text-on-surface hover:bg-surface-container" title="Reprint receipt">
                          <Printer className="size-4" />
                        </button>
                        <button type="button" className="p-1 rounded text-error hover:bg-error-container/40" title="Void">
                          <Block className="size-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot className="sticky bottom-0 bg-surface-container border-t-2 border-outline-variant font-body-sm text-body-sm">
              <tr>
                <td colSpan={6} className="px-3 py-2.5 font-bold text-on-surface uppercase font-label-caps text-label-caps">Total Valid Collections ({filtered.length})</td>
                <td className="px-3 py-2.5 font-data-mono text-data-mono font-bold text-right tabular-nums text-on-surface whitespace-nowrap">{money(totalValid)}</td>
                <td colSpan={3} className="px-3 py-2.5 text-on-surface-variant font-body-sm text-body-sm">SDG</td>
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
              <div className="flex justify-between"><span className="text-on-surface-variant">Student</span><span className="font-medium text-on-surface">{receipt.studentName}</span></div>
              <div className="flex justify-between"><span className="text-on-surface-variant">Date</span><span>{formatDateTime(receipt.paidAt, locale)}</span></div>
              <div className="flex justify-between"><span className="text-on-surface-variant">Method</span><span>{methodLabel(receipt.method, t)}</span></div>
              {receipt.reference && <div className="flex justify-between"><span className="text-on-surface-variant">Ref</span><span>{receipt.reference}</span></div>}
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
            <div className="flex justify-between"><span className="text-on-surface-variant">Date:</span><span className="font-mono">{todayStr}</span></div>
            <div className="flex justify-between"><span className="text-on-surface-variant">Expected Cash:</span><span className="font-mono tabular-nums">{money(expectedCash)}</span></div>
            <div className="flex justify-between"><span className="text-on-surface-variant">Counted Cash:</span><span className="font-mono tabular-nums">{money(counted)}</span></div>
            <div className="flex justify-between border-t pt-2 font-bold"><span>Difference:</span><span className={`font-mono tabular-nums ${diff === 0 ? "text-secondary" : "text-error"}`}>{diff > 0 ? "+" : ""}{money(diff)}</span></div>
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
