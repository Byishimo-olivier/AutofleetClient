import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Eye, EyeOff, KeyRound, Moon, Save, ShieldCheck } from "lucide-react";
import { apiClient } from "@/services/apiClient";
import { useSettings } from "@/contexts/SettingContxt";
import { errorText } from "@/services/ownerService";
import { Button, Field, fieldCls, fmtDate, initials, Page, PageHeader, Panel, Skeleton, Tabs, Toggle } from "@/components/dashboard/kit";
import { authService } from "@/services/authService";
import TemplateManager from "@/components/contracts/TemplateManager";

const ROLE_LABEL: Record<string, string> = { owner: "Vehicle owner", customer: "Customer", admin: "Administrator" };
const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "fr", label: "Français" },
  { value: "rw", label: "Kinyarwanda" },
  { value: "sw", label: "Kiswahili" },
];

/** Keep the cached user (used by the app shell and nav) in sync after an update. */
const cacheUser = (u: any) => {
  ["user", "autofleet_user"].forEach((k) => {
    try {
      const cur = JSON.parse(localStorage.getItem(k) || "{}");
      localStorage.setItem(k, JSON.stringify({ ...cur, ...u }));
    } catch {
      localStorage.setItem(k, JSON.stringify(u));
    }
  });
  window.dispatchEvent(new Event("storage"));
};

