"use server";

import { headers } from "next/headers";

import { getPlans } from "@/lib/plans";
import { encryptSecret, MissingEncryptionKeyError } from "@/server/crypto/secret-box";
import { rateLimit } from "@/server/rate-limit";
import { saveIncompleteLead } from "@/features/leads/save-incomplete-lead";
import { getLeadRepository, getServiceRequestRepository, StorageNotConfiguredError } from "@/server/service-requests";

import { createServiceRequest, type SubmitResult } from "./create-service-request";
import { generateProtocol } from "./protocol";

const UNAVAILABLE: SubmitResult = {
  ok: false,
  code: "unavailable",
  message: "Não foi possível enviar sua solicitação agora. Tente novamente em instantes ou fale conosco pelo WhatsApp.",
};

async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/** Etapa 1 concluída: guarda nome + telefone como cadastro incompleto. */
export async function saveIncompleteLeadAction(raw: unknown): Promise<{ ok: boolean }> {
  if (!rateLimit(`lead:${await clientIp()}`, 30, 10 * 60_000).allowed) return { ok: false };
  try {
    const repository = getLeadRepository();
    return await saveIncompleteLead(raw, { upsert: (input) => repository.upsertIncomplete(input) });
  } catch (error) {
    console.error(`[contratacao] falha ao salvar cadastro incompleto: ${(error as Error).name}`);
    return { ok: false };
  }
}

export async function submitHiringRequest(raw: unknown): Promise<SubmitResult> {
  const ip = await clientIp();

  // Localmente (sem proxy) todos os visitantes compartilham a chave "unknown".
  if (!rateLimit(`hiring:${ip}`, 10, 10 * 60_000).allowed) {
    return {
      ok: false,
      code: "rate-limited",
      message: "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.",
    };
  }

  try {
    const repository = getServiceRequestRepository();
    const result = await createServiceRequest(raw, {
      findPlan: async (planId) => (await getPlans({ includeUnavailable: true })).find((p) => p.id === planId),
      createIfAbsent: (input) => repository.createIfAbsent(input),
      encrypt: (plaintext) => encryptSecret(plaintext),
      generateProtocol: () => generateProtocol(),
      now: () => new Date(),
    });

    // Concluído: o cadastro incompleto da mesma sessão vira "convertido" (melhor esforço).
    if (result.ok && raw && typeof raw === "object" && "submissionKey" in raw) {
      await getLeadRepository()
        .markConverted(String(raw.submissionKey), result.protocol)
        .catch(() => console.error("[contratacao] falha ao atualizar cadastro incompleto"));
    }
    return result;
  } catch (error) {
    // Registra apenas o tipo do erro — nunca os dados enviados.
    const kind =
      error instanceof StorageNotConfiguredError || error instanceof MissingEncryptionKeyError
        ? error.name
        : "UnexpectedError";
    console.error(`[contratacao] falha ao registrar solicitação: ${kind}`);
    return UNAVAILABLE;
  }
}
