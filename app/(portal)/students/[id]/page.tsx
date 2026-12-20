"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useCurrency } from "@/components/portal/currency-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Printer, Plus, Eye } from "lucide-react";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/locale-provider";
import { formatDate, formatDateTime } from "@/lib/utils";
import type { StudentLedger, LedgerPayment, DiscountEligibility, LedgerInstallment } from "@/lib/api/types";
import { RecordPaymentDialog, type PresetStudent } from "@/components/finance/record-payment-dialog";
import { PrintSingleReceiptModal } from "@/components/finance/print-single-receipt-modal";
import { PrintMasterStatementModal } from "@/components/finance/print-master-statement-modal";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Link from "next/link";

const METHOD_KEYS: Record<string, "ledger.methodCash" | "ledger.methodBankak" | "ledger.methodFawry" | "ledger.methodOkash" | "ledger.methodAlMashriq"> = {
  CASH: "ledger.methodCash",
  BANKAK: "ledger.methodBankak",
  FAWRY: "ledger.methodFawry",
  OKASH: "ledger.methodOkash",
  AL_MASHRIQ: "ledger.methodAlMashriq",
};

function InstallmentBadge({ status }: { status: string }) {
  const { t } = useI18n();
  if (status === "PAID") return <Badge variant="success">{t("ledger.statusFULLY_PAID")}</Badge>;
  if (status === "OVERDUE") return <Badge variant="destructive">{t("ledger.statusOVERDUE")}</Badge>;
  if (status === "PARTIAL") return <Badge variant="warning">{t("ledger.statusPARTIALLY_PAID")}</Badge>;
  return <Badge variant="secondary">{t("ledger.schedulePending")}</Badge>;
}

