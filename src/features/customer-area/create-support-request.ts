import { fieldErrorsOf, supportRequestSchema, type SupportCategory } from "./schemas";

export type NewSupportRequestRow = {
  protocol: string;
  customer_id: string;
  subscription_id: string | null;
  category: SupportCategory;
  subject: string;
  description: string;
};

export type CreateSupportResult =
  | { ok: true; protocol: string }
  | { ok: false; code: "validation" | "not-found" | "unavailable"; message: string; fieldErrors?: Record<string, string> };

export type CreateSupportDeps = {
  /** Cliente autenticado: vem da sessão no servidor, nunca do formulário */
  customerId: string;
  /** Confere se a instalação pertence ao cliente */
  ownsSubscription: (subscriptionId: string) => Promise<boolean>;
  /** Grava; devolve "duplicate-protocol" se o protocolo colidir */
  insert: (row: NewSupportRequestRow) => Promise<"ok" | "duplicate-protocol">;
  generateProtocol: () => string;
};

/** Regra de abertura de solicitação de suporte, independente de framework. */
export async function createSupportRequest(raw: unknown, deps: CreateSupportDeps): Promise<CreateSupportResult> {
  const parsed = supportRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      code: "validation",
      message: "Confira os campos destacados.",
      fieldErrors: fieldErrorsOf(parsed.error),
    };
  }

  const data = parsed.data;
  const subscriptionId = data.subscriptionId ? data.subscriptionId : null;

  if (subscriptionId && !(await deps.ownsSubscription(subscriptionId))) {
    // Mesma resposta para "não existe" e "é de outro cliente".
    return {
      ok: false,
      code: "not-found",
      message: "Instalação não encontrada.",
      fieldErrors: { subscriptionId: "Instalação não encontrada." },
    };
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const protocol = deps.generateProtocol();
    const result = await deps.insert({
      protocol,
      customer_id: deps.customerId,
      subscription_id: subscriptionId,
      category: data.category,
      subject: data.subject,
      description: data.description,
    });
    if (result === "ok") return { ok: true, protocol };
  }

  return { ok: false, code: "unavailable", message: "Não foi possível registrar agora. Tente novamente." };
}
