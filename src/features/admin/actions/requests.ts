"use server";

import { revalidatePath } from "next/cache";

import { approveServiceRequest } from "@/features/customers/approve-service-request";
import { fieldErrorsOf } from "@/features/customer-area/schemas";
import type { ServiceRequestStatus } from "@/features/hiring/types";
import type { LeadStatus } from "@/features/leads/types";
import { supabaseApprovalDeps } from "@/server/customers/approval-deps";
import { rateLimit } from "@/server/rate-limit";
import { isPrecadastroEnabled } from "@/server/sgp/precadastro-deps";
import { getAdminClient } from "@/server/supabase/admin-client";

import { DENIED, logAdminError, staffFor, text, UNAVAILABLE, type ActionResult, type ActionState } from "../action-utils";
import { recordAuditSafely } from "../audit";
import { sendToSgpAndRecord } from "../sgp-send";
import { allowedRequestDecisions, canApproveRequest, canSetLeadStatus, requestStatusLabels } from "../rules";
import { leadStatusSchema, requestDecisionSchema } from "../schemas";

const REQUESTS_PATH = "/admin/contratacoes";

/** Em análise, pedir correção, recusar ou cancelar um pedido. */
export async function decideRequestAction(_prev: ActionState, formData: FormData): Promise<ActionResult> {
  const ctx = await staffFor("requests.manage");
  if (!ctx) return DENIED;

  const parsed = requestDecisionSchema.safeParse({
    protocol: text(formData, "protocol", 30),
    decision: text(formData, "decision", 30),
    note: text(formData, "note", 600),
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: "Confira os campos destacados.",
      fieldErrors: fieldErrorsOf(parsed.error),
      values: { note: text(formData, "note", 600), decision: text(formData, "decision", 30) },
    };
  }
  const { protocol, decision, note } = parsed.data;

  try {
    const db = getAdminClient();
    const { data: current, error } = await db
      .from("service_requests")
      .select("id, status")
      .eq("protocol", protocol)
      .maybeSingle();
    if (error) throw error;
    if (!current) return { ok: false, message: "Pedido não encontrado." };

    const from = current.status as ServiceRequestStatus;
    if (!allowedRequestDecisions(from).includes(decision)) {
      return { ok: false, message: `Um pedido "${requestStatusLabels[from]}" não pode passar para "${requestStatusLabels[decision]}".` };
    }

    // Condição no status atual: se outra pessoa mudou antes, nada é sobrescrito.
    const { data: updated, error: updateError } = await db
      .from("service_requests")
      .update({ status: decision, status_note: note || null, reviewed_by: ctx.userId, reviewed_at: new Date().toISOString() })
      .eq("id", current.id)
      .eq("status", from)
      .select("id");
    if (updateError) throw updateError;
    if (!updated?.length) return { ok: false, message: "O pedido foi alterado por outra pessoa. Recarregue a página." };

    await recordAuditSafely(ctx, {
      action: "request.decision",
      targetType: "service_request",
      targetId: current.id,
      targetLabel: protocol,
      details: { from, to: decision, withNote: Boolean(note) },
    });
  } catch (error) {
    logAdminError("pedido-decisao", error);
    return UNAVAILABLE;
  }

  revalidatePath("/admin", "layout");
  return { ok: true, message: `Pedido marcado como "${requestStatusLabels[decision]}".` };
}

