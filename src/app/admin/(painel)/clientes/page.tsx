import { Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { DataTable, PageHeader, SearchForm, TabLinks } from "@/features/admin/components/ui";
import { listCustomers, type CustomerFilter } from "@/features/admin/data";
import { can } from "@/features/admin/permissions";
import { emptySearchMessage, parseSearch } from "@/features/admin/rules";
import { requireStaff } from "@/features/admin/session";
import { StatusBadge } from "@/features/customer-area/components/ui";
import { subscriptionStatusLabels, subscriptionTone } from "@/features/customer-area/data";
import { formatDate } from "@/lib/format";
import { formatCpf, formatPhone } from "@/lib/validation/br";

export const metadata: Metadata = { title: "Clientes" };

const FILTERS: { key: CustomerFilter; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "instalacao", label: "Aguardando instalação" },
  { key: "suporte", label: "Com suporte em aberto" },
];

type Props = { searchParams: Promise<{ q?: string; situacao?: string }> };

export default async function AdminCustomersPage({ searchParams }: Props) {
  const ctx = await requireStaff({ permission: "customers.view" });
  const { q, situacao } = await searchParams;
  const filter = FILTERS.find((f) => f.key === situacao)?.key ?? "todos";
  const search = parseSearch(q);
  const customers = await listCustomers(ctx, search, filter);

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Cadastros criados pela aprovação dos pedidos ou importados do SGP."
        action={
          can(ctx.staff.role, "sgp.import") ? (
            <Link
              href="/admin/clientes/importar"
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-600 px-3 text-sm font-medium text-white hover:bg-brand-700"
            >
              <Download className="size-4" aria-hidden />
              Importar do SGP
            </Link>
          ) : undefined
        }
      />
      <TabLinks
        tabs={FILTERS.map((f) => ({ key: f.key, label: f.label, href: f.key === "todos" ? "/admin/clientes" : `/admin/clientes?situacao=${f.key}` }))}
        current={filter}
      />
      <SearchForm
        action="/admin/clientes"
        defaultValue={q}
        placeholder="Nome, CPF, telefone, e-mail ou protocolo"
        hidden={filter === "todos" ? undefined : { situacao: filter }}
      />
      <DataTable
        head={["Nome", "CPF", "Contato", "Assinatura", "Cliente desde"]}
        empty={customers.length === 0 && emptySearchMessage(search, "Nenhum cliente aqui.")}
      >
        {customers.map((c) => (
          <tr key={c.id} className="hover:bg-slate-50">
            <td className="px-4 py-3">
              <Link href={`/admin/clientes/${c.id}`} className="font-medium text-brand-700 hover:underline">
                {c.fullName}
              </Link>
              {!c.hasAccess ? <span className="block text-xs text-amber-700">Sem conta de acesso</span> : null}
            </td>
            <td className="px-4 py-3 whitespace-nowrap">{formatCpf(c.cpf)}</td>
            <td className="px-4 py-3">
              {formatPhone(c.phone)}
              <span className="block max-w-56 truncate text-xs text-muted-foreground">{c.email}</span>
            </td>
            <td className="px-4 py-3">
              <div className="flex flex-wrap gap-1">
                {c.subscriptionStatuses.length === 0 ? "—" : null}
                {c.subscriptionStatuses.map((s, i) => (
                  <StatusBadge key={i} tone={subscriptionTone[s]}>
                    {subscriptionStatusLabels[s]}
                  </StatusBadge>
                ))}
              </div>
            </td>
            <td className="px-4 py-3 whitespace-nowrap">{formatDate(c.createdAt)}</td>
          </tr>
        ))}
      </DataTable>
      {customers.length >= 50 ? <p className="mt-3 text-xs text-muted-foreground">Mostrando os 50 mais recentes. Use a busca para encontrar outros.</p> : null}
    </>
  );
}
