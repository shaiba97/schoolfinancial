"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n/locale-provider";
import { changeAuthPassword, getAuthMe, updateAuthMe } from "@/lib/api/profile";
import { ApiError } from "@/lib/api/client";
import type { AuthMe } from "@/lib/api/types";

function AvatarCircle({ name, photoUrl }: { name: string; photoUrl?: string | null }) {
  const [broken, setBroken] = React.useState(false);
  const src = photoUrl?.trim() ?? "";
  if (src && !broken && /^https?:\/\//i.test(src)) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" onError={() => setBroken(true)} className="size-16 shrink-0 rounded-lg object-cover ring-2 ring-border" />;
  }
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
  return (
    <span aria-hidden className="inline-flex size-16 shrink-0 items-center justify-center rounded-lg bg-secondary text-xl font-semibold text-primary ring-2 ring-border">
      {initials || "?"}
    </span>
  );
}

const TIMEZONES = [
  "(UTC+03:00) Asia/Riyadh",
  "(UTC+04:00) Asia/Dubai",
  "(UTC+00:00) Europe/London",
  "(UTC-05:00) America/New_York",
];

export function ProfileClient() {
  const router = useRouter();
  const { t, locale, setLocale } = useI18n();
  const [me, setMe] = React.useState<AuthMe | null>(null);
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(true);

  // editable fields
  const [fullName, setFullName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [avatarUrl, setAvatarUrl] = React.useState("");
  const [timezone, setTimezone] = React.useState(TIMEZONES[0]);
  const [saving, setSaving] = React.useState(false);
  const [saveStatus, setSaveStatus] = React.useState("Changes to your profile are logged in the institutional audit trail.");

  // password
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showCurrent, setShowCurrent] = React.useState(false);
  const [showNew, setShowNew] = React.useState(false);
  const [showConfirm, setShowConfirm] = React.useState(false);
  const [pwPending, setPwPending] = React.useState(false);
  const [pwDone, setPwDone] = React.useState(false);
  const [pwError, setPwError] = React.useState("");

  const load = React.useCallback(() => {
    getAuthMe()
      .then((m) => {
        setMe(m);
        setFullName(m.fullName ?? "");
        setPhone(m.phone ?? "");
        setAvatarUrl(m.avatarUrl ?? "");
        setError("");
        setLoading(false);
      })
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : t("profile.loadError"));
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  async function handleSignOut() {
    await fetch("/api/session/logout", { method: "POST" }).catch(() => undefined);
    router.push("/login");
    router.refresh();
  }

  function handleRetry() {
    setLoading(true);
    load();
  }

  async function handleSave() {
    if (!me) return;
    if (!fullName.trim()) {
      setSaveStatus("Full name is required.");
      return;
    }
    setSaving(true);
    try {
      const updated = await updateAuthMe({ fullName: fullName.trim(), phone: phone.trim(), avatarUrl: avatarUrl.trim() });
      setMe(updated);
      setSaveStatus("Profile changes saved and recorded in audit log.");
      setTimeout(() => setSaveStatus("Changes to your profile are logged in the institutional audit trail."), 3000);
    } catch (e) {
      setSaveStatus(e instanceof ApiError ? e.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  function handleDiscard() {
    if (!me) return;
    setFullName(me.fullName ?? "");
    setPhone(me.phone ?? "");
    setAvatarUrl(me.avatarUrl ?? "");
    setSaveStatus("Changes discarded.");
  }

  // password strength
  const requirements = [
    { id: "length", test: (v: string) => v.length >= 12 },
    { id: "upper", test: (v: string) => /[A-Z]/.test(v) },
    { id: "lower", test: (v: string) => /[a-z]/.test(v) },
    { id: "number", test: (v: string) => /[0-9]/.test(v) },
    { id: "special", test: (v: string) => /[!@#$%^&*(),.?":{}|<>_\-+=]/.test(v) },
  ];
  const passedCount = requirements.filter((r) => r.test(newPassword)).length;
  const strengthLabel =
    newPassword.length === 0 ? "Not Set" : passedCount <= 2 ? "Weak" : passedCount === 3 ? "Fair" : passedCount === 4 ? "Good" : "Strong";
  const strengthColor =
    newPassword.length === 0 ? "text-muted-foreground" : passedCount <= 2 ? "text-destructive" : passedCount === 3 ? "text-foreground" : "text-secondary";

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPwError("");
    if (newPassword !== confirmPassword) {
      setPwError("Passwords do not match.");
      return;
    }
    setPwPending(true);
    try {
      await changeAuthPassword({ currentPassword, newPassword });
      setPwDone(true);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (cause) {
      setPwError(cause instanceof ApiError ? cause.message : t("profile.passwordError"));
    } finally {
      setPwPending(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (error || !me) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">{t("profile.title")}</h1>
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
          <span>{error || t("profile.notFound")}</span>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleRetry}>{t("common.retry")}</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => void handleSignOut()}>{t("profile.signOut")}</Button>
          </div>
        </div>
      </div>
    );
  }

  const displayName = me.fullName || t("profile.unnamed");

  return (
    <div className="space-y-6">
      {/* page header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-2">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1">Account &amp; Security</div>
          <h1 className="text-2xl font-bold text-foreground">Profile</h1>
          <p className="text-[13px] text-muted-foreground mt-0.5">Manage your institutional identity, regional preferences, and authentication credentials.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-secondary bg-secondary/10 text-[11px] font-bold uppercase tracking-[0.05em] text-secondary">Finance Manager</span>
          <span className="font-mono text-[12px] text-muted-foreground tabular-nums">ID: {me.id}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Personal Information */}
        <section className="lg:col-span-7 bg-card border border-border rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b flex items-center justify-between bg-card">
            <div className="flex items-center gap-2">
              <span className="text-[18px]">🪪</span>
              <h2 className="text-[16px] font-semibold text-foreground">Personal Information</h2>
            </div>
            <span className="text-[11px] text-muted-foreground">Last Login: <span className="font-mono text-[12px] text-foreground tabular-nums">—</span></span>
          </div>
          <form className="p-4 space-y-5" onSubmit={(e) => { e.preventDefault(); void handleSave(); }}>
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b border-border">
              <AvatarCircle name={displayName} photoUrl={me.avatarUrl} />
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[14px] font-semibold text-foreground">{displayName}</span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded border border-secondary bg-secondary/10 text-[11px] font-bold uppercase tracking-[0.05em] text-secondary">Finance Manager</span>
                </div>
                <p className="text-[13px] text-muted-foreground mt-0.5">JPG, PNG or WEBP. Max size 2MB. Displayed on audit logs and approval receipts.</p>
                <div className="flex items-center gap-2 mt-2.5">
                  <Label htmlFor="avatar-url" className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary bg-card text-primary text-[13px] font-medium hover:bg-muted transition-colors">
                    <Pencil size={14} /> Change Photo
                  </Label>
                  <Input id="avatar-url" className="sr-only" value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} placeholder="https://..." />
                  <button type="button" onClick={() => setAvatarUrl("")} className="px-2.5 py-1.5 rounded-lg text-muted-foreground text-[13px] hover:text-destructive hover:bg-destructive/10 transition-colors">Remove</button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <Label htmlFor="full-name" className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1.5">Full Name</Label>
                <Input id="full-name" type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="email" className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1.5">Email Address</Label>
                <Input id="email" type="email" value="" placeholder="Not available in this version" disabled />
              </div>
              <div>
                <Label htmlFor="phone" className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1.5">Phone Number</Label>
                <Input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="font-mono tabular-nums" />
              </div>
              <div>
                <span className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1.5">Interface Language</span>
                <div className="grid grid-cols-2 gap-2 p-1 bg-muted border border-border rounded-lg">
                  <button
                    type="button"
                    onClick={() => setLocale("en")}
                    className={`py-1.5 px-3 rounded text-[13px] font-semibold transition-colors ${locale === "en" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    EN — English
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocale("ar")}
                    className={`py-1.5 px-3 rounded text-[13px] font-semibold transition-colors ${locale === "ar" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    AR — العربية
                  </button>
                </div>
              </div>
              <div>
                <Label htmlFor="timezone" className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1.5">Timezone</Label>
                <select
                  id="timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full px-3 py-2 bg-card border border-border rounded-lg text-[14px] text-foreground focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                >
                  {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
                </select>
              </div>
            </div>
          </form>
        </section>

        {/* Change Password */}
        <section className="lg:col-span-5 bg-card border border-border rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b flex items-center justify-between bg-card">
            <div className="flex items-center gap-2">
              <span className="text-[18px]">🔒</span>
              <h2 className="text-[16px] font-semibold text-foreground">Change Password</h2>
            </div>
            <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">2FA Enabled</span>
          </div>
          {pwDone ? (
            <div className="p-4 space-y-4">
              <p role="status" className="flex items-center gap-2 text-[13px] text-muted-foreground">
                <BadgeCheck size={16} className="text-secondary" /> {t("profile.passwordDone")}
              </p>
              <Button type="button" onClick={() => setPwDone(false)}>{t("common.close")}</Button>
            </div>
          ) : (
            <form className="p-4 space-y-4" onSubmit={(e) => void handlePasswordSubmit(e)}>
              <div>
                <Label htmlFor="current-password" className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1.5">Current Password</Label>
                <div className="relative">
                  <Input id="current-password" type={showCurrent ? "text" : "password"} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="••••••••••••" className="pr-10" />
                  <button type="button" onClick={() => setShowCurrent((s) => !s)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Toggle current password visibility">
                    <span className="text-[16px]">{showCurrent ? "🙈" : "👁"}</span>
                  </button>
                </div>
              </div>
              <div>
                <Label htmlFor="new-password" className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1.5">New Password</Label>
                <div className="relative">
                  <Input id="new-password" type={showNew ? "text" : "password"} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Enter new password" className="pr-10" />
                  <button type="button" onClick={() => setShowNew((s) => !s)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Toggle new password visibility">
                    <span className="text-[16px]">{showNew ? "🙈" : "👁"}</span>
                  </button>
                </div>
              </div>

              {/* strength meter */}
              <div className="p-3 bg-muted border border-border rounded-lg space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground">Password Strength</span>
                  <span className={`text-[11px] font-bold uppercase tracking-[0.05em] ${strengthColor}`}>{strengthLabel}</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 h-1.5">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className={`rounded-full transition-colors ${
                        i < passedCount
                          ? passedCount <= 2
                            ? "bg-destructive"
                            : passedCount === 3
                            ? "bg-primary"
                            : "bg-secondary"
                          : "bg-border"
                      }`}
                    />
                  ))}
                </div>
                <ul className="space-y-1.5 pt-1 text-[13px]">
                  {[
                    { key: "length", label: "Minimum 12 characters", test: (v: string) => v.length >= 12 },
                    { key: "upper", label: "At least one uppercase letter (A–Z)", test: (v: string) => /[A-Z]/.test(v) },
                    { key: "lower", label: "At least one lowercase letter (a–z)", test: (v: string) => /[a-z]/.test(v) },
                    { key: "number", label: "At least one numeric digit (0–9)", test: (v: string) => /[0-9]/.test(v) },
                    { key: "special", label: "At least one special character (!@#$%^&*)", test: (v: string) => /[!@#$%^&*(),.?":{}|<>_\-+=]/.test(v) },
                  ].map((r) => {
                    const ok = r.test(newPassword);
                    return (
                      <li key={r.key} className={`flex items-center gap-2 ${ok ? "text-secondary font-medium" : "text-muted-foreground"}`}>
                        <span className="text-[14px]">{ok ? "✓" : "○"}</span>
                        <span>{r.label}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div>
                <Label htmlFor="confirm-password" className="block text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground mb-1.5">Confirm New Password</Label>
                <div className="relative">
                  <Input id="confirm-password" type={showConfirm ? "text" : "password"} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Re-enter new password" className="pr-10" />
                  <button type="button" onClick={() => setShowConfirm((s) => !s)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Toggle confirm password visibility">
                    <span className="text-[16px]">{showConfirm ? "🙈" : "👁"}</span>
                  </button>
                </div>
                {confirmPassword && (
                  <p className={`text-[13px] mt-1 ${newPassword === confirmPassword ? "text-secondary font-medium" : "text-destructive font-medium"}`}>
                    {newPassword === confirmPassword ? "Passwords match." : "Passwords do not match."}
                  </p>
                )}
              </div>

              {pwError && <p role="alert" className="text-[13px] text-destructive">{pwError}</p>}

              <div className="pt-2">
                <Button type="submit" className="w-full" disabled={pwPending}>
                  {pwPending ? t("common.saving") : t("profile.changePassword")}
                </Button>
              </div>
            </form>
          )}
        </section>
      </div>

      {/* sticky save bar */}
      <div className="sticky bottom-0 z-20 bg-card border-t border-border px-4 py-3 -mx-4 md:mx-0">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-muted-foreground text-[13px]">
            <span className="text-[16px]">ℹ</span>
            <span>{saveStatus}</span>
          </div>
          <div className="flex items-center gap-2.5 self-end sm:self-auto">
            <Button type="button" variant="outline" size="sm" onClick={handleDiscard}>Discard</Button>
            <Button type="button" size="sm" onClick={() => void handleSave()} disabled={saving}>
              {saving ? t("common.saving") : "Save Changes"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
