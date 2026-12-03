import { apiClient } from "./apiClient";

export type ContractStatus = "issued" | "signed" | "void";

export interface Contract {
  id: string;
  number: string;
  booking_id: string;
  owner_id: string;
  customer_id: string;
  vehicle_id: string;
  template_name: string;
  title: string;
  status: ContractStatus;
  body?: string;
  data: Record<string, string>;
  brand: { company: string; color: string };
  extra_fields: { key: string; label: string; value: string }[];
  renter_fields: { key: string; label: string; value: string | null }[];
  signed_name: string | null;
  signed_at: string | null;
  void_reason: string | null;
  voided_at: string | null;
  created_at: string;
}

export type SectionKind = "text" | "list";
export interface TemplateSection {
  heading: string;
  kind: SectionKind;
  text?: string;
  items?: string[];
}
export interface CustomField {
  key: string; // cf_…
  label: string;
  mode: "fixed" | "renter"; // fixed: value set in the template · renter: filled in when signing
  value: string;
}
export interface TemplateInput {
  name: string;
  title: string;
  intro: string;
  sections: TemplateSection[];
  custom_fields: CustomField[];
}
export interface ContractTemplate extends TemplateInput {
  id: string;
  is_default: boolean;
  updated_at: string;
}

export interface Placeholder {
  key: string;
  label: string;
  sample: string;
}

const ok = <T,>(res: any, msg: string): T => {
  if (!res?.success) throw new Error(res?.message || msg);
  return res.data as T;
};

export const contractApi = {
  placeholders: async () => ok<Placeholder[]>(await apiClient.get("/contracts/placeholders"), "Could not load fields"),
  templates: async () => ok<ContractTemplate[]>(await apiClient.get("/contracts/templates"), "Could not load templates"),
  createTemplate: async (t: TemplateInput) => ok<ContractTemplate>(await apiClient.post("/contracts/templates", t), "Could not create template"),
  updateTemplate: async (id: string, t: TemplateInput) => ok<ContractTemplate>(await apiClient.put(`/contracts/templates/${id}`, t), "Could not save template"),
  setDefault: async (id: string) => ok<null>(await apiClient.post(`/contracts/templates/${id}/default`), "Could not set default"),
  deleteTemplate: async (id: string) => ok<null>(await apiClient.delete(`/contracts/templates/${id}`), "Could not delete template"),

  list: async (status?: ContractStatus) =>
    ok<{ contracts: Contract[]; counts: Partial<Record<ContractStatus, number>> }>(await apiClient.get(`/contracts${status ? `?status=${status}` : ""}`), "Could not load contracts"),
  get: async (id: string) => ok<Contract>(await apiClient.get(`/contracts/${id}`), "Could not load contract"),
  forBooking: async (bookingId: string) => ok<Contract | null>(await apiClient.get(`/contracts/booking/${bookingId}`), "Could not load contract"),
  create: async (bookingId: string, templateId?: string) => ok<Contract>(await apiClient.post("/contracts", { bookingId, templateId }), "Could not create contract"),
  sign: async (id: string, name: string, fields: Record<string, string> = {}) =>
    ok<Contract>(await apiClient.post(`/contracts/${id}/sign`, { name, agree: true, fields }), "Could not sign contract"),
  void: async (id: string, reason?: string) => ok<Contract>(await apiClient.post(`/contracts/${id}/void`, { reason }), "Could not void contract"),
};

/** Same substitution rule as the server: known {{keys}} are replaced, unknown ones stay visible. */
export const renderTemplate = (body: string, values: Record<string, string>) =>
  body.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/g, (m, key) => (key in values ? values[key] || "—" : m));

/** Same layout as the server (backend/utils/contracts.js → templateToBody). */
export const templateToBody = (t: Pick<TemplateInput, "title" | "intro" | "sections">) => {
  const out = [`# ${t.title || "Rental Agreement"}`, ""];
  if (t.intro?.trim()) out.push(t.intro.trim(), "");
  t.sections.forEach((s, i) => {
    out.push(`## ${i + 1}. ${s.heading || "Section"}`);
    if (s.kind === "list") (s.items || []).filter((x) => x.trim()).forEach((x) => out.push(`- ${x.replace(/\n+/g, " ")}`));
    else out.push((s.text || "").trim());
    out.push("");
  });
  return out.join("\n").trim();
};

/* --------------------------------------------------------- brand colour */

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrastOnWhite = (hex: string) => 1.05 / (luminance(hex) + 0.05);

/** Brand colour adjusted (darkened if needed) so text in it stays readable on white paper. */
export const readableBrand = (hex?: string) => {
  let c = /^#[0-9a-f]{6}$/i.test(hex || "") ? hex!.toLowerCase() : "#161616";
  for (let i = 0; i < 20 && contrastOnWhite(c) < 4.5; i++) {
    c = "#" + [1, 3, 5].map((j) => Math.round(parseInt(c.slice(j, j + 2), 16) * 0.88).toString(16).padStart(2, "0")).join("");
  }
  return c;
};
/** Text colour to put on top of a brand-coloured bar. */
export const onBrand = (hex?: string) => (luminance(/^#[0-9a-f]{6}$/i.test(hex || "") ? hex! : "#161616") > 0.45 ? "#141414" : "#ffffff");

export const contractLink = (id: string) => `${window.location.origin}/contracts/${id}`;

/** WhatsApp link that sends the contract to the customer. */
export const whatsappContract = (c: Contract) => {
  const digits = String(c.data?.customer_phone || "").replace(/[^\d]/g, "");
  const phone = digits.startsWith("0") ? `250${digits.slice(1)}` : digits;
  const text = [
    `Hello ${c.data?.customer_name || ""}, your booking of the ${c.data?.vehicle} (${c.data?.start_date} – ${c.data?.end_date}) is confirmed.`,
    `Please read and sign your rental contract ${c.number} before pick-up:`,
    contractLink(c.id),
  ].join("\n");
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
};
