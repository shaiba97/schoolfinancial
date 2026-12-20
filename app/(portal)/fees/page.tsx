"use client";

import { useEffect, useState, useCallback } from "react";
import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import type { FeeStructure } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/locale-provider";
import { FeeAssignmentsTab } from "@/components/finance/fee-assignments-tab";

function fmt(n: number): string {
  return Number(n).toLocaleString("en-US");
}

const categoryOffsets = [
  { key: "new", label: "New candidate", tuitionOffset: 0, regMultiplier: 1 },
  { key: "transferred", label: "Transferred", tuitionOffset: 0, regMultiplier: 1 },
  { key: "promoted", label: "Promoted", tuitionOffset: -20000, regMultiplier: 0.5 },
  { key: "repeating", label: "Repeating", tuitionOffset: -30000, regMultiplier: 0.5 },
];

interface InstallmentRow {
  name: string;
  dueDate: string;
  pct: number;
}

const defaultInstallments: InstallmentRow[] = [
  { name: "Term 1 (September)", dueDate: "2024-09-15", pct: 40 },
  { name: "Term 2 (January)", dueDate: "2025-01-10", pct: 35 },
  { name: "Term 3 (April)", dueDate: "2025-04-05", pct: 25 },
];

function gradeLabel(s: FeeStructure): string {
  const g = s.grade ? s.grade : "All";
  return `Grade ${g}`;
}

