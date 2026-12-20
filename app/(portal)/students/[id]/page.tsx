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
import { Printer, Plus, Eye, Search, CreditCard, X, Receipt } from "lucide-react";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/locale-provider";
import { formatDate, formatDateTime } from "@/lib/utils";
import type { StudentLedger, LedgerPayment, DiscountEligibility, LedgerInstallment } from "@/lib/api/types";
import { RecordPaymentDialog, type PresetStudent } from "@/components/finance/record-payment-dialog";
import { PrintSingleReceiptModal } from "@/components/finance/print-single-receipt-modal";
import { PrintMasterStatementModal } from "@/components/finance/print-master-statement-modal";
import Link from "next/link";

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
  const isAr = locale === "ar";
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
        <div className="flex items-center gap-2 text-[13px] text-on-surface-variant">
          <Link href="/students" className="hover:text-on-surface hover:underline">
            {isAr ? "حسابات الطلاب" : "Students Accounts"}
          </Link>
          <span>/</span>
          <span className="text-on-surface font-medium">{ledger.profile.roleNumber}</span>
        </div>
        <span className="font-label-caps text-label-caps text-on-surface-variant">
          {isAr ? "آخر مزامنة: اليوم" : "Last synced: today"}
        </span>
      </div>

      {/* Student Financial Details (Background - dimmed effect) */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="font-label-caps text-label-caps text-on-surface-variant uppercase">
              {isAr ? "التفاصيل المالية للطالب" : "Student Financial Details"}
            </div>
            <h1 className="font-headline-md text-headline-md text-on-surface mt-1">
              {ledger.profile.name} · {ledger.profile.roleNumber}
            </h1>
          </div>
          <Button size="sm" onClick={() => collectFor(null)}>
            <Plus className="size-4" /> {isAr ? "تسجيل مدفوعة" : "Record Payment"}
          </Button>
        </div>

        {/* KPI tiles */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          <div className="bg-surface-container-low border border-outline-variant rounded p-4">
            <div className="font-label-caps text-label-caps text-on-surface-variant uppercase">
              {isAr ? "الرسوم الصافية (بعد الخصم)" : "NET FEE (AFTER DISCOUNT)"}
            </div>
            <div className="font-display-lg text-display-lg tabular-nums mt-1">{money(netFee, cur)}</div>
          </div>
          <div className="bg-surface-container-low border border-outline-variant rounded p-4">
            <div className="font-label-caps text-label-caps text-on-surface-variant uppercase">
              {isAr ? "إجمالي المدفوع حتى الآن" : "TOTAL PAID TO DATE"}
            </div>
            <div className="font-display-lg text-display-lg tabular-nums text-secondary mt-1">{money(totals.paid, cur)}</div>
          </div>
          <div className="bg-surface-container-low border border-outline-variant rounded p-4">
            <div className="font-label-caps text-label-caps text-on-surface-variant uppercase">
              {isAr ? "الرصيد المتبقي" : "REMAINING BALANCE"}
            </div>
            <div className="font-display-lg text-display-lg tabular-nums text-error mt-1">{money(totals.balance, cur)}</div>
          </div>
        </div>

        {/* Installment Schedule */}
        <div className="bg-surface-container-lowest border border-outline-variant rounded">
          <div className="px-4 py-3 border-b border-outline-variant font-title-sm text-title-sm">
            {isAr ? "جدول الأقساط" : "Installment Schedule"}
          </div>
          <div className="p-4 space-y-3">
            {ledger.installments.length === 0 ? (
              <div className="text-on-surface-variant font-body-sm text-body-sm">
                {isAr ? "لا توجد أقساط مجدولة" : "No scheduled installments"}
              </div>
            ) : (
              ledger.installments.map((inst: LedgerInstallment) => (
                <div key={inst.no} className="flex items-center gap-4">
                  <div className="flex-1">
                    <div className="flex items-center justify-between font-body-sm text-body-sm mb-1">
                      <span className="font-medium text-on-surface">{inst.name}</span>
                      <span className="font-data-mono text-data-mono tabular-nums">{money(inst.remaining, cur)}</span>
                    </div>
                    <div className="w-full h-2 bg-surface-container rounded overflow-hidden flex">
                      <div className="bg-primary h-full" style={{ width: `${inst.amount > 0 ? ((inst.paid / inst.amount) * 100) : 0}%` }} />
                      <div className="bg-outline-variant h-full" style={{ width: `${inst.amount > 0 ? (((inst.amount - inst.paid - inst.remaining) / inst.amount) * 100) : 0}%` }} />
                    </div>
                  </div>
                  <InstallmentBadge status={inst.status} />
                  {inst.remaining > 0 ? (
                    <Button size="sm" variant="outline" onClick={() => collectFor(inst.no)}>
                      {isAr ? "تحصيل" : "Collect"}
                    </Button>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Record Payment Panel */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-lg">
        <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center">
              <CreditCard className="size-4" />
            </div>
            <div>
              <h2 className="font-title-sm text-title-sm text-on-surface">
                {isAr ? "تسجيل مدفوعة" : "Record Payment"}
              </h2>
              <p className="font-body-sm text-body-sm text-on-surface-variant">
                {isAr ? "إدخال دفتر الأستاذ المؤسسي · Year 2024-2025" : "Institutional Ledger Entry · Academic Year 2024-2025"}
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => collectFor(null)}>
            <Plus className="size-4" /> {isAr ? "تسجيل مدفوعة" : "Record Payment"}
          </Button>
        </div>
        <div className="p-6 space-y-4">
          <p className="font-body-sm text-body-sm text-on-surface-variant">
            {isAr ? "استخدم مربع حوار تسجيل المدفوعة لبحث الطالب، وإدخال المبلغ والطريقة وعنصر الرسم، ثم الحفظ والطباعة." : "Use the record payment dialog to search a student, enter amount, method, and fee item, then save and print."}
          </p>
        </div>
      </div>

      {/* Guardian & Academic Info (preserved from original) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-6">
          {/* Guardian info */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-lg">
            <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
              <h2 className="font-title-sm text-title-sm text-on-surface">
                {isAr ? "معلومات ولي الأمر" : "Guardian Personal Info"}
              </h2>
            </div>
            <div className="p-4 space-y-3">
              <div className="flex justify-between items-baseline gap-2">
                <span className="font-body-sm text-body-sm text-on-surface-variant">{isAr ? "الاسم الكامل" : "Full Name"}</span>
                <span className="font-body-sm text-body-sm font-medium text-on-surface text-right">{primaryGuardian?.name ?? "—"}</span>
              </div>
              <div className="flex justify-between items-baseline gap-2">
                <span className="font-body-sm text-body-sm text-on-surface-variant">{isAr ? "العلاقة" : "Relationship"}</span>
                <span className="font-body-sm text-body-sm font-medium text-on-surface text-right">{primaryGuardian?.relationship ?? "—"}</span>
              </div>
              <div className="flex justify-between items-baseline gap-2">
                <span className="font-body-sm text-body-sm text-on-surface-variant">{isAr ? "الهاتف" : "Phone"}</span>
                <span className="font-data-mono text-data-mono tabular-nums text-on-surface text-right">{primaryGuardian?.phone ?? ledger.profile.phone ?? "—"}</span>
              </div>
              <div className="flex justify-between items-baseline gap-2">
                <span className="font-body-sm text-body-sm text-on-surface-variant">{isAr ? "البريد الإلكتروني" : "Email"}</span>
                <span className="font-body-sm text-body-sm text-on-surface text-right truncate">—</span>
              </div>
            </div>
          </section>

          {/* Academic info */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-lg">
            <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
              <h2 className="font-title-sm text-title-sm text-on-surface">
                {isAr ? "المعلومات الأكاديمية" : "Student Academic Info"}
              </h2>
            </div>
            <div className="p-4 space-y-3">
              <div className="flex justify-between items-baseline gap-2">
                <span className="font-body-sm text-body-sm text-on-surface-variant">{isAr ? "العام الأكاديمي" : "Academic Year"}</span>
                <span className="font-data-mono text-data-mono text-on-surface text-right">2024-2025</span>
              </div>
              <div className="flex justify-between items-baseline gap-2">
                <span className="font-body-sm text-body-sm text-on-surface-variant">{isAr ? "المستوى والصف" : "Level & Grade"}</span>
                <span className="font-body-sm text-body-sm font-medium text-on-surface text-right">{ledger.profile.educationLevel || "—"} — {isAr ? "الصف" : "Grade"} {ledger.profile.grade ?? "—"}</span>
              </div>
              <div className="flex justify-between items-baseline gap-2">
                <span className="font-body-sm text-body-sm text-on-surface-variant">{isAr ? "الفئة" : "Category"}</span>
                <span className="font-body-sm text-body-sm font-medium text-on-surface text-right">{ledger.fee.templateName || "—"}</span>
              </div>
            </div>
          </section>

          {/* Active discount */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-lg">
            <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
              <h2 className="font-title-sm text-title-sm text-on-surface">
                {isAr ? "الخصم / المنحة النشطة" : "Active Discount / Scholarship"}
              </h2>
              {eligible.length > 0 ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded border border-secondary bg-secondary/10 font-label-caps text-label-caps text-secondary">Active</span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded border border-outline-variant bg-surface-container-low font-label-caps text-label-caps text-on-surface-variant">None</span>
              )}
            </div>
            <div className="p-4 space-y-3">
              {eligible.length > 0 ? (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-body-sm text-body-sm font-semibold text-on-surface">{eligible[0].label}</div>
                      <div className="font-body-sm text-body-sm text-on-surface-variant">{isAr ? "يطبق على الرسوم الدراسية" : "Applied to tuition fees"}</div>
                    </div>
                    <span className="font-data-mono text-data-mono font-bold text-secondary bg-secondary/10 border border-secondary/40 px-2 py-0.5 rounded">
                      {eligible[0].valueType === "PERCENTAGE" ? `${eligible[0].value}%` : money(eligible[0].value, cur)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-outline-variant space-y-2">
                    <div className="flex justify-between items-baseline">
                      <span className="font-body-sm text-body-sm text-on-surface-variant">{isAr ? "مصدر التمويل" : "Funding Source"}</span>
                      <span className="font-body-sm text-body-sm font-medium text-on-surface">{isAr ? "ممول من المدرسة" : "School-funded"}</span>
                    </div>
                    <div className="flex justify-between items-baseline">
                      <span className="font-body-sm text-body-sm text-on-surface-variant">{isAr ? "إجمالي الخصم" : "Total Deduction"}</span>
                      <span className="font-data-mono text-data-mono tabular-nums text-secondary">-{money(totalDiscount, cur)}</span>
                    </div>
                  </div>
                </>
              ) : (
                <p className="font-body-sm text-body-sm text-on-surface-variant">{isAr ? "لا توجد خصومات أو منح نشطة." : "No active discounts or scholarships."}</p>
              )}
            </div>
          </section>
        </div>

        <div className="lg:col-span-8 space-y-6">
          {/* Fee Summary */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
              <h2 className="font-title-sm text-title-sm text-on-surface">{isAr ? "ملخص الرسوم" : "Fee Summary"}</h2>
              <span className="font-label-caps text-label-caps text-on-surface-variant">{isAr ? "العملة" : "CURRENCY"}: {cur}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container border-b border-outline-variant">
                    <th className="px-4 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase">{isAr ? "عنصر الرسم" : "Fee Item"}</th>
                    <th className="px-4 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase text-right">{isAr ? "المبلغ الأصلي" : "Original Amount"}</th>
                    <th className="px-4 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase text-right">{isAr ? "الخصم / المنحة" : "Discount / Scholarship"}</th>
                    <th className="px-4 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase text-right">{isAr ? "المبلغ الصافي" : "Net Amount"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {feeRows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center font-body-sm text-body-sm text-on-surface-variant">{isAr ? "لا توجد عناصر رسوم" : "No fee items."}</td>
                    </tr>
                  ) : (
                    feeRows.map((r, i) => (
                      <tr key={i} className="hover:bg-surface-container-low">
                        <td className="px-4 py-2 font-body-sm text-body-sm font-medium text-on-surface">{r.label}</td>
                        <td className="px-4 py-2 font-data-mono text-data-mono tabular-nums text-on-surface text-right">{money(r.amount, cur)}</td>
                        <td className="px-4 py-2 font-data-mono text-data-mono tabular-nums text-secondary text-right">{r.discount > 0 ? `-${money(r.discount, cur)}` : money(0, cur)}</td>
                        <td className="px-4 py-2 font-data-mono text-data-mono tabular-nums font-semibold text-on-surface text-right">{money(r.net, cur)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-surface-container border-t border-outline-variant">
                    <td className="px-4 py-2.5 font-body-sm text-body-sm font-bold text-on-surface">{isAr ? "إجمالي الرسوم المقيمة" : "Total Assessed Fees"}</td>
                    <td className="px-4 py-2.5 font-data-mono text-data-mono tabular-nums font-bold text-on-surface text-right">{money(totalFee, cur)}</td>
                    <td className="px-4 py-2.5 font-data-mono text-data-mono tabular-nums font-bold text-secondary text-right">-{money(totalDiscount, cur)}</td>
                    <td className="px-4 py-2.5 font-data-mono text-data-mono tabular-nums font-bold text-on-surface text-right">{money(netFee, cur)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* Payment History */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
              <h2 className="font-title-sm text-title-sm text-on-surface">{isAr ? "سجل المدفوعات" : "Payment History"}</h2>
              <span className="font-label-caps text-label-caps text-on-surface-variant">{ledger.payments.length} {isAr ? "مدفوعات" : "Payments"}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container border-b border-outline-variant">
                    <th className="px-4 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase">{isAr ? "رقم الإيصال" : "Receipt #"}</th>
                    <th className="px-4 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase">{isAr ? "التاريخ" : "Date"}</th>
                    <th className="px-4 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase">{isAr ? "الطريقة" : "Method"}</th>
                    <th className="px-4 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase">{isAr ? "مطبق على" : "Applied To"}</th>
                    <th className="px-4 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase text-right">{isAr ? `المبلغ (${cur})` : `Amount (${cur})`}</th>
                    <th className="px-4 py-2.5 font-label-caps text-label-caps text-on-surface-variant uppercase text-right">{isAr ? "الإجراءات" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {ledger.payments.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-6 text-center font-body-sm text-body-sm text-on-surface-variant">{isAr ? "لا توجد مدفوعات" : "No payments yet"}</td></tr>
                  ) : (
                    ledger.payments.map((p) => (
                      <tr key={p.id} className="hover:bg-surface-container-low">
                        <td className="px-4 py-2 font-data-mono text-data-mono text-on-surface">{p.ref || p.id.slice(0, 8)}</td>
                        <td className="px-4 py-2 font-data-mono text-data-mono text-on-surface-variant whitespace-nowrap">{p.at ? formatDateTime(p.at, locale) : "—"}</td>
                        <td className="px-4 py-2 font-body-sm text-body-sm text-on-surface">{p.method}</td>
                        <td className="px-4 py-2 font-body-sm text-body-sm text-on-surface-variant">{p.target}</td>
                        <td className="px-4 py-2 font-data-mono text-data-mono tabular-nums font-semibold text-on-surface text-right">{money(p.amount, p.currencyCode)}</td>
                        <td className="px-4 py-2 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button size="sm" variant="outline" onClick={() => setReceipt(p)}>
                              <Eye className="size-4" />
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => window.open(`/print/receipt?studentId=${id}&paymentId=${p.id}`, "_blank")}>
                              <Receipt className="size-4" />
                            </Button>
                          </div>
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

      {/* Exam Holds & Exceptions */}
      {blocked && (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
            <h2 className="font-title-sm text-title-sm text-on-surface">
              {isAr ? "إيقافات Exams والاستثناءات" : "Exam Holds & Exceptions"}
            </h2>
            <span className="inline-flex items-center px-2 py-0.5 rounded border border-error bg-error/10 font-label-caps text-label-caps text-error">
              {isAr ? "محجوب" : "Blocked"}
            </span>
          </div>
          <div className="p-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border border-error bg-error/5">
              <div className="space-y-1">
                <div className="font-label-caps text-label-caps text-error uppercase">
                  {isAr ? "الحالة الحالية: محجوب" : "CURRENT STATUS: BLOCKED"}
                </div>
                <p className="font-body-sm text-body-sm text-on-surface">
                  {isAr ? "الطلاب الذين لديهم أقساط متأخرة يتم حظرهم تلقائياً من الجلوس للامتحانات." : "Students with overdue installments are automatically blocked from sitting for Mid-Term & Final Examinations."}
                </p>
              </div>
              <Button size="sm" disabled={!blocked}>
                {isAr ? "منح استثناء" : "Grant Exam Exception"}
              </Button>
            </div>
          </div>
        </section>
      )}

      {/* Record Payment Dialog */}
      {payOpen && (
        <RecordPaymentDialog
          onCreated={async () => { setPayOpen(false); await load(); }}
          presetStudent={preset}
          open={payOpen}
          onClose={() => setPayOpen(false)}
        />
      )}

      {/* Print Modals */}
      <PrintSingleReceiptModal payment={receipt} ledger={ledger} onClose={() => setReceipt(null)} />
      <PrintMasterStatementModal ledger={ledger} open={statementOpen} onClose={() => setStatementOpen(false)} />
    </div>
  );
}
