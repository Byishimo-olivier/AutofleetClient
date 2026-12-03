import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Car, ExternalLink, ImagePlus, LocateFixed, Pause, Pencil, Play, Plus, Search, Sparkles, Star, Trash2, X } from "lucide-react";
import { apiClient } from "@/services/apiClient";
import { aiService } from "@/services/aiService";
import { useSettings } from "@/contexts/SettingContxt";
import { listVehicles, resolveImage, vehicleImages } from "@/services/vehicleService";
import { errorText } from "@/services/ownerService";
import { Button, Empty, ErrorNote, Field, fieldCls, Modal, Page, PageHeader, Skeleton, StatusBadge, Tabs } from "@/components/dashboard/kit";

type StatusKey = "all" | "available" | "rented" | "maintenance" | "inactive";
const TYPES = ["sedan", "suv", "van", "truck"];
const MAX_PHOTOS = 5;
const THIS_YEAR = new Date().getFullYear();

interface FormState {
  make: string;
  model: string;
  year: string;
  type: string;
  plate: string;
  color: string;
  seats: string;
  transmission: string;
  fuel: string;
  listing: "rent" | "sale";
  price: string;
  description: string;
  features: string[];
  address: string;
  lat: string;
  lng: string;
  keptImages: string[]; // raw stored URLs/paths
}

const EMPTY: FormState = {
  make: "",
  model: "",
  year: String(THIS_YEAR - 3),
  type: "sedan",
  plate: "",
  color: "",
  seats: "5",
  transmission: "automatic",
  fuel: "gasoline",
  listing: "rent",
  price: "",
  description: "",
  features: [],
  address: "",
  lat: "",
  lng: "",
  keptImages: [],
};

const statusKey = (v: any): StatusKey | "sold" => String(v.status || "").toLowerCase() as any;
const label = (t: string) => (t === "suv" ? "SUV" : t.charAt(0).toUpperCase() + t.slice(1));
const rawImages = (v: any): string[] => {
  const imgs = v.images;
  if (Array.isArray(imgs)) return imgs.filter(Boolean);
  if (typeof imgs === "string") {
    try {
      const p = JSON.parse(imgs);
      return Array.isArray(p) ? p : [];
    } catch {
      return [];
    }
  }
  return [];
};

