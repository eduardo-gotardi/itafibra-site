import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { setSubscriptionStatusAction } from "@/features/admin/actions/customers";
import { CustomerEditForm, ResetCustomerAccess, StaffWifiSecret } from "@/features/admin/components/customer-actions";
import { HistoryList } from "@/features/admin/components/history";
import { SgpPanel, SgpPanelLoading } from "@/features/admin/components/sgp-panel";
import { InlineActionButton } from "@/features/admin/components/small-actions";
import { PageHeader } from "@/features/admin/components/ui";
import { getCustomer, listTargetHistory } from "@/features/admin/data";
import { can } from "@/features/admin/permissions";
import { allowedSubscriptionStatuses, subscriptionActionLabels } from "@/features/admin/rules";
import { requireStaff } from "@/features/admin/session";
import { staffSupportStatusLabels, staffSupportTone } from "@/features/admin/support-rules";
import { InfoList, Panel, StatusBadge } from "@/features/customer-area/components/ui";
import {
  addressLine,
  OPEN_SUPPORT,
  subscriptionStatusLabels,
  subscriptionTone,
} from "@/features/customer-area/data";
import { supportCategoryLabels } from "@/features/customer-area/schemas";
import { formatBRL, formatDate, formatDateTime, formatIsoDate } from "@/lib/format";
import { formatCep, formatCpf, formatPhone } from "@/lib/validation/br";

