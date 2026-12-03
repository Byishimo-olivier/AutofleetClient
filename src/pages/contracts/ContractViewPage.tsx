import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Ban, CheckCircle2, Link2, MessageCircle, PenLine, Printer } from "lucide-react";
import { authService } from "@/services/authService";
import { contractApi, contractLink, onBrand, readableBrand, whatsappContract, type Contract } from "@/services/contractService";
import { errorText } from "@/services/ownerService";
import { Button, ErrorNote, Field, fieldCls, fmtDate, Modal, Page, Skeleton, StatusBadge } from "@/components/dashboard/kit";
import ContractText from "@/components/contracts/ContractText";

const longDateTime = (d?: string | null) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

const Label: React.FC<{ children: React.ReactNode; color?: string }> = ({ children, color }) => (
  <p className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em]" style={{ color: color || "#737373" }}>
    {children}
  </p>
);

const Party: React.FC<{ label: string; name?: string; phone?: string; email?: string; accent: string }> = ({ label, name, phone, email, accent }) => (
  <div>
    <Label color={accent}>{label}</Label>
    <p className="text-[14px] font-semibold">{name || "—"}</p>
    {phone && <p className="text-[12.5px] text-neutral-500">{phone}</p>}
    {email && <p className="text-[12.5px] text-neutral-500">{email}</p>}
  </div>
);

