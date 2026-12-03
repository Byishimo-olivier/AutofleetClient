import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { MapContainer, TileLayer, CircleMarker } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import {
  ArrowRight,
  CalendarDays,
  Car,
  ChevronLeft,
  ChevronRight,
  Cog,
  Expand,
  Fuel,
  Heart,
  MapPin,
  Palette,
  Route,
  ShieldCheck,
  Star,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useSettings } from "@/contexts/SettingContxt";
import {
  container,
  SiteFooter,
  SiteHeader,
  TopBar,
  useFavourites,
  VehicleCard,
  VehicleCardSkeleton,
} from "@/components/landing/LandingKit";
import {
  getVehicle,
  isForSale,
  isUnavailable,
  listVehicles,
  loadTrip,
  saveTrip,
  vehicleImages,
  vehiclePrice,
} from "@/services/vehicleService";

/* ------------------------------------------------------------- helpers */

const cap = (s?: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : "");
const typeLabel = (t?: string) => (String(t || "").toLowerCase() === "suv" ? "SUV" : cap(t));
const DAY = 86_400_000;

const FEATURE_GROUPS: { title: string; match: RegExp }[] = [
  { title: "Safety", match: /abs|airbag|camera|sensor|alarm|brake|assist|immobil|blind|lane|isofix|tracker|child|parking/i },
  { title: "Connectivity", match: /bluetooth|usb|gps|nav|carplay|android|wi-?fi|radio|aux|audio|screen|apple|speaker|charger/i },
  { title: "Comfort", match: /air|a\/c|\bac\b|climate|seat|leather|sunroof|roof|cruise|keyless|heated|power|window|steering|spacious|luggage|boot/i },
];

const groupFeatures = (features: string[]) => {
  const groups = FEATURE_GROUPS.map((g) => ({ title: g.title, items: [] as string[] }));
  const other: string[] = [];
  features.forEach((f) => {
    const i = FEATURE_GROUPS.findIndex((g) => g.match.test(f));
    (i >= 0 ? groups[i].items : other).push(f);
  });
  if (other.length) groups.push({ title: "Other", items: other });
  return groups.filter((g) => g.items.length);
};

const Chip: React.FC<{ icon: LucideIcon; children: React.ReactNode; iconClass?: string }> = ({ icon: Icon, children, iconClass = "" }) => (
  <span className="inline-flex h-10 items-center gap-2 rounded-full border border-lp-line bg-lp-surface px-4 text-[13px] text-lp-text">
    <Icon className={`size-4 ${iconClass}`} strokeWidth={1.8} />
    {children}
  </span>
);

const Card: React.FC<{ title?: string; children: React.ReactNode; className?: string }> = ({ title, children, className = "" }) => (
  <section className={`rounded-2xl border border-lp-line bg-lp-surface p-6 ${className}`}>
    {title && <h2 className="mb-5 font-display text-[20px] font-semibold text-lp-text">{title}</h2>}
    {children}
  </section>
);

const JourneyField: React.FC<{ label: string; icon: LucideIcon; children: React.ReactNode; className?: string }> = ({
  label,
  icon: Icon,
  children,
  className = "",
}) => (
  <label className={`block ${className}`}>
    <span className="mb-2 flex items-center gap-2 text-[13.5px] font-medium text-lp-text">
      <Icon className="size-4 text-lp-accent" strokeWidth={2} />
      {label}
    </span>
    {children}
  </label>
);

const fieldCls =
  "h-11 w-full rounded-full bg-lp-soft px-4 text-[13px] text-lp-text outline-none ring-1 ring-transparent transition placeholder:text-lp-faint focus:bg-lp-surface focus:ring-lp-accent dark:[color-scheme:dark]";

/* ------------------------------------------------------------------ page */

