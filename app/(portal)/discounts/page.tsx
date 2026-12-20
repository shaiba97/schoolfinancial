"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCurrency } from "@/components/portal/currency-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { AssignDiscountModal } from "@/components/finance/assign-discount-modal";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { MessageKey } from "@/lib/i18n/locale-provider";
import { Plus, X } from "lucide-react";

const CATEGORY_KEYS: Record<string, MessageKey> = {
  SIBLING: "discounts.catSibling",
  TOPPER: "discounts.catTopper",
  SPECIAL_DISCRETION: "discounts.catSpecial",
  MANUAL: "discounts.catManual",
};

const CATEGORY_TINT: Record<string, string> = {
  SIBLING: "border-transparent bg-info-surface text-info",
  TOPPER: "border-transparent bg-secondary text-secondary-foreground",
  SPECIAL_DISCRETION: "border-transparent bg-warning-surface text-warning",
  MANUAL: "",
};

function CategoryBadge({ category }: { category: string }) {
  const { t } = useI18n();
  return (
    <Badge variant="outline" className={CATEGORY_TINT[category]}>
      {t(CATEGORY_KEYS[category])}
    </Badge>
  );
}

function StatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  if (status === "pending") return <Badge variant="secondary">{t("discounts.statusPending")}</Badge>;
  if (status === "expired") return <Badge variant="outline">{t("discounts.statusExpired")}</Badge>;
  if (status === "revoked") return <Badge variant="destructive">{t("discounts.statusRevoked")}</Badge>;
  if (status === "active") return <Badge variant="success">{t("discounts.statusActive")}</Badge>;
  return <Badge>{t("discounts.statusActive")}</Badge>;
}

export default function DiscountsPage() {
  return (
    <Suspense fallback={<div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>}>
      <DiscountsWorkspace />
    </Suspense>
  );
}