const ContractViewPage: React.FC = () => {
  const { id = "" } = useParams();
  const me = authService.getCurrentUser() as any;
  const [k, setK] = useState<Contract | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [agree, setAgree] = useState(false);
  const [signing, setSigning] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [voiding, setVoiding] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setK(await contractApi.get(id));
    } catch (e) {
      setError(errorText(e, "We couldn't open this contract."));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const isOwner = !!k && (String(me?.id) === k.owner_id || me?.role === "admin");
  const isCustomer = !!k && String(me?.id) === k.customer_id;
  const d = k?.data || {};
  const brandColor = k?.brand?.color || "#161616";
  const accent = readableBrand(brandColor);
  const renterFields = k?.renter_fields || [];
  const missingFields = renterFields.filter((f) => !(fields[f.key] || "").trim());

  const sign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agree) return toast.error("Tick the box to confirm you accept the terms.");
    if (missingFields.length) return toast.error(`Please fill in: ${missingFields.map((f) => f.label).join(", ")}`);
    if (name.trim().length < 3) return toast.error("Type your full name to sign.");
    setSigning(true);
    try {
      setK(await contractApi.sign(id, name.trim(), Object.fromEntries(renterFields.map((f) => [f.key, (fields[f.key] || "").trim()]))));
      toast.success("Contract signed. The owner has been notified.");
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setSigning(false);
    }
  };

  const doVoid = async () => {
    setVoiding(true);
    try {
      setK(await contractApi.void(id, reason.trim() || undefined));
      setVoidOpen(false);
      toast.success("Contract voided. You can create a new one from the booking.");
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setVoiding(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(contractLink(id));
      toast.success("Link copied.");
    } catch {
      toast.error("Couldn't copy — select the address bar instead.");
    }
  };

  if (error) {
    return (
      <Page className="max-w-[860px]">
        <ErrorNote message={error} onRetry={load} />
      </Page>
    );
  }

  return (
    <Page className="max-w-[900px] print:max-w-none print:p-0">
      {/* Toolbar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to="/contracts" className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Contracts
        </Link>
        {k && (
          <div className="flex flex-wrap gap-2">
            {isOwner && k.status === "issued" && d.customer_phone && (
              <a
                href={whatsappContract(k)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-[6px] bg-foreground px-3.5 text-[13px] font-medium text-background hover:bg-foreground/85"
              >
                <MessageCircle className="size-4" /> Send on WhatsApp
              </a>
            )}
            {isOwner && k.status !== "void" && (
              <Button icon={Link2} onClick={copyLink}>
                Copy link
              </Button>
            )}
            <Button icon={Printer} onClick={() => window.print()}>
              Print / Save as PDF
            </Button>
            {isOwner && k.status !== "void" && (
              <Button variant="danger" icon={Ban} onClick={() => setVoidOpen(true)}>
                Void
              </Button>
            )}
          </div>
        )}
      </div>

      {!k ? (
        <Skeleton className="h-[900px] rounded-[8px]" />
      ) : (
        <>
          {k.status === "void" && (
            <div className="mb-3 rounded-[8px] border border-border bg-muted px-4 py-3 text-[13px] print:border-black">
              <strong>This contract is void</strong>
              {k.void_reason ? ` — ${k.void_reason}` : ""}
              {k.voided_at ? ` (${fmtDate(k.voided_at, { day: "numeric", month: "short", year: "numeric" })})` : ""}.
            </div>
          )}

          {/* The document (always printed on white "paper", in the owner's brand colour) */}
          <article className="overflow-hidden rounded-[8px] bg-white text-[#141414] shadow-sm print:rounded-none print:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 sm:px-12 print:[-webkit-print-color-adjust:exact] print:[print-color-adjust:exact]" style={{ background: brandColor, color: onBrand(brandColor) }}>
              <div>
                <p className="text-[13px] font-bold uppercase tracking-[0.12em]">{k.brand?.company || d.owner_name}</p>
                <p className="text-[11.5px] opacity-80">Vehicle rental contract</p>
              </div>
              <div className="text-right">
                <p className="text-[15px] font-semibold tabular-nums">{k.number}</p>
                <p className="text-[11.5px] opacity-80">Issued {fmtDate(k.created_at, { day: "numeric", month: "long", year: "numeric" })}</p>
              </div>
            </div>

            <div className="px-6 pb-10 sm:px-12">
              <div className="flex justify-end pt-3 print:hidden">
                <StatusBadge status={k.status} className="!border-neutral-200 !bg-white !text-[#141414]" />
              </div>

              <section className="grid gap-6 border-b border-neutral-200 pb-6 pt-3 sm:grid-cols-2">
                <Party label="Owner" name={k.brand?.company && k.brand.company !== d.owner_name ? `${d.owner_name} · ${k.brand.company}` : d.owner_name} phone={d.owner_phone} email={d.owner_email} accent={accent} />
                <Party label="Renter" name={d.customer_name} phone={d.customer_phone} email={d.customer_email} accent={accent} />
              </section>

              <section className="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-neutral-200 py-6 sm:grid-cols-4">
                {[
                  ["Vehicle", `${d.vehicle}${d.vehicle_year ? ` (${d.vehicle_year})` : ""}`],
                  ["Plate", d.plate],
                  ["Pick-up", d.start_date],
                  ["Return", d.end_date],
                  ["Days", d.days],
                  ["Daily rate", d.daily_rate],
                  ["Total", d.total],
                  ["Pick-up location", d.pickup_location],
                  ...(k.extra_fields || []).map((f) => [f.label, f.value]),
                  ...renterFields.filter((f) => f.value).map((f) => [f.label, f.value as string]),
                ].map(([label, value]) => (
                  <div key={label}>
                    <Label>{label}</Label>
                    <p className="text-[13px] font-medium">{value || "—"}</p>
                  </div>
                ))}
              </section>

              <section className="py-6">
                <ContractText
                  text={k.body || ""}
                  accent={accent}
                  blanks={Object.fromEntries(renterFields.filter((f) => !f.value).map((f) => [f.key, f.label]))}
                />
              </section>

              <section className="grid gap-6 border-t border-neutral-200 pt-6 sm:grid-cols-2">
                <div>
                  <Label color={accent}>Owner</Label>
                  <p className="mt-2 font-serif text-[22px] italic leading-none">{d.owner_name}</p>
                  <p className="mt-2 border-t border-neutral-300 pt-2 text-[12px] text-neutral-500">Issued electronically · {longDateTime(k.created_at)}</p>
                </div>
                <div>
                  <Label color={accent}>Renter</Label>
                  {k.status === "signed" || k.signed_name ? (
                    <>
                      <p className="mt-2 font-serif text-[22px] italic leading-none">{k.signed_name}</p>
                      <p className="mt-2 border-t border-neutral-300 pt-2 text-[12px] text-neutral-500">Signed electronically · {longDateTime(k.signed_at)}</p>
                    </>
                  ) : (
                    <>
                      <p className="mt-2 h-[22px]" />
                      <p className="mt-2 border-t border-dashed border-neutral-300 pt-2 text-[12px] text-neutral-500">{k.status === "void" ? "Not signed" : "Awaiting the renter's signature"}</p>
                    </>
                  )}
                </div>
              </section>
            </div>
          </article>

          {/* Customer signs */}
          {isCustomer && k.status === "issued" && (
            <form onSubmit={sign} className="mt-3 rounded-[8px] bg-card p-6 print:hidden">
              <h2 className="flex items-center gap-2 text-[15px] font-semibold">
                <PenLine className="size-4" /> Sign this contract
              </h2>
              <p className="mt-1 text-[12.5px] text-muted-foreground">Typing your name below has the same effect as signing on paper. The owner gets a copy.</p>
              {renterFields.length > 0 && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {renterFields.map((f) => (
                    <Field key={f.key} label={f.label}>
                      <input className={fieldCls} value={fields[f.key] || ""} onChange={(e) => setFields({ ...fields, [f.key]: e.target.value })} maxLength={200} required />
                    </Field>
                  ))}
                </div>
              )}
              <label className="mt-4 flex items-start gap-2.5 text-[13px]">
                <input type="checkbox" className="af-check mt-0.5" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                I have read this contract and I accept its terms.
              </label>
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <Field label="Your full name" className="min-w-[240px] flex-1">
                  <input className={`${fieldCls} font-serif text-[16px] italic`} value={name} onChange={(e) => setName(e.target.value)} placeholder={d.customer_name || "First and last name"} autoComplete="name" />
                </Field>
                <Button type="submit" variant="primary" icon={CheckCircle2} loading={signing} disabled={!agree || name.trim().length < 3 || missingFields.length > 0}>
                  Sign contract
                </Button>
              </div>
            </form>
          )}

          {isOwner && k.status === "issued" && (
            <p className="mt-3 text-center text-[12.5px] text-muted-foreground print:hidden">
              Waiting for {d.customer_name || "the renter"} to sign. They were emailed a link{d.customer_phone ? " — you can also send it on WhatsApp" : ""}.
            </p>
          )}
        </>
      )}

      <Modal
        size="sm"
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        title={`Void ${k?.number || "contract"}?`}
        description="The renter will no longer be able to sign it. You can create a new contract from the booking."
        footer={
          <>
            <Button onClick={() => setVoidOpen(false)}>Keep it</Button>
            <Button variant="primary" className="!bg-destructive !text-white" loading={voiding} onClick={doVoid}>
              Void contract
            </Button>
          </>
        }
      >
        <Field label="Reason (optional)">
          <input className={fieldCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Wrong dates — re-issuing" maxLength={300} />
        </Field>
      </Modal>
    </Page>
  );
};

export default ContractViewPage;
