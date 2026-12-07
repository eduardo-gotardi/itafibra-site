import { hiringConfig } from "@/config/hiring";
import { contract } from "@/content/contract";
import type { CreateResult } from "@/server/service-requests/repository";
import { checkBirthDate, normalizeRg, onlyDigits } from "@/lib/validation/br";
import type { Plan } from "@/types/plan";

import { hiringFormSchema } from "./schema";
import type { NewServiceRequest } from "./types";

export type SubmitResult =
  | { ok: true; protocol: string }
  | {
      ok: false;
      code: "validation" | "plan-unavailable" | "not-accepted" | "rate-limited" | "unavailable";
      message: string;
      fieldErrors?: Record<string, string>;
    };

export type CreateServiceRequestDeps = {
  findPlan: (planId: string) => Promise<Plan | undefined>;
  createIfAbsent: (input: NewServiceRequest) => Promise<CreateResult>;
  encrypt: (plaintext: string) => string;
  generateProtocol: () => string;
  now: () => Date;
};

/**
 * Regra de negócio da contratação, independente de framework.
 * Nada vindo do cliente é confiável: tudo é revalidado aqui, o plano é
 * relido pelo id, preço e nome são copiados do servidor e o status inicial
 * é sempre PENDENTE (nenhum cliente é ativado automaticamente).
 */
export async function createServiceRequest(raw: unknown, deps: CreateServiceRequestDeps): Promise<SubmitResult> {
  const parsed = hiringFormSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "form";
      fieldErrors[key] ??= issue.message;
    }
    return {
      ok: false,
      code: "validation",
      message: "Alguns dados precisam ser corrigidos antes do envio.",
      fieldErrors,
    };
  }

  const data = parsed.data;

  // Campo-isca preenchido: responde como sucesso sem gravar nada.
  if (data.hpExtra) return { ok: true, protocol: deps.generateProtocol() };

  const plan = await deps.findPlan(data.planId);
  if (!plan || plan.status === "indisponivel") {
    return {
      ok: false,
      code: "plan-unavailable",
      message: "O plano selecionado não está mais disponível. Escolha outro plano.",
      fieldErrors: { planId: "Plano indisponível." },
    };
  }

  const birth = checkBirthDate(data.birthDate, hiringConfig.minAge, {
    year: deps.now().getFullYear(),
    month: deps.now().getMonth() + 1,
    day: deps.now().getDate(),
  });
  if (!birth.ok) {
    return {
      ok: false,
      code: "validation",
      message: "Confira a data de nascimento.",
      fieldErrors: { birthDate: "Data de nascimento inválida." },
    };
  }

  const nullable = (v: string) => (v.trim() ? v.trim() : null);

  const record: NewServiceRequest = {
    protocol: deps.generateProtocol(),
    status: "PENDENTE",
    submissionKey: data.submissionKey,
    applicant: {
      fullName: data.fullName.trim().replace(/\s+/g, " "),
      cpf: onlyDigits(data.cpf),
      rg: data.rg.trim() ? normalizeRg(data.rg) : null,
      birthDate: birth.iso,
      phone: onlyDigits(data.phone),
      email: data.email.trim().toLowerCase(),
    },
    address: {
      cep: onlyDigits(data.cep),
      state: data.state,
      city: data.city.trim(),
      district: data.district.trim(),
      street: data.street.trim(),
      number: data.number.trim().toUpperCase(),
      complement: nullable(data.complement),
      reference: nullable(data.reference),
    },
    plan: {
      id: plan.id,
      name: plan.name,
      speedMbps: plan.speedMbps,
      monthlyPriceCents: plan.monthlyPriceCents,
    },
    dueDay: Number(data.dueDay),
    wifi: {
      ssid: data.wifiSsid,
      passwordEncrypted: deps.encrypt(data.wifiPassword),
    },
    consent: {
      acceptedAt: deps.now().toISOString(),
      version: hiringConfig.consentVersion,
      contractVersion: contract.available ? contract.version : null,
    },
  };

  const result = await deps.createIfAbsent(record);
  if (result.status === "open-request-exists") {
    // Mensagem neutra: não confirma se um CPF já possui cadastro.
    return {
      ok: false,
      code: "unavailable",
      message:
        "Não foi possível registrar uma nova solicitação com estes dados agora. Se você já enviou um pedido, aguarde o contato da equipe ou fale conosco pelo WhatsApp.",
    };
  }
  return { ok: true, protocol: result.record.protocol };
}