function DiscountsWorkspace() {
  const { t, locale } = useI18n();
  const isAr = locale === "ar";
  const dir = isAr ? "rtl" : "ltr";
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
    <div dir={dir} className="space-y-6">
      {/* Page Header & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-headline-md font-headline-md text-on-surface tracking-tight">
            {isAr ? "الخصومات والمنح الدراسية" : "Discounts and Scholarships"}
          </h1>
          <p className="text-body-sm font-body-sm text-on-surface-variant mt-0.5">
            {isAr ? "إعفاءات Institutional fee waivers, merit awards, and external sponsor allocations" : "Institutional fee waivers, merit awards, and external sponsor allocations"}
          </p>
        </div>
        <button
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-primary text-on-primary text-body-sm font-body-sm font-semibold rounded-lg hover:bg-primary-container transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 shrink-0"
          onClick={() => {}}
        >
          <Plus className="size-4 mr-1" /> {isAr ? "تعيين خصم / منحة" : "+ Assign Discount / Scholarship"}
        </button>
      </div>

      {/* Top Summary Tiles (Bento 12-col Grid) */}
      <section aria-label="Summary Metrics" className="grid grid-cols-1 md:grid-cols-12 gap-4 mb-6">
        {/* Tile 1: Total Discount Value (SDG) */}
        <div className="md:col-span-4 bg-surface-container-lowest border border-outline-variant rounded-lg p-density-comfortable flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
            <span className="text-label-caps font-label-caps uppercase text-on-surface-variant">
              {isAr ? "إجمالي قيمة الخصم (SDG)" : "Total Discount Value (SDG)"}
            </span>
            <span className="material-symbols-outlined text-on-surface-variant">payments</span>
          </div>
          <div className="pt-3">
            <div className="text-display-lg font-display-lg text-on-surface tabular-nums">
              4285000
            </div>
            <div className="flex items-center justify-between mt-2 text-body-sm font-body-sm text-on-surface-variant">
              <span>{isAr ? "11.4% من الرسوم الدراسية الكلية" : "11.4% of gross tuition"}</span>
              <span className="font-data-mono text-data-mono text-secondary tabular-nums">+4.2% vs T1</span>
            </div>
          </div>
        </div>

        {/* Tile 2: Scholarships by Funding Source */}
        <div className="md:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-lg p-density-comfortable flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
            <span className="text-label-caps font-label-caps uppercase text-on-surface-variant">
              {isAr ? "المنح الدراسية حسب مصدر التمويل" : "Scholarships by Funding Source"}
            </span>
            <span className="material-symbols-outlined text-on-surface-variant">account_balance</span>
          </div>
          <div className="pt-3">
            <div className="grid grid-cols-2 gap-4 mb-3">
              <div>
                <div className="text-body-sm font-body-sm text-on-surface-variant">
                  {isAr ? "ممول من المدرسة" : "School-funded"}
                </div>
                <div className="text-title-sm font-title-sm text-on-surface tabular-nums">
                  SDG 2640000
                </div>
              </div>
              <div>
                <div className="text-body-sm font-body-sm text-on-surface-variant">
                  {isAr ? "ممول خارجي" : "External Sponsor"}
                </div>
                <div className="text-title-sm font-title-sm text-on-surface tabular-nums">
                  SDG 1645000
                </div>
              </div>
            </div>
            <div className="w-full h-2 bg-surface-container rounded-lg overflow-hidden flex">
              <div className="bg-primary h-full" style={{ width: "61.6%" }} />
              <div className="bg-outline-variant h-full" style={{ width: "38.4%" }} />
            </div>
            <p className="text-[11px] text-muted-foreground mt-2">
              {isAr ? "لا يُتبع مصدر التمويل لكل خصم في البيانات الحالية." : "Funding source is not tracked per discount in the current data."}
            </p>
          </div>
        </div>

        {/* Tile 3: Number of Beneficiaries */}
        <div className="md:col-span-3 bg-surface-container-lowest border border-outline-variant rounded-lg p-density-comfortable flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
            <span className="text-label-caps font-label-caps uppercase text-on-surface-variant">
              {isAr ? "عدد المستفيدين" : "Number of Beneficiaries"}
            </span>
            <span className="material-symbols-outlined text-on-surface-variant">group</span>
          </div>
          <div className="pt-3">
            <div className="text-display-lg font-display-lg text-on-surface tabular-nums">
              184
            </div>
            <div className="flex items-center gap-3 mt-2 text-body-sm font-body-sm text-on-surface-variant">
              <span className="tabular-nums">{isAr ? "112 خصم" : "112 Discounts"}</span>
              <span>·</span>
              <span className="tabular-nums">{isAr ? "72 منحة" : "72 Scholarships"}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Tabs + Beneficiaries Table Card */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden">
        {/* Tabs Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between px-4 border-b border-outline-variant gap-3">
          <div aria-label="Award Categories" className="flex items-center gap-6" role="tablist">
            <button
              aria-selected="true"
              className="py-3 text-body-sm font-body-sm font-bold text-primary border-b-2 border-primary focus:outline-none"
              id="tab-discounts"
              onClick={() => {}}
              role="tab"
              type="button"
            >
              {isAr ? "خصومات" : "Discounts"}
            </button>
            <button
              aria-selected="false"
              className="py-3 text-body-sm font-body-sm text-on-surface-variant hover:text-on-surface border-b-2 border-transparent focus:outline-none"
              id="tab-scholarships"
              onClick={() => {}}
              role="tab"
              type="button"
            >
              {isAr ? "منح دراسية" : "Scholarships"}
            </button>
          </div>
          <div className="flex items-center gap-2 py-2 sm:py-0">
            <span className="text-body-sm font-body-sm text-on-surface-variant">
              {isAr ? "عرض 6 من 184 سجل" : "Showing 6 of 184 records"}
            </span>
          </div>
        </div>

        {/* Beneficiaries Table */}
        <div className="overflow-x-auto">
          <Table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant">
                <th className="px-4 py-2.5 text-label-caps font-label-caps uppercase text-on-surface-variant">
                  {isAr ? "طالب" : "Student"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps uppercase text-on-surface-variant">
                  {isAr ? "النوع" : "Type"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps uppercase text-on-surface-variant text-right">
                  {isAr ? "القيمة" : "Value"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps uppercase text-on-surface-variant">
                  {isAr ? "مصدر التمويل" : "Funding Source"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps uppercase text-on-surface-variant">
                  {isAr ? "تواريخ الفعالية" : "Effective Dates"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps uppercase text-on-surface-variant">
                  {isAr ? "الحالة" : "Status"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps uppercase text-on-surface-variant">
                  {isAr ? "وافق عليه" : "Approved By"}
                </th>
                <th className="px-4 py-2.5 text-label-caps font-label-caps uppercase text-on-surface-variant text-right">
                  {isAr ? "الإجراءات" : "Actions"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant" id="beneficiaries-tbody">
              <tr className="hover:bg-surface-container-low transition-colors">
                <td className="px-4 py-2.5">
                  <div className="text-body-sm font-body-sm font-semibold text-on-surface">
                    Amira Hassan Al-Amin
                  </div>
                  <div className="text-label-caps font-label-caps text-on-surface-variant tabular-nums">
                    STU-2024-0184 · Grade 11
                  </div>
                </td>
                <td className="px-4 py-2.5">
                  <span className="text-body-sm font-body-sm text-on-surface">Sibling Discount</span>
                </td>
                <td className="px-4 py-2.5 text-right font-data-mono text-data-mono text-on-surface tabular-nums">
                  15%
                </td>
                <td className="px-4 py-2.5 text-body-sm font-body-sm text-on-surface">
                  School
                </td>
                <td className="px-4 py-2.5 font-data-mono text-data-mono text-on-surface-variant tabular-nums">
                  01 Sep 2024 – 30 Jun 2025
                </td>
                <td>
                  <span className="inline-flex items-center px-2 py-0.5 text-label-caps font-label-caps border border-secondary text-secondary bg-secondary/10 rounded-lg">
                    Active
                  </span>
                </td>
                <td className="px-4 py-2.5 text-body-sm font-body-sm text-on-surface-variant">
                  O. El-Tayeb
                </td>
                <td className="px-4 py-2.5 text-right whitespace-nowrap">
                  <button
                    className="px-2 py-1 text-body-sm font-body-sm font-medium text-on-surface hover:underline focus:outline-none"
                    onClick={() => {}}
                    type="button"
                  >
                    Edit
                  </button>
                  <button
                    className="px-2 py-1 text-body-sm font-body-sm font-medium text-error hover:underline focus:outline-none"
                    type="button"
                  >
                    Revoke
                  </button>
                </td>
              </tr>
              <tr className="hover:bg-surface-container-low transition-colors">
                <td className="px-4 py-2.5">
                  <div className="text-body-sm font-body-sm font-semibold text-on-surface">
                    Tariq Mustafa Ibrahim
                  </div>
                  <div className="text-label-caps font-label-caps text-on-surface-variant tabular-nums">
                    STU-2024-0092 · Grade 12
                  </div>
                </td>
                <td className="px-4 py-2.5">
                  <span className="text-body-sm font-body-sm text-on-surface">Staff Dependent Waiver</span>
                </td>
                <td className="px-4 py-2.5 text-right font-data-mono text-data-mono text-on-surface tabular-nums">
                  SDG 90,000
                </td>
                <td className="px-4 py-2.5 text-body-sm font-body-sm text-on-surface">
                  School
                </td>
                <td className="px-4 py-2.5 font-data-mono text-data-mono text-on-surface-variant tabular-nums">
                  01 Sep 2024 – 30 Jun 2025
                </td>
                <td>
                  <span className="inline-flex items-center px-2 py-0.5 text-label-caps font-label-caps border border-secondary text-secondary bg-secondary/10 rounded-lg">
                    Active
                  </span>
                </td>
                <td className="px-4 py-2.5 text-body-sm font-body-sm text-on-surface-variant">
                  S. Abdelrahman
                </td>
                <td className="px-4 py-2.5 text-right whitespace-nowrap">
                  <button
                    className="px-2 py-1 text-body-sm font-body-sm font-medium text-on-surface hover:underline focus:outline-none"
                    onClick={() => {}}
                    type="button"
                  >
                    Edit
                  </button>
                  <button
                    className="px-2 py-1 text-body-sm font-body-sm font-medium text-error hover:underline focus:outline-none"
                    type="button"
                  >
                    Revoke
                  </button>
                </td>
              </tr>
              <tr className="hover:bg-surface-container-low transition-colors">
                <td className="px-4 py-2.5">
                  <div className="text-body-sm font-body-sm font-semibold text-on-surface">
                    Nourhan Khalid Osman
                  </div>
                  <div className="text-label-caps font-label-caps text-on-surface-variant tabular-nums">
                    STU-2023-0411 · Grade 10
                  </div>
                </td>
                <td className="px-4 py-2.5">
                  <span className="text-body-sm font-body-sm text-on-surface">Early Settlement</span>
                </td>
                <td className="px-4 py-2.5 text-right font-data-mono text-data-mono text-on-surface tabular-nums">
                  10%
                </td>
                <td className="px-4 py-2.5 text-body-sm font-body-sm text-on-surface">
                  School
                </td>
                <td className="px-4 py-2.5 font-data-mono text-data-mono text-on-surface-variant tabular-nums">
                  01 Sep 2023 – 30 Jun 2024
                </td>
                <td>
                  <span className="inline-flex items-center px-2 py-0.5 text-label-caps font-label-caps border border-error text-error bg-error-container/40 rounded-lg">
                    Expired
                  </span>
                </td>
                <td className="px-4 py-2.5 text-body-sm font-body-sm text-on-surface-variant">
                  O. El-Tayeb
                </td>
                <td className="px-4 py-2.5 text-right whitespace-nowrap">
                  <button
                    className="px-2 py-1 text-body-sm font-body-sm font-medium text-on-surface hover:underline focus:outline-none"
                    onClick={() => {}}
                    type="button"
                  >
                    Edit
                  </button>
                  <button
                    className="px-2 py-1 text-body-sm font-body-sm font-medium text-error hover:underline focus:outline-none"
                    type="button"
                  >
                    Revoke
                  </button>
                </td>
              </tr>
              <tr className="hover:bg-surface-container-low transition-colors">
                <td className="px-4 py-2.5">
                  <div className="text-body-sm font-body-sm font-semibold text-on-surface">
                    Youssef Salah Babiker
                  </div>
                  <div className="text-label-caps font-label-caps text-on-surface-variant tabular-nums">
                    STU-2024-0305 · Grade 9
                  </div>
                </td>
                <td className="px-4 py-2.5">
                  <span className="text-body-sm font-body-sm text-on-surface">Financial Hardship</span>
                </td>
                <td className="px-4 py-2.5 text-right font-data-mono text-data-mono text-on-surface tabular-nums">
                  SDG 45,000
                </td>
                <td className="px-4 py-2.5 text-body-sm font-body-sm text-on-surface">
                  External Sponsor
                </td>
                <td className="px-4 py-2.5 font-data-mono text-data-mono text-on-surface-variant tabular-nums">
                  01 Sep 2024 – 30 Jun 2025
                </td>
                <td>
                  <span className="inline-flex items-center px-2 py-0.5 text-label-caps font-label-caps border border-error text-error bg-error-container/40 rounded-lg">
                    Revoked
                  </span>
                </td>
                <td className="px-4 py-2.5 text-body-sm font-body-sm text-on-surface-variant">
                  M. Idris
                </td>
                <td className="px-4 py-2.5 text-right whitespace-nowrap">
                  <button
                    className="px-2 py-1 text-body-sm font-body-sm font-medium text-on-surface hover:underline focus:outline-none"
                    onClick={() => {}}
                    type="button"
                  >
                    Edit
                  </button>
                  <button
                    className="px-2 py-1 text-body-sm font-body-sm font-medium text-error hover:underline focus:outline-none"
                    type="button"
                  >
                    Revoke
                  </button>
                </td>
              </tr>
            </tbody>
          </Table>
        </div>
      </section>

      {/* Open Assign Dialog / Side Drawer */}
      <aside
        aria-label="Assign Discount or Scholarship"
        className="fixed inset-y-0 right-0 z-40 w-full max-w-md bg-surface-container-lowest border-l border-outline-variant flex flex-col justify-between"
        id="assign-drawer"
        style={{ boxShadow: "-4px 0 12px rgba(0,0,0,0.06)" }}
      >
        <div className="flex flex-col h-full overflow-y-auto">
          {/* Drawer Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant">
            <div>
              <h2 className="text-title-sm font-title-sm text-on-surface">
                {isAr ? "تعيين خصم / منحة" : "Assign Discount / Scholarship"}
              </h2>
              <p className="text-body-sm font-body-sm text-on-surface-variant">
                {isAr ? "تأكيد الأهلية &amp; معاينة تأثير الخصم الصافي" : "Validate eligibility &amp; preview net fee impact"}
              </p>
            </div>
            <button
              aria-label="Close drawer"
              className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              onClick={() => {}}
              type="button"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* Drawer Form Body */}
          <div className="p-5 flex flex-col gap-5 flex-1">
            {/* Student Selector */}
            <div>
              <label className="block text-label-caps font-label-caps uppercase text-on-surface mb-1.5" htmlFor="student-select">
                {isAr ? "محدد الطالب" : "Student Selector"}
              </label>
              <select
                className="w-full px-3 py-2 text-body-sm font-body-sm bg-surface-container-lowest border border-outline-variant rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                id="student-select"
              >
                <option value="STU-2024-0184">
                  Amira Hassan Al-Amin (STU-2024-0184 · Grade 11)
                </option>
                <option value="STU-2024-0092">
                  Tariq Mustafa Ibrahim (STU-2024-0092 · Grade 12)
                </option>
                <option value="STU-2024-0305">
                  Youssef Salah Babiker (STU-2024-0305 · Grade 9)
                </option>
              </select>
            </div>

            {/* Type Selector (from Settings) */}
            <div>
              <label className="block text-label-caps font-label-caps uppercase text-on-surface mb-1.5" htmlFor="type-select">
                {isAr ? "محدد النوع (من الإعدادات)" : "Type Selector (from Settings)"}
              </label>
              <select
                className="w-full px-3 py-2 text-body-sm font-body-sm bg-surface-container-lowest border border-outline-variant rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                id="type-select"
              >
                <option value="merit-25">
                  {isAr ? "المنحة الأكاديمية Merit Scholarship — 25%" : "Academic Merit Scholarship — 25%"}
                </option>
                <option value="sibling-15">
                  {isAr ? "خصم sibling Sibling Discount — 15%" : "Sibling Discount — 15%"}
                </option>
                <option value="staff-90k">
                  {isAr ? "إعفاء staff dependent Staff Dependent Waiver — SDG 90,000" : "Staff Dependent Waiver — SDG 90,000"}
                </option>
              </select>
            </div>

            {/* Funding Source */}
            <div>
              <span className="block text-label-caps font-label-caps uppercase text-on-surface mb-1.5">
                {isAr ? "مصدر التمويل" : "Funding Source"}
              </span>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center gap-2 px-3 py-2 border border-primary bg-surface-container-low rounded-lg cursor-pointer">
                  <input
                    checked={true}
                    className="text-primary focus:ring-primary"
                    name="funding-source"
                    type="radio"
                    value="school"
                  />
                  <span className="text-body-sm font-body-sm font-semibold text-on-surface">
                    {isAr ? "ممول من المدرسة" : "School-funded"}
                  </span>
                </label>
                <label className="flex items-center gap-2 px-3 py-2 border border-outline-variant bg-surface-container-lowest rounded-lg cursor-pointer hover:bg-surface-container-low">
                  <input
                    className="text-primary focus:ring-primary"
                    name="funding-source"
                    type="radio"
                    value="external"
                  />
                  <span className="text-body-sm font-body-sm text-on-surface">
                    {isAr ? "ممول خارجي" : "External Sponsor"}
                  </span>
                </label>
              </div>
            </div>

            {/* Eligibility Conditions Checklist */}
            <div className="border border-outline-variant rounded-lg overflow-hidden">
              <div className="px-3.5 py-2 bg-surface-container-low border-b border-outline-variant flex items-center justify-between">
                <span className="text-label-caps font-label-caps uppercase text-on-surface-variant">
                  {isAr ? "شروط الأهلية" : "Eligibility Conditions"}
                </span>
                <span className="text-label-caps font-label-caps text-on-surface tabular-nums">
                  2 / 3 Passed
                </span>
              </div>
              <ul className="divide-y divide-outline-variant">
                <li className="px-3.5 py-2.5 flex items-center justify-between">
                  <span className="text-body-sm font-body-sm text-on-surface">
                    {isAr ? "الوقوف الأكاديمي (GPA ≥ 3.2)" : "Academic Standing (GPA ≥ 3.2)"}
                  </span>
                  <span className="px-2 py-0.5 text-label-caps font-label-caps border border-secondary text-secondary bg-secondary/10 rounded-lg">
                    PASS
                  </span>
                </li>
                <li className="px-3.5 py-2.5 flex items-center justify-between">
                  <span className="text-body-sm font-body-sm text-on-surface">
                    {isAr ? "معدل الحضور (≥ 90%)" : "Attendance Rate (≥ 90%)"}
                  </span>
                  <span className="px-2 py-0.5 text-label-caps font-label-caps border border-secondary text-secondary bg-secondary/10 rounded-lg">
                    PASS
                  </span>
                </li>
                <li className="px-3.5 py-2.5 flex items-center justify-between">
                  <span className="text-body-sm font-body-sm text-on-surface">
                    {isAr ? "ميزان المرTerm Balance Cleared" : "Prior Term Balance Cleared"}
                  </span>
                  <span className="px-2 py-0.5 text-label-caps font-label-caps border border-error text-error bg-error-container/40 rounded-lg">
                    FAIL
                  </span>
                </li>
              </ul>
            </div>

            {/* Net Fee Before vs After Preview */}
            <div className="border border-outline-variant rounded-lg p-3.5 bg-surface-container-low">
              <div className="text-label-caps font-label-caps uppercase text-on-surface-variant mb-2.5">
                {isAr ? "المبلغ الصافي قبل وبعد المعاينة" : "Net Fee Before vs After Preview"}
              </div>
              <div className="flex flex-col gap-1.5 text-body-sm font-body-sm">
                <div className="flex items-center justify-between">
                  <span className="text-on-surface-variant">
                    {isAr ? "الرسوم الدراسية الإجمالية (2024-2025)" : "Gross Tuition (2024-2025)"}
                  </span>
                  <span className="font-data-mono text-data-mono text-on-surface tabular-nums">
                    SDG 180000
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-on-surface-variant">
                    {isAr ? "الخصم الممنوح (25%)" : "Award Deduction (25%)"}
                  </span>
                  <span className="font-data-mono text-data-mono text-secondary tabular-nums">
                    - SDG 45000
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 mt-1 border-t border-outline-variant">
                  <span className="font-semibold text-on-surface">
                    {isAr ? "رسوم الدفع الصافي" : "Net Payable Fee"}
                  </span>
                  <span className="font-data-mono text-data-mono font-bold text-on-surface tabular-nums">
                    SDG 135000
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Drawer Footer */}
          <div className="px-5 py-4 border-t border-outline-variant bg-surface-container-lowest flex items-center justify-end gap-3">
            <button
              className="px-4 py-2 text-body-sm font-body-sm font-semibold bg-surface-container-lowest border border-primary text-primary rounded-lg hover:bg-surface-container-low focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
              onClick={() => {}}
              type="button"
            >
              {isAr ? "إلغاء" : "Cancel"}
            </button>
            <button
              className="px-4 py-2 text-body-sm font-body-sm font-semibold bg-primary text-on-primary rounded-lg hover:bg-primary-container focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
              onClick={() => {}}
              type="button"
            >
              {isAr ? "تأكيد & تعيين" : "Confirm & Assign"}
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
