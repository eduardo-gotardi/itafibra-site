import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { HistoryList } from "@/features/admin/components/history";
import { ApproveRequestPanel, DecisionForm } from "@/features/admin/components/request-actions";
import { PageHeader } from "@/features/admin/components/ui";
import { findCustomerIdByRequest, getRequest, listTargetHistory } from "@/features/admin/data";
import { can } from "@/features/admin/permissions";
import { allowedRequestDecisions, canApproveRequest, requestStatusLabels, requestStatusTone } from "@/features/admin/rules";
import { requireStaff } from "@/features/admin/session";
import { isPrecadastroEnabled } from "@/server/sgp/precadastro-deps";
import { InfoList, Panel, StatusBadge } from "@/features/customer-area/components/ui";
import { formatBRL, formatDateTime, formatIsoDate } from "@/lib/format";
import { formatCep, formatCpf, formatPhone } from "@/lib/validation/br";

type Props = { params: Promise<{ protocolo: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { protocolo } = await params;
  return { title: `Pedido ${protocolo.toUpperCase()}` };
}

export default async function AdminRequestPage({ params }: Props) {
  const ctx = await requireStaff({ permission: "requests.manage" });
  const protocol = (await params).protocolo.toUpperCase();
  if (!/^ITF-\d{8}-[A-Z0-9]{6}$/.test(protocol)) notFound();

  const request = await getRequest(ctx, protocol);
  if (!request) notFound();

  const [history, customerId] = await Promise.all([
    listTargetHistory([{ type: "service_request", id: request.id }]),
    request.status === "APROVADA" ? findCustomerIdByRequest(ctx, request.id) : Promise.resolve(null),
  ]);
  const a = request.address;
  const decisions = allowedRequestDecisions(request.status);
  const approvable = canApproveRequest(request.status) && can(ctx.staff.role, "requests.approve");

  return (
    <>
      <PageHeader
        back={{ href: "/admin/contratacoes", label: "Contratações" }}
        title={<span className="font-mono">{request.protocol}</span>}
        description={`Recebido em ${formatDateTime(request.createdAt)}`}
        action={<StatusBadge tone={requestStatusTone[request.status]}>{requestStatusLabels[request.status]}</StatusBadge>}
      />

      {request.statusNote ? (
        <div className="mb-6 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong>Observação da equipe:</strong> {request.statusNote}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Panel title="Titular">
            <InfoList
              items={[
                { label: "Nome completo", value: request.fullName },
                { label: "CPF", value: formatCpf(request.cpf) },
                { label: "RG", value: request.rg ?? "—" },
                { label: "Data de nascimento", value: formatIsoDate(request.birthDate) },
                {
                  label: "Telefone",
                  value: (
                    <a href={`https://wa.me/55${request.phone}`} target="_blank" rel="noopener noreferrer" className="text-brand-700 hover:underline">
                      {formatPhone(request.phone)}
                    </a>
                  ),
                },
                { label: "E-mail (login)", value: request.email ?? "—" },
              ]}
            />
          </Panel>

          <Panel title="Endereço de instalação">
            <InfoList
              items={[
                { label: "Endereço", value: `${a.street}, ${a.number}${a.complement ? ` – ${a.complement}` : ""}` },
                { label: "Bairro", value: a.district },
                { label: "Cidade / UF", value: `${a.city} / ${a.state}` },
                { label: "CEP", value: formatCep(a.cep) },
                { label: "Ponto de referência", value: a.reference ?? "—" },
              ]}
            />
          </Panel>

          <Panel title="Plano e Wi-Fi">
            <InfoList
              items={[
                { label: "Plano", value: request.plan.name },
                { label: "Mensalidade (no pedido)", value: formatBRL(request.plan.monthlyPriceCents) },
                { label: "Vencimento", value: `Todo dia ${request.dueDay}` },
                { label: "Nome da rede Wi-Fi", value: request.wifiSsid },
                { label: "Senha do Wi-Fi", value: "Guardada criptografada (visível na ficha do cliente após a aprovação)" },
                { label: "Termos aceitos em", value: formatDateTime(request.consentAcceptedAt) },
              ]}
            />
          </Panel>
        </div>

        <div className="space-y-6">
          <ApproveRequestPanel
            protocol={request.protocol}
            email={request.email}
            approvable={approvable}
            sendsToSgp={isPrecadastroEnabled()}
          />

          {customerId ? (
            <Panel title="Cliente">
              <p className="text-sm text-muted-foreground">Pedido aprovado e cliente cadastrado.</p>
              <Link href={`/admin/clientes/${customerId}`} className="mt-2 inline-block text-sm font-medium text-brand-700 hover:underline">
                Abrir ficha do cliente →
              </Link>
            </Panel>
          ) : null}

          {decisions.length ? (
            <Panel title="Outras ações">
              <DecisionForm protocol={request.protocol} decisions={decisions} />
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
