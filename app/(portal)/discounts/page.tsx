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
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { AssignDiscountModal } from "@/components/finance/assign-discount-modal";
import { SiblingGroupsDialog } from "@/components/finance/sibling-groups-dialog";
import { RuleTemplateDialog } from "@/components/finance/rule-template-dialog";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { MessageKey } from "@/lib/i18n/locale-provider";
import type {
  AssignedDiscountRow, AssignedDiscountCategory, AssignedDiscountStatus,
  DiscountRuleRow, DiscountRuleCategory, TopperComputeResult,
} from "@/lib/api/types";
import { Plus, Trash2 } from "lucide-react";

const CATEGORY_KEYS: Record<AssignedDiscountCategory | DiscountRuleCategory, MessageKey> = {
  SIBLING: "discounts.catSibling",
  TOPPER: "discounts.catTopper",
  SPECIAL_DISCRETION: "discounts.catSpecial",
  MANUAL: "discounts.catManual",
};

const CATEGORY_TINT: Record<AssignedDiscountCategory | DiscountRuleCategory, string> = {
  SIBLING: "border-transparent bg-info-surface text-info",
  TOPPER: "border-transparent bg-secondary text-secondary-foreground",
  SPECIAL_DISCRETION: "border-transparent bg-warning-surface text-warning",
  MANUAL: "",
};

function CategoryBadge({ category }: { category: AssignedDiscountCategory | DiscountRuleCategory }) {
  const { t } = useI18n();
  return (
    <Badge variant="outline" className={CATEGORY_TINT[category]}>
      {t(CATEGORY_KEYS[category])}
    </Badge>
  );
}

function AssignedStatusBadge({ status }: { status: AssignedDiscountStatus }) {
  const { t } = useI18n();
  if (status === "pending") return <Badge variant="secondary">{t("discounts.statusPending")}</Badge>;
  if (status === "expired") return <Badge variant="outline">{t("discounts.statusExpired")}</Badge>;
  if (status === "rejected") return <Badge variant="destructive">{t("discounts.statusRevoked")}</Badge>;
  if (status === "approved") return <Badge variant="success">{t("discounts.statusActive")}</Badge>;
  return <Badge>{t("discounts.statusActive")}</Badge>;
}

export default function DiscountsPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Discounts and Scholarships</h1>
          <p className="text-[13px] text-muted-foreground mt-1">
            Institutional fee waivers, merit awards, and external sponsor allocations
          </p>
        </div>
      </div>
      <Suspense fallback={<div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>}>
        <DiscountsWorkspace />
      </Suspense>
    </div>
  );
}

function DiscountsWorkspace() {
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [tab, setTab] = useState(searchParams.get("tab") === "rules" ? "rules" : "assigned");

  useEffect(() => {
    setTab(searchParams.get("tab") === "rules" ? "rules" : "assigned");
  }, [searchParams]);

  function change(v: string) {
    setTab(v);
    router.replace(`/discounts?tab=${v}`, { scroll: false });
  }

  return (
    <>
      <Tabs value={tab} onValueChange={change} className="space-y-4">
        <TabsList>
          <TabsTrigger value="assigned">{t("discounts.tabAssigned")}</TabsTrigger>
          <TabsTrigger value="rules">{t("discounts.tabRules")}</TabsTrigger>
        </TabsList>
        <TabsContent value="assigned"><AssignedDiscountsTab /></TabsContent>
        <TabsContent value="rules"><DiscountRulesTab /></TabsContent>
      </Tabs>
    </>
  );
}

