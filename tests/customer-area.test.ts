import assert from "node:assert/strict";
import { test } from "node:test";

import { createSupportRequest, type NewSupportRequestRow } from "@/features/customer-area/create-support-request";
import { newPasswordSchema, safeNextPath } from "@/features/customer-area/schemas";
import {
  approveServiceRequest,
  type ApprovalDeps,
  type CustomerRow,
  type SubscriptionRow,
} from "@/features/customers/approve-service-request";
import type { ServiceRequest } from "@/features/hiring/types";

/* ----------------------------- Redirecionamento ----------------------------- */

test("safeNextPath só aceita caminhos da área do cliente", () => {
  assert.equal(safeNextPath("/area-do-cliente/suporte"), "/area-do-cliente/suporte");
  assert.equal(safeNextPath("/area-do-cliente"), "/area-do-cliente");
  for (const bad of [
    "https://evil.example",
    "//evil.example",
    "/admin",
    "/area-do-cliente-falsa",
    "/area-do-cliente/entrar",
    "/area-do-cliente/\\evil",
    undefined,
    42,
  ]) {
    assert.equal(safeNextPath(bad), "/area-do-cliente", String(bad));
  }
});

/* --------------------------------- Senha --------------------------------- */

test("nova senha: tamanho, letras e números, confirmação e diferente da atual", () => {
  const ok = newPasswordSchema.safeParse({ currentPassword: "", password: "SenhaNova2026", confirm: "SenhaNova2026" });
  assert.equal(ok.success, true);

  const short = newPasswordSchema.safeParse({ currentPassword: "", password: "abc123", confirm: "abc123" });
  assert.equal(short.success, false);

  const noDigit = newPasswordSchema.safeParse({ currentPassword: "", password: "somenteletras", confirm: "somenteletras" });
  assert.equal(noDigit.success, false);

  const mismatch = newPasswordSchema.safeParse({ currentPassword: "", password: "SenhaNova2026", confirm: "SenhaNova2027" });
  assert.equal(mismatch.success, false);

  const same = newPasswordSchema.safeParse({
    currentPassword: "SenhaNova2026",
    password: "SenhaNova2026",
    confirm: "SenhaNova2026",
  });
  assert.equal(same.success, false);
});

/* -------------------------------- Suporte -------------------------------- */

const SUB_OWN = "11111111-1111-4111-8111-111111111111";
const SUB_OTHER = "22222222-2222-4222-8222-222222222222";

function supportDeps(overrides: Partial<Parameters<typeof createSupportRequest>[1]> = {}) {
  const inserted: NewSupportRequestRow[] = [];
  const deps = {
    customerId: "cust-1",
    ownsSubscription: async (id: string) => id === SUB_OWN,
    insert: async (row: NewSupportRequestRow) => {
      inserted.push(row);
      return "ok" as const;
    },
    generateProtocol: () => "SUP-20261206-ABC234",
    ...overrides,
  };
  return { deps, inserted };
}

const validSupport = {
  category: "LENTIDAO",
  subject: "  Internet lenta à noite ",
  description: "Depois das 20h a conexão fica muito lenta em todos os aparelhos.",
  subscriptionId: SUB_OWN,
};

test("abre solicitação com o cliente da sessão e dados normalizados", async () => {
  const { deps, inserted } = supportDeps();
  const result = await createSupportRequest(validSupport, deps);
  assert.deepEqual(result, { ok: true, protocol: "SUP-20261206-ABC234" });
  assert.equal(inserted.length, 1);
  assert.equal(inserted[0].customer_id, "cust-1");
  assert.equal(inserted[0].subject, "Internet lenta à noite");
  assert.equal(inserted[0].subscription_id, SUB_OWN);
});

test("recusa instalação de outro cliente sem gravar nada", async () => {
  const { deps, inserted } = supportDeps();
  const result = await createSupportRequest({ ...validSupport, subscriptionId: SUB_OTHER }, deps);
  assert.equal(result.ok, false);
  assert.equal(!result.ok && result.code, "not-found");
  assert.equal(inserted.length, 0);
});

