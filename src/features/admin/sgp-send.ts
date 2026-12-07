import "server-only";

import { sendSubscriptionToSgp, type SendToSgpResult } from "@/features/customers/send-to-sgp";
import { supabaseSendToSgpDeps } from "@/server/sgp/precadastro-deps";

import { recordAuditSafely } from "./audit";
import type { StaffContext } from "./session";

/**
 * Envio ao SGP com registro na auditoria. Usado logo depois da aprovação e
 * pelo botão "Enviar ao SGP". Nunca lança: a aprovação (e a senha provisória
 * que ela gera) não pode se perder por causa do SGP.
 */
export async function sendToSgpAndRecord(ctx: StaffContext, subscriptionId: string): Promise<SendToSgpResult> {
  let result: SendToSgpResult;
  try {
    result = await sendSubscriptionToSgp(subscriptionId, supabaseSendToSgpDeps({ actorId: ctx.userId }));
  } catch (error) {
    console.error(`[admin] sgp-enviar: ${(error as Error)?.name ?? "Error"}`);
    return { status: "erro", message: "Não foi possível enviar ao SGP agora. Use “Enviar ao SGP” na ficha do cliente.", already: false };
  }
  if ("already" in result && !result.already) {
    await recordAuditSafely(ctx, {
      action: "subscription.sgp-send",
      targetType: "subscription",
      targetId: subscriptionId,
      details: { result: result.status, contractId: result.status === "enviado" ? result.contractId : null },
    });
  }
  return result;
}
