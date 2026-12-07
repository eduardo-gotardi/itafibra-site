import assert from "node:assert/strict";
import { test } from "node:test";

import { can, checkStaffChange, PERMISSIONS } from "@/features/admin/permissions";
import {
  allowedRequestDecisions,
  allowedSubscriptionStatuses,
  canApproveRequest,
  canSetLeadStatus,
  parseSearch,
  planCustomerUpdate,
  type CustomerEditable,
} from "@/features/admin/rules";
import {
  customerUpdateSchema,
  planFormSchema,
  planIdFor,
  requestDecisionSchema,
  staffCreateSchema,
} from "@/features/admin/schemas";

/* ------------------------------- Permissões ------------------------------- */

test("atendente cuida de pedidos e clientes, mas não de planos, equipe ou identidade", () => {
  assert.equal(can("atendente", "requests.manage"), true);
  assert.equal(can("atendente", "requests.approve"), true);
  assert.equal(can("atendente", "customers.edit-basic"), true);
  assert.equal(can("atendente", "wifi.reveal"), true);
  assert.equal(can("atendente", "customers.edit-identity"), false);
  assert.equal(can("atendente", "plans.manage"), false);
  assert.equal(can("atendente", "staff.manage"), false);
  assert.equal(can("atendente", "audit.view"), false);
});

test("administrador pode tudo; perfil desconhecido não pode nada", () => {
  for (const permission of Object.keys(PERMISSIONS) as (keyof typeof PERMISSIONS)[]) {
    assert.equal(can("admin", permission), true, permission);
    assert.equal(can(null, permission), false, permission);
    assert.equal(can("cliente" as never, permission), false, permission);
  }
});

test("equipe nunca fica sem administrador e ninguém se tranca para fora", () => {
  const admin = { userId: "a", role: "admin" as const, active: true };
  // Rebaixar a si mesmo
  assert.equal(checkStaffChange({ actorId: "a", target: admin, next: { role: "atendente", active: true }, activeAdminCount: 3 }).ok, false);
  // Desativar a si mesmo
  assert.equal(checkStaffChange({ actorId: "a", target: admin, next: { role: "admin", active: false }, activeAdminCount: 3 }).ok, false);
  // Último administrador ativo
  const other = { userId: "b", role: "admin" as const, active: true };
  assert.equal(checkStaffChange({ actorId: "a", target: other, next: { role: "atendente", active: true }, activeAdminCount: 1 }).ok, false);
  // Com outro administrador ativo, pode
  assert.equal(checkStaffChange({ actorId: "a", target: other, next: { role: "admin", active: false }, activeAdminCount: 2 }).ok, true);
  // Atendente pode ser desativado
  const att = { userId: "c", role: "atendente" as const, active: true };
  assert.equal(checkStaffChange({ actorId: "a", target: att, next: { role: "atendente", active: false }, activeAdminCount: 1 }).ok, true);
});

/* --------------------------------- Fluxos --------------------------------- */

test("pedido: transições permitidas e aprovação só de pedidos em aberto", () => {
  assert.deepEqual([...allowedRequestDecisions("PENDENTE")], ["EM_ANALISE", "CORRECAO_SOLICITADA", "REJEITADA", "CANCELADA"]);
  assert.deepEqual([...allowedRequestDecisions("APROVADA")], []);
  assert.deepEqual([...allowedRequestDecisions("REJEITADA")], []);
  assert.equal(canApproveRequest("CORRECAO_SOLICITADA"), true);
  assert.equal(canApproveRequest("APROVADA"), false);
  assert.equal(canApproveRequest("CANCELADA"), false);
});

test("recusar, cancelar ou pedir correção exige motivo", () => {
  const base = { protocol: "ITF-20261206-ABC234", note: "" };
  assert.equal(requestDecisionSchema.safeParse({ ...base, decision: "EM_ANALISE" }).success, true);
  assert.equal(requestDecisionSchema.safeParse({ ...base, decision: "REJEITADA" }).success, false);
  assert.equal(requestDecisionSchema.safeParse({ ...base, decision: "REJEITADA", note: "Fora da área de cobertura" }).success, true);
  assert.equal(requestDecisionSchema.safeParse({ ...base, decision: "APROVADA", note: "x".repeat(10) }).success, false);
  assert.equal(requestDecisionSchema.safeParse({ ...base, protocol: "ITF-1", decision: "EM_ANALISE" }).success, false);
});

test("cadastro incompleto: convertido é automático e não volta", () => {
  assert.equal(canSetLeadStatus("INCOMPLETO", "CONTATADO"), true);
  assert.equal(canSetLeadStatus("CONTATADO", "DESCARTADO"), true);
  assert.equal(canSetLeadStatus("INCOMPLETO", "CONVERTIDO"), false);
  assert.equal(canSetLeadStatus("CONVERTIDO", "DESCARTADO"), false);
});

test("assinatura: cancelada é final; instalação ativa", () => {
  assert.deepEqual([...allowedSubscriptionStatuses("AGUARDANDO_INSTALACAO")], ["ATIVA", "CANCELADA"]);
  assert.deepEqual([...allowedSubscriptionStatuses("SUSPENSA")], ["ATIVA", "CANCELADA"]);
  assert.deepEqual([...allowedSubscriptionStatuses("CANCELADA")], []);
});

/* ------------------------------ Dados do cliente ------------------------------ */

