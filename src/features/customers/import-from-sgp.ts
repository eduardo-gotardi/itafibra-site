/**
 * Importação de um cliente que já existe no SGP: cria (ou reaproveita) o
 * cadastro do cliente, a conta de acesso e uma assinatura já ligada ao
 * contrato do SGP. Mesmas regras de segurança da aprovação de pedidos:
 *  - nunca reaproveita uma conta de acesso que não foi criada pelo sistema
 *    (alguém de fora poderia já saber a senha);
 *  - cliente que já existe no site (mesmo CPF) continua com a própria conta;
 *  - se algo falhar no meio, o que foi criado agora é desfeito.
 * Sem acesso direto ao banco: tudo passa pelas dependências (testável).
 */

export type ImportInput = {
  contractId: number;
  /** CPF conferido no SGP pelo servidor (nunca o digitado no navegador) */
  cpf: string;
  fullName: string;
  rg: string | null;
  /** AAAA-MM-DD */
  birthDate: string;
  phone: string;
  email: string;
  plan: { id: string; name: string; speedMbps: number | null; monthlyPriceCents: number };
  dueDay: number;
  address: {
    cep: string;
    state: string;
    city: string;
    district: string;
    street: string;
    number: string;
    complement: string | null;
    reference: string | null;
  };
  /** null = Wi-Fi ainda não cadastrado */
  wifi: { ssid: string; passwordEncrypted: string } | null;
  linkedBy: string;
};

export type ImportCustomerRow = {
  user_id: string | null;
  full_name: string;
  cpf: string;
  rg: string | null;
  birth_date: string;
  phone: string;
  email: string;
  must_change_password: boolean;
};

export type ImportSubscriptionRow = {
  customer_id: string;
  status: "ATIVA";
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
  wifi_ssid: string | null;
  wifi_password_encrypted: string | null;
  sgp_contract_id: number;
  sgp_linked_at: string;
  sgp_linked_by: string;
};

export type ImportDeps = {
  findAuthUserByEmail: (email: string) => Promise<{ id: string; origin: "approval" | "staff" | null } | null>;
  createAuthUser: (input: { email: string; password: string; fullName: string }) => Promise<string>;
  setAuthUserPassword: (userId: string, password: string) => Promise<void>;
  deleteAuthUser: (userId: string) => Promise<void>;
  findCustomerByCpf: (cpf: string) => Promise<{ id: string; userId: string | null; email: string } | null>;
  findCustomerByUserId: (userId: string) => Promise<{ id: string; cpf: string } | null>;
  insertCustomer: (row: ImportCustomerRow) => Promise<string>;
  deleteCustomer: (customerId: string) => Promise<void>;
  linkCustomerUser: (customerId: string, userId: string) => Promise<void>;
  isContractLinked: (contractId: number) => Promise<boolean>;
  /** "duplicate" quando o contrato foi vinculado por outra pessoa no mesmo instante */
  insertSubscription: (row: ImportSubscriptionRow) => Promise<string | "duplicate">;
  generatePassword: () => string;
  now: () => Date;
};

export type ImportResult =
  | {
      ok: true;
      customerId: string;
      subscriptionId: string;
      /** Cliente já existia no site (mesmo CPF): ganhou só a assinatura nova */
      existingCustomer: boolean;
      /** E-mail de login do cliente */
      login: string;
      temporaryPassword: string | null;
    }
  | { ok: false; code: "conflict"; message: string };

const conflict = (message: string): ImportResult => ({ ok: false, code: "conflict", message });

export async function importCustomerFromSgp(input: ImportInput, deps: ImportDeps): Promise<ImportResult> {
  const email = input.email.trim().toLowerCase();

  // 1) Conferências antes de criar qualquer coisa
  if (await deps.isContractLinked(input.contractId)) {
    return conflict("Este contrato do SGP já está ligado a uma assinatura do site.");
  }

  const byCpf = await deps.findCustomerByCpf(input.cpf);
  // Cliente que já tem acesso: mantém a conta e o e-mail dele
  const loginEmail = byCpf?.userId ? byCpf.email : email;
  const existing = byCpf?.userId ? null : await deps.findAuthUserByEmail(loginEmail);

  if (!byCpf?.userId && existing) {
    const owner = await deps.findCustomerByUserId(existing.id);
    if (owner) return conflict("Este e-mail já é o login de outro cliente. Use outro e-mail.");
    if (existing.origin !== "approval") {
      return conflict(
        "Já existe uma conta de acesso com este e-mail que não foi criada pelo sistema. Use outro e-mail ou remova essa conta no Supabase.",
      );
    }
  }

  // 2) Conta de acesso (só quando o cliente ainda não tem)
  let userId = byCpf?.userId ?? null;
  let temporaryPassword: string | null = null;
  let createdUserId: string | null = null;
  let createdCustomerId: string | null = null;

  try {
    if (!userId) {
      temporaryPassword = deps.generatePassword();
      if (existing) {
        // Conta criada por uma aprovação/importação que parou no meio: senha nova
        userId = existing.id;
        await deps.setAuthUserPassword(userId, temporaryPassword);
      } else {
        userId = await deps.createAuthUser({ email: loginEmail, password: temporaryPassword, fullName: input.fullName });
        createdUserId = userId;
      }
    }

    // 3) Cadastro do cliente (um por CPF)
    let customerId: string;
    if (byCpf) {
      customerId = byCpf.id;
      if (!byCpf.userId) await deps.linkCustomerUser(byCpf.id, userId);
    } else {
      customerId = await deps.insertCustomer({
        user_id: userId,
        full_name: input.fullName,
        cpf: input.cpf,
        rg: input.rg,
        birth_date: input.birthDate,
        phone: input.phone,
        email: loginEmail,
        must_change_password: true,
      });
      createdCustomerId = customerId;
    }

    // 4) Assinatura já ligada ao contrato do SGP
    const subscriptionId = await deps.insertSubscription({
      customer_id: customerId,
      status: "ATIVA",
      plan_id: input.plan.id,
      plan_name: input.plan.name,
      plan_speed_mbps: input.plan.speedMbps,
      monthly_price_cents: input.plan.monthlyPriceCents,
      due_day: input.dueDay,
      ...input.address,
      wifi_ssid: input.wifi?.ssid ?? null,
      wifi_password_encrypted: input.wifi?.passwordEncrypted ?? null,
      sgp_contract_id: input.contractId,
      sgp_linked_at: deps.now().toISOString(),
      sgp_linked_by: input.linkedBy,
    });
    if (subscriptionId === "duplicate") {
      await undo(deps, createdCustomerId, createdUserId);
      return conflict("Este contrato do SGP acabou de ser ligado a outra assinatura. Recarregue a página.");
    }

    return { ok: true, customerId, subscriptionId, existingCustomer: Boolean(byCpf), login: loginEmail, temporaryPassword };
  } catch (error) {
    await undo(deps, createdCustomerId, createdUserId);
    throw error;
  }
}

/** Desfaz só o que foi criado nesta importação. */
async function undo(deps: ImportDeps, customerId: string | null, userId: string | null) {
  if (customerId) await deps.deleteCustomer(customerId).catch(() => undefined);
  if (userId) await deps.deleteAuthUser(userId).catch(() => undefined);
}