const ProfilePage: React.FC = () => {
  const { settings, updateSetting } = useSettings();
  const [user, setUser] = useState<any>(null);
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", phone: "" });
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwSaving, setPwSaving] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [params, setParams] = useSearchParams();
  const role = user?.role || (authService.getCurrentUser() as any)?.role;
  const canTemplate = role === "owner" || role === "admin";
  const tab = canTemplate && params.get("tab") === "contracts" ? "contracts" : "account";

  useEffect(() => {
    apiClient
      .get<any>("/auth/profile")
      .then((r) => {
        if (!r.success) throw new Error(r.message);
        setUser(r.data);
        setForm({ firstName: r.data.first_name || "", lastName: r.data.last_name || "", email: r.data.email || "", phone: r.data.phone || "" });
      })
      .catch((e) => toast.error(errorText(e, "We couldn't load your profile.")));
  }, []);

  const dirty =
    user &&
    (form.firstName !== (user.first_name || "") || form.lastName !== (user.last_name || "") || form.email !== (user.email || "") || form.phone !== (user.phone || ""));

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim()) return toast.error("First and last name are required.");
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return toast.error("Enter a valid email address.");
    setSaving(true);
    try {
      const r = await apiClient.put<any>("/auth/profile", {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
      });
      if (!r.success) throw new Error(r.message);
      setUser(r.data);
      cacheUser(r.data);
      toast.success("Profile saved.");
    } catch (err) {
      toast.error(errorText(err, "Your profile couldn't be saved."));
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.next.length < 6) return toast.error("Use at least 6 characters for the new password.");
    if (pw.next !== pw.confirm) return toast.error("The new passwords don't match.");
    setPwSaving(true);
    try {
      const r = await apiClient.put("/auth/change-password", { currentPassword: pw.current, newPassword: pw.next });
      if (!r.success) throw new Error(r.message);
      setPw({ current: "", next: "", confirm: "" });
      toast.success("Password updated.");
    } catch (err) {
      toast.error(errorText(err, "Password couldn't be changed."));
    } finally {
      setPwSaving(false);
    }
  };

  const pref = (key: string, label: string, hint: string) => (
    <li className="flex items-center justify-between gap-4 py-3">
      <div>
        <p className="text-[13px] font-medium">{label}</p>
        <p className="text-[12px] text-muted-foreground">{hint}</p>
      </div>
      <Toggle checked={!!(settings as any)?.[key]} onChange={(v) => updateSetting(key, v)} label={label} />
    </li>
  );

  return (
    <Page className="max-w-[1100px]">
      <PageHeader
        title="Profile & settings"
        subtitle={tab === "contracts" ? "Templates for the rental contracts you send customers." : "Your details, password and preferences."}
        actions={
          canTemplate ? (
            <Tabs<"account" | "contracts">
              label="Settings section"
              value={tab}
              onChange={(v) => setParams(v === "contracts" ? { tab: "contracts" } : {}, { replace: true })}
              options={[
                { value: "account", label: "Account" },
                { value: "contracts", label: "Contract templates" },
              ]}
            />
          ) : null
        }
      />

      {tab === "contracts" ? (
        <TemplateManager />
      ) : (
      <div className="grid gap-3 lg:grid-cols-[300px_minmax(0,1fr)]">
        <Panel className="lg:self-start">
          {!user ? (
            <Skeleton className="h-40" />
          ) : (
            <div className="flex flex-col items-center text-center">
              <span className="grid size-20 place-items-center rounded-full bg-foreground text-[24px] font-semibold text-background">{initials(user.first_name, user.last_name)}</span>
              <p className="mt-3 text-[16px] font-semibold">
                {user.first_name} {user.last_name}
              </p>
              <p className="text-[12.5px] text-muted-foreground">{user.email}</p>
              <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-[11.5px] font-medium">
                <ShieldCheck className="size-3.5" /> {ROLE_LABEL[user.role] || user.role}
              </span>
              <dl className="mt-5 w-full divide-y divide-border border-t border-border text-[12.5px]">
                <div className="flex justify-between py-2.5">
                  <dt className="text-muted-foreground">Member since</dt>
                  <dd>{fmtDate(user.created_at, { month: "long", year: "numeric" })}</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-muted-foreground">Last sign-in</dt>
                  <dd>{user.last_login ? fmtDate(user.last_login, { day: "numeric", month: "short" }) : "—"}</dd>
                </div>
              </dl>
            </div>
          )}
        </Panel>

        <div className="space-y-3">
          <Panel title="Personal details" description="Customers see your first name and phone on bookings.">
            <form onSubmit={saveProfile} className="grid gap-3 sm:grid-cols-2">
              <Field label="First name">
                <input className={fieldCls} value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} autoComplete="given-name" disabled={!user} />
              </Field>
              <Field label="Last name">
                <input className={fieldCls} value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} autoComplete="family-name" disabled={!user} />
              </Field>
              <Field label="Email">
                <input className={fieldCls} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" disabled={!user} />
              </Field>
              <Field label="Phone (WhatsApp)" hint="Used by customers to reach you about a booking.">
                <input className={fieldCls} type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} autoComplete="tel" placeholder="0788 123 456" disabled={!user} />
              </Field>
              <div className="flex justify-end sm:col-span-2">
                <Button type="submit" variant="primary" icon={Save} loading={saving} disabled={!dirty}>
                  Save changes
                </Button>
              </div>
            </form>
          </Panel>

          <Panel title="Password" description="Use at least 6 characters.">
            <form onSubmit={savePassword} className="grid gap-3 sm:grid-cols-3">
              <Field label="Current password">
                <input className={fieldCls} type={showPw ? "text" : "password"} value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" />
              </Field>
              <Field label="New password">
                <input className={fieldCls} type={showPw ? "text" : "password"} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" />
              </Field>
              <Field label="Confirm new password">
                <input className={fieldCls} type={showPw ? "text" : "password"} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" />
              </Field>
              <div className="flex items-center justify-between gap-2 sm:col-span-3">
                <Button variant="ghost" size="sm" icon={showPw ? EyeOff : Eye} onClick={() => setShowPw((s) => !s)}>
                  {showPw ? "Hide" : "Show"} passwords
                </Button>
                <Button type="submit" variant="primary" icon={KeyRound} loading={pwSaving} disabled={!pw.current || !pw.next || !pw.confirm}>
                  Update password
                </Button>
              </div>
            </form>
          </Panel>

          <Panel title="Preferences" description="Saved to your account and applied on every device." bodyClassName="!pt-1">
            <ul className="divide-y divide-border">
              <li className="flex items-center justify-between gap-4 py-3">
                <div className="flex items-center gap-2.5">
                  <Moon className="size-4 text-muted-foreground" />
                  <div>
                    <p className="text-[13px] font-medium">Dark mode</p>
                    <p className="text-[12px] text-muted-foreground">Easier on the eyes at night.</p>
                  </div>
                </div>
                <Toggle checked={!!settings?.darkMode} onChange={(v) => updateSetting("darkMode", v)} label="Dark mode" />
              </li>
              <li className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="text-[13px] font-medium">Language</p>
                  <p className="text-[12px] text-muted-foreground">Applied to screens that are translated.</p>
                </div>
                <select className={`${fieldCls} !w-40`} value={settings?.language || "en"} onChange={(e) => updateSetting("language", e.target.value)} aria-label="Language">
                  {LANGUAGES.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </li>
              {pref("showChatBot", "Chat assistant", "Show the help assistant in the corner of the screen.")}
            </ul>
          </Panel>
        </div>
      </div>
      )}
    </Page>
  );
};

export default ProfilePage;
