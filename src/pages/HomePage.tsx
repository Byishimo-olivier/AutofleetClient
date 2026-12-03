import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarCheck2, ChevronLeft, ChevronRight, Heart, LifeBuoy, SlidersHorizontal, type LucideIcon } from "lucide-react";
import { listVehicles } from "@/services/vehicleService";
import { useSettings } from "@/contexts/SettingContxt";
import heroSunset from "@/assets/hero-sunset.jpg";
import {
  BookingWidget,
  container,
  Hero,
  SectionHeading,
  SiteFooter,
  SiteHeader,
  TopBar,
  useAuthSnapshot,
  useFavourites,
  VehicleCard,
  VehicleCardSkeleton,
  type SearchValues,
} from "@/components/landing/LandingKit";

const CATEGORIES = [
  { value: "", label: "All" },
  { value: "suv", label: "SUV" },
  { value: "sedan", label: "Sedan" },
  { value: "van", label: "Van" },
  { value: "truck", label: "Truck" },
];

const EMPTY: SearchValues = { listing: "rent", location: "", pickup: "", dropoff: "", type: "" };

export default function HomePage() {
  const navigate = useNavigate();
  const { formatPrice } = useSettings();
  const { user } = useAuthSnapshot();
  const { favs, toggle } = useFavourites();

  const [vehicles, setVehicles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [query, setQuery] = useState<SearchValues>(EMPTY);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const withDates = query.listing === "rent" && query.pickup && query.dropoff;
      try {
        const res = await listVehicles({
          page,
          limit: 12,
          type: query.type || undefined,
          location: query.location.trim() || undefined,
          listing_type: query.listing,
          pickupDate: withDates ? query.pickup : undefined,
          returnDate: withDates ? query.dropoff : undefined,
        });
        if (cancelled) return;
        setVehicles(res.vehicles);
        setTotalPages(res.totalPages);
      } catch {
        if (!cancelled) setVehicles([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [page, query]);

  // The API filters by type, location and listing type; this only guards
  // against older records that have no listing_type set.
  const shown = useMemo(
    () => vehicles.filter((v) => (v.listing_type === "sale" ? "sale" : "rent") === query.listing),
    [vehicles, query.listing]
  );

  const firstName = user?.first_name || user?.name?.split(" ")[0];
  const priceOf = (v: any) =>
    formatPrice(Number(v.listing_type === "sale" ? v.selling_price : v.price ?? v.daily_rate) || 0);

  const quickLinks: { icon: LucideIcon; title: string; body: string; to: string; badge?: number }[] = [
    { icon: CalendarCheck2, title: "My bookings", body: "Upcoming trips and receipts", to: "/MyBookings" },
    { icon: Heart, title: "Saved cars", body: "Cars you've hearted", to: "/Vehicles?saved=1", badge: favs.size || undefined },
    { icon: SlidersHorizontal, title: "Advanced search", body: "Price, brand, fuel and map", to: "/Vehicles" },
    { icon: LifeBuoy, title: "Support", body: "Help with a booking", to: "/Support" },
  ];

  const updateQuery = (patch: Partial<SearchValues>) => {
    setQuery((q) => ({ ...q, ...patch }));
    setPage(1);
  };

  return (
    <div className="lp-page min-h-screen font-sans antialiased">
      <TopBar />
      <SiteHeader />

      <Hero
        image={heroSunset}
        focal="55% 70%"
        eyebrow={firstName ? `Welcome back, ${firstName}` : "Welcome back"}
        lineOne="Where are you"
        lineTwo={
          <>
            driving <span className="text-lp-accent">next?</span>
          </>
        }
        body="Search by area and dates to see what's free right now, then book in a couple of taps."
        cta="Browse all cars"
        onCta={() => navigate("/Vehicles")}
      />

      <BookingWidget
        initial={query}
        onSearch={(v) => {
          updateQuery(v);
          document.getElementById("fleet")?.scrollIntoView({ behavior: "smooth" });
        }}
      />

      <section className={`${container} grid gap-4 py-12 sm:grid-cols-2 lg:grid-cols-4`} aria-label="Shortcuts">
        {quickLinks.map(({ icon: Icon, title, body, to, badge }) => (
          <button
            key={title}
            type="button"
            onClick={() => navigate(to)}
            className="group flex items-center gap-4 rounded-xl border border-lp-line bg-lp-surface p-4 text-left transition hover:border-lp-accent/60"
          >
            <span className="relative grid size-12 shrink-0 place-items-center rounded-xl bg-lp-accent-soft">
              <Icon className="size-5 text-lp-accent-ink" strokeWidth={1.7} />
              {badge && (
                <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-lp-accent px-1 text-[10.5px] font-semibold text-white">
                  {badge}
                </span>
              )}
            </span>
            <span className="min-w-0">
              <span className="block text-[14px] font-semibold text-lp-text">{title}</span>
              <span className="block truncate text-[12px] text-lp-muted">{body}</span>
            </span>
          </button>
        ))}
      </section>

      <section id="fleet" className={`${container} scroll-mt-24 pb-24`}>
        <SectionHeading
          eyebrow={
            query.listing === "sale"
              ? "Cars for sale"
              : query.pickup && query.dropoff
                ? `Free ${query.pickup} → ${query.dropoff}`
                : "Ready to drive"
          }
          title={query.location ? `Available near ${query.location}` : "Available fleet"}
        >
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Vehicle category">
            {CATEGORIES.map((c) => (
              <button
                key={c.value || "all"}
                type="button"
                role="radio"
                aria-checked={query.type === c.value}
                onClick={() => updateQuery({ type: c.value })}
                className={`h-9 rounded-lg px-4 text-[12.5px] font-semibold transition ${
                  query.type === c.value
                    ? "bg-lp-accent text-white"
                    : "border border-lp-line text-lp-text hover:border-lp-accent hover:text-lp-accent-ink"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </SectionHeading>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {loading ? (
            Array.from({ length: 8 }, (_, i) => <VehicleCardSkeleton key={i} />)
          ) : shown.length ? (
            shown.map((v) => (
              <VehicleCard
                key={v.id}
                vehicle={v}
                price={priceOf(v)}
                favourite={favs.has(String(v.id))}
                onFavourite={() => toggle(v.id)}
                onBook={() => navigate(`/vehicle/${v.id}`, { state: { vehicle: v } })}
              />
            ))
          ) : (
            <div className="col-span-full rounded-xl border border-lp-line bg-lp-surface px-6 py-16 text-center">
              <p className="text-[15px] font-semibold">No cars match that search.</p>
              <p className="mt-1 text-[13px] text-lp-muted">Try another area, different dates or a wider category.</p>
              <button
                type="button"
                onClick={() => updateQuery(EMPTY)}
                className="mt-4 text-[13px] font-semibold text-lp-accent-ink hover:underline"
              >
                Clear search
              </button>
            </div>
          )}
        </div>

        {!loading && totalPages > 1 && (
          <nav className="mt-10 flex items-center justify-center gap-4 text-[13px]" aria-label="Pagination">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              aria-label="Previous page"
              className="grid size-10 place-items-center rounded-lg border border-lp-line transition hover:border-lp-accent disabled:opacity-30"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="tabular-nums text-lp-muted">
              Page <span className="font-semibold text-lp-text">{page}</span> of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              aria-label="Next page"
              className="grid size-10 place-items-center rounded-lg border border-lp-line transition hover:border-lp-accent disabled:opacity-30"
            >
              <ChevronRight className="size-4" />
            </button>
          </nav>
        )}
      </section>

      <SiteFooter />
    </div>
  );
}
