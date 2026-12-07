import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { HistoryList } from "@/features/admin/components/history";
import { PlanForm } from "@/features/admin/components/plan-form";
import { PageHeader } from "@/features/admin/components/ui";
import { getPlanForAdmin, listTargetHistory } from "@/features/admin/data";
import { requireStaff } from "@/features/admin/session";
import { FormAlert } from "@/features/customer-area/components/form-bits";
import { Panel } from "@/features/customer-area/components/ui";

export const metadata: Metadata = { title: "Editar plano" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ salvo?: string }> };

function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export default async function AdminPlanPage({ params, searchParams }: Props) {
  const ctx = await requireStaff({ permission: "plans.manage" });
  const { id } = await params;
  if (!/^plan-[a-z0-9-]{2,50}$/.test(id)) notFound();
  const { salvo } = await searchParams;

  const plan = await getPlanForAdmin(ctx, id);
  if (!plan) notFound();
  const history = await listTargetHistory([{ type: "plan", id: plan.id }]);

  return (
    <>
      <PageHeader back={{ href: "/admin/planos", label: "Planos" }} title={plan.name} description={`Código interno: ${plan.id}`} />
      {salvo ? (
        <div className="mb-6 max-w-3xl">
          <FormAlert tone="success">Plano criado. Ele já aparece no site se estiver disponível.</FormAlert>
        </div>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <Panel title="Dados do plano">
          <PlanForm
            initial={{
              id: plan.id,
              name: plan.name,
              category: plan.category,
              speedMbps: plan.speedMbps ? String(plan.speedMbps) : "",
              price: centsToInput(plan.monthlyPriceCents),
              description: plan.description,
              benefits: plan.benefits.join("\n"),
              featured: plan.featured,
              featuredLabel: plan.featuredLabel ?? "",
              status: plan.status,
              sortOrder: String(plan.sortOrder),
            }}
          />
        </Panel>
        <Panel title="Histórico">
          <HistoryList items={history} empty="Nenhuma alteração pelo painel ainda." />
        </Panel>
      </div>
    </>
  );
}
