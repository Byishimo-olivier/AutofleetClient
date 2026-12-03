import React, { useCallback, useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { BarChart3, Download, FileText, Star } from "lucide-react";
import { useSettings } from "@/contexts/SettingContxt";
import { resolveImage } from "@/services/vehicleService";
import { errorText, ownerApi } from "@/services/ownerService";
import { axisProps, Button, ChartTooltip, compact, Empty, ErrorNote, Meter, Page, PageHeader, Panel, Skeleton, Stat, StatusBadge, Tabs, Thumb } from "@/components/dashboard/kit";

type Period = "3" | "6" | "12";

const MonthlyBars: React.FC<{ data: any[]; dataKey: "revenue" | "bookings"; name: string; format: (n: number) => string; yFormat?: (n: number) => string }> = ({
  data,
  dataKey,
  name,
  format,
  yFormat,
}) => (
  <ResponsiveContainer width="100%" height="100%">
    <BarChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }} barCategoryGap="28%">
      <CartesianGrid vertical={false} stroke="var(--border)" />
      <XAxis dataKey="label" {...axisProps} />
      <YAxis {...axisProps} width={52} allowDecimals={false} tickFormatter={yFormat} />
      <Tooltip cursor={{ fill: "var(--muted)" }} content={<ChartTooltip valueFormatter={format} labelFormatter={(l: string) => l} />} />
      <Bar dataKey={dataKey} name={name} fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={40} />
    </BarChart>
  </ResponsiveContainer>
);

