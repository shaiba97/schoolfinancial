"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, useCallback, useMemo } from "react";
import { useCurrency } from "@/components/portal/currency-provider";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/locale-provider";
import { Download, Plus, Search, Eye, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RecordPaymentDialog } from "@/components/finance/record-payment-dialog";

interface StudentAccount {
  id: string;
  name: string;
  grade: string;
  creditBalance: number;
  totalPaid: number;
}

function statusOf(s: StudentAccount): "Paid" | "Partial" | "No payments" {
  if (s.totalPaid > 0 && s.creditBalance === 0) return "Paid";
  if (s.totalPaid > 0) return "Partial";
  return "No payments";
}

function StudentsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { money } = useCurrency();
  const { t } = useI18n();
  const [students, setStudents] = useState<StudentAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState(() => searchParams.get("search") ?? "");
  const [payStudent, setPayStudent] = useState<{ id: string; name: string; label: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await financialApiFetch<StudentAccount[]>("/finance/student-profiles");
      setStudents(Array.isArray(data) ? data : []);
      setError("");
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
      else setError("Unable to load student accounts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const q = searchParams.get("search");
    if (q !== null) setSearch(q);
  }, [searchParams]);

  const grades = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (s.grade) set.add(s.grade);
    });
    return Array.from(set).sort();
  }, [students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      const st = statusOf(s);
      if (gradeFilter !== "all" && s.grade !== gradeFilter) return false;
      if (statusFilter !== "all" && st !== statusFilter) return false;
      if (q && !`${s.id} ${s.name} ${s.grade}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [students, gradeFilter, statusFilter, search]);

  const kpis = useMemo(() => {
    const totalCollected = students.reduce((a, s) => a + (s.totalPaid || 0), 0);
    const totalCredit = students.reduce((a, s) => a + (s.creditBalance || 0), 0);
    const withPayments = students.filter((s) => s.totalPaid > 0).length;
    return {
      totalStudents: students.length,
      totalCollected,
      totalCredit,
      withPayments,
    };
  }, [students]);

  function resetFilters() {
    setGradeFilter("all");
    setStatusFilter("all");
    setSearch("");
  }

  function exportCsv() {
    const header = ["Student ID", "Name", "Grade/Class", "Total Paid", "Credit Balance", "Status"];
    const rows = filtered.map((s) => [s.id, s.name, s.grade, String(s.totalPaid), String(s.creditBalance), statusOf(s)]);
    const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "students-accounts.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24 w-full rounded-lg" />)}
        </div>
        <Skeleton className="h-72 w-full rounded-lg" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive space-y-3">
        <p>{error}</p>
        <Button variant="outline" size="sm" onClick={() => void load()}>{t("common.retry")}</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t("students.title")}</h1>
          <p className="text-[13px] text-muted-foreground mt-1">
            Student account ledger with real payment totals and credit balances.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <Download className="size-4" />
            Export Ledger
          </Button>
          <Button size="sm" onClick={() => router.push("/payments") }>
            <Plus className="size-4" />
            Record Payment
          </Button>
        </div>
      </div>

      {/* KPI strip */}
      <section aria-label="Account Summary" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">TOTAL STUDENTS</div>
          <div className="text-2xl font-semibold text-foreground mt-1 tabular-nums">{kpis.totalStudents}</div>
          <div className="text-[13px] text-muted-foreground mt-1">Active student accounts</div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">COLLECTED TO DATE</div>
          <div className="text-2xl font-semibold text-success mt-1 tabular-nums font-mono">{money(kpis.totalCollected)}</div>
          <div className="text-[13px] text-muted-foreground mt-1">From recorded payments</div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">TOTAL CREDIT BALANCE</div>
          <div className="text-2xl font-semibold text-foreground mt-1 tabular-nums font-mono">{money(kpis.totalCredit)}</div>
          <div className="text-[13px] text-muted-foreground mt-1">Credit on student accounts</div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">STUDENTS WITH PAYMENTS</div>
          <div className="text-2xl font-semibold text-foreground mt-1 tabular-nums">{kpis.withPayments}</div>
          <div className="text-[13px] text-muted-foreground mt-1">At least one completed payment</div>
        </div>
      </section>

      {/* Filters */}
      <section className="bg-card border border-border rounded-lg p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1" htmlFor="filter-grade">GRADE</label>
            <select
              id="filter-grade"
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              className="w-full h-9 px-2.5 text-[13px] bg-background border border-input rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="all">All Grades</option>
              {grades.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1" htmlFor="filter-status">PAYMENT STATUS</label>
            <select
              id="filter-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full h-9 px-2.5 text-[13px] bg-background border border-input rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="all">All Statuses</option>
              <option value="Paid">Paid (has payments, no credit)</option>
              <option value="Partial">Partial (has payments & credit)</option>
              <option value="No payments">No payments</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1" htmlFor="filter-search">FAST SEARCH</label>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
              <Input
                id="filter-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ID or Student Name..."
                className="pl-8"
              />
            </div>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          Note: installment schedule, exam eligibility, and discount category are not provided by the current profiles endpoint; open a student to see full ledger details.
        </p>
      </section>

      {/* Table */}
      <section className="bg-card border border-border rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="text-[13px] font-semibold text-foreground">
            Showing <span className="font-mono tabular-nums">{filtered.length}</span> student accounts
          </div>
          <button type="button" onClick={resetFilters} className="text-[13px] text-muted-foreground hover:text-primary underline">
            Reset filters
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-muted border-b border-border">
                <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground whitespace-nowrap">STUDENT</th>
                <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground whitespace-nowrap">STUDENT ID</th>
                <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground whitespace-nowrap">GRADE / CLASS</th>
                <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right whitespace-nowrap">TOTAL PAID</th>
                <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right whitespace-nowrap">CREDIT BALANCE</th>
                <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground whitespace-nowrap">STATUS</th>
                <th className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground text-right whitespace-nowrap">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[13px] text-muted-foreground">
                    {t("students.none")}
                  </td>
                </tr>
              ) : (
                filtered.map((s) => {
                  const st = statusOf(s);
                  const initials = s.name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
                  return (
                    <tr key={s.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded bg-muted border border-border flex items-center justify-center text-[11px] font-bold text-muted-foreground shrink-0">
                            {initials || "?"}
                          </div>
                          <Link href={`/students/${s.id}`} className="font-medium text-[13px] text-foreground hover:underline underline-offset-4">
                            {s.name}
                          </Link>
                        </div>
                      </td>
                      <td className="px-3 py-2 font-mono tabular-nums text-[13px] text-muted-foreground whitespace-nowrap">
                        {s.id.slice(0, 8).toUpperCase()}
                      </td>
                      <td className="px-3 py-2 text-[13px] text-muted-foreground whitespace-nowrap">
                        {s.grade || "—"}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[13px] text-success whitespace-nowrap">
                        {money(s.totalPaid)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[13px] whitespace-nowrap">
                        {s.creditBalance > 0 ? (
                          <span className="text-info font-medium">{money(s.creditBalance)}</span>
                        ) : (
                          <span className="text-muted-foreground">{money(0)}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-bold uppercase tracking-[0.04em] ${
                            st === "Paid"
                              ? "border-success/40 text-success bg-success/5"
                              : st === "Partial"
                              ? "border-border text-foreground bg-muted"
                              : "border-outline-variant text-muted-foreground bg-muted/50"
                          }`}
                        >
                          {st}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Link
                            href={`/students/${s.id}`}
                            className="p-1.5 rounded text-muted-foreground hover:text-primary hover:bg-muted inline-flex"
                            title="View Ledger"
                          >
                            <Eye className="size-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setPayStudent({ id: s.id, name: s.name, label: `${s.name} (${s.grade || "—"})` })}
                            className="p-1.5 rounded text-muted-foreground hover:text-primary hover:bg-muted inline-flex"
                            title="Record Payment"
                          >
                            <CreditCard className="size-4" />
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

      {/* Record payment dialog, opened from row action */}
      <RecordPaymentDialog
        open={!!payStudent}
        onClose={() => setPayStudent(null)}
        presetStudent={payStudent}
        onCreated={async () => {
          setPayStudent(null);
          await load();
        }}
      />
    </div>
  );
}

export default function StudentsPage() {
  return (
    <Suspense fallback={<div className="space-y-4"><div className="h-10 w-64 rounded bg-muted animate-pulse" /></div>}>
      <StudentsPageContent />
    </Suspense>
  );
}
