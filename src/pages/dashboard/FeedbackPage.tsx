import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, CornerDownRight, MessageSquare, Search, Star } from "lucide-react";
import { resolveImage } from "@/services/vehicleService";
import { errorText, ownerApi } from "@/services/ownerService";
import { Button, Empty, ErrorNote, fmtDate, initials, Page, PageHeader, Panel, Skeleton, StatusBadge, Tabs, Thumb } from "@/components/dashboard/kit";

type ReplyTab = "all" | "false" | "true";
const PAGE_SIZE = 10;

const Stars: React.FC<{ value: number; size?: string }> = ({ value, size = "size-3.5" }) => (
  <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((i) => (
      <Star key={i} className={`${size} ${i <= Math.round(value) ? "fill-star text-star" : "text-neutral-300 dark:text-neutral-600"}`} strokeWidth={1.5} />
    ))}
  </span>
);

const FeedbackPage: React.FC = () => {
  const [stats, setStats] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [replied, setReplied] = useState<ReplyTab>("all");
  const [rating, setRating] = useState<number | "">("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [replyOpen, setReplyOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);
  useEffect(() => setPage(1), [replied, rating, search]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [s, list] = await Promise.all([
        ownerApi.feedbackStats(),
        ownerApi.feedback({ page, limit: PAGE_SIZE, replied: replied === "all" ? undefined : replied, rating: rating || undefined, search: search || undefined }),
      ]);
      setStats(s);
      setItems(list.feedback);
      setTotal(list.pagination.total);
      setTotalPages(list.pagination.totalPages);
    } catch (e) {
      setError(errorText(e, "We couldn't load reviews."));
    } finally {
      setLoading(false);
    }
  }, [page, replied, rating, search]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  const sendReply = async (id: string) => {
    if (!draft.trim()) return;
    setSending(true);
    try {
      const updated = await ownerApi.reply(id, draft.trim());
      setItems((cur) => cur.map((f) => (f.id === id ? { ...f, ...updated } : f)));
      setReplyOpen(null);
      setDraft("");
      toast.success("Reply posted.");
      ownerApi.feedbackStats().then(setStats).catch(() => {});
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setSending(false);
    }
  };

  const dist = stats?.ratingDistribution || {};
  const maxBucket = Math.max(1, ...[1, 2, 3, 4, 5].map((r) => dist[r] || 0));

  return (
    <Page>
      <PageHeader title="Reviews" subtitle="What customers say about your cars — and your replies." />

      {error && (
        <div className="mb-3">
          <ErrorNote message={error} onRetry={() => { setLoading(true); load(); }} />
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* Summary */}
        <div className="space-y-3 lg:sticky lg:top-[72px] lg:self-start">
          <Panel>
            {!stats ? (
              <Skeleton className="h-44" />
            ) : (
              <>
                <div className="flex items-end gap-3">
                  <span className="text-[40px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{stats.averageRating ? stats.averageRating.toFixed(1) : "—"}</span>
                  <div className="pb-1">
                    <Stars value={stats.averageRating || 0} size="size-4" />
                    <p className="mt-1 text-[12px] text-muted-foreground">
                      {stats.totalFeedback} review{stats.totalFeedback === 1 ? "" : "s"}
                    </p>
                  </div>
                </div>
                <ul className="mt-5 space-y-1.5" aria-label="Rating breakdown">
                  {[5, 4, 3, 2, 1].map((r) => (
                    <li key={r}>
                      <button
                        type="button"
                        onClick={() => setRating(rating === r ? "" : r)}
                        aria-pressed={rating === r}
                        className={`flex w-full items-center gap-2.5 rounded-[6px] px-1.5 py-1 text-[12px] transition ${rating === r ? "bg-muted" : "hover:bg-muted/60"}`}
                      >
                        <span className="flex w-6 items-center gap-0.5 tabular-nums">
                          {r}
                          <Star className="size-3 fill-star text-star" />
                        </span>
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <span className="block h-full rounded-full bg-foreground" style={{ width: `${((dist[r] || 0) / maxBucket) * 100}%` }} />
                        </span>
                        <span className="w-6 text-right tabular-nums text-muted-foreground">{dist[r] || 0}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Panel>
          <div className="grid grid-cols-2 gap-3">
            <Panel bodyClassName="!p-4">
              <p className="af-label">Service</p>
              <p className="mt-1.5 text-[18px] font-semibold tabular-nums">{stats?.averageServiceRating ? stats.averageServiceRating.toFixed(1) : "—"}</p>
            </Panel>
            <Panel bodyClassName="!p-4">
              <p className="af-label">Car condition</p>
              <p className="mt-1.5 text-[18px] font-semibold tabular-nums">{stats?.averageConditionRating ? stats.averageConditionRating.toFixed(1) : "—"}</p>
            </Panel>
          </div>
        </div>

        {/* List */}
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <Tabs<ReplyTab>
              label="Filter by reply status"
              value={replied}
              onChange={setReplied}
              options={[
                { value: "all", label: "All", count: stats?.totalFeedback },
                { value: "false", label: "Awaiting reply", count: stats?.awaitingReply },
                { value: "true", label: "Replied", count: stats?.repliedFeedback },
              ]}
            />
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search reviews"
                aria-label="Search reviews"
                className="h-9 w-full rounded-[6px] border border-transparent bg-card pl-8 pr-3 text-[13px] outline-none placeholder:text-muted-foreground focus:border-foreground/40"
              />
            </div>
          </div>

          {rating !== "" && (
            <p className="mb-3 text-[12.5px] text-muted-foreground">
              Showing {rating}-star reviews ·{" "}
              <button type="button" className="underline hover:text-foreground" onClick={() => setRating("")}>
                show all ratings
              </button>
            </p>
          )}

          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-36 rounded-[8px]" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <section className="rounded-[8px] bg-card">
              <Empty
                icon={MessageSquare}
                title={stats?.totalFeedback ? "No reviews match these filters" : "No reviews yet"}
                body={stats?.totalFeedback ? "Try a different filter." : "Customers can review a car after their booking. Reviews will appear here for you to answer."}
              />
            </section>
          ) : (
            <ul className="space-y-3">
              {items.map((f) => {
                const name = [f.customer_first_name, f.customer_last_name].filter(Boolean).join(" ") || "Customer";
                return (
                  <li key={f.id} className="rounded-[8px] bg-card p-5">
                    <div className="flex items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-[13px] font-semibold">{initials(f.customer_first_name, f.customer_last_name)}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-medium">{name}</p>
                            <p className="text-[12px] text-muted-foreground">{fmtDate(f.created_at, { day: "numeric", month: "short", year: "numeric" })}</p>
                          </div>
                          <StatusBadge status={f.reply ? "resolved" : "awaiting"} />
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                          <Stars value={f.rating} />
                          {f.service_rating ? <span className="text-[12px] text-muted-foreground">Service {f.service_rating}/5</span> : null}
                          {f.vehicle_condition_rating ? <span className="text-[12px] text-muted-foreground">Condition {f.vehicle_condition_rating}/5</span> : null}
                        </div>
                        {f.comment ? (
                          <p className="mt-2.5 whitespace-pre-line text-[13.5px] leading-relaxed text-foreground/90">{f.comment}</p>
                        ) : (
                          <p className="mt-2.5 text-[13px] italic text-muted-foreground">No written comment.</p>
                        )}
                        <div className="mt-3 flex items-center gap-2 rounded-[6px] bg-muted/60 p-2">
                          <Thumb src={f.image ? resolveImage(f.image) : null} alt="" className="h-8 w-11" />
                          <p className="truncate text-[12px] text-muted-foreground">
                            <span className="font-medium text-foreground">
                              {f.make} {f.model}
                            </span>{" "}
                            {f.year} · {f.license_plate}
                          </p>
                        </div>

                        {f.reply ? (
                          <div className="mt-3 flex gap-2 border-l-2 border-foreground/20 pl-3">
                            <CornerDownRight className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                            <div>
                              <p className="text-[12px] font-medium">
                                Your reply <span className="font-normal text-muted-foreground">· {fmtDate(f.replied_at)}</span>
                              </p>
                              <p className="mt-0.5 whitespace-pre-line text-[13px] text-foreground/85">{f.reply}</p>
                            </div>
                          </div>
                        ) : replyOpen === f.id ? (
                          <div className="mt-3">
                            <textarea
                              autoFocus
                              value={draft}
                              onChange={(e) => setDraft(e.target.value)}
                              rows={3}
                              maxLength={2000}
                              placeholder={`Reply to ${f.customer_first_name || "the customer"}…`}
                              aria-label="Your reply"
                              className="w-full resize-y rounded-[6px] border border-input bg-background px-3 py-2 text-[13px] outline-none focus:border-foreground/60"
                            />
                            <div className="mt-2 flex justify-end gap-2">
                              <Button size="sm" onClick={() => { setReplyOpen(null); setDraft(""); }}>
                                Cancel
                              </Button>
                              <Button size="sm" variant="primary" loading={sending} disabled={!draft.trim()} onClick={() => sendReply(f.id)}>
                                Post reply
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <Button size="sm" className="mt-3" icon={CornerDownRight} onClick={() => { setReplyOpen(f.id); setDraft(""); }}>
                            Reply
                          </Button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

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
        </div>
      </div>
    </Page>
  );
};

export default FeedbackPage;
