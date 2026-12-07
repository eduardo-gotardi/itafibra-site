import "server-only";

import { createClient } from "@supabase/supabase-js";

import { plansSeed } from "@/data/plans.seed";
import { rowToPlan, type PlanRow } from "@/lib/plan-row";
import { supabasePublicEnv } from "@/server/supabase/env";
import type { Plan } from "@/types/plan";

/**
 * Planos exibidos no site e aceitos na contratação.
 *
 * Fonte: tabela `plans` do Supabase (editada no painel). O arquivo local
 * (plans.seed) só é usado quando o Supabase NÃO está configurado (ex.:
 * desenvolvimento sem banco). Se o banco estiver configurado e falhar, o
 * erro sobe: melhor não publicar preços desatualizados sem perceber.
 */
export async function getPlans(options?: { includeUnavailable?: boolean }): Promise<Plan[]> {
  const plans = await loadPlans();
  const visible = options?.includeUnavailable ? plans : plans.filter((plan) => plan.status !== "indisponivel");
  return [...visible].sort((a, b) => a.sortOrder - b.sortOrder);
}

async function loadPlans(): Promise<Plan[]> {
  const env = supabasePublicEnv();
  if (!env) return plansSeed;

  // Leitura pública (política plans_public_read), sem sessão.
  const db = createClient(env.url, env.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db
    .from("plans")
    .select(
      "id, slug, name, category, speed_mbps, monthly_price_cents, description, benefits, featured, featured_label, status, sort_order",
    );
  if (error) throw new Error(`plans: ${error.code ?? "unknown"}`);
  return (data ?? []).map((row) => rowToPlan(row as PlanRow));
}

/** Páginas que mostram planos; revalidadas quando a equipe edita um plano. */
export const PLAN_PAGES = ["/", "/contratar"] as const;
