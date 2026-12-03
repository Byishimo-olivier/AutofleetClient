import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, CreditCard, Crown, Smartphone } from "lucide-react";
import { useSettings } from "@/contexts/SettingContxt";
import { errorText, ownerApi } from "@/services/ownerService";
import { Button, Field, fieldCls, fmtDate, Modal, Page, PageHeader, Panel, Skeleton, Tabs } from "@/components/dashboard/kit";

type Method = "mobile" | "card";

const SubscriptionPlansPage: React.FC = () => {
  const { formatPrice } = useSettings();
  const [plans, setPlans] = useState<any[]>([]);
  const [current, setCurrent] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [choosing, setChoosing] = useState<any | null>(null);
  const [method, setMethod] = useState<Method>("mobile");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, s, h] = await Promise.all([ownerApi.plans(), ownerApi.subscription(), ownerApi.subscriptionHistory()]);
      setPlans(p);
      setCurrent(s);
      setHistory(h);
    } catch (e) {
      toast.error(errorText(e, "We couldn't load your plan."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const free = !!current?.free_mode;
  const activeId = current?.is_active ? current.plan_id : null;

  const start = async (plan: any) => {
    if (free) return subscribe(plan);
    setChoosing(plan);
  };

  const subscribe = async (plan: any) => {
    if (!free && method === "mobile" && phone.replace(/\D/g, "").length < 10) return toast.error("Enter the mobile money number to charge.");
    setSubmitting(true);
    try {
      const res = await ownerApi.subscribe({ planId: plan.id, ...(free ? {} : { paymentMethod: method, phoneNumber: phone }) });
      if (res?.paymentLink) {
        window.location.href = res.paymentLink; // card checkout
        return;
      }
      toast.success(res?.activated ? `${plan.name} is active.` : "Confirm the payment on your phone to activate your plan.");
      setChoosing(null);
      await load();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Page className="max-w-[1000px]">
      <PageHeader title="Subscription" subtitle="Plans for listing your cars on AutoFleet Hub." />

      {/* Current plan */}
      <Panel className="mb-3">
        {loading ? (
          <Skeleton className="h-16" />
        ) : current?.is_active ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-full bg-foreground text-background">
                <Crown className="size-5" />
              </span>
              <div>
                <p className="text-[15px] font-semibold">{current.plan_name}</p>
                <p className="text-[12.5px] text-muted-foreground">
                  Active until {fmtDate(current.end_date, { day: "numeric", month: "long", year: "numeric" })} · {current.days_left} day{current.days_left === 1 ? "" : "s"} left
                </p>
              </div>
            </div>
            <div className="w-full max-w-[220px]">
              <div className="mb-1 flex justify-between text-[11.5px] text-muted-foreground">
                <span>Period used</span>
                <span className="tabular-nums">{Math.max(0, 30 - current.days_left)}/30 days</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-foreground" style={{ width: `${Math.min(100, ((30 - current.days_left) / 30) * 100)}%` }} />
              </div>
            </div>
          </div>
        ) : (
          <div>
            <p className="text-[15px] font-semibold">No active plan</p>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              {current?.status && current.status !== "none" ? `Your last plan ended ${fmtDate(current.end_date, { day: "numeric", month: "long" })}. ` : ""}
              Pick a plan below{free ? " — plans are free during the launch period." : "."}
            </p>
          </div>
        )}
      </Panel>

      {/* Plans */}
      <div className="grid gap-3 md:grid-cols-2">
        {(loading ? [null, null] : plans).map((p, i) =>
          !p ? (
            <Skeleton key={i} className="h-72 rounded-[8px]" />
          ) : (
            <section key={p.id} className={`flex flex-col rounded-[8px] bg-card p-6 ${activeId === p.id ? "ring-2 ring-foreground" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-semibold">{p.name}</h2>
                  <p className="text-[12.5px] text-muted-foreground">{p.description}</p>
                </div>
                {activeId === p.id && <span className="rounded-full bg-foreground px-2.5 py-0.5 text-[11px] font-medium text-background">Current plan</span>}
              </div>
              <p className="mt-5">
                {free ? (
                  <>
                    <span className="text-[28px] font-semibold tracking-[-0.02em]">Free</span>
                    <span className="ml-2 text-[13px] text-muted-foreground line-through">{formatPrice(p.amount)}</span>
                  </>
                ) : (
                  <span className="text-[28px] font-semibold tracking-[-0.02em] tabular-nums">{formatPrice(p.amount)}</span>
                )}
                <span className="text-[13px] text-muted-foreground"> / month</span>
              </p>
              <ul className="mt-5 space-y-2.5">
                {(p.features || []).map((f: string) => (
                  <li key={f} className="flex items-start gap-2 text-[13px]">
                    <Check className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
                    {f}
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-6">
                <Button
                  className="w-full"
                  variant={activeId === p.id ? "outline" : "primary"}
                  disabled={activeId === p.id}
                  loading={submitting && (free || choosing?.id === p.id)}
                  onClick={() => start(p)}
                >
                  {activeId === p.id ? "Your current plan" : activeId ? `Switch to ${p.name.replace(" Plan", "")}` : free ? `Activate ${p.name.replace(" Plan", "")}` : `Choose ${p.name.replace(" Plan", "")}`}
                </Button>
              </div>
            </section>
          )
        )}
      </div>

      {history.length > 0 && (
        <Panel className="mt-3" title="History" bodyClassName="!px-0 !pb-1">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-[13px]">
              <thead>
                <tr className="text-left">
                  {["Plan", "Started", "Ends", "Payment", "Status"].map((h) => (
                    <th key={h} className="af-label px-5 pb-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className="border-t border-border">
                    <td className="px-5 py-2.5 font-medium">{h.plan_name}</td>
                    <td className="px-5 py-2.5 text-muted-foreground">{fmtDate(h.start_date || h.created_at, { day: "numeric", month: "short", year: "numeric" })}</td>
                    <td className="px-5 py-2.5 text-muted-foreground">{fmtDate(h.end_date, { day: "numeric", month: "short", year: "numeric" })}</td>
                    <td className="px-5 py-2.5 capitalize text-muted-foreground">{h.payment_method === "free" ? "Free" : h.payment_method || "—"}</td>
                    <td className="px-5 py-2.5">
                      <span className="text-[12px]">{h.is_active ? "Active" : h.status === "replaced" ? "Switched" : h.status === "pending" ? "Awaiting payment" : "Ended"}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Paid checkout */}
      <Modal
        size="sm"
        open={!!choosing}
        onClose={() => !submitting && setChoosing(null)}
        title={choosing ? `Subscribe to ${choosing.name}` : ""}
        description={choosing ? `${formatPrice(choosing.amount)} per month` : ""}
        footer={
          <>
            <Button onClick={() => setChoosing(null)} disabled={submitting}>
              Cancel
            </Button>
            <Button variant="primary" loading={submitting} onClick={() => choosing && subscribe(choosing)}>
              {method === "card" ? "Continue to card payment" : "Send payment request"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Tabs<Method>
            label="Payment method"
            value={method}
            onChange={setMethod}
            options={[
              { value: "mobile", label: "Mobile money" },
              { value: "card", label: "Card" },
            ]}
          />
          {method === "mobile" ? (
            <Field label="Mobile money number" hint="You'll get a prompt on this phone to approve the payment.">
              <div className="relative">
                <Smartphone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input className={`${fieldCls} pl-9`} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0788 123 456" />
              </div>
            </Field>
          ) : (
            <p className="flex items-start gap-2 text-[13px] text-muted-foreground">
              <CreditCard className="mt-0.5 size-4 shrink-0" /> You'll be taken to a secure card page and brought back here when it's done.
            </p>
          )}
        </div>
      </Modal>
    </Page>
  );
};

export default SubscriptionPlansPage;
