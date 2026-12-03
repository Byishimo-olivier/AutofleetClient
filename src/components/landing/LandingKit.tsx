import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Car,
  CarFront,
  ChevronDown,
  Fuel,
  Headset,
  Heart,
  KeyRound,
  MapPin,
  Menu,
  Moon,
  Settings2,
  ShieldCheck,
  Sun,
  Tag,
  Users,
  WalletCards,
  X,
  type LucideIcon,
} from "lucide-react";
import { authService } from "@/services/authService";
import { STATIC_BASE_URL } from "@/services/apiClient";
import { useSettings } from "@/contexts/SettingContxt";
import { FEATURES as FLAGS } from "@/config/features";

/* Shared building blocks for the public pages (LandingPage "/", HomePage "/home"). */

export const FALLBACK_IMG = "https://placehold.co/640x400/f3f4f6/9ca3af?text=No+photo";
const FAV_KEY = "autofleet_favourites"; // shared with the Vehicles page

export const vehicleImage = (v: any) => {
  let imgs: any = v?.image ? [v.image] : v?.images;
  if (typeof imgs === "string") {
    try {
      imgs = JSON.parse(imgs);
    } catch {
      imgs = [];
    }
  }
  const img = Array.isArray(imgs) && imgs.length ? imgs[0] : null;
  if (!img) return FALLBACK_IMG;
  if (/^https?:\/\//.test(img)) return img;
  return `${STATIC_BASE_URL}${img.startsWith("/") ? img : `/${img}`}`;
};

export const dashboardPathFor = (role?: string) => {
  switch (role?.toLowerCase()) {
    case "admin":
      return "/admin";
    case "owner":
      return "/dashboard";
    default:
      return "/Vehicles";
  }
};

/** Auth snapshot that follows login/logout events fired by authService. */
export const useAuthSnapshot = () => {
  const read = () => ({ authed: authService.isAuthenticated(), user: authService.getCurrentUser() as any });
  const [snap, setSnap] = useState(read);
  useEffect(() => {
    const onChange = () => setSnap(read());
    window.addEventListener("storage", onChange);
    return () => window.removeEventListener("storage", onChange);
  }, []);
  return snap;
};

/** Favourites saved in localStorage — the same list the Vehicles page uses. */
export const useFavourites = () => {
  const [favs, setFavs] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]").map(String));
    } catch {
      return new Set();
    }
  });
  const toggle = (id: string | number) =>
    setFavs((prev) => {
      const next = new Set(prev);
      const k = String(id);
      next.has(k) ? next.delete(k) : next.add(k);
      localStorage.setItem(FAV_KEY, JSON.stringify([...next]));
      return next;
    });
  return { favs, toggle };
};

export type Listing = "rent" | "sale";

export interface SearchValues {
  listing: Listing;
  location: string;
  pickup: string;
  dropoff: string;
  type: string;
}

/** Vehicles page URL carrying the booking-widget values. */
export const toVehiclesQuery = (v: Partial<SearchValues>) => {
  const q = new URLSearchParams();
  if (v.listing) q.set("listing", v.listing);
  if (v.location?.trim()) q.set("location", v.location.trim());
  if (v.listing !== "sale" && v.pickup) q.set("pickup", v.pickup);
  if (v.listing !== "sale" && v.dropoff) q.set("return", v.dropoff);
  if (v.type) q.set("type", v.type);
  const s = q.toString();
  return `/Vehicles${s ? `?${s}` : ""}`;
};

export const container = "mx-auto w-full max-w-[1180px] px-5 sm:px-6";

/* ------------------------------------------------------------------ logo */

