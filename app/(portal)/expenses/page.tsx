"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCurrency } from "@/components/portal/currency-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectTrigger, SelectValue, SelectContent, SelectGroup, SelectItem,
} from "@/components/ui/select";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import type { Expense, ExpenseCategoryKey } from "@/lib/api/types";
import { CreateExpenseModal, EXPENSE_CATEGORY_LABEL, categoryKeyForName } from "@/components/finance/create-expense-modal";
import { formatDate } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/locale-provider";
import { Pencil, Plus, Trash2 } from "lucide-react";

const CATEGORY_KEYS = Object.keys(EXPENSE_CATEGORY_LABEL) as ExpenseCategoryKey[];

// Design's fixed category set for the budget cards.
const DESIGN_CATEGORIES = ["Salaries", "Utilities", "Maintenance", "Supplies", "Transport"] as const;

function ExpenseStatusBadge({ status }: { status: Expense["status"] }) {
  const { t } = useI18n();
  if (status === "pending") return <Badge variant="warning">{t("expenses.statusPending")}</Badge>;
  if (status === "rejected") return <Badge variant="destructive">{t("expenses.statusRejected")}</Badge>;
  if (status === "paid") return <Badge>{t("expenses.statusPaid")}</Badge>;
  return <Badge>{t("expenses.statusApproved")}</Badge>;
}

export default function ExpensesPage() {
  return (
    <Suspense fallback={<div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>}>
      <ExpensesContent />
    </Suspense>
  );
}

