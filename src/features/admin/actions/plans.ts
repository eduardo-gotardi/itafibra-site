"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { fieldErrorsOf } from "@/features/customer-area/schemas";
import { PLAN_PAGES } from "@/lib/plans";
import { getAdminClient } from "@/server/supabase/admin-client";

import { DENIED, logAdminError, staffFor, text, UNAVAILABLE, type ActionResult, type ActionState } from "../action-utils";
import { recordAuditSafely } from "../audit";
import { planFormSchema, planIdFor, slugify } from "../schemas";

const FIELDS = ["id", "name", "category", "speedMbps", "price", "description", "benefits", "featuredLabel", "status", "sortOrder"] as const;

/** Cria ou edita um plano. Planos não são apagados: use "Indisponível". */
export async function savePlanAction(_prev: ActionState, formData: FormData): Promise<ActionResult> {
  const ctx = await staffFor("plans.manage");
  if (!ctx) return DENIED;

  const raw = Object.fromEntries(FIELDS.map((f) => [f, text(formData, f, 1200)])) as Record<(typeof FIELDS)[number], string>;
  const featured = formData.get("featured") === "on";
  const parsed = planFormSchema.safeParse({ ...raw, featured });
  if (!parsed.success) {
    return {
      ok: false,
      message: "Confira os campos destacados.",
      fieldErrors: fieldErrorsOf(parsed.error),
      values: { ...raw, featured: featured ? "on" : "" },
    };
  }
  const p = parsed.data;
  const row = {
    name: p.name,
    category: p.category,
    speed_mbps: p.speedMbps,
    monthly_price_cents: p.price,
    description: p.description,
    benefits: p.benefits,
    featured: p.featured,
    featured_label: p.featured && p.featuredLabel ? p.featuredLabel : null,
    status: p.status,
    sort_order: p.sortOrder,
  };

  const db = getAdminClient();
  let planId = p.id;
  try {
    if (planId) {
      const { data: before, error } = await db.from("plans").select("*").eq("id", planId).maybeSingle();
      if (error) throw error;
      if (!before) return { ok: false, message: "Plano não encontrado." };

      const { error: updateError } = await db.from("plans").update(row).eq("id", planId);
      if (updateError) throw updateError;

      const changed = Object.entries(row)
        .filter(([key, value]) => JSON.stringify(before[key]) !== JSON.stringify(value))
        .map(([key]) => key);
      await recordAuditSafely(ctx, {
        action: "plan.update",
        targetType: "plan",
        targetId: planId,
        targetLabel: p.name,
        details: {
          fields: changed,
          ...(changed.includes("monthly_price_cents") ? { priceFrom: before.monthly_price_cents, priceTo: p.price } : {}),
          ...(changed.includes("status") ? { statusFrom: before.status, statusTo: p.status } : {}),
        },
      });
    } else {
      // id e slug nascem do nome + categoria e nunca mudam (pedidos antigos apontam para o id).
      const baseId = planIdFor(p.name, p.category);
      const baseSlug = slugify(`${p.name} ${p.category}`);
      let suffix = 1;
      for (;;) {
        const id = suffix === 1 ? baseId : `${baseId}-${suffix}`;
        const slug = suffix === 1 ? baseSlug : `${baseSlug}-${suffix}`;
        const { error: insertError } = await db.from("plans").insert({ id, slug, ...row });
        if (!insertError) {
          planId = id;
          break;
        }
        if (insertError.code !== "23505" || suffix >= 20) throw insertError;
        suffix++;
      }
      await recordAuditSafely(ctx, {
        action: "plan.create",
        targetType: "plan",
        targetId: planId,
        targetLabel: p.name,
        details: { price: p.price, status: p.status },
      });
    }
  } catch (error) {
    logAdminError("plano-salvar", error);
    return { ...UNAVAILABLE, values: { ...raw, featured: featured ? "on" : "" } } as ActionResult;
  }

  for (const path of PLAN_PAGES) revalidatePath(path);
  revalidatePath("/admin/planos");
  if (!p.id) redirect(`/admin/planos/${planId}?salvo=1`);
  return { ok: true, message: "Plano salvo. O site já mostra a versão nova." };
}
