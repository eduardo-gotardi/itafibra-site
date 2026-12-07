import "server-only";

import { getAdminClient } from "@/server/supabase/admin-client";

import type { StaffContext } from "./session";

export type AuditTarget = "service_request" | "lead" | "customer" | "subscription" | "plan" | "staff" | "support_request";

export type AuditEntry = {
  action: string;
  targetType: AuditTarget;
  targetId?: string | null;
  /** Rótulo sem dados pessoais: protocolo, nome do plano… */
  targetLabel?: string | null;
  /** Só nomes de campos e valores não pessoais (status, perfil). */
  details?: Record<string, unknown>;
};

/** Grava no registro de atividades. Lança erro se não conseguir gravar. */
export async function recordAudit(ctx: StaffContext, entry: AuditEntry): Promise<void> {
  const { error } = await getAdminClient()
    .from("staff_audit_log")
    .insert({
      actor_user_id: ctx.userId,
      actor_name: ctx.staff.fullName,
      action: entry.action,
      target_type: entry.targetType,
      target_id: entry.targetId ?? null,
      target_label: entry.targetLabel ?? null,
      details: entry.details ?? {},
    });
  if (error) throw new Error(`staff_audit_log: ${error.code ?? "unknown"}`);
}

/** Para ações já concluídas: falha no registro não desfaz a ação, só é anotada. */
export async function recordAuditSafely(ctx: StaffContext, entry: AuditEntry): Promise<void> {
  try {
    await recordAudit(ctx, entry);
  } catch (error) {
    console.error(`[admin] falha ao registrar atividade ${entry.action}: ${(error as Error).name}`);
  }
}

export const auditActionLabels: Record<string, string> = {
  "request.decision": "Mudou o status do pedido",
  "request.approve": "Aprovou o pedido",
  "lead.status": "Atualizou cadastro incompleto",
  "customer.update": "Corrigiu dados do cliente",
  "customer.reset-access": "Gerou nova senha provisória do cliente",
  "subscription.status": "Mudou o status da assinatura",
  "wifi.reveal": "Viu a senha do Wi-Fi",
  "support.update": "Atendeu chamado de suporte",
  "subscription.sgp-link": "Vinculou contrato do SGP",
  "customer.import-sgp": "Importou cliente do SGP",
  "subscription.sgp-unlink": "Desvinculou contrato do SGP",
  "subscription.sgp-send": "Enviou cadastro ao SGP",
  "plan.sgp-link": "Ligou plano ao SGP",
  "plan.create": "Criou plano",
  "plan.update": "Editou plano",
  "staff.create": "Cadastrou funcionário",
  "staff.update": "Alterou funcionário",
  "staff.reset-password": "Gerou nova senha de funcionário",
};
