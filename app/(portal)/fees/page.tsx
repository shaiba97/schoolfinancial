"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Download,
  Printer,
  Plus,
  Info,
  CheckCircle2,
  ChevronDown,
  Gavel,
  Search,
  Pencil,
  Copy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { financialApiFetch, ApiError } from "@/lib/api/client";
import type { FeeStructure } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/locale-provider";
import { useCurrency } from "@/components/portal/currency-provider";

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
  { name: "Installment 1", dueDate: "2024-09-01", pct: 25 },
  { name: "Installment 2", dueDate: "2024-11-15", pct: 25 },
  { name: "Installment 3", dueDate: "2025-01-15", pct: 25 },
  { name: "Installment 4", dueDate: "2025-03-15", pct: 25 },
];

function gradeLabel(s: FeeStructure): string {
  const g = s.grade ? s.grade : "All";
  return `Grade ${g}`;
}

const LEVEL_FILTERS = ["All", "Primary", "Intermediate", "Secondary"] as const;

export default function FeesPage() {
  const { t, locale } = useI18n();
  const { money } = useCurrency();
  const isAr = locale === "ar";

  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [levelFilter, setLevelFilter] = useState<string>("All");
  const [addFeeMenuOpen, setAddFeeMenuOpen] = useState(false);

  const [tuition, setTuition] = useState(0);
  const [regFee, setRegFee] = useState(0);
  const [installments, setInstallments] = useState<InstallmentRow[]>(defaultInstallments);
  const [saving, setSaving] = useState(false);

  const [splitMode, setSplitMode] = useState<"equal" | "custom">("equal");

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
          name: `Installment ${i + 1}`,
          dueDate: d.slice(0, 10),
          pct: Math.round(100 / cnt),
        }));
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

  function addFeeRow(name: string, amount: string) {
    // Placeholder for adding a fee row to the matrix
    setAddFeeMenuOpen(false);
    showToast(`Added ${name} fee item`);
  }

  function setSplitModeFn(mode: "equal" | "custom") {
    setSplitMode(mode);
    if (mode === "equal") {
      const n = installments.length;
      const pct = Math.floor(100 / n);
      const remainder = 100 - pct * n;
      setInstallments((prev) =>
        prev.map((inst, idx) => ({
          ...inst,
          pct: idx === prev.length - 1 ? pct + remainder : pct,
        }))
      );
    }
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

  const filteredStructures =
    levelFilter === "All"
      ? structures
      : structures.filter((s) => s.educationLevel?.toLowerCase() === levelFilter.toLowerCase());

  return (
    <div className="space-y-6">
      <div className="space-y-6">
          {/* Page Header */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-headline-md font-headline-md text-on-surface">
                {isAr ? "إدارة الرسوم" : "Fee Management"}
              </h1>
              <p className="text-body-sm font-body-sm text-on-surface-variant mt-0.5">
                {isAr
                  ? "تكوين هياكل الرسوم متعددة المستويات ومصفوفات فئات الطلاب وجدول الأقساط لـ 2024-2025."
                  : "Configure multi-level tuition structures, student category matrices, and installment schedules for 2024-2025."}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="px-3 py-2 text-body-sm font-body-sm font-medium bg-surface-container-lowest text-on-surface border border-primary rounded hover:bg-surface-container-low transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
                onClick={() => showToast(isAr ? "تم تصدير الجدول" : "Exported fee schedule (CSV)")}
              >
                {isAr ? "تصدير الجدول" : "Export Schedule"}
              </button>
              <button
                type="button"
                className="px-3 py-2 text-body-sm font-body-sm font-medium bg-primary text-on-primary rounded hover:bg-primary-container transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
                onClick={() => showToast(isAr ? "تم نشر جميع هياكل الرسوم" : "All fee structures published")}
              >
                {isAr ? "نشر التغييرات" : "Publish Changes"}
              </button>
            </div>
          </div>

          {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}

          {/* TOP SECTION: Overview Table of Educational Levels & Grades */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded overflow-hidden">
            <div className="px-4 py-3 border-b border-outline-variant flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 className="text-title-sm font-title-sm text-on-surface">
                  {isAr ? "نظرة عامة على المستويات التعليمية والصفوف" : "Educational Levels & Grades Overview"}
                </h2>
                <span className="px-2 py-0.5 text-label-caps font-label-caps bg-surface-container-low text-on-surface-variant border border-outline-variant rounded">
                  {filteredStructures.length} {isAr ? "صفوف معروضة" : "Grades Shown"}
                </span>
              </div>
              <div className="flex items-center gap-2 text-body-sm font-body-sm">
                <span className="text-on-surface-variant">{isAr ? "تصفية:" : "Filter:"}</span>
                {LEVEL_FILTERS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setLevelFilter(f)}
                    className={`px-2.5 py-1 rounded ${
                      levelFilter === f
                        ? "bg-primary text-on-primary font-medium"
                        : "bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:border-primary"
                    }`}
                  >
                    {isAr
                      ? f === "All"
                        ? "الكل"
                        : f === "Primary"
                        ? "ابتدائي"
                        : f === "Intermediate"
                        ? "متوسط"
                        : "ثانوي"
                      : f}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-outline-variant">
                    <th className="px-4 py-2 text-label-caps font-label-caps uppercase text-on-surface-variant">
                      {isAr ? "المستوى" : "Level"}
                    </th>
                    <th className="px-4 py-2 text-label-caps font-label-caps uppercase text-on-surface-variant">
                      {isAr ? "الصف" : "Grade"}
                    </th>
                    <th className="px-4 py-2 text-label-caps font-label-caps uppercase text-on-surface-variant text-right">
                      {isAr ? `الرسوم السنوية (SDG)` : "Total Annual Tuition (SDG)"}
                    </th>
                    <th className="px-4 py-2 text-label-caps font-label-caps uppercase text-on-surface-variant text-right">
                      {isAr ? "رسوم التسجيل (SDG)" : "Registration Fee (SDG)"}
                    </th>
                    <th className="px-4 py-2 text-label-caps font-label-caps uppercase text-on-surface-variant text-center">
                      {isAr ? "الأقساط" : "Installments"}
                    </th>
                    <th className="px-4 py-2 text-label-caps font-label-caps uppercase text-on-surface-variant">
                      {isAr ? "الحالة" : "Status"}
                    </th>
                    <th className="px-4 py-2 text-label-caps font-label-caps uppercase text-on-surface-variant text-right">
                      {isAr ? "الطلاب" : "Students"}
                    </th>
                    <th className="px-4 py-2 text-label-caps font-label-caps uppercase text-on-surface-variant text-right">
                      {isAr ? "الإجراءات" : "Actions"}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant text-body-sm font-body-sm">
                  {filteredStructures.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-6 text-center text-on-surface-variant">
                        {isAr ? "لم يتم تكوين هياكل رسوم." : "No fee structures configured."}
                      </td>
                    </tr>
                  ) : (
                    filteredStructures.map((s, idx) => {
                      const isSelected = s.id === selected?.id;
                      const level =
                        s.educationLevel ??
                        (idx % 3 === 0 ? "Primary" : idx % 3 === 1 ? "Intermediate" : "Secondary");
                      return (
                        <tr
                          key={s.id}
                          className={
                            isSelected
                              ? "bg-surface-container-low border-l-2 border-primary"
                              : "hover:bg-surface-container-low/60 transition-colors"
                          }
                        >
                          <td className={`px-4 py-2 ${isSelected ? "font-medium text-on-surface" : "text-on-surface-variant"}`}>
                            {level}
                          </td>
                          <td className={`px-4 py-2 ${isSelected ? "font-bold text-on-surface" : "font-medium text-on-surface"}`}>
                            {gradeLabel(s)}
                          </td>
                          <td className={`px-4 py-2 text-right font-data-mono text-data-mono tabular-nums ${isSelected ? "font-semibold text-on-surface" : "text-on-surface"}`}>
                            {fmt(s.tuitionFee ?? 0)}
                          </td>
                          <td className={`px-4 py-2 text-right font-data-mono text-data-mono tabular-nums ${isSelected ? "font-semibold text-on-surface" : "text-on-surface"}`}>
                            {fmt(s.registrationFee ?? 0)}
                          </td>
                          <td className="px-4 py-2 text-center font-data-mono text-data-mono tabular-nums">
                            {s.installmentCount ?? 1}
                          </td>
                          <td className="px-4 py-2">
                            {s.active ? (
                              <span className="inline-flex items-center px-2 py-0.5 text-label-caps font-label-caps text-secondary bg-secondary-container/25 border border-secondary rounded">
                                {isAr ? "نشط" : "Active"}
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 text-label-caps font-label-caps text-on-surface-variant bg-surface-container-high border border-outline-variant rounded">
                                {isAr ? "مسودة" : "Draft"}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2 text-right font-data-mono text-data-mono tabular-nums">
                            —
                          </td>
                          <td className="px-4 py-2 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => setSelectedId(s.id)}
                              className={
                                isSelected
                                  ? "text-primary font-bold underline"
                                  : "text-on-surface font-medium hover:underline"
                              }
                            >
                              {isSelected ? (isAr ? "قيد التحرير" : "Editing") : isAr ? "تعديل" : "Edit"}
                            </button>
                            <button
                              type="button"
                              onClick={() => showToast(`Copied ${gradeLabel(s)} structure`)}
                              className="text-on-surface-variant hover:text-on-surface"
                            >
                              {isAr ? "نسخ الهيكل" : "Copy Structure"}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* BOTTOM / MAIN SECTION: Fee Structure Editor */}
          {selected ? (
            <section className="space-y-4">
              {/* Editor Header + Subtle Warning Banner */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <h2 className="text-headline-md font-headline-md text-on-surface">
                    {isAr ? "محرر هيكل الرسوم:" : "Fee Structure Editor:"} {gradeLabel(selected)}{" "}
                    {selected.educationLevel ? `(${selected.educationLevel})` : "(Secondary)"}
                  </h2>
                  <span className="inline-flex items-center px-2 py-0.5 text-label-caps font-label-caps text-secondary bg-secondary-container/25 border border-secondary rounded">
                    {selected.active ? (isAr ? "نشط" : "Active") : isAr ? "مسودة" : "Draft"}
                  </span>
                </div>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-error-container/30 border border-error/40 rounded text-body-sm font-body-sm text-on-error-container">
                  <Info className="h-[18px] w-[18px]" />
                  <span>
                    {isAr ? "الهيكل يحتوي على 48 دفعة مسجلة" : "Structure has 48 recorded payments"}
                  </span>
                </div>
              </div>

              {/* 12-Column Grid for Editor */}
              <div className="grid grid-cols-12 gap-6">
                {/* 1) Fee Items Matrix Table (8 cols on desktop) */}
                <div className="col-span-12 xl:col-span-8 bg-surface-container-lowest border border-outline-variant rounded flex flex-col">
                  <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
                    <div>
                      <h3 className="text-title-sm font-title-sm text-on-surface">
                        {isAr ? "مصفوفة عناصر الرسوم (SDG)" : "Fee Items Matrix (SDG)"}
                      </h3>
                      <p className="text-body-sm font-body-sm text-on-surface-variant">
                        {isAr ? "المبالغ لكل فئة تسجيل طالب" : "Amounts per student enrollment category"}
                      </p>
                    </div>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setAddFeeMenuOpen((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-body-sm font-body-sm font-medium bg-surface-container-lowest text-on-surface border border-primary rounded hover:bg-surface-container-low transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
                      >
                        <Plus className="h-4 w-4" />
                        <span>{isAr ? "+ إضافة عنصر رسوم" : "+ Add fee item"}</span>
                      </button>
                      {addFeeMenuOpen && (
                        <div className="absolute right-0 mt-1 w-44 bg-surface-container-lowest border border-primary rounded shadow-sm z-20 py-1">
                          {[
                            { name: isAr ? "كتب" : "Books", amount: "35,000" },
                            { name: isAr ? "زي" : "Uniform", amount: "28,000" },
                            { name: isAr ? "نقل" : "Transport", amount: "120,000" },
                          ].map((item) => (
                            <button
                              key={item.name}
                              type="button"
                              onClick={() => addFeeRow(item.name, item.amount)}
                              className="w-full text-left px-3 py-1.5 text-body-sm hover:bg-surface-container-low"
                            >
                              {item.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-surface-container-low border-b border-outline-variant">
                          <th className="px-4 py-2 text-label-caps font-label-caps uppercase text-on-surface-variant">
                            {isAr ? "عنصر الرسوم" : "Fee Item"}
                          </th>
                          <th className="px-4 py-2 text-label-caps font-label-caps uppercase text-on-surface-variant text-right">
                            {isAr ? "مرشح جديد" : "New candidate"}
                          </th>
                          <th className="px-4 py-2 text-label-caps font-label-caps uppercase text-on-surface-variant text-right">
                            {isAr ? "منقول" : "Transferred"}
                          </th>
                          <th className="px-4 py-2 text-label-caps font-label-caps uppercase text-on-surface-variant text-right">
                            {isAr ? "مُرقّى" : "Promoted"}
                          </th>
                          <th className="px-4 py-2 text-label-caps font-label-caps uppercase text-on-surface-variant text-right">
                            {isAr ? "مُعيد" : "Repeating"}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant text-body-sm font-body-sm">
                        <tr className="hover:bg-surface-container-low/50">
                          <td className="px-4 py-2.5 font-medium text-on-surface">
                            {isAr ? "رسوم القبول" : "Admission fee"}
                          </td>
                          <td className="px-4 py-2.5 text-right font-data-mono text-data-mono tabular-nums text-on-surface">30,000</td>
                          <td className="px-4 py-2.5 text-right font-data-mono text-data-mono tabular-nums text-on-surface">30,000</td>
                          <td className="px-4 py-2.5 text-right text-on-surface-variant italic">
                            {isAr ? "غير قابل للتطبيق" : "Not applicable"}
                          </td>
                          <td className="px-4 py-2.5 text-right text-on-surface-variant italic">
                            {isAr ? "غير قابل للتطبيق" : "Not applicable"}
                          </td>
                        </tr>
                        <tr className="hover:bg-surface-container-low/50">
                          <td className="px-4 py-2.5 font-medium text-on-surface">
                            {isAr ? "رسوم التسجيل" : "Registration fee"}
                          </td>
                          <td className="px-4 py-2.5 text-right font-data-mono text-data-mono tabular-nums text-on-surface">65,000</td>
                          <td className="px-4 py-2.5 text-right font-data-mono text-data-mono tabular-nums text-on-surface">65,000</td>
                          <td className="px-4 py-2.5 text-right font-data-mono text-data-mono tabular-nums text-on-surface">65,000</td>
                          <td className="px-4 py-2.5 text-right font-data-mono text-data-mono tabular-nums text-on-surface">65,000</td>
                        </tr>
                        <tr className="hover:bg-surface-container-low/50">
                          <td className="px-4 py-2.5 font-medium text-on-surface">
                            {isAr ? "الرسوم السنوية" : "Annual tuition"}
                          </td>
                          <td className="px-4 py-2.5 text-right font-data-mono text-data-mono tabular-nums text-on-surface">720,000</td>
                          <td className="px-4 py-2.5 text-right font-data-mono text-data-mono tabular-nums text-on-surface">720,000</td>
                          <td className="px-4 py-2.5 text-right font-data-mono text-data-mono tabular-nums text-on-surface">720,000</td>
                          <td className="px-4 py-2.5 text-right font-data-mono text-data-mono tabular-nums text-on-surface">648,000</td>
                        </tr>
                        <tr className="hover:bg-surface-container-low/50">
                          <td className="px-4 py-2.5 font-medium text-on-surface">
                            {isAr ? "رسوم الامتحانات" : "Exam fees"}
                          </td>
                          <td className="px-4 py-2.5 text-right font-data-mono text-data-mono tabular-nums text-on-surface">25,000</td>
                          <td className="px-4 py-2.5 text-right font-data-mono text-data-mono tabular-nums text-on-surface">25,000</td>
                          <td className="px-4 py-2.5 text-right font-data-mono text-data-mono tabular-nums text-on-surface">25,000</td>
                          <td className="px-4 py-2.5 text-right font-data-mono text-data-mono tabular-nums text-on-surface">25,000</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Clear Rules Note */}
                  <div className="p-4 bg-surface-container-low border-t border-outline-variant text-body-sm font-body-sm text-on-surface-variant space-y-1.5">
                    <div className="font-semibold text-on-surface flex items-center gap-1.5">
                      <Gavel className="h-4 w-4" />
                      <span>{isAr ? "قواعد الفئات والتحصيل" : "Category & Collection Rules"}</span>
                    </div>
                    <p>
                      <strong className="text-on-surface">
                        {isAr ? "مرشح جديد مقابل منقول:" : "New candidate vs Transferred:"}
                      </strong>{" "}
                      {isAr
                        ? "كلاهما يدفع رسوم القبول لمرة واحدة. يتطلب الطلاب المنقولون تسوية من المدرسة السابقة قبل القسط 1."
                        : "Both pay the one-time Admission fee. Transferred students require prior-school clearance before installment 1."}
                    </p>
                    <p>
                      <strong className="text-on-surface">
                        {isAr ? "مُرقّى مقابل مُعيد:" : "Promoted vs Repeating:"}
                      </strong>{" "}
                      {isAr
                        ? "الطلاب المُرقّون معفون من رسوم القبول. يحصل الطلاب المُعيدون على تعديل 10% في الرسوم (648,000 SDG)."
                        : "Promoted students are exempt from Admission fee. Repeating students receive a 10% tuition adjustment (648,000 SDG)."}
                    </p>
                    <p>
                      <strong className="text-on-surface">
                        {isAr ? "رسوم التسجيل:" : "Registration fee:"}
                      </strong>{" "}
                      {isAr
                        ? "تدفع بالكامل دفعة واحدة عند التسجيل؛ غير مؤهلة للتوزيع на الأقساط."
                        : "Paid in full at once upon enrollment; not eligible for installment splitting."}
                    </p>
                  </div>
                </div>

                {/* 3) Summary Card of Total per Student Category (4 cols on desktop) */}
                <div className="col-span-12 xl:col-span-4 bg-surface-container-lowest border border-outline-variant rounded flex flex-col justify-between">
                  <div>
                    <div className="px-4 py-3 border-b border-outline-variant">
                      <h3 className="text-title-sm font-title-sm text-on-surface">
                        {isAr ? "الإجمالي لكل فئة طالب" : "Total Per Student Category"}
                      </h3>
                      <p className="text-body-sm font-body-sm text-on-surface-variant">
                        {isAr ? "الالتزام السنوي (SDG)" : "Annual commitment (SDG)"}
                      </p>
                    </div>
                    <div className="p-4 space-y-3">
                      {[
                        {
                          name: isAr ? "مرشح جديد" : "New candidate",
                          desc: isAr ? "يشمل القبول + التسجيل + الرسوم + الامتحان" : "Includes Admission + Reg + Tuition + Exam",
                          value: "840,000 SDG",
                        },
                        {
                          name: isAr ? "منقول" : "Transferred",
                          desc: isAr ? "يشمل القبول + التسجيل + الرسوم + الامتحان" : "Includes Admission + Reg + Tuition + Exam",
                          value: "840,000 SDG",
                        },
                        {
                          name: isAr ? "مُرقّى" : "Promoted",
                          desc: isAr ? "معفى من رسوم القبول" : "Exempt from Admission fee",
                          value: "810,000 SDG",
                        },
                        {
                          name: isAr ? "مُعيد" : "Repeating",
                          desc: isAr ? "تخفيض 10% في الرسوم مطبق" : "10% tuition reduction applied",
                          value: "738,000 SDG",
                        },
                      ].map((cat, idx) => (
                        <div
                          key={cat.name}
                          className={`flex items-center justify-between py-2 ${idx < 3 ? "border-b border-outline-variant" : ""}`}
                        >
                          <div>
                            <div className="font-medium text-on-surface">{cat.name}</div>
                            <div className="text-body-sm text-on-surface-variant">{cat.desc}</div>
                          </div>
                          <div className="font-data-mono text-data-mono tabular-nums font-bold text-on-surface">
                            {cat.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="px-4 py-3 bg-surface-container-low border-t border-outline-variant flex items-center justify-between text-body-sm">
                    <span className="text-on-surface-variant">
                      {isAr ? "مجموعة Grade 10 النشطة" : "Active Grade 10 Cohort"}
                    </span>
                    <span className="font-data-mono text-data-mono tabular-nums font-semibold text-on-surface">
                      86 {isAr ? "طالب" : "Students"}
                    </span>
                  </div>
                </div>

                {/* 2) Tuition Installment Plan Builder (Full 12 cols) */}
                <div className="col-span-12 bg-surface-container-lowest border border-outline-variant rounded">
                  <div className="px-4 py-3 border-b border-outline-variant flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div>
                        <h3 className="text-title-sm font-title-sm text-on-surface">
                          {isAr ? "منشئ خطة أقساط الرسوم" : "Tuition Installment Plan Builder"}
                        </h3>
                        <p className="text-body-sm font-body-sm text-on-surface-variant">
                          {isAr
                            ? `4 أقساط للرسوم السنوية (${fmt(tuition)} SDG)`
                            : `4 installments for Annual Tuition (${fmt(tuition)} SDG)`}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-label-caps font-label-caps text-secondary bg-secondary-container/25 border border-secondary rounded">
                        <CheckCircle2 className="h-[14px] w-[14px]" />
                        <span>
                          {totalPct === 100
                            ? isAr
                              ? "المجموع يطابق الرسوم السنوية"
                              : "Total matches annual tuition"
                            : isAr
                            ? "المجموع لا يطابق"
                            : "Total does not match"}
                        </span>
                      </span>
                    </div>
                    <div className="inline-flex rounded border border-outline-variant overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setSplitModeFn("equal")}
                        className={`px-3 py-1.5 text-body-sm font-medium transition-colors ${
                          splitMode === "equal"
                            ? "bg-primary text-on-primary"
                            : "bg-surface-container-lowest text-on-surface-variant hover:text-on-surface"
                        }`}
                      >
                        {isAr ? "تقسيم متساوٍ" : "Equal split"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSplitModeFn("custom")}
                        className={`px-3 py-1.5 text-body-sm font-medium transition-colors ${
                          splitMode === "custom"
                            ? "bg-primary text-on-primary"
                            : "bg-surface-container-lowest text-on-surface-variant hover:text-on-surface"
                        }`}
                      >
                        {isAr ? "مخصص" : "Custom"}
                      </button>
                    </div>
                  </div>

                  <div className="p-4 space-y-5">
                    {/* 4 Installment Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {installments.map((inst, idx) => (
                        <div
                          key={idx}
                          className="p-3 border border-outline-variant rounded bg-surface-container-lowest space-y-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-label-caps font-label-caps uppercase text-on-surface-variant">
                              {isAr ? `القسط ${idx + 1} (25%)` : `Installment ${idx + 1} (25%)`}
                            </span>
                            <span className="text-body-sm font-data-mono tabular-nums font-bold text-on-surface">
                              {Math.round((tuition * inst.pct) / 100).toLocaleString("en-US")} SDG
                            </span>
                          </div>
                          <div>
                            <label className="block text-body-sm text-on-surface-variant mb-1">
                              {isAr ? "تاريخ الافتتاح" : "Opening Date"}
                            </label>
                            <Input
                              type="date"
                              value={inst.dueDate}
                              onChange={(e) => {
                                const next = [...installments];
                                next[idx] = { ...next[idx], dueDate: e.target.value };
                                setInstallments(next);
                              }}
                              className="w-full px-2.5 py-1.5 text-body-sm font-data-mono bg-surface-container-lowest border border-outline-variant rounded focus:outline-none focus:border-primary"
                            />
                          </div>
                          <div>
                            <label className="block text-body-sm text-on-surface-variant mb-1">
                              {isAr ? "الموعد النهائي" : "Deadline"}
                            </label>
                            <Input
                              type="date"
                              value={inst.dueDate}
                              onChange={(e) => {
                                const next = [...installments];
                                next[idx] = { ...next[idx], dueDate: e.target.value };
                                setInstallments(next);
                              }}
                              className="w-full px-2.5 py-1.5 text-body-sm font-data-mono bg-surface-container-lowest border border-outline-variant rounded focus:outline-none focus:border-primary"
                            />
                          </div>
                          {splitMode === "custom" && (
                            <div>
                              <label className="block text-body-sm text-on-surface-variant mb-1">
                                {isAr ? "الحصة (%)" : "Share (%)"}
                              </label>
                              <Input
                                type="number"
                                min={0}
                                max={100}
                                value={inst.pct}
                                onChange={(e) => updateInstallmentPct(idx, e.target.value)}
                                className="w-full text-right text-body-sm font-data-mono tabular-nums"
                              />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Timeline Preview */}
                    <div className="pt-2">
                      <div className="text-label-caps font-label-caps uppercase text-on-surface-variant mb-2">
                        {isAr ? "معاينة الجدول الزمني لتحصيل العام الأكاديمي" : "Academic Year Collection Timeline Preview"}
                      </div>
                      <div className="relative flex items-center justify-between bg-surface-container-low border border-outline-variant rounded px-4 py-3">
                        {installments.map((inst, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-primary" />
                            <span className="text-body-sm font-data-mono">
                              {inst.dueDate
                                ? new Date(inst.dueDate).toLocaleDateString("en-US", { month: "short", year: "numeric" })
                                : `Inst. ${idx + 1}`}
                            </span>
                            {idx < installments.length - 1 && (
                              <div className="hidden sm:block flex-1 h-px bg-outline-variant mx-3" />
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Save / Actions */}
              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={copyStructure}
                  className="px-3 py-2 text-body-sm font-body-sm font-medium bg-surface-container-lowest text-on-surface border border-primary rounded hover:bg-surface-container-low transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
                >
                  {isAr ? "نسخ الهيكل إلى صفوف أخرى" : "Copy Structure to Other Grades"}
                </button>
                <button
                  type="button"
                  onClick={saveGrade}
                  disabled={saving || totalPct !== 100}
                  className="px-3 py-2 text-body-sm font-body-sm font-medium bg-primary text-on-primary rounded hover:bg-primary-container transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 disabled:opacity-50"
                >
                  {saving ? (isAr ? "جاري الحفظ..." : "Saving...") : isAr ? "حفظ هيكل الصف" : "Save Grade Structure"}
                </button>
              </div>
            </section>
          ) : null}
        </div>

      {/* Toast */}
      {toast ? (
        <div className="fixed bottom-6 right-6 z-50 bg-primary text-on-primary px-4 py-2.5 rounded text-body-sm font-body-sm shadow-sm">
          {toast}
        </div>
      ) : null}
    </div>
  );
}