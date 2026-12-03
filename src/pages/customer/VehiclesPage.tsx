import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { MapContainer, TileLayer, CircleMarker, Popup } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Heart,
  Map as MapIcon,
  MapPin,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from "lucide-react";
import { STATIC_BASE_URL } from "@/services/apiClient";
import { listVehicles } from "@/services/vehicleService";
import { useSettings } from "@/contexts/SettingContxt";

/* ------------------------------------------------------------------ helpers */

type Listing = "any" | "rent" | "sale";
type Transmission = "any" | "automatic" | "manual";
type Sort = "newest" | "price-asc" | "price-desc";

const FALLBACK_IMG = "https://placehold.co/640x400/f3f3f3/a3a3a3?text=No+photo";
const BASE_BODY_TYPES = ["sedan", "suv", "van", "truck"];
const BASE_FUELS = ["gasoline", "diesel", "electric", "hybrid"];
const FAV_KEY = "autofleet_favourites";
const HIST_BINS = 34;

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const label = (s: string) => (s.toLowerCase() === "suv" ? "SUV" : cap(s.toLowerCase()));

const imageUrl = (img: string | null | undefined) => {
  if (!img) return FALLBACK_IMG;
  if (/^https?:\/\//.test(img)) return img;
  return `${STATIC_BASE_URL}${img.startsWith("/") ? img : `/${img}`}`;
};

const firstImage = (v: any): string | null => {
  if (v.image) return v.image;
  let imgs: any = v.images;
  if (typeof imgs === "string") {
    try {
      imgs = JSON.parse(imgs);
    } catch {
      imgs = [];
    }
  }
  return Array.isArray(imgs) && imgs.length ? imgs[0] : null;
};

const priceOf = (v: any) => Number(v.price ?? v.daily_rate ?? v.selling_price ?? 0) || 0;
const listingOf = (v: any): "rent" | "sale" => (v.listing_type === "sale" ? "sale" : "rent");
const isUnavailable = (v: any) => v.status === "Rented" || v.status === "Sold";
const cityOf = (v: any) =>
  String(v.location_address || v.locationAddress || v.location || "")
    .split(",")[0]
    .trim();
const coordsOf = (v: any): [number, number] | null => {
  const lat = Number(v.location_lat ?? v.locationLat);
  const lng = Number(v.location_lng ?? v.locationLng);
  return Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0) ? [lat, lng] : null;
};

const loadFavourites = (): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]").map(String));
  } catch {
    return new Set();
  }
};

const toggleIn = (set: Set<string>, value: string) => {
  const next = new Set(set);
  next.has(value) ? next.delete(value) : next.add(value);
  return next;
};

/* --------------------------------------------------------------- primitives */

