"use server";

import { revalidatePath } from "next/cache";

import type { SupportStatus } from "@/features/customer-area/data";
import { getAdminClient } from "@/server/supabase/admin-client";

import { DENIED, logAdminError, staffFor, text, UNAVAILABLE, type ActionResult, type ActionState } from "../action-utils";
import { recordAuditSafely } from "../audit";
import { supportUpdateSchema } from "../schemas";
import { CLOSED_SUPPORT_STATUSES, planSupportUpdate } from "../support-rules";

/**
 * Atendimento do chamado: muda a situação e/ou grava a resposta curta que o
 * cliente vê. Quem salva passa a constar como responsável pelo chamado.
 * O texto da resposta nunca vai para o registro de atividades nem para logs.
 */
export async function updateSupportAction(_prev: ActionState, formData: FormData): Promise<ActionResult> {
  const ctx = await staffFor("support.manage");
  if (!ctx) return DENIED;

  const raw = {
    id: text(formData, "id", 40),
    updatedAt: text(formData, "updatedAt", 40),
    status: text(formData, "status", 30),
    reply: text(formData, "reply", 1300),
  };
  const values = { status: raw.status, reply: raw.reply };
  const parsed = supportUpdateSchema.safeParse(raw);
  if (!parsed.success) {
    const replyIssue = parsed.error.issues.find((i) => i.path[0] === "reply");
    return replyIssue
      ? { ok: false, message: "Confira a resposta.", fieldErrors: { reply: replyIssue.message }, values }
      : { ok: false, message: "Ação inválida. Recarregue a página.", values };
  }
  const input = parsed.data;

  let protocol: string;
  let customerId: string;
  let message: string;
  try {
    const db = getAdminClient();
    const { data: current, error } = await db
      .from("support_requests")
      .select("id, protocol, customer_id, status, staff_reply")
      .eq("id", input.id)
      .maybeSingle();
    if (error) throw error;
    if (!current) return { ok: false, message: "Chamado não encontrado." };
    protocol = current.protocol;
    customerId = current.customer_id;

    const from = current.status as SupportStatus;
    const plan = planSupportUpdate({ status: from, reply: current.staff_reply }, { status: input.status, reply: input.reply });
    if (!plan.ok) {
      return {
        ok: false,
        message: plan.message,
        fieldErrors: plan.message.startsWith("A resposta") ? { reply: plan.message } : undefined,
        values,
      };
    }

    const now = new Date().toISOString();
    const update: Record<string, unknown> = { handled_by: ctx.userId, handled_at: now };
    if (plan.statusChanged) {
      update.status = plan.next.status;
      update.closed_at = CLOSED_SUPPORT_STATUSES.includes(plan.next.status) ? now : null;
    }
    if (plan.replyChanged) {
      update.staff_reply = plan.next.reply;
      update.staff_reply_at = plan.next.reply ? now : null;
    }

    // Só grava se ninguém mexeu no chamado desde que a tela foi aberta
    const { data: updated, error: updateError } = await db
      .from("support_requests")
      .update(update)
      .eq("id", input.id)
      .eq("updated_at", input.updatedAt)
      .select("id");
    if (updateError) throw updateError;
    if (!updated?.length) {
      return { ok: false, message: "O chamado foi alterado por outra pessoa. Recarregue a página para ver a versão atual.", values };
    }

    await recordAuditSafely(ctx, {
      action: "support.update",
      targetType: "support_request",
      targetId: input.id,
      targetLabel: protocol,
      details: {
        customerId,
        ...(plan.statusChanged ? { from, to: plan.next.status } : {}),
        ...(plan.replyChanged ? { reply: plan.next.reply ? "set" : "removed" } : {}),
      },
    });

    message =
      plan.statusChanged && plan.replyChanged
        ? "Situação e resposta salvas. O cliente já vê a resposta."
        : plan.statusChanged
          ? "Situação do chamado atualizada."
          : plan.next.reply
            ? "Resposta salva. O cliente já vê na Área do cliente."
            : "Resposta removida.";
  } catch (error) {
    logAdminError("suporte-atualizar", error);
    return { ...UNAVAILABLE, values } as ActionResult;
  }

  revalidatePath(`/admin/suporte/${protocol}`);
  revalidatePath(`/admin/clientes/${customerId}`);
  revalidatePath("/admin", "layout");
  return { ok: true, message };
}