function ExpensesContent() {
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const paramTab = searchParams.get("tab") === "approvals" ? "approvals" : "all";
  const [tab, setTab] = useState(paramTab);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setTab(searchParams.get("tab") === "approvals" ? "approvals" : "all");
  }, [searchParams]);

  function changeTab(v: string) {
    if (!v) return;
    setTab(v);
    router.replace(`/expenses?tab=${v}`);
  }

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

  const pendingCount = useMemo(() => expenses.filter((e) => e.status === "pending").length, [expenses]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Expenses</h1>
          <p className="text-[13px] text-muted-foreground mt-1">
            Institutional operating expenditures, budget variance, and vendor disbursements in SDG.
          </p>
        </div>
      </div>
      {error && <p className="text-destructive text-sm" role="alert">{error}</p>}
      <Tabs value={tab} onValueChange={(v) => { if (v) changeTab(v); }} className="space-y-4">
        <TabsList>
          <TabsTrigger value="all">{t("expenses.tabAll")}</TabsTrigger>
          <TabsTrigger value="approvals">
            {t("expenses.tabApprovals")}{pendingCount > 0 ? t("expenses.approvalCount", { count: String(pendingCount) }) : ""}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="all">
          {loading
            ? <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
            : <AllExpensesTab expenses={expenses} onChanged={load} />}
        </TabsContent>
        <TabsContent value="approvals">
          {loading
            ? <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
            : <ApprovalQueueTab expenses={expenses} onChanged={load} />}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function AllExpensesTab({ expenses, onChanged }: { expenses: Expense[]; onChanged: () => Promise<void> }) {
  const { money } = useCurrency();
  const { t, locale } = useI18n();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("All");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [actionError, setActionError] = useState("");

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (category !== "ALL" && categoryKeyForName(e.categoryName) !== category) return false;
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

  async function confirmDelete() {
    if (!deleting) return;
    setActionError("");
    try {
      await financialApiFetch(`/finance/expenses/${deleting.id}`, { method: "DELETE" });
      setDeleting(null);
      await onChanged();
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : t("expenses.deleteError"));
    }
  }

  const filteredTotal = useMemo(() => filtered.reduce((a, e) => a + (e.amount || 0), 0), [filtered]);

  return (
    <div className="space-y-6">
      {/* Category totals & budget vs actual */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>Category Totals &amp; Budget vs Actual</CardTitle>
          <div className="flex items-center gap-4 text-[13px] text-muted-foreground">
            <span>Total Actual: <strong className="font-mono tabular-nums text-foreground">{money(totalActual)}</strong></span>
            <span>Total Budget: <strong className="font-mono tabular-nums text-foreground">—</strong></span>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
            {DESIGN_CATEGORIES.map((cat) => {
              const actual = categoryTotals[cat] ?? 0;
              const pct = totalActual > 0 ? Math.round((actual / totalActual) * 100) : 0;
              return (
                <div key={cat} className="p-3 rounded-lg border border-border bg-card flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">{cat}</span>
                    <span className="font-mono tabular-nums text-[13px] text-foreground">{pct}%</span>
                  </div>
                  <div className="font-mono tabular-nums text-[13px] font-semibold text-foreground">{money(actual)}</div>
                  <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                    <div className="h-full bg-primary rounded-full" style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                  <div className="flex justify-between text-[12px] text-muted-foreground tabular-nums">
                    <span>Budget: —</span>
                    <span className="text-secondary font-medium">On Track</span>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-muted-foreground mt-3">Budget tracking is not available per category in the current data; showing actuals only.</p>
        </CardContent>
      </Card>

      {/* Filter bar */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1">Search</label>
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("expenses.searchPlaceholder")}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1">Category</label>
              <Select value={category} onValueChange={(v) => { if (v) setCategory(v); }}>
                <SelectTrigger>
                  <SelectValue placeholder={t("expenses.allCategories")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="ALL">{t("expenses.allCategories")}</SelectItem>
                    {CATEGORY_KEYS.map((c) => (
                      <SelectItem key={c} value={c}>{EXPENSE_CATEGORY_LABEL[c]}</SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1">Status</label>
              <Select value={statusFilter} onValueChange={(v) => { if (v) setStatusFilter(v); }}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="All">All Statuses</SelectItem>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="approved">Approved</SelectItem>
                    <SelectItem value="paid">Paid</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="w-full" onClick={() => { setSearch(""); setCategory("ALL"); setStatusFilter("All"); }}>
                Reset Filters
              </Button>
            </div>
            <div className="flex justify-end">
              <Button size="sm" onClick={() => { setEditing(null); setModalOpen(true); }}>
                <Plus className="size-4 mr-1" />{t("expenses.recordButton")}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Add button row (design header action) */}
      <div className="flex justify-end -mt-2">
        <Button size="sm" onClick={() => { setEditing(null); setModalOpen(true); }}>
          <Plus className="size-4 mr-1" />+ Add Expense
        </Button>
      </div>

      {/* Expenses table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{t("expenses.tabAll")}</CardTitle>
          <span className="text-[13px] text-muted-foreground">Showing {filtered.length} of {expenses.length} records</span>
        </CardHeader>
        <CardContent>
          {actionError && <p className="text-destructive text-sm mb-3" role="alert">{actionError}</p>}
          {filtered.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-sm text-muted-foreground">
                {expenses.length === 0 ? t("expenses.none") : t("expenses.noneMatching")}
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Vendor</TableHead>
                  <TableHead className="text-right">Amount (SDG)</TableHead>
                  <TableHead>Payment Method</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-center">Attachment</TableHead>
                  <TableHead>Recorded By</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((exp) => (
                  <TableRow key={exp.id}>
                    <TableCell className="whitespace-nowrap font-mono tabular-nums text-[13px] text-muted-foreground">{formatDate(exp.incurredAt, locale)}</TableCell>
                    <TableCell className="font-medium text-foreground">{exp.title || "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{exp.categoryName}</TableCell>
                    <TableCell className="text-muted-foreground">{exp.vendor || "—"}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums text-foreground">{money(exp.amount, exp.currencyCode)}</TableCell>
                    <TableCell className="text-muted-foreground">—</TableCell>
                    <TableCell><ExpenseStatusBadge status={exp.status} /></TableCell>
                    <TableCell className="text-center text-muted-foreground">—</TableCell>
                    <TableCell className="text-muted-foreground">—</TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <button type="button" className="p-1 text-muted-foreground hover:text-primary" onClick={() => { setEditing(exp); setModalOpen(true); }} title="Edit">
                        <Pencil className="size-4" />
                      </button>
                      <button type="button" className="p-1 text-muted-foreground hover:text-error" onClick={() => setDeleting(exp)} title="Delete">
                        <Trash2 className="size-4" />
                      </button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <tfoot>
                <tr className="bg-muted border-t-2 border-border font-semibold">
                  <td colSpan={4} className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.05em] text-foreground">Totals (Filtered)</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-foreground">{money(filteredTotal)}</td>
                  <td colSpan={5} />
                </tr>
              </tfoot>
            </Table>
          )}
        </CardContent>
      </Card>

      <CreateExpenseModal open={modalOpen} onOpenChange={setModalOpen} onSaved={onChanged} initial={editing} />

      <Dialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Confirm Deletion</DialogTitle></DialogHeader>
          <p className="text-[13px] text-muted-foreground">Are you sure you want to remove this expense record? This action cannot be undone.</p>
          {actionError && <p className="text-destructive text-sm" role="alert">{actionError}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ApprovalQueueTab({ expenses, onChanged }: { expenses: Expense[]; onChanged: () => Promise<void> }) {
  const { money } = useCurrency();
  const { t, locale } = useI18n();
  const [working, setWorking] = useState(false);
  const [rejecting, setRejecting] = useState<Expense | null>(null);
  const [reason, setReason] = useState("");
  const [actionError, setActionError] = useState("");

  const pending = useMemo(() => expenses.filter((e) => e.status === "pending"), [expenses]);

  async function approve(id: string) {
    setWorking(true);
    setActionError("");
    try {
      await financialApiFetch(`/finance/expenses/${id}/approve`, { method: "POST" });
      await onChanged();
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : t("expenses.approveError"));
    } finally {
      setWorking(false);
    }
  }

  async function confirmReject() {
    if (!rejecting || reason.trim() === "") return;
    setWorking(true);
    setActionError("");
    try {
      await financialApiFetch(`/finance/expenses/${rejecting.id}/reject`, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      setRejecting(null);
      setReason("");
      await onChanged();
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : t("expenses.rejectError"));
    } finally {
      setWorking(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>{t("expenses.tabApprovals")}</CardTitle>
      </CardHeader>
      <CardContent>
        {actionError && <p className="text-destructive text-sm mb-3" role="alert">{actionError}</p>}
        {pending.length === 0 ? (
          <div className="text-center py-12"><p className="text-sm text-muted-foreground">{t("expenses.nonePending")}</p></div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("expenses.colTitleReason")}</TableHead>
                <TableHead>{t("expenses.colCategory")}</TableHead>
                <TableHead>{t("expenses.colPayee")}</TableHead>
                <TableHead>{t("expenses.colDate")}</TableHead>
                <TableHead>{t("expenses.colAmount")}</TableHead>
                <TableHead className="text-right">{t("expenses.colActions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pending.map((exp) => (
                <TableRow key={exp.id}>
                  <TableCell className="font-medium max-w-xs truncate">{exp.title || "—"}</TableCell>
                  <TableCell><Badge variant="outline">{exp.categoryName}</Badge></TableCell>
                  <TableCell className="text-muted-foreground max-w-xs truncate">{exp.vendor || "—"}</TableCell>
                  <TableCell>{formatDate(exp.incurredAt, locale)}</TableCell>
                  <TableCell className="tabular-nums">{money(exp.amount, exp.currencyCode)}</TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="outline" onClick={() => approve(exp.id)} disabled={working}>{t("expenses.approve")}</Button>
                    <Button size="sm" variant="destructive" className="ml-2" onClick={() => { setRejecting(exp); setReason(""); }} disabled={working}>{t("expenses.reject")}</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={!!rejecting} onOpenChange={(open) => { if (!open) { setRejecting(null); setReason(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{rejecting ? t("expenses.rejectTitle", { title: rejecting.title }) : t("expenses.reject")}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="reject-reason">{t("expenses.reasonRequired")}</Label>
            <Textarea
              id="reject-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("expenses.reasonPlaceholder")}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setRejecting(null); setReason(""); }}>{t("common.cancel")}</Button>
            <Button variant="destructive" onClick={confirmReject} disabled={working || reason.trim() === ""}>
              {working ? t("expenses.rejecting") : t("expenses.rejectExpense")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
