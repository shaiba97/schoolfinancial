"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useCurrency } from "@/components/portal/currency-provider";
import { useI18n } from "@/lib/i18n/locale-provider";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import { formatDateTime } from "@/lib/utils";
import type { LedgerPayment, StudentLedger } from "@/lib/api/types";

const METHOD_KEYS: Record<string, Parameters<ReturnType<typeof useI18n>["t"]>[0]> = {
  cash: "ledger.methodCash",
  bankak: "ledger.methodBankak",
  fawry: "ledger.methodFawry",
  okash: "ledger.methodOkash",
  al_mashriq: "ledger.methodAlMashriq",
  CASH: "ledger.methodCash",
  BANKAK: "ledger.methodBankak",
  FAWRY: "ledger.methodFawry",
  OKASH: "ledger.methodOkash",
  AL_MASHRIQ: "ledger.methodAlMashriq",
};

function ReceiptHalf({ copyLabel, receiptNo, payment, ledger }: { copyLabel: string; receiptNo: string; payment: LedgerPayment; ledger: StudentLedger | null }) {
  const { money } = useCurrency();
  const { t, locale } = useI18n();
  const methodLabel = METHOD_KEYS[payment.method] ? t(METHOD_KEYS[payment.method]) : payment.method;
  const studentName = ledger?.profile?.name ?? "—";
  const studentId = ledger?.profile?.id ?? "—";
  const grade = ledger?.profile?.grade != null ? `Grade ${ledger.profile.grade}` : "—";
  const balance = ledger?.totals?.balance;
  const currency = payment.currencyCode || ledger?.totals?.currency;
  return (
    <section className="receipt-half border border-outline-variant/60 p-4 flex flex-col justify-between relative">
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.035] select-none">
        <div className="text-center">
          <p className="text-[48px] font-bold text-primary leading-none">أكاديمية النور الدولية</p>
          <p className="text-[20px] tracking-widest uppercase text-primary mt-1">AL-NOOR INTERNATIONAL ACADEMY</p>
        </div>
      </div>
      <header className="flex items-start justify-between border-b-2 border-primary pb-2.5 relative z-10">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 border border-outline-variant/50 p-0.5 rounded bg-card flex items-center justify-center text-[10px] font-bold text-primary">LOGO</div>
          <div>
            <h1 className="text-[14px] font-bold text-foreground tracking-tight leading-tight">Al-Noor International Academy</h1>
            <p className="text-[16px] font-bold text-primary leading-snug" dir="rtl">أكاديمية النور الدولية</p>
            <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground mt-0.5">OFFICIAL STUDENT PAYMENT RECEIPT</p>
          </div>
        </div>
        <div className="text-right flex flex-col items-end">
          <span className="inline-block px-2 py-0.5 border border-primary text-primary text-[10px] font-bold uppercase tracking-[0.05em] rounded mb-1">{copyLabel}</span>
          <div className="font-mono text-[12px] tabular-nums text-foreground">
            <span className="text-muted-foreground">Receipt #:</span> <span className="font-bold">{receiptNo}</span>
          </div>
          <div className="font-mono text-[12px] tabular-nums text-muted-foreground">
            <span>Date:</span> <span className="text-foreground font-medium">{payment.at ? formatDateTime(payment.at, locale) : "—"}</span>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-12 gap-x-4 gap-y-1.5 py-2 border-b border-border/60 relative z-10 text-[12px]">
        <div className="col-span-5">
          <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground block">Student Name</span>
          <span className="font-semibold text-foreground">{studentName}</span>
        </div>
        <div className="col-span-3">
          <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground block">Student ID</span>
          <span className="font-mono text-[12px] tabular-nums text-foreground">{studentId}</span>
        </div>
        <div className="col-span-4">
          <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground block">Grade / Class</span>
          <span className="font-medium text-foreground">{grade}</span>
        </div>
        <div className="col-span-5">
          <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground block">Payer / Guardian</span>
          <span className="font-medium text-foreground">—</span>
        </div>
        <div className="col-span-3">
          <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground block">Installment Applied</span>
          <span className="font-medium text-foreground">{payment.target || "—"}</span>
        </div>
        <div className="col-span-4">
          <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground block">Discount / Scholarship</span>
          <span className="font-medium text-secondary">—</span>
        </div>
      </div>

      <div className="py-1.5 relative z-10">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-muted border-y border-border">
              <th className="py-1 px-2 text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Fee Item Description</th>
              <th className="py-1 px-2 text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Gross</th>
              <th className="py-1 px-2 text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Discount</th>
              <th className="py-1 px-2 text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Net Paid</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50 text-[12px]">
            <tr>
              <td className="py-1 px-2 font-medium text-foreground">{payment.target || "Payment"}</td>
              <td className="py-1 px-2 font-mono tabular-nums text-right text-muted-foreground">—</td>
              <td className="py-1 px-2 font-mono tabular-nums text-right text-secondary">—</td>
              <td className="py-1 px-2 font-mono tabular-nums text-right font-semibold text-foreground">{money(payment.amount, payment.currencyCode)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-12 gap-3 bg-muted/70 border border-border/70 p-2.5 rounded relative z-10">
        <div className="col-span-7 flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground block">Amount in Words</span>
            <p className="text-[13px] font-semibold text-foreground italic">—</p>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-1.5 pt-1.5 border-t border-border/50 text-[11px]">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground block">Payment Method &amp; Ref</span>
              <span className="font-medium text-foreground">{methodLabel}{payment.ref ? ` • ${payment.ref}` : ""}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground block">Remaining Balance &amp; Due</span>
              <span className="font-mono tabular-nums font-semibold text-amber-700">{balance != null ? money(balance, currency) : "—"} (—)</span>
            </div>
          </div>
        </div>
        <div className="col-span-5 border-l border-border pl-3 flex flex-col justify-center items-end">
          <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-primary">TOTAL AMOUNT PAID</span>
          <p className="text-[24px] font-bold font-mono tabular-nums text-foreground leading-tight">{money(payment.amount, payment.currencyCode)}</p>
          <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground mt-1">Cashier: <span className="text-foreground">—</span></span>
        </div>
      </div>

      <div className="flex items-end justify-between pt-2 relative z-10">
        <div className="flex items-center gap-2">
          <div className="w-12 h-12 border border-border p-1 bg-card flex items-center justify-center text-[8px] text-muted-foreground">QR</div>
          <div className="text-[9px] text-muted-foreground leading-tight">
            <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-foreground">VERIFY RECEIPT</p>
            <p>Scan QR to validate</p>
            <p className="font-mono">ID: {String(payment.id).slice(0, 8).toUpperCase()}</p>
          </div>
        </div>
        <div className="w-16 h-16 rounded-full border border-dashed border-primary flex items-center justify-center text-center p-1">
          <span className="text-[8px] font-bold uppercase tracking-[0.05em] text-primary leading-tight">Official<br/>School<br/>Stamp</span>
        </div>
        <div className="flex gap-6">
          <div className="text-center">
            <div className="w-28 border-b border-border h-6" />
            <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground mt-1">Cashier Signature</p>
          </div>
          <div className="text-center">
            <div className="w-28 border-b border-border h-6" />
            <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground mt-1">Payer Signature</p>
          </div>
        </div>
      </div>

      <footer className="border-t border-border/60 pt-1.5 mt-1 flex items-center justify-between text-[9px] text-muted-foreground relative z-10">
        <span>Al-Noor International Academy • Plot 42, Riyadh District, Khartoum, Sudan</span>
        <span>Tel: +249 183 000 000 • finance@alnoor.edu.sd</span>
      </footer>
    </section>
  );
}