function AssignedDiscountsTab() {
  const { money } = useCurrency();
  const { t } = useI18n();
  const [rows, setRows] = useState<AssignedDiscountRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [assignOpen, setAssignOpen] = useState(false);
  const [acting, setActing] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await financialApiFetch<AssignedDiscountRow[]>("/finance/discounts/assigned");
      setRows(Array.isArray(data) ? data : []);
      setError("");
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function act(row: AssignedDiscountRow, action: "approve" | "reject") {
    const base = row.source === "FAMILY_CONDITION"
      ? `/finance/family-condition-discounts/${row.id}`
      : `/finance/student-discounts/${row.id}`;
    setActing(`${action}:${row.id}`);
    try {
      await financialApiFetch(`${base}/${action}`, { method: "POST", body: "{}" });
      await load();
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    } finally {
      setActing("");
    }
  }

  // Summary aggregates from real rows
  const beneficiaries = useMemo(() => new Set(rows.map((r) => r.studentId)).size || rows.length, [rows]);
  const fixedTotal = useMemo(
    () => rows
      .filter((r) => r.valueType === "FIXED_AMOUNT")
      .reduce((a, r) => a + (r.value || 0), 0),
    [rows],
  );
  const pctCount = useMemo(
    () => rows.filter((r) => r.valueType === "PERCENTAGE").length,
    [rows],
  );

  if (loading) return <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>;

  return (
    <div className="space-y-6">
      {/* Summary tiles */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-4 bg-card border border-border rounded-lg p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Total Discount Value (SDG)</span>
            <span className="text-muted-foreground">payments</span>
          </div>
          <div className="pt-3">
            <div className="text-2xl font-bold tabular-nums text-foreground">{money(fixedTotal)}</div>
            <div className="flex items-center justify-between mt-2 text-[13px] text-muted-foreground">
              <span>{pctCount} percentage-based discounts also active</span>
            </div>
          </div>
        </div>
        <div className="md:col-span-5 bg-card border border-border rounded-lg p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Scholarships by Funding Source</span>
            <span className="text-muted-foreground">account_balance</span>
          </div>
          <div className="pt-3">
            <div className="grid grid-cols-2 gap-4 mb-3">
              <div>
                <div className="text-[13px] text-muted-foreground">School-funded</div>
                <div className="text-base font-semibold tabular-nums text-foreground">—</div>
              </div>
              <div>
                <div className="text-[13px] text-muted-foreground">External Sponsor</div>
                <div className="text-base font-semibold tabular-nums text-foreground">—</div>
              </div>
            </div>
            <div className="w-full h-2 bg-muted rounded-lg overflow-hidden flex">
              <div className="bg-primary h-full" style={{ width: "50%" }} />
              <div className="bg-muted-foreground/30 h-full" style={{ width: "50%" }} />
            </div>
            <p className="text-[11px] text-muted-foreground mt-2">Funding source is not tracked per discount in the current data.</p>
          </div>
        </div>
        <div className="md:col-span-3 bg-card border border-border rounded-lg p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Number of Beneficiaries</span>
            <span className="text-muted-foreground">group</span>
          </div>
          <div className="pt-3">
            <div className="text-2xl font-bold tabular-nums text-foreground">{beneficiaries}</div>
            <div className="flex items-center gap-3 mt-2 text-[13px] text-muted-foreground">
              <span className="tabular-nums">{rows.length} discounts</span>
            </div>
          </div>
        </div>
      </section>

      {/* Assign button */}
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setAssignOpen(true)}>
          <Plus className="size-4 mr-1" />{t("discounts.assignButton")}
        </Button>
      </div>

      {/* Beneficiaries table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{t("discounts.tabAssigned")}</CardTitle>
          <span className="text-[13px] text-muted-foreground">Showing {rows.length} of {rows.length} records</span>
        </CardHeader>
        <CardContent>
          {error && <p className="text-destructive text-sm mb-3" role="alert">{error}</p>}
          {rows.length === 0 ? (
            <div className="text-center py-12"><p className="text-sm text-muted-foreground">{t("discounts.noneAssigned")}</p></div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Value</TableHead>
                  <TableHead>Funding Source</TableHead>
                  <TableHead>Effective Dates</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Approved By</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={`${r.source}:${r.id}`}>
                    <TableCell>
                      <div className="text-[13px] font-semibold text-foreground">{r.studentName}</div>
                      <div className="text-[11px] text-muted-foreground tabular-nums">{r.studentId.slice(0, 8)} · {r.grade ?? "—"}</div>
                    </TableCell>
                    <TableCell>
                      <CategoryBadge category={r.category} />
                      <div className="text-[12px] text-muted-foreground mt-0.5">{r.name}</div>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums text-[13px] text-foreground">
                      {r.valueType === "PERCENTAGE" ? `${r.value}%` : money(r.value)}
                    </TableCell>
                    <TableCell className="text-[13px] text-muted-foreground">—</TableCell>
                    <TableCell className="font-mono tabular-nums text-[12px] text-muted-foreground">
                      {r.academicYear ?? "—"}
                    </TableCell>
                    <TableCell><AssignedStatusBadge status={r.status} /></TableCell>
                    <TableCell className="text-[13px] text-muted-foreground">—</TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {r.notes && (
                        <Popover>
                          <PopoverTrigger render={<button type="button" className="px-2 py-1 text-[13px] text-muted-foreground hover:text-foreground" />} >
                            Notes
                          </PopoverTrigger>
                          <PopoverContent className="max-w-80 text-sm" align="start">{r.notes}</PopoverContent>
                        </Popover>
                      )}
                      {r.actions.includes("approve") && (
                        <Button size="sm" variant="outline" disabled={acting !== ""} onClick={() => act(r, "approve")}>
                          {acting === `approve:${r.id}` ? t("discounts.approving") : t("discounts.approve")}
                        </Button>
                      )}
                      {r.actions.includes("reject") && (
                        <Button size="sm" variant="destructive" className="ml-2" disabled={acting !== ""} onClick={() => act(r, "reject")}>
                          {acting === `reject:${r.id}` ? t("discounts.rejecting") : t("discounts.reject")}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
        <AssignDiscountModal open={assignOpen} onOpenChange={setAssignOpen} onAssigned={load} />
      </Card>
    </div>
  );
}

function DiscountRulesTab() {
  const { money } = useCurrency();
  const { t } = useI18n();
  const [rules, setRules] = useState<DiscountRuleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [templateOpen, setTemplateOpen] = useState(false);
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [computing, setComputing] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await financialApiFetch<DiscountRuleRow[]>("/finance/discounts/rules");
      setRules(Array.isArray(data) ? data : []);
      setError("");
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function remove(row: DiscountRuleRow) {
    if (!confirm(t("discounts.confirmDelete", { name: row.name }))) return;
    const path = row.source === "SIBLING_RULE"
      ? `/finance/sibling-discount-rules/${row.id}`
      : `/finance/discounts/topper-rules/${row.id}`;
    try {
      await financialApiFetch(path, { method: "DELETE" });
      await load();
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    }
  }

  async function toggleTopper(row: DiscountRuleRow) {
    try {
      await financialApiFetch(`/finance/discounts/topper-rules/${row.id}`, {
        method: "PUT",
        body: JSON.stringify({ isActive: !row.isActive }),
      });
      await load();
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    }
  }

  async function runCompute() {
    setComputing(true);
    setNotice("");
    try {
      const res = await financialApiFetch<TopperComputeResult>(
        "/finance/discounts/topper-rules/compute",
        { method: "POST" },
      );
      setNotice(t("discounts.computeNotice", { exam: res.examName, awarded: String(res.awarded), skipped: String(res.skipped) }));
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    } finally {
      setComputing(false);
    }
  }

  if (loading) return <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>{t("discounts.tabRules")}</CardTitle>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setGroupsOpen(true)}>{t("discounts.groupsButton")}</Button>
          <Button size="sm" variant="outline" onClick={runCompute} disabled={computing}>
            {computing ? t("discounts.computing") : t("discounts.computeButton")}
          </Button>
          <Button size="sm" onClick={() => setTemplateOpen(true)}>
            <Plus className="size-4 mr-1" />{t("discounts.templateButton")}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {error && <p className="text-destructive text-sm mb-3" role="alert">{error}</p>}
        {notice && <p className="text-sm mb-3">{notice}</p>}
        {rules.length === 0 ? (
          <div className="text-center py-12"><p className="text-sm text-muted-foreground">{t("discounts.noneRules")}</p></div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("discounts.colRuleName")}</TableHead>
                <TableHead>{t("discounts.colCategory")}</TableHead>
                <TableHead>{t("discounts.colValueType")}</TableHead>
                <TableHead>{t("discounts.colValue")}</TableHead>
                <TableHead>{t("discounts.colDescription")}</TableHead>
                <TableHead className="text-right">{t("discounts.colActions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rules.map((r) => (
                <TableRow key={`${r.source}:${r.id}`}>
                  <TableCell className="font-medium">
                    {r.name}
                    {!r.isActive && <Badge variant="secondary" className="ml-2">{t("discounts.statusInactive")}</Badge>}
                  </TableCell>
                  <TableCell><CategoryBadge category={r.category} /></TableCell>
                  <TableCell>
                    {r.valueType
                      ? <Badge variant="outline">{r.valueType === "PERCENTAGE" ? t("discounts.typePercentage") : t("discounts.typeFixed")}</Badge>
                      : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {r.valueType == null || r.value == null
                      ? <span className="text-muted-foreground">—</span>
                      : r.valueType === "PERCENTAGE" ? `${r.value}%` : money(r.value)}
                  </TableCell>
                  <TableCell className="text-muted-foreground max-w-56 truncate">
                    {r.description ?? "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    {r.source === "TOPPER_RULE" && (
                      <Button variant="ghost" size="sm" onClick={() => toggleTopper(r)}>
                        <Badge variant={r.isActive ? "default" : "secondary"}>
                          {r.isActive ? t("discounts.statusActive") : t("discounts.statusInactive")}
                        </Badge>
                      </Button>
                    )}
                    {r.source !== "DISCOUNT_TYPE" && (
                      <Button variant="ghost" size="icon" aria-label={t("discounts.deleteAria", { name: r.name })} onClick={() => remove(r)}>
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
      <RuleTemplateDialog open={templateOpen} onOpenChange={setTemplateOpen} onSaved={load} />
      <SiblingGroupsDialog open={groupsOpen} onOpenChange={setGroupsOpen} />
    </Card>
  );
}
