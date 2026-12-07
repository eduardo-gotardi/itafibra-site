import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { DataTable, PageHeader } from "@/features/admin/components/ui";
import { listPlansForAdmin } from "@/features/admin/data";
import { requireStaff } from "@/features/admin/session";
import { StatusBadge } from "@/features/customer-area/components/ui";
import { formatBRL } from "@/lib/format";
import { planCategoryLabels, planStatusLabels } from "@/types/plan";

export const metadata: Metadata = { title: "Planos" };

export default async function AdminPlansPage() {
  const ctx = await requireStaff({ permission: "plans.manage" });
  const plans = await listPlansForAdmin(ctx);

  return (
    <>
      <PageHeader
        title="Planos"
        description="O que aparece no site e na contratação. Mudanças valem na hora; pedidos já feitos mantêm o preço do momento."
        action={
          <Link
            href="/admin/planos/novo"
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-600 px-3 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Plus className="size-4" aria-hidden /> Novo plano
          </Link>
        }
      />
      <DataTable head={["Ordem", "Plano", "Categoria", "Mensalidade", "Situação"]} empty={plans.length === 0 && "Nenhum plano cadastrado."}>
        {plans.map((p) => (
          <tr key={p.id} className="hover:bg-slate-50">
            <td className="px-4 py-3 text-muted-foreground tabular-nums">{p.sortOrder}</td>
            <td className="px-4 py-3">
              <Link href={`/admin/planos/${p.id}`} className="font-medium text-brand-700 hover:underline">
                {p.name}
              </Link>
              {p.featured ? <span className="ml-2 text-xs text-amber-700">★ {p.featuredLabel ?? "Destaque"}</span> : null}
              <span className="block text-xs text-muted-foreground">{p.speedMbps ? `${p.speedMbps} Mbps` : "Velocidade informada pela equipe"}</span>
            </td>
            <td className="px-4 py-3">{planCategoryLabels[p.category]}</td>
            <td className="px-4 py-3 tabular-nums">{formatBRL(p.monthlyPriceCents)}</td>
            <td className="px-4 py-3">
              <StatusBadge tone={p.status === "disponivel" ? "success" : p.status === "sob-consulta" ? "info" : "neutral"}>
                {planStatusLabels[p.status]}
              </StatusBadge>
            </td>
          </tr>
        ))}
      </DataTable>
      <p className="mt-3 text-xs text-muted-foreground">
        Planos não são apagados (pedidos e clientes antigos apontam para eles). Para tirar do site, marque como Indisponível.
      </p>
    </>
  );
}
