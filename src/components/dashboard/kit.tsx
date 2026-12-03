import React, { useEffect, useRef } from "react";
import { X, type LucideIcon } from "lucide-react";

/*
 * Shared building blocks for the signed-in dashboard pages.
 * Monochrome theme (see App.css): canvas background, white panels with small radii,
 * ink for primary actions, colour only for meaning (status, rating, hearts).
 */

/* ---------------------------------------------------------------- format */

export const fmtDate = (d?: string | Date | null, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  d ? new Date(d).toLocaleDateString("en-GB", { timeZone: "UTC", ...opts }) : "—";

export const fmtRange = (a?: string | null, b?: string | null) => {
  if (!a) return "—";
  if (!b || a === b) return fmtDate(a, { day: "numeric", month: "short", year: "numeric" });
  const sameYear = new Date(a).getUTCFullYear() === new Date(b).getUTCFullYear();
  return `${fmtDate(a, sameYear ? undefined : { day: "numeric", month: "short", year: "numeric" })} – ${fmtDate(b, { day: "numeric", month: "short", year: "numeric" })}`;
};

export const initials = (first?: string, last?: string) =>
  `${(first || "").charAt(0)}${(last || "").charAt(0)}`.toUpperCase() || "?";

export const compact = (n: number) =>
  new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n || 0);

export const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};

/* ---------------------------------------------------------------- layout */

export const Page: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = "" }) => (
  <div className={`mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8 ${className}`}>{children}</div>
);

