import "server-only";

import { InfoList, Panel, StatusBadge } from "@/features/customer-area/components/ui";
import { loadContractInvoices, logPaymentsError, paymentsToday, readSgpLinks, toInvoiceView } from "@/features/payments/data";
import { contractTone, parseContracts, type SgpContract } from "@/features/payments/sgp";
import { formatBRL, formatIsoDate } from "@/lib/format";
import { sgpConfig, sgpConsultarCliente } from "@/server/sgp/client";
import { isPrecadastroEnabled } from "@/server/sgp/precadastro-deps";
import { getAdminClient } from "@/server/supabase/admin-client";

import { linkSgpContractAction, unlinkSgpContractAction } from "../actions/sgp";
import { sendSubscriptionToSgpAction } from "../actions/sgp-send";
import { InlineActionButton } from "./small-actions";

type Sub = { id: string; planName: string };

type SyncInfo = { status: string | null; message: string | null; at: string | null; login: string | null };

/** Andamento do envio automático ao SGP (migração 0007). Sem a migração, volta vazio. */
async function readSyncInfo(ids: string[]): Promise<Map<string, SyncInfo>> {
  const out = new Map<string, SyncInfo>();
  if (!ids.length) return out;
  const { data, error } = await getAdminClient()
    .from("subscriptions")
    .select("id, sgp_sync_status, sgp_sync_message, sgp_sync_at, sgp_pppoe_login")
    .in("id", ids);
  if (error) {
    if (error.code === "42703" || error.code === "PGRST204") return out;
    throw new Error(`subscriptions: ${error.code ?? "unknown"}`);
  }
  for (const row of data ?? []) {
    out.set(row.id as string, {
      status: (row.sgp_sync_status as string | null) ?? null,
      message: (row.sgp_sync_message as string | null) ?? null,
      at: (row.sgp_sync_at as string | null) ?? null,
      login: (row.sgp_pppoe_login as string | null) ?? null,
    });
  }
  return out;
}

const SYNC_LABELS: Record<string, { label: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  enviando: { label: "Enviando ao SGP", tone: "neutral" },
  enviado: { label: "Enviado ao SGP", tone: "success" },
  pendente: { label: "Conferir no SGP", tone: "warning" },
  erro: { label: "Não enviado", tone: "danger" },
};