test("ignora customerId vindo do formulário", async () => {
  const { deps, inserted } = supportDeps();
  await createSupportRequest({ ...validSupport, customerId: "cust-intruso", customer_id: "cust-intruso" }, deps);
  assert.equal(inserted[0].customer_id, "cust-1");
});

test("valida categoria, assunto e descrição", async () => {
  const { deps, inserted } = supportDeps();
  const result = await createSupportRequest({ category: "INVENTADA", subject: "a", description: "curta" }, deps);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.fieldErrors?.category);
    assert.ok(result.fieldErrors?.subject);
    assert.ok(result.fieldErrors?.description);
  }
  assert.equal(inserted.length, 0);
});

test("gera outro protocolo se houver colisão", async () => {
  const protocols = ["SUP-20261206-AAAAAA", "SUP-20261206-BBBBBB"];
  let calls = 0;
  const { deps } = supportDeps({
    generateProtocol: () => protocols[calls] ?? "SUP-20261206-CCCCCC",
    insert: async () => (calls++ === 0 ? "duplicate-protocol" : "ok"),
  });
  const result = await createSupportRequest(validSupport, deps);
  assert.deepEqual(result, { ok: true, protocol: "SUP-20261206-BBBBBB" });
});

/* -------------------------------- Aprovação -------------------------------- */

function request(overrides: Partial<ServiceRequest> = {}): ServiceRequest {
  return {
    id: "req-1",
    protocol: "ITF-20261206-ABC234",
    status: "PENDENTE",
    submissionKey: "8a0b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d",
    applicant: {
      fullName: "Maria da Silva",
      cpf: "52998224725",
      rg: null,
      birthDate: "1990-03-15",
      phone: "67998872422",
      email: "maria@exemplo.com",
    },
    address: {
      cep: "79800000",
      state: "MS",
      city: "Cidade Teste",
      district: "Centro",
      street: "Rua Teste",
      number: "120",
      complement: null,
      reference: null,
    },
    plan: { id: "plan-250-fid", name: "250 Mega", speedMbps: 250, monthlyPriceCents: 9000 },
    dueDay: 10,
    wifi: { ssid: "Casa Maria", passwordEncrypted: "v1.cifrado" },
    consent: { acceptedAt: "2026-12-06T12:00:00.000Z", version: "rascunho-2026-12", contractVersion: null },
    createdAt: "2026-12-06T12:00:00.000Z",
    updatedAt: "2026-12-06T12:00:00.000Z",
    ...overrides,
  };
}

/** Banco falso em memória para a regra de aprovação. */
function approvalWorld(req: ServiceRequest | null) {
  const state = {
    request: req,
    users: new Map<string, { id: string; origin: "approval" | "staff" | null }>(), // email -> conta
    passwordResets: [] as string[],
    customers: [] as (CustomerRow & { id: string })[],
    subscriptions: [] as (SubscriptionRow & { id: string })[],
    createdUsers: 0,
  };
  const deps: ApprovalDeps = {
    findRequestByProtocol: async (p) => (state.request?.protocol === p ? state.request : null),
    findAuthUserByEmail: async (email) => state.users.get(email) ?? null,
    createAuthUser: async ({ email }) => {
      state.createdUsers++;
      const id = `user-${state.createdUsers}`;
      state.users.set(email, { id, origin: "approval" });
      return id;
    },
    setAuthUserPassword: async (userId) => {
      state.passwordResets.push(userId);
    },
    findCustomerByCpf: async (cpf) => {
      const c = state.customers.find((x) => x.cpf === cpf);
      return c ? { id: c.id, userId: c.user_id } : null;
    },
    findCustomerByUserId: async (userId) => {
      const c = state.customers.find((x) => x.user_id === userId);
      return c ? { id: c.id, cpf: c.cpf } : null;
    },
    insertCustomer: async (row) => {
      const id = `cust-${state.customers.length + 1}`;
      state.customers.push({ ...row, id });
      return id;
    },
    linkCustomerUser: async (customerId, userId) => {
      const c = state.customers.find((x) => x.id === customerId);
      if (c) {
        c.user_id = userId;
        c.must_change_password = true;
      }
    },
    findSubscriptionByRequest: async (requestId) =>
      state.subscriptions.find((s) => s.service_request_id === requestId)?.id ?? null,
    insertSubscription: async (row) => {
      const id = `sub-${state.subscriptions.length + 1}`;
      state.subscriptions.push({ ...row, id });
      return id;
    },
    markRequestApproved: async () => {
      if (state.request) state.request = { ...state.request, status: "APROVADA" };
    },
    generatePassword: () => "Provisoria2026x",
  };
  return { state, deps };
}