export const PageHeader: React.FC<{
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  eyebrow?: string;
}> = ({ title, subtitle, actions, eyebrow }) => (
  <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div className="min-w-0">
      {eyebrow && <p className="af-label mb-1.5">{eyebrow}</p>}
      <h1 className="text-[22px] font-semibold tracking-[-0.015em] text-foreground">{title}</h1>
      {subtitle && <p className="mt-1 text-[13px] text-muted-foreground">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </header>
);

export const Panel: React.FC<{
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}> = ({ title, description, action, children, className = "", bodyClassName = "" }) => (
  <section className={`rounded-[8px] bg-card ${className}`}>
    {(title || action) && (
      <div className="flex items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          {title && <h2 className="text-[14px] font-semibold text-foreground">{title}</h2>}
          {description && <p className="mt-0.5 text-[12px] text-muted-foreground">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    )}
    <div className={`p-5 ${title || action ? "pt-4" : ""} ${bodyClassName}`}>{children}</div>
  </section>
);

/** Headline number tile. `delta` renders as "+12% vs last month" in text ink (no colour-only meaning). */
export const Stat: React.FC<{
  label: string;
  value: React.ReactNode;
  icon?: LucideIcon;
  hint?: React.ReactNode;
  loading?: boolean;
  onClick?: () => void;
}> = ({ label, value, icon: Icon, hint, loading, onClick }) => {
  const Comp: any = onClick ? "button" : "div";
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`flex flex-col rounded-[8px] bg-card p-4 text-left ${onClick ? "transition hover:shadow-lg focus-visible:outline-2 focus-visible:outline-foreground/40" : ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="af-label">{label}</span>
        {Icon && <Icon className="size-4 text-muted-foreground" strokeWidth={1.7} />}
      </div>
      {loading ? (
        <span className="mt-3 h-7 w-24 animate-pulse rounded bg-muted" />
      ) : (
        <span className="mt-2 text-[24px] font-semibold leading-tight tracking-[-0.02em] tabular-nums text-foreground">{value}</span>
      )}
      {hint && <span className="mt-1 text-[12px] text-muted-foreground">{hint}</span>}
    </Comp>
  );
};

/* --------------------------------------------------------------- buttons */

type BtnVariant = "primary" | "outline" | "ghost" | "danger";
const BTN: Record<BtnVariant, string> = {
  primary: "bg-foreground text-background hover:bg-foreground/85",
  outline: "border border-border bg-background text-foreground hover:border-foreground/40",
  ghost: "text-foreground hover:bg-muted",
  danger: "border border-border bg-background text-destructive hover:border-destructive/50 hover:bg-destructive/5",
};

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "md"; icon?: LucideIcon; loading?: boolean }
> = ({ variant = "outline", size = "md", icon: Icon, loading, className = "", children, disabled, ...p }) => (
  <button
    type="button"
    {...p}
    disabled={disabled || loading}
    className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[6px] font-medium transition disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-foreground/50 ${
      size === "sm" ? "h-8 px-2.5 text-[12px]" : "h-9 px-3.5 text-[13px]"
    } ${BTN[variant]} ${className}`}
  >
    {loading ? (
      <span className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" />
    ) : (
      Icon && <Icon className={size === "sm" ? "size-3.5" : "size-4"} strokeWidth={1.8} />
    )}
    {children}
  </button>
);

/* --------------------------------------------------------------- status */

const STATUS: Record<string, { label: string; dot: string }> = {
  pending: { label: "Pending", dot: "bg-amber-500" },
  confirmed: { label: "Confirmed", dot: "bg-foreground" },
  active: { label: "On trip", dot: "bg-emerald-500" },
  completed: { label: "Completed", dot: "bg-neutral-400" },
  cancelled: { label: "Cancelled", dot: "bg-red-500" },
  // vehicles
  available: { label: "Available", dot: "bg-emerald-500" },
  rented: { label: "Rented", dot: "bg-foreground" },
  maintenance: { label: "Maintenance", dot: "bg-amber-500" },
  inactive: { label: "Awaiting approval", dot: "bg-neutral-400" },
  // contracts
  issued: { label: "Awaiting signature", dot: "bg-amber-500" },
  signed: { label: "Signed", dot: "bg-emerald-500" },
  void: { label: "Void", dot: "bg-neutral-400" },
  // feedback
  resolved: { label: "Replied", dot: "bg-emerald-500" },
  awaiting: { label: "Awaiting reply", dot: "bg-amber-500" },
};

/** Status chip: coloured dot + text label (never colour alone). */
export const StatusBadge: React.FC<{ status?: string; className?: string }> = ({ status = "", className = "" }) => {
  const s = STATUS[status.toLowerCase()] || { label: status || "—", dot: "bg-neutral-400" };
  return (
    <span className={`inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-background px-2 text-[11.5px] font-medium text-foreground ${className}`}>
      <span className={`size-1.5 rounded-full ${s.dot}`} aria-hidden="true" />
      {s.label}
    </span>
  );
};

/* ------------------------------------------------------------------ tabs */

export function Tabs<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count?: number }[];
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1 rounded-[8px] bg-muted p-1">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={`inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2.5 text-[12.5px] transition ${
              on ? "bg-background font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {o.label}
            {o.count !== undefined && <span className={`tabular-nums text-[11px] ${on ? "text-muted-foreground" : ""}`}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/* ----------------------------------------------------------------- input */

export const fieldCls =
  "h-9 w-full rounded-[6px] border border-input bg-background px-3 text-[13px] text-foreground outline-none transition placeholder:text-muted-foreground focus:border-foreground/60 disabled:opacity-60 dark:[color-scheme:dark]";

export const Field: React.FC<{ label: string; hint?: string; error?: string; children: React.ReactNode; className?: string; htmlFor?: string }> = ({
  label,
  hint,
  error,
  children,
  className = "",
  htmlFor,
}) => (
  <label className={`block ${className}`} htmlFor={htmlFor}>
    <span className="mb-1.5 block text-[12px] font-medium text-foreground">{label}</span>
    {children}
    {error ? <span className="mt-1 block text-[11.5px] text-destructive">{error}</span> : hint && <span className="mt-1 block text-[11.5px] text-muted-foreground">{hint}</span>}
  </label>
);

export const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }> = ({ checked, onChange, label, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? "bg-foreground" : "bg-neutral-300 dark:bg-neutral-600"}`}
  >
    <span className={`absolute top-0.5 size-4 rounded-full bg-background shadow-sm transition-transform ${checked ? "translate-x-[18px]" : "translate-x-0.5"}`} />
  </button>
);

/* ----------------------------------------------------------------- empty */

export const Empty: React.FC<{ icon?: LucideIcon; title: string; body?: React.ReactNode; action?: React.ReactNode; compact?: boolean }> = ({
  icon: Icon,
  title,
  body,
  action,
  compact = false,
}) => (
  <div className={`flex flex-col items-center text-center ${compact ? "py-8" : "py-14"}`}>
    {Icon && (
      <span className="mb-3 grid size-10 place-items-center rounded-full bg-muted">
        <Icon className="size-[18px] text-muted-foreground" strokeWidth={1.7} />
      </span>
    )}
    <p className="text-[13.5px] font-medium text-foreground">{title}</p>
    {body && <p className="mt-1 max-w-sm text-[12.5px] text-muted-foreground">{body}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const Skeleton: React.FC<{ className?: string }> = ({ className = "" }) => <div className={`animate-pulse rounded bg-muted ${className}`} />;

export const ErrorNote: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div className="flex items-center justify-between gap-3 rounded-[8px] border border-destructive/30 bg-destructive/5 px-4 py-3 text-[13px] text-foreground">
    <span>{message}</span>
    {onRetry && (
      <Button size="sm" variant="outline" onClick={onRetry}>
        Try again
      </Button>
    )}
  </div>
);

/* ----------------------------------------------------------------- modal */

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  side?: boolean;
}> = ({ open, onClose, title, description, children, footer, size = "md", side = false }) => {
  const ref = useRef<HTMLDivElement>(null);
  // Keep the latest onClose without re-running the open/focus effect: callers usually pass an
  // inline function, and re-running on every render stole focus from inputs while typing.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    document.addEventListener("keydown", onKey);
    const t = window.setTimeout(() => ref.current?.querySelector<HTMLElement>("input,select,textarea,button:not([data-close])")?.focus(), 30);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(t);
      document.body.style.overflow = "";
      prev?.focus?.();
    };
  }, [open]);
  if (!open) return null;
  const width = size === "sm" ? "max-w-md" : size === "lg" ? "max-w-3xl" : size === "xl" ? "max-w-6xl" : "max-w-xl";
  return (
    <div className="fixed inset-0 z-[10000] flex" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/35 backdrop-blur-[1px]" onClick={onClose} />
      <div
        ref={ref}
        className={
          side
            ? "relative ml-auto flex h-full w-full max-w-[460px] flex-col bg-background shadow-2xl"
            : `relative m-auto flex max-h-[92vh] w-[calc(100%-2rem)] ${width} flex-col rounded-[10px] bg-background shadow-2xl`
        }
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-foreground">{title}</h2>
            {description && <p className="mt-0.5 text-[12.5px] text-muted-foreground">{description}</p>}
          </div>
          <button type="button" data-close onClick={onClose} aria-label="Close" className="-m-1 grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="size-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
};

/* ----------------------------------------------------------------- chart */

/** Tooltip body for recharts: label + value rows in text ink. */
export const ChartTooltip: React.FC<any> = ({ active, payload, label, valueFormatter = (v: number) => v, labelFormatter = (l: any) => l }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[6px] border border-border bg-popover px-3 py-2 text-[12px] shadow-lg">
      <p className="mb-1 font-medium text-foreground">{labelFormatter(label)}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-muted-foreground">
          <span className="size-2 rounded-full" style={{ background: p.color || p.fill || "var(--chart-1)" }} />
          <span className="text-foreground tabular-nums">{valueFormatter(p.value)}</span>
          <span>{p.name}</span>
        </p>
      ))}
    </div>
  );
};

/** Shared axis/grid styling for recharts (recessive). */
export const axisProps = {
  tick: { fontSize: 11, fill: "var(--muted-foreground)" },
  tickLine: false,
  axisLine: false,
} as const;

/** Thin horizontal meter (magnitude, single ink hue). */
export const Meter: React.FC<{ value: number; max?: number; label?: string }> = ({ value, max = 100, label }) => (
  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted" role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={label}>
    <div className="h-full rounded-full bg-foreground transition-[width] duration-500" style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }} />
  </div>
);

/** Car thumbnail with graceful fallback. */
export const Thumb: React.FC<{ src?: string | null; alt: string; className?: string }> = ({ src, alt, className = "size-10" }) => (
  <span className={`relative block shrink-0 overflow-hidden rounded-[6px] bg-muted ${className}`}>
    {src ? (
      <img
        src={src}
        alt={alt}
        loading="lazy"
        className="size-full object-cover"
        onError={(e) => {
          (e.currentTarget as HTMLImageElement).style.display = "none";
        }}
      />
    ) : null}
  </span>
);
