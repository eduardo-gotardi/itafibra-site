import type { Metadata } from "next";
import Link from "next/link";

import { DataTable, PageHeader, StatCard } from "@/features/admin/components/ui";
import { getDashboardStats, listRequests, OPEN_REQUEST_STATUSES } from "@/features/admin/data";
import { requestStatusLabels, requestStatusTone } from "@/features/admin/rules";
import { requireStaff } from "@/features/admin/session";
import { FormAlert } from "@/features/customer-area/components/form-bits";
import { StatusBadge } from "@/features/customer-area/components/ui";
import { formatDateTime } from "@/lib/format";
import { formatPhone } from "@/lib/validation/br";

export const metadata: Metadata = { title: "Painel" };

type Props = { searchParams: Promise<{ aviso?: string }> };

export default async function AdminDashboardPage({ searchParams }: Props) {
  const ctx = await requireStaff();
  const { aviso } = await searchParams;
  const [stats, recent] = await Promise.all([
    getDashboardStats(ctx),
    listRequests(ctx, { statuses: OPEN_REQUEST_STATUSES, limit: 8 }),
  ]);

  return (
    <>
      <PageHeader title={`Olá, ${ctx.staff.fullName.split(" ")[0]}`} description="Resumo do atendimento." />

      {aviso === "sem-permissao" ? (
        <div className="mb-6">
          <FormAlert>Seu perfil não tem acesso àquela página.</FormAlert>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Pedidos em aberto" value={stats.openRequests} href="/admin/contratacoes" hint="Analisar e aprovar" />
        <StatCard
          label="Aguardando instalação"
          value={stats.waitingInstall}
          href="/admin/clientes?situacao=instalacao"
          hint="Aprovados, sem instalação"
        />
        <StatCard label="Assinaturas ativas" value={stats.activeSubscriptions} href="/admin/clientes" hint="Clientes" />
        <StatCard label="Suporte em aberto" value={stats.openSupport} href="/admin/suporte" hint="Chamados dos clientes" />
        <StatCard
          label="Cadastros não concluídos"
          value={stats.incompleteLeads}
          href="/admin/contratacoes?aba=incompletos"
          hint="Retomar contato"
        />
      </div>

      <section className="mt-8">
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 className="text-base font-semibold text-navy-900">Pedidos em aberto</h2>
          <Link href="/admin/contratacoes" className="text-sm text-brand-600 hover:underline">
            Ver todos
          </Link>
        </div>
        <DataTable head={["Protocolo", "Nome", "Plano", "Recebido em", "Status"]} empty={recent.length === 0 && "Nenhum pedido em aberto."}>
            {recent.map((r) => (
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
                <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(r.createdAt)}</td>
                <td className="px-4 py-3">
                  <StatusBadge tone={requestStatusTone[r.status]}>{requestStatusLabels[r.status]}</StatusBadge>
                </td>
              </tr>
            ))}
        </DataTable>
      </section>
    </>
  );
}