test("aprovação cria conta, cliente e assinatura com troca de senha obrigatória", async () => {
  const { state, deps } = approvalWorld(request());
  const result = await approveServiceRequest("ITF-20261206-ABC234", deps);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.accountCreated, true);
  assert.equal(result.temporaryPassword, "Provisoria2026x");
  assert.equal(state.customers.length, 1);
  assert.equal(state.customers[0].must_change_password, true);
  assert.equal(state.customers[0].email, "maria@exemplo.com");
  assert.equal(state.subscriptions.length, 1);
  assert.equal(state.subscriptions[0].wifi_password_encrypted, "v1.cifrado");
  assert.equal(state.subscriptions[0].monthly_price_cents, 9000);
  assert.equal(state.request?.status, "APROVADA");
});

test("aprovação é reexecutável sem duplicar nada", async () => {
  const { state, deps } = approvalWorld(request());
  await approveServiceRequest("ITF-20261206-ABC234", deps);
  const again = await approveServiceRequest("ITF-20261206-ABC234", deps);
  assert.equal(again.ok, true);
  assert.equal(again.ok && again.accountCreated, false);
  assert.equal(again.ok && again.temporaryPassword, null);
  assert.equal(state.createdUsers, 1);
  assert.equal(state.customers.length, 1);
  assert.equal(state.subscriptions.length, 1);
});

test("conta solta com o mesmo e-mail (criada fora da aprovação) é recusada", async () => {
  const { state, deps } = approvalWorld(request());
  state.users.set("maria@exemplo.com", { id: "user-de-terceiro", origin: null });
  const result = await approveServiceRequest("ITF-20261206-ABC234", deps);
  assert.equal(!result.ok && result.code, "conflict");
  assert.equal(state.customers.length, 0);
  assert.equal(state.subscriptions.length, 0);
  assert.equal(state.request?.status, "PENDENTE");
  assert.deepEqual(state.passwordResets, []);

  // Conta de funcionário com o mesmo e-mail também é recusada
  const staff = approvalWorld(request());
  staff.state.users.set("maria@exemplo.com", { id: "user-equipe", origin: "staff" });
  const r2 = await approveServiceRequest("ITF-20261206-ABC234", staff.deps);
  assert.equal(!r2.ok && r2.code, "conflict");
  assert.deepEqual(staff.state.passwordResets, []);
});

test("aprovação interrompida: refazer reaproveita a conta criada e emite nova senha provisória", async () => {
  const { state, deps } = approvalWorld(request());
  // Primeira tentativa: a conta foi criada e o cadastro falhou
  const failing = { ...deps, insertCustomer: async () => Promise.reject(new Error("falha de rede")) };
  await assert.rejects(approveServiceRequest("ITF-20261206-ABC234", failing));
  assert.equal(state.createdUsers, 1);
  assert.equal(state.customers.length, 0);

  const retry = await approveServiceRequest("ITF-20261206-ABC234", deps);
  assert.equal(retry.ok, true);
  assert.equal(retry.ok && retry.accountCreated, false);
  assert.equal(retry.ok && retry.temporaryPassword, "Provisoria2026x");
  assert.deepEqual(state.passwordResets, ["user-1"]);
  assert.equal(state.createdUsers, 1);
  assert.equal(state.customers[0].user_id, "user-1");
  assert.equal(state.customers[0].must_change_password, true);
});