const VehiclesManagementPage: React.FC = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { formatPrice } = useSettings();

  const [vehicles, setVehicles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<StatusKey>("all");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<any | null>(null);

  // editor
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [saving, setSaving] = useState(false);
  const [writing, setWriting] = useState(false);
  const [featureInput, setFeatureInput] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const { vehicles } = await listVehicles({ ownerOnly: true, limit: 100 });
      setVehicles(vehicles);
    } catch (e) {
      setError(errorText(e, "We couldn't load your vehicles."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // /Management-vehicles?new=1 opens the editor (used by the dashboard's "Add vehicle")
  useEffect(() => {
    if (params.get("new") === "1") {
      openEditor(null);
      setParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: vehicles.length };
    vehicles.forEach((v) => (c[statusKey(v)] = (c[statusKey(v)] || 0) + 1));
    return c;
  }, [vehicles]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter(
      (v) =>
        (tab === "all" || statusKey(v) === tab) &&
        (!q || `${v.make} ${v.model} ${v.license_plate} ${v.year}`.toLowerCase().includes(q))
    );
  }, [vehicles, tab, search]);

  /* ---------------------------------------------------------- editor */

  function openEditor(v: any | null) {
    setEditing(v);
    setErrors({});
    setFiles([]);
    setFeatureInput("");
    setForm(
      v
        ? {
            make: v.make || "",
            model: v.model || "",
            year: String(v.year || ""),
            type: String(v.type || "sedan").toLowerCase(),
            plate: v.license_plate || v.plate || "",
            color: v.color || "",
            seats: v.seats ? String(v.seats) : "",
            transmission: v.transmission || "automatic",
            fuel: v.fuel_type || "gasoline",
            listing: v.listing_type === "sale" ? "sale" : "rent",
            price: String((v.listing_type === "sale" ? v.selling_price : v.daily_rate) ?? ""),
            description: v.description || "",
            features: Array.isArray(v.features) ? v.features : [],
            address: v.location_address || v.locationAddress || "",
            lat: v.location_lat != null ? String(v.location_lat) : "",
            lng: v.location_lng != null ? String(v.location_lng) : "",
            keptImages: rawImages(v),
          }
        : EMPTY
    );
    setOpen(true);
  }

  const set = <K extends keyof FormState>(k: K, val: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: val }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const addFeature = (raw: string) => {
    const parts = raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    setForm((f) => ({ ...f, features: [...new Set([...f.features, ...parts])].slice(0, 20) }));
    setFeatureInput("");
  };

  const pickFiles = (list: FileList | null) => {
    if (!list) return;
    const room = MAX_PHOTOS - form.keptImages.length - files.length;
    const picked = Array.from(list).filter((f) => f.type.startsWith("image/") && f.size <= 10 * 1024 * 1024);
    if (picked.length < list.length) toast.error("Only images up to 10 MB can be added.");
    if (picked.length > room) toast.error(`You can have up to ${MAX_PHOTOS} photos per car.`);
    setFiles((cur) => [...cur, ...picked.slice(0, Math.max(0, room))]);
  };

  const validate = () => {
    const e: Partial<Record<keyof FormState, string>> = {};
    if (!form.make.trim()) e.make = "Required";
    if (!form.model.trim()) e.model = "Required";
    const y = Number(form.year);
    if (!Number.isInteger(y) || y < 1980 || y > THIS_YEAR + 1) e.year = `Between 1980 and ${THIS_YEAR + 1}`;
    if (!form.plate.trim()) e.plate = "Required";
    if (form.seats && (!Number.isInteger(Number(form.seats)) || Number(form.seats) < 1 || Number(form.seats) > 60)) e.seats = "1 – 60";
    if (!(Number(form.price) > 0)) e.price = form.listing === "rent" ? "Enter a daily price" : "Enter an asking price";
    if ((form.lat && isNaN(Number(form.lat))) || (form.lng && isNaN(Number(form.lng)))) e.lat = "Coordinates must be numbers";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!validate()) return;
    setSaving(true);
    const payload: any = {
      make: form.make.trim(),
      model: form.model.trim(),
      year: Number(form.year),
      type: form.type,
      category: form.type,
      color: form.color.trim() || null,
      seats: form.seats ? Number(form.seats) : null,
      transmission: form.transmission,
      fuel_type: form.fuel,
      fuelType: form.fuel,
      listing_type: form.listing,
      daily_rate: form.listing === "rent" ? Number(form.price) : null,
      selling_price: form.listing === "sale" ? Number(form.price) : null,
      description: form.description.trim() || null,
      features: form.features,
      locationAddress: form.address.trim() || null,
      ...(form.lat && form.lng ? { locationLat: Number(form.lat), locationLng: Number(form.lng) } : {}),
    };
    try {
      let id = editing?.id as string | undefined;
      if (editing) {
        const res = await apiClient.put(`/vehicles/${id}`, { ...payload, licensePlate: form.plate.trim(), images: form.keptImages });
        if (!res.success) throw new Error(res.message);
      } else {
        const res: any = await apiClient.post("/vehicles", { ...payload, licensePlate: form.plate.trim() });
        id = res?.data?.vehicleId;
        if (!res.success || !id) throw new Error(res.message || "The vehicle could not be created.");
      }
      if (files.length && id) {
        const fd = new FormData();
        files.forEach((f) => fd.append("images", f));
        const up: any = await apiClient.post(`/vehicle-images/upload/${id}`, fd);
        if (up && up.success === false) throw new Error(up.message || "Photos could not be uploaded.");
      }
      toast.success(editing ? "Vehicle updated." : "Vehicle submitted — it goes live once an admin approves it.");
      setOpen(false);
      await load();
    } catch (e) {
      toast.error(errorText(e, "Saving failed. Check the details and try again."));
    } finally {
      setSaving(false);
    }
  };

  const writeDescription = async () => {
    if (!form.make || !form.model || !form.year) {
      toast.error("Add the make, model and year first.");
      return;
    }
    setWriting(true);
    try {
      const text = await aiService.generateDescription({ make: form.make, model: form.model, year: form.year, features: form.features.join(", ") });
      if (text) set("description", text);
      else toast.error("The writing assistant is unavailable right now.");
    } catch (e) {
      toast.error(errorText(e, "The writing assistant is unavailable right now."));
    } finally {
      setWriting(false);
    }
  };

  const locate = () => {
    if (!navigator.geolocation) return toast.error("Your browser can't share location.");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        set("lat", p.coords.latitude.toFixed(6));
        set("lng", p.coords.longitude.toFixed(6));
        toast.success("Location added.");
      },
      () => toast.error("Location permission was denied.")
    );
  };

  /* --------------------------------------------------------- actions */

  const toggleMaintenance = async (v: any) => {
    const to = statusKey(v) === "maintenance" ? "available" : "maintenance";
    setBusy(v.id);
    try {
      const res = await apiClient.put(`/vehicles/${v.id}`, { status: to });
      if (!res.success) throw new Error(res.message);
      toast.success(to === "maintenance" ? "Paused — customers can't book it until you resume." : "Back online and bookable.");
      await load();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setBusy(toDelete.id);
    try {
      const res = await apiClient.delete(`/vehicles/${toDelete.id}`);
      if (!res.success) throw new Error(res.message);
      toast.success("Vehicle deleted.");
      setToDelete(null);
      await load();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  /* ------------------------------------------------------------ view */

  const photoCount = form.keptImages.length + files.length;

  return (
    <Page>
      <PageHeader
        title="Vehicles"
        subtitle="Your fleet, prices and availability."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => openEditor(null)}>
            Add vehicle
          </Button>
        }
      />

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Tabs<StatusKey>
          label="Filter vehicles by status"
          value={tab}
          onChange={setTab}
          options={[
            { value: "all", label: "All", count: counts.all || 0 },
            { value: "available", label: "Available", count: counts.available || 0 },
            { value: "rented", label: "Rented", count: counts.rented || 0 },
            { value: "maintenance", label: "Maintenance", count: counts.maintenance || 0 },
            { value: "inactive", label: "Awaiting approval", count: counts.inactive || 0 },
          ]}
        />
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search make, model or plate"
            aria-label="Search vehicles"
            className="h-9 w-full rounded-[6px] border border-transparent bg-card pl-8 pr-3 text-[13px] outline-none placeholder:text-muted-foreground focus:border-foreground/40"
          />
        </div>
      </div>

      {error && (
        <div className="mb-3">
          <ErrorNote message={error} onRetry={() => { setLoading(true); load(); }} />
        </div>
      )}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-[300px] rounded-[8px]" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <section className="rounded-[8px] bg-card">
          <Empty
            icon={Car}
            title={vehicles.length ? "No vehicles match" : "Add your first vehicle"}
            body={vehicles.length ? "Try another filter or search." : "List a car with photos and a daily price. An admin reviews new listings before they go live."}
            action={
              !vehicles.length && (
                <Button variant="primary" icon={Plus} onClick={() => openEditor(null)}>
                  Add vehicle
                </Button>
              )
            }
          />
        </section>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((v) => {
            const s = statusKey(v);
            const img = vehicleImages(v)[0];
            const sale = v.listing_type === "sale";
            return (
              <article key={v.id} className="flex flex-col overflow-hidden rounded-[8px] bg-card">
                <div className="relative aspect-[16/10] bg-muted">
                  {img && <img src={img} alt={`${v.make} ${v.model}`} loading="lazy" className="size-full object-cover" />}
                  <span className="absolute left-3 top-3">
                    <StatusBadge status={s} />
                  </span>
                  {sale && (
                    <span className="absolute right-3 top-3 rounded-full bg-foreground px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-background">
                      For sale
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-[14px] font-semibold">
                        {v.make} {v.model} <span className="font-normal text-muted-foreground">{v.year}</span>
                      </h3>
                      <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
                        {v.license_plate} · {label(String(v.type || "").toLowerCase())} · <span className="capitalize">{v.transmission}</span>
                      </p>
                    </div>
                    <p className="shrink-0 text-right leading-tight">
                      <span className="block text-[14px] font-semibold tabular-nums">{formatPrice(sale ? v.selling_price : v.daily_rate)}</span>
                      <span className="text-[11px] text-muted-foreground">{sale ? "asking" : "per day"}</span>
                    </p>
                  </div>
                  <div className="mt-3 flex items-center gap-4 text-[12px] text-muted-foreground">
                    <span>
                      <span className="font-medium text-foreground tabular-nums">{v.bookings || 0}</span> booking{v.bookings === 1 ? "" : "s"}
                    </span>
                    <span className="flex items-center gap-1">
                      <Star className="size-3.5 fill-star text-star" />
                      {v.reviews ? (
                        <>
                          <span className="font-medium text-foreground">{Number(v.rating).toFixed(1)}</span> ({v.reviews})
                        </>
                      ) : (
                        "No reviews"
                      )}
                    </span>
                  </div>
                  {s === "inactive" && <p className="mt-3 rounded-[6px] bg-muted px-3 py-2 text-[12px] text-muted-foreground">An admin is reviewing this listing. You can still edit it.</p>}
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
                    <Button size="sm" icon={Pencil} onClick={() => openEditor(v)}>
                      Edit
                    </Button>
                    {(s === "available" || s === "maintenance") && (
                      <Button size="sm" icon={s === "maintenance" ? Play : Pause} loading={busy === v.id} onClick={() => toggleMaintenance(v)}>
                        {s === "maintenance" ? "Resume" : "Pause"}
                      </Button>
                    )}
                    {s !== "inactive" && (
                      <Button size="sm" variant="ghost" icon={ExternalLink} onClick={() => navigate(`/vehicle/${v.id}`)} aria-label="View public listing">
                        View
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" icon={Trash2} className="ml-auto text-muted-foreground hover:text-destructive" onClick={() => setToDelete(v)} aria-label={`Delete ${v.make} ${v.model}`} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Editor */}
      <Modal
        size="lg"
        open={open}
        onClose={() => !saving && setOpen(false)}
        title={editing ? `Edit ${editing.make} ${editing.model}` : "Add a vehicle"}
        description={editing ? "Changes are visible to customers right away." : "New listings are reviewed by an admin before they go live."}
        footer={
          <>
            <Button onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="vehicle-form" loading={saving}>
              {editing ? "Save changes" : "Submit for review"}
            </Button>
          </>
        }
      >
        <form id="vehicle-form" onSubmit={save} className="space-y-6" noValidate>
          <section>
            <p className="af-label mb-3">Basics</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Make" error={errors.make}>
                <input className={fieldCls} value={form.make} onChange={(e) => set("make", e.target.value)} placeholder="Toyota" />
              </Field>
              <Field label="Model" error={errors.model}>
                <input className={fieldCls} value={form.model} onChange={(e) => set("model", e.target.value)} placeholder="RAV4" />
              </Field>
              <Field label="Year" error={errors.year}>
                <input className={fieldCls} inputMode="numeric" value={form.year} onChange={(e) => set("year", e.target.value.replace(/\D/g, "").slice(0, 4))} />
              </Field>
              <Field label="Body type">
                <select className={fieldCls} value={form.type} onChange={(e) => set("type", e.target.value)}>
                  {TYPES.map((t) => (
                    <option key={t} value={t}>
                      {label(t)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Plate number" error={errors.plate}>
                <input className={`${fieldCls} uppercase`} value={form.plate} onChange={(e) => set("plate", e.target.value.toUpperCase())} placeholder="RAD 123 A" />
              </Field>
              <Field label="Colour">
                <input className={fieldCls} value={form.color} onChange={(e) => set("color", e.target.value)} placeholder="Silver" />
              </Field>
              <Field label="Seats" error={errors.seats}>
                <input className={fieldCls} inputMode="numeric" value={form.seats} onChange={(e) => set("seats", e.target.value.replace(/\D/g, "").slice(0, 2))} />
              </Field>
              <Field label="Transmission">
                <select className={fieldCls} value={form.transmission} onChange={(e) => set("transmission", e.target.value)}>
                  <option value="automatic">Automatic</option>
                  <option value="manual">Manual</option>
                </select>
              </Field>
              <Field label="Fuel">
                <select className={fieldCls} value={form.fuel} onChange={(e) => set("fuel", e.target.value)}>
                  {["gasoline", "diesel", "hybrid", "electric"].map((f) => (
                    <option key={f} value={f}>
                      {label(f)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </section>

          <section>
            <p className="af-label mb-3">Listing</p>
            <div className="grid items-end gap-3 sm:grid-cols-[auto_1fr]">
              <Tabs<"rent" | "sale">
                label="Listing type"
                value={form.listing}
                onChange={(v) => set("listing", v)}
                options={[
                  { value: "rent", label: "For rent" },
                  { value: "sale", label: "For sale" },
                ]}
              />
              <Field label={form.listing === "rent" ? "Daily price (RWF)" : "Asking price (RWF)"} error={errors.price}>
                <input className={fieldCls} inputMode="numeric" value={form.price} onChange={(e) => set("price", e.target.value.replace(/[^\d]/g, ""))} placeholder={form.listing === "rent" ? "45000" : "18000000"} />
              </Field>
            </div>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <p className="af-label">Description</p>
              <Button size="sm" variant="ghost" icon={Sparkles} loading={writing} onClick={writeDescription}>
                Write it for me
              </Button>
            </div>
            <textarea
              className={`${fieldCls} h-28 resize-y py-2`}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="Condition, what's included, rules for pick-up…"
              maxLength={2000}
              aria-label="Description"
            />
          </section>

          <section>
            <p className="af-label mb-3">Features</p>
            <div className="flex flex-wrap gap-1.5">
              {form.features.map((f) => (
                <span key={f} className="inline-flex h-7 items-center gap-1 rounded-full border border-border pl-2.5 pr-1 text-[12px]">
                  {f}
                  <button type="button" aria-label={`Remove ${f}`} onClick={() => set("features", form.features.filter((x) => x !== f))} className="grid size-5 place-items-center rounded-full hover:bg-muted">
                    <X className="size-3" />
                  </button>
                </span>
              ))}
              <input
                className="h-7 min-w-[180px] flex-1 bg-transparent px-1 text-[12.5px] outline-none placeholder:text-muted-foreground"
                value={featureInput}
                onChange={(e) => setFeatureInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addFeature(featureInput);
                  } else if (e.key === "Backspace" && !featureInput && form.features.length) {
                    set("features", form.features.slice(0, -1));
                  }
                }}
                onBlur={() => addFeature(featureInput)}
                placeholder={form.features.length ? "Add another…" : "Bluetooth, Air conditioning, Reverse camera… (press Enter)"}
                aria-label="Add feature"
              />
            </div>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <p className="af-label">Pick-up location</p>
              <Button size="sm" variant="ghost" icon={LocateFixed} onClick={locate}>
                Use my location
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
              <Field label="Address or area">
                <input className={fieldCls} value={form.address} onChange={(e) => set("address", e.target.value)} placeholder="Kimihurura, Kigali" />
              </Field>
              <Field label="Latitude" error={errors.lat}>
                <input className={fieldCls} value={form.lat} onChange={(e) => set("lat", e.target.value)} placeholder="-1.9441" />
              </Field>
              <Field label="Longitude">
                <input className={fieldCls} value={form.lng} onChange={(e) => set("lng", e.target.value)} placeholder="30.0619" />
              </Field>
            </div>
          </section>

          <section>
            <p className="af-label mb-3">
              Photos <span className="normal-case tracking-normal">({photoCount}/{MAX_PHOTOS})</span>
            </p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {form.keptImages.map((src) => (
                <div key={src} className="group relative aspect-[4/3] overflow-hidden rounded-[6px] bg-muted">
                  <img src={resolveImage(src)} alt="" className="size-full object-cover" />
                  <button type="button" onClick={() => set("keptImages", form.keptImages.filter((x) => x !== src))} aria-label="Remove photo" className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-black/60 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100">
                    <X className="size-3.5" />
                  </button>
                </div>
              ))}
              {previews.map((src, i) => (
                <div key={src} className="group relative aspect-[4/3] overflow-hidden rounded-[6px] bg-muted">
                  <img src={src} alt="" className="size-full object-cover" />
                  <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 text-[10px] text-white">New</span>
                  <button type="button" onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))} aria-label="Remove photo" className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-black/60 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100">
                    <X className="size-3.5" />
                  </button>
                </div>
              ))}
              {photoCount < MAX_PHOTOS && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="grid aspect-[4/3] place-items-center rounded-[6px] border border-dashed border-border text-muted-foreground transition hover:border-foreground/40 hover:text-foreground"
                >
                  <span className="flex flex-col items-center gap-1 text-[11.5px]">
                    <ImagePlus className="size-5" strokeWidth={1.6} /> Add photos
                  </span>
                </button>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { pickFiles(e.target.files); e.target.value = ""; }} />
            <p className="mt-2 text-[11.5px] text-muted-foreground">The first photo is the cover. JPG or PNG, up to 10 MB each.</p>
          </section>
        </form>
      </Modal>

      {/* Delete confirm */}
      <Modal
        size="sm"
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={toDelete ? `Delete ${toDelete.make} ${toDelete.model}?` : ""}
        description={toDelete?.license_plate}
        footer={
          <>
            <Button onClick={() => setToDelete(null)}>Keep it</Button>
            <Button variant="primary" className="!bg-destructive !text-white" loading={busy === toDelete?.id} onClick={remove}>
              Delete vehicle
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-muted-foreground">The listing and its photos are removed. Cars with open bookings can't be deleted — finish or cancel those first.</p>
      </Modal>
    </Page>
  );
};

export default VehiclesManagementPage;
