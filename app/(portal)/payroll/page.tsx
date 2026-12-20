"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCurrency } from "@/components/portal/currency-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Search, Play, CheckCheck, Download, Printer, Plus, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/locale-provider";
import type {
  PayrollRegisterRow, Position, ShortageRates, DeductionRule,
} from "@/lib/api/types";
import { ConfirmSalaryModal } from "@/components/finance/confirm-salary-modal";
import { AssignPositionSalaryModal } from "@/components/finance/assign-position-salary-modal";
import { RuleTemplateDialog } from "@/components/finance/rule-template-dialog";

const VALID_TABS = ["disbursements", "positions", "deductions"] as const;

export default function PayrollPage() {
  return (
    <Suspense fallback={<div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>}>
      <PayrollContent />
    </Suspense>
  );
}

function PayrollContent() {
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const param = searchParams.get("tab");
  const paramTab = param && (VALID_TABS as readonly string[]).includes(param) ? param : "disbursements";
  const [tab, setTab] = useState(paramTab);

  useEffect(() => {
    const p = searchParams.get("tab");
    setTab(p && (VALID_TABS as readonly string[]).includes(p) ? p : "disbursements");
  }, [searchParams]);

  function changeTab(v: string | null) {
    if (!v) return;
    setTab(v);
    router.replace(`/payroll?tab=${v}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1">
            <span>PAYROLL RUN</span>
            <span>•</span>
            <span>INSTITUTIONAL LEDGER</span>
          </div>
          <h1 className="text-2xl font-bold text-foreground">Staff Payroll</h1>
        </div>
      </div>
      <Tabs value={tab} onValueChange={(v) => { if (v) changeTab(v); }} className="space-y-4">
        <TabsList>
          <TabsTrigger value="disbursements">{t("payroll.tabRegister")}</TabsTrigger>
          <TabsTrigger value="positions">{t("payroll.tabPositions")}</TabsTrigger>
          <TabsTrigger value="deductions">{t("payroll.tabDeductions")}</TabsTrigger>
        </TabsList>
        <TabsContent value="disbursements"><DisbursementsTab /></TabsContent>
        <TabsContent value="positions"><PositionsTab /></TabsContent>
        <TabsContent value="deductions"><DeductionsTab /></TabsContent>
      </Tabs>
    </div>
  );
}

const ErrorBlock = ({ message, onRetry }: { message: string; onRetry?: () => void }) => {
  const { t } = useI18n();
  return (
    <div className="text-center py-12 space-y-3">
      <p className="text-destructive text-sm">{message}</p>
      {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>{t("common.retry")}</Button>}
    </div>
  );
};

function DisbursementsTab() {
  const { money } = useCurrency();
  const { t, locale } = useI18n();
  const isAr = locale === "ar";
  const dir = isAr ? "rtl" : "ltr";

  const [rows, setRows] = useState<PayrollRegisterRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [paying, setPaying] = useState<PayrollRegisterRow | null>(null);
  const [notice, setNotice] = useState("");
  const [month, setMonth] = useState("February 2025");
  const [showPayDialog, setShowPayDialog] = useState(false);
  const [payDialogStaff, setPayDialogStaff] = useState("");
  const [payDialogAmount, setPayDialogAmount] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await financialApiFetch<PayrollRegisterRow[]>("/finance/payroll/register");
      setRows(Array.isArray(data) ? data : []);
      setError("");
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const roles = useMemo(() => [...new Set(rows.map((r) => r.roleLabel))].sort(), [rows]);

  const filtered = useMemo(() => rows.filter((r) => {
    if (search && !`${r.name} ${r.staffNumber}`.toLowerCase().includes(search.toLowerCase())) return false;
    if (role !== "all" && r.roleLabel !== role) return false;
    if (status !== "all" && r.status !== status) return false;
    return true;
  }), [rows, search, role, status]);

  const totalStaff = rows.length;
  const gross = rows.reduce((s, r) => s + (r.baseSalary || 0), 0);
  const deductions = rows.reduce((s, r) => s + (r.deductionAmount || 0), 0);
  const netPayable = rows.reduce((s, r) => s + (r.netPay || 0), 0);
  const paidCount = rows.filter((r) => r.status === "paid").length;
  const cycle = rows[0]?.cycleLabel ?? "";

  function openPayDialog(staffName: string, netAmount: string) {
    setPayDialogStaff(staffName);
    setPayDialogAmount(netAmount);
    setShowPayDialog(true);
  }

  function exportCsv() {
    const header = "Staff,Staff #,Role,Base Salary,Deductions,Net Pay,Status\n";
    const body = filtered.map((r) =>
      `"${r.name}","${r.staffNumber}","${r.roleLabel}",${r.baseSalary},${r.deductionAmount},${r.netPay},${r.status}`
    ).join("\n");
    const blob = new Blob([header + body], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "payroll.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>;
  if (error) return <ErrorBlock message={error} onRetry={load} />;

  return (
    <div dir={dir} className="space-y-6">
      {/* Page Header & Action Bar */}
      <section className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-label-caps font-label-caps text-on-surface-variant mb-1">
            <span>{isAr ? "دورة الرواتب" : "PAYROLL RUN"}</span>
            <span>•</span>
            <span>{isAr ? "سجل مؤسسي" : "INSTITUTIONAL LEDGER"}</span>
          </div>
          <h1 className="text-headline-md font-headline-md text-on-surface">
            {isAr ? "رواتب الموظفين" : "Staff Payroll"}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Month Selector */}
          <div className="flex items-center">
            <label className="sr-only" htmlFor="payroll-month">{isAr ? "شهر الرواتب" : "Payroll Month"}</label>
            <select
              id="payroll-month"
              className="px-3 py-2 text-body-sm font-body-sm font-medium bg-surface-container-lowest border border-outline-variant rounded text-on-surface focus:outline-none focus:border-primary"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            >
              <option>{isAr ? "فبراير 2025" : "February 2025"}</option>
              <option>{isAr ? "يناير 2025" : "January 2025"}</option>
              <option>{isAr ? "ديسمبر 2024" : "December 2024"}</option>
            </select>
          </div>
          <button
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-primary text-on-primary text-body-sm font-body-sm font-medium hover:bg-primary-container focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
            type="button"
            onClick={() => setNotice(isAr ? "توليد الدورة غير متوفر في هذا الإصدار." : "Generate Run is not available in this version.")}
          >
            <Play className="size-4" />
            <span>{isAr ? "توليد دورة" : "Generate Run"}</span>
          </button>
          <button
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-surface-container-lowest border border-primary text-primary text-body-sm font-body-sm font-medium hover:bg-surface-container-low focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
            type="button"
            onClick={() => setNotice(isAr ? "الموافقة على الكل غير متوفرة في هذا الإصدار." : "Approve All is not available in this version.")}
          >
            <CheckCheck className="size-4" />
            <span>{isAr ? "الموافقة على الكل" : "Approve All"}</span>
          </button>
          <button
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm font-body-sm font-medium hover:border-primary hover:bg-surface-container-low focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
            type="button"
            onClick={exportCsv}
          >
            <Download className="size-4" />
            <span>{isAr ? "تصدير كشف الرواتب Excel" : "Export Payroll Excel"}</span>
          </button>
        </div>
      </section>

      {notice && <p className="text-body-sm text-on-surface-variant" role="status">{notice}</p>}

      {/* Summary Strip (5-Column Institutional KPIs) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-surface-container-lowest border border-outline-variant rounded p-4">
          <div className="text-label-caps font-label-caps text-on-surface-variant">
            {isAr ? "إجمالي الموظفين" : "TOTAL STAFF"}
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-headline-md font-headline-md font-data-mono tabular-nums text-on-surface">{totalStaff}</span>
            <span className="text-body-sm font-body-sm text-on-surface-variant">{isAr ? "نشط" : "Active"}</span>
          </div>
        </div>
        <div className="bg-surface-container-lowest border border-outline-variant rounded p-4">
          <div className="text-label-caps font-label-caps text-on-surface-variant">
            {isAr ? "إجمالي الرواتب (SDG)" : "GROSS PAYROLL (SDG)"}
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-headline-md font-headline-md font-data-mono tabular-nums text-on-surface">{money(gross)}</span>
          </div>
        </div>
        <div className="bg-surface-container-lowest border border-outline-variant rounded p-4">
          <div className="text-label-caps font-label-caps text-on-surface-variant">
            {isAr ? "إجمالي الاستقطاعات" : "TOTAL DEDUCTIONS"}
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-headline-md font-headline-md font-data-mono tabular-nums text-error">-{money(deductions)}</span>
          </div>
        </div>
        <div className="bg-surface-container-lowest border border-outline-variant rounded p-4">
          <div className="text-label-caps font-label-caps text-on-surface-variant">
            {isAr ? "صافي المستحق" : "NET PAYABLE"}
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-headline-md font-headline-md font-data-mono tabular-nums text-on-surface">{money(netPayable)}</span>
            <span className="text-label-caps font-label-caps text-on-surface-variant">SDG</span>
          </div>
        </div>
        <div className="bg-surface-container-lowest border border-outline-variant rounded p-4">
          <div className="text-label-caps font-label-caps text-on-surface-variant">
            {isAr ? "حالة الدورة" : "RUN STATUS"}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded border border-primary bg-surface-container-low text-label-caps font-label-caps text-primary">
              {isAr ? "معتمد" : "Approved"}
            </span>
            <span className="text-body-sm font-body-sm text-on-surface-variant">{paidCount} / {totalStaff} {isAr ? "مدفوع" : "Paid"}</span>
          </div>
        </div>
      </section>

      {/* Filter bar */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-52">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant" />
          <Input className="pl-9" placeholder={t("payroll.searchPlaceholder")} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={role} onValueChange={(v) => { if (v) setRole(v); }}>
          <SelectTrigger className="w-44"><SelectValue placeholder={t("payroll.role")} /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("payroll.allRoles")}</SelectItem>
            {roles.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => { if (v) setStatus(v); }}>
          <SelectTrigger className="w-36"><SelectValue placeholder={t("payroll.status")} /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("payroll.allStatuses")}</SelectItem>
            <SelectItem value="pending">{t("payroll.statusPending")}</SelectItem>
            <SelectItem value="paid">{t("payroll.statusPaid")}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Payroll Table Card */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-outline-variant flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-title-sm font-title-sm text-on-surface">
              {cycle ? `${cycle} ${isAr ? "كشف الرواتب" : "Payroll Register"}` : (isAr ? "كشف الرواتب" : "Payroll Register")}
            </h2>
            <span className="text-body-sm font-body-sm text-on-surface-variant">
              ({isAr ? "محمل من موظفي المدرسة" : "Loaded from School Staff"})
            </span>
          </div>
          <div className="flex items-center gap-2 text-body-sm font-body-sm text-on-surface-variant">
            <span>{isAr ? "العملة:" : "Currency:"}</span>
            <span className="font-data-mono text-data-mono text-on-surface font-semibold">SDG</span>
          </div>
        </div>
        <div className="overflow-x-auto max-h-[520px]">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-surface-container border-b border-outline-variant">
              <tr>
                <th className="px-4 py-2.5 text-label-caps font-label-caps text-on-surface-variant whitespace-nowrap">
                  {isAr ? "اسم الموظف & المنصب" : "Staff Name & Position"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps text-on-surface-variant text-right whitespace-nowrap">
                  {isAr ? "الراتب الأساسي" : "Base Salary"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps text-on-surface-variant text-right whitespace-nowrap">
                  {isAr ? "البدلات" : "Allowances"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps text-on-surface-variant text-right whitespace-nowrap">
                  {isAr ? "المكافآت" : "Bonuses"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps text-on-surface-variant text-right whitespace-nowrap">
                  {isAr ? "الاستقطاعات" : "Deductions"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps text-on-surface-variant text-right whitespace-nowrap">
                  {isAr ? "صافي الراتب (SDG)" : "Net Pay (SDG)"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps text-on-surface-variant whitespace-nowrap">
                  {isAr ? "الحالة" : "Status"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps text-on-surface-variant text-right whitespace-nowrap">
                  {isAr ? "الإجراءات" : "Actions"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-on-surface-variant">
                    {t("payroll.noStaff")}
                  </td>
                </tr>
              )}
              {filtered.map((r) => (
                <tr key={r.userId} className="hover:bg-surface-container-low transition-colors">
                  <td className="px-4 py-2">
                    <div className="text-body-md font-body-md font-medium text-on-surface">{r.name}</div>
                    <div className="text-body-sm font-body-sm text-on-surface-variant">{r.roleLabel} • {r.staffNumber}</div>
                  </td>
                  <td className="px-4 py-2 text-right font-data-mono text-data-mono tabular-nums text-on-surface">
                    {r.baseSalary > 0 ? money(r.baseSalary, r.currencyCode) : <span className="text-warning text-body-sm">{t("payroll.setSalaryHint")}</span>}
                  </td>
                  <td className="px-4 py-2 text-right font-data-mono text-data-mono tabular-nums text-on-surface-variant">
                    —
                  </td>
                  <td className="px-4 py-2 text-right font-data-mono text-data-mono tabular-nums text-on-surface-variant">
                    —
                  </td>
                  <td className="px-4 py-2 text-right font-data-mono text-data-mono tabular-nums text-error">
                    {r.deductionAmount > 0 ? `-${money(r.deductionAmount, r.currencyCode)}` : "—"}
                  </td>
                  <td className="px-4 py-2 text-right font-data-mono text-data-mono tabular-nums font-bold text-on-surface">
                    {money(r.netPay, r.currencyCode)}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    {r.status === "paid" ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded border border-secondary bg-secondary-container/20 text-label-caps font-label-caps text-secondary">
                        {isAr ? "مدفوع" : "Paid"}
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded border border-outline bg-surface-container-low text-label-caps font-label-caps text-on-surface-variant">
                        {isAr ? "قيد الانتظار" : "Pending"}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        className="px-2 py-1 rounded text-body-sm font-body-sm text-on-surface hover:bg-surface-container-high"
                        type="button"
                        onClick={() => setPaying(r)}
                        disabled={!r.payable}
                      >
                        {isAr ? "تعديل التسويات" : "Edit Adjustments"}
                      </button>
                      {r.status !== "paid" ? (
                        <button
                          className="px-2.5 py-1 rounded bg-primary text-on-primary text-body-sm font-body-sm font-medium hover:bg-primary-container"
                          type="button"
                          onClick={() => openPayDialog(r.name, money(r.netPay, r.currencyCode))}
                        >
                          {isAr ? "دفع" : "Pay"}
                        </button>
                      ) : (
                        <button
                          className="px-2.5 py-1 rounded border border-outline-variant text-on-surface-variant text-body-sm font-body-sm opacity-50 cursor-not-allowed"
                          type="button"
                          disabled
                        >
                          {isAr ? "مدفوع" : "Paid"}
                        </button>
                      )}
                      <button
                        className="p-1 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
                        title={isAr ? "طباعة قسيمة الراتب" : "Print Payslip"}
                        type="button"
                        onClick={() => window.open(`/print/payslip?userId=${r.userId}`, "_blank")}
                      >
                        <Printer className="size-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pay Salary Dialog */}
      {showPayDialog && (
        <section
          aria-labelledby="pay-dialog-title"
          className="bg-surface-container-lowest border border-primary rounded p-4 max-w-md ml-auto shadow-[0_4px_12px_rgba(0,0,0,0.08)]"
          id="pay-dialog"
          role="dialog"
        >
          <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
            <div>
              <div className="text-label-caps font-label-caps text-on-surface-variant">
                {isAr ? "معاينة الصرف" : "DISBURSEMENT PREVIEW"}
              </div>
              <h3 className="text-title-sm font-title-sm text-on-surface" id="pay-dialog-title">
                {isAr ? "دفع الراتب" : "Pay Salary"}
              </h3>
            </div>
            <button
              aria-label={isAr ? "إغلاق" : "Close dialog"}
              className="p-1 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
              onClick={() => setShowPayDialog(false)}
              type="button"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="py-3 space-y-3">
            <div className="flex items-center justify-between bg-surface-container-low border border-outline-variant rounded px-3 py-2">
              <div>
                <div className="text-body-md font-body-md font-semibold text-on-surface">{payDialogStaff}</div>
                <div className="text-body-sm font-body-sm text-on-surface-variant">
                  {month} • {isAr ? "صافي المستحق" : "Net Payable"}
                </div>
              </div>
              <div className="text-right">
                <div className="font-data-mono text-data-mono tabular-nums font-bold text-on-surface">{payDialogAmount} SDG</div>
              </div>
            </div>
            <div>
              <label className="block text-label-caps font-label-caps text-on-surface-variant mb-1" htmlFor="payment-method">
                {isAr ? "طريقة الدفع" : "PAYMENT METHOD"}
              </label>
              <select
                className="w-full px-3 py-2 text-body-sm font-body-sm bg-surface-container-lowest border border-outline-variant rounded text-on-surface focus:outline-none focus:border-primary"
                id="payment-method"
              >
                <option>{isAr ? "Bankak / تحويل بنكي" : "Bankak / Bank Transfer"}</option>
                <option>{isAr ? "صرف نقدي" : "Cash Disbursement"}</option>
                <option>{isAr ? "شيك" : "Cheque"}</option>
              </select>
            </div>
            <div>
              <label className="block text-label-caps font-label-caps text-on-surface-variant mb-1" htmlFor="payment-reference">
                {isAr ? "رقم المرجع" : "REFERENCE #"}
              </label>
              <input
                className="w-full px-3 py-2 font-data-mono text-data-mono bg-surface-container-lowest border border-outline-variant rounded text-on-surface focus:outline-none focus:border-primary"
                id="payment-reference"
                type="text"
                defaultValue="BNK-2025-02-8841"
              />
            </div>
          </div>
          <div className="pt-3 border-t border-outline-variant flex items-center justify-end gap-2">
            <button
              className="px-3 py-1.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm font-body-sm font-medium hover:border-primary"
              onClick={() => setShowPayDialog(false)}
              type="button"
            >
              {isAr ? "إلغاء" : "Cancel"}
            </button>
            <button
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-primary text-on-primary text-body-sm font-body-sm font-medium hover:bg-primary-container focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
              type="button"
              onClick={() => setShowPayDialog(false)}
            >
              <Printer className="size-4" />
              <span>{isAr ? "دفع & طباعة القسيمة" : "Pay & Print Payslip"}</span>
            </button>
          </div>
        </section>
      )}

      <ConfirmSalaryModal row={paying} onClose={() => setPaying(null)} onPaid={load} />
    </div>
  );
}

function PositionsTab() {
  const { money } = useCurrency();
  const { t } = useI18n();
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Position | null>(null);
  const [resetting, setResetting] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await financialApiFetch<Position[]>("/finance/positions");
      setPositions(Array.isArray(data) ? data : []);
      setError("");
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function resetSalary(p: Position) {
    setResetting(p.id);
    try {
      await financialApiFetch(`/finance/positions/${p.id}`, {
        method: "PUT",
        body: JSON.stringify({ baseSalary: 0 }),
      });
      await load();
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    } finally {
      setResetting(null);
    }
  }

  if (loading) return <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>;
  if (error && positions.length === 0) return <ErrorBlock message={error} onRetry={load} />;

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end">
        <Button onClick={() => { setEditing(null); setModalOpen(true); }}>
          <Plus className="h-4 w-4 mr-1" /> {t("payroll.setPositionSalary")}
        </Button>
      </div>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("payroll.colPositionTitle")}</TableHead>
                <TableHead>{t("payroll.colAssignedBase")}</TableHead>
                <TableHead>{t("payroll.colStaffCount")}</TableHead>
                <TableHead>{t("payroll.colActions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {positions.filter((p) => p.isActive).map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.title}</TableCell>
                  <TableCell>{money(p.baseSalary, p.currencyCode)}</TableCell>
                  <TableCell>{p.staffCount}</TableCell>
                  <TableCell>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => { setEditing(p); setModalOpen(true); }}>
                        <Pencil className="h-3 w-3 mr-1" /> {t("payroll.editSalary")}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={resetting === p.id || p.baseSalary === 0}
                        onClick={() => resetSalary(p)}
                      >
                        <RotateCcw className="h-3 w-3 mr-1" />
                        {resetting === p.id ? t("payroll.resetting") : t("payroll.reset")}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <AssignPositionSalaryModal open={modalOpen} onOpenChange={setModalOpen} positions={positions} initial={editing} onSaved={load} />
    </div>
  );
}

function DeductionsTab() {
  const { money } = useCurrency();
  const { t } = useI18n();
  const [rates, setRates] = useState<ShortageRates | null>(null);
  const [rules, setRules] = useState<DeductionRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingRates, setSavingRates] = useState(false);
  const [ratesForm, setRatesForm] = useState({ absentRate: "", lateRate: "" });
  const [ruleModalOpen, setRuleModalOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const [r, rulesData] = await Promise.all([
        financialApiFetch<ShortageRates>("/finance/payroll/shortage-rates"),
        financialApiFetch<DeductionRule[]>("/finance/payroll/deduction-rules"),
      ]);
      setRates(r);
      setRules(Array.isArray(rulesData) ? rulesData : []);
      setRatesForm({ absentRate: String(r.absentDaily ?? ""), lateRate: String(r.lateRate ?? "") });
      setError("");
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function saveRates() {
    setSavingRates(true);
    try {
      await financialApiFetch("/finance/payroll/shortage-rates", {
        method: "PUT",
        body: JSON.stringify({ absentRate: Number(ratesForm.absentRate), lateRate: Number(ratesForm.lateRate) }),
      });
      await load();
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    } finally {
      setSavingRates(false);
    }
  }

  async function deleteRule(id: string) {
    try {
      await financialApiFetch(`/finance/payroll/deduction-rules/${id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    }
  }

  if (loading) return <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>;
  if (error && !rates) return <ErrorBlock message={error} onRetry={load} />;

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Card>
        <CardHeader><CardTitle>{t("payroll.shortageCard")}</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-3 items-end">
          <div>
            <Label>{t("payroll.absentPenalty")}</Label>
            <Input value={ratesForm.absentRate} onChange={(e) => setRatesForm((f) => ({ ...f, absentRate: e.target.value }))} />
          </div>
          <div>
            <Label>{t("payroll.latePenalty")}</Label>
            <Input value={ratesForm.lateRate} onChange={(e) => setRatesForm((f) => ({ ...f, lateRate: e.target.value }))} />
          </div>
          <Button onClick={saveRates} disabled={savingRates}>{savingRates ? t("common.saving") : t("payroll.saveShortage")}</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{t("payroll.deductionsCard")}</CardTitle>
          <Button size="sm" onClick={() => setRuleModalOpen(true)}>
            <Plus className="h-4 w-4 mr-1" /> {t("payroll.addRule")}
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("payroll.colName")}</TableHead>
                <TableHead>{t("payroll.colType")}</TableHead>
                <TableHead>{t("payroll.colValue")}</TableHead>
                <TableHead>{t("payroll.colActions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rules.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell>{r.valueType}</TableCell>
                  <TableCell>{r.valueType === "PERCENTAGE" ? `${r.value}%` : money(r.value)}</TableCell>
                  <TableCell>
                    <Button size="sm" variant="ghost" onClick={() => deleteRule(r.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {rules.length === 0 && (
                <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">{t("payroll.noRules")}</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <RuleTemplateDialog open={ruleModalOpen} onOpenChange={setRuleModalOpen} onSaved={load} />
    </div>
  );
}
