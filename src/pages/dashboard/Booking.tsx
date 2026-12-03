import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { CalendarClock, Car, Check, ChevronLeft, ChevronRight, FileSignature, Flag, Mail, MapPin, MessageCircle, Phone, Play, Search, X } from "lucide-react";
import { contractApi, whatsappContract, type Contract, type ContractTemplate } from "@/services/contractService";
import { useSettings } from "@/contexts/SettingContxt";
import { authService } from "@/services/authService";
import { resolveImage } from "@/services/vehicleService";
import { errorText, ownerApi, type BookingRow, type BookingStatus } from "@/services/ownerService";
import { Button, Empty, ErrorNote, fmtDate, fmtRange, initials, Modal, Page, PageHeader, Skeleton, StatusBadge, Tabs, Thumb } from "@/components/dashboard/kit";

type TabKey = "all" | BookingStatus;
const PAGE_SIZE = 20;

/** Next steps available to each role for a booking in a given status. */
const ACTIONS: Record<string, Partial<Record<BookingStatus, { to: BookingStatus; label: string; icon: any; tone: "primary" | "danger" | "outline" }[]>>> = {
  owner: {
    pending: [
      { to: "cancelled", label: "Decline", icon: X, tone: "danger" },
      { to: "confirmed", label: "Confirm", icon: Check, tone: "primary" },
    ],
    confirmed: [
      { to: "cancelled", label: "Cancel", icon: X, tone: "danger" },
      { to: "active", label: "Start trip", icon: Play, tone: "primary" },
    ],
    active: [{ to: "completed", label: "Complete", icon: Flag, tone: "primary" }],
  },
  customer: {
    pending: [{ to: "cancelled", label: "Cancel", icon: X, tone: "danger" }],
    confirmed: [{ to: "cancelled", label: "Cancel", icon: X, tone: "danger" }],
  },
};
ACTIONS.admin = ACTIONS.owner;

const SUCCESS: Record<BookingStatus, string> = {
  confirmed: "Booking confirmed — the customer has been notified.",
  active: "Trip started. The car is marked as rented.",
  completed: "Trip completed. The car is available again.",
  cancelled: "Booking cancelled.",
  pending: "Booking updated.",
};