export const LandingLogo: React.FC<{ inverted?: boolean }> = ({ inverted }) => (
  <span className="flex items-center gap-2.5">
    <svg viewBox="0 0 44 30" className="h-[30px] w-[44px]" aria-hidden="true">
      <path d="M5 26a17 17 0 0 1 34 0" fill="none" stroke="var(--lp-accent)" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M11 13.5l2.2 2.2M22 8.5v3.1M33 13.5l-2.2 2.2" stroke="var(--lp-accent)" strokeWidth="2" strokeLinecap="round" />
      <path d="M22 26l8.5-9" stroke={inverted ? "#fff" : "var(--lp-text)"} strokeWidth="3" strokeLinecap="round" />
      <circle cx="22" cy="26" r="3.2" fill={inverted ? "#fff" : "var(--lp-text)"} />
    </svg>
    <span className="leading-none">
      <span className={`block font-display text-[21px] font-semibold tracking-[-0.01em] ${inverted ? "text-white" : "text-lp-text"}`}>
        Auto<span className="text-lp-accent">Fleet</span>
      </span>
      <span className={`mt-0.5 block whitespace-nowrap text-[9.5px] font-medium uppercase tracking-[0.22em] ${inverted ? "text-white/60" : "text-lp-muted"}`}>
        Hub · Car rental
      </span>
    </span>
  </span>
);

/* ---------------------------------------------------------- theme toggle */

/** Light/dark switch using the app-wide darkMode setting (saved locally for visitors). */
export const ThemeToggle: React.FC<{ className?: string }> = ({ className = "" }) => {
  const { settings, updateSetting } = useSettings();
  const dark = !!settings?.darkMode;
  return (
    <button
      type="button"
      onClick={() => updateSetting("darkMode", !dark)}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
      className={`grid size-8 place-items-center rounded-md transition ${className}`}
    >
      {dark ? <Sun className="size-4" strokeWidth={1.8} /> : <Moon className="size-4" strokeWidth={1.8} />}
    </button>
  );
};

/* -------------------------------------------------------------- top bar */

export const TopBar: React.FC = () => (
  <div className="hidden bg-lp-topbar text-[12px] text-lp-topbar-text md:block">
    <div className={`${container} flex h-10 items-center justify-between gap-6`}>
      <span className="flex items-center gap-2">
        <Headset className="size-4" strokeWidth={1.7} /> 24/7 support via live chat
      </span>
      <span className="flex items-center gap-2">
        <ShieldCheck className="size-4" strokeWidth={1.7} /> Verified owners only
      </span>
      <span className="hidden items-center gap-2 lg:flex">
        <BadgeCheck className="size-4" strokeWidth={1.7} /> Transparent daily prices
      </span>
      <span className="hidden items-center gap-2 lg:flex">
        <WalletCards className="size-4" strokeWidth={1.7} /> Secure payments
      </span>
      <span className="flex items-center gap-3">
        <span className="font-medium">RWF</span>
        <span className="h-3.5 w-px bg-white/20" />
        <ThemeToggle className="-mr-1.5 text-lp-topbar-text hover:bg-white/10" />
      </span>
    </div>
  </div>
);

/* --------------------------------------------------------------- buttons */

export const AccentButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ className = "", ...p }) => (
  <button
    {...p}
    className={`inline-flex items-center justify-center gap-2 rounded-lg bg-lp-accent px-6 text-[13px] font-semibold uppercase tracking-[0.04em] text-white transition hover:bg-lp-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lp-accent disabled:opacity-60 ${className}`}
  />
);

export const OutlineButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ className = "", ...p }) => (
  <button
    {...p}
    className={`inline-flex items-center justify-center gap-2 rounded-lg border border-lp-line px-4 text-[12px] font-semibold uppercase tracking-[0.04em] text-lp-text transition hover:border-lp-accent hover:text-lp-accent-ink disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-lp-line disabled:hover:text-lp-text ${className}`}
  />
);

/* --------------------------------------------------------------- header */

const NAV_LINKS = [
  { label: "Home", to: "/" },
  { label: "Vehicles", to: "/Vehicles" },
  { label: "How it works", to: "/#how" },
  { label: "List your car", to: "/register" },
  { label: "Contact us", to: "/#contact" },
];

export const SiteHeader: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { authed, user } = useAuthSnapshot();
  const [open, setOpen] = useState(false);
  const home = authed ? "/home" : "/";

  const go = (to: string) => {
    setOpen(false);
    if (to === "/") return navigate(home);
    if (to.startsWith("/#")) {
      const el = document.getElementById(to.slice(2));
      if (el) return el.scrollIntoView({ behavior: "smooth" });
      return navigate(to);
    }
    navigate(to);
  };
  const isActive = (to: string) => to === "/" && (pathname === "/" || pathname === "/home");

  const logout = () => {
    authService.logout();
    localStorage.removeItem("user");
    setOpen(false);
    navigate("/");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-lp-line bg-lp-bg/95 backdrop-blur">
      <div className={`${container} flex h-[74px] items-center gap-6`}>
        <Link to={home} aria-label="AutoFleet Hub home">
          <LandingLogo />
        </Link>

        <nav className="ml-auto hidden items-center gap-8 lg:flex" aria-label="Main">
          {NAV_LINKS.map((l) => (
            <button
              key={l.label}
              type="button"
              onClick={() => go(l.to)}
              aria-current={isActive(l.to) ? "page" : undefined}
              className={`relative py-2 text-[12.5px] font-semibold uppercase tracking-[0.04em] transition ${
                isActive(l.to) ? "text-lp-accent-ink" : "text-lp-text hover:text-lp-accent-ink"
              }`}
            >
              {l.label}
              {isActive(l.to) && <span className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-lp-accent" />}
            </button>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-4 lg:ml-4">
          {authed ? (
            <>
              <button
                type="button"
                onClick={() => navigate(dashboardPathFor(user?.role))}
                className="hidden text-[13px] font-medium text-lp-text hover:text-lp-accent-ink sm:block"
              >
                My account
              </button>
              <button type="button" onClick={logout} className="hidden text-[13px] text-lp-muted hover:text-lp-text xl:block">
                Log out
              </button>
            </>
          ) : (
            <Link to="/login" className="hidden text-[13px] font-medium text-lp-text hover:text-lp-accent-ink sm:block">
              Log in
            </Link>
          )}
          <span className="hidden sm:block">
            <AccentButton className="h-11 whitespace-nowrap px-7" onClick={() => navigate("/Vehicles")}>
              Book now
            </AccentButton>
          </span>
          <ThemeToggle className="text-lp-text hover:bg-lp-disc md:hidden" />
          <button
            type="button"
            className="grid size-10 place-items-center rounded-lg text-lp-text hover:bg-lp-disc lg:hidden"
            onClick={() => setOpen((o) => !o)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-lp-line bg-lp-bg lg:hidden">
          <div className={`${container} flex flex-col py-3`}>
            {NAV_LINKS.map((l) => (
              <button
                key={l.label}
                type="button"
                onClick={() => go(l.to)}
                className="py-3 text-left text-[13px] font-semibold uppercase tracking-[0.04em] text-lp-text"
              >
                {l.label}
              </button>
            ))}
            <div className="mt-2 flex gap-5 border-t border-lp-line pt-4 text-[13px] text-lp-text">
              {authed ? (
                <>
                  <button type="button" onClick={() => go(dashboardPathFor(user?.role))} className="font-medium">
                    My account
                  </button>
                  <button type="button" onClick={logout} className="text-lp-muted">
                    Log out
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className="font-medium">
                    Log in
                  </Link>
                  <Link to="/register" className="text-lp-muted">
                    Create account
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};

/* ----------------------------------------------------------------- hero */

export const Hero: React.FC<{
  image: string;
  eyebrow?: string;
  lineOne: string;
  lineTwo: React.ReactNode;
  body: string;
  cta: string;
  onCta: () => void;
  focal?: string;
}> = ({ image, eyebrow, lineOne, lineTwo, body, cta, onCta, focal = "65% 60%" }) => (
  <section className="relative isolate overflow-hidden bg-[#0b0d11]">
    <img
      src={image}
      alt=""
      aria-hidden="true"
      className="absolute inset-0 -z-10 size-full object-cover"
      style={{ objectPosition: focal }}
    />
    <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgb(8_10_14/0.85)_0%,rgb(8_10_14/0.6)_38%,rgb(8_10_14/0.08)_72%)]" />
    <div className="absolute inset-x-0 bottom-0 -z-10 h-48 bg-gradient-to-t from-black/50 to-transparent" />
    <div className={`${container} pb-48 pt-16 sm:pt-20 lg:pb-52 lg:pt-24`}>
      {eyebrow && <p className="mb-4 text-[14px] font-medium text-white/85">{eyebrow}</p>}
      <h1 className="font-display text-white">
        <span className="block text-[28px] font-light leading-tight sm:text-[38px]">{lineOne}</span>
        <span className="block text-[34px] font-semibold leading-tight sm:text-[48px]">{lineTwo}</span>
      </h1>
      <p className="mt-5 max-w-[400px] text-[14.5px] leading-[1.75] text-white/85">{body}</p>
      <AccentButton className="mt-9 h-12 px-7" onClick={onCta}>
        {cta} <ArrowRight className="size-[18px]" />
      </AccentButton>
    </div>
  </section>
);

/* ----------------------------------------------------- booking widget */

const TYPES = [
  { value: "", label: "Any type" },
  { value: "suv", label: "SUV" },
  { value: "sedan", label: "Sedan" },
  { value: "van", label: "Van" },
  { value: "truck", label: "Truck" },
];

const Field: React.FC<{ label: string; icon: LucideIcon; children: React.ReactNode; className?: string }> = ({
  label,
  icon: Icon,
  children,
  className = "",
}) => (
  <label className={`relative block min-w-0 cursor-text px-4 py-3 lg:py-2 ${className}`}>
    <span className="block text-[11.5px] font-semibold text-lp-text">{label}</span>
    <span className="relative mt-1.5 flex items-center gap-2">
      {children}
      <Icon className="pointer-events-none size-4 shrink-0 text-lp-accent" strokeWidth={1.8} />
    </span>
  </label>
);

// Native date pickers keep working: the browser's own icon is stretched invisibly over the field.
const inputCls =
  "w-full min-w-0 appearance-none bg-transparent text-[13.5px] text-lp-text outline-none placeholder:text-lp-faint dark:[color-scheme:dark] [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0";

export const BookingWidget: React.FC<{
  initial?: Partial<SearchValues>;
  onSearch: (v: SearchValues) => void;
}> = ({ initial, onSearch }) => {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Listing | "list">(initial?.listing ?? "rent");
  const [v, setV] = useState<SearchValues>({ listing: "rent", location: "", pickup: "", dropoff: "", type: "", ...initial });
  const today = new Date().toISOString().slice(0, 10);

  const tabs: { key: Listing | "list"; label: string; icon: LucideIcon }[] = [
    { key: "rent", label: "Rent a car", icon: Car },
    { key: "sale", label: "Buy a car", icon: Tag },
    { key: "list", label: "List your car", icon: KeyRound },
  ];

  return (
    <div className={`${container} relative z-10 -mt-36 lg:-mt-40`}>
      <div className="rounded-2xl bg-lp-frame p-2.5 lp-shadow sm:p-3">
        <div className="flex gap-1 overflow-x-auto px-1 pb-2.5 pt-0.5" role="tablist" aria-label="What do you want to do?">
          {tabs.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-4 py-2.5 text-[13px] font-medium transition ${
                tab === key ? "bg-white/10 text-white" : "text-white/55 hover:text-white/85"
              }`}
            >
              <Icon className={`size-4 ${tab === key ? "text-lp-accent" : ""}`} strokeWidth={1.8} />
              {label}
            </button>
          ))}
        </div>

        {tab === "list" ? (
          <div className="flex flex-col items-start justify-between gap-4 rounded-xl bg-lp-surface px-6 py-6 sm:flex-row sm:items-center">
            <div>
              <p className="text-[15px] font-semibold text-lp-text">Own a car? Earn while it's parked.</p>
              <p className="mt-1 text-[13px] text-lp-muted">
                Create an owner account, add photos and a daily price, and start taking bookings.
              </p>
            </div>
            <AccentButton className="h-12 shrink-0 px-6" onClick={() => navigate("/register")}>
              Start listing <ArrowRight className="size-4" />
            </AccentButton>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSearch({ ...v, listing: tab });
            }}
            className="grid items-center gap-y-1 rounded-xl bg-lp-surface p-2 sm:grid-cols-2 lg:flex lg:divide-x lg:divide-lp-line"
          >
            <Field label={tab === "rent" ? "Pick-up location" : "Location"} icon={MapPin} className="sm:col-span-2 lg:flex-[1.4]">
              <input
                className={inputCls}
                placeholder="Enter a city or area"
                value={v.location}
                onChange={(e) => setV({ ...v, location: e.target.value })}
              />
            </Field>
            {tab === "rent" && (
              <>
                <Field label="Pick-up date" icon={CalendarDays} className="lg:flex-1">
                  <input
                    type="date"
                    className={inputCls}
                    min={today}
                    value={v.pickup}
                    onChange={(e) => setV({ ...v, pickup: e.target.value })}
                  />
                </Field>
                <Field label="Drop-off date" icon={CalendarDays} className="lg:flex-1">
                  <input
                    type="date"
                    className={inputCls}
                    min={v.pickup || today}
                    value={v.dropoff}
                    onChange={(e) => setV({ ...v, dropoff: e.target.value })}
                  />
                </Field>
              </>
            )}
            <Field label="Car type" icon={ChevronDown} className={tab === "rent" ? "lg:flex-1" : "sm:col-span-2 lg:flex-1"}>
              <select
                className={`${inputCls} cursor-pointer`}
                value={v.type}
                onChange={(e) => setV({ ...v, type: e.target.value })}
              >
                {TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
            <div className="p-2 sm:col-span-2 lg:pl-3">
              <AccentButton type="submit" className="h-12 w-full whitespace-nowrap px-6 lg:w-auto">
                {tab === "rent" ? "Search cars" : "Find cars"}
              </AccentButton>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

/* ---------------------------------------------------------- features */

const FEATURES: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: BadgeCheck, title: "Transparent pricing", body: "The daily price you see is the price you pay." },
  { icon: ShieldCheck, title: "Verified owners", body: "Every owner and car is checked before listing." },
  { icon: CarFront, title: "Wide selection", body: "From city sedans to 4x4s and 14-seat vans." },
  { icon: Headset, title: "24/7 support", body: "Live chat whenever you need help on the road." },
];

export const FeatureRow: React.FC = () => (
  <section className={`${container} py-12`}>
    <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-lp-line">
      {FEATURES.map(({ icon: Icon, title, body }) => (
        <div key={title} className="flex gap-4 lg:px-7 lg:first:pl-2">
          <Icon className="size-9 shrink-0 text-lp-accent" strokeWidth={1.4} />
          <div>
            <h3 className="text-[13.5px] font-semibold text-lp-text">{title}</h3>
            <p className="mt-1 text-[12.5px] leading-relaxed text-lp-muted">{body}</p>
          </div>
        </div>
      ))}
    </div>
  </section>
);

/* ------------------------------------------------------ section heading */

export const SectionHeading: React.FC<{
  eyebrow: string;
  title: string;
  action?: { label: string; onClick: () => void };
  center?: boolean;
  children?: React.ReactNode;
}> = ({ eyebrow, title, action, center, children }) => (
  <div className={`mb-8 flex flex-wrap gap-4 ${center ? "flex-col items-center text-center" : "items-end justify-between"}`}>
    <div>
      <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-lp-accent-ink">{eyebrow}</p>
      <h2 className="mt-2 font-display text-[26px] font-semibold tracking-[-0.01em] text-lp-text sm:text-[30px]">{title}</h2>
    </div>
    {children}
    {action && (
      <button
        type="button"
        onClick={action.onClick}
        className="flex items-center gap-2 text-[12.5px] font-semibold uppercase tracking-[0.04em] text-lp-accent-ink transition-[gap] hover:gap-3"
      >
        {action.label} <ArrowRight className="size-4" />
      </button>
    )}
  </div>
);

/* --------------------------------------------------------- vehicle card */

export const VehicleCard: React.FC<{
  vehicle: any;
  price: string;
  favourite: boolean;
  onFavourite: () => void;
  onBook: () => void;
}> = ({ vehicle: v, price, favourite, onFavourite, onBook }) => {
  const unavailable = v.status === "Rented" || v.status === "Sold";
  const isSale = v.listing_type === "sale";
  const specs = [
    v.seats ? { icon: Users, text: `${v.seats} seats` } : null,
    v.transmission ? { icon: Settings2, text: String(v.transmission) } : null,
    v.fuel_type ? { icon: Fuel, text: String(v.fuel_type) } : null,
  ].filter(Boolean) as { icon: LucideIcon; text: string }[];

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-xl border border-lp-line bg-lp-surface transition duration-300 hover:-translate-y-0.5 hover:shadow-[var(--lp-card-shadow)]">
      <div className="relative aspect-[16/10] overflow-hidden bg-lp-disc">
        <img
          src={vehicleImage(v)}
          alt={`${v.make} ${v.model}`}
          loading="lazy"
          className={`size-full object-cover transition duration-500 group-hover:scale-[1.04] ${unavailable ? "opacity-55 grayscale" : ""}`}
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = FALLBACK_IMG;
          }}
        />
        <button
          type="button"
          onClick={onFavourite}
          aria-pressed={favourite}
          aria-label={favourite ? "Remove from saved cars" : "Save car"}
          className="absolute right-3 top-3 z-10 grid size-8 place-items-center rounded-full bg-white/90 text-[#15171c] shadow-sm transition hover:scale-105"
        >
          <Heart className={`size-4 ${favourite ? "fill-heart text-heart" : ""}`} strokeWidth={1.8} />
        </button>
        {(unavailable || isSale) && (
          <span
            className={`absolute left-3 top-3 rounded-md px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-white ${
              unavailable ? "bg-black/75" : "bg-lp-accent"
            }`}
          >
            {unavailable ? v.status : "For sale"}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <p className="text-[11.5px] capitalize text-lp-muted">{String(v.type || "Vehicle").toLowerCase() === "suv" ? "SUV" : v.type || "Vehicle"}</p>
        <h3 className="mt-1 truncate text-[15px] font-semibold text-lp-text">
          {/* stretched link: the whole card opens the details page */}
          <button
            type="button"
            onClick={onBook}
            className="text-left after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-lp-accent"
          >
            {v.make} {v.model}
          </button>
        </h3>
        {specs.length > 0 && (
          <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] capitalize text-lp-muted">
            {specs.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-1.5">
                <Icon className="size-3.5" strokeWidth={1.7} /> {text}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div className="min-w-0">
            <p className="truncate text-[17px] font-bold leading-tight tabular-nums text-lp-accent-ink">{price}</p>
            <p className="text-[11.5px] text-lp-muted">{isSale ? "Asking price" : "per day"}</p>
          </div>
          <OutlineButton className="relative z-10 h-9 shrink-0" onClick={onBook}>
            {unavailable || isSale ? "View" : "Book now"}
          </OutlineButton>
        </div>
      </div>
    </article>
  );
};

export const VehicleCardSkeleton = () => (
  <div className="overflow-hidden rounded-xl border border-lp-line bg-lp-surface">
    <div className="aspect-[16/10] animate-pulse bg-lp-disc" />
    <div className="space-y-2.5 p-4">
      <div className="h-3 w-1/4 animate-pulse rounded bg-lp-disc" />
      <div className="h-4 w-2/3 animate-pulse rounded bg-lp-disc" />
      <div className="h-3 w-1/2 animate-pulse rounded bg-lp-disc" />
    </div>
  </div>
);

/* ------------------------------------------------------- how it works */

const STEPS: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: MapPin, title: "Choose location", body: "Tell us where you want to start and we show verified cars parked nearby." },
  { icon: CalendarDays, title: "Pick your dates", body: "See real availability instantly — no back-and-forth with owners." },
  { icon: CarFront, title: "Book & drive", body: "Pay securely, get the owner's contact, and collect the keys on the day." },
];

export const HowItWorks: React.FC = () => (
  <section id="how" className="scroll-mt-24 bg-lp-soft py-20">
    <div className={container}>
      <SectionHeading eyebrow="How it works" title="Rent a car in three easy steps" center />
      <div className="mt-4 grid gap-5 md:grid-cols-3">
        {STEPS.map(({ icon: Icon, title, body }, i) => (
          <article
            key={title}
            className="relative rounded-xl border border-lp-line bg-lp-surface p-7 transition hover:border-lp-accent/50"
          >
            <span className="absolute right-6 top-5 font-display text-[40px] font-semibold leading-none text-lp-disc">
              0{i + 1}
            </span>
            <span className="grid size-14 place-items-center rounded-xl bg-lp-accent-soft">
              <Icon className="size-6 text-lp-accent-ink" strokeWidth={1.6} />
            </span>
            <h3 className="mt-6 text-[16px] font-semibold text-lp-text">{title}</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-lp-muted">{body}</p>
          </article>
        ))}
      </div>
    </div>
  </section>
);

/* ---------------------------------------------------------- owner CTA */

export const OwnerCta: React.FC = () => {
  const navigate = useNavigate();
  return (
    <section className={`${container} py-20`}>
      <div className="relative flex flex-col items-start gap-6 overflow-hidden rounded-2xl bg-lp-topbar px-8 py-12 text-white md:flex-row md:items-center md:justify-between md:px-14">
        <div className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full bg-lp-accent/25 blur-3xl" />
        <div className="relative">
          <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-lp-accent">For car owners</p>
          <h2 className="mt-2 font-display text-[26px] font-semibold sm:text-[30px]">Turn your car into income</h2>
          <p className="mt-2 max-w-md text-[14px] leading-relaxed text-white/70">
            List it on AutoFleet Hub, set your own price and availability, and get paid for the days it would sit parked.
          </p>
        </div>
        <AccentButton className="relative h-12 px-7" onClick={() => navigate("/register")}>
          List your car <ArrowRight className="size-4" />
        </AccentButton>
      </div>
    </section>
  );
};

/* -------------------------------------------------------------- footer */

export const SiteFooter: React.FC = () => (
  <footer id="contact" className="scroll-mt-24 bg-lp-topbar text-white">
    <div className={`${container} grid gap-10 py-14 md:grid-cols-[1.5fr_1fr_1fr_1fr]`}>
      <div>
        <LandingLogo inverted />
        <p className="mt-4 max-w-xs text-[13px] leading-relaxed text-white/60">
          Verified cars from trusted owners across Rwanda, booked in minutes.
        </p>
        <p className="mt-4 flex items-center gap-2 text-[13px] text-white/75">
          <Headset className="size-4 text-lp-accent" /> Live chat support, 24/7
        </p>
      </div>
      {[
        { h: "Rent", items: [["Browse cars", "/Vehicles"], ["My bookings", "/MyBookings"], ["Support", "/Support"]] },
        { h: "Owners", items: [["List your car", "/register"], ["Owner dashboard", "/dashboard"], ...(FLAGS.subscriptions ? [["Plans", "/subscription-plans"]] : [])] },
        { h: "Account", items: [["Log in", "/login"], ["Sign up", "/register"], ["Reset password", "/forgot-password"]] },
      ].map((col) => (
        <div key={col.h}>
          <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-white">{col.h}</p>
          <ul className="mt-4 space-y-2.5">
            {col.items.map(([label, to]) => (
              <li key={label}>
                <Link to={to} className="text-[13px] text-white/60 transition hover:text-lp-accent">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
    <div className="border-t border-white/10">
      <p className={`${container} py-5 text-[12px] text-white/45`}>
        © {new Date().getFullYear()} AutoFleet Hub. All rights reserved.
      </p>
    </div>
  </footer>
);