function SyncBlock({ subs, sync, canSend }: { subs: Sub[]; sync: Map<string, SyncInfo>; canSend: boolean }) {
  if (!subs.length) return null;
  return (
    <div>
      <h3 className="text-sm font-semibold text-navy-900">Envio do cadastro ao SGP</h3>
      <ul className="mt-3 space-y-3">
        {subs.map((s) => {
          const info = sync.get(s.id);
          const meta = info?.status ? SYNC_LABELS[info.status] : null;
          const stale = info?.status === "enviando" && info.at ? Date.now() - new Date(info.at).getTime() > 3 * 60_000 : false;
          const canRetry = canSend && (!info?.status || info.status === "erro" || stale);
          return (
            <li key={s.id} className="rounded-md border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-navy-900">{s.planName}</p>
                <StatusBadge tone={meta?.tone ?? "neutral"}>{meta?.label ?? "Ainda não enviado"}</StatusBadge>
              </div>
              {info?.message ? <p className="mt-2 text-sm text-muted-foreground">{info.message}</p> : null}
              {info?.login ? (
                <p className="mt-1 text-[13px] text-muted-foreground">
                  Login PPPoE usado: <span className="font-mono">{info.login}</span>
                </p>
              ) : null}
              {canRetry ? (
                <div className="mt-3 border-t pt-3">
                  <InlineActionButton
                    action={sendSubscriptionToSgpAction}
                    fields={{ subscriptionId: s.id }}
                    label={info?.status ? "Tentar enviar de novo" : "Enviar ao SGP"}
                    variant="primary"
                    confirm="Enviar este cadastro ao SGP? Cria o cliente e o contrato lá (sem OS)."
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Message({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

/** Quadro "Dados no SGP" da ficha do cliente. Carrega à parte (Suspense) e falha sem derrubar a ficha. */
export async function SgpPanel({
  customerId,
  cpf,
  subscriptions,
  canLink,
}: {
  customerId: string;
  cpf: string;
  subscriptions: Sub[];
  canLink: boolean;
}) {
  const title = "Dados no SGP";
  const description = "Contratos e mensalidades no sistema de cobrança, buscados pelo CPF do cliente.";

  if (!sgpConfig()) {
    return (
      <Panel title={title} description={description}>
        <Message>A integração com o SGP ainda não está configurada no servidor.</Message>
      </Panel>
    );
  }

  let contracts: SgpContract[];
  let links: Map<string, { contractId: number | null }>;
  try {
    const linkResult = await readSgpLinks(customerId, subscriptions.map((s) => s.id));
    if (!linkResult.ready) {
      return (
        <Panel title={title} description={description}>
          <Message>Falta aplicar a migração 0005 (vínculo com o SGP) no banco.</Message>
        </Panel>
      );
    }
    links = linkResult.links;
    contracts = parseContracts(await sgpConsultarCliente(cpf), cpf);
  } catch (error) {
    logPaymentsError("admin-consultar-sgp", error);
    return (
      <Panel title={title} description={description}>
        <Message>Não foi possível consultar o SGP agora. Tente recarregar a página em instantes.</Message>
      </Panel>
    );
  }

  let sync = new Map<string, SyncInfo>();
  try {
    sync = await readSyncInfo(subscriptions.map((s) => s.id));
  } catch (error) {
    logPaymentsError("admin-sgp-envio", error);
  }
  const sendEnabled = isPrecadastroEnabled();

  const linkedContractIds = new Set([...links.values()].map((l) => l.contractId).filter((id): id is number => id !== null));
  const unlinkedSubs = subscriptions.filter((s) => !links.get(s.id)?.contractId);
  const today = paymentsToday();

  // Resumo das mensalidades em aberto dos contratos já vinculados
  const linked = await Promise.all(
    subscriptions
      .map((s) => ({ sub: s, contractId: links.get(s.id)?.contractId ?? null }))
      .filter((x): x is { sub: Sub; contractId: number } => x.contractId !== null)
      .map(async ({ sub, contractId }) => {
        try {
          const { open } = await loadContractInvoices(contractId, cpf);
          return { sub, contractId, open: open.map((i) => toInvoiceView(i, today)), failed: false };
        } catch (error) {
          logPaymentsError("admin-faturas", error);
          return { sub, contractId, open: [], failed: true };
        }
      }),
  );

  return (
    <Panel title={title} description={description}>
      <div className="space-y-6">
        {linked.length ? (
          <div className="space-y-4">
            {linked.map(({ sub, contractId, open, failed }) => {
              const contract = contracts.find((c) => c.contractId === contractId);
              const overdue = open.filter((i) => i.overdue).length;
              const total = open.reduce((s, i) => s + i.totalCents, 0);
              return (
                <div key={sub.id} className="rounded-md border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-navy-900">
                      {sub.planName} · <span className="font-mono">contrato {contractId}</span>
                    </p>
                    {contract ? (
                      <StatusBadge tone={contractTone(contract.statusCode)}>{contract.statusLabel}</StatusBadge>
                    ) : (
                      <StatusBadge tone="warning">Não encontrado pelo CPF</StatusBadge>
                    )}
                  </div>
                  {sync.get(sub.id)?.login ? (
                    <p className="mt-1 text-[13px] text-muted-foreground">
                      Login PPPoE: <span className="font-mono">{sync.get(sub.id)?.login}</span>
                    </p>
                  ) : null}
                  {failed ? (
                    <p className="mt-2 text-sm text-red-700">Não foi possível carregar as mensalidades agora.</p>
                  ) : open.length === 0 ? (
                    <p className="mt-2 text-sm text-emerald-700">Nenhuma mensalidade em aberto.</p>
                  ) : (
                    <>
                      <p className="mt-2 text-sm text-navy-900">
                        {open.length} em aberto · {formatBRL(total)}
                        {overdue ? <span className="text-red-700"> · {overdue} vencida{overdue > 1 ? "s" : ""}</span> : null}
                      </p>
                      <ul className="mt-2 space-y-1 text-[13px] text-muted-foreground">
                        {open.slice(0, 5).map((i) => (
                          <li key={i.id}>
                            Vence {formatIsoDate(i.dueDate)} · {formatBRL(i.totalCents)}
                            {i.overdue ? <span className="text-red-700"> · vencida</span> : null}
                          </li>
                        ))}
                        {open.length > 5 ? <li>e mais {open.length - 5}…</li> : null}
                      </ul>
                    </>
                  )}
                  {canLink ? (
                    <div className="mt-3 border-t pt-3">
                      <InlineActionButton
                        action={unlinkSgpContractAction}
                        fields={{ subscriptionId: sub.id }}
                        label="Desvincular"
                        variant="danger"
                        confirm={`Desvincular o contrato ${contractId}? O cliente deixa de ver as mensalidades no site.`}
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}

        {sendEnabled || unlinkedSubs.some((s) => sync.get(s.id)?.status) ? (
          <SyncBlock subs={unlinkedSubs} sync={sync} canSend={canLink && sendEnabled} />
        ) : null}

        <div>
          <h3 className="text-sm font-semibold text-navy-900">Contratos com este CPF no SGP</h3>
          {contracts.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Nenhum contrato encontrado no SGP com este CPF.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {contracts.map((c) => (
                <li key={c.contractId} className="rounded-md border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-navy-900">
                      <span className="font-mono">Contrato {c.contractId}</span> · {c.planName}
                    </p>
                    <StatusBadge tone={contractTone(c.statusCode)}>{c.statusLabel}</StatusBadge>
                  </div>
                  <div className="mt-3">
                    <InfoList
                      items={[
                        { label: "Endereço no SGP", value: [c.street && `${c.street}, ${c.number}`, c.district, c.city].filter(Boolean).join(" · ") || "—" },
                        {
                          label: "Em aberto (SGP)",
                          // O SGP às vezes devolve o valor total zerado mesmo com títulos em aberto: só mostra se vier preenchido
                          value:
                            c.openCount === null
                              ? "—"
                              : `${c.openCount === 1 ? "1 título" : `${c.openCount} títulos`}${c.openAmountCents ? ` · ${formatBRL(c.openAmountCents)}` : ""}`,
                        },
                      ]}
                    />
                  </div>
                  {canLink && !linkedContractIds.has(c.contractId) && unlinkedSubs.length ? (
                    <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
                      {unlinkedSubs.map((s) => (
                        <InlineActionButton
                          key={s.id}
                          action={linkSgpContractAction}
                          fields={{ subscriptionId: s.id, contractId: String(c.contractId) }}
                          label={unlinkedSubs.length > 1 ? `Vincular a ${s.planName}` : "Vincular a este cliente"}
                          variant="primary"
                          confirm={`Vincular o contrato ${c.contractId} do SGP à assinatura ${s.planName}? O cliente passa a ver as mensalidades deste contrato.`}
                        />
                      ))}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Panel>
  );
}

export function SgpPanelLoading() {
  return (
    <Panel title="Dados no SGP">
      <p className="text-sm text-muted-foreground">Consultando o SGP…</p>
    </Panel>
  );
}
