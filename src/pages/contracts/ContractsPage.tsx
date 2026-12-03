import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileSignature, Settings2 } from "lucide-react";
import { authService } from "@/services/authService";
import { contractApi, type Contract, type ContractStatus } from "@/services/contractService";
import { errorText } from "@/services/ownerService";
import { Button, Empty, ErrorNote, fmtDate, Page, PageHeader, Skeleton, StatusBadge, Tabs } from "@/components/dashboard/kit";

type TabKey = "all" | ContractStatus;

const ContractsPage: React.FC = () => {
  const navigate = useNavigate();
  const role: string = (authService.getCurrentUser() as any)?.role || "customer";
  const isOwner = role === "owner" || role === "admin";
  const [tab, setTab] = useState<TabKey>("all");
  const [rows, setRows] = useState<Contract[]>([]);
  const [counts, setCounts] = useState<Partial<Record<ContractStatus, number>>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const [list, all] = await Promise.all([contractApi.list(tab === "all" ? undefined : tab), tab === "all" ? null : contractApi.list()]);
      setRows(list.contracts);
      setCounts((all || list).counts);
    } catch (e) {
      setError(errorText(e, "We couldn't load contracts."));
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    load();
  }, [load]);

  const total = (counts.issued || 0) + (counts.signed || 0) + (counts.void || 0);

  return (
    <Page>
      <PageHeader
        title="Contracts"
        subtitle={isOwner ? "Rental agreements issued for your confirmed bookings." : "Rental agreements from car owners — read and sign them before pick-up."}
        actions={
          isOwner ? (
            <Button icon={Settings2} onClick={() => navigate("/profile?tab=contracts")}>
              Templates
            </Button>
          ) : null
        }
      />

      <div className="mb-3">
        <Tabs<TabKey>
          label="Filter contracts"
          value={tab}
          onChange={setTab}
          options={[
            { value: "all", label: "All", count: total },
            { value: "issued", label: "Awaiting signature", count: counts.issued || 0 },
            { value: "signed", label: "Signed", count: counts.signed || 0 },
            { value: "void", label: "Void", count: counts.void || 0 },
          ]}
        />
      </div>

      {error && (
        <div className="mb-3">
          <ErrorNote message={error} onRetry={load} />
        </div>
      )}

      <section className="overflow-hidden rounded-[8px] bg-card">
        {loading ? (
          <div className="space-y-2 p-5">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-11" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <Empty
            icon={FileSignature}
            title={tab === "all" ? "No contracts yet" : "Nothing here"}
            body={
              isOwner
                ? "A contract is created from your default template when you confirm a booking. You can also create one from a booking's details."
                : "When an owner confirms your booking, the rental contract appears here for you to sign."
            }
            action={
              isOwner && tab === "all" ? (
                <Button icon={Settings2} onClick={() => navigate("/profile?tab=contracts")}>
                  Set up your template
                </Button>
              ) : null
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-[13px]">
              <thead>
                <tr className="border-b border-border text-left">
                  {["Contract", isOwner ? "Customer" : "Owner", "Vehicle", "Rental", "Status", ""].map((h, i) => (
                    <th key={i} className="af-label px-4 py-3 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((k) => (
                  <tr key={k.id} onClick={() => navigate(`/contracts/${k.id}`)} className="cursor-pointer border-b border-border transition last:border-0 hover:bg-muted/50">
                    <td className="px-4 py-3">
                      <p className="font-medium tabular-nums">{k.number}</p>
                      <p className="text-[11.5px] text-muted-foreground">{fmtDate(k.created_at, { day: "numeric", month: "short", year: "numeric" })}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{isOwner ? k.data?.customer_name : k.data?.owner_name}</p>
                      <p className="text-[11.5px] text-muted-foreground">{isOwner ? k.data?.customer_phone : k.data?.owner_phone}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p>{k.data?.vehicle}</p>
                      <p className="text-[11.5px] text-muted-foreground">{k.data?.plate}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="whitespace-nowrap">
                        {fmtDate(k.data?.start_iso)} – {fmtDate(k.data?.end_iso, { day: "numeric", month: "short", year: "numeric" })}
                      </p>
                      <p className="text-[11.5px] text-muted-foreground">{k.data?.total}</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={k.status} />
                      {k.status === "signed" && <p className="mt-1 text-[11px] text-muted-foreground">by {k.signed_name}</p>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant={!isOwner && k.status === "issued" ? "primary" : "outline"} onClick={(e) => { e.stopPropagation(); navigate(`/contracts/${k.id}`); }}>
                        {!isOwner && k.status === "issued" ? "Read & sign" : "Open"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Page>
  );
};

export default ContractsPage;
