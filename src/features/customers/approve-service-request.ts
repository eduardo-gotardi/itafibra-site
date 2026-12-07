import type { ServiceRequest } from "@/features/hiring/types";

/**
 * Aprovação de uma solicitação de contratação: cria (ou reaproveita) a conta
 * de acesso, o cadastro do cliente e a assinatura, e marca o pedido como
 * APROVADA. Reexecutável: cada passo verifica se já foi feito.
 *
 * Usada pelo painel da equipe (Contratações → Aprovar) e pelo script
 * scripts/approve-request.ts, com as mesmas dependências do Supabase.
 */

export type CustomerRow = {
  user_id: string;
  service_request_id: string;
  full_name: string;
  cpf: string;
  rg: string | null;
  birth_date: string;
  phone: string;
  email: string;
  must_change_password: boolean;
};

export type SubscriptionRow = {
  customer_id: string;
  service_request_id: string;
  plan_id: string;
  plan_name: string;
  plan_speed_mbps: number | null;
  monthly_price_cents: number;
  due_day: number;
  cep: string;
  state: string;
  city: string;
  district: string;
  street: string;
  number: string;
  complement: string | null;
  reference: string | null;
  wifi_ssid: string;
  wifi_password_encrypted: string;
};

export type ApprovalDeps = {
  findRequestByProtocol: (protocol: string) => Promise<ServiceRequest | null>;
  /** origin "approval" = conta criada por uma aprovação (marca em app_metadata) */
  findAuthUserByEmail: (email: string) => Promise<{ id: string; origin: "approval" | "staff" | null } | null>;
  /** Cria a conta já marcada com origin "approval" */
  createAuthUser: (input: { email: string; password: string; fullName: string }) => Promise<string>;
  setAuthUserPassword: (userId: string, password: string) => Promise<void>;
  findCustomerByCpf: (cpf: string) => Promise<{ id: string; userId: string | null } | null>;
  findCustomerByUserId: (userId: string) => Promise<{ id: string; cpf: string } | null>;
  insertCustomer: (row: CustomerRow) => Promise<string>;
  /** Liga um cliente sem conta à conta recém-criada e exige a troca da senha provisória. */
  linkCustomerUser: (customerId: string, userId: string) => Promise<void>;
  findSubscriptionByRequest: (requestId: string) => Promise<string | null>;
  insertSubscription: (row: SubscriptionRow) => Promise<string>;
  markRequestApproved: (requestId: string) => Promise<void>;
  generatePassword: () => string;
};

export type ApprovalResult =
  | {
      ok: true;
      customerId: string;
      subscriptionId: string;
      userId: string;
      /** true quando a conta de acesso foi criada agora */
      accountCreated: boolean;
      /** Senha provisória emitida agora (null quando o cliente já tinha acesso) */
      temporaryPassword: string | null;
    }
  | { ok: false; code: "not-found" | "not-approvable" | "missing-email" | "conflict"; message: string };

const CLOSED = new Set<ServiceRequest["status"]>(["REJEITADA", "CANCELADA"]);

export async function approveServiceRequest(protocol: string, deps: ApprovalDeps): Promise<ApprovalResult> {
  const request = await deps.findRequestByProtocol(protocol);
  if (!request) return { ok: false, code: "not-found", message: "Solicitação não encontrada." };
  if (CLOSED.has(request.status)) {
    return { ok: false, code: "not-approvable", message: `Solicitação com status ${request.status} não pode ser aprovada.` };
  }

  const email = request.applicant.email.trim().toLowerCase();
  if (!email) return { ok: false, code: "missing-email", message: "A solicitação não tem e-mail para o login." };

  // 1) Conferências antes de criar qualquer coisa (evita conta órfã)
  const existing = await deps.findAuthUserByEmail(email);
  const byCpf = await deps.findCustomerByCpf(request.applicant.cpf);
  const byUser = existing ? await deps.findCustomerByUserId(existing.id) : null;

  if (byUser && byUser.cpf !== request.applicant.cpf) {
    return { ok: false, code: "conflict", message: "Este e-mail já está vinculado a outro cliente." };
  }
  // Uma conta solta com este e-mail pode ter sido criada por outra pessoa, que
  // já sabe a senha: vinculá-la entregaria os dados do cliente. Só aceitamos
  // contas criadas por uma aprovação (ex.: aprovação anterior interrompida).
  if (existing && !byUser && existing.origin !== "approval") {
    return {
      ok: false,
      code: "conflict",
      message:
        "Já existe uma conta de acesso com este e-mail que não foi criada pela aprovação. Confira com o cliente e remova essa conta no Supabase antes de aprovar.",
    };
  }
  if (byCpf?.userId && byCpf.userId !== existing?.id) {
    return { ok: false, code: "conflict", message: "Este CPF já está vinculado a outra conta de acesso." };
  }

  // 2) Conta de acesso
  let userId = existing?.id ?? null;
  let temporaryPassword: string | null = null;
  const accountCreated = !userId;
  if (!userId) {
    temporaryPassword = deps.generatePassword();
    userId = await deps.createAuthUser({ email, password: temporaryPassword, fullName: request.applicant.fullName });
  } else if (!byUser) {
    // Conta criada por uma aprovação que parou no meio: a senha provisória
    // daquela vez nunca foi entregue, então geramos outra.
    temporaryPassword = deps.generatePassword();
    await deps.setAuthUserPassword(userId, temporaryPassword);
  }
  // Cliente que já tinha acesso (segundo contrato) mantém a própria senha.

  // 3) Cadastro do cliente (um por CPF; uma conta por cliente)
  let customerId: string;
  if (byCpf) {
    // Cliente sem conta (ex.: conta removida): liga à conta recém-criada,
    // que exige trocar a senha provisória.
    if (!byCpf.userId) await deps.linkCustomerUser(byCpf.id, userId);
    customerId = byCpf.id;
  } else {
    customerId = await deps.insertCustomer({
      user_id: userId,
      service_request_id: request.id,
      full_name: request.applicant.fullName,
      cpf: request.applicant.cpf,
      rg: request.applicant.rg,
      birth_date: request.applicant.birthDate,
      phone: request.applicant.phone,
      email,
      must_change_password: temporaryPassword !== null,
    });
  }

  // 4) Assinatura (uma por solicitação)
  const subscriptionId =
    (await deps.findSubscriptionByRequest(request.id)) ??
    (await deps.insertSubscription({
      customer_id: customerId,
      service_request_id: request.id,
      plan_id: request.plan.id,
      plan_name: request.plan.name,
      plan_speed_mbps: request.plan.speedMbps,
      monthly_price_cents: request.plan.monthlyPriceCents,
      due_day: request.dueDay,
      cep: request.address.cep,
      state: request.address.state,
      city: request.address.city,
      district: request.address.district,
      street: request.address.street,
      number: request.address.number,
      complement: request.address.complement,
      reference: request.address.reference,
      wifi_ssid: request.wifi.ssid,
      wifi_password_encrypted: request.wifi.passwordEncrypted,
    }));

  // 5) Pedido aprovado
  if (request.status !== "APROVADA") await deps.markRequestApproved(request.id);

  return { ok: true, customerId, subscriptionId, userId, accountCreated, temporaryPassword };
}
