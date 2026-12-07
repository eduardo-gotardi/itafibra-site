import type { Metadata } from "next";
import Link from "next/link";

import { setLeadStatusAction } from "@/features/admin/actions/requests";
import { InlineActionButton } from "@/features/admin/components/small-actions";
import { DataTable, PageHeader, SearchForm, TabLinks } from "@/features/admin/components/ui";
import { listLeads, listPlansForAdmin, listRequests, OPEN_REQUEST_STATUSES } from "@/features/admin/data";
import { emptySearchMessage, leadStatusLabels, parseSearch, requestStatusLabels, requestStatusTone } from "@/features/admin/rules";
import { requireStaff } from "@/features/admin/session";
import { StatusBadge } from "@/features/customer-area/components/ui";
import type { ServiceRequestStatus } from "@/features/hiring/types";
import { formatDateTime } from "@/lib/format";
import { formatPhone } from "@/lib/validation/br";

export const metadata: Metadata = { title: "Contratações" };

const TABS: { key: string; label: string; statuses: readonly ServiceRequestStatus[] }[] = [
  { key: "abertos", label: "Em aberto", statuses: OPEN_REQUEST_STATUSES },
  { key: "aprovados", label: "Aprovados", statuses: ["APROVADA"] },
  { key: "encerrados", label: "Recusados e cancelados", statuses: ["REJEITADA", "CANCELADA"] },
];

type Props = { searchParams: Promise<{ aba?: string; q?: string }> };

export default async function AdminRequestsPage({ searchParams }: Props) {
  const ctx = await requireStaff({ permission: "requests.manage" });
  const { aba = "abertos", q } = await searchParams;
  const search = parseSearch(q);

  const tabs = [
    ...TABS.map((t) => ({ key: t.key, label: t.label, href: `/admin/contratacoes?aba=${t.key}` })),
    { key: "incompletos", label: "Cadastros não concluídos", href: "/admin/contratacoes?aba=incompletos" },
  ];

  return (
    <>
      <PageHeader
        title="Contratações"
        description="Pedidos enviados pelo site. Aprove para liberar a Área do cliente."
      />
      <TabLinks tabs={tabs} current={aba} />
      {aba === "incompletos" ? <LeadsTab ctx={ctx} /> : <RequestsTab ctx={ctx} tab={TABS.find((t) => t.key === aba) ?? TABS[0]} q={q} search={search} />}
    </>
  );
}

async function RequestsTab({
  ctx,
  tab,
  q,
  search,
}: {
  ctx: Awaited<ReturnType<typeof requireStaff>>;
  tab: (typeof TABS)[number];
  q?: string;
  search: ReturnType<typeof parseSearch>;
}) {
  const rows = await listRequests(ctx, { statuses: tab.statuses, search });
  return (
    <>
      <SearchForm
        action="/admin/contratacoes"
        defaultValue={q}
        placeholder="Protocolo, nome, CPF, telefone ou e-mail"
        hidden={{ aba: tab.key }}
      />
      <DataTable
        head={["Protocolo", "Nome", "Plano", "Cidade", "Recebido em", "Status"]}
        empty={rows.length === 0 && emptySearchMessage(search, "Nenhum pedido aqui.")}
      >
        {rows.map((r) => (
          <tr key={r.id} className="hover:bg-slate-50">
            <td className="px-4 py-3 font-mono text-[13px]">
              <Link href={`/admin/contratacoes/${r.protocol}`} className="text-brand-700 hover:underline">
                {r.protocol}
              </Link>
            </td>
            <td className="px-4 py-3">
              <span className="font-medium text-navy-900">{r.fullName}</span>
              <span className="block text-xs text-muted-foreground">{formatPhone(r.phone)}</span>
            </td>
            <td className="px-4 py-3">{r.planName}</td>
            <td className="px-4 py-3">{r.city}</td>
            <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(r.createdAt)}</td>
            <td className="px-4 py-3">
              <StatusBadge tone={requestStatusTone[r.status]}>{requestStatusLabels[r.status]}</StatusBadge>
            </td>
          </tr>
        ))}
      </DataTable>
      {rows.length >= 50 ? <p className="mt-3 text-xs text-muted-foreground">Mostrando os 50 mais recentes. Use a busca para encontrar outros.</p> : null}
    </>
  );
}

async function LeadsTab({ ctx }: { ctx: Awaited<ReturnType<typeof requireStaff>> }) {
  const [leads, plans] = await Promise.all([listLeads(ctx, ["INCOMPLETO", "CONTATADO"]), listPlansForAdmin(ctx)]);
  const planName = new Map(plans.map((p) => [p.id, p.name]));
  return (
    <>
      <p className="mb-4 max-w-3xl text-sm text-muted-foreground">
        Pessoas que preencheram nome e telefone no formulário e não enviaram o pedido. Guardamos só esses dois dados, para
        retomar o contato.
      </p>
      <DataTable head={["Nome", "Telefone", "Plano escolhido", "Última atividade", "Status", "Ações"]} empty={leads.length === 0 && "Nenhum cadastro pendente."}>
        {leads.map((l) => (
          <tr key={l.id} className="align-top hover:bg-slate-50">
            <td className="px-4 py-3 font-medium text-navy-900">{l.fullName}</td>
            <td className="px-4 py-3 whitespace-nowrap">
              <a href={`https://wa.me/55${l.phone}`} target="_blank" rel="noopener noreferrer" className="text-brand-700 hover:underline">
                {formatPhone(l.phone)}
              </a>
            </td>
            <td className="px-4 py-3">{l.planId ? (planName.get(l.planId) ?? l.planId) : "—"}</td>
            <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(l.updatedAt)}</td>
            <td className="px-4 py-3">
              <StatusBadge tone={l.status === "CONTATADO" ? "success" : "warning"}>{leadStatusLabels[l.status]}</StatusBadge>
            </td>
            <td className="px-4 py-3">
              <div className="flex flex-wrap gap-2">
                {l.status === "INCOMPLETO" ? (
                  <InlineActionButton action={setLeadStatusAction} fields={{ leadId: l.id, status: "CONTATADO" }} label="Marcar contatado" />
                ) : null}
                <InlineActionButton
                  action={setLeadStatusAction}
                  fields={{ leadId: l.id, status: "DESCARTADO" }}
                  label="Descartar"
                  variant="danger"
                  confirm="Descartar este cadastro? Ele sai desta lista."
                />
              </div>
            </td>
          </tr>
        ))}
      </DataTable>
    </>
  );
}
