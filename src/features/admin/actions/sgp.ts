"use server";

import { revalidatePath } from "next/cache";

import { checkSgpLink, parseContracts } from "@/features/payments/sgp";
import { rateLimit } from "@/server/rate-limit";
import { sgpConfig, sgpConsultarCliente, sgpErrorKind } from "@/server/sgp/client";
import { getAdminClient } from "@/server/supabase/admin-client";

import { DENIED, staffFor, text, UNAVAILABLE, type ActionResult, type ActionState } from "../action-utils";
import { recordAuditSafely } from "../audit";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function logSgp(where: string, error: unknown) {
  console.error(`[admin] ${where}: ${sgpErrorKind(error)}`);
}

async function loadSubscription(subscriptionId: string) {
  const db = getAdminClient();
  const { data, error } = await db
    .from("subscriptions")
    .select("id, customer_id, sgp_contract_id, customers(cpf)")
    .eq("id", subscriptionId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const customer = (Array.isArray(data.customers) ? data.customers[0] : data.customers) as { cpf?: string } | null;
  return {
    id: data.id as string,
    customerId: data.customer_id as string,
    contractId: (data.sgp_contract_id as number | null) ?? null,
    cpf: customer?.cpf ?? "",
  };
}

/**
 * Liga a assinatura a um contrato do SGP. O contrato precisa aparecer no
 * SGP com o MESMO CPF do cliente (consultado de novo aqui, no servidor).
 */
export async function linkSgpContractAction(_prev: ActionState, formData: FormData): Promise<ActionResult> {
  const ctx = await staffFor("sgp.link");
  if (!ctx) return DENIED;

  const subscriptionId = text(formData, "subscriptionId", 40);
  const contractId = Number(text(formData, "contractId", 12));
  if (!UUID.test(subscriptionId) || !Number.isSafeInteger(contractId) || contractId <= 0) {
    return { ok: false, message: "Dados inválidos." };
  }
  if (!rateLimit(`sgp-link:${ctx.userId}`, 20, 10 * 60_000).allowed) {
    return { ok: false, message: "Muitas tentativas seguidas. Aguarde alguns minutos." };
  }
  if (!sgpConfig()) return { ok: false, message: "A integração com o SGP não está configurada." };

  let customerId: string;
  try {
    const sub = await loadSubscription(subscriptionId);
    if (!sub) return { ok: false, message: "Assinatura não encontrada." };
    customerId = sub.customerId;

    const contracts = parseContracts(await sgpConsultarCliente(sub.cpf), sub.cpf);
    const check = checkSgpLink({ currentContractId: sub.contractId, requestedContractId: contractId, contractsOfCustomer: contracts });
    if (!check.ok) return check;

    const { data: updated, error } = await getAdminClient()
      .from("subscriptions")
      .update({ sgp_contract_id: contractId, sgp_linked_at: new Date().toISOString(), sgp_linked_by: ctx.userId })
      .eq("id", subscriptionId)
      .is("sgp_contract_id", null)
      .select("id");
    if (error) {
      if (error.code === "23505") return { ok: false, message: "Este contrato do SGP já está ligado a outra assinatura." };
      throw error;
    }
    if (!updated?.length) return { ok: false, message: "A assinatura foi alterada por outra pessoa. Recarregue a página." };

    await recordAuditSafely(ctx, {
      action: "subscription.sgp-link",
      targetType: "subscription",
      targetId: subscriptionId,
      details: { customerId, contractId },
    });
  } catch (error) {
    logSgp("sgp-vincular", error);
    return UNAVAILABLE;
  }

  revalidatePath(`/admin/clientes/${customerId}`);
  return { ok: true, message: "Contrato vinculado. O cliente já vê as mensalidades na Área do cliente." };
}

/** Desfaz o vínculo (ex.: contrato errado). O cliente deixa de ver as mensalidades. */
export async function unlinkSgpContractAction(_prev: ActionState, formData: FormData): Promise<ActionResult> {
  const ctx = await staffFor("sgp.link");
  if (!ctx) return DENIED;

  const subscriptionId = text(formData, "subscriptionId", 40);
  if (!UUID.test(subscriptionId)) return { ok: false, message: "Dados inválidos." };

  let customerId: string;
  try {
    const sub = await loadSubscription(subscriptionId);
    if (!sub) return { ok: false, message: "Assinatura não encontrada." };
    customerId = sub.customerId;
    if (sub.contractId === null) return { ok: false, message: "Esta assinatura não está ligada a nenhum contrato." };

    const { data: updated, error } = await getAdminClient()
      .from("subscriptions")
      .update({ sgp_contract_id: null, sgp_linked_at: null, sgp_linked_by: null })
      .eq("id", subscriptionId)
      .eq("sgp_contract_id", sub.contractId)
      .select("id");
    if (error) throw error;
    if (!updated?.length) return { ok: false, message: "A assinatura foi alterada por outra pessoa. Recarregue a página." };

    await recordAuditSafely(ctx, {
      action: "subscription.sgp-unlink",
      targetType: "subscription",
      targetId: subscriptionId,
      details: { customerId, contractId: sub.contractId },
    });
  } catch (error) {
    logSgp("sgp-desvincular", error);
    return UNAVAILABLE;
  }

  revalidatePath(`/admin/clientes/${customerId}`);
  return { ok: true, message: "Vínculo removido." };
}
