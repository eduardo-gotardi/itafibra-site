import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { HistoryList } from "@/features/admin/components/history";
import { PlanForm } from "@/features/admin/components/plan-form";
import { SgpPlanLinkForm } from "@/features/admin/components/sgp-plan-link";
import { PageHeader } from "@/features/admin/components/ui";
import { getPlanForAdmin, listTargetHistory } from "@/features/admin/data";
import { requireStaff } from "@/features/admin/session";
import { FormAlert } from "@/features/customer-area/components/form-bits";
import { Panel } from "@/features/customer-area/components/ui";
import { parseSgpPlans, type SgpPlanOption } from "@/features/payments/sgp-precadastro";
import { sgpConfig, sgpErrorKind, sgpListarPlanos } from "@/server/sgp/client";
import { getAdminClient } from "@/server/supabase/admin-client";

export const metadata: Metadata = { title: "Editar plano" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ salvo?: string }> };

function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

/** Ligação do plano com o SGP. Falha sem derrubar a página. */
async function loadSgpLink(planId: string): Promise<
  { state: "off" } | { state: "not_ready" } | { state: "error" } | { state: "ok"; current: number | null; currentName: string | null; options: SgpPlanOption[] }
> {
  if (!sgpConfig()) return { state: "off" };
  const { data, error } = await getAdminClient().from("sgp_plan_links").select("sgp_plan_id, sgp_plan_name").eq("plan_id", planId).maybeSingle();
  if (error) return error.code === "42P01" || error.code === "PGRST205" ? { state: "not_ready" } : { state: "error" };
  try {
    const options = parseSgpPlans(await sgpListarPlanos());
    return {
      state: "ok",
      current: (data?.sgp_plan_id as number | undefined) ?? null,
      currentName: (data?.sgp_plan_name as string | undefined) ?? null,
      options,
    };
  } catch (e) {
    console.error(`[admin] planos-sgp: ${sgpErrorKind(e)}`);
    return { state: "error" };
  }
}

export default async function AdminPlanPage({ params, searchParams }: Props) {
  const ctx = await requireStaff({ permission: "plans.manage" });
  const { id } = await params;
  if (!/^plan-[a-z0-9-]{2,50}$/.test(id)) notFound();
  const { salvo } = await searchParams;

  const plan = await getPlanForAdmin(ctx, id);
  if (!plan) notFound();
  const [history, sgp] = await Promise.all([listTargetHistory([{ type: "plan", id: plan.id }]), loadSgpLink(plan.id)]);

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
        <div className="space-y-6">
        <Panel title="Plano no SGP" description="Usado ao enviar o cadastro de um pedido aprovado ao SGP.">
          {sgp.state === "off" ? (
            <p className="text-sm text-muted-foreground">A integração com o SGP não está configurada.</p>
          ) : sgp.state === "not_ready" ? (
            <p className="text-sm text-muted-foreground">Falta aplicar a migração 0007 (envio ao SGP) no banco.</p>
          ) : sgp.state === "error" ? (
            <p className="text-sm text-muted-foreground">Não foi possível consultar o SGP agora. Recarregue em instantes.</p>
          ) : (
            <div className="space-y-3">
              {sgp.current && !sgp.options.some((o) => o.id === sgp.current) ? (
                <FormAlert>
                  O plano ligado ({sgp.currentName ?? `nº ${sgp.current}`}) não aparece mais no SGP. Escolha outro.
                </FormAlert>
              ) : null}
              <SgpPlanLinkForm planId={plan.id} current={sgp.current} options={sgp.options} />
            </div>
          )}
        </Panel>
        <Panel title="Histórico">
          <HistoryList items={history} empty="Nenhuma alteração pelo painel ainda." />
        </Panel>
        </div>
      </div>
    </>
  );
}
