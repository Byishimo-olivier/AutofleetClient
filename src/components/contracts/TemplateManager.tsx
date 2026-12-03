import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Copy, FileText, List, Pencil, Pilcrow, Plus, Star, Trash2, X } from "lucide-react";
import { useSettings } from "@/contexts/SettingContxt";
import {
  contractApi,
  onBrand,
  readableBrand,
  renderTemplate,
  templateToBody,
  type ContractTemplate,
  type CustomField,
  type Placeholder,
  type TemplateInput,
  type TemplateSection,
} from "@/services/contractService";
import { errorText } from "@/services/ownerService";
import { Button, Empty, Field, fieldCls, fmtDate, Modal, Panel, Skeleton, Tabs, Toggle } from "@/components/dashboard/kit";
import ContractText from "./ContractText";

/* ------------------------------------------------------------- helpers */

const SWATCHES = ["#161616", "#1e3a8a", "#0f766e", "#15803d", "#b45309", "#c2410c", "#b91c1c", "#9d174d", "#6d28d9", "#334155"];

const STARTER: TemplateInput = {
  name: "",
  title: "Vehicle Rental Agreement",
  intro: 'This agreement is made between {{company_name}}, represented by {{owner_name}} ("the Owner"), and {{customer_name}} ("the Renter").',
  sections: [
    { heading: "Vehicle", kind: "text", text: "{{vehicle}} ({{vehicle_year}}), registration {{plate}}." },
    { heading: "Rental period", kind: "text", text: "From {{start_date}} to {{end_date}} ({{days}} days). Pick-up at {{pickup_location}}." },
    { heading: "Price", kind: "text", text: "Total {{total}} ({{daily_rate}} per day)." },
    { heading: "Rules", kind: "list", items: [""] },
  ],
  custom_fields: [],
};

const newKey = (label: string) =>
  `cf_${(label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24) || "field")}_${Math.random().toString(36).slice(2, 6)}`;

/* The editor shows fields as readable [Customer name] tags and stores them as {{customer_name}}. */
interface EditorCtx {
  toFriendly: (t: string) => string;
  toTokens: (t: string) => string;
  setActive: (a: { el: HTMLInputElement | HTMLTextAreaElement; insert: (label: string) => void } | null) => void;
}
const Ctx = createContext<EditorCtx | null>(null);

const FieldText: React.FC<{ value: string; onChange: (v: string) => void; multiline?: boolean; placeholder?: string; label: string; rows?: number }> = ({
  value,
  onChange,
  multiline,
  placeholder,
  label,
  rows = 3,
}) => {
  const ctx = useContext(Ctx)!;
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const latest = useRef(onChange);
  latest.current = onChange; // always call the newest onChange from the insert callback
  const friendly = ctx.toFriendly(value);
  const register = () =>
    ref.current &&
    ctx.setActive({
      el: ref.current,
      insert: (fieldLabel) => {
        const el = ref.current!;
        const tag = `[${fieldLabel}]`;
        const current = el.value; // read live text — the closure may be older than the last keystroke
        const start = el.selectionStart ?? current.length;
        const end = el.selectionEnd ?? current.length;
        const next = current.slice(0, start) + tag + current.slice(end);
        latest.current(ctx.toTokens(next));
        requestAnimationFrame(() => {
          el.focus();
          el.setSelectionRange(start + tag.length, start + tag.length);
        });
      },
    });
  const common = {
    ref,
    value: friendly,
    placeholder,
    "aria-label": label,
    onFocus: register,
    onSelect: register,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(ctx.toTokens(e.target.value)),
  };
  return multiline ? <textarea {...common} rows={rows} className={`${fieldCls} h-auto resize-y py-2 leading-relaxed`} /> : <input {...common} className={fieldCls} />;
};

/* --------------------------------------------------------------- brand */