const AnalyticsPage: React.FC = () => {
  const { formatPrice } = useSettings();
  const [period, setPeriod] = useState<Period>("6");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const d = await ownerApi.summary(Number(period));
      if (!d) throw new Error("No data");
      setData(d);
    } catch (e) {
      setError(errorText(e, "We couldn't load analytics."));
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    load();
  }, [load]);

  const t = data?.totals;
  const vehicles: any[] = data?.vehicles || [];
  const hasBookings = (data?.monthly || []).some((m: any) => m.bookings > 0);
  const periodLabel = `last ${period} months`;
  const statusRows = data ? (["pending", "confirmed", "active", "completed", "cancelled"] as const).map((s) => ({ s, n: data.statusBreakdown?.[s] || 0 })) : [];
  const statusMax = Math.max(1, ...statusRows.map((r) => r.n));

  /* ------------------------------------------------------------ export */

  const rowsForExport = () =>
    vehicles.map((v) => ({
      Vehicle: v.name,
      Year: v.year ?? "",
      Plate: v.plate ?? "",
      Status: v.status,
      Revenue: v.revenue,
      Bookings: v.bookings,
      "Days booked (30d)": v.listing_type === "rent" ? v.bookedDays : "",
      "Utilisation %": v.utilization ?? "",
      Rating: v.reviews ? v.rating : "",
      Reviews: v.reviews,
    }));

  const exportCsv = () => {
    const rows = rowsForExport();
    if (!rows.length) return toast.error("Nothing to export yet.");
    const head = Object.keys(rows[0]);
    const esc = (x: any) => `"${String(x ?? "").replace(/"/g, '""')}"`;
    const csv = [head.map(esc).join(","), ...rows.map((r) => head.map((h) => esc((r as any)[h])).join(","))].join("\r\n");
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `autofleet-vehicles-${period}m.csv` });
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = async () => {
    if (!vehicles.length) return toast.error("Nothing to export yet.");
    setExporting(true);
    try {
      const [pdf, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
      const JsPDF: any = (pdf as any).jsPDF || pdf.default;
      const doc = new JsPDF({ orientation: "landscape" });
      doc.setFontSize(16);
      doc.text("AutoFleet Hub — fleet performance", 14, 18);
      doc.setFontSize(10);
      doc.setTextColor(110);
      doc.text(`Period: ${periodLabel} · generated ${new Date().toLocaleDateString("en-GB")}`, 14, 25);
      doc.text(
        `Revenue ${formatPrice(t.revenue)}  ·  Bookings ${t.bookings}  ·  Utilisation ${t.utilization}%  ·  Avg rating ${t.avgRating || "—"}`,
        14,
        31
      );
      const rows = rowsForExport();
      autoTable(doc, {
        startY: 37,
        head: [Object.keys(rows[0])],
        body: rows.map((r) => Object.values(r).map((v, i) => (i === 4 ? formatPrice(Number(v)) : String(v)))),
        styles: { fontSize: 9, cellPadding: 2.5 },
        headStyles: { fillColor: [22, 22, 22], textColor: 255 },
        alternateRowStyles: { fillColor: [246, 246, 246] },
      });
      doc.save(`autofleet-report-${period}m.pdf`);
    } catch (e) {
      toast.error("The PDF couldn't be created.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <Page>
      <PageHeader
        title="Analytics"
        subtitle="Income, demand and how each car performs."
        actions={
          <>
            <Tabs<Period>
              label="Period"
              value={period}
              onChange={setPeriod}
              options={[
                { value: "3", label: "3 months" },
                { value: "6", label: "6 months" },
                { value: "12", label: "12 months" },
              ]}
            />
            <Button icon={Download} onClick={exportCsv} disabled={loading || !vehicles.length}>
              CSV
            </Button>
            <Button icon={FileText} onClick={exportPdf} loading={exporting} disabled={loading || !vehicles.length}>
              PDF
            </Button>
          </>
        }
      />

      {error && (
        <div className="mb-3">
          <ErrorNote message={error} onRetry={load} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Revenue" loading={loading} value={t ? formatPrice(t.revenue) : "—"} hint={periodLabel} />
        <Stat label="Bookings" loading={loading} value={t?.bookings ?? 0} hint={t ? `${t.completed} completed · ${t.cancelled} cancelled` : undefined} />
        <Stat label="Avg booking" loading={loading} value={t ? formatPrice(t.avgBookingValue) : "—"} hint={t?.avgDuration ? `${t.avgDuration} days on average` : "—"} />
        <Stat label="Utilisation" loading={loading} value={t ? `${t.utilization}%` : "—"} hint="Rental days booked, last 30 days" />
        <Stat label="Rating" loading={loading} value={t?.avgRating ? t.avgRating.toFixed(1) : "—"} hint={t ? `${t.reviews} review${t.reviews === 1 ? "" : "s"}` : undefined} />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Panel title="Revenue by month" description="Confirmed, ongoing and completed bookings">
          <div className="h-[230px]">
            {loading ? (
              <Skeleton className="size-full" />
            ) : hasBookings ? (
              <MonthlyBars data={data.monthly} dataKey="revenue" name="revenue" format={(v) => formatPrice(v)} yFormat={(v) => compact(v)} />
            ) : (
              <Empty compact icon={BarChart3} title="No revenue in this period" />
            )}
          </div>
        </Panel>
        <Panel title="Bookings by month" description="All requests received">
          <div className="h-[230px]">
            {loading ? (
              <Skeleton className="size-full" />
            ) : hasBookings ? (
              <MonthlyBars data={data.monthly} dataKey="bookings" name="bookings" format={(v) => String(v)} />
            ) : (
              <Empty compact icon={BarChart3} title="No bookings in this period" />
            )}
          </div>
        </Panel>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Panel title="Vehicle performance" description={`Revenue and bookings for the ${periodLabel}; utilisation over the last 30 days`} bodyClassName="!px-0 !pb-1">
          {loading ? (
            <div className="px-5 pb-4">
              <Skeleton className="h-48" />
            </div>
          ) : vehicles.length === 0 ? (
            <Empty compact title="No vehicles yet" body="Add a car to start tracking its performance." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-[13px]">
                <thead>
                  <tr className="text-left">
                    {["Vehicle", "Revenue", "Bookings", "Utilisation", "Rating", "Status"].map((h, i) => (
                      <th key={h} className={`af-label px-5 pb-2 font-medium ${i === 1 || i === 2 ? "text-right" : ""}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {vehicles.map((v) => (
                    <tr key={v.id} className="border-t border-border">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <Thumb src={v.image ? resolveImage(v.image) : null} alt={v.name} className="h-9 w-12" />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{v.name}</p>
                            <p className="truncate text-[11.5px] text-muted-foreground">
                              {v.year} · {v.plate}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums">{formatPrice(v.revenue)}</td>
                      <td className="px-5 py-3 text-right tabular-nums">{v.bookings}</td>
                      <td className="w-[180px] px-5 py-3">
                        {v.utilization === null ? (
                          <span className="text-[12px] text-muted-foreground">For sale</span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <div className="w-24 shrink-0">
                              <Meter value={v.utilization} label={`${v.name} utilisation`} />
                            </div>
                            <span className="w-14 shrink-0 text-right text-[12px] tabular-nums text-muted-foreground">{v.bookedDays}/30 d</span>
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        {v.reviews ? (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Star className="size-3.5 fill-star text-star" /> {Number(v.rating).toFixed(1)}
                            <span className="text-[11.5px] text-muted-foreground">({v.reviews})</span>
                          </span>
                        ) : (
                          <span className="text-[12px] text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <StatusBadge status={String(v.status).toLowerCase()} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Booking outcomes" description={periodLabel}>
          {loading ? (
            <Skeleton className="h-40" />
          ) : (
            <ul className="space-y-3.5">
              {statusRows.map(({ s, n }) => (
                <li key={s}>
                  <div className="mb-1.5 flex items-center justify-between">
                    <StatusBadge status={s} />
                    <span className="text-[13px] font-medium tabular-nums">{n}</span>
                  </div>
                  <Meter value={n} max={statusMax} label={`${s} bookings`} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </Page>
  );
};

export default AnalyticsPage;