function PrintReceiptContent() {
  const params = useSearchParams();
  const studentId = params.get("studentId") || "";
  const paymentId = params.get("paymentId") || "";
  const [ledger, setLedger] = React.useState<StudentLedger | null>(null);
  const [payment, setPayment] = React.useState<LedgerPayment | null>(null);
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    if (!studentId) { setError("Missing studentId"); setLoading(false); return; }
    financialApiFetch<StudentLedger>(`/finance/students/${studentId}/ledger`)
      .then((l) => {
        setLedger(l);
        const found = (l.payments || []).find((p: LedgerPayment) => p.id === paymentId);
        setPayment(found || (l.payments || [])[0] || null);
        setLoading(false);
      })
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : "Failed to load");
        setLoading(false);
      });
  }, [studentId, paymentId]);

  React.useEffect(() => {
    if (!loading && payment) {
      const timer = setTimeout(() => window.print(), 500);
      return () => clearTimeout(timer);
    }
  }, [loading, payment]);

  if (loading) return <div className="p-8 text-center text-muted-foreground">Loading receipt…</div>;
  if (error) return <div className="p-8 text-center text-destructive">{error}</div>;
  if (!payment) return <div className="p-8 text-center text-muted-foreground">No payment found.</div>;

  const receiptNo = payment.ref || `REC-${String(payment.id).slice(0, 8).toUpperCase()}`;

  return (
    <>
      <style>{`
        @page { size: A4 portrait; margin: 0; }
        body { background: #f9f9f9; margin: 0; padding: 0; }
        .a4-sheet { width: 210mm; min-height: 297mm; background: #fff; margin: 0 auto; }
        .receipt-half { height: 141mm; position: relative; }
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
            <p className="text-[13px] font-semibold text-foreground">A4 Printable Payment Receipt</p>
            <p className="text-[11px] text-muted-foreground">Parent Copy + School Copy • 210mm × 297mm</p>
          </div>
        </div>
        <button onClick={() => window.print()} className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded text-[13px] font-medium hover:opacity-90">
          Print A4 Receipt
        </button>
      </div>
      <main className="a4-sheet border border-border flex flex-col justify-between p-[10mm]">
        <ReceiptHalf copyLabel="PARENT COPY" receiptNo={receiptNo} payment={payment} ledger={ledger} />
        <div className="relative flex items-center justify-center my-1">
          <div className="w-full border-t-2 border-dashed border-border" />
          <div className="absolute bg-card px-2 flex items-center gap-1 text-muted-foreground">
            <span className="text-[14px]">✂</span>
            <span className="text-[9px] font-bold tracking-widest">CUT HERE</span>
          </div>
        </div>
        <ReceiptHalf copyLabel="SCHOOL COPY (ARCHIVE)" receiptNo={receiptNo} payment={payment} ledger={ledger} />
      </main>
    </>
  );
}

import React from "react";

export default function PrintReceiptPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-muted-foreground">Loading…</div>}>
      <PrintReceiptContent />
    </Suspense>
  );
}