const Section: React.FC<{
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}> = ({ title, defaultOpen = true, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-t border-border py-4 first:border-t-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between"
        aria-expanded={open}
      >
        <span className="af-label">{title}</span>
        <ChevronDown
          className={`size-3.5 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && <div className="mt-3">{children}</div>}
    </section>
  );
};

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1" role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          data-active={value === o.value}
          onClick={() => onChange(o.value)}
          className="af-chip"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const CheckGrid: React.FC<{
  options: string[];
  selected: Set<string>;
  onToggle: (v: string) => void;
  render?: (v: string) => string;
}> = ({ options, selected, onToggle, render = label }) => (
  <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
    {options.map((o) => (
      <label key={o} className="flex cursor-pointer items-center gap-2 text-[12.5px] text-foreground/85">
        <input type="checkbox" className="af-check" checked={selected.has(o)} onChange={() => onToggle(o)} />
        <span className="truncate">{render(o)}</span>
      </label>
    ))}
  </div>
);

const Switch: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string }> = ({
  checked,
  onChange,
  label: text,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={text}
    onClick={() => onChange(!checked)}
    className={`relative h-[18px] w-8 shrink-0 rounded-full transition-colors ${
      checked ? "bg-foreground" : "bg-neutral-200 dark:bg-neutral-700"
    }`}
  >
    <span
      className={`absolute top-[2px] size-[14px] rounded-full bg-background shadow-sm transition-transform ${
        checked ? "translate-x-[16px]" : "translate-x-[2px]"
      }`}
    />
  </button>
);

/** Price histogram with a dual-thumb slider, as in the reference design. */
const PriceRange: React.FC<{
  prices: number[];
  bounds: [number, number];
  value: [number, number];
  onChange: (v: [number, number]) => void;
  format: (n: number) => string;
}> = ({ prices, bounds, value, onChange, format }) => {
  const [min, max] = bounds;
  const span = Math.max(1, max - min);
  const step = Math.max(1, Math.round(span / 200));

  // Smoothed density (Gaussian kernel) so a handful of listings still reads
  // as a distribution rather than isolated spikes.
  const bins = useMemo(() => {
    const sigma = span / 12;
    const dens = Array.from({ length: HIST_BINS }, (_, i) => {
      const x = min + ((i + 0.5) / HIST_BINS) * span;
      return prices.reduce((s, p) => s + Math.exp(-((x - p) ** 2) / (2 * sigma * sigma)), 0);
    });
    const peak = Math.max(1e-9, ...dens);
    return dens.map((d) => d / peak);
  }, [prices, min, span]);

  const pct = (n: number) => ((n - min) / span) * 100;

  return (
    <div>
      <div className="flex h-14 items-end gap-[2px]" aria-hidden="true">
        {bins.map((h, i) => {
          const binStart = min + (i / HIST_BINS) * span;
          const binEnd = min + ((i + 1) / HIST_BINS) * span;
          const inRange = binEnd > value[0] && binStart < value[1];
          return (
            <div
              key={i}
              className={`flex-1 rounded-t-[1px] ${inRange ? "bg-foreground" : "bg-neutral-200 dark:bg-neutral-700"}`}
              style={{ height: `${6 + h * 94}%` }}
            />
          );
        })}
      </div>

      <div className="relative h-4">
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-neutral-200 dark:bg-neutral-700" />
        <div
          className="absolute top-1/2 h-px -translate-y-1/2 bg-foreground"
          style={{ left: `${pct(value[0])}%`, right: `${100 - pct(value[1])}%` }}
        />
        <input
          type="range"
          className="af-range"
          aria-label="Minimum price"
          min={min}
          max={max}
          step={step}
          value={value[0]}
          onChange={(e) => onChange([Math.min(Number(e.target.value), value[1]), value[1]])}
        />
        <input
          type="range"
          className="af-range"
          aria-label="Maximum price"
          min={min}
          max={max}
          step={step}
          value={value[1]}
          onChange={(e) => onChange([value[0], Math.max(Number(e.target.value), value[0])])}
        />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {(["From", "To"] as const).map((t, i) => (
          <div key={t} className="rounded-[5px] bg-muted px-2.5 py-1.5">
            <span className="af-label block">{t}</span>
            <span className="block truncate text-[12.5px] font-semibold tabular-nums">{format(value[i])}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------- vehicle card */

const VehicleCard: React.FC<{
  vehicle: any;
  favourite: boolean;
  onFavourite: () => void;
  onOpen: () => void;
  price: string;
}> = ({ vehicle: v, favourite, onFavourite, onOpen, price }) => {
  const unavailable = isUnavailable(v);
  const rating = Number(v.rating ?? v.average_rating ?? 0);
  const reviews = Number(v.reviews ?? v.review_count ?? v.reviews_count ?? 0);
  const city = cityOf(v);
  const trans = String(v.transmission || "").toLowerCase();
  const specs = [v.year, trans === "automatic" ? "Auto" : cap(trans), v.fuel_type && cap(v.fuel_type)]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className="group relative flex flex-col rounded-[6px] bg-card p-3.5 transition-shadow hover:shadow-lg">
      <div className="flex h-5 items-center justify-between gap-2 text-[11px]">
        <div className="flex min-w-0 items-center gap-2.5 text-muted-foreground">
          {city && (
            <span className="flex min-w-0 items-center gap-1">
              <MapPin className="size-3 shrink-0" strokeWidth={1.8} />
              <span className="truncate text-foreground/80">{city}</span>
            </span>
          )}
          {rating > 0 && (
            <span className="flex shrink-0 items-center gap-1">
              <Star className="size-3 fill-star text-star" />
              <span className="font-medium text-foreground/85">{rating.toFixed(1)}</span>
              {reviews > 0 && <span>({reviews})</span>}
            </span>
          )}
          {!rating && Number(v.bookings) > 0 && <span className="shrink-0">{v.bookings} trips</span>}
        </div>
        <button
          type="button"
          onClick={onFavourite}
          aria-pressed={favourite}
          aria-label={favourite ? "Remove from favourites" : "Save to favourites"}
          className="relative z-10 -m-1 grid size-7 place-items-center rounded-full transition hover:bg-muted"
        >
          <Heart
            className={`size-[17px] transition ${favourite ? "fill-heart text-heart" : "text-foreground/80"}`}
            strokeWidth={1.6}
          />
        </button>
      </div>

      <div className="relative mt-2 aspect-[16/10] overflow-hidden rounded-[4px] bg-muted">
        <img
          src={imageUrl(firstImage(v))}
          alt={`${v.make} ${v.model}`}
          loading="lazy"
          className={`size-full object-cover transition duration-500 group-hover:scale-[1.03] ${unavailable ? "opacity-60 grayscale" : ""}`}
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = FALLBACK_IMG;
          }}
        />
        {unavailable && (
          <span className="absolute left-2 top-2 rounded-[4px] bg-foreground px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-background">
            {v.status}
          </span>
        )}
        {listingOf(v) === "sale" && !unavailable && (
          <span className="absolute left-2 top-2 rounded-[4px] bg-background/90 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-foreground">
            For sale
          </span>
        )}
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-[13.5px] font-semibold leading-tight">
            <button
              type="button"
              onClick={onOpen}
              className="text-left after:absolute after:inset-0 after:rounded-[6px] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-foreground/40 disabled:cursor-default"
            >
              {v.make} {v.model}
            </button>
          </h3>
          <p className="mt-1 truncate text-[11px] text-muted-foreground">{specs || label(v.type || "")}</p>
        </div>
        <div className="shrink-0 whitespace-nowrap text-right leading-none">
          <span className="text-[14px] font-semibold tabular-nums">{price}</span>
          {listingOf(v) === "rent" && <span className="text-[11px] text-muted-foreground"> / day</span>}
        </div>
      </div>
    </article>
  );
};

const CardSkeleton = () => (
  <div className="rounded-[6px] bg-card p-3.5">
    <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
    <div className="mt-2 aspect-[16/10] animate-pulse rounded-[4px] bg-muted" />
    <div className="mt-3 h-4 w-1/2 animate-pulse rounded bg-muted" />
    <div className="mt-1.5 h-3 w-2/3 animate-pulse rounded bg-muted" />
  </div>
);

/* ------------------------------------------------------------------- page */

export default function VehiclesPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams(); // ?location=&pickup=&return= from the landing search card
  const { formatPrice } = useSettings();

  // server-backed
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [pickupDate, setPickupDate] = useState(() => params.get("pickup") || "");
  const [returnDate, setReturnDate] = useState(() => params.get("return") || "");
  const [location, setLocation] = useState(() => params.get("location") || "");
  const [sort, setSort] = useState<Sort>("newest");

  // client-side filters
  const [listing, setListing] = useState<Listing>(() => {
    const l = params.get("listing");
    return l === "rent" || l === "sale" ? l : "any";
  });
  const [availableOnly, setAvailableOnly] = useState(false);
  const [price, setPrice] = useState<[number, number] | null>(null);
  const [brands, setBrands] = useState<Set<string>>(new Set());
  const [bodyTypes, setBodyTypes] = useState<Set<string>>(() => new Set(params.get("type") ? [params.get("type")!.toLowerCase()] : []));
  const [transmission, setTransmission] = useState<Transmission>("any");
  const [fuels, setFuels] = useState<Set<string>>(new Set());

  // ui
  const [favourites, setFavourites] = useState<Set<string>>(loadFavourites);
  const [savedOnly, setSavedOnly] = useState(() => params.get("saved") === "1");
  const [showMap, setShowMap] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  useEffect(() => setPage(1), [search, pickupDate, returnDate, sort]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const res = await listVehicles({
          page,
          limit: 60,
          search: search || undefined,
          pickupDate: pickupDate && returnDate ? pickupDate : undefined,
          returnDate: pickupDate && returnDate ? returnDate : undefined,
          sortBy: sort === "newest" ? undefined : "daily_rate",
          sortOrder: sort === "newest" ? undefined : sort === "price-asc" ? "ASC" : "DESC",
        });
        if (cancelled) return;
        setVehicles(res.vehicles);
        setTotalPages(res.totalPages);
      } catch {
        if (!cancelled) setVehicles([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [page, search, pickupDate, returnDate, sort]);

  useEffect(() => {
    localStorage.setItem(FAV_KEY, JSON.stringify([...favourites]));
  }, [favourites]);

  // Options are derived from the data so every checkbox can match something.
  const options = useMemo(() => {
    const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))];
    return {
      brands: uniq(vehicles.map((v) => String(v.make || "").trim())).sort((a, b) => a.localeCompare(b)),
      bodyTypes: uniq([...BASE_BODY_TYPES, ...vehicles.map((v) => String(v.type || "").toLowerCase())]),
      fuels: uniq([...BASE_FUELS, ...vehicles.map((v) => String(v.fuel_type || "").toLowerCase())]),
    };
  }, [vehicles]);

  const byListing = useMemo(
    () => vehicles.filter((v) => listing === "any" || listingOf(v) === listing),
    [vehicles, listing]
  );

  const priceBounds = useMemo<[number, number]>(() => {
    const ps = byListing.map(priceOf).filter((p) => p > 0);
    if (!ps.length) return [0, 1];
    const lo = Math.floor(Math.min(...ps));
    const hi = Math.ceil(Math.max(...ps));
    return lo === hi ? [lo, lo + 1] : [lo, hi];
  }, [byListing]);

  // Keep the selected range inside the current bounds.
  const priceValue: [number, number] = price
    ? [Math.max(priceBounds[0], price[0]), Math.min(priceBounds[1], price[1])]
    : priceBounds;

  const filtered = useMemo(() => {
    return byListing.filter((v) => {
      if (availableOnly && isUnavailable(v)) return false;
      if (location.trim() && !String(v.location_address || v.locationAddress || v.location || "").toLowerCase().includes(location.trim().toLowerCase()))
        return false;
      if (savedOnly && !favourites.has(String(v.id))) return false;
      if (price) {
        const p = priceOf(v);
        if (p < priceValue[0] || p > priceValue[1]) return false;
      }
      if (brands.size && !brands.has(String(v.make || "").trim())) return false;
      if (bodyTypes.size && !bodyTypes.has(String(v.type || "").toLowerCase())) return false;
      if (transmission !== "any" && String(v.transmission || "").toLowerCase() !== transmission) return false;
      if (fuels.size && !fuels.has(String(v.fuel_type || "").toLowerCase())) return false;
      return true;
    });
  }, [byListing, location, availableOnly, savedOnly, favourites, price, priceValue, brands, bodyTypes, transmission, fuels]);

  const activeFilterCount =
    (listing !== "any" ? 1 : 0) +
    (availableOnly ? 1 : 0) +
    (price ? 1 : 0) +
    brands.size +
    bodyTypes.size +
    (transmission !== "any" ? 1 : 0) +
    fuels.size +
    (pickupDate || returnDate ? 1 : 0) +
    (location.trim() ? 1 : 0);

  const resetAll = () => {
    setListing("any");
    setAvailableOnly(false);
    setPrice(null);
    setBrands(new Set());
    setBodyTypes(new Set());
    setTransmission("any");
    setFuels(new Set());
    setPickupDate("");
    setReturnDate("");
    setLocation("");
  };

  const openVehicle = (v: any) => {
    const q = new URLSearchParams();
    if (location.trim()) q.set("location", location.trim());
    if (pickupDate) q.set("pickup", pickupDate);
    if (returnDate) q.set("return", returnDate);
    navigate(`/vehicle/${v.id}${q.toString() ? `?${q}` : ""}`, { state: { vehicle: v } });
  };

  const mapPoints = useMemo(
    () => filtered.map((v) => ({ v, c: coordsOf(v) })).filter((x): x is { v: any; c: [number, number] } => !!x.c),
    [filtered]
  );
  const mapCenter: [number, number] = mapPoints.length
    ? [
        mapPoints.reduce((s, p) => s + p.c[0], 0) / mapPoints.length,
        mapPoints.reduce((s, p) => s + p.c[1], 0) / mapPoints.length,
      ]
    : [-1.9441, 30.0619]; // Kigali

  const heading =
    listing === "sale" ? "for sale" : listing === "rent" ? "to rent" : "available";

  const dateInput =
    "h-8 w-full rounded-[5px] border border-input bg-background px-2 text-[12px] outline-none focus:border-foreground";

  const filterPanel = (
    <div className="px-5 pb-8 pt-5">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">Filter by</h2>
        <button
          type="button"
          onClick={resetAll}
          disabled={!activeFilterCount}
          className="flex items-center gap-1 text-[12px] text-muted-foreground transition hover:text-foreground disabled:opacity-50 disabled:hover:text-muted-foreground"
        >
          Reset all <X className="size-3" />
        </button>
      </div>

      <Section title="Listing type">
        <Segmented<Listing>
          value={listing}
          onChange={(v) => {
            setListing(v);
            setPrice(null);
          }}
          options={[
            { value: "any", label: "Any" },
            { value: "rent", label: "Per day" },
            { value: "sale", label: "To buy" },
          ]}
        />
      </Section>

      <section className="flex items-center justify-between border-t border-border py-4">
        <span className="af-label">Available now only</span>
        <Switch checked={availableOnly} onChange={setAvailableOnly} label="Available now only" />
      </section>

      <Section title={listing === "sale" ? "Price range" : "Price range / day"}>
        {byListing.length ? (
          <PriceRange
            prices={byListing.map(priceOf).filter((p) => p > 0)}
            bounds={priceBounds}
            value={priceValue}
            onChange={setPrice}
            format={formatPrice}
          />
        ) : (
          <p className="text-[12px] text-muted-foreground">No prices to show yet.</p>
        )}
      </Section>

      <Section title="Pick-up & dates">
        <div className="grid grid-cols-1 gap-2.5">
          <label className="space-y-1">
            <span className="af-label block">Area</span>
            <input
              type="text"
              className={dateInput}
              placeholder="e.g. Kigali"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </label>
          <label className="space-y-1">
            <span className="af-label block">Pick-up</span>
            <input type="date" className={dateInput} value={pickupDate} onChange={(e) => setPickupDate(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="af-label block">Return</span>
            <input
              type="date"
              className={dateInput}
              value={returnDate}
              min={pickupDate || undefined}
              onChange={(e) => setReturnDate(e.target.value)}
            />
          </label>
        </div>
        {pickupDate && !returnDate && (
          <p className="mt-2 text-[11px] text-muted-foreground">Add a return date to check availability.</p>
        )}
      </Section>

      <Section title="Car brand" defaultOpen={false}>
        {options.brands.length ? (
          <CheckGrid options={options.brands} selected={brands} onToggle={(b) => setBrands((s) => toggleIn(s, b))} render={(b) => b} />
        ) : (
          <p className="text-[12px] text-muted-foreground">No brands listed yet.</p>
        )}
      </Section>

      <Section title="Body type">
        <CheckGrid options={options.bodyTypes} selected={bodyTypes} onToggle={(t) => setBodyTypes((s) => toggleIn(s, t))} />
      </Section>

      <Section title="Transmission">
        <Segmented<Transmission>
          value={transmission}
          onChange={setTransmission}
          options={[
            { value: "any", label: "Any" },
            { value: "automatic", label: "Automatic" },
            { value: "manual", label: "Manual" },
          ]}
        />
      </Section>

      <Section title="Fuel type">
        <CheckGrid options={options.fuels} selected={fuels} onToggle={(f) => setFuels((s) => toggleIn(s, f))} />
      </Section>
    </div>
  );

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)]">
      {/* Filters: docked on desktop, sheet on mobile */}
      <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-[264px] shrink-0 overflow-y-auto border-r border-border bg-background lg:block">
        {filterPanel}
      </aside>
      {filtersOpen && (
        <div className="fixed inset-0 top-14 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/30" onClick={() => setFiltersOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[300px] max-w-[88vw] overflow-y-auto bg-background">
            {filterPanel}
            <div className="sticky bottom-0 border-t border-border bg-background p-3">
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="h-9 w-full rounded-[6px] bg-foreground text-[13px] font-medium text-background"
              >
                Show {filtered.length} vehicles
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="min-w-0 flex-1 px-4 py-5 sm:px-6">
        {/* Header row */}
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
          <h1 className="text-[19px] font-semibold tracking-[-0.01em]">
            {loading ? "Loading vehicles…" : `${filtered.length} vehicle${filtered.length === 1 ? "" : "s"} ${heading}`}
          </h1>

          <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search make or model"
                className="h-8 w-48 rounded-[6px] border border-transparent bg-background pl-8 pr-2 text-[12.5px] outline-none placeholder:text-muted-foreground focus:border-foreground/40"
              />
            </div>

            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              className="flex items-center gap-1.5 lg:hidden"
            >
              <SlidersHorizontal className="size-4" strokeWidth={1.6} />
              Filters{activeFilterCount ? ` (${activeFilterCount})` : ""}
            </button>

            <button
              type="button"
              onClick={() => setSavedOnly((s) => !s)}
              aria-pressed={savedOnly}
              className="flex items-center gap-1.5"
            >
              <Heart className={`size-4 ${savedOnly ? "fill-heart text-heart" : ""}`} strokeWidth={1.6} />
              Saved{favourites.size ? ` (${favourites.size})` : ""}
            </button>

            <label className="relative flex items-center">
              <span className="sr-only">Sort vehicles</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as Sort)}
                className="cursor-pointer appearance-none bg-transparent pr-5 outline-none"
              >
                <option value="newest">Newest first</option>
                <option value="price-asc">Lowest price</option>
                <option value="price-desc">Highest price</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-0 size-3.5" />
            </label>

            <button
              type="button"
              onClick={() => setShowMap((s) => !s)}
              aria-pressed={showMap}
              className="flex items-center gap-1.5"
            >
              {showMap ? "Hide map" : "Show map"}
              <MapIcon className="size-4" strokeWidth={1.6} />
            </button>
          </div>
        </div>

        {showMap && (
          <div className="af-map relative mb-4 h-[340px] overflow-hidden rounded-[6px] bg-card">
            <MapContainer key={mapCenter.join(",")} center={mapCenter} zoom={mapPoints.length ? 12 : 11} className="size-full" scrollWheelZoom={false}>
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              />
              {mapPoints.map(({ v, c }) => (
                <CircleMarker
                  key={v.id}
                  center={c}
                  radius={8}
                  pathOptions={{ color: "#ffffff", weight: 2, fillColor: "#161616", fillOpacity: 1 }}
                >
                  <Popup>
                    <div className="text-[12px]">
                      <div className="font-semibold">
                        {v.make} {v.model}
                      </div>
                      <div>{formatPrice(priceOf(v))}{listingOf(v) === "rent" ? " / day" : ""}</div>
                      {!isUnavailable(v) && (
                        <button type="button" className="mt-1 underline" onClick={() => openVehicle(v)}>
                          View & book
                        </button>
                      )}
                    </div>
                  </Popup>
                </CircleMarker>
              ))}
            </MapContainer>
            {!mapPoints.length && !loading && (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 z-[500] mx-auto w-fit rounded-[6px] bg-background px-3 py-1.5 text-[12px] shadow-md">
                None of these vehicles have a GPS location yet.
              </div>
            )}
          </div>
        )}

        {/* Grid */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {loading ? (
            Array.from({ length: 6 }, (_, i) => <CardSkeleton key={i} />)
          ) : filtered.length === 0 ? (
            <div className="col-span-full flex flex-col items-center rounded-[6px] bg-card px-6 py-16 text-center">
              <p className="text-[14px] font-medium">No vehicles match these filters.</p>
              <p className="mt-1 text-[12.5px] text-muted-foreground">Try widening the price range or clearing a few options.</p>
              {(activeFilterCount > 0 || savedOnly || search) && (
                <button
                  type="button"
                  onClick={() => {
                    resetAll();
                    setSavedOnly(false);
                    setSearchInput("");
                  }}
                  className="mt-4 h-8 rounded-[6px] border border-foreground/80 px-3 text-[12.5px] font-medium"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            filtered.map((v) => (
              <VehicleCard
                key={v.id}
                vehicle={v}
                price={formatPrice(priceOf(v))}
                favourite={favourites.has(String(v.id))}
                onFavourite={() => setFavourites((s) => toggleIn(s, String(v.id)))}
                onOpen={() => openVehicle(v)}
              />
            ))
          )}
        </div>

        {totalPages > 1 && (
          <nav className="mt-6 flex items-center justify-center gap-3 text-[12.5px]" aria-label="Pagination">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="grid size-8 place-items-center rounded-[6px] bg-background disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="tabular-nums text-muted-foreground">
              Page <span className="font-medium text-foreground">{page}</span> of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="grid size-8 place-items-center rounded-[6px] bg-background disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight className="size-4" />
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}
