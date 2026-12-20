"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCurrency } from "@/components/portal/currency-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
import { Search, Plus, Pencil, RotateCcw, Trash2, Download } from "lucide-react";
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
  const { t } = useI18n();
  const [rows, setRows] = useState<PayrollRegisterRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [paying, setPaying] = useState<PayrollRegisterRow | null>(null);
  const [notice, setNotice] = useState("");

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
    <div className="space-y-6">
      {/* Header action bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div />
        <div className="flex flex-wrap items-center gap-2">
          <select className="px-3 py-2 text-[13px] font-medium bg-card border border-border rounded text-foreground focus:outline-none focus:border-primary" defaultValue={cycle || "current"}>
            <option value="current">{cycle ? cycle : "Current Cycle"}</option>
          </select>
          <Button size="sm" onClick={() => setNotice("Generate Run is not available in this version.")}>
            Generate Run
          </Button>
          <Button size="sm" variant="outline" onClick={() => setNotice("Approve All is not available in this version.")}>
            Approve All
          </Button>
          <Button size="sm" variant="outline" onClick={exportCsv}>
            <Download className="size-4 mr-1" /> Export Payroll Excel
          </Button>
        </div>
      </div>
      {notice && <p className="text-[13px] text-muted-foreground" role="status">{notice}</p>}

      {/* KPI strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-card border border-border rounded p-4">
          <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">TOTAL STAFF</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono tabular-nums text-foreground">{totalStaff}</span>
            <span className="text-[13px] text-muted-foreground">Active</span>
          </div>
        </div>
        <div className="bg-card border border-border rounded p-4">
          <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">GROSS PAYROLL (SDG)</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono tabular-nums text-foreground">{money(gross)}</span>
          </div>
        </div>
        <div className="bg-card border border-border rounded p-4">
          <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">TOTAL DEDUCTIONS</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono tabular-nums text-destructive">-{money(deductions)}</span>
          </div>
        </div>
        <div className="bg-card border border-border rounded p-4">
          <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">NET PAYABLE</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono tabular-nums text-foreground">{money(netPayable)}</span>
            <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">SDG</span>
          </div>
        </div>
        <div className="bg-card border border-border rounded p-4">
          <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">RUN STATUS</div>
          <div className="mt-2 flex items-center gap-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded border border-primary bg-muted text-[11px] font-bold uppercase tracking-[0.05em] text-primary">Approved</span>
            <span className="text-[13px] text-muted-foreground">{paidCount} / {totalStaff} Paid</span>
          </div>
        </div>
      </section>

      {/* Filter bar */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-52">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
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

      {/* Payroll register table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{cycle ? `${cycle} Payroll Register` : "Payroll Register"}</CardTitle>
          <span className="text-[13px] text-muted-foreground">(Loaded from School Staff)</span>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff Name &amp; Position</TableHead>
                <TableHead className="text-right">Base Salary</TableHead>
                <TableHead className="text-right">Allowances</TableHead>
                <TableHead className="text-right">Bonuses</TableHead>
                <TableHead className="text-right">Deductions</TableHead>
                <TableHead className="text-right">Net Pay (SDG)</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((r) => (
                <TableRow key={r.userId}>
                  <TableCell>
                    <div className="text-[13px] font-medium text-foreground">{r.name}</div>
                    <div className="text-[12px] text-muted-foreground">{r.roleLabel} • {r.staffNumber}</div>
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums text-foreground">
                    {r.baseSalary > 0 ? money(r.baseSalary, r.currencyCode) : <span className="text-warning text-[12px]">{t("payroll.setSalaryHint")}</span>}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums text-muted-foreground">—</TableCell>
                  <TableCell className="text-right font-mono tabular-nums text-muted-foreground">—</TableCell>
                  <TableCell className="text-right font-mono tabular-nums text-destructive">
                    {r.deductionAmount > 0 ? `-${money(r.deductionAmount, r.currencyCode)}` : "—"}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums font-bold text-foreground">{money(r.netPay, r.currencyCode)}</TableCell>
                  <TableCell>
                    {r.status === "paid" ? (
                      <Badge variant="success">Paid</Badge>
                    ) : (
                      <Badge variant="secondary">Pending</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setPaying(r)} disabled={!r.payable}>
                        {t("payroll.paySalary")}
                      </Button>
                      <Button size="sm" variant="ghost" title="Print Payslip" onClick={() => window.open(`/print/payslip?userId=${r.userId}`, "_blank")}>
                        <Download className="size-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground">{t("payroll.noStaff")}</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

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