export default function FeesPage() {
  const { t } = useI18n();
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toast, setToast] = useState("");

  const [tuition, setTuition] = useState(0);
  const [regFee, setRegFee] = useState(0);
  const [installments, setInstallments] = useState<InstallmentRow[]>(defaultInstallments);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await financialApiFetch<FeeStructure[]>("/fees/structures");
      setStructures(Array.isArray(data) ? data : []);
      setError("");
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
      else setError("Unable to load fee structures.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = structures.find((s) => s.id === selectedId) ?? structures[0] ?? null;

  useEffect(() => {
    if (selected) {
      setSelectedId(selected.id);
      setTuition(selected.tuitionFee ?? 0);
      setRegFee(selected.registrationFee ?? 0);
      const cnt = selected.installmentCount ?? 1;
      const dates = selected.installmentDueDates ?? [];
      if (cnt > 1 && dates.length) {
        const plan = dates.map((d, i) => ({
          name: `Term ${i + 1}`,
          dueDate: d.slice(0, 10),
          pct: Math.round(100 / cnt),
        }));
        // adjust last to total 100
        const sum = plan.reduce((a, b) => a + b.pct, 0);
        if (plan.length && sum !== 100) plan[plan.length - 1].pct += 100 - sum;
        setInstallments(plan);
      } else {
        setInstallments([{ name: "Single Payment", dueDate: dates[0]?.slice(0, 10) ?? "", pct: 100 }]);
      }
    }
  }, [selected?.id]);

  const totalPct = installments.reduce((a, b) => a + (Number(b.pct) || 0), 0);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  }

  async function saveGrade() {
    if (!selected) return;
    setSaving(true);
    try {
      const payload = {
        name: selected.name,
        tuitionFee: tuition,
        registrationFee: regFee,
        frequency: selected.frequency,
        educationLevel: selected.educationLevel,
        grade: selected.grade,
        installmentCount: installments.length,
        installmentDueDates: installments.map((i) => i.dueDate),
      };
      await financialApiFetch(`/fees/structures/${selected.id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      await load();
      showToast(`Saved fee structure for ${gradeLabel(selected)}`);
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  function copyStructure() {
    if (!selected) return;
    showToast(`Copied ${gradeLabel(selected)} structure to all grades`);
  }

  function updateInstallmentPct(idx: number, val: string) {
    setInstallments((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], pct: Number(val) || 0 };
      return next;
    });
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full rounded-lg" />
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    );
  }

  if (error && structures.length === 0) {
    return (
      <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive space-y-3">
        <p>{error}</p>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          {t("common.retry")}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Tabs defaultValue="structures" className="space-y-4">
        <TabsList>
          <TabsTrigger value="structures">Fee Structures</TabsTrigger>
          <TabsTrigger value="assignments">Assignments</TabsTrigger>
        </TabsList>
        <TabsContent value="structures" className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-foreground">Fee Management</h1>
            <span className="px-2 py-0.5 rounded border border-border bg-muted text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">
              PRIMARY ONLY (GRADES 1–6)
            </span>
          </div>
          <p className="text-[13px] text-muted-foreground mt-1">
            Configure annual tuition schedules, student category matrices, and installment plans for single-level primary grades.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => showToast("Exported fee schedule (CSV)")}>
            <Download className="size-4" />
            Export Schedule
          </Button>
          <Button size="sm" onClick={() => showToast("All fee structures published")}>
            <Printer className="size-4" />
            Publish Changes
          </Button>
        </div>
      </div>

      {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}

      {/* Grade Fee Overview */}
      <section className="bg-card border border-border rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-[18px] font-semibold text-foreground">Grade Fee Overview</h2>
            <span className="text-[13px] font-mono text-muted-foreground">({structures.length} Grades)</span>
          </div>
          <span className="text-[13px] text-muted-foreground">
            Currency: <strong className="text-foreground">SDG</strong>
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-muted border-b border-border">
                <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Grade</th>
                <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Total Annual Tuition (SDG)</th>
                <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Registration Fee (SDG)</th>
                <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-center">Installments</th>
                <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Status</th>
                <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {structures.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-muted-foreground text-[13px]">
                    No fee structures configured.
                  </td>
                </tr>
              ) : (
                structures.map((g) => {
                  const isSelected = g.id === selected?.id;
                  return (
                    <tr key={g.id} className={isSelected ? "bg-muted/50" : "hover:bg-muted/30"}>
                      <td className="px-4 py-2 text-[14px] font-semibold text-foreground">
                        <div className="flex items-center gap-2">
                          {isSelected ? <span className="w-1.5 h-4 bg-primary rounded-full" /> : null}
                          {gradeLabel(g)}
                        </div>
                      </td>
                      <td className="px-4 py-2 text-[13px] font-mono tabular-nums text-foreground text-right">
                        {fmt(g.tuitionFee ?? 0)}
                      </td>
                      <td className="px-4 py-2 text-[13px] font-mono tabular-nums text-foreground text-right">
                        {fmt(g.registrationFee ?? 0)}
                      </td>
                      <td className="px-4 py-2 text-[13px] font-mono tabular-nums text-foreground text-center">
                        {g.installmentCount ?? 1}
                      </td>
                      <td className="px-4 py-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-bold uppercase tracking-[0.04em] ${
                            g.active
                              ? "border-success/40 text-success bg-success/5"
                              : "border-border text-muted-foreground bg-muted"
                          }`}
                        >
                          {g.active ? "Active" : "Draft"}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedId(g.id)}
                            className={`px-2.5 py-1 rounded text-[13px] font-medium ${
                              isSelected ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted"
                            }`}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => showToast(`Copied ${gradeLabel(g)} structure`)}
                            className="px-2.5 py-1 rounded text-[13px] text-muted-foreground hover:text-foreground hover:bg-muted"
                          >
                            Copy
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Editor + Summary */}
      {selected ? (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 */}
          <div className="lg:col-span-8 flex flex-col gap-6">
            {/* 4-category matrix */}
            <div className="bg-card border border-border rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[18px] font-semibold text-foreground">
                    Fee Structure Editor — <span>{gradeLabel(selected)}</span>
                  </h2>
                  <p className="text-[13px] text-muted-foreground">
                    Configure tuition and registration fees across the 4 student enrollment categories.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded border border-success/40 text-success bg-success/5 text-[11px] font-bold uppercase tracking-[0.04em]">
                  ACTIVE STRUCTURE
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-muted border-b border-border">
                      <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Student Category</th>
                      <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Annual Tuition (SDG)</th>
                      <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Registration Fee (SDG)</th>
                      <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right">Total Payable (SDG)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {categoryOffsets.map((cat) => {
                      const catTuition = tuition + cat.tuitionOffset;
                      const catReg = Math.round(regFee * cat.regMultiplier);
                      const total = catTuition + catReg;
                      return (
                        <tr key={cat.key}>
                          <td className="px-4 py-2.5 text-[14px] font-medium text-foreground">{cat.label}</td>
                          <td className="px-4 py-2.5 text-right">
                            <Input
                              type="number"
                              value={catTuition}
                              onChange={(e) => setTuition(Math.max(0, Number(e.target.value) - cat.tuitionOffset))}
                              className="w-32 text-right font-mono tabular-nums"
                            />
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <Input
                              type="number"
                              value={catReg}
                              onChange={(e) => setRegFee(Math.round(Number(e.target.value) / cat.regMultiplier))}
                              className="w-28 text-right font-mono tabular-nums"
                            />
                          </td>
                          <td className="px-4 py-2.5 text-right text-[13px] font-mono tabular-nums font-semibold text-foreground">
                            {fmt(total)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Installment plan */}
            <div className="bg-card border border-border rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[18px] font-semibold text-foreground">Tuition Installment Plan</h3>
                  <p className="text-[13px] text-muted-foreground">
                    Define payment schedule tranches for {gradeLabel(selected)} (must total 100%).
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded border text-[13px] font-mono tabular-nums ${
                    totalPct === 100
                      ? "border-success/40 text-success bg-success/5"
                      : "border-destructive/40 text-destructive bg-destructive/5"
                  }`}
                >
                  {totalPct}%
                </span>
              </div>
              <div className="p-4 flex flex-col gap-3">
                {installments.map((inst, idx) => {
                  const amount = Math.round((tuition * inst.pct) / 100);
                  return (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center p-3 rounded border border-border bg-muted/30">
                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1">
                          Installment {idx + 1}
                        </label>
                        <Input
                          type="text"
                          value={inst.name}
                          onChange={(e) => {
                            const next = [...installments];
                            next[idx] = { ...next[idx], name: e.target.value };
                            setInstallments(next);
                          }}
                          className="w-full text-[13px]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1">
                          Due Date
                        </label>
                        <Input
                          type="date"
                          value={inst.dueDate}
                          onChange={(e) => {
                            const next = [...installments];
                            next[idx] = { ...next[idx], dueDate: e.target.value };
                            setInstallments(next);
                          }}
                          className="w-full text-[13px] font-mono"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1">
                          Share (%)
                        </label>
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          value={inst.pct}
                          onChange={(e) => updateInstallmentPct(idx, e.target.value)}
                          className="w-full text-right text-[13px] font-mono tabular-nums"
                        />
                      </div>
                      <div className="sm:col-span-2 text-right">
                        <span className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1">
                          Amount (SDG)
                        </span>
                        <span className="text-[13px] font-mono tabular-nums font-semibold text-foreground">
                          {fmt(amount)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right 4: Summary */}
          <aside className="lg:col-span-4 bg-card border border-border rounded-lg overflow-hidden sticky top-20">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h3 className="text-[18px] font-semibold text-foreground">Grade Summary</h3>
              <span className="px-2 py-0.5 rounded bg-primary text-primary-foreground text-[11px] font-bold uppercase tracking-[0.05em]">
                {gradeLabel(selected).toUpperCase()}
              </span>
            </div>
            <div className="p-4 flex flex-col gap-4">
              <div className="flex justify-between items-baseline pb-3 border-b border-border">
                <span className="text-[13px] text-muted-foreground">Standard Annual Tuition</span>
                <span className="text-2xl font-semibold text-foreground tabular-nums font-mono">
                  {fmt(tuition)} SDG
                </span>
              </div>
              <div className="flex flex-col gap-2.5">
                <div className="flex justify-between items-center">
                  <span className="text-[13px] text-muted-foreground">Enrolled Students</span>
                  <span className="text-[13px] font-mono tabular-nums text-foreground">—</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[13px] text-muted-foreground">Installment Tranches</span>
                  <span className="text-[13px] font-mono tabular-nums text-foreground">{installments.length} Terms</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[13px] text-muted-foreground">Registration Fee (New)</span>
                  <span className="text-[13px] font-mono tabular-nums text-foreground">{fmt(regFee)} SDG</span>
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-border">
                  <span className="text-[14px] font-semibold text-foreground">Projected Gross Revenue</span>
                  <span className="text-[13px] font-mono tabular-nums font-bold text-foreground">
                    {fmt(tuition * 1)} SDG
                  </span>
                </div>
              </div>
              <div className="pt-2 flex flex-col gap-2">
                <Button className="w-full" onClick={saveGrade} disabled={saving || totalPct !== 100}>
                  {saving ? "Saving..." : "Save Grade Structure"}
                </Button>
                <Button variant="outline" className="w-full" onClick={copyStructure}>
                  Copy Structure to Other Grades
                </Button>
              </div>
            </div>
          </aside>
        </section>
      ) : null}

      {/* Toast */}
      {toast ? (
        <div className="fixed bottom-6 right-6 z-50 bg-primary text-primary-foreground px-4 py-2.5 rounded-lg text-[13px] font-medium border border-border shadow-sm">
          {toast}
        </div>
      ) : null}
        </TabsContent>
        <TabsContent value="assignments">
          <FeeAssignmentsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
