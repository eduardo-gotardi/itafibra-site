import type { Plan } from "@/types/plan";

/** Linha da tabela `plans` ↔ modelo `Plan`. Sem "server-only" (scripts usam). */

export type PlanRow = {
  id: string;
  slug: string;
  name: string;
  category: Plan["category"];
  speed_mbps: number | null;
  monthly_price_cents: number;
  description: string;
  benefits: string[];
  featured: boolean;
  featured_label: string | null;
  status: Plan["status"];
  sort_order: number;
};

export function rowToPlan(row: PlanRow): Plan {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category,
    speedMbps: row.speed_mbps,
    monthlyPriceCents: row.monthly_price_cents,
    description: row.description,
    benefits: row.benefits ?? [],
    featured: row.featured,
    featuredLabel: row.featured_label ?? undefined,
    status: row.status,
    sortOrder: row.sort_order,
  };
}

export function planToRow(plan: Plan): PlanRow {
  return {
    id: plan.id,
    slug: plan.slug,
    name: plan.name,
    category: plan.category,
    speed_mbps: plan.speedMbps,
    monthly_price_cents: plan.monthlyPriceCents,
    description: plan.description,
    benefits: plan.benefits,
    featured: plan.featured,
    featured_label: plan.featuredLabel ?? null,
    status: plan.status,
    sort_order: plan.sortOrder,
  };
}
