import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSettings } from "@/contexts/SettingContxt";
import { listVehicles } from "@/services/vehicleService";
import heroRoad from "@/assets/hero-road.jpg";
import {
  BookingWidget,
  container,
  FeatureRow,
  Hero,
  HowItWorks,
  OwnerCta,
  SectionHeading,
  SiteFooter,
  SiteHeader,
  TopBar,
  toVehiclesQuery,
  useFavourites,
  VehicleCard,
  VehicleCardSkeleton,
} from "@/components/landing/LandingKit";

export default function LandingPage() {
  const navigate = useNavigate();
  const { formatPrice } = useSettings();
  const { favs, toggle } = useFavourites();
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // Same endpoint and response shape as the Vehicles page (GET /api/vehicles)
        const { vehicles } = await listVehicles({ page: 1, limit: 8 });
        if (!cancelled) setVehicles(vehicles);
      } catch {
        if (!cancelled) setVehicles([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const priceOf = (v: any) =>
    formatPrice(Number(v.listing_type === "sale" ? v.selling_price : v.price ?? v.daily_rate) || 0);

  return (
    <div className="lp-page min-h-screen font-sans antialiased">
      <TopBar />
      <SiteHeader />

      <Hero
        image={heroRoad}
        focal="62% 62%"
        lineOne="Find the perfect car"
        lineTwo={
          <>
            For every <span className="text-lp-accent">journey</span>
          </>
        }
        body="Explore verified cars from trusted owners across Rwanda and enjoy the freedom to travel your way."
        cta="Book your ride"
        onCta={() => navigate("/Vehicles")}
      />

      <BookingWidget onSearch={(v) => navigate(toVehiclesQuery(v))} />

      <FeatureRow />

      <section id="fleet" className={`${container} scroll-mt-24 pb-20 pt-6`}>
        <SectionHeading
          eyebrow="Popular vehicles"
          title="Choose your perfect car"
          action={{ label: "View all vehicles", onClick: () => navigate("/Vehicles") }}
        />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {loading ? (
            Array.from({ length: 4 }, (_, i) => <VehicleCardSkeleton key={i} />)
          ) : vehicles.length ? (
            vehicles.slice(0, 8).map((v) => (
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
            <p className="col-span-full rounded-xl border border-lp-line py-14 text-center text-[13px] text-lp-muted">
              New cars are being listed — check back soon.
            </p>
          )}
        </div>
      </section>

      <HowItWorks />
      <OwnerCta />
      <SiteFooter />
    </div>
  );
}
