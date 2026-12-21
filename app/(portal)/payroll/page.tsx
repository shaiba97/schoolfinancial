"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCurrency } from "@/components/portal/currency-provider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Search, Play, CheckCheck, Download, Printer, Plus, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { PayrollRegisterRow } from "@/lib/api/types";
import { ConfirmSalaryModal } from "@/components/finance/confirm-salary-modal";

export default function PayrollPage() {
  return (
    <Suspense fallback={<div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>}><PayrollContent /></Suspense>
  );
}

function PayrollContent() {
  const { money } = useCurrency();
  const { t, locale } = useI18n();
  const isAr = locale === "ar";
  const dir = isAr ? "rtl" : "ltr";
  // Currency from first row or default to SDG
  const defaultCurrency = isAr ? "SDG" : "SDG";

  const [rows, setRows] = useState<PayrollRegisterRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [paying, setPaying] = useState<PayrollRegisterRow | null>(null);
  const [notice, setNotice] = useState("");
  const [month, setMonth] = useState("February 2025");
  // Generate all 12 months starting from school active year (2025)
  const [allMonths, setAllMonths] = useState<{ value: string; label: string }[]>([]);
  useEffect(() => {
    const now = new Date();
    const currentYear = now.getUTCFullYear();
    const months = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    const monthOptions = months.map((m, i) => {
      const date = new Date(currentYear, i, 1);
      const labelAr = date.toLocaleString('ar-AE', { month: 'long', year: 'numeric' });
      const labelEn = date.toLocaleString('en-US', { month: 'long', year: 'numeric' });
      return { value: `${labelEn} ${currentYear}`, label: isAr ? labelAr : labelEn };
    });
    setAllMonths(monthOptions);
  }, []);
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
  if (error) return <div className="text-center py-12 space-y-3"><p className="text-destructive text-sm">{error}</p><Button variant="outline" size="sm" onClick={load}>{t("common.retry")}</Button></div>;

  return (
    <div dir={dir} className="space-y-6">
      {/* Page Header & Action Bar */}
      <section className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-label-caps font-label-caps text-on-surface-variant mb-1">
            <span>{isAr ? "ÃƒËœÃ‚Â¯Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â±ÃƒËœÃ‚Â© ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â±Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â§ÃƒËœÃ‚ÂªÃƒËœÃ‚Â¨" : "PAYROLL RUN"}</span>
            <span>ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¢</span>
            <span>{isAr ? "ÃƒËœÃ‚Â³ÃƒËœÃ‚Â¬Ãƒâ„¢Ã¢â‚¬Å¾ Ãƒâ„¢Ã¢â‚¬Â¦ÃƒËœÃ‚Â¤ÃƒËœÃ‚Â³ÃƒËœÃ‚Â³Ãƒâ„¢Ã…Â " : "INSTITUTIONAL LEDGER"}</span>
          </div>
          <h1 className="text-headline-md font-headline-md text-on-surface">
            {isAr ? "ÃƒËœÃ‚Â±Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â§ÃƒËœÃ‚ÂªÃƒËœÃ‚Â¨ ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã¢â‚¬Â¦Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â¸Ãƒâ„¢Ã¯Â¿Â½Ãƒâ„¢Ã…Â Ãƒâ„¢Ã¢â‚¬Â " : "Staff Payroll"}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Month Selector */}
          <div className="flex items-center">
            <label className="sr-only" htmlFor="payroll-month">{isAr ? "ÃƒËœÃ‚Â´Ãƒâ„¢Ã¢â‚¬Â¡ÃƒËœÃ‚Â± ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â±Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â§ÃƒËœÃ‚ÂªÃƒËœÃ‚Â¨" : "Payroll Month"}</label>
            <select
              id="payroll-month"
              className="px-3 py-2 text-body-sm font-body-sm font-medium bg-surface-container-lowest border border-outline-variant rounded text-on-surface focus:outline-none focus:border-primary"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            >
              {allMonths.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <button
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-primary text-on-primary text-body-sm font-body-sm font-medium hover:bg-primary-container focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
            type="button"
            onClick={async () => {
              try {
                const parts = month.split(" ");
                const monthName = parts[0];
                const year = parseInt(parts[1], 10);
                const monthIndex = ["January","February","March","April","May","June","July","August","September","October","November","December"].indexOf(monthName);
                const start = new Date(Date.UTC(year, monthIndex, 1));
                const end = new Date(Date.UTC(year, monthIndex + 1, 0));
                await financialApiFetch("/finance/salary-payouts/generate-batch", {
                  method: "POST",
                  body: JSON.stringify({
                    periodStart: start.toISOString().slice(0, 10),
                    periodEnd: end.toISOString().slice(0, 10),
                  }),
                });
                setNotice(isAr ? "ÃƒËœÃ‚ÂªÃƒâ„¢Ã¢â‚¬Â¦ ÃƒËœÃ‚ÂªÃƒâ„¢Ã‹â€ Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã…Â ÃƒËœÃ‚Â¯ ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â¯Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â±ÃƒËœÃ‚Â© successfully." : "Generate Run completed successfully.");
                await load();
              } catch (e) {
                if (e instanceof ApiError) setError(e.message);
                setNotice(isAr ? "ÃƒËœÃ‚Â­ÃƒËœÃ‚Â¯ÃƒËœÃ‚Â« ÃƒËœÃ‚Â®ÃƒËœÃ‚Â·ÃƒËœÃ‚Â£ Ãƒâ„¢Ã¯Â¿Â½Ãƒâ„¢Ã…Â  ÃƒËœÃ‚ÂªÃƒâ„¢Ã‹â€ Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã…Â ÃƒËœÃ‚Â¯ ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â¯Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â±ÃƒËœÃ‚Â©." : "Error generating run.");
              }
            }}
          >
            <Play className="size-4" />
            <span>{isAr ? "ÃƒËœÃ‚ÂªÃƒâ„¢Ã‹â€ Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã…Â ÃƒËœÃ‚Â¯ ÃƒËœÃ‚Â¯Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â±ÃƒËœÃ‚Â©" : "Generate Run"}</span>
          </button>
          <button
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-surface-container-lowest border border-primary text-primary text-body-sm font-body-sm font-medium hover:bg-surface-container-low focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
            type="button"
            onClick={async () => {
              try {
                // Fetch all draft payouts (generated by Generate Run, not yet approved)
                const data = await financialApiFetch<{ id: string; status: string; userId: string; netPay: number }[]>("/finance/salary-payouts?status=DRAFT");
                const drafts = Array.isArray(data) ? data.filter((r) => r.status === "draft") : [];
                if (drafts.length === 0) {
                  setNotice(isAr ? "Ù„Ø§ ØªÙˆØ¬Ø¯ Ø¹Ù…Ù„ÙŠØ§ØªDraft Ù„Ù„Ù…ÙˆØ§Ù�Ù‚Ø©." : "No draft payouts to approve.");
                  return;
                }
                // Approve each draft payout individually
                let approved = 0;
                for (const payout of drafts) {
                  try {
                    await financialApiFetch("/finance/salary-payouts/" + payout.id + "/approve", {
                      method: "POST",
                    });
                    approved += 1;
                  } catch (e) {
                    console.error("Failed to approve payout", payout.id, e);
                    throw e;
                  }
                }
                setNotice(isAr ? "ØªÙ…Øª Ø§Ù„Ù…ÙˆØ§Ù�Ù‚Ø© Ø¹Ù„Ù‰ " + approved + " Ø¯ÙˆØ±Ø© successfully." : "Approved " + approved + " runs successfully.");
                await load();
              } catch (e) {
                if (e instanceof ApiError) setError(e.message);
                setNotice(isAr ? "Ø­Ø¯Ø« Ø®Ø·Ø£ Ù�ÙŠ Ø§Ù„Ù…ÙˆØ§Ù�Ù‚Ø© Ø¹Ù„Ù‰ Ø§Ù„ÙƒÙ„." : "Error approving all.");
              }
            }}
          >
            <CheckCheck className="size-4" />
            <span>{isAr ? "ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã¢â‚¬Â¦Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â§Ãƒâ„¢Ã¯Â¿Â½Ãƒâ„¢Ã¢â‚¬Å¡ÃƒËœÃ‚Â© ÃƒËœÃ‚Â¹Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã¢â‚¬Â° ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã†â€™Ãƒâ„¢Ã¢â‚¬Å¾" : "Approve All"}</span>
          </button>
          <button
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm font-body-sm font-medium hover:border-primary hover:bg-surface-container-low focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
            type="button"
            onClick={exportCsv}
          >
            <Download className="size-4" />
            <span>{isAr ? "ÃƒËœÃ‚ÂªÃƒËœÃ‚ÂµÃƒËœÃ‚Â¯Ãƒâ„¢Ã…Â ÃƒËœÃ‚Â± Ãƒâ„¢Ã†â€™ÃƒËœÃ‚Â´Ãƒâ„¢Ã¯Â¿Â½ ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â±Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â§ÃƒËœÃ‚ÂªÃƒËœÃ‚Â¨ Excel" : "Export Payroll Excel"}</span>
          </button>
        </div>
      </section>

      {notice && <p className="text-body-sm text-on-surface-variant" role="status">{notice}</p>}

      {/* Summary Strip (5-Column Institutional KPIs) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-surface-container-lowest border border-outline-variant rounded p-4">
          <div className="text-label-caps font-label-caps text-on-surface-variant">{isAr ? "ÃƒËœÃ‚Â¥ÃƒËœÃ‚Â¬Ãƒâ„¢Ã¢â‚¬Â¦ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã…Â  ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã¢â‚¬Â¦Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â¸Ãƒâ„¢Ã¯Â¿Â½Ãƒâ„¢Ã…Â Ãƒâ„¢Ã¢â‚¬Â " : "TOTAL STAFF"}</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-headline-md font-headline-md font-data-mono tabular-nums text-on-surface">{totalStaff}</span>
            <span className="text-body-sm font-body-sm text-on-surface-variant">{isAr ? "Ãƒâ„¢Ã¢â‚¬Â ÃƒËœÃ‚Â´ÃƒËœÃ‚Â·" : "Active"}</span>
          </div>
        </div>
        <div className="bg-surface-container-lowest border border-outline-variant rounded p-4">
          <div className="text-label-caps font-label-caps text-on-surface-variant">{isAr ? "ÃƒËœÃ‚Â¥ÃƒËœÃ‚Â¬Ãƒâ„¢Ã¢â‚¬Â¦ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã…Â  ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â±Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â§ÃƒËœÃ‚ÂªÃƒËœÃ‚Â¨" : "GROSS PAYROLL"}</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-headline-md font-headline-md font-data-mono tabular-nums text-on-surface">{money(gross, cycle ? rows?.[0]?.currencyCode : defaultCurrency)}</span>
          </div>
        </div>
        <div className="bg-surface-container-lowest border border-outline-variant rounded p-4">
          <div className="text-label-caps font-label-caps text-on-surface-variant">{isAr ? "ÃƒËœÃ‚Â¥ÃƒËœÃ‚Â¬Ãƒâ„¢Ã¢â‚¬Â¦ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã…Â  ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â§ÃƒËœÃ‚Â³ÃƒËœÃ‚ÂªÃƒâ„¢Ã¢â‚¬Å¡ÃƒËœÃ‚Â·ÃƒËœÃ‚Â§ÃƒËœÃ‚Â¹ÃƒËœÃ‚Â§ÃƒËœÃ‚Âª" : "TOTAL DEDUCTIONS"}</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-headline-md font-headline-md font-data-mono tabular-nums text-error">-{money(deductions, cycle ? rows?.[0]?.currencyCode : defaultCurrency)}</span>
          </div>
        </div>
        <div className="bg-surface-container-lowest border border-outline-variant rounded p-4">
          <div className="text-label-caps font-label-caps text-on-surface-variant">{isAr ? "ÃƒËœÃ‚ÂµÃƒËœÃ‚Â§Ãƒâ„¢Ã¯Â¿Â½Ãƒâ„¢Ã…Â  ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã¢â‚¬Â¦ÃƒËœÃ‚Â³ÃƒËœÃ‚ÂªÃƒËœÃ‚Â­Ãƒâ„¢Ã¢â‚¬Å¡" : "NET PAYABLE"}</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-headline-md font-headline-md font-data-mono tabular-nums text-on-surface">{money(netPayable, cycle ? rows?.[0]?.currencyCode : defaultCurrency)}</span>
            <span className="text-label-caps font-label-caps text-on-surface-variant">{cycle ? rows?.[0]?.currencyCode : defaultCurrency}</span>
          </div>
        </div>
        <div className="bg-surface-container-lowest border border-outline-variant rounded p-4">
          <div className="text-label-caps font-label-caps text-on-surface-variant">{isAr ? "ÃƒËœÃ‚Â­ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â© ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â¯Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â±ÃƒËœÃ‚Â©" : "RUN STATUS"}</div>
          <div className="mt-2 flex items-center gap-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded border border-primary bg-surface-container-low text-label-caps font-label-caps text-primary">
              {isAr ? "Ãƒâ„¢Ã¢â‚¬Â¦ÃƒËœÃ‚Â¹ÃƒËœÃ‚ÂªÃƒâ„¢Ã¢â‚¬Â¦ÃƒËœÃ‚Â¯" : "Approved"}
            </span>
            <span className="text-body-sm font-body-sm text-on-surface-variant">{paidCount} / {totalStaff} {isAr ? "Ãƒâ„¢Ã¢â‚¬Â¦ÃƒËœÃ‚Â¯Ãƒâ„¢Ã¯Â¿Â½Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â¹" : "Paid"}</span>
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
              {cycle ? `${cycle} ${isAr ? "Ãƒâ„¢Ã†â€™ÃƒËœÃ‚Â´Ãƒâ„¢Ã¯Â¿Â½ ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â±Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â§ÃƒËœÃ‚ÂªÃƒËœÃ‚Â¨" : "Payroll Register"}` : (isAr ? "Ãƒâ„¢Ã†â€™ÃƒËœÃ‚Â´Ãƒâ„¢Ã¯Â¿Â½ ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â±Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â§ÃƒËœÃ‚ÂªÃƒËœÃ‚Â¨" : "Payroll Register")}
            </h2>
            <span className="text-body-sm font-body-sm text-on-surface-variant">
              ({isAr ? "Ãƒâ„¢Ã¢â‚¬Â¦ÃƒËœÃ‚Â­Ãƒâ„¢Ã¢â‚¬Â¦Ãƒâ„¢Ã¢â‚¬Å¾ Ãƒâ„¢Ã¢â‚¬Â¦Ãƒâ„¢Ã¢â‚¬Â  Ãƒâ„¢Ã¢â‚¬Â¦Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â¸Ãƒâ„¢Ã¯Â¿Â½Ãƒâ„¢Ã…Â  ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã¢â‚¬Â¦ÃƒËœÃ‚Â¯ÃƒËœÃ‚Â±ÃƒËœÃ‚Â³ÃƒËœÃ‚Â©" : "Loaded from School Staff"})
            </span>
          </div>
          <div className="flex items-center gap-2 text-body-sm font-body-sm text-on-surface-variant">
            <span>{isAr ? "ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â¹Ãƒâ„¢Ã¢â‚¬Â¦Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â©:" : "Currency:"}</span>
            <span className="font-data-mono text-data-mono text-on-surface font-semibold">SDG</span>
          </div>
        </div>
        <div className="overflow-x-auto max-h-[520px]">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-surface-container border-b border-outline-variant">
              <tr>
                <th className="px-4 py-2.5 text-label-caps font-label-caps text-on-surface-variant whitespace-nowrap">
                  {isAr ? "ÃƒËœÃ‚Â§ÃƒËœÃ‚Â³Ãƒâ„¢Ã¢â‚¬Â¦ ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã¢â‚¬Â¦Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â¸Ãƒâ„¢Ã¯Â¿Â½ & ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã¢â‚¬Â¦Ãƒâ„¢Ã¢â‚¬Â ÃƒËœÃ‚ÂµÃƒËœÃ‚Â¨" : "Staff Name & Position"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps text-on-surface-variant text-right whitespace-nowrap">
                  {isAr ? "ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â±ÃƒËœÃ‚Â§ÃƒËœÃ‚ÂªÃƒËœÃ‚Â¨ ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â£ÃƒËœÃ‚Â³ÃƒËœÃ‚Â§ÃƒËœÃ‚Â³Ãƒâ„¢Ã…Â " : "Base Salary"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps text-on-surface-variant text-right whitespace-nowrap">
                  {isAr ? "ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â¨ÃƒËœÃ‚Â¯Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â§ÃƒËœÃ‚Âª" : "Allowances"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps text-on-surface-variant text-right whitespace-nowrap">
                  {isAr ? "ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã¢â‚¬Â¦Ãƒâ„¢Ã†â€™ÃƒËœÃ‚Â§Ãƒâ„¢Ã¯Â¿Â½ÃƒËœÃ‚Â¢ÃƒËœÃ‚Âª" : "Bonuses"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps text-on-surface-variant text-right whitespace-nowrap">
                  {isAr ? "ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â§ÃƒËœÃ‚Â³ÃƒËœÃ‚ÂªÃƒâ„¢Ã¢â‚¬Å¡ÃƒËœÃ‚Â·ÃƒËœÃ‚Â§ÃƒËœÃ‚Â¹ÃƒËœÃ‚Â§ÃƒËœÃ‚Âª" : "Deductions"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps text-on-surface-variant text-right whitespace-nowrap">
                  {isAr ? "ÃƒËœÃ‚ÂµÃƒËœÃ‚Â§Ãƒâ„¢Ã¯Â¿Â½Ãƒâ„¢Ã…Â  ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â±ÃƒËœÃ‚Â§ÃƒËœÃ‚ÂªÃƒËœÃ‚Â¨ (SDG)" : "Net Pay (SDG)"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps text-on-surface-variant whitespace-nowrap">
                  {isAr ? "ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â­ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â©" : "Status"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps text-on-surface-variant text-right whitespace-nowrap">
                  {isAr ? "ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â¥ÃƒËœÃ‚Â¬ÃƒËœÃ‚Â±ÃƒËœÃ‚Â§ÃƒËœÃ‚Â¡ÃƒËœÃ‚Â§ÃƒËœÃ‚Âª" : "Actions"}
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
                    <div className="text-body-sm font-body-sm text-on-surface-variant">{r.roleLabel} ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¢ {r.staffNumber}</div>
                  </td>
                  <td className="px-4 py-2 text-right font-data-mono text-data-mono tabular-nums text-on-surface">
                    {r.baseSalary > 0 ? money(r.baseSalary, r.currencyCode) : <span className="text-warning text-body-sm">{t("payroll.setSalaryHint")}</span>}
                  </td>
                  <td className="px-4 py-2 text-right font-data-mono text-data-mono tabular-nums text-on-surface-variant">ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½</td>
                  <td className="px-4 py-2 text-right font-data-mono text-data-mono tabular-nums text-on-surface-variant">ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½</td>
                  <td className="px-4 py-2 text-right font-data-mono text-data-mono tabular-nums text-error">
                    {r.deductionAmount > 0 ? `-${money(r.deductionAmount, r.currencyCode)}` : "ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬ï¿½"}
                  </td>
                  <td className="px-4 py-2 text-right font-data-mono text-data-mono tabular-nums font-bold text-on-surface">
                    {money(r.netPay, r.currencyCode)}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    {r.status === "paid" ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded border border-secondary bg-secondary-container/20 text-label-caps font-label-caps text-secondary">
                        {isAr ? "Ãƒâ„¢Ã¢â‚¬Â¦ÃƒËœÃ‚Â¯Ãƒâ„¢Ã¯Â¿Â½Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â¹" : "Paid"}
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded border border-outline bg-surface-container-low text-label-caps font-label-caps text-on-surface-variant">
                        {isAr ? "Ãƒâ„¢Ã¢â‚¬Å¡Ãƒâ„¢Ã…Â ÃƒËœÃ‚Â¯ ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Â ÃƒËœÃ‚ÂªÃƒËœÃ‚Â¸ÃƒËœÃ‚Â§ÃƒËœÃ‚Â±" : "Pending"}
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
                        {isAr ? "ÃƒËœÃ‚ÂªÃƒËœÃ‚Â¹ÃƒËœÃ‚Â¯Ãƒâ„¢Ã…Â Ãƒâ„¢Ã¢â‚¬Å¾ ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚ÂªÃƒËœÃ‚Â³Ãƒâ„¢Ã‹â€ Ãƒâ„¢Ã…Â ÃƒËœÃ‚Â§ÃƒËœÃ‚Âª" : "Edit Adjustments"}
                      </button>
                      {r.status !== "paid" ? (
                        <button
                          className="px-2.5 py-1 rounded bg-primary text-on-primary text-body-sm font-body-sm font-medium hover:bg-primary-container"
                          type="button"
                          onClick={() => openPayDialog(r.name, money(r.netPay, r.currencyCode))}
                        >
                          {isAr ? "ÃƒËœÃ‚Â¯Ãƒâ„¢Ã¯Â¿Â½ÃƒËœÃ‚Â¹" : "Pay"}
                        </button>
                      ) : (
                        <button
                          className="px-2.5 py-1 rounded border border-outline-variant text-on-surface-variant text-body-sm font-body-sm opacity-50 cursor-not-allowed"
                          type="button"
                          disabled
                        >
                          {isAr ? "Ãƒâ„¢Ã¢â‚¬Â¦ÃƒËœÃ‚Â¯Ãƒâ„¢Ã¯Â¿Â½Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â¹" : "Paid"}
                        </button>
                      )}
                      <button
                        className="p-1 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
                        title={isAr ? "ÃƒËœÃ‚Â·ÃƒËœÃ‚Â¨ÃƒËœÃ‚Â§ÃƒËœÃ‚Â¹ÃƒËœÃ‚Â© Ãƒâ„¢Ã¢â‚¬Å¡ÃƒËœÃ‚Â³Ãƒâ„¢Ã…Â Ãƒâ„¢Ã¢â‚¬Â¦ÃƒËœÃ‚Â© ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â±ÃƒËœÃ‚Â§ÃƒËœÃ‚ÂªÃƒËœÃ‚Â¨" : "Print Payslip"}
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
                {isAr ? "Ãƒâ„¢Ã¢â‚¬Â¦ÃƒËœÃ‚Â¹ÃƒËœÃ‚Â§Ãƒâ„¢Ã…Â Ãƒâ„¢Ã¢â‚¬Â ÃƒËœÃ‚Â© ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚ÂµÃƒËœÃ‚Â±Ãƒâ„¢Ã¯Â¿Â½" : "DISBURSEMENT PREVIEW"}
              </div>
              <h3 className="text-title-sm font-title-sm text-on-surface" id="pay-dialog-title">
                {isAr ? "ÃƒËœÃ‚Â¯Ãƒâ„¢Ã¯Â¿Â½ÃƒËœÃ‚Â¹ ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â±ÃƒËœÃ‚Â§ÃƒËœÃ‚ÂªÃƒËœÃ‚Â¨" : "Pay Salary"}
              </h3>
            </div>
            <button
              aria-label={isAr ? "ÃƒËœÃ‚Â¥ÃƒËœÃ‚ÂºÃƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¡" : "Close dialog"}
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
                  {month} ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¢ {isAr ? "ÃƒËœÃ‚ÂµÃƒËœÃ‚Â§Ãƒâ„¢Ã¯Â¿Â½Ãƒâ„¢Ã…Â  ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã¢â‚¬Â¦ÃƒËœÃ‚Â³ÃƒËœÃ‚ÂªÃƒËœÃ‚Â­Ãƒâ„¢Ã¢â‚¬Å¡" : "Net Payable"}
                </div>
              </div>
              <div className="text-right">
                <div className="font-data-mono text-data-mono tabular-nums font-bold text-on-surface">{payDialogAmount} SDG</div>
              </div>
            </div>
            <div>
              <label className="block text-label-caps font-label-caps text-on-surface-variant mb-1" htmlFor="payment-method">
                {isAr ? "ÃƒËœÃ‚Â·ÃƒËœÃ‚Â±Ãƒâ„¢Ã…Â Ãƒâ„¢Ã¢â‚¬Å¡ÃƒËœÃ‚Â© ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚Â¯Ãƒâ„¢Ã¯Â¿Â½ÃƒËœÃ‚Â¹" : "PAYMENT METHOD"}
              </label>
              <select
                className="w-full px-3 py-2 text-body-sm font-body-sm bg-surface-container-lowest border border-outline-variant rounded text-on-surface focus:outline-none focus:border-primary"
                id="payment-method"
              >
                <option>{isAr ? "Bankak / ÃƒËœÃ‚ÂªÃƒËœÃ‚Â­Ãƒâ„¢Ã‹â€ Ãƒâ„¢Ã…Â Ãƒâ„¢Ã¢â‚¬Å¾ ÃƒËœÃ‚Â¨Ãƒâ„¢Ã¢â‚¬Â Ãƒâ„¢Ã†â€™Ãƒâ„¢Ã…Â " : "Bankak / Bank Transfer"}</option>
                <option>{isAr ? "ÃƒËœÃ‚ÂµÃƒËœÃ‚Â±Ãƒâ„¢Ã¯Â¿Â½ Ãƒâ„¢Ã¢â‚¬Â Ãƒâ„¢Ã¢â‚¬Å¡ÃƒËœÃ‚Â¯Ãƒâ„¢Ã…Â " : "Cash Disbursement"}</option>
                <option>{isAr ? "ÃƒËœÃ‚Â´Ãƒâ„¢Ã…Â Ãƒâ„¢Ã†â€™" : "Cheque"}</option>
              </select>
            </div>
            <div>
              <label className="block text-label-caps font-label-caps text-on-surface-variant mb-1" htmlFor="payment-reference">
                {isAr ? "ÃƒËœÃ‚Â±Ãƒâ„¢Ã¢â‚¬Å¡Ãƒâ„¢Ã¢â‚¬Â¦ ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã¢â‚¬Â¦ÃƒËœÃ‚Â±ÃƒËœÃ‚Â¬ÃƒËœÃ‚Â¹" : "REFERENCE #"}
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
              {isAr ? "ÃƒËœÃ‚Â¥Ãƒâ„¢Ã¢â‚¬Å¾ÃƒËœÃ‚ÂºÃƒËœÃ‚Â§ÃƒËœÃ‚Â¡" : "Cancel"}
            </button>
            <button
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-primary text-on-primary text-body-sm font-body-sm font-medium hover:bg-primary-container focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
              type="button"
              onClick={() => setShowPayDialog(false)}
            >
              <Printer className="size-4" />
              <span>{isAr ? "ÃƒËœÃ‚Â¯Ãƒâ„¢Ã¯Â¿Â½ÃƒËœÃ‚Â¹ & ÃƒËœÃ‚Â·ÃƒËœÃ‚Â¨ÃƒËœÃ‚Â§ÃƒËœÃ‚Â¹ÃƒËœÃ‚Â© ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã¢â‚¬Å¡ÃƒËœÃ‚Â³Ãƒâ„¢Ã…Â Ãƒâ„¢Ã¢â‚¬Â¦ÃƒËœÃ‚Â©" : "Pay & Print Payslip"}</span>
            </button>
          </div>
        </section>
      )}

      <ConfirmSalaryModal row={paying} onClose={() => setPaying(null)} onPaid={load} />
    </div>
  );
}