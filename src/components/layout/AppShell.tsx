import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Bell,
  CalendarDays,
  Car,
  CircleUser,
  FileSignature,
  Clock3,
  Crown,
  LayoutGrid,
  LifeBuoy,
  LogOut,
  Menu,
  MessageSquare,
  Navigation,
  PieChart,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  WalletCards,
  X,
  type LucideIcon,
} from "lucide-react";
import { Toaster } from "sonner";
import { apiClient } from "@/services/apiClient";
import { useSettings } from "@/contexts/SettingContxt";
import { FEATURES } from "@/config/features";
import { authService } from "@/services/authService";

type Role = "customer" | "owner" | "admin";

interface UserProfile {
  id: string | number;
  email: string;
  first_name?: string;
  last_name?: string;
  name?: string;
  role: Role;
}

interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Only highlight on an exact match (for index routes like /admin). */
  exact?: boolean;
}

const NAV: Record<Role, { main: NavItem[]; secondary: NavItem[] }> = {
  owner: {
    main: [
      { label: "Dashboard", to: "/dashboard", icon: LayoutGrid },
      { label: "Vehicles", to: "/Management-vehicles", icon: Car },
      { label: "Bookings", to: "/booking", icon: CalendarDays },
      { label: "Contracts", to: "/contracts", icon: FileSignature },
      { label: "Feedback", to: "/feedback", icon: MessageSquare },
      { label: "Analytics", to: "/analytics", icon: BarChart3 },
    ],
    secondary: FEATURES.subscriptions ? [{ label: "Subscription", to: "/subscription-plans", icon: Crown }] : [],
  },
  admin: {
    main: [
      { label: "Dashboard", to: "/admin", icon: LayoutGrid, exact: true },
      { label: "Users", to: "/admin/users", icon: Users },
      { label: "Vehicles", to: "/admin/vehicles", icon: Car },
      { label: "Bookings", to: "/admin/bookings", icon: CalendarDays },
      { label: "Reports", to: "/admin/reports", icon: PieChart },
    ],
    secondary: [
      { label: "Notifications", to: "/admin/notifications", icon: Bell },
      { label: "Disputes", to: "/admin/disputes", icon: MessageSquare },
      ...(FEATURES.subscriptions ? [{ label: "Subscriptions", to: "/admin/subscriptions", icon: WalletCards }] : []),
      { label: "System settings", to: "/admin/settings", icon: SlidersHorizontal },
    ],
  },
  customer: {
    main: [
      { label: "Vehicles", to: "/Vehicles", icon: Car },
      { label: "My bookings", to: "/MyBookings", icon: CalendarDays },
      { label: "Contracts", to: "/contracts", icon: FileSignature },
    ],
    secondary: [{ label: "Support", to: "/Support", icon: LifeBuoy }],
  },
};

const readStoredUser = (): UserProfile | null => {
  for (const key of ["user", "autofleet_user"]) {
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.role) return parsed as UserProfile;
    } catch {
      /* ignore malformed entries */
    }
  }
  return null;
};

const tokenIsValid = () => {
  const token = localStorage.getItem("autofleet_token");
  if (!token) return false;
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return !(payload.exp && payload.exp < Date.now() / 1000);
  } catch {
    return false;
  }
};

const clearAuth = () => {
  authService.logout();
  localStorage.removeItem("user");
  localStorage.removeItem("token");
};

const displayName = (u: UserProfile | null) => {
  if (!u) return "";
  if (u.first_name || u.last_name) return `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim();
  return u.name || u.email?.split("@")[0] || "";
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "U";

/** Live clock + timezone label for the top bar, e.g. "01:48 PM (UTC +2)". */
const useClock = () => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const offset = -now.getTimezoneOffset() / 60;
  const sign = offset >= 0 ? "+" : "−";
  const time = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const city = (Intl.DateTimeFormat().resolvedOptions().timeZone || "").split("/").pop()?.replace(/_/g, " ");
  return { label: `${time} (UTC ${sign}${Math.abs(offset)})`, city };
};

export const BrandMark: React.FC<{ className?: string }> = ({ className = "" }) => (
  <span className={`flex items-center gap-2 ${className}`}>
    <span className="grid size-7 place-items-center rounded-[5px] bg-foreground text-background">
      <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
        <path d="M5 17 L11 7 H14 L8 17 Z" fill="currentColor" />
        <path d="M11 17 L17 7 H20 L14 17 Z" fill="currentColor" opacity=".55" />
      </svg>
    </span>
    <span className="text-[11px] font-bold uppercase leading-[1.05] tracking-[0.02em] text-foreground">
      Autofleet
      <br />
      Hub
    </span>
  </span>
);

const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const clock = useClock();
  const { settings } = useSettings();
  const [user, setUser] = useState<UserProfile | null>(() => readStoredUser());
  const [authed, setAuthed] = useState<boolean>(() => tokenIsValid());
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Refresh the profile once; drop the session if the server rejects it.
  useEffect(() => {
    if (!authed) return;
    let cancelled = false;
    apiClient
      .get("/auth/profile")
      .then((res: any) => {
        if (!cancelled && res?.success && res.data) {
          setUser(res.data as UserProfile);
          localStorage.setItem("user", JSON.stringify(res.data));
        }
      })
      .catch((err: any) => {
        if (!cancelled && (err?.status === 401 || err?.status === 403)) {
          clearAuth();
          setAuthed(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [authed]);

  useEffect(() => {
    if (!authed) navigate("/login", { replace: true });
  }, [authed, navigate]);

  useEffect(() => setDrawerOpen(false), [location.pathname]);

  const role: Role = (user?.role?.toLowerCase() as Role) || "customer";
  const nav = NAV[role] ?? NAV.customer;
  const name = displayName(user);

  const isActive = useMemo(() => {
    const path = location.pathname.toLowerCase();
    return (item: NavItem) => {
      const to = item.to.toLowerCase();
      return item.exact ? path === to : path === to || path.startsWith(`${to}/`);
    };
  }, [location.pathname]);

  const handleLogout = async () => {
    try {
      await apiClient.post("/auth/logout");
    } catch {
      /* endpoint optional */
    }
    clearAuth();
    setUser(null);
    navigate("/login", { replace: true });
  };

  if (!authed) return null;

  const NavButton = ({ item }: { item: NavItem }) => {
    const active = isActive(item);
    const Icon = item.icon;
    return (
      <button
        type="button"
        onClick={() => navigate(item.to)}
        aria-current={active ? "page" : undefined}
        className={`group flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-[7px] text-left text-[13px] transition-colors ${
          active
            ? "bg-sidebar-accent font-medium text-foreground"
            : "text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-foreground"
        }`}
      >
        <Icon className="size-[17px] shrink-0" strokeWidth={active ? 2 : 1.6} />
        <span className="truncate">{item.label}</span>
      </button>
    );
  };

  const sidebar = (
    <nav className="flex h-full flex-col px-3 py-4" aria-label="Main">
      <div className="space-y-0.5">
        {nav.main.map((item) => (
          <NavButton key={item.to} item={item} />
        ))}
      </div>

      {nav.secondary.length > 0 && (
        <div className="mt-6 space-y-0.5">
          {nav.secondary.map((item) => (
            <NavButton key={item.to} item={item} />
          ))}
        </div>
      )}

      <div className="mt-auto space-y-0.5 pt-6">
        <NavButton item={{ label: "Profile", to: "/profile", icon: CircleUser }} />
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-[7px] text-left text-[13px] text-sidebar-foreground transition-colors hover:bg-sidebar-accent/70 hover:text-foreground"
        >
          <LogOut className="size-[17px]" strokeWidth={1.6} />
          Log out
        </button>
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-screen flex-col bg-canvas print:bg-white">
      {/* Top bar */}
      <header className="sticky top-0 z-40 flex h-14 items-center border-b border-sidebar-border bg-background pr-4 lg:pr-6 print:hidden">
        <div className="flex h-full items-center gap-2 pl-3 lg:w-[188px] lg:pl-5">
          <button
            type="button"
            className="grid size-9 place-items-center rounded-md text-foreground hover:bg-muted lg:hidden"
            onClick={() => setDrawerOpen((o) => !o)}
            aria-label={drawerOpen ? "Close menu" : "Open menu"}
          >
            {drawerOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
          <button type="button" onClick={() => navigate(nav.main[0].to)} aria-label="Home">
            <BrandMark />
          </button>
        </div>

        <div className="hidden items-center gap-6 text-[12.5px] text-foreground/80 md:flex">
          <span className="flex items-center gap-1.5">
            <Clock3 className="size-[15px]" strokeWidth={1.6} />
            {clock.label}
          </span>
          {clock.city && (
            <span className="flex items-center gap-1.5">
              <Navigation className="size-[14px]" strokeWidth={1.6} />
              {clock.city}
            </span>
          )}
        </div>

        <div className="ml-auto flex items-center gap-3">
          {role === "owner" && FEATURES.subscriptions && (
            <button
              type="button"
              onClick={() => navigate("/subscription-plans")}
              className="flex h-7 items-center gap-1.5 rounded-[6px] bg-foreground px-2.5 text-[11.5px] font-medium text-background transition-opacity hover:opacity-85"
            >
              <Crown className="size-3.5" /> PRO features
            </button>
          )}
          {role === "admin" && (
            <span className="flex h-7 items-center gap-1.5 rounded-[6px] bg-foreground px-2.5 text-[11.5px] font-medium text-background">
              <ShieldCheck className="size-3.5" /> Admin
            </span>
          )}
          <button
            type="button"
            onClick={() => navigate("/profile")}
            title={name || "Profile"}
            className="grid size-8 place-items-center rounded-full bg-neutral-200 text-[11px] font-semibold text-neutral-800 ring-2 ring-background transition hover:ring-neutral-300 dark:bg-neutral-700 dark:text-neutral-100"
          >
            {initials(name)}
          </button>
        </div>
      </header>

      <div className="flex flex-1">
        {/* Desktop sidebar */}
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-[188px] shrink-0 border-r border-sidebar-border bg-sidebar lg:block print:hidden">
          {sidebar}
        </aside>

        {/* Mobile drawer */}
        {drawerOpen && (
          <>
            <div className="fixed inset-0 top-14 z-30 bg-black/30 lg:hidden" onClick={() => setDrawerOpen(false)} />
            <aside className="fixed bottom-0 left-0 top-14 z-40 w-[220px] border-r border-sidebar-border bg-sidebar lg:hidden">
              {sidebar}
            </aside>
          </>
        )}

        <main className="min-w-0 flex-1">{children}</main>
      </div>
      <Toaster
        position="bottom-right"
        theme={settings?.darkMode ? "dark" : "light"}
        offset={88}
        toastOptions={{ className: "!rounded-[8px] !text-[13px]" }}
      />
    </div>
  );
};

export default AppShell;