test("cliente que já tem acesso: segundo contrato reaproveita a conta sem trocar a senha", async () => {
  const { state, deps } = approvalWorld(request());
  await approveServiceRequest("ITF-20261206-ABC234", deps);
  state.customers[0].must_change_password = false; // já criou a própria senha

  state.request = request({ id: "req-2", protocol: "ITF-20261206-XYZ789", status: "PENDENTE" });
  const second = await approveServiceRequest("ITF-20261206-XYZ789", deps);
  assert.equal(second.ok, true);
  assert.equal(second.ok && second.accountCreated, false);
  assert.equal(second.ok && second.temporaryPassword, null);
  assert.equal(state.createdUsers, 1);
  assert.equal(state.customers.length, 1);
  assert.equal(state.customers[0].must_change_password, false);
  assert.equal(state.subscriptions.length, 2);
});

test("cliente sem conta (removida) ganha conta nova com troca obrigatória", async () => {
  const { state, deps } = approvalWorld(request());
  state.customers.push({
    id: "cust-sem-conta",
    user_id: null as unknown as string,
    service_request_id: "req-antigo",
    full_name: "Maria da Silva",
    cpf: "52998224725",
    rg: null,
    birth_date: "1990-03-15",
    phone: "67998872422",
    email: "maria@exemplo.com",
    must_change_password: false,
  });
  const result = await approveServiceRequest("ITF-20261206-ABC234", deps);
  assert.equal(result.ok && result.accountCreated, true);
  assert.equal(result.ok && result.temporaryPassword, "Provisoria2026x");
  assert.equal(state.customers.length, 1);
  assert.equal(state.customers[0].user_id, "user-1");
  assert.equal(state.customers[0].must_change_password, true);
});

test("conflitos não criam conta órfã", async () => {
  // E-mail já pertence a outro cliente (CPF diferente)
  const a = approvalWorld(request());
  a.state.users.set("maria@exemplo.com", { id: "user-x", origin: "approval" });
  a.state.customers.push({
    id: "cust-x",
    user_id: "user-x",
    service_request_id: "req-x",
    full_name: "Outra Pessoa",
    cpf: "11144477735",
    rg: null,
    birth_date: "1980-01-01",
    phone: "67999990000",
    email: "maria@exemplo.com",
    must_change_password: false,
  });
  const r1 = await approveServiceRequest("ITF-20261206-ABC234", a.deps);
  assert.equal(!r1.ok && r1.code, "conflict");

  // CPF já vinculado a outra conta, e-mail novo
  const b = approvalWorld(request());
  b.state.customers.push({
    id: "cust-y",
    user_id: "user-y",
    service_request_id: "req-y",
    full_name: "Maria da Silva",
    cpf: "52998224725",
    rg: null,
    birth_date: "1990-03-15",
    phone: "67998872422",
    email: "outro@exemplo.com",
    must_change_password: false,
  });
  const r2 = await approveServiceRequest("ITF-20261206-ABC234", b.deps);
  assert.equal(!r2.ok && r2.code, "conflict");
  assert.equal(b.state.createdUsers, 0);
});

test("não aprova pedido rejeitado, inexistente ou sem e-mail", async () => {
  const rejected = approvalWorld(request({ status: "REJEITADA" }));
  assert.equal((await approveServiceRequest("ITF-20261206-ABC234", rejected.deps)).ok, false);

  const missing = approvalWorld(null);
  const r = await approveServiceRequest("ITF-20261206-ABC234", missing.deps);
  assert.equal(!r.ok && r.code, "not-found");

  const noEmail = approvalWorld(request({ applicant: { ...request().applicant, email: "" } }));
  const r2 = await approveServiceRequest("ITF-20261206-ABC234", noEmail.deps);
  assert.equal(!r2.ok && r2.code, "missing-email");
  assert.equal(noEmail.state.createdUsers, 0);
});