export const metadata: Metadata = { title: "Cliente" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Props = { params: Promise<{ id: string }> };

export default async function AdminCustomerPage({ params }: Props) {
  const ctx = await requireStaff({ permission: "customers.view" });
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const data = await getCustomer(ctx, id);
  if (!data) notFound();
  const { customer: c, subscriptions, support } = data;
  const role = ctx.staff.role;

  const history = await listTargetHistory([
    { type: "customer", id: c.id },
    ...(c.originRequestId ? [{ type: "service_request" as const, id: c.originRequestId }] : []),
    ...subscriptions.map((s) => ({ type: "subscription" as const, id: s.id })),
  ]);
  const openSupport = support.filter((t) => OPEN_SUPPORT.includes(t.status)).length;

  return (
    <>
      <PageHeader
        back={{ href: "/admin/clientes", label: "Clientes" }}
        title={c.fullName}
        description={`Cliente desde ${formatDate(c.createdAt)}${c.originProtocol ? ` · pedido ${c.originProtocol}` : ""}`}
        action={
          !c.userId ? (
            <StatusBadge tone="warning">Sem conta de acesso</StatusBadge>
          ) : c.mustChangePassword ? (
            <StatusBadge tone="info">Aguardando 1º acesso</StatusBadge>
          ) : (
            <StatusBadge tone="success">Acesso ativo</StatusBadge>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {subscriptions.map((s) => {
            const next = allowedSubscriptionStatuses(s.status);
            return (
              <Panel
                key={s.id}
                title={`${s.planName}${s.speedMbps ? ` · ${s.speedMbps} Mbps` : ""}`}
                description={addressLine(s.address)}
                action={<StatusBadge tone={subscriptionTone[s.status]}>{subscriptionStatusLabels[s.status]}</StatusBadge>}
              >
                <InfoList
                  items={[
                    { label: "Mensalidade", value: formatBRL(s.monthlyPriceCents) },
                    { label: "Vencimento", value: `Todo dia ${s.dueDay}` },
                    { label: "CEP", value: formatCep(s.address.cep) },
                    { label: "Ponto de referência", value: s.address.reference ?? "—" },
                    { label: "Instalação", value: s.installedAt ? formatDateTime(s.installedAt) : "Ainda não realizada" },
                    {
                      label: "Pedido de origem",
                      value: s.originProtocol ? (
                        <Link href={`/admin/contratacoes/${s.originProtocol}`} className="font-mono text-brand-700 hover:underline">
                          {s.originProtocol}
                        </Link>
                      ) : (
                        "—"
                      ),
                    },
                    { label: "Rede Wi-Fi", value: s.wifiSsid ?? "Ainda não cadastrada" },
                    {
                      label: "Senha do Wi-Fi",
                      value: s.wifiSsid && can(role, "wifi.reveal") ? <StaffWifiSecret subscriptionId={s.id} /> : "—",
                    },
                  ]}
                />
                {next.length && can(role, "subscriptions.status") ? (
                  <div className="mt-5 flex flex-wrap gap-2 border-t pt-4">
                    {next.map((status) => (
                      <InlineActionButton
                        key={status}
                        action={setSubscriptionStatusAction}
                        fields={{ subscriptionId: s.id, status }}
                        label={subscriptionActionLabels[status]}
                        variant={status === "CANCELADA" ? "danger" : status === "ATIVA" ? "primary" : "outline"}
                        confirm={
                          status === "CANCELADA"
                            ? "Cancelar esta assinatura? Não dá para desfazer pelo painel."
                            : status === "SUSPENSA"
                              ? "Suspender esta assinatura?"
                              : undefined
                        }
                      />
                    ))}
                  </div>
                ) : null}
              </Panel>
            );
          })}

          {subscriptions.length > 0 && can(role, "sgp.view") ? (
            <Suspense fallback={<SgpPanelLoading />}>
              <SgpPanel
                customerId={c.id}
                cpf={c.cpf}
                subscriptions={subscriptions.filter((s) => s.status !== "CANCELADA").map((s) => ({ id: s.id, planName: s.planName }))}
                canLink={can(role, "sgp.link")}
              />
            </Suspense>
          ) : null}

          <Panel title="Solicitações de suporte" description={openSupport ? `${openSupport} em aberto` : "Nenhuma em aberto"}>
            {support.length === 0 ? (
              <p className="text-sm text-muted-foreground">O cliente ainda não abriu solicitações.</p>
            ) : (
              <ul className="divide-y">
                {support.map((t) => (
                  <li key={t.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0">
                        {can(role, "support.manage") ? (
                          <Link href={`/admin/suporte/${t.protocol}`} className="font-medium text-brand-700 hover:underline">
                            {t.subject}
                          </Link>
                        ) : (
                          <span className="font-medium text-navy-900">{t.subject}</span>
                        )}
                        <span className="block text-xs text-muted-foreground">
                          <span className="font-mono">{t.protocol}</span> · {supportCategoryLabels[t.category]} · {formatDateTime(t.createdAt)}
                        </span>
                      </span>
                      <StatusBadge tone={staffSupportTone[t.status]}>{staffSupportStatusLabels[t.status]}</StatusBadge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Dados cadastrais">
            <InfoList
              items={[
                { label: "CPF", value: formatCpf(c.cpf) },
                { label: "RG", value: c.rg ?? "—" },
                { label: "Nascimento", value: formatIsoDate(c.birthDate) },
                {
                  label: "Telefone",
                  value: (
                    <a href={`https://wa.me/55${c.phone}`} target="_blank" rel="noopener noreferrer" className="text-brand-700 hover:underline">
                      {formatPhone(c.phone)}
                    </a>
                  ),
                },
                { label: "E-mail (login)", value: c.email },
              ]}
            />
            {can(role, "customers.edit-basic") ? (
              <details className="mt-5 border-t pt-4">
                <summary className="cursor-pointer text-sm font-medium text-brand-700">Corrigir dados</summary>
                <div className="mt-4">
                  <CustomerEditForm
                    customerId={c.id}
                    canEditIdentity={can(role, "customers.edit-identity")}
                    initial={{
                      fullName: c.fullName,
                      cpf: formatCpf(c.cpf),
                      rg: c.rg ?? "",
                      birthDate: formatIsoDate(c.birthDate),
                      phone: formatPhone(c.phone),
                      email: c.email,
                    }}
                  />
                </div>
              </details>
            ) : null}
          </Panel>

          {c.userId && can(role, "customers.reset-access") ? (
            <Panel title="Acesso à Área do cliente">
              <ResetCustomerAccess customerId={c.id} email={c.email} />
            </Panel>
          ) : null}

          <Panel title="Histórico">
            <HistoryList items={history} empty="Nenhuma ação da equipe ainda." />
          </Panel>
        </div>
      </div>
    </>
  );
}