export default function StudentLedgerPage() {
  return (
    <Suspense fallback={<div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-24 w-full" />)}</div>}>
      <StudentDetailContent />
    </Suspense>
  );
}

function StudentDetailContent() {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : Array.isArray(params?.id) ? params.id[0] : "";
  const { money } = useCurrency();
  const { t, locale } = useI18n();
  const [ledger, setLedger] = useState<StudentLedger | null>(null);
  const [eligible, setEligible] = useState<DiscountEligibility[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [preset, setPreset] = useState<PresetStudent | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [receipt, setReceipt] = useState<LedgerPayment | null>(null);
  const [statementOpen, setStatementOpen] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [data, elig] = await Promise.all([
        financialApiFetch<StudentLedger>(`/finance/students/${id}/ledger`),
        financialApiFetch<DiscountEligibility[]>(`/finance/students/${id}/eligible-discounts`).catch(() => []),
      ]);
      setLedger(data);
      setEligible(Array.isArray(elig) ? elig : []);
      setError("");
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  function collectFor(installmentNo: number | null) {
    if (!ledger) return;
    setPreset({
      id: ledger.profile.id,
      name: ledger.profile.name,
      label: `${ledger.profile.name} · ${ledger.profile.roleNumber}`,
      ...(installmentNo != null ? { targetKey: `installment:${installmentNo}` } : {}),
    });
    setPayOpen(true);
  }

  if (loading) return <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-24 w-full" />)}</div>;
  if (error) {
    return (
      <div className="text-center py-12 space-y-3">
        <p className="text-destructive text-sm">{error}</p>
        <Button variant="outline" size="sm" onClick={load}>{t("ledger.retry")}</Button>
      </div>
    );
  }
  if (!ledger) return null;

  const totals = ledger.totals;
  const cur = totals.currency;
  const primaryGuardian = ledger.profile.guardians?.find((g) => g.isPrimary) ?? ledger.profile.guardians?.[0];
  const hasOverdue = ledger.installments.some((i) => i.overdue || i.status === "OVERDUE");
  const statusLabel = totals.status === "FULLY_PAID" ? "Paid" : totals.status === "OVERDUE" ? "Overdue" : "Partial";
  const blocked = hasOverdue;

  const feeRows = ledger.fee.rows ?? [];
  const totalFee = ledger.fee.total ?? feeRows.reduce((a, r) => a + r.amount, 0);
  const totalDiscount = ledger.fee.totalDiscount ?? feeRows.reduce((a, r) => a + r.discount, 0);
  const netFee = ledger.fee.netTotal ?? feeRows.reduce((a, r) => a + r.net, 0);

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Link href="/students" className="hover:text-foreground hover:underline">Students Accounts</Link>
          <span>/</span>
          <span className="text-foreground font-medium">{ledger.profile.roleNumber}</span>
        </div>
        <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Last synced: today</span>
      </div>

      {/* Header card */}
      <section className="bg-card border border-border rounded-lg p-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-16 h-16 rounded-lg bg-muted border border-border flex items-center justify-center text-lg font-bold text-muted-foreground shrink-0">
              {ledger.profile.name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase()}
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold text-foreground">{ledger.profile.name}</h1>
                <span className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-bold uppercase tracking-[0.04em] ${
                  statusLabel === "Paid" ? "border-success/40 text-success bg-success/5" :
                  statusLabel === "Overdue" ? "border-destructive/40 text-destructive bg-destructive/5" :
                  "border-border text-foreground bg-muted"
                }`}>
                  {statusLabel}
                </span>
                {blocked ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-destructive/40 bg-destructive/10 text-[11px] font-bold uppercase tracking-[0.04em] text-destructive">
                    Blocked — overdue installment
                  </span>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
                <span className="font-mono tabular-nums text-foreground">ID: {ledger.profile.roleNumber}</span>
                <span>•</span>
                <span>Level: <strong className="text-foreground font-medium">{ledger.profile.educationLevel || "—"}</strong></span>
                <span>•</span>
                <span>Grade: <strong className="text-foreground font-medium">{ledger.profile.grade != null ? `${ledger.profile.grade}` : "—"}</strong></span>
                <span>•</span>
                <span>Category: <strong className="text-foreground font-medium">{ledger.fee.templateName || "—"}</strong></span>
              </div>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-6 xl:border-l xl:border-border xl:pl-6">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">NET BALANCE DUE</div>
              <div className="text-3xl font-bold text-foreground tabular-nums font-mono mt-1">
                {money(totals.balance, cur)} <span className="text-sm font-semibold text-muted-foreground">{cur}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => collectFor(null)}>
                <Plus className="size-4" /> Record Payment
              </Button>
              <Button size="sm" variant="outline" onClick={() => setStatementOpen(true)}>
                <Printer className="size-4" /> Print Statement
              </Button>
              <Button size="sm" variant="outline" disabled={!blocked}>
                Grant Exam Exception
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* 12-col grid: left 4 + main 8 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left column */}
        <div className="lg:col-span-4 space-y-6">
          {/* Guardian info */}
          <section className="bg-card border border-border rounded-lg">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h2 className="text-[18px] font-semibold text-foreground">Guardian Personal Info</h2>
            </div>
            <div className="p-4 space-y-3">
              <div className="flex justify-between items-baseline gap-2">
                <span className="text-[13px] text-muted-foreground">Full Name</span>
                <span className="text-[13px] font-medium text-foreground text-right">{primaryGuardian?.name ?? "—"}</span>
              </div>
              <div className="flex justify-between items-baseline gap-2">
                <span className="text-[13px] text-muted-foreground">Relationship</span>
                <span className="text-[13px] font-medium text-foreground text-right">{primaryGuardian?.relationship ?? "—"}</span>
              </div>
              <div className="flex justify-between items-baseline gap-2">
                <span className="text-[13px] text-muted-foreground">Phone</span>
                <span className="text-[13px] font-mono tabular-nums text-foreground text-right">{primaryGuardian?.phone ?? ledger.profile.phone ?? "—"}</span>
              </div>
              <div className="flex justify-between items-baseline gap-2">
                <span className="text-[13px] text-muted-foreground">Email</span>
                <span className="text-[13px] text-foreground text-right truncate">—</span>
              </div>
              <div className="flex justify-between items-baseline gap-2">
                <span className="text-[13px] text-muted-foreground">National ID</span>
                <span className="text-[13px] font-mono tabular-nums text-foreground text-right">—</span>
              </div>
              <div className="flex justify-between items-baseline gap-2">
                <span className="text-[13px] text-muted-foreground">Address</span>
                <span className="text-[13px] text-foreground text-right">—</span>
              </div>
            </div>
          </section>

          {/* Academic info */}
          <section className="bg-card border border-border rounded-lg">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h2 className="text-[18px] font-semibold text-foreground">Student Academic Info</h2>
            </div>
            <div className="p-4 space-y-3">
              <div className="flex justify-between items-baseline gap-2">
                <span className="text-[13px] text-muted-foreground">Academic Year</span>
                <span className="text-[13px] font-mono text-foreground text-right">{ledger.profile.educationLevel ? "2024-2025" : "—"}</span>
              </div>
              <div className="flex justify-between items-baseline gap-2">
                <span className="text-[13px] text-muted-foreground">Level &amp; Grade</span>
                <span className="text-[13px] font-medium text-foreground text-right">{ledger.profile.educationLevel || "—"} — Grade {ledger.profile.grade ?? "—"}</span>
              </div>
              <div className="flex justify-between items-baseline gap-2">
                <span className="text-[13px] text-muted-foreground">Category</span>
                <span className="text-[13px] font-medium text-foreground text-right">{ledger.fee.templateName || "—"}</span>
              </div>
              <div className="flex justify-between items-baseline gap-2">
                <span className="text-[13px] text-muted-foreground">Admission Date</span>
                <span className="text-[13px] font-mono text-foreground text-right">—</span>
              </div>
              <div className="flex justify-between items-baseline gap-2">
                <span className="text-[13px] text-muted-foreground">Linked Siblings</span>
                <span className="text-[13px] font-medium text-foreground text-right">{ledger.profile.guardians && ledger.profile.guardians.length > 1 ? `${ledger.profile.guardians.length - 1} sibling(s)` : "—"}</span>
              </div>
            </div>
          </section>

          {/* Active discount */}
          <section className="bg-card border border-border rounded-lg">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h2 className="text-[18px] font-semibold text-foreground">Active Discount / Scholarship</h2>
              {eligible.length > 0 ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded border border-success/40 bg-success/5 text-[11px] font-bold uppercase tracking-[0.04em] text-success">Active</span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded border border-border bg-muted text-[11px] font-bold uppercase tracking-[0.04em] text-muted-foreground">None</span>
              )}
            </div>
            <div className="p-4 space-y-3">
              {eligible.length > 0 ? (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[14px] font-semibold text-foreground">{eligible[0].label}</div>
                      <div className="text-[13px] text-muted-foreground">Applied to tuition fees</div>
                    </div>
                    <span className="font-mono tabular-nums font-bold text-success bg-success/10 border border-success/40 px-2 py-0.5 rounded">
                      {eligible[0].valueType === "PERCENTAGE" ? `${eligible[0].value}%` : money(eligible[0].value, cur)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-border space-y-2">
                    <div className="flex justify-between items-baseline">
                      <span className="text-[13px] text-muted-foreground">Funding Source</span>
                      <span className="text-[13px] font-medium text-foreground">School-funded</span>
                    </div>
                    <div className="flex justify-between items-baseline">
                      <span className="text-[13px] text-muted-foreground">Total Deduction</span>
                      <span className="font-mono tabular-nums text-success">-{money(totalDiscount, cur)}</span>
                    </div>
                    <div className="flex justify-between items-baseline">
                      <span className="text-[13px] text-muted-foreground">External Sponsor</span>
                      <span className="text-[13px] text-muted-foreground">None assigned</span>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-[13px] text-muted-foreground">No active discounts or scholarships.</p>
              )}
            </div>
          </section>
        </div>

        {/* Main area */}
        <div className="lg:col-span-8 space-y-6">
          {/* Fee summary */}
          <section className="bg-card border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h2 className="text-[18px] font-semibold text-foreground">Fee Summary</h2>
              <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">CURRENCY: {cur}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-muted border-b border-border">
                    <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Fee Item</th>
                    <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Original Amount</th>
                    <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Discount / Scholarship</th>
                    <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Net Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {feeRows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-[13px] text-muted-foreground">No fee items.</td>
                    </tr>
                  ) : (
                    feeRows.map((r, i) => (
                      <tr key={i} className="hover:bg-muted/30">
                        <td className="px-4 py-2 text-[13px] font-medium text-foreground">{r.label}</td>
                        <td className="px-4 py-2 font-mono tabular-nums text-[13px] text-foreground text-right">{money(r.amount, cur)}</td>
                        <td className="px-4 py-2 font-mono tabular-nums text-[13px] text-success text-right">{r.discount > 0 ? `-${money(r.discount, cur)}` : money(0, cur)}</td>
                        <td className="px-4 py-2 font-mono tabular-nums text-[13px] font-semibold text-foreground text-right">{money(r.net, cur)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-muted border-t border-border">
                    <td className="px-4 py-2.5 text-[13px] font-bold text-foreground">Total Assessed Fees</td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-[13px] font-bold text-foreground text-right">{money(totalFee, cur)}</td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-[13px] font-bold text-success text-right">-{money(totalDiscount, cur)}</td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-[13px] font-bold text-foreground text-right">{money(netFee, cur)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* Installment schedule */}
          <section className="bg-card border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h2 className="text-[18px] font-semibold text-foreground">Installment Schedule</h2>
              <span className="text-[13px] text-muted-foreground">{ledger.installments.length} Scheduled Installments</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-muted border-b border-border">
                    <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Installment</th>
                    <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Due Window</th>
                    <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Amount</th>
                    <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Paid</th>
                    <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Remaining</th>
                    <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {ledger.installments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-[13px] text-muted-foreground">{t("ledger.noInstallments")}</td>
                    </tr>
                  ) : (
                    ledger.installments.map((inst: LedgerInstallment) => (
                      <tr key={inst.no} className={inst.overdue ? "bg-destructive/5 hover:bg-destructive/10" : "hover:bg-muted/30"}>
                        <td className="px-4 py-2 text-[13px] font-medium text-foreground">{inst.name}</td>
                        <td className={`px-4 py-2 font-mono tabular-nums text-[13px] ${inst.overdue ? "text-destructive" : "text-muted-foreground"}`}>{inst.dueDate}</td>
                        <td className="px-4 py-2 font-mono tabular-nums text-[13px] text-foreground text-right">{money(inst.amount, cur)}</td>
                        <td className="px-4 py-2 font-mono tabular-nums text-[13px] text-success text-right">{money(inst.paid, cur)}</td>
                        <td className={`px-4 py-2 font-mono tabular-nums text-[13px] font-bold text-right ${inst.remaining > 0 ? (inst.overdue ? "text-destructive" : "text-foreground") : "text-muted-foreground"}`}>{money(inst.remaining, cur)}</td>
                        <td className="px-4 py-2 text-right">
                          <InstallmentBadge status={inst.status} />
                          {inst.remaining > 0 ? (
                            <Button size="sm" variant="outline" className="ml-2" onClick={() => collectFor(inst.no)}>
                              Collect
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>

      {/* Bottom tabs */}
      <section className="bg-card border border-border rounded-lg overflow-hidden">
        <Tabs defaultValue="payments">
          <div className="border-b border-border px-4">
            <TabsList className="bg-transparent h-auto p-0 gap-4">
              <TabsTrigger value="payments" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:font-bold data-[state=active]:shadow-none px-1 py-3">Payments</TabsTrigger>
              <TabsTrigger value="installments" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:font-bold data-[state=active]:shadow-none px-1 py-3">Installments</TabsTrigger>
              <TabsTrigger value="year-semester" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:font-bold data-[state=active]:shadow-none px-1 py-3">Year &amp; Semester</TabsTrigger>
              <TabsTrigger value="discounts" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:font-bold data-[state=active]:shadow-none px-1 py-3">Discounts &amp; Scholarships</TabsTrigger>
              <TabsTrigger value="exam-eligibility" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:font-bold data-[state=active]:shadow-none px-1 py-3">Exam Eligibility</TabsTrigger>
              <TabsTrigger value="documents" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:font-bold data-[state=active]:shadow-none px-1 py-3">Documents</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="payments" className="overflow-x-auto p-0">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-muted border-b border-border">
                  <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Receipt #</th>
                  <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Date</th>
                  <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Method</th>
                  <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Applied To</th>
                  <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Amount ({cur})</th>
                  <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ledger.payments.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-6 text-center text-[13px] text-muted-foreground">{t("ledger.noPayments")}</td></tr>
                ) : (
                  ledger.payments.map((p) => (
                    <tr key={p.id} className="hover:bg-muted/30">
                      <td className="px-4 py-2 font-mono tabular-nums text-[13px] font-medium text-foreground">{p.ref || p.id.slice(0, 8)}</td>
                      <td className="px-4 py-2 font-mono tabular-nums text-[13px] text-muted-foreground whitespace-nowrap">{p.at ? formatDateTime(p.at, locale) : "—"}</td>
                      <td className="px-4 py-2 text-[13px] text-foreground">{METHOD_KEYS[p.method] ? t(METHOD_KEYS[p.method]) : p.method}</td>
                      <td className="px-4 py-2 text-[13px] text-muted-foreground">{p.target}</td>
                      <td className="px-4 py-2 font-mono tabular-nums text-[13px] font-semibold text-foreground text-right">{money(p.amount, p.currencyCode)}</td>
                      <td className="px-4 py-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button size="sm" variant="outline" onClick={() => setReceipt(p)}>View</Button>
                          <Button size="sm" variant="outline" onClick={() => window.open(`/print/receipt?studentId=${id}&paymentId=${p.id}`, "_blank")}>Reprint</Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </TabsContent>
          <TabsContent value="installments" className="p-4 text-[13px] text-muted-foreground">
            Detailed installment ledger for {ledger.profile.name}. See schedule above.
          </TabsContent>
          <TabsContent value="year-semester" className="p-4 text-[13px] text-muted-foreground">
            Academic Year 2024-2025 — Semester 1 (Cleared) | Semester 2 (Active, Balance: {money(totals.balance, cur)}).
          </TabsContent>
          <TabsContent value="discounts" className="p-4 text-[13px] text-muted-foreground">
            {eligible.length > 0 ? eligible.map((e) => `${e.label} (${e.valueType === "PERCENTAGE" ? `${e.value}%` : money(e.value, cur)})`).join(", ") : "No active discounts."}
          </TabsContent>
          <TabsContent value="exam-eligibility" className="p-4 space-y-4">
            <div className={`flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border ${blocked ? "border-destructive bg-destructive/5" : "border-success/40 bg-success/5"}`}>
              <div className="space-y-1">
                <div className={`text-[11px] font-bold uppercase tracking-[0.05em] ${blocked ? "text-destructive" : "text-success"}`}>
                  CURRENT STATUS: {blocked ? "BLOCKED" : "ELIGIBLE"}
                </div>
                <p className="text-[13px] text-foreground">
                  <strong>Rule Applied:</strong> Students with overdue installments (&gt; 15 days past due window) are automatically blocked from sitting for Mid-Term &amp; Final Examinations.
                </p>
              </div>
              <Button size="sm" disabled={!blocked}>Grant Exam Exception</Button>
            </div>
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted border border-border text-[13px] text-muted-foreground">
              <span className="font-medium text-foreground">Instant Academic Portal Sync:</span> Any exception granted or payment recorded updates the Academic &amp; Examination Portal in real time.
            </div>
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-2">EXCEPTION HISTORY</h3>
              <p className="text-[13px] text-muted-foreground">No exam exceptions have been granted during 2024-2025.</p>
            </div>
          </TabsContent>
          <TabsContent value="documents" className="p-4 text-[13px] text-muted-foreground">
            Uploaded financial documents are managed in the student profile.
          </TabsContent>
        </Tabs>
      </section>

      {payOpen && (
        <RecordPaymentDialog
          onCreated={async () => { setPayOpen(false); await load(); }}
          presetStudent={preset}
          open={payOpen}
          onClose={() => setPayOpen(false)}
        />
      )}
      <PrintSingleReceiptModal payment={receipt} ledger={ledger} onClose={() => setReceipt(null)} />
      <PrintMasterStatementModal ledger={ledger} open={statementOpen} onClose={() => setStatementOpen(false)} />
    </div>
  );
}
