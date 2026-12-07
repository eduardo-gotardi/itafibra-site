import { z } from "zod";

import { hiringConfig } from "@/config/hiring";
import { checkPhone, isValidFullName, onlyDigits } from "@/lib/validation/br";
import type { LeadInput } from "./types";

const leadSchema = z.object({
  submissionKey: z.uuid(),
  fullName: z.string().refine(isValidFullName),
  phone: z.string().refine((v) => checkPhone(v).ok),
  planId: z.string().max(60).optional().default(""),
  hpExtra: z.string().optional(),
});

/**
 * Grava nome + telefone como "cadastro incompleto" assim que o visitante
 * conclui a etapa 1. Valida no servidor e guarda só o mínimo necessário.
 * Retorna apenas sucesso/falha — nunca ecoa dados.
 */
export async function saveIncompleteLead(
  raw: unknown,
  deps: { upsert: (input: LeadInput) => Promise<void> },
): Promise<{ ok: boolean }> {
  const parsed = leadSchema.safeParse(raw);
  if (!parsed.success) return { ok: false };
  const data = parsed.data;
  if (data.hpExtra) return { ok: true }; // bot: ignora em silêncio

  await deps.upsert({
    submissionKey: data.submissionKey,
    fullName: data.fullName.trim().replace(/\s+/g, " "),
    phone: onlyDigits(data.phone),
    planId: data.planId || null,
    noticeVersion: hiringConfig.consentVersion,
  });
  return { ok: true };
}
