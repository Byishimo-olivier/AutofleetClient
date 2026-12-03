import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import {
  ArrowRight,
  CalendarClock,
  Car,
  Check,
  CheckCircle2,
  Crown,
  Inbox,
  Loader2,
  Plus,
  Sparkles,
  Star,
  Wallet,
  X,
  AlertCircle,
} from "lucide-react";
import { apiClient } from "@/services/apiClient";
import { aiService } from "@/services/aiService";
import { useSettings } from "@/contexts/SettingContxt";
import { authService } from "@/services/authService";
import { resolveImage } from "@/services/vehicleService";
import { errorText, ownerApi } from "@/services/ownerService";
import { FEATURES } from "@/config/features";
import {
  axisProps,
  Button,
  ChartTooltip,
  compact,
  Empty,
  ErrorNote,
  fmtDate,
  fmtRange,
  greeting,
  Meter,
  Page,
  PageHeader,
  Panel,
  Skeleton,
  Stat,
  StatusBadge,
  Tabs,
  Thumb,
} from "@/components/dashboard/kit";

type Metric = "bookings" | "revenue";

const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { formatPrice } = useSettings();
  const user = authService.getCurrentUser() as any;

  const [data, setData] = useState<any>(null);
  const [sub, setSub] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [metric, setMetric] = useState<Metric>("bookings");
  const [busy, setBusy] = useState<string | null>(null);
  const [insights, setInsights] = useState<string[] | null>(null);
  const [payment, setPayment] = useState<{ state: "verifying" | "ok" | "fail"; message: string } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [d, s] = await Promise.all([
        ownerApi.dashboard(),
        FEATURES.subscriptions ? ownerApi.subscription().catch(() => null) : Promise.resolve(null),
      ]);
      if (!d) throw new Error("No data");
      setData(d);
      setSub(s);
    } catch (e: any) {
      setError(errorText(e, "We couldn't load your dashboard."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /* Card-payment return (paid mode): /dashboard?payment_status=verifying&transaction_id=..&tx_ref=.. */
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const tx = q.get("transaction_id");
    const ref = q.get("tx_ref");
    if (!FEATURES.subscriptions || q.get("payment_status") !== "verifying" || !tx || !ref) return;
    setPayment({ state: "verifying", message: "Confirming your subscription payment…" });
    apiClient
      .get(`/subscriptions/verify-flw?transaction_id=${encodeURIComponent(tx)}&tx_ref=${encodeURIComponent(ref)}`)
      .then((r: any) => {
        setPayment(r.success ? { state: "ok", message: "Your subscription is active." } : { state: "fail", message: r.message || "Payment could not be verified." });
        if (r.success) load();
      })
      .catch((e) => setPayment({ state: "fail", message: errorText(e, "Payment could not be verified.") }))
      .finally(() => navigate("/dashboard", { replace: true }));
  }, [location.search, navigate, load]);

  /* AI insights only once there is something to talk about */
  useEffect(() => {
    if (!data || data.totalBookings === 0) return;
    // Cache per day (and booking count) so we don't spend the AI quota on every page view.
    const cacheKey = `af_insights_${new Date().toISOString().slice(0, 10)}_${data.totalBookings}`;
    if (Number(localStorage.getItem("af_insights_pause") || 0) > Date.now()) return; // AI unavailable recently — don't retry yet
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
      if (Array.isArray(cached) && cached.length) {
        setInsights(cached);
        return;
      }
    } catch {
      /* ignore bad cache */
    }
    let cancelled = false;
    aiService
      .getInsights({
        totalVehicles: data.totalVehicles,
        totalBookings: data.totalBookings,
        activeBookings: data.activeBookings,
        revenueThisMonth: data.revenueThisMonth,
        revenueLastMonth: data.revenueLastMonth,
        avgRating: data.avgRating,
        fleetStatus: data.fleetStatus,
      })
      .then((list) => {
        if (cancelled) return;
        const useful = (list || []).filter((s) => s && !/unable|error connecting/i.test(s)).slice(0, 3);
        setInsights(useful.length ? useful : null);
        if (!useful.length) localStorage.setItem("af_insights_pause", String(Date.now() + 60 * 60 * 1000));
        if (useful.length) {
          Object.keys(localStorage).filter((k) => k.startsWith("af_insights_")).forEach((k) => localStorage.removeItem(k));
          localStorage.setItem(cacheKey, JSON.stringify(useful));
        }
      })
      .catch(() => !cancelled && setInsights(null));
    return () => {
      cancelled = true;
    };
  }, [data]);

  const decide = async (id: string, status: "confirmed" | "cancelled") => {
    setBusy(id);
    try {
      const updated: any = await ownerApi.setBookingStatus(id, status);
      toast.success(
        status === "confirmed"
          ? updated?.contract
            ? `Booking confirmed — contract ${updated.contract.number} sent to the customer to sign.`
            : "Booking confirmed — the customer has been notified."
          : "Request declined."
      );
      await load();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const fleet = data?.fleetStatus || {};
  const fleetRows = [
    { key: "available", label: "Available", value: fleet.available || 0 },
    { key: "rented", label: "On rental", value: fleet.rented || 0 },
    { key: "maintenance", label: "Maintenance", value: fleet.maintenance || 0 },
    { key: "inactive", label: "Awaiting approval", value: fleet.inactive || 0 },
  ];
  const fleetTotal = data?.totalVehicles || 0;

  const pending = useMemo(() => (data?.upcomingBookings || []).filter((b: any) => b.status === "pending"), [data]);
  const pickups = useMemo(() => (data?.upcomingBookings || []).filter((b: any) => b.status === "confirmed"), [data]);

  const delta = (now = 0, before = 0) => {
    if (!before) return now ? "New this month" : "No activity yet";
    const pct = Math.round(((now - before) / before) * 100);
    return `${pct >= 0 ? "+" : ""}${pct}% vs last month`;
  };

  const trend = data?.bookingTrends || [];
  const trendHasData = trend.some((d: any) => d[metric] > 0);
  const firstName = user?.first_name || user?.firstName || "";

  return (
    <Page>
      <PageHeader
        eyebrow={new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
        title={`${greeting()}${firstName ? `, ${firstName}` : ""}`}
        subtitle="Here's how your fleet is doing."
        actions={
          <>
            <Button icon={CalendarClock} onClick={() => navigate("/booking")}>
              Bookings
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => navigate("/Management-vehicles?new=1")}>
              Add vehicle
            </Button>
          </>
        }
      />

      {error && (
        <div className="mb-5">
          <ErrorNote message={error} onRetry={() => { setLoading(true); load(); }} />
        </div>
      )}

      {/* Subscription nudge */}
      {FEATURES.subscriptions && !loading && sub && !sub.is_active && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[8px] bg-foreground px-5 py-4 text-background">
          <div className="flex items-center gap-3">
            <Crown className="size-5 shrink-0" />
            <div>
              <p className="text-[14px] font-semibold">You don't have an active plan</p>
              <p className="text-[12.5px] opacity-70">
                Basic covers up to 5 cars, Premium is unlimited.{sub.free_mode ? " Plans are free during the launch period." : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate("/subscription-plans")}
            className="inline-flex h-9 items-center gap-1.5 rounded-[6px] bg-background px-3.5 text-[13px] font-medium text-foreground hover:opacity-90"
          >
            See plans <ArrowRight className="size-4" />
          </button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Revenue this month"
          icon={Wallet}
          loading={loading}
          value={formatPrice(data?.revenueThisMonth || 0)}
          hint={data && `${delta(data.revenueThisMonth, data.revenueLastMonth)} · ${compact(data.myRevenue)} all time`}
          onClick={() => navigate("/analytics")}
        />
        <Stat
          label="On trip today"
          icon={Car}
          loading={loading}
          value={data?.activeBookings ?? 0}
          hint={data && `${data.totalBookings} booking${data.totalBookings === 1 ? "" : "s"} in total`}
          onClick={() => navigate("/booking?status=active")}
        />
        <Stat
          label="Requests to answer"
          icon={Inbox}
          loading={loading}
          value={data?.pendingBookings ?? 0}
          hint={data?.pendingBookings ? "Waiting for your reply" : "You're all caught up"}
          onClick={() => navigate("/booking?status=pending")}
        />
        <Stat
          label="Rating"
          icon={Star}
          loading={loading}
          value={data?.avgRating ? `${data.avgRating.toFixed(1)} / 5` : "—"}
          hint={data && (data.totalReviews ? `${data.totalReviews} review${data.totalReviews === 1 ? "" : "s"} · ${data.awaitingReply} to reply` : "No reviews yet")}
          onClick={() => navigate("/feedback")}
        />
      </div>

      {/* Trend + fleet */}
      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <Panel
          className="lg:col-span-2"
          title={metric === "bookings" ? "New bookings" : "Booked income"}
          description="Last 30 days"
          action={
            <Tabs<Metric>
              label="Chart metric"
              value={metric}
              onChange={setMetric}
              options={[
                { value: "bookings", label: "Bookings" },
                { value: "revenue", label: "Revenue" },
              ]}
            />
          }
        >
          <div className="h-[240px]">
            {loading ? (
              <Skeleton className="size-full" />
            ) : trendHasData ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barCategoryGap="22%">
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="date" {...axisProps} tickFormatter={(d) => fmtDate(d)} minTickGap={28} />
                  <YAxis {...axisProps} allowDecimals={false} width={48} tickFormatter={(v) => (metric === "revenue" ? compact(v) : v)} />
                  <Tooltip
                    cursor={{ fill: "var(--muted)" }}
                    content={
                      <ChartTooltip
                        labelFormatter={(d: string) => fmtDate(d, { weekday: "short", day: "numeric", month: "short" })}
                        valueFormatter={(v: number) => (metric === "revenue" ? formatPrice(v) : v)}
                      />
                    }
                  />
                  <Bar
                    dataKey={metric}
                    name={metric === "revenue" ? "booked" : metric}
                    fill="var(--chart-1)"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={18}
                    animationDuration={400}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <Empty compact icon={CalendarClock} title="No bookings in the last 30 days" body="New requests will show up here as soon as customers book your cars." />
            )}
          </div>
        </Panel>

        <Panel
          title="Fleet"
          description={loading ? " " : `${fleetTotal} vehicle${fleetTotal === 1 ? "" : "s"}`}
          action={
            <Button size="sm" variant="ghost" onClick={() => navigate("/Management-vehicles")}>
              Manage <ArrowRight className="size-3.5" />
            </Button>
          }
        >
          {loading ? (
            <div className="space-y-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-8" />
              ))}
            </div>
          ) : fleetTotal === 0 ? (
            <Empty
              compact
              icon={Car}
              title="No vehicles yet"
              body="Add your first car to start receiving bookings."
              action={
                <Button variant="primary" size="sm" icon={Plus} onClick={() => navigate("/Management-vehicles?new=1")}>
                  Add vehicle
                </Button>
              }
            />
          ) : (
            <ul className="space-y-4">
              {fleetRows.map((r) => (
                <li key={r.key}>
                  <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
                    <StatusBadge status={r.key} />
                    <span className="tabular-nums text-muted-foreground">
                      <span className="font-medium text-foreground">{r.value}</span> · {fleetTotal ? Math.round((r.value / fleetTotal) * 100) : 0}%
                    </span>
                  </div>
                  <Meter value={r.value} max={fleetTotal} label={r.label} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Requests + pickups */}
      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <Panel
          className="lg:col-span-2"
          title="Needs your reply"
          description="Confirm or decline new booking requests"
          action={
            pending.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => navigate("/booking?status=pending")}>
                View all <ArrowRight className="size-3.5" />
              </Button>
            )
          }
          bodyClassName="!pt-2"
        >
          {loading ? (
            <Skeleton className="h-28" />
          ) : pending.length === 0 ? (
            <Empty compact icon={CheckCircle2} title="No requests waiting" body="You'll see new booking requests here." />
          ) : (
            <ul className="divide-y divide-border">
              {pending.map((b: any) => (
                <li key={b.id} className="flex flex-wrap items-center gap-3 py-3">
                  <Thumb src={b.image ? resolveImage(b.image) : null} alt={b.vehicle} className="h-11 w-14" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium">
                      {b.customer} <span className="font-normal text-muted-foreground">· {b.vehicle}</span>
                    </p>
                    <p className="truncate text-[12px] text-muted-foreground">
                      {fmtRange(b.start_date, b.end_date)} · {b.days} day{b.days === 1 ? "" : "s"} · {formatPrice(b.total_amount)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="danger" icon={X} loading={busy === b.id} onClick={() => decide(b.id, "cancelled")}>
                      Decline
                    </Button>
                    <Button size="sm" variant="primary" icon={Check} loading={busy === b.id} onClick={() => decide(b.id, "confirmed")}>
                      Confirm
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Upcoming pick-ups" description="Confirmed trips starting soon" bodyClassName="!pt-2">
          {loading ? (
            <Skeleton className="h-28" />
          ) : pickups.length === 0 ? (
            <Empty compact icon={CalendarClock} title="Nothing scheduled" />
          ) : (
            <ul className="divide-y divide-border">
              {pickups.map((b: any) => (
                <li key={b.id} className="flex items-center gap-3 py-3">
                  <span className="grid w-11 shrink-0 place-items-center rounded-[6px] bg-muted py-1 text-center leading-tight">
                    <span className="text-[10px] uppercase text-muted-foreground">{fmtDate(b.start_date, { month: "short" })}</span>
                    <span className="text-[16px] font-semibold tabular-nums">{fmtDate(b.start_date, { day: "numeric" })}</span>
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium">{b.vehicle}</p>
                    <p className="truncate text-[12px] text-muted-foreground">
                      {b.customer} · {b.pickup_location || "Pick-up spot TBC"}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Recent + top */}
      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <Panel
          className="lg:col-span-2"
          title="Recent bookings"
          action={
            <Button size="sm" variant="ghost" onClick={() => navigate("/booking")}>
              All bookings <ArrowRight className="size-3.5" />
            </Button>
          }
          bodyClassName="!px-0 !pt-2 !pb-1"
        >
          {loading ? (
            <div className="px-5 pb-4">
              <Skeleton className="h-40" />
            </div>
          ) : !data?.recentBookings?.length ? (
            <Empty compact icon={CalendarClock} title="No bookings yet" body="Once customers book your cars, the latest ones appear here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-[13px]">
                <thead>
                  <tr className="text-left">
                    {["Customer", "Vehicle", "Dates", "Total", "Status"].map((h, i) => (
                      <th key={h} className={`af-label px-5 pb-2 font-medium ${i === 3 ? "text-right" : ""}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.recentBookings.map((b: any) => (
                    <tr key={b.id} className="border-t border-border">
                      <td className="px-5 py-2.5 font-medium">{b.customer}</td>
                      <td className="px-5 py-2.5 text-muted-foreground">{b.vehicle}</td>
                      <td className="whitespace-nowrap px-5 py-2.5 text-muted-foreground">{fmtRange(b.start_date, b.end_date)}</td>
                      <td className="whitespace-nowrap px-5 py-2.5 text-right tabular-nums">{formatPrice(b.total_amount)}</td>
                      <td className="px-5 py-2.5">
                        <StatusBadge status={b.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <div className="flex flex-col gap-3">
          <Panel title="Top earners" description="By booked income" bodyClassName="!pt-2">
            {loading ? (
              <Skeleton className="h-28" />
            ) : !data?.topVehicles?.length ? (
              <Empty compact icon={Wallet} title="No income yet" />
            ) : (
              <ol className="space-y-3">
                {data.topVehicles.map((v: any, i: number) => (
                  <li key={v.id}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="truncate">
                        <span className="mr-1.5 tabular-nums text-muted-foreground">{i + 1}.</span>
                        {v.name}
                      </span>
                      <span className="shrink-0 tabular-nums font-medium">{formatPrice(v.revenue)}</span>
                    </div>
                    <Meter value={v.revenue} max={data.topVehicles[0].revenue} label={`${v.name} revenue`} />
                  </li>
                ))}
              </ol>
            )}
          </Panel>

          {insights && (
            <Panel title={<span className="flex items-center gap-1.5"><Sparkles className="size-4" /> Insights</span>} description="Generated from your recent activity" bodyClassName="!pt-2">
              <ul className="space-y-2.5">
                {insights.map((s, i) => (
                  <li key={i} className="flex gap-2 text-[12.5px] leading-relaxed text-foreground/85">
                    <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-foreground" />
                    {s}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>

      {/* Payment verification (paid mode only) */}
      {payment && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Payment status">
          <div className="w-full max-w-sm rounded-[10px] bg-background p-6 text-center shadow-2xl">
            <span className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-muted">
              {payment.state === "verifying" ? (
                <Loader2 className="size-6 animate-spin" />
              ) : payment.state === "ok" ? (
                <CheckCircle2 className="size-6 text-emerald-600" />
              ) : (
                <AlertCircle className="size-6 text-destructive" />
              )}
            </span>
            <p className="text-[15px] font-semibold">{payment.state === "verifying" ? "Verifying payment" : payment.state === "ok" ? "Payment confirmed" : "Payment not confirmed"}</p>
            <p className="mt-1 text-[13px] text-muted-foreground">{payment.message}</p>
            {payment.state !== "verifying" && (
              <Button className="mt-5 w-full" variant="primary" onClick={() => setPayment(null)}>
                Continue
              </Button>
            )}
          </div>
        </div>
      )}
    </Page>
  );
};

export default DashboardPage;