export default function VehicleDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { formatPrice } = useSettings();
  const { favs, toggle } = useFavourites();

  const [vehicle, setVehicle] = useState<any | null>(location.state?.vehicle ?? null);
  const [loading, setLoading] = useState(!location.state?.vehicle);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const [similar, setSimilar] = useState<any[] | null>(null);

  // Journey (pre-filled from a previous visit or the search widget)
  const saved = loadTrip(id);
  const q = new URLSearchParams(location.search);
  const today = new Date().toISOString().slice(0, 10);
  const [pickupLocation, setPickupLocation] = useState(saved?.pickupLocation ?? q.get("location") ?? "");
  const [pickupDate, setPickupDate] = useState(saved?.pickupDate ?? q.get("pickup") ?? "");
  const [returnDate, setReturnDate] = useState(saved?.returnDate ?? q.get("return") ?? "");

  /* Load the vehicle (always refresh, even when we were handed one in state) */
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setError(null);
    if (!location.state?.vehicle) setLoading(true);
    getVehicle(id)
      .then((v) => {
        if (cancelled) return;
        if (v) setVehicle(v);
        else setError("We couldn't find this vehicle. It may have been removed.");
      })
      .catch((e: any) => {
        if (cancelled) return;
        if (!location.state?.vehicle) setError(e?.status === 404 ? "We couldn't find this vehicle. It may have been removed." : "We couldn't load this vehicle right now. Please try again.");
      })
      .finally(() => !cancelled && setLoading(false));
    setActive(0);
    window.scrollTo({ top: 0 });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  /* Default the pick-up spot to where the car is parked */
  useEffect(() => {
    if (vehicle && !pickupLocation) setPickupLocation(vehicle.location_address || vehicle.locationAddress || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicle]);

  /* Similar cars: same body type, same API */
  useEffect(() => {
    if (!vehicle) return;
    let cancelled = false;
    listVehicles({ limit: 5, type: String(vehicle.type || "").toLowerCase() || undefined })
      .then(({ vehicles }) => !cancelled && setSimilar(vehicles.filter((v) => String(v.id) !== String(vehicle.id)).slice(0, 4)))
      .catch(() => !cancelled && setSimilar([]));
    return () => {
      cancelled = true;
    };
  }, [vehicle]);

  /* Lightbox keyboard controls */
  const images = useMemo(() => (vehicle ? vehicleImages(vehicle) : []), [vehicle]);
  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightbox(false);
      if (e.key === "ArrowRight") setActive((i) => (i + 1) % images.length);
      if (e.key === "ArrowLeft") setActive((i) => (i - 1 + images.length) % images.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox, images.length]);

  /* ------------------------------------------------------------ states */

  const shell = (content: React.ReactNode, extra = "") => (
    <div className={`lp-page flex min-h-screen flex-col font-sans antialiased ${extra}`}>
      <TopBar />
      <SiteHeader />
      <div className="flex-1">{content}</div>
      <SiteFooter />
    </div>
  );

  if (loading) {
    return shell(
      <main className={`${container} py-10`}>
        <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
          <div className="space-y-4">
            <div className="h-9 w-2/3 animate-pulse rounded-lg bg-lp-disc" />
            <div className="h-12 w-1/3 animate-pulse rounded-lg bg-lp-disc" />
            <div className="aspect-[16/9] animate-pulse rounded-3xl bg-lp-disc" />
          </div>
          <div className="h-[460px] animate-pulse rounded-2xl bg-lp-disc" />
        </div>
      </main>
    );
  }

  if (error || !vehicle) {
    return shell(
      <main className={`${container} flex flex-col items-center py-28 text-center`}>
        <span className="grid size-16 place-items-center rounded-2xl bg-lp-accent-soft">
          <Car className="size-7 text-lp-accent-ink" />
        </span>
        <h1 className="mt-6 font-display text-[24px] font-semibold">{error || "Vehicle not found"}</h1>
        <Link to="/Vehicles" className="mt-6 inline-flex h-11 items-center gap-2 rounded-lg bg-lp-accent px-6 text-[13px] font-semibold uppercase tracking-[0.04em] text-white hover:bg-lp-accent-hover">
          Browse vehicles <ArrowRight className="size-4" />
        </Link>
      </main>
    );
  }

  /* ------------------------------------------------------------ derived */

  const sale = isForSale(vehicle);
  const unavailable = isUnavailable(vehicle);
  const price = vehiclePrice(vehicle);
  const transmission = cap(vehicle.transmission);
  const features: string[] = Array.isArray(vehicle.features) ? vehicle.features.filter(Boolean) : [];
  const groups = groupFeatures(features);
  const rating = Number(vehicle.rating ?? vehicle.average_rating ?? 0);
  const reviews = Number(vehicle.reviews ?? vehicle.review_count ?? 0);
  const city = String(vehicle.location_address || vehicle.locationAddress || "").split(",")[0].trim();
  const lat = Number(vehicle.location_lat ?? vehicle.locationLat);
  const lng = Number(vehicle.location_lng ?? vehicle.locationLng);
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
  const ownerName = [vehicle.owner_first_name, vehicle.owner_last_name?.[0] && `${vehicle.owner_last_name[0]}.`].filter(Boolean).join(" ");
  const fav = favs.has(String(vehicle.id));

  const days =
    pickupDate && returnDate ? Math.max(1, Math.ceil((new Date(returnDate).getTime() - new Date(pickupDate).getTime()) / DAY)) : 0;
  const datesInvalid = pickupDate && returnDate && new Date(returnDate) < new Date(pickupDate);
  const total = days * price;

  const specs: { icon: LucideIcon; label: string; value?: string | number }[] = [
    { icon: Car, label: "Body type", value: typeLabel(vehicle.type) },
    { icon: CalendarDays, label: "Year", value: vehicle.year },
    { icon: Cog, label: "Transmission", value: transmission },
    { icon: Fuel, label: "Fuel", value: cap(vehicle.fuel_type) },
    { icon: Users, label: "Seats", value: vehicle.seats },
    { icon: Palette, label: "Colour", value: cap(vehicle.color) },
  ].filter((s) => s.value);

  const continueToBooking = () => {
    const trip = {
      vehicleId: String(vehicle.id),
      pickupLocation: pickupLocation.trim(),
      dropoffLocation: "",
      pickupDate,
      returnDate,
      pickupTime: "",
      returnTime: "",
    };
    saveTrip(trip);
    navigate(`/Booking/${vehicle.id}`, { state: { vehicle, trip } });
  };

  /* --------------------------------------------------------------- view */

  return shell(
    <>
      <main className={`${container} pb-16 pt-8`}>
        {/* breadcrumb */}
        <nav className="mb-6 flex items-center gap-2 text-[12.5px] text-lp-muted" aria-label="Breadcrumb">
          <Link to="/" className="hover:text-lp-accent-ink">Home</Link>
          <ChevronRight className="size-3.5" />
          <Link to="/Vehicles" className="hover:text-lp-accent-ink">Vehicles</Link>
          <ChevronRight className="size-3.5" />
          <span className="truncate text-lp-text">
            {vehicle.make} {vehicle.model}
          </span>
        </nav>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_390px]">
          {/* ------------------------------------------------ left column */}
          <div className="min-w-0 space-y-6">
            <header className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="font-display text-[26px] font-medium leading-tight text-lp-text sm:text-[32px]">
                  {vehicle.make} {vehicle.model} {vehicle.year}
                  {transmission && <span className="text-lp-muted"> – {transmission === "Automatic" ? "Auto" : transmission}</span>}
                </h1>
                <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
                  <span className="font-display text-[38px] font-semibold leading-none text-lp-text sm:text-[46px]">{formatPrice(price)}</span>
                  <span className="whitespace-nowrap text-[16px] text-lp-muted">{sale ? "asking price" : "/ day"}</span>
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                {images.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setLightbox(true)}
                    aria-label="View photos full screen"
                    className="grid size-11 place-items-center rounded-full border border-lp-line bg-lp-surface text-lp-text transition hover:border-lp-accent"
                  >
                    <Expand className="size-[18px]" strokeWidth={1.8} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggle(vehicle.id)}
                  aria-pressed={fav}
                  aria-label={fav ? "Remove from saved cars" : "Save car"}
                  className="grid size-11 place-items-center rounded-full border border-lp-line bg-lp-surface text-lp-text transition hover:border-lp-accent"
                >
                  <Heart className={`size-[18px] ${fav ? "fill-heart text-heart" : ""}`} strokeWidth={1.8} />
                </button>
              </div>
            </header>

            <div className="flex flex-wrap gap-2.5">
              {rating > 0 && (
                <Chip icon={Star} iconClass="fill-star text-star">
                  {rating.toFixed(1)}
                  {reviews > 0 && <span className="text-lp-muted">({reviews})</span>}
                </Chip>
              )}
              {vehicle.seats && <Chip icon={Users}>{vehicle.seats} seats</Chip>}
              {vehicle.fuel_type && <Chip icon={Fuel}>{cap(vehicle.fuel_type)}</Chip>}
              <Chip icon={Route}>
                {Number(vehicle.bookings) || 0} trip{Number(vehicle.bookings) === 1 ? "" : "s"}
              </Chip>
              {city && <Chip icon={MapPin}>{city}</Chip>}
              {unavailable && (
                <span className="inline-flex h-10 items-center rounded-full bg-lp-text px-4 text-[12px] font-semibold uppercase tracking-wide text-lp-bg">
                  {vehicle.status}
                </span>
              )}
            </div>

            {/* gallery */}
            <div>
              <button
                type="button"
                onClick={() => images.length && setLightbox(true)}
                className="group relative block aspect-[16/9] w-full overflow-hidden rounded-3xl bg-lp-soft"
                aria-label="Open photo"
              >
                <img
                  src={images[active] ?? images[0]}
                  alt={`${vehicle.make} ${vehicle.model}`}
                  className="size-full object-cover transition duration-500 group-hover:scale-[1.02]"
                />
                {images.length > 1 && (
                  <span className="absolute bottom-4 right-4 rounded-full bg-black/60 px-3 py-1 text-[12px] font-medium text-white">
                    {active + 1} / {images.length}
                  </span>
                )}
              </button>
              {images.length > 1 && (
                <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
                  {images.map((src, i) => (
                    <button
                      key={src + i}
                      type="button"
                      onClick={() => setActive(i)}
                      aria-label={`Photo ${i + 1}`}
                      aria-current={i === active}
                      className={`h-20 w-28 shrink-0 overflow-hidden rounded-xl ring-2 transition ${
                        i === active ? "ring-lp-accent" : "ring-transparent opacity-70 hover:opacity-100"
                      }`}
                    >
                      <img src={src} alt="" className="size-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* features */}
            <Card title="Car features">
              {groups.length ? (
                <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                  {groups.map((g) => (
                    <div key={g.title}>
                      <h3 className="text-[15px] font-semibold text-lp-text">{g.title}</h3>
                      <ul className="mt-3 space-y-2">
                        {g.items.map((f) => (
                          <li key={f} className="flex items-start gap-2 text-[13px] capitalize text-lp-muted">
                            <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-lp-accent" />
                            {f}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-lp-muted">The owner hasn't listed extra features for this car yet.</p>
              )}
            </Card>

            {/* specifications */}
            <Card title="Specifications">
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {specs.map(({ icon: Icon, label, value }) => (
                  <div key={label} className="flex items-center gap-3 rounded-xl bg-lp-soft p-3.5">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-lp-accent-soft">
                      <Icon className="size-[18px] text-lp-accent-ink" strokeWidth={1.7} />
                    </span>
                    <div className="min-w-0">
                      <dt className="text-[11.5px] text-lp-muted">{label}</dt>
                      <dd className="truncate text-[14px] font-semibold text-lp-text">{value}</dd>
                    </div>
                  </div>
                ))}
              </dl>
            </Card>

            {vehicle.description && (
              <Card title="About this car">
                <p className="whitespace-pre-line text-[14px] leading-relaxed text-lp-muted">{vehicle.description}</p>
              </Card>
            )}

            {hasCoords && (
              <Card title="Where to pick it up">
                <div className="relative h-[280px] overflow-hidden rounded-xl">
                  <MapContainer center={[lat, lng]} zoom={14} scrollWheelZoom={false} className="size-full">
                    <TileLayer
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    />
                    <CircleMarker center={[lat, lng]} radius={10} pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#f7931e", fillOpacity: 1 }} />
                  </MapContainer>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="flex items-center gap-2 text-[13px] text-lp-muted">
                    <MapPin className="size-4 text-lp-accent" /> {vehicle.location_address || vehicle.locationAddress || "Exact spot shared after booking"}
                  </p>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[12.5px] font-semibold uppercase tracking-[0.04em] text-lp-accent-ink hover:underline"
                  >
                    Get directions
                  </a>
                </div>
              </Card>
            )}
          </div>

          {/* ------------------------------------------------ right column */}
          <aside id="journey" className="scroll-mt-24 space-y-5 lg:sticky lg:top-24">
            <Card title={sale ? "Interested in this car?" : "Your journey"}>
              <div className="grid grid-cols-2 gap-x-4 gap-y-5">
                <JourneyField label={sale ? "Viewing location" : "Pick-up location"} icon={MapPin} className="col-span-2">
                  <input
                    className={fieldCls}
                    placeholder="City or area"
                    value={pickupLocation}
                    onChange={(e) => setPickupLocation(e.target.value)}
                  />
                </JourneyField>
                {!sale && (
                  <>
                    <JourneyField label="Pick-up date" icon={CalendarDays}>
                      <input type="date" className={fieldCls} min={today} value={pickupDate} onChange={(e) => setPickupDate(e.target.value)} />
                    </JourneyField>
                    <JourneyField label="Drop-off date" icon={CalendarDays}>
                      <input
                        type="date"
                        className={fieldCls}
                        min={pickupDate || today}
                        value={returnDate}
                        onChange={(e) => setReturnDate(e.target.value)}
                      />
                    </JourneyField>
                  </>
                )}
              </div>
              {datesInvalid && <p className="mt-3 text-[12px] text-destructive">The drop-off date must be after the pick-up date.</p>}
            </Card>

            <Card title="Price breakdown">
              {sale ? (
                <dl className="space-y-3 text-[13.5px]">
                  <div className="flex justify-between">
                    <dt className="text-lp-text">Asking price</dt>
                    <dd className="font-semibold tabular-nums">{formatPrice(price)}</dd>
                  </div>
                  <p className="text-[12px] text-lp-muted">Final terms are agreed with the owner during checkout.</p>
                </dl>
              ) : (
                <dl className="space-y-3 text-[13.5px]">
                  <div className="flex justify-between">
                    <dt className="text-lp-text">Daily rate</dt>
                    <dd className="tabular-nums">{formatPrice(price)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-lp-text">Car rental {days ? `(${days} day${days === 1 ? "" : "s"})` : ""}</dt>
                    <dd className="tabular-nums">{days ? formatPrice(total) : "—"}</dd>
                  </div>
                  <div className="flex justify-between border-t border-lp-line pt-3 text-[15px] font-semibold">
                    <dt>Total payment</dt>
                    <dd className="tabular-nums text-lp-accent-ink">{days ? formatPrice(total) : "Choose dates"}</dd>
                  </div>
                </dl>
              )}

              <button
                type="button"
                onClick={continueToBooking}
                disabled={unavailable || !!datesInvalid}
                className="mt-6 flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-lp-accent text-[15px] font-semibold text-white transition hover:bg-lp-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {unavailable ? `Currently ${String(vehicle.status).toLowerCase()}` : sale ? "Continue to purchase" : days ? `Book now · ${formatPrice(total)}` : "Book now"}
                {!unavailable && <ArrowRight className="size-[18px]" />}
              </button>
              <p className="mt-3 flex items-center justify-center gap-1.5 text-[12px] text-lp-muted">
                <ShieldCheck className="size-3.5" /> Secure payment on the next step
              </p>
            </Card>

            {ownerName && (
              <section className="flex items-center gap-4 rounded-2xl border border-lp-line bg-lp-surface p-5">
                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-lp-accent-soft text-[15px] font-semibold text-lp-accent-ink">
                  {(vehicle.owner_first_name?.[0] || "") + (vehicle.owner_last_name?.[0] || "")}
                </span>
                <div className="min-w-0">
                  <p className="text-[12px] text-lp-muted">Listed by</p>
                  <p className="truncate text-[15px] font-semibold text-lp-text">{ownerName}</p>
                </div>
                <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-lp-soft px-3 py-1 text-[11.5px] text-lp-muted">
                  <ShieldCheck className="size-3.5 text-lp-accent" /> Owner
                </span>
              </section>
            )}
          </aside>
        </div>
      </main>

      {/* similar cars */}
      {similar === null || similar.length > 0 ? (
        <section className="bg-lp-soft py-16">
          <div className={container}>
            <div className="mb-8 flex items-end justify-between gap-4">
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-lp-accent-ink">You may also like</p>
                <h2 className="mt-2 font-display text-[26px] font-semibold text-lp-text">Similar {typeLabel(vehicle.type) ? `${typeLabel(vehicle.type)}s` : "cars"}</h2>
              </div>
              <Link to={`/Vehicles?type=${String(vehicle.type || "").toLowerCase()}`} className="text-[12.5px] font-semibold uppercase tracking-[0.04em] text-lp-accent-ink hover:underline">
                See all
              </Link>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {similar === null
                ? Array.from({ length: 4 }, (_, i) => <VehicleCardSkeleton key={i} />)
                : similar.map((v) => (
                    <VehicleCard
                      key={v.id}
                      vehicle={v}
                      price={formatPrice(vehiclePrice(v))}
                      favourite={favs.has(String(v.id))}
                      onFavourite={() => toggle(v.id)}
                      onBook={() => navigate(`/vehicle/${v.id}`, { state: { vehicle: v } })}
                    />
                  ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* mobile booking bar: the journey card sits far down on small screens */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-lp-line bg-lp-bg/95 py-3 pl-5 pr-[84px] backdrop-blur lg:hidden">
        <div className="flex items-center gap-3">
          <div className="min-w-0">
            <p className="truncate text-[16px] font-semibold tabular-nums text-lp-text">
              {formatPrice(!sale && days ? total : price)}
            </p>
            <p className="text-[11.5px] text-lp-muted">
              {sale ? "Asking price" : days ? `${days} day${days === 1 ? "" : "s"} total` : "per day"}
            </p>
          </div>
          <button
            type="button"
            disabled={unavailable}
            onClick={() =>
              sale || (days && !datesInvalid)
                ? continueToBooking()
                : document.getElementById("journey")?.scrollIntoView({ behavior: "smooth" })
            }
            className="ml-auto h-11 shrink-0 rounded-full bg-lp-accent px-5 text-[14px] font-semibold text-white transition hover:bg-lp-accent-hover disabled:opacity-50"
          >
            {unavailable ? String(vehicle.status) : sale ? "Continue" : days ? "Book now" : "Choose dates"}
          </button>
        </div>
      </div>

      {/* lightbox */}
      {lightbox && images.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" role="dialog" aria-modal="true" aria-label="Photos">
          <button type="button" onClick={() => setLightbox(false)} aria-label="Close" className="absolute right-5 top-5 grid size-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20">
            <X className="size-5" />
          </button>
          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setActive((i) => (i - 1 + images.length) % images.length)}
                aria-label="Previous photo"
                className="absolute left-4 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <ChevronLeft className="size-6" />
              </button>
              <button
                type="button"
                onClick={() => setActive((i) => (i + 1) % images.length)}
                aria-label="Next photo"
                className="absolute right-4 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <ChevronRight className="size-6" />
              </button>
            </>
          )}
          <img src={images[active]} alt={`${vehicle.make} ${vehicle.model} photo ${active + 1}`} className="max-h-[85vh] max-w-full rounded-xl object-contain" />
          <p className="absolute bottom-5 text-[13px] text-white/70">
            {active + 1} / {images.length}
          </p>
        </div>
      )}
    </>,
    "pb-[72px] lg:pb-0"
  );
}