const current: CustomerEditable = {
  fullName: "Maria da Silva",
  phone: "67998872422",
  rg: null,
  cpf: "52998224725",
  birthDate: "1990-03-15",
  email: "maria@exemplo.com",
};

test("atendente corrige nome e telefone, mas não CPF, nascimento ou e-mail", () => {
  const basic = planCustomerUpdate(current, { ...current, fullName: "Maria Souza", phone: "67999990000" }, "atendente");
  assert.deepEqual(basic.forbidden, []);
  assert.deepEqual(Object.keys(basic.changes).sort(), ["fullName", "phone"]);

  const identity = planCustomerUpdate(current, { ...current, cpf: "11144477735", email: "outra@exemplo.com" }, "atendente");
  assert.deepEqual(identity.forbidden.sort(), ["cpf", "email"]);
  assert.deepEqual(identity.changes, {});

  const admin = planCustomerUpdate(current, { ...current, cpf: "11144477735", birthDate: "1991-01-01" }, "admin");
  assert.deepEqual(admin.forbidden, []);
  assert.deepEqual(admin.changes, { cpf: "11144477735", birthDate: "1991-01-01" });

  assert.deepEqual(planCustomerUpdate(current, { ...current }, "atendente").changes, {});
});

test("dados do cliente são validados e normalizados como na contratação", () => {
  const ok = customerUpdateSchema.safeParse({
    fullName: "  Maria   da Silva ",
    cpf: "529.982.247-25",
    rg: "",
    birthDate: "15/03/1990",
    phone: "(67) 99887-2422",
    email: " Maria@Exemplo.com ",
  });
  assert.equal(ok.success, true);
  if (!ok.success) return;
  assert.deepEqual(ok.data, {
    fullName: "Maria da Silva",
    cpf: "52998224725",
    rg: null,
    birthDate: "1990-03-15",
    phone: "67998872422",
    email: "maria@exemplo.com",
  });
  const bad = customerUpdateSchema.safeParse({ ...ok.data, cpf: "111.111.111-11", birthDate: "15/03/1990", phone: "(67) 99887-2422" });
  assert.equal(bad.success, false);
});

/* ---------------------------------- Busca ---------------------------------- */

test("busca identifica o formato e não deixa passar caracteres de filtro", () => {
  assert.deepEqual(parseSearch("itf-20261206-abc234"), { kind: "protocol", value: "ITF-20261206-ABC234" });
  assert.deepEqual(parseSearch("529.982.247-25"), { kind: "digits", value: "52998224725" });
  assert.deepEqual(parseSearch("(67) 99887-2422"), { kind: "digits", value: "67998872422" });
  assert.deepEqual(parseSearch("Maria@Exemplo.com"), { kind: "email", value: "maria@exemplo.com" });
  assert.deepEqual(parseSearch("  João   d'Ávila "), { kind: "name", value: "João d'Ávila" });
  assert.deepEqual(parseSearch(""), { kind: "none" });
  // Tentativas de injetar filtros do PostgREST viram "busca inválida" (lista vazia, nunca a lista toda)
  assert.deepEqual(parseSearch("a,cpf.neq.0"), { kind: "invalid" });
  assert.deepEqual(parseSearch("x%_)"), { kind: "invalid" });
  assert.deepEqual(parseSearch("a@b.com,id.gt.0"), { kind: "invalid" });
  assert.deepEqual(parseSearch("e2e-cliente"), { kind: "invalid" });
  assert.deepEqual(parseSearch("12"), { kind: "invalid" });
});

/* ------------------------------- Planos e equipe ------------------------------- */

test("formulário de plano converte preço e benefícios e recusa valores inválidos", () => {
  const base = {
    id: "",
    name: "800 Mega",
    category: "fidelidade",
    speedMbps: "800",
    price: "R$ 149,90",
    description: "",
    benefits: "Linha 1\n\n  Linha 2  \n",
    featured: true,
    featuredLabel: "Novo",
    status: "disponivel",
    sortOrder: "0",
  };
  const ok = planFormSchema.safeParse(base);
  assert.equal(ok.success, true);
  if (!ok.success) return;
  assert.equal(ok.data.price, 14990);
  assert.equal(ok.data.speedMbps, 800);
  assert.deepEqual(ok.data.benefits, ["Linha 1", "Linha 2"]);

  assert.equal(planFormSchema.safeParse({ ...base, price: "0" }).success, false);
  assert.equal(planFormSchema.safeParse({ ...base, price: "12,345" }).success, false);
  assert.equal(planFormSchema.safeParse({ ...base, speedMbps: "-5" }).success, false);
  assert.equal(planFormSchema.safeParse({ ...base, speedMbps: "" }).success, true);
  assert.equal(planFormSchema.safeParse({ ...base, id: "../outro" }).success, false);
  assert.equal(planIdFor("700 Mega", "fidelidade"), "plan-700-mega-fidelidade");
  assert.equal(planIdFor("Sítio Ação", "radio"), "plan-sitio-acao-radio");
});

test("cadastro de funcionário valida e normaliza o e-mail", () => {
  const ok = staffCreateSchema.safeParse({ fullName: "Evelize", email: " Evelize@Exemplo.com ", role: "atendente" });
  assert.equal(ok.success && ok.data.email, "evelize@exemplo.com");
  assert.equal(staffCreateSchema.safeParse({ fullName: "X", email: "x@x.com", role: "atendente" }).success, false);
  assert.equal(staffCreateSchema.safeParse({ fullName: "Fulano", email: "x@x.com", role: "dono" }).success, false);
});
