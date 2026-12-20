"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useCurrency } from "@/components/portal/currency-provider";
import { useI18n } from "@/lib/i18n/locale-provider";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import { formatDateTime } from "@/lib/utils";
import type { PayrollRegisterRow } from "@/lib/api/types";

function PayslipContent() {
  const { money } = useCurrency();
  const { t, locale } = useI18n();
  const params = useSearchParams();
  const userId = params.get("userId") || "";
  const [row, setRow] = React.useState<PayrollRegisterRow | null>(null);
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    if (!userId) { setError("Missing userId"); setLoading(false); return; }
    financialApiFetch<PayrollRegisterRow[]>("/finance/payroll/register")
      .then((rows) => {
        const found = (Array.isArray(rows) ? rows : []).find((r) => r.userId === userId);
        setRow(found || null);
        setLoading(false);
      })
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : "Failed to load");
        setLoading(false);
      });
  }, [userId]);

  React.useEffect(() => {
    if (!loading && row) {
      const timer = setTimeout(() => window.print(), 500);
      return () => clearTimeout(timer);
    }
  }, [loading, row]);

  if (loading) return <div className="p-8 text-center text-muted-foreground">Loading payslip…</div>;
  if (error) return <div className="p-8 text-center text-destructive">{error}</div>;
  if (!row) return <div className="p-8 text-center text-muted-foreground">No payslip found.</div>;

  const docId = `PS-${row.cycleLabel || "2025"}-${String(row.userId).slice(0, 6).toUpperCase()}`;
  const issued = row.lastPaidAt ? formatDateTime(row.lastPaidAt, locale) : "—";

  return (
    <>
      <style>{`
        @page { size: A4; margin: 0; }
        body { background: #f9f9f9; margin: 0; padding: 0; }
        .a4-sheet { width: 210mm; min-height: 297mm; background: #fff; margin: 0 auto; }
        @media print {
          body { background: #fff !important; }
          .no-print { display: none !important; }
          .a4-sheet { box-shadow: none !important; border: none !important; margin: 0 !important; }
        }
      `}</style>
      <div className="no-print w-full max-w-[210mm] mb-4 mx-auto flex items-center justify-between bg-card border border-border px-4 py-2.5 rounded">
        <div className="flex items-center gap-3">
          <span className="text-[18px]">📄</span>
          <div>
            <p className="text-[13px] font-semibold text-foreground">Staff Salary Payslip</p>
            <p className="text-[11px] text-muted-foreground">A4 Printable Document • {row.cycleLabel || "—"}</p>
          </div>
        </div>
        <button onClick={() => window.print()} className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded text-[13px] font-medium hover:opacity-90">
          Print Payslip (A4)
        </button>
      </div>
      <main className="a4-sheet relative max-w-[210mm] min-h-[297mm] mx-auto bg-card border border-border p-10 flex flex-col justify-between overflow-hidden">
        <div className="pointer-events-none absolute inset-3 border border-border" />
        <div className="pointer-events-none absolute inset-4 border border-secondary/30" />
        <div className="relative z-10 flex flex-col gap-6">
          <header className="border-b-2 border-secondary pb-5 flex items-start justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 border border-border bg-muted flex items-center justify-center p-1.5 rounded text-[10px] font-bold text-primary">LOGO</div>
              <div>
                <h1 className="text-[20px] font-bold text-foreground tracking-tight">Al-Noor International Academy</h1>
                <p className="text-[14px] font-bold text-secondary mt-0.5" dir="rtl">أكاديمية النور الدولية</p>
                <p className="text-[12px] text-muted-foreground mt-1">Financial Affairs &amp; Payroll Directorate • Multi-Tenant Portal</p>
              </div>
            </div>
            <div className="text-right flex flex-col items-end">
              <span className="inline-block border border-secondary bg-secondary/10 text-secondary px-3 py-1 rounded text-[10px] font-bold uppercase tracking-[0.05em]">OFFICIAL SALARY PAYSLIP</span>
              <p className="font-mono text-[12px] text-muted-foreground mt-2">DOC-ID: {docId}</p>
              <p className="text-[12px] text-muted-foreground">Issued: {issued}</p>
            </div>
          </header>

          <section className="border border-border bg-muted/60 rounded p-4">
            <div className="border-b border-border pb-2 mb-3 flex items-center justify-between">
              <h2 className="text-[10px] font-bold uppercase tracking-[0.05em] text-foreground">Employee &amp; Pay Period Details</h2>
              <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-secondary">Pay Period: {row.cycleLabel || "—"}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-3 gap-x-6">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Employee Name</p>
                <p className="text-[14px] font-semibold text-foreground mt-0.5">{row.name}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Staff ID</p>
                <p className="font-mono text-[12px] text-foreground mt-0.5">{row.staffNumber}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Position</p>
                <p className="text-[14px] text-foreground mt-0.5">{row.positionTitle || row.roleLabel}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Department / Role</p>
                <p className="text-[14px] text-foreground mt-0.5">{row.roleLabel}</p>
              </div>
            </div>
          </section>

          <section className="grid grid-cols-2 gap-6">
            <div className="border border-border rounded overflow-hidden flex flex-col justify-between bg-card">
              <div>
                <div className="bg-muted border-b border-border px-4 py-2.5 flex items-center justify-between">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.05em] text-foreground">Earnings</h3>
                  <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Amount (SDG)</span>
                </div>
                <table className="w-full">
                  <tbody className="divide-y divide-border/60">
                    <tr>
                      <td className="px-4 py-2.5 text-[13px] text-foreground">Base Salary</td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-right text-foreground">{money(row.baseSalary, row.currencyCode)}</td>
                    </tr>
                    <tr className="bg-muted/40">
                      <td className="px-4 py-2.5 text-[13px] text-muted-foreground">Allowances / Bonuses</td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-right text-muted-foreground">— (not tracked)</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="bg-muted border-t border-border px-4 py-3 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-foreground">Total Earnings</span>
                <span className="font-mono font-bold text-secondary tabular-nums">{money(row.baseSalary, row.currencyCode)}</span>
              </div>
            </div>
            <div className="border border-border rounded overflow-hidden flex flex-col justify-between bg-card">
              <div>
                <div className="bg-muted border-b border-border px-4 py-2.5 flex items-center justify-between">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.05em] text-foreground">Deductions</h3>
                  <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Amount (SDG)</span>
                </div>
                <table className="w-full">
                  <tbody className="divide-y divide-border/60">
                    <tr>
                      <td className="px-4 py-2.5 text-[13px] text-foreground">Total Deductions (absence/late/tax)</td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-right text-foreground">{money(row.deductionAmount, row.currencyCode)}</td>
                    </tr>
                    {row.absentDays > 0 && (
                      <tr className="bg-muted/40">
                        <td className="px-4 py-2.5 text-[13px] text-muted-foreground">Absent Days: {row.absentDays}</td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-right text-muted-foreground">—</td>
                      </tr>
                    )}
                    {row.lateDays > 0 && (
                      <tr>
                        <td className="px-4 py-2.5 text-[13px] text-muted-foreground">Late Days: {row.lateDays}</td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-right text-muted-foreground">—</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="bg-muted border-t border-border px-4 py-3 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-foreground">Total Deductions</span>
                <span className="font-mono font-bold text-destructive tabular-nums">{money(row.deductionAmount, row.currencyCode)}</span>
              </div>
            </div>
          </section>

          <section className="border-2 border-secondary bg-secondary/5 rounded p-5 flex items-center justify-between gap-6">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-secondary">Net Pay Disbursed (In Words)</p>
              <p className="text-[14px] font-semibold text-foreground mt-1">—</p>
            </div>
            <div className="text-right shrink-0 border-l border-secondary/30 pl-6">
              <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-secondary">Net Pay ({row.currencyCode})</p>
              <p className="text-[24px] font-bold font-mono tabular-nums text-foreground mt-0.5">{money(row.netPay, row.currencyCode)}</p>
            </div>
          </section>

          <section className="border border-border rounded p-4 grid grid-cols-3 gap-6 bg-card">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Payment Method</p>
              <p className="text-[13px] font-medium text-foreground mt-0.5">{row.status === "paid" ? "Paid" : "Pending"}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Transaction Reference #</p>
              <p className="font-mono text-[12px] text-foreground mt-0.5">{row.status === "paid" ? (row.lastPaidAt || "—") : "—"}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Disbursement Status</p>
              <span className="inline-flex items-center gap-1.5 border border-secondary bg-secondary/10 text-secondary px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-[0.05em] mt-0.5">
                {row.status === "paid" ? "Settled & Cleared" : "Pending"}
              </span>
            </div>
          </section>
        </div>

        <div className="relative z-10 mt-8 pt-6 border-t border-border flex flex-col gap-6">
          <div className="grid grid-cols-3 items-end gap-6">
            <div className="flex items-center gap-3">
              <div className="w-20 h-20 border border-border p-1 bg-card shrink-0 flex items-center justify-center text-[8px] text-muted-foreground">QR</div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-foreground">Digital Verification</p>
                <p className="text-[12px] text-muted-foreground mt-0.5">Scan to verify authenticity via Financial Affairs Portal.</p>
              </div>
            </div>
            <div className="flex flex-col items-center justify-center">
              <div className="w-24 h-24 rounded-full border-2 border-dashed border-secondary/50 flex flex-col items-center justify-center text-center p-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-secondary/70">Official</span>
                <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-secondary/70">Finance</span>
                <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-secondary/70">Stamp</span>
              </div>
            </div>
            <div className="flex flex-col gap-5">
              <div>
                <div className="border-b border-border h-6" />
                <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground mt-1">Chief Accountant Signature</p>
              </div>
              <div>
                <div className="border-b border-border h-6" />
                <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground mt-1">Employee Acknowledgment</p>
              </div>
            </div>
          </div>
          <footer className="border-t border-border pt-3 flex items-center justify-between text-muted-foreground">
            <p className="text-[12px]">This is a computer-generated official salary payslip from Al-Noor International Academy.</p>
            <p className="font-mono text-[12px]">Page 1 of 1</p>
          </footer>
        </div>
      </main>
    </>
  );
}

import React from "react";

export default function PrintPayslipPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-muted-foreground">Loading…</div>}>
      <PayslipContent />
    </Suspense>
  );
}