const BrandPanel: React.FC = () => {
  const { settings, updateSetting } = useSettings();
  const s = settings as any;
  const [company, setCompany] = useState<string>(s?.contractCompany || "");
  const [color, setColor] = useState<string>(s?.contractColor || "#161616");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    setCompany(s?.contractCompany || "");
    setColor(s?.contractColor || "#161616");
  }, [s?.contractCompany, s?.contractColor]);

  const pick = (c: string) => {
    setColor(c);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => updateSetting("contractColor", c), 350);
  };
  const shown = company.trim() || "Your company name";

  return (
    <Panel title="Your brand on contracts" description="Contracts carry your company name and colour, so they look like they come from your business.">
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Field label="Company name" hint="Leave empty to use your own name.">
            <input
              className={fieldCls}
              value={company}
              maxLength={80}
              onChange={(e) => setCompany(e.target.value)}
              onBlur={() => company !== (s?.contractCompany || "") && updateSetting("contractCompany", company.trim())}
              placeholder="e.g. Uwase Car Rentals"
            />
          </Field>
          <div>
            <p className="mb-1.5 text-[12px] font-medium">Brand colour</p>
            <div className="flex flex-wrap items-center gap-2">
              {SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => pick(c)}
                  aria-label={`Use colour ${c}`}
                  aria-pressed={color.toLowerCase() === c}
                  className={`size-8 rounded-full ring-offset-2 ring-offset-card transition ${color.toLowerCase() === c ? "ring-2 ring-foreground" : "hover:scale-105"}`}
                  style={{ background: c }}
                />
              ))}
              <label className="relative ml-1 flex h-8 cursor-pointer items-center gap-2 rounded-full border border-border pl-1 pr-3 text-[12px]">
                <input type="color" value={color} onChange={(e) => pick(e.target.value)} className="size-6 cursor-pointer rounded-full border-0 bg-transparent p-0" aria-label="Pick any colour" />
                <span className="font-mono uppercase">{color}</span>
              </label>
            </div>
            {readableBrand(color) !== color.toLowerCase() && (
              <p className="mt-2 text-[11.5px] text-muted-foreground">Light colour — headings use a slightly darker shade so they stay readable.</p>
            )}
          </div>
        </div>

        {/* mini preview */}
        <div className="overflow-hidden rounded-[8px] border border-border bg-white text-[#141414]" aria-hidden="true">
          <div className="flex items-center justify-between px-4 py-2.5" style={{ background: color, color: onBrand(color) }}>
            <span className="text-[12px] font-bold uppercase tracking-[0.1em]">{shown}</span>
            <span className="text-[11px] opacity-80">AF-2026-0042</span>
          </div>
          <div className="px-4 py-3">
            <p className="text-[15px] font-semibold" style={{ color: readableBrand(color) }}>
              Vehicle Rental Agreement
            </p>
            <p className="mt-2 text-[11.5px] font-semibold" style={{ color: readableBrand(color) }}>
              1. Vehicle
            </p>
            <p className="text-[11.5px] text-neutral-600">Toyota RAV4 (2021), registration RAD 482 C.</p>
          </div>
        </div>
      </div>
    </Panel>
  );
};

/* --------------------------------------------------------------- editor */

