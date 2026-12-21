"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCurrency } from "@/components/portal/currency-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectGroup, SelectItem } from "@/components/ui/select";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import type { Expense, ExpenseCategoryKey } from "@/lib/api/types";
import { CreateExpenseModal, EXPENSE_CATEGORY_LABEL, categoryKeyForName } from "@/components/finance/create-expense-modal";
import { formatDate } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/locale-provider";
import { TrendingDown, Plus, Pencil, Trash2, X, Paperclip, AlertTriangle, Search, Filter } from "lucide-react";

const DESIGN_CATEGORIES = ["Salaries", "Utilities", "Maintenance", "Supplies", "Transport"] as const;

const STATUS_LABEL: Record<Expense["status"], string> = {
  pending: "Draft",
  approved: "Approved",
  paid: "Paid",
  rejected: "Rejected",
};

const STATUS_STYLE: Record<Expense["status"], string> = {
  pending: "border-outline-variant bg-surface-container text-on-surface-variant",
  approved: "border-primary bg-surface-container-low text-primary",
  paid: "border-secondary bg-secondary-container/20 text-secondary",
  rejected: "border-error bg-error-container/40 text-error",
};

export default function ExpensesPage() {
  return (
    <Suspense fallback={<div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>}>
      <ExpensesContent />
    </Suspense>
  );
}

