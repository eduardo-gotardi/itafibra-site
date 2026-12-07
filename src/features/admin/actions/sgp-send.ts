"use server";

import { revalidatePath } from "next/cache";

import { parseSgpPlans } from "@/features/payments/sgp-precadastro";
import { rateLimit } from "@/server/rate-limit";
import { sgpConfig, sgpErrorKind, sgpListarPlanos } from "@/server/sgp/client";
import { isPrecadastroEnabled } from "@/server/sgp/precadastro-deps";
import { getAdminClient } from "@/server/supabase/admin-client";

import { DENIED, staffFor, text, UNAVAILABLE, type ActionResult, type ActionState } from "../action-utils";
import { recordAuditSafely } from "../audit";
import { sendToSgpAndRecord } from "../sgp-send";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Botão "Enviar ao SGP" da ficha (primeiro envio ou nova tentativa depois de erro). */
export async function sendSubscriptionToSgpAction(_prev: ActionState, formData: FormData): Promise<ActionResult> {
  const ctx = await staffFor("sgp.link");
  if (!ctx) return DENIED;

  const subscriptionId = text(formData, "subscriptionId", 40);
  if (!UUID.test(subscriptionId)) return { ok: false, message: "Dados inválidos." };
  if (!isPrecadastroEnabled()) return { ok: false, message: "O envio automático ao SGP não está configurado." };
  if (!rateLimit(`sgp-send:${ctx.userId}`, 10, 10 * 60_000).allowed) {
    return { ok: false, message: "Muitos envios seguidos. Aguarde alguns minutos." };
  }

  const { data: sub, error } = await getAdminClient().from("subscriptions").select("customer_id").eq("id", subscriptionId).maybeSingle();
  if (error || !sub) return error ? UNAVAILABLE : { ok: false, message: "Assinatura não encontrada." };

  const result = await sendToSgpAndRecord(ctx, subscriptionId);
  revalidatePath(`/admin/clientes/${sub.customer_id as string}`);
  return { ok: result.status === "enviado", message: result.message };
}

/** Liga (ou desliga, com valor vazio) um plano do site a um plano do SGP. */
export async function linkPlanToSgpAction(_prev: ActionState, formData: FormData): Promise<ActionResult> {
  const ctx = await staffFor("plans.manage");
  if (!ctx) return DENIED;

  const planId = text(formData, "planId", 60);
  const rawSgp = text(formData, "sgpPlanId", 12);
  if (!/^plan-[a-z0-9-]{2,50}$/.test(planId) || (rawSgp && !/^\d{1,9}$/.test(rawSgp))) return { ok: false, message: "Dados inválidos." };
  if (!sgpConfig()) return { ok: false, message: "A integração com o SGP não está configurada." };

  const db = getAdminClient();
  try {
    const { data: plan, error } = await db.from("plans").select("id, name").eq("id", planId).maybeSingle();
    if (error) throw error;
    if (!plan) return { ok: false, message: "Plano não encontrado." };

    if (!rawSgp) {
      const { error: delError } = await db.from("sgp_plan_links").delete().eq("plan_id", planId);
      if (delError) throw delError;
      await recordAuditSafely(ctx, { action: "plan.sgp-link", targetType: "plan", targetId: planId, targetLabel: plan.name as string, details: { sgpPlanId: null } });
      revalidatePath(`/admin/planos/${planId}`);
      return { ok: true, message: "Ligação com o SGP removida." };
    }

    // Confere no SGP que o plano existe (e guarda o nome para mostrar)
    const sgpPlanId = Number(rawSgp);
    const sgpPlan = parseSgpPlans(await sgpListarPlanos()).find((p) => p.id === sgpPlanId);
    if (!sgpPlan) return { ok: false, message: "Esse plano não foi encontrado no SGP." };

    const { error: upError } = await db
      .from("sgp_plan_links")
      .upsert({ plan_id: planId, sgp_plan_id: sgpPlanId, sgp_plan_name: sgpPlan.name, updated_at: new Date().toISOString(), updated_by: ctx.userId });
    if (upError) throw upError;

    await recordAuditSafely(ctx, { action: "plan.sgp-link", targetType: "plan", targetId: planId, targetLabel: plan.name as string, details: { sgpPlanId } });
  } catch (error) {
    console.error(`[admin] plano-sgp: ${sgpErrorKind(error)}`);
    return UNAVAILABLE;
  }

  revalidatePath(`/admin/planos/${planId}`);
  return { ok: true, message: "Plano ligado ao SGP." };
}