const TemplateEditor: React.FC<{
  initial: TemplateInput & { id?: string };
  builtins: Placeholder[];
  onClose: () => void;
  onSaved: () => void;
}> = ({ initial, builtins, onClose, onSaved }) => {
  const { settings } = useSettings();
  const brand = { company: (settings as any)?.contractCompany || "Uwase Car Rentals", color: (settings as any)?.contractColor || "#161616" };
  const [t, setT] = useState<TemplateInput>(() => JSON.parse(JSON.stringify(initial)));
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState<"edit" | "preview">("edit");
  const active = useRef<{ el: HTMLInputElement | HTMLTextAreaElement; insert: (label: string) => void } | null>(null);

  // label <-> key maps (built-ins + this template's extra fields)
  const labels = useMemo(() => {
    const m: Record<string, string> = {};
    builtins.forEach((b) => (m[b.key] = b.label));
    t.custom_fields.forEach((f) => f.label.trim() && (m[f.key] = f.label.trim()));
    return m;
  }, [builtins, t.custom_fields]);
  const byLabel = useMemo(() => Object.fromEntries(Object.entries(labels).map(([k, l]) => [l.toLowerCase(), k])), [labels]);
  const ctx = useMemo<EditorCtx>(
    () => ({
      toFriendly: (s) => String(s || "").replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/g, (m, k) => (labels[k] ? `[${labels[k]}]` : m)),
      toTokens: (s) => String(s || "").replace(/\[([^[\]\n]{1,60})\]/g, (m, l) => (byLabel[l.trim().toLowerCase()] ? `{{${byLabel[l.trim().toLowerCase()]}}}` : m)),
      setActive: (a) => (active.current = a),
    }),
    [labels, byLabel]
  );

  const insert = (label: string) => {
    if (!active.current || !document.body.contains(active.current.el)) return toast("Click inside a text box first, then pick a field.");
    active.current.insert(label);
  };

  /* sections */
  const setSection = (i: number, patch: Partial<TemplateSection>) => setT((cur) => ({ ...cur, sections: cur.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const moveSection = (i: number, dir: -1 | 1) =>
    setT((cur) => {
      const s = [...cur.sections];
      const j = i + dir;
      if (j < 0 || j >= s.length) return cur;
      [s[i], s[j]] = [s[j], s[i]];
      return { ...cur, sections: s };
    });
  const removeSection = (i: number) => setT((cur) => ({ ...cur, sections: cur.sections.filter((_, j) => j !== i) }));
  const addSection = () => setT((cur) => ({ ...cur, sections: [...cur.sections, { heading: "", kind: "text", text: "" }] }));

  /* extra fields */
  const setField = (i: number, patch: Partial<CustomField>) => setT((cur) => ({ ...cur, custom_fields: cur.custom_fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) }));
  const addField = () => setT((cur) => ({ ...cur, custom_fields: [...cur.custom_fields, { key: newKey(""), label: "", mode: "fixed", value: "" }] }));
  const removeField = (i: number) =>
    setT((cur) => {
      const key = cur.custom_fields[i].key;
      const strip = (s?: string) => (s || "").replace(new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, "g"), "");
      return {
        ...cur,
        intro: strip(cur.intro),
        sections: cur.sections.map((s) => ({ ...s, text: s.text !== undefined ? strip(s.text) : s.text, items: s.items?.map(strip) })),
        custom_fields: cur.custom_fields.filter((_, j) => j !== i),
      };
    });

  /* preview values */
  const preview = useMemo(() => {
    const values: Record<string, string> = Object.fromEntries(builtins.map((b) => [b.key, b.sample]));
    values.company_name = brand.company;
    t.custom_fields.filter((f) => f.mode === "fixed").forEach((f) => (values[f.key] = f.value || `[${f.label || "value"}]`));
    const blanks = Object.fromEntries(t.custom_fields.filter((f) => f.mode === "renter").map((f) => [f.key, f.label || "to be filled in"]));
    return { body: renderTemplate(templateToBody(t), values), blanks };
  }, [t, builtins, brand.company]);

  const validate = (): string | null => {
    if (!t.name.trim()) return "Give the template a name.";
    if (!t.title.trim()) return "Give the contract a title.";
    if (!t.sections.some((s) => s.heading.trim() || s.text?.trim() || s.items?.some((x) => x.trim()))) return "Add at least one section.";
    const seen = new Set(builtins.map((b) => b.label.toLowerCase()));
    for (const f of t.custom_fields) {
      const l = f.label.trim().toLowerCase();
      if (!l) return "Every extra field needs a name.";
      if (seen.has(l)) return `The field name "${f.label}" is already used.`;
      seen.add(l);
      if (f.mode === "fixed" && !f.value.trim()) return `Enter a value for "${f.label}".`;
    }
    return null;
  };

  const save = async () => {
    const problem = validate();
    if (problem) return toast.error(problem);
    setSaving(true);
    const payload: TemplateInput = {
      name: t.name.trim(),
      title: t.title.trim(),
      intro: t.intro,
      sections: t.sections.map((s) => (s.kind === "list" ? { heading: s.heading, kind: "list", items: (s.items || []).filter((x) => x.trim()) } : { heading: s.heading, kind: "text", text: s.text || "" })),
      custom_fields: t.custom_fields.map((f) => ({ ...f, label: f.label.trim(), value: f.mode === "fixed" ? f.value.trim() : "" })),
    };
    try {
      if (initial.id) await contractApi.updateTemplate(initial.id, payload);
      else await contractApi.createTemplate(payload);
      toast.success(initial.id ? "Template saved. New contracts will use it." : "Template created.");
      onSaved();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  const chips = [...builtins.map((b) => ({ label: b.label, custom: false })), ...t.custom_fields.filter((f) => f.label.trim()).map((f) => ({ label: f.label.trim(), custom: true }))];

  return (
    <Modal
      size="xl"
      open
      onClose={() => !saving && onClose()}
      title={initial.id ? "Edit contract template" : "New contract template"}
      description="Contracts already sent keep the version they were created with."
      footer={
        <>
          <Button onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" loading={saving} onClick={save}>
            Save template
          </Button>
        </>
      }
    >
      <Ctx.Provider value={ctx}>
        <div className="mb-3 lg:hidden">
          <Tabs<"edit" | "preview">
            label="Editor view"
            value={view}
            onChange={setView}
            options={[
              { value: "edit", label: "Edit" },
              { value: "preview", label: "Preview" },
            ]}
          />
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
          {/* ---------------- form */}
          <div className={`space-y-5 ${view === "preview" ? "hidden lg:block" : ""}`}>
            {/* insert bar */}
            <div className="sticky top-0 z-10 -mx-1 rounded-[8px] border border-border bg-background/95 p-2.5 backdrop-blur">
              <p className="mb-1.5 text-[11.5px] text-muted-foreground">Click in a text box, then click a field to add it — it's filled in for each booking.</p>
              <div className="flex max-h-[84px] flex-wrap gap-1.5 overflow-y-auto">
                {chips.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insert(c.label)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11.5px] transition hover:border-foreground/50 ${c.custom ? "border-foreground/30 bg-muted font-medium" : "border-border"}`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <section className="grid gap-3 sm:grid-cols-2">
              <Field label="Template name" hint="Only you see this.">
                <input className={fieldCls} value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} placeholder="e.g. Weekend rentals" maxLength={120} />
              </Field>
              <Field label="Contract title" hint="Printed at the top of the contract.">
                <input className={fieldCls} value={t.title} onChange={(e) => setT({ ...t, title: e.target.value })} placeholder="Vehicle Rental Agreement" maxLength={160} />
              </Field>
            </section>

            <Field label="Introduction" hint="Who the agreement is between. Optional.">
              <FieldText multiline label="Introduction" value={t.intro} onChange={(v) => setT((cur) => ({ ...cur, intro: v }))} placeholder="This agreement is made between…" />
            </Field>

            {/* sections */}
            <div>
              <p className="mb-2 text-[12px] font-medium">Sections</p>
              <ol className="space-y-3">
                {t.sections.map((s, i) => (
                  <li key={i} className="rounded-[8px] border border-border p-3">
                    <div className="flex items-center gap-2">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold tabular-nums">{i + 1}</span>
                      <input className={`${fieldCls} font-medium`} value={s.heading} onChange={(e) => setSection(i, { heading: e.target.value })} placeholder="Section heading, e.g. Fuel policy" aria-label={`Section ${i + 1} heading`} />
                      <div className="flex shrink-0">
                        <Button size="sm" variant="ghost" icon={ArrowUp} disabled={i === 0} onClick={() => moveSection(i, -1)} aria-label="Move up" />
                        <Button size="sm" variant="ghost" icon={ArrowDown} disabled={i === t.sections.length - 1} onClick={() => moveSection(i, 1)} aria-label="Move down" />
                        <Button size="sm" variant="ghost" icon={Trash2} className="hover:text-destructive" onClick={() => removeSection(i)} aria-label="Remove section" />
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2 pl-8">
                      <Tabs<"text" | "list">
                        label="Section style"
                        value={s.kind}
                        onChange={(k) =>
                          setSection(
                            i,
                            k === "list"
                              ? { kind: "list", items: s.items?.length ? s.items : (s.text || "").split(/\n+/).filter(Boolean).concat(s.text ? [] : [""]) }
                              : { kind: "text", text: s.text ?? (s.items || []).filter(Boolean).join("\n") }
                          )
                        }
                        options={[
                          { value: "text", label: "Paragraph" },
                          { value: "list", label: "Bullet points" },
                        ]}
                      />
                    </div>
                    <div className="mt-2.5 pl-8">
                      {s.kind === "list" ? (
                        <div className="space-y-2">
                          {(s.items || []).map((item, k) => (
                            <div key={k} className="flex items-center gap-2">
                              <span className="size-1.5 shrink-0 rounded-full bg-foreground" />
                              <div className="flex-1">
                                <FieldText label={`Point ${k + 1}`} value={item} onChange={(v) => setSection(i, { items: (s.items || []).map((x, n) => (n === k ? v : x)) })} placeholder="e.g. Return the car with a full tank" />
                              </div>
                              <Button size="sm" variant="ghost" icon={X} onClick={() => setSection(i, { items: (s.items || []).filter((_, n) => n !== k) })} aria-label="Remove point" />
                            </div>
                          ))}
                          <Button size="sm" variant="ghost" icon={Plus} onClick={() => setSection(i, { items: [...(s.items || []), ""] })}>
                            Add point
                          </Button>
                        </div>
                      ) : (
                        <FieldText multiline label={`Section ${i + 1} text`} value={s.text || ""} onChange={(v) => setSection(i, { text: v })} placeholder="Write this part of the agreement…" />
                      )}
                    </div>
                  </li>
                ))}
              </ol>
              <Button className="mt-3" icon={Plus} onClick={addSection}>
                Add section
              </Button>
            </div>

            {/* extra fields */}
            <div className="rounded-[8px] border border-dashed border-border p-3">
              <p className="text-[12px] font-medium">Extra fields</p>
              <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                Missing something? Add your own fields — e.g. <em>Deposit</em> or <em>Mileage limit</em> (you set the value), or <em>Driver's licence number</em> (the renter fills it in when signing).
              </p>
              <div className="mt-3 space-y-2">
                {t.custom_fields.map((f, i) => (
                  <div key={f.key} className="grid items-start gap-2 sm:grid-cols-[1.2fr_1fr_1.2fr_auto]">
                    <input className={fieldCls} value={f.label} onChange={(e) => setField(i, { label: e.target.value })} placeholder="Field name, e.g. Deposit" maxLength={60} aria-label="Field name" />
                    <select className={fieldCls} value={f.mode} onChange={(e) => setField(i, { mode: e.target.value as CustomField["mode"] })} aria-label="Who fills it in">
                      <option value="fixed">Set by me</option>
                      <option value="renter">Renter fills in</option>
                    </select>
                    {f.mode === "fixed" ? (
                      <input className={fieldCls} value={f.value} onChange={(e) => setField(i, { value: e.target.value })} placeholder="Value, e.g. RWF 100,000" maxLength={200} aria-label={`${f.label || "Field"} value`} />
                    ) : (
                      <p className="flex h-9 items-center text-[12px] text-muted-foreground">Asked when the renter signs</p>
                    )}
                    <Button size="sm" variant="ghost" icon={Trash2} className="mt-0.5 hover:text-destructive" onClick={() => removeField(i)} aria-label="Remove field" />
                  </div>
                ))}
              </div>
              <Button size="sm" className="mt-3" icon={Plus} onClick={addField}>
                Add field
              </Button>
            </div>
          </div>

          {/* ---------------- preview */}
          <div className={view === "edit" ? "hidden lg:block" : ""}>
            <div className="lg:sticky lg:top-0">
              <p className="mb-1.5 text-[12px] font-medium">Preview with a sample booking</p>
              <div className="max-h-[68vh] overflow-y-auto rounded-[8px] border border-border bg-white text-[#141414] shadow-sm">
                <div className="flex items-center justify-between px-5 py-3" style={{ background: brand.color, color: onBrand(brand.color) }}>
                  <span className="text-[12px] font-bold uppercase tracking-[0.1em]">{brand.company}</span>
                  <span className="text-[11px] opacity-80">AF-2026-0042</span>
                </div>
                <div className="px-6 py-5">
                  <ContractText text={preview.body} accent={readableBrand(brand.color)} blanks={preview.blanks} />
                  {t.custom_fields.some((f) => f.mode === "renter") && (
                    <div className="mt-5 border-t border-neutral-200 pt-3 text-[12px] text-neutral-500">
                      The renter will be asked for: {t.custom_fields.filter((f) => f.mode === "renter").map((f) => f.label || "unnamed field").join(", ")}.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </Ctx.Provider>
    </Modal>
  );
};

/* -------------------------------------------------------------- manager */

const TemplateManager: React.FC = () => {
  const { settings, updateSetting } = useSettings();
  const [templates, setTemplates] = useState<ContractTemplate[] | null>(null);
  const [builtins, setBuiltins] = useState<Placeholder[]>([]);
  const [editing, setEditing] = useState<(TemplateInput & { id?: string }) | null>(null);
  const [toDelete, setToDelete] = useState<ContractTemplate | null>(null);
  const autoContract = (settings as any)?.autoContract !== false;

  const load = useCallback(async () => {
    try {
      const [t, f] = await Promise.all([contractApi.templates(), contractApi.placeholders()]);
      setTemplates(t);
      setBuiltins(f);
    } catch (e) {
      toast.error(errorText(e, "We couldn't load your contract templates."));
      setTemplates([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const open = (t?: ContractTemplate, copy = false) => {
    if (!builtins.length) return;
    if (!t) return setEditing({ ...STARTER });
    const { id, name, title, intro, sections, custom_fields } = t;
    setEditing({
      ...(copy ? {} : { id }),
      name: copy ? `${name} (copy)` : name,
      title,
      intro,
      sections,
      // copies get fresh field keys so the two templates stay independent
      custom_fields: custom_fields.map((f) => (copy ? { ...f } : f)),
    });
  };

  const makeDefault = async (t: ContractTemplate) => {
    try {
      await contractApi.setDefault(t.id);
      toast.success(`"${t.name}" is now your default contract.`);
      await load();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    try {
      await contractApi.deleteTemplate(toDelete.id);
      toast.success("Template deleted.");
      setToDelete(null);
      await load();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  return (
    <div className="space-y-3">
      <BrandPanel />

      <Panel title="Automatic contracts">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[13px] font-medium">Create a contract when I confirm a booking</p>
            <p className="text-[12px] text-muted-foreground">Uses your default template and emails the customer a link to sign. Off: create each contract yourself from the booking.</p>
          </div>
          <Toggle checked={autoContract} onChange={(v) => updateSetting("autoContract", v)} label="Create contracts automatically" />
        </div>
      </Panel>

      <Panel
        title="Contract templates"
        description="Fill in the sections once; customer, car, dates and price are added for each booking."
        action={
          <Button variant="primary" size="sm" icon={Plus} onClick={() => open()} disabled={!builtins.length}>
            New template
          </Button>
        }
        bodyClassName="!pt-2"
      >
        {!templates ? (
          <Skeleton className="h-24" />
        ) : templates.length === 0 ? (
          <Empty compact icon={FileText} title="No templates yet" />
        ) : (
          <ul className="divide-y divide-border">
            {templates.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-[6px] bg-muted">
                  <FileText className="size-4 text-muted-foreground" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate text-[13.5px] font-medium">
                    {t.name}
                    {t.is_default && <span className="rounded-full bg-foreground px-2 py-0.5 text-[10.5px] font-medium text-background">Default</span>}
                  </p>
                  <p className="flex flex-wrap items-center gap-x-3 text-[12px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Pilcrow className="size-3" /> {t.sections.length} section{t.sections.length === 1 ? "" : "s"}
                    </span>
                    {t.custom_fields.length > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <List className="size-3" /> {t.custom_fields.length} extra field{t.custom_fields.length === 1 ? "" : "s"}
                      </span>
                    )}
                    <span>Updated {fmtDate(t.updated_at, { day: "numeric", month: "short", year: "numeric" })}</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {!t.is_default && (
                    <Button size="sm" variant="ghost" icon={Star} onClick={() => makeDefault(t)}>
                      Make default
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" icon={Copy} onClick={() => open(t, true)}>
                    Duplicate
                  </Button>
                  <Button size="sm" icon={Pencil} onClick={() => open(t)}>
                    Edit
                  </Button>
                  {templates.length > 1 && (
                    <Button size="sm" variant="ghost" icon={Trash2} className="text-muted-foreground hover:text-destructive" onClick={() => setToDelete(t)} aria-label={`Delete ${t.name}`} />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {editing && (
        <TemplateEditor
          initial={editing}
          builtins={builtins}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}

      <Modal
        size="sm"
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={toDelete ? `Delete "${toDelete.name}"?` : ""}
        footer={
          <>
            <Button onClick={() => setToDelete(null)}>Keep it</Button>
            <Button variant="primary" className="!bg-destructive !text-white" onClick={remove}>
              Delete template
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-muted-foreground">Contracts already created from it are not affected.</p>
      </Modal>
    </div>
  );
};

export default TemplateManager;