function ExpensesContent() {
  const { t } = useI18n();
  const { money } = useCurrency();
  const { locale } = useI18n();
  const isAr = locale === "ar";
  const dir = isAr ? "rtl" : "ltr";

  const router = useRouter();
  const searchParams = useSearchParams();

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [method, setMethod] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [dateRange, setDateRange] = useState("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [actionError, setActionError] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await financialApiFetch<Expense[]>("/finance/expenses");
      setExpenses(Array.isArray(data) ? data : []);
      setError("");
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (category !== "All" && categoryKeyForName(e.categoryName) !== category && e.categoryName !== category) return false;
      if (statusFilter !== "All" && e.status !== statusFilter.toLowerCase()) return false;
      if (!term) return true;
      return (
        e.title.toLowerCase().includes(term) ||
        e.vendor.toLowerCase().includes(term) ||
        e.categoryName.toLowerCase().includes(term)
      );
    });
  }, [expenses, search, category, statusFilter]);

  const totalActual = useMemo(() => expenses.reduce((a, e) => a + (e.amount || 0), 0), [expenses]);

  const categoryTotals = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of expenses) {
      const key = e.categoryName;
      map[key] = (map[key] || 0) + (e.amount || 0);
    }
    return map;
  }, [expenses]);

  const filteredTotal = useMemo(() => filtered.reduce((a, e) => a + (e.amount || 0), 0), [filtered]);

  async function confirmDelete() {
    if (!deleting) return;
    setActionError("");
    try {
      await financialApiFetch(`/finance/expenses/${deleting.id}`, { method: "DELETE" });
      setDeleting(null);
      await load();
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : t("expenses.deleteError"));
    }
  }

  function resetFilters() {
    setDateRange("all");
    setCategory("All");
    setMethod("All");
    setStatusFilter("All");
    setSearch("");
  }

  if (loading) {
    return <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>;
  }

  return (
    <div dir={dir} className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-headline-md font-headline-md text-on-surface">
            {isAr ? "المصروفات" : "Expenses"}
          </h1>
          <p className="text-body-sm font-body-sm text-on-surface-variant mt-0.5">
            {isAr ? "المصروفات التشغيلية المؤسسية، تباين الميزانية، ودفعات الموردين بالجنيه السوداني." : "Institutional operating expenditures, budget variance, and vendor disbursements in SDG."}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-on-primary font-body-sm text-body-sm font-semibold hover:bg-primary-container focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-colors"
            onClick={() => { setEditing(null); setModalOpen(true); }}
            type="button"
          >
            <Plus className="size-[18px]" />
            <span>+ Add Expense</span>
          </button>
        </div>
      </div>

      {error && <p className="text-error text-sm" role="alert">{error}</p>}

      {/* Category Totals & Budget vs Actual */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-lg">
        <div className="px-4 py-3 border-b border-outline-variant flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-title-sm font-title-sm text-on-surface">Category Totals &amp; Budget vs Actual</span>
            <span className="text-label-caps font-label-caps text-on-surface-variant bg-surface-container-low px-2 py-0.5 rounded border border-outline-variant">FY 2024-2025</span>
          </div>
          <div className="flex items-center gap-4 text-body-sm font-body-sm">
            <span className="text-on-surface-variant">Total Actual: <strong className="font-data-mono text-data-mono text-on-surface tabular-nums">{money(totalActual)}</strong></span>
            <span className="text-on-surface-variant">Total Budget: <strong className="font-data-mono text-data-mono text-on-surface tabular-nums">—</strong></span>
          </div>
        </div>
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
          {DESIGN_CATEGORIES.map((cat) => {
            const actual = categoryTotals[cat] ?? 0;
            const pct = totalActual > 0 ? Math.round((actual / totalActual) * 100) : 0;
            return (
              <div key={cat} className="p-3 rounded-lg border border-outline-variant bg-surface-container-lowest flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-label-caps font-label-caps text-on-surface-variant uppercase">{cat}</span>
                  <span className="font-data-mono text-data-mono text-on-surface tabular-nums">{pct}%</span>
                </div>
                <div className="font-data-mono text-data-mono text-on-surface font-semibold tabular-nums">{money(actual)}</div>
                <div className="w-full h-2 bg-surface-container rounded-full overflow-hidden">
                  <div className="h-full bg-primary rounded-full" style={{ width: `${Math.min(100, pct)}%` }} />
                </div>
                <div className="flex justify-between text-body-sm font-body-sm text-on-surface-variant tabular-nums">
                  <span>Budget: —</span>
                  <span className="text-secondary font-medium">On Track</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Filter Bar */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-label-caps font-label-caps text-on-surface-variant uppercase mb-1" htmlFor="filterDate">
              {isAr ? "نطاق التاريخ" : "Date Range"}
            </label>
            <select
              className="w-full px-3 py-1.5 text-body-sm font-body-sm bg-surface-container-lowest border border-outline-variant rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary focus:ring-offset-1"
              id="filterDate"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
            >
              <option value="all">{isAr ? "كل التواريخ" : "All Dates (Q1 2025)"}</option>
              <option value="2025-02">{isAr ? "فبراير 2025" : "February 2025"}</option>
              <option value="2025-01">{isAr ? "يناير 2025" : "January 2025"}</option>
            </select>
          </div>
          <div>
            <label className="block text-label-caps font-label-caps text-on-surface-variant uppercase mb-1" htmlFor="filterCategory">
              {isAr ? "الفئة" : "Category"}
            </label>
            <select
              className="w-full px-3 py-1.5 text-body-sm font-body-sm bg-surface-container-lowest border border-outline-variant rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary focus:ring-offset-1"
              id="filterCategory"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="All">{isAr ? "كل الفئات" : "All Categories"}</option>
              {DESIGN_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-label-caps font-label-caps text-on-surface-variant uppercase mb-1" htmlFor="filterMethod">
              {isAr ? "طريقة الدفع" : "Payment Method"}
            </label>
            <select
              className="w-full px-3 py-1.5 text-body-sm font-body-sm bg-surface-container-lowest border border-outline-variant rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary focus:ring-offset-1"
              id="filterMethod"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            >
              <option value="All">{isAr ? "كل الطرق" : "All Methods"}</option>
              <option value="Bank Transfer">{isAr ? "تحويل بنكي" : "Bank Transfer"}</option>
              <option value="Cash">{isAr ? "نقدًا" : "Cash"}</option>
              <option value="Check">{isAr ? "شيك" : "Check"}</option>
            </select>
          </div>
          <div>
            <label className="block text-label-caps font-label-caps text-on-surface-variant uppercase mb-1" htmlFor="filterStatus">
              {isAr ? "الحالة" : "Status"}
            </label>
            <select
              className="w-full px-3 py-1.5 text-body-sm font-body-sm bg-surface-container-lowest border border-outline-variant rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary focus:ring-offset-1"
              id="filterStatus"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="All">{isAr ? "كل الحالات" : "All Statuses"}</option>
              <option value="Draft">{isAr ? "مسودة" : "Draft"}</option>
              <option value="Approved">{isAr ? "معتمد" : "Approved"}</option>
              <option value="Paid">{isAr ? "مدفوع" : "Paid"}</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              className="w-full px-3 py-1.5 rounded-lg border border-primary bg-surface-container-lowest text-on-surface font-body-sm text-body-sm font-medium hover:bg-surface-container-low focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 transition-colors"
              onClick={resetFilters}
              type="button"
            >
              {isAr ? "إعادة تعيين الفلاتر" : "Reset Filters"}
            </button>
          </div>
        </div>
      </section>

      {/* Expenses Table */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden">
        <div className="overflow-x-auto max-h-[460px]">
          <table className="w-full border-collapse text-left" id="expensesTable">
            <thead className="sticky top-0 z-10 bg-surface-container border-b border-outline-variant">
              <tr>
                <th className="px-3 py-2.5 text-label-caps font-label-caps text-on-surface-variant uppercase whitespace-nowrap">{isAr ? "التاريخ" : "Date"}</th>
                <th className="px-3 py-2.5 text-label-caps font-label-caps text-on-surface-variant uppercase whitespace-nowrap">{isAr ? "العنوان" : "Title"}</th>
                <th className="px-3 py-2.5 text-label-caps font-label-caps text-on-surface-variant uppercase whitespace-nowrap">{isAr ? "الفئة" : "Category"}</th>
                <th className="px-3 py-2.5 text-label-caps font-label-caps text-on-surface-variant uppercase whitespace-nowrap">{isAr ? "المورد" : "Vendor"}</th>
                <th className="px-3 py-2.5 text-label-caps font-label-caps text-on-surface-variant uppercase whitespace-nowrap text-right">{isAr ? "المبلغ (SDG)" : "Amount (SDG)"}</th>
                <th className="px-3 py-2.5 text-label-caps font-label-caps text-on-surface-variant uppercase whitespace-nowrap">{isAr ? "طريقة الدفع" : "Payment Method"}</th>
                <th className="px-3 py-2.5 text-label-caps font-label-caps text-on-surface-variant uppercase whitespace-nowrap">{isAr ? "الحالة" : "Status"}</th>
                <th className="px-3 py-2.5 text-label-caps font-label-caps text-on-surface-variant uppercase whitespace-nowrap text-center">{isAr ? "المرفق" : "Attachment"}</th>
                <th className="px-3 py-2.5 text-label-caps font-label-caps text-on-surface-variant uppercase whitespace-nowrap">{isAr ? "سجّله" : "Recorded By"}</th>
                <th className="px-3 py-2.5 text-label-caps font-label-caps text-on-surface-variant uppercase whitespace-nowrap text-right">{isAr ? "الإجراءات" : "Actions"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-body-sm font-body-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-6 text-center text-on-surface-variant">
                    {expenses.length === 0 ? t("expenses.none") : t("expenses.noneMatching")}
                  </td>
                </tr>
              ) : (
                filtered.map((exp) => (
                  <tr key={exp.id} className="hover:bg-surface-container-low transition-colors">
                    <td className="px-3 py-2 whitespace-nowrap font-data-mono text-data-mono text-on-surface-variant tabular-nums">
                      {formatDate(exp.incurredAt, locale)}
                    </td>
                    <td className="px-3 py-2 font-medium text-on-surface">{exp.title || "—"}</td>
                    <td className="px-3 py-2 text-on-surface-variant">{exp.categoryName}</td>
                    <td className="px-3 py-2 text-on-surface-variant">{exp.vendor || "—"}</td>
                    <td className="px-3 py-2 text-right font-data-mono text-data-mono text-on-surface tabular-nums">
                      {money(exp.amount, exp.currencyCode)}
                    </td>
                    <td className="px-3 py-2 text-on-surface-variant">—</td>
                    <td className="px-3 py-2">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded border text-label-caps font-label-caps ${STATUS_STYLE[exp.status]}`}>
                        {STATUS_LABEL[exp.status]}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-center">
                      <button className="text-on-surface hover:text-primary focus:outline-none" title={isAr ? "عرض الإيصال" : "View Receipt"} type="button">
                        <Paperclip className="size-[18px]" />
                      </button>
                    </td>
                    <td className="px-3 py-2 text-on-surface-variant">—</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <button
                        className="p-1 text-on-surface-variant hover:text-primary"
                        onClick={() => { setEditing(exp); setModalOpen(true); }}
                        title={isAr ? "تعديل" : "Edit"}
                        type="button"
                      >
                        <Pencil className="size-[18px]" />
                      </button>
                      <button
                        className="p-1 text-on-surface-variant hover:text-error"
                        onClick={() => setDeleting(exp)}
                        title={isAr ? "حذف" : "Delete"}
                        type="button"
                      >
                        <Trash2 className="size-[18px]" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot className="bg-surface-container-low border-t-2 border-outline-variant text-body-sm font-body-sm font-semibold">
              <tr>
                <td className="px-3 py-2.5 text-on-surface uppercase text-label-caps font-label-caps" colSpan={4}>
                  {isAr ? "الإجمالي (المفلتر)" : "Totals (Filtered)"}
                </td>
                <td className="px-3 py-2.5 text-right font-data-mono text-data-mono text-on-surface tabular-nums">
                  {money(filteredTotal)}
                </td>
                <td className="px-3 py-2.5" colSpan={5}></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <CreateExpenseModal open={modalOpen} onOpenChange={setModalOpen} onSaved={load} initial={editing} />

      {/* Delete Confirmation Modal */}
      <Dialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="size-5 text-error" />
              {isAr ? "تأكيد الحذف" : "Confirm Deletion"}
            </DialogTitle>
          </DialogHeader>
          <p className="text-body-sm font-body-sm text-on-surface-variant">
            {isAr ? "هل أنت متأكد من إزالة سجل المصروف هذا؟ لا يمكن التراجع عن هذا الإجراء." : "Are you sure you want to remove this expense record? This action cannot be undone."}
          </p>
          {actionError && <p className="text-error text-sm" role="alert">{actionError}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>{isAr ? "إلغاء" : "Cancel"}</Button>
            <Button variant="destructive" onClick={confirmDelete}>{isAr ? "حذف" : "Delete"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