const waLink = (phone?: string) => {
  const digits = String(phone || "").replace(/[^\d]/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits.startsWith("0") ? `250${digits.slice(1)}` : digits}`;
};

const BookingsPage: React.FC = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { formatPrice } = useSettings();
  const role: string = (authService.getCurrentUser() as any)?.role || "customer";
  const actionsFor = (s: BookingStatus) => ACTIONS[role]?.[s] || [];

  const tab = (params.get("status") as TabKey) || "all";
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<BookingRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [selected, setSelected] = useState<BookingRow | null>(null);
  const [confirm, setConfirm] = useState<{ row: BookingRow; to: BookingStatus; label: string } | null>(null);
  const [contract, setContract] = useState<Contract | null | undefined>(undefined); // undefined = loading
  const [templates, setTemplates] = useState<ContractTemplate[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [issuing, setIssuing] = useState(false);
  const contractable = (s?: string) => s === "confirmed" || s === "active" || s === "completed";

  // Load the contract (and the owner's templates) when a booking is opened
  useEffect(() => {
    if (!selected || !contractable(selected.status)) {
      setContract(null);
      return;
    }
    let cancelled = false;
    setContract(undefined);
    contractApi
      .forBooking(selected.id)
      .then((k) => !cancelled && setContract(k))
      .catch(() => !cancelled && setContract(null));
    if (role !== "customer" && !templates.length) {
      contractApi
        .templates()
        .then((t) => {
          if (cancelled) return;
          setTemplates(t);
          setTemplateId(t.find((x) => x.is_default)?.id || t[0]?.id || "");
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, selected?.status]);

  const issue = async () => {
    if (!selected) return;
    setIssuing(true);
    try {
      const k = await contractApi.create(selected.id, templateId || undefined);
      setContract(k);
      toast.success(`Contract ${k.number} created and emailed to the customer.`);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setIssuing(false);
    }
  };

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);
  useEffect(() => setPage(1), [tab, search]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [list, s] = await Promise.all([
        ownerApi.bookings({ page, limit: PAGE_SIZE, status: tab === "all" ? undefined : tab, search: search || undefined }),
        ownerApi.bookingStats(),
      ]);
      setRows(list.bookings);
      setTotal(list.pagination.total);
      setTotalPages(list.pagination.totalPages);
      setStats(s);
    } catch (e) {
      setError(errorText(e, "We couldn't load bookings."));
    } finally {
      setLoading(false);
    }
  }, [page, tab, search]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  const change = async (row: BookingRow, to: BookingStatus) => {
    setBusy(row.id);
    try {
      const updated: any = await ownerApi.setBookingStatus(row.id, to);
      toast.success(to === "confirmed" && updated?.contract ? `Booking confirmed — contract ${updated.contract.number} sent to the customer to sign.` : SUCCESS[to]);
      setSelected((cur) => (cur && cur.id === row.id ? { ...cur, ...updated } : cur));
      await load();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  };

  const request = (row: BookingRow, to: BookingStatus, label: string) =>
    to === "cancelled" ? setConfirm({ row, to, label }) : change(row, to);

  const tabs = useMemo(
    () => [
      { value: "all" as TabKey, label: "All", count: stats?.totalBookings },
      { value: "pending" as TabKey, label: "Requests", count: stats?.pendingBookings },
      { value: "confirmed" as TabKey, label: "Confirmed", count: stats?.confirmedBookings },
      { value: "active" as TabKey, label: "On trip", count: stats?.inProgressBookings },
      { value: "completed" as TabKey, label: "Completed", count: stats?.completedBookings },
      { value: "cancelled" as TabKey, label: "Cancelled", count: stats?.cancelledBookings },
    ],
    [stats]
  );

  const person = (r: BookingRow) => [r.customer_first_name, r.customer_last_name].filter(Boolean).join(" ") || "Customer";
  const car = (r: BookingRow) => [r.make, r.model].filter(Boolean).join(" ") || "Vehicle";

  const ActionButtons = ({ row, size = "sm" }: { row: BookingRow; size?: "sm" | "md" }) => (
    <div className="flex flex-wrap justify-end gap-1.5">
      {actionsFor(row.status).map((a) => (
        <Button
          key={a.to}
          size={size}
          variant={a.tone}
          icon={a.icon}
          loading={busy === row.id}
          onClick={(e) => {
            e.stopPropagation();
            request(row, a.to, a.label);
          }}
        >
          {a.label}
        </Button>
      ))}
    </div>
  );

  return (
    <Page>
      <PageHeader
        title="Bookings"
        subtitle={role === "customer" ? "Your trips and requests." : "Requests, upcoming trips and history for your cars."}
        actions={
          role !== "customer" && stats ? (
            <span className="text-[12.5px] text-muted-foreground">
              Booked income <span className="font-semibold text-foreground tabular-nums">{formatPrice(stats.totalRevenue || 0)}</span>
            </span>
          ) : null
        }
      />

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Tabs<TabKey>
          label="Filter bookings by status"
          value={tab}
          onChange={(v) => setParams(v === "all" ? {} : { status: v }, { replace: true })}
          options={tabs}
        />
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search customer, car or plate"
            aria-label="Search bookings"
            className="h-9 w-full rounded-[6px] border border-transparent bg-card pl-8 pr-3 text-[13px] outline-none placeholder:text-muted-foreground focus:border-foreground/40"
          />
        </div>
      </div>

      {error && (
        <div className="mb-3">
          <ErrorNote message={error} onRetry={() => { setLoading(true); load(); }} />
        </div>
      )}

      <section className="overflow-hidden rounded-[8px] bg-card">
        {loading ? (
          <div className="space-y-2 p-5">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <Empty
            icon={CalendarClock}
            title={search ? "No bookings match your search" : tab === "pending" ? "No requests waiting" : "No bookings here yet"}
            body={
              search
                ? "Try a different name, car or plate number."
                : role === "customer"
                  ? "Find a car you like and send a booking request."
                  : "When customers book your cars, they'll appear here for you to confirm."
            }
            action={
              role === "customer" ? (
                <Button variant="primary" icon={Car} onClick={() => navigate("/Vehicles")}>
                  Browse cars
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            {/* desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="border-b border-border text-left">
                    {["Vehicle", role === "customer" ? "Owner" : "Customer", "Dates", "Pick-up", "Total", "Status", ""].map((h, i) => (
                      <th key={i} className={`af-label px-4 py-3 font-medium ${i === 4 ? "text-right" : ""}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setSelected(r)}
                      className="cursor-pointer border-b border-border transition last:border-0 hover:bg-muted/50"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Thumb src={r.image ? resolveImage(r.image) : null} alt={car(r)} className="h-9 w-12" />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{car(r)}</p>
                            <p className="truncate text-[11.5px] text-muted-foreground">{r.license_plate}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium">{role === "customer" ? [(r as any).owner_first_name, (r as any).owner_last_name].filter(Boolean).join(" ") : person(r)}</p>
                        <p className="text-[11.5px] text-muted-foreground">{role === "customer" ? "" : r.customer_phone || r.telephone || r.customer_email}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <p>{fmtRange(r.start_date, r.end_date)}</p>
                        <p className="text-[11.5px] text-muted-foreground">
                          {r.listing_type === "sale" ? "Purchase" : `${r.duration_days} day${r.duration_days === 1 ? "" : "s"}`}
                        </p>
                      </td>
                      <td className="max-w-[160px] truncate px-4 py-3 text-muted-foreground">{r.pickup_location || "—"}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums">{formatPrice(r.total_amount)}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="px-4 py-3">
                        <ActionButtons row={r} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* mobile cards */}
            <ul className="divide-y divide-border md:hidden">
              {rows.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setSelected(r)} className="flex w-full gap-3 p-4 text-left">
                    <Thumb src={r.image ? resolveImage(r.image) : null} alt={car(r)} className="h-12 w-16" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-[13.5px] font-medium">{car(r)}</p>
                        <StatusBadge status={r.status} />
                      </div>
                      <p className="truncate text-[12px] text-muted-foreground">
                        {person(r)} · {fmtRange(r.start_date, r.end_date)}
                      </p>
                      <p className="mt-0.5 text-[12.5px] font-medium tabular-nums">{formatPrice(r.total_amount)}</p>
                    </div>
                  </button>
                  {actionsFor(r.status).length > 0 && (
                    <div className="px-4 pb-3">
                      <ActionButtons row={r} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {!loading && totalPages > 1 && (
        <nav className="mt-4 flex items-center justify-between text-[12.5px] text-muted-foreground" aria-label="Pagination">
          <span>
            {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
          </span>
          <div className="flex gap-1.5">
            <Button size="sm" icon={ChevronLeft} disabled={page === 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page" />
            <Button size="sm" icon={ChevronRight} disabled={page === totalPages} onClick={() => setPage((p) => p + 1)} aria-label="Next page" />
          </div>
        </nav>
      )}

      {/* Details drawer */}
      <Modal
        side
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? car(selected) : ""}
        description={selected ? `Booking #${selected.id.slice(-6).toUpperCase()}` : ""}
        footer={selected && actionsFor(selected.status).length ? <ActionButtons row={selected} size="md" /> : undefined}
      >
        {selected && (
          <div className="space-y-5 text-[13px]">
            <div className="overflow-hidden rounded-[8px] bg-muted">
              {selected.image ? <img src={resolveImage(selected.image)} alt={car(selected)} className="aspect-[16/9] w-full object-cover" /> : <div className="aspect-[16/9]" />}
            </div>
            <div className="flex items-center justify-between">
              <StatusBadge status={selected.status} />
              <span className="text-[12px] text-muted-foreground">Requested {fmtDate(selected.created_at, { day: "numeric", month: "short", year: "numeric" })}</span>
            </div>

            {role !== "customer" && (
              <section>
                <p className="af-label mb-2">Customer</p>
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-full bg-muted text-[13px] font-semibold">
                    {initials(selected.customer_first_name, selected.customer_last_name)}
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium">{person(selected)}</p>
                    <p className="truncate text-[12px] text-muted-foreground">{selected.customer_email}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(selected.customer_phone || selected.telephone) && (
                    <a href={`tel:${selected.customer_phone || selected.telephone}`} className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border px-2.5 text-[12px] hover:border-foreground/40">
                      <Phone className="size-3.5" /> Call
                    </a>
                  )}
                  {waLink(selected.customer_phone || selected.telephone) && (
                    <a href={waLink(selected.customer_phone || selected.telephone)!} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border px-2.5 text-[12px] hover:border-foreground/40">
                      <MessageCircle className="size-3.5" /> WhatsApp
                    </a>
                  )}
                  {selected.customer_email && (
                    <a href={`mailto:${selected.customer_email}`} className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border px-2.5 text-[12px] hover:border-foreground/40">
                      <Mail className="size-3.5" /> Email
                    </a>
                  )}
                </div>
              </section>
            )}

            <section>
              <p className="af-label mb-2">Trip</p>
              <dl className="divide-y divide-border rounded-[8px] border border-border">
                {[
                  ["Dates", fmtRange(selected.start_date, selected.end_date)],
                  ["Length", selected.listing_type === "sale" ? "Purchase" : `${selected.duration_days} day${selected.duration_days === 1 ? "" : "s"}`],
                  ["Pick-up", selected.pickup_location || "—"],
                  ["Plate", selected.license_plate || "—"],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 px-3 py-2.5">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="text-right font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
              {selected.pickup_location && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selected.pickup_location)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 text-[12px] text-muted-foreground hover:text-foreground"
                >
                  <MapPin className="size-3.5" /> Open pick-up spot in Maps
                </a>
              )}
            </section>

            {contractable(selected.status) && (
              <section>
                <p className="af-label mb-2">Contract</p>
                {contract === undefined ? (
                  <Skeleton className="h-16" />
                ) : contract ? (
                  <div className="rounded-[8px] border border-border p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <FileSignature className="size-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0">
                          <p className="font-medium tabular-nums">{contract.number}</p>
                          <p className="truncate text-[12px] text-muted-foreground">
                            {contract.status === "signed" ? `Signed by ${contract.signed_name}` : contract.template_name}
                          </p>
                        </div>
                      </div>
                      <StatusBadge status={contract.status} />
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant={role === "customer" && contract.status === "issued" ? "primary" : "outline"} onClick={() => navigate(`/contracts/${contract.id}`)}>
                        {role === "customer" && contract.status === "issued" ? "Read & sign" : "Open contract"}
                      </Button>
                      {role !== "customer" && contract.status === "issued" && contract.data?.customer_phone && (
                        <a href={whatsappContract(contract)} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border px-2.5 text-[12px] font-medium hover:border-foreground/40">
                          <MessageCircle className="size-3.5" /> Send on WhatsApp
                        </a>
                      )}
                    </div>
                  </div>
                ) : role === "customer" ? (
                  <p className="text-[12.5px] text-muted-foreground">The owner hasn't sent a contract for this booking yet.</p>
                ) : (
                  <div className="rounded-[8px] border border-dashed border-border p-3">
                    <p className="text-[12.5px] text-muted-foreground">No contract yet. Create one from a template — the customer is emailed a link to sign it.</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {templates.length > 1 && (
                        <select className="h-8 rounded-[6px] border border-input bg-background px-2 text-[12px]" value={templateId} onChange={(e) => setTemplateId(e.target.value)} aria-label="Contract template">
                          {templates.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                              {t.is_default ? " (default)" : ""}
                            </option>
                          ))}
                        </select>
                      )}
                      <Button size="sm" variant="primary" icon={FileSignature} loading={issuing} onClick={issue}>
                        Create contract
                      </Button>
                    </div>
                  </div>
                )}
              </section>
            )}

            <section>
              <p className="af-label mb-2">Payment</p>
              <dl className="divide-y divide-border rounded-[8px] border border-border">
                {selected.listing_type !== "sale" && (selected as any).daily_rate ? (
                  <div className="flex justify-between gap-4 px-3 py-2.5">
                    <dt className="text-muted-foreground">
                      {formatPrice((selected as any).daily_rate)} × {selected.duration_days} day{selected.duration_days === 1 ? "" : "s"}
                    </dt>
                    <dd className="tabular-nums">{formatPrice(selected.total_amount)}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-4 px-3 py-2.5">
                  <dt className="font-medium">Total</dt>
                  <dd className="font-semibold tabular-nums">{formatPrice(selected.total_amount)}</dd>
                </div>
                <div className="flex justify-between gap-4 px-3 py-2.5">
                  <dt className="text-muted-foreground">Method</dt>
                  <dd className="capitalize">{selected.payment_method === "free" ? "Pay on pick-up" : selected.payment_method || "—"}</dd>
                </div>
              </dl>
            </section>
          </div>
        )}
      </Modal>

      {/* Confirm destructive change */}
      <Modal
        size="sm"
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm ? `${confirm.label} this booking?` : ""}
        description={confirm ? `${person(confirm.row)} · ${car(confirm.row)} · ${fmtRange(confirm.row.start_date, confirm.row.end_date)}` : ""}
        footer={
          <>
            <Button onClick={() => setConfirm(null)}>Keep booking</Button>
            <Button variant="primary" loading={!!busy} onClick={() => confirm && change(confirm.row, confirm.to)}>
              {confirm?.label}
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-muted-foreground">
          {role === "customer" ? "The owner will be told you cancelled." : "The customer will be emailed that this booking was cancelled. This can't be undone."}
        </p>
      </Modal>
    </Page>
  );
};

export default BookingsPage;
