"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { financialApiFetch, ApiError } from "@/lib/api/client";

const MODULES = [
  "Scholarship Conditions",
  "Discount Conditions",
  "Salaries (Base & Allowances)",
  "Payment Methods & Currency",
  "Exam Eligibility Rule",
  "Receipt Design",
  "Payslip Design",
];

const ACCENT_COLORS = [
  { name: "Deep Teal", hex: "#0F766E" },
  { name: "Burgundy", hex: "#7F1D1D" },
  { name: "Oxford Navy", hex: "#1E3A8A" },
  { name: "Ledger Black", hex: "#000000" },
];

export default function SettingsPage() {
  const [activeModule, setActiveModule] = useState("Receipt Design");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  // real settings
  const [currency, setCurrency] = useState("");
  const [receiptPrefix, setReceiptPrefix] = useState("RCP-2025-");
  const [voucherPrefix, setVoucherPrefix] = useState("");
  const [graceDays, setGraceDays] = useState("");

  // preview-only (local)
  const [accent, setAccent] = useState("#0F766E");
  const [headerText, setHeaderText] = useState("AL-NOOR INTERNATIONAL ACADEMY — OFFICIAL FEE RECEIPT");
  const [footerText, setFooterText] = useState("This is an electronically verified institutional receipt. Fees once paid are subject to the 2024-2025 refund policy.");
  const [sigLeft, setSigLeft] = useState("Cashier / Bursar");
  const [sigRight, setSigRight] = useState("Parent / Guardian");
  const [layout, setLayout] = useState<"dual" | "single">("dual");
  const [stamp, setStamp] = useState(true);
  const [qr, setQr] = useState(true);

  const load = useCallback(async () => {
    try {
      const s = await financialApiFetch<{ currency?: string; receiptPrefix?: string; voucherPrefix?: string; graceDays?: number }>("/finance/settings");
      if (s?.currency) setCurrency(s.currency);
      if (s?.receiptPrefix) setReceiptPrefix(s.receiptPrefix);
      if (s?.voucherPrefix) setVoucherPrefix(s.voucherPrefix);
      if (s?.graceDays != null) setGraceDays(String(s.graceDays));
    } catch (e) {
      if (e instanceof ApiError) setNotice(e.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function save() {
    setSaving(true);
    setNotice("");
    try {
      await financialApiFetch("/finance/settings", {
        method: "PUT",
        body: JSON.stringify({
          currency: currency || undefined,
          receiptPrefix: receiptPrefix || undefined,
          voucherPrefix: voucherPrefix || undefined,
          graceDays: graceDays ? Number(graceDays) : undefined,
        }),
      });
      setNotice("Settings saved.");
    } catch (e) {
      if (e instanceof ApiError) setNotice(e.message);
    } finally {
      setSaving(false);
    }
  }

  function resetDefaults() {
    setReceiptPrefix("RCP-2025-");
    setVoucherPrefix("");
    setGraceDays("");
    setAccent("#0F766E");
    setHeaderText("AL-NOOR INTERNATIONAL ACADEMY — OFFICIAL FEE RECEIPT");
    setFooterText("This is an electronically verified institutional receipt. Fees once paid are subject to the 2024-2025 refund policy.");
    setSigLeft("Cashier / Bursar");
    setSigRight("Parent / Guardian");
    setLayout("dual");
    setStamp(true);
    setQr(true);
    setNotice("Reset to defaults (preview only; save to persist prefix).");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-border">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1">SYSTEM CONFIGURATION / DOCUMENT TEMPLATES</div>
          <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={resetDefaults}>Reset to Default</Button>
          <Button size="sm" onClick={save} disabled={saving}>
            Save Template
          </Button>
        </div>
      </div>
      {notice && <p className="text-[13px] text-muted-foreground" role="status">{notice}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* sub-nav */}
        <aside className="lg:col-span-3 bg-card border border-border rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b bg-muted">
            <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">CONFIGURATION MODULES</span>
          </div>
          <nav className="flex flex-col divide-y divide-border/60">
            {MODULES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setActiveModule(m);
                  if (m !== "Receipt Design") setNotice(`${m} is not available in this version.`);
                }}
                className={`text-left px-4 py-2.5 text-[13px] flex items-center justify-between transition-colors ${
                  activeModule === m
                    ? "font-bold text-primary bg-muted border-l-2 border-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <span>{m}</span>
                <span className="text-[16px]">›</span>
              </button>
            ))}
          </nav>
        </aside>

        {/* main */}
        <section className="lg:col-span-9 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* controls */}
          <div className="xl:col-span-5 bg-card border border-border rounded-lg">
            <div className="px-4 py-3 border-b flex items-center justify-between">
              <div>
                <h2 className="text-[16px] font-semibold text-foreground">Receipt Design</h2>
                <p className="text-[13px] text-muted-foreground">Configure official A4 fee receipt layout</p>
              </div>
              <span className="px-2 py-0.5 rounded border border-secondary bg-secondary-container/20 text-[11px] font-bold uppercase tracking-[0.05em] text-secondary">ACTIVE</span>
            </div>
            <div className="p-4 space-y-5">
              {/* accent color */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-foreground mb-2">ACCENT COLOR</label>
                <div className="grid grid-cols-2 gap-2">
                  {ACCENT_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setAccent(c.hex)}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded border text-left transition-colors ${
                        accent === c.hex ? "border-primary bg-muted" : "border-border bg-card hover:border-primary"
                      }`}
                    >
                      <span className="w-4 h-4 rounded-sm shrink-0" style={{ backgroundColor: c.hex }} />
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-foreground truncate">{c.name}</div>
                        <div className="font-mono text-[12px] text-muted-foreground">{c.hex}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* numbering prefix */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-foreground mb-1.5">NUMBERING PREFIX</label>
                <Input value={receiptPrefix} onChange={(e) => setReceiptPrefix(e.target.value)} className="font-mono" />
                <p className="text-[11px] text-muted-foreground mt-1">Persisted via finance settings (receiptPrefix).</p>
              </div>

              {/* voucher prefix */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-foreground mb-1.5">VOUCHER PREFIX</label>
                <Input value={voucherPrefix} onChange={(e) => setVoucherPrefix(e.target.value)} className="font-mono" />
              </div>

              {/* currency */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-foreground mb-1.5">CURRENCY</label>
                <Input value={currency} onChange={(e) => setCurrency(e.target.value)} className="font-mono" placeholder="SDG" />
              </div>

              {/* grace days */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-foreground mb-1.5">GRACE DAYS</label>
                <Input type="number" value={graceDays} onChange={(e) => setGraceDays(e.target.value)} />
              </div>

              {/* header text */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-foreground mb-1.5">HEADER TEXT</label>
                <Input value={headerText} onChange={(e) => setHeaderText(e.target.value)} />
              </div>

              {/* footer text */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-foreground mb-1.5">FOOTER TEXT</label>
                <Textarea value={footerText} onChange={(e) => setFooterText(e.target.value)} rows={2} />
              </div>

              {/* signature labels */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-foreground mb-1.5">LEFT SIGNATURE LABEL</label>
                  <Input value={sigLeft} onChange={(e) => setSigLeft(e.target.value)} />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-foreground mb-1.5">RIGHT SIGNATURE LABEL</label>
                  <Input value={sigRight} onChange={(e) => setSigRight(e.target.value)} />
                </div>
              </div>

              {/* copy layout */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-foreground mb-1.5">COPY LAYOUT</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLayout("dual")}
                    className={`px-3 py-2 rounded border text-[13px] font-semibold text-center transition-colors ${
                      layout === "dual" ? "border-primary bg-muted text-foreground" : "border-border bg-card text-muted-foreground hover:border-primary"
                    }`}
                  >
                    Parent + School Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayout("single")}
                    className={`px-3 py-2 rounded border text-[13px] font-semibold text-center transition-colors ${
                      layout === "single" ? "border-primary bg-muted text-foreground" : "border-border bg-card text-muted-foreground hover:border-primary"
                    }`}
                  >
                    Single Full A4
                  </button>
                </div>
              </div>

              {/* toggles */}
              <div className="space-y-3 pt-2 border-t border-border">
                <label className="flex items-center justify-between cursor-pointer">
                  <div>
                    <div className="text-[13px] font-medium text-foreground">Official Stamp Area</div>
                    <div className="text-[13px] text-muted-foreground">Include designated institutional seal box</div>
                  </div>
                  <input type="checkbox" checked={stamp} onChange={(e) => setStamp(e.target.checked)} className="h-4 w-4 rounded border-border text-primary" />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <div>
                    <div className="text-[13px] font-medium text-foreground">Verification QR Code</div>
                    <div className="text-[13px] text-muted-foreground">Embed ledger hash QR for audit trail</div>
                  </div>
                  <input type="checkbox" checked={qr} onChange={(e) => setQr(e.target.checked)} className="h-4 w-4 rounded border-border text-primary" />
                </label>
              </div>
            </div>
          </div>

          {/* A4 preview */}
          <div className="xl:col-span-7 bg-card border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b bg-muted flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-[16px]">📄</span>
                <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-foreground">LIVE A4 RECEIPT PREVIEW</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[12px] text-muted-foreground">210 × 297 mm</span>
                <Button size="sm" variant="outline" onClick={() => window.print()}>Test Print</Button>
              </div>
            </div>
            <div className="p-4 sm:p-6 bg-muted flex justify-center">
              <div className="w-full max-w-[560px] bg-card border border-border p-5 sm:p-6 space-y-5" style={{ "--receipt-accent": accent } as React.CSSProperties}>
                <div className="border border-border p-4 space-y-3">
                  <div className="h-1.5 w-full rounded" style={{ backgroundColor: accent }} />
                  <div className="flex items-start justify-between gap-3 pt-1">
                    <div>
                      <div className="text-[13px] font-bold tracking-tight" style={{ color: accent }}>{headerText}</div>
                      <div className="text-[13px] text-muted-foreground">Academic Year 2024–2025 • Financial Affairs Office</div>
                    </div>
                    <span className="px-2 py-0.5 rounded border border-border bg-muted text-[11px] font-bold uppercase tracking-[0.05em] text-foreground shrink-0">PARENT COPY</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 py-2 border-y border-border bg-muted/50 px-2">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">RECEIPT NO</div>
                      <div className="font-mono text-[12px] text-foreground font-semibold">{receiptPrefix}004812</div>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">DATE</div>
                      <div className="font-mono text-[12px] text-foreground">14 Feb 2025</div>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">STUDENT ID</div>
                      <div className="font-mono text-[12px] text-foreground">STU-8841</div>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">METHOD</div>
                      <div className="font-mono text-[12px] text-foreground">Bank Transfer</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[13px]">
                    <div><span className="text-muted-foreground">Student:</span> <span className="font-semibold text-foreground">Zayd Al-Mansoor (Grade 10-A)</span></div>
                    <div><span className="text-muted-foreground">Term:</span> <span className="font-semibold text-foreground">Term 2</span></div>
                  </div>
                  <table className="w-full border-collapse text-[13px]">
                    <thead>
                      <tr className="bg-muted border-y border-border">
                        <th className="text-left py-1.5 px-2 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">DESCRIPTION</th>
                        <th className="text-right py-1.5 px-2 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">AMOUNT</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      <tr>
                        <td className="py-1.5 px-2 text-foreground">Tuition Fee — Term 2</td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums text-foreground">1,850.00</td>
                      </tr>
                      <tr>
                        <td className="py-1.5 px-2 text-foreground">Science &amp; Lab Fee</td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums text-foreground">150.00</td>
                      </tr>
                      <tr>
                        <td className="py-1.5 px-2 text-secondary">Merit Scholarship (10%)</td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums text-secondary">-185.00</td>
                      </tr>
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-primary bg-muted">
                        <td className="py-1.5 px-2 font-semibold text-foreground">TOTAL PAID</td>
                        <td className="py-1.5 px-2 text-right font-mono font-bold tabular-nums" style={{ color: accent }}>$1,815.00</td>
                      </tr>
                    </tfoot>
                  </table>
                  <div className="pt-3 flex items-end justify-between gap-4">
                    <div className="flex gap-6 flex-1">
                      <div className="flex-1">
                        <div className="h-7 border-b border-border" />
                        <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mt-1">{sigLeft}</div>
                      </div>
                      <div className="flex-1">
                        <div className="h-7 border-b border-border" />
                        <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mt-1">{sigRight}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {stamp && (
                        <div className="w-14 h-14 border border-dashed rounded flex items-center justify-center text-center p-1" style={{ borderColor: accent, color: accent }}>
                          <span className="text-[9px] font-bold uppercase tracking-[0.05em] leading-tight">OFFICIAL STAMP</span>
                        </div>
                      )}
                      {qr && (
                        <div className="w-14 h-14 border border-border bg-muted rounded flex flex-col items-center justify-center">
                          <span className="text-[16px]">qr</span>
                          <span className="text-[9px] font-bold uppercase tracking-[0.05em] text-muted-foreground">VERIFY</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-border text-[13px] text-muted-foreground">{footerText}</div>
                </div>

                {layout === "dual" && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <span className="text-[16px]">✂</span>
                      <div className="flex-1 border-b border-dashed border-border" />
                      <span className="text-[11px] font-bold uppercase tracking-[0.05em]">TEAR HERE — SCHOOL ARCHIVE</span>
                      <div className="flex-1 border-b border-dashed border-border" />
                    </div>
                    <div className="border border-border p-4 space-y-2.5 bg-muted/30">
                      <div className="h-1 w-full rounded" style={{ backgroundColor: accent }} />
                      <div className="flex items-center justify-between">
                        <div className="text-[13px] font-bold" style={{ color: accent }}>SCHOOL ARCHIVE COPY</div>
                        <div className="font-mono text-[12px] text-foreground font-semibold">{receiptPrefix}004812</div>
                      </div>
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="text-foreground">Zayd Al-Mansoor (STU-8841) • Term 2</span>
                        <span className="font-mono font-bold tabular-nums text-foreground">$1,815.00</span>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-border text-[13px] text-muted-foreground">
                        <span>Posted to General Ledger #4010</span>
                        <span>{sigLeft}: ____________</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      <p className="text-[12px] text-muted-foreground">
        Note: only currency, receiptPrefix, voucherPrefix and graceDays are persisted by the backend
        (GET/PUT /finance/settings). Accent color, header/footer text, signature labels, layout, stamp and QR
        are preview-only in this version.
      </p>
    </div>
  );
}