/** Aprova: cria (ou reaproveita) o acesso do cliente, o cadastro e a assinatura. */
export async function approveRequestAction(_prev: ActionState, formData: FormData): Promise<ActionResult> {
  const ctx = await staffFor("requests.approve");
  if (!ctx) return DENIED;

  const protocol = text(formData, "protocol", 30).trim().toUpperCase();
  if (!/^ITF-\d{8}-[A-Z0-9]{6}$/.test(protocol)) return { ok: false, message: "Protocolo inválido." };
  if (!rateLimit(`approve:${ctx.userId}`, 30, 10 * 60_000).allowed) {
    return { ok: false, message: "Muitas aprovações seguidas. Aguarde alguns minutos." };
  }

  try {
    const db = getAdminClient();
    const { data: current, error } = await db
      .from("service_requests")
      .select("id, status")
      .eq("protocol", protocol)
      .maybeSingle();
    if (error) throw error;
    if (!current) return { ok: false, message: "Pedido não encontrado." };
    if (!canApproveRequest(current.status as ServiceRequestStatus)) {
      return { ok: false, message: `Pedido "${requestStatusLabels[current.status as ServiceRequestStatus]}" não pode ser aprovado.` };
    }

    const result = await approveServiceRequest(protocol, supabaseApprovalDeps(db, { reviewerId: ctx.userId }));
    if (!result.ok) return { ok: false, message: result.message };

    await recordAuditSafely(ctx, {
      action: "request.approve",
      targetType: "service_request",
      targetId: current.id,
      targetLabel: protocol,
      details: { customerId: result.customerId, accountCreated: result.accountCreated, temporaryPasswordIssued: Boolean(result.temporaryPassword) },
    });

    // Envio ao SGP DEPOIS da aprovação: se o SGP falhar, a aprovação e a senha
    // provisória continuam valendo e a equipe reenvia pela ficha do cliente.
    let notice: { tone: "success" | "warning"; text: string } | undefined;
    if (isPrecadastroEnabled()) {
      const sgp = await sendToSgpAndRecord(ctx, result.subscriptionId);
      notice =
        sgp.status === "enviado"
          ? { tone: "success", text: `SGP: ${sgp.message}` }
          : { tone: "warning", text: `SGP: ${sgp.message}${sgp.status === "erro" ? " Use “Enviar ao SGP” na ficha do cliente." : ""}` };
    }

    revalidatePath("/admin", "layout");
    return result.temporaryPassword
      ? {
          ok: true,
          message: "Pedido aprovado. A Área do cliente foi liberada.",
          temporaryPassword: result.temporaryPassword,
          customerId: result.customerId,
          notice,
        }
      : {
          ok: true,
          message: "Pedido aprovado. A conta de acesso deste cliente já existia, então a senha não foi alterada.",
          customerId: result.customerId,
          notice,
        };
  } catch (error) {
    logAdminError("pedido-aprovar", error);
    return { ok: false, message: "Não foi possível aprovar agora. Tente de novo: nada fica duplicado." };
  }
}

/** Cadastro incompleto: marcar como contatado, descartado ou voltar a "não concluído". */
export async function setLeadStatusAction(_prev: ActionState, formData: FormData): Promise<ActionResult> {
  const ctx = await staffFor("requests.manage");
  if (!ctx) return DENIED;

  const parsed = leadStatusSchema.safeParse({ leadId: text(formData, "leadId", 40), status: text(formData, "status", 20) });
  if (!parsed.success) return { ok: false, message: "Ação inválida." };
  const { leadId, status } = parsed.data;

  try {
    const db = getAdminClient();
    const { data: lead, error } = await db.from("leads").select("id, status").eq("id", leadId).maybeSingle();
    if (error) throw error;
    if (!lead) return { ok: false, message: "Cadastro não encontrado." };
    const from = lead.status as LeadStatus;
    if (!canSetLeadStatus(from, status)) return { ok: false, message: "Este cadastro não pode mudar para esse status." };

    const { data: updated, error: updateError } = await db
      .from("leads")
      .update({ status })
      .eq("id", leadId)
      .eq("status", from)
      .select("id");
    if (updateError) throw updateError;
    if (!updated?.length) return { ok: false, message: "O cadastro foi alterado por outra pessoa. Recarregue a página." };

    await recordAuditSafely(ctx, { action: "lead.status", targetType: "lead", targetId: leadId, details: { from, to: status } });
  } catch (error) {
    logAdminError("lead-status", error);
    return UNAVAILABLE;
  }

  revalidatePath(REQUESTS_PATH);
  revalidatePath("/admin");
  return { ok: true, message: "Cadastro atualizado." };
}
