import { test } from "node:test";
import assert from "node:assert/strict";

import {
  buildPppoeLogin,
  buildPrecadastroFields,
  findDueDayId,
  interpretPrecadastro,
  parseSgpPlans,
  type PrecadastroInput,
} from "../src/features/payments/sgp-precadastro.ts";
import { sendSubscriptionToSgp, type SendToSgpDeps, type SubscriptionForSgp, type SyncPatch } from "../src/features/customers/send-to-sgp.ts";

/* ------------------------------ Regras puras ------------------------------ */

test("buildPppoeLogin: nome.sobrenome sem acento e sem conectivos", () => {
  assert.equal(buildPppoeLogin("João da Silva"), "joao.silva");
  assert.equal(buildPppoeLogin("  MARIA  CONCEIÇÃO dos SANTOS "), "maria.santos");
  assert.equal(buildPppoeLogin("Cícero"), "cicero");
  assert.equal(buildPppoeLogin("João da Silva", 2), "joao.silva2");
  assert.equal(buildPppoeLogin("D'Ávila Souza-Lima"), "avila.lima");
  assert.equal(buildPppoeLogin("123 !!"), "");
});

test("parseSgpPlans: só internet, sem repetidos, com preço em centavos", () => {
  const plans = parseSgpPlans([
    { tipo: "internet", id: 157, descricao: "Fibra - 100 mega", valor: 750 },
    { tipo: "tv", id: 45, descricao: "TV - Área", valor: 0 },
    { tipo: "internet", id: 157, descricao: "dup", valor: 1 },
    { tipo: "internet", id: "x", descricao: "inválido" },
    { tipo: "internet", id: 6, descricao: "Cabo - 250 Megas", valor: 119.9 },
  ]);
  assert.deepEqual(plans, [
    { id: 6, name: "Cabo - 250 Megas", priceCents: 11990 },
    { id: 157, name: "Fibra - 100 mega", priceCents: 75000 },
  ]);
  assert.deepEqual(parseSgpPlans({ erro: 1 }), []);
});

test("findDueDayId: acha o id pelo dia", () => {
  const list = [{ id: 22, dia: 1 }, { id: 2, dia: 10 }];
  assert.equal(findDueDayId(list, 10), 2);
  assert.equal(findDueDayId(list, 15), null);
  assert.equal(findDueDayId(null, 10), null);
});

test("interpretPrecadastro: sucesso só com contrato", () => {
  assert.deepEqual(interpretPrecadastro(200, { precadastro_id: 1, new_contrato_id: 2564, new_cliente_id: 3203, message: "ok" }), {
    kind: "contract",
    contractId: 2564,
    clientId: 3203,
    precadastroId: 1,
  });
  // 200 "criado com sucesso" sem contrato (ex.: faltou forma de cobrança)
  assert.equal(interpretPrecadastro(200, { precadastro_id: 1659, message: "Pre-cadastro criado com sucesso", new_cliente_error: "linha crua" }).kind, "client-only");
  assert.equal(interpretPrecadastro(402, { error: "Já existe um cliente com o CPF informado." }).kind, "cpf-exists");
  assert.equal(interpretPrecadastro(400, { message: "Login joao.silva já existe", error: "Requisição inválida." }).kind, "login-exists");
  assert.deepEqual(interpretPrecadastro(400, { error: "outra coisa" }), { kind: "rejected", status: 400 });
  assert.equal(interpretPrecadastro(200, { message: "sem ids" }).kind, "invalid");
  assert.equal(interpretPrecadastro(200, "texto").kind, "invalid");
});

const INPUT: PrecadastroInput = {
  protocol: "ITF-20261207-ABC123",
  fullName: "João da Silva",
  cpf: "529.982.247-25",
  rg: "123",
  birthDate: "1990-01-01",
  phone: "(67) 99999-0000",
  email: "joao@example.com",
  address: { cep: "79002-000", state: "MS", city: "Campo Grande", district: "Centro", street: "Rua A", number: "S/N", complement: "Casa 2", reference: null },
  sgpPlanId: 157,
  dueDayId: 2,
  login: "joao.silva",
  serviceSecret: "abc123",
  wifi: { ssid: "Casa", password: "senha123" },
};

test("buildPrecadastroFields: ativa, sem OS, número não numérico vai para o complemento", () => {
  const f = buildPrecadastroFields(INPUT, { billingMethodId: 1, portadorId: null, popId: 9, sellerId: null });
  assert.equal(f.precadastro_ativar, 1);
  assert.equal(f.formacobranca_id, 1);
  assert.equal(f.cpfcnpj, "52998224725");
  assert.equal(f.cep, "79002000");
  assert.equal(f.celular, "67999990000");
  assert.equal(f.numero, undefined);
  assert.equal(f.complemento, "Nº S/N · Casa 2");
  assert.equal(f.pop_id, 9);
  assert.equal(f.portador_id, undefined);
  assert.equal(f.os_instalacao, undefined);
  assert.match(String(f.observacao), /ITF-20261207-ABC123/);
  assert.match(String(f.observacao), /"Casa".*"senha123"/);
});

/* ------------------------------ Orquestração ------------------------------ */

const SUB: SubscriptionForSgp = {
  id: "sub-1",
  protocol: "ITF-20261207-ABC123",
  planId: "plan-fibra-100",
  planName: "Fibra 100",
  dueDay: 10,
  contractId: null,
  syncStatus: null,
  syncMessage: null,
  syncAt: null,
  customer: { fullName: "João da Silva", cpf: "52998224725", rg: null, birthDate: "1990-01-01", phone: "67999990000", email: "j@x.com" },
  address: INPUT.address,
  wifi: { ssid: "Casa", passwordEncrypted: "enc" },
};

type Calls = { finished: SyncPatch[]; linked: number[]; sent: Record<string, string | number>[] };

function fakeDeps(over: Partial<SendToSgpDeps> = {}, sub: SubscriptionForSgp = SUB, cpfContracts: number[][] = [[], []]): { deps: SendToSgpDeps; calls: Calls } {
  const calls: Calls = { finished: [], linked: [], sent: [] };
  let consult = 0;
  const deps: SendToSgpDeps = {
    config: { billingMethodId: 1, portadorId: null, popId: null, sellerId: null },
    loadSubscription: async () => sub,
    findSgpPlanId: async () => 157,
    claim: async () => true,
    finish: async (_id, patch) => void calls.finished.push(patch),
    linkContract: async (_id, c) => (calls.linked.push(c), "ok"),
    contractsOfCpf: async () => cpfContracts[Math.min(consult++, cpfContracts.length - 1)],
    listDueDays: async () => [{ id: 2, dia: 10 }],
    createPrecadastro: async (fields) => (calls.sent.push(fields), { status: 200, json: { precadastro_id: 1, new_cliente_id: 3, new_contrato_id: 2564 } }),
    decrypt: () => "senha123",
    generateSecret: () => "segredo",
    errorKind: () => "other",
    now: () => new Date("2026-12-07T12:00:00Z"),
    ...over,
  };
  return { deps, calls };
}

test("envio: cria contrato, confere pelo CPF e liga", async () => {
  const { deps, calls } = fakeDeps({}, SUB, [[], [2564]]);
  const r = await sendSubscriptionToSgp("sub-1", deps);
  assert.equal(r.status, "enviado");
  assert.deepEqual(calls.linked, [2564]);
  assert.equal(calls.finished.at(-1)?.status, "enviado");
  assert.equal(calls.finished.at(-1)?.login, "joao.silva");
  assert.equal(calls.sent[0].login, "joao.silva");
});

test("envio: login repetido tenta joao.silva2", async () => {
  let n = 0;
  const { deps, calls } = fakeDeps(
    {
      createPrecadastro: async (fields) => {
        calls.sent.push(fields);
        return n++ === 0
          ? { status: 400, json: { message: "Login joao.silva já existe" } }
          : { status: 200, json: { precadastro_id: 1, new_contrato_id: 2565 } };
      },
    },
    SUB,
    [[], [2565]],
  );
  const r = await sendSubscriptionToSgp("sub-1", deps);
  assert.equal(r.status, "enviado");
  assert.deepEqual(calls.sent.map((f) => f.login), ["joao.silva", "joao.silva2"]);
});

test("envio: CPF que já tem contrato no SGP não cria nada", async () => {
  const { deps, calls } = fakeDeps({}, SUB, [[100]]);
  const r = await sendSubscriptionToSgp("sub-1", deps);
  assert.equal(r.status, "pendente");
  assert.equal(calls.sent.length, 0);
});

test("envio: plano sem ligação e vencimento inexistente viram erro (pode reenviar)", async () => {
  const a = fakeDeps({ findSgpPlanId: async () => null });
  assert.equal((await sendSubscriptionToSgp("sub-1", a.deps)).status, "erro");
  assert.equal(a.calls.sent.length, 0);
  const b = fakeDeps({ listDueDays: async () => [{ id: 1, dia: 5 }] });
  assert.equal((await sendSubscriptionToSgp("sub-1", b.deps)).status, "erro");
  assert.equal(b.calls.sent.length, 0);
});

test("envio: cliente sem contrato ou CPF já existente ficam pendentes", async () => {
  const a = fakeDeps({ createPrecadastro: async () => ({ status: 200, json: { precadastro_id: 9, new_cliente_id: 3204 } }) });
  const ra = await sendSubscriptionToSgp("sub-1", a.deps);
  assert.equal(ra.status, "pendente");
  assert.equal(a.calls.finished.at(-1)?.clientId, 3204);
  const b = fakeDeps({ createPrecadastro: async () => ({ status: 402, json: { error: "Já existe um cliente com o CPF informado." } }) });
  assert.equal((await sendSubscriptionToSgp("sub-1", b.deps)).status, "pendente");
});

test("envio: contrato que não aparece pelo CPF não é ligado", async () => {
  const { deps, calls } = fakeDeps({}, SUB, [[], [999]]);
  const r = await sendSubscriptionToSgp("sub-1", deps);
  assert.equal(r.status, "pendente");
  assert.equal(calls.linked.length, 0);
});

test("envio: SGP fora do ar vira erro e não lança", async () => {
  const { deps, calls } = fakeDeps({
    createPrecadastro: async () => {
      throw new Error("timeout");
    },
    errorKind: () => "timeout",
  });
  const r = await sendSubscriptionToSgp("sub-1", deps);
  assert.equal(r.status, "erro");
  assert.match(r.message, /não respondeu/);
  assert.equal(calls.finished.at(-1)?.status, "erro");
});

test("envio: não reenvia já ligado, pendente ou em andamento; sem config não faz nada", async () => {
  const linked = fakeDeps({}, { ...SUB, contractId: 10 });
  assert.equal((await sendSubscriptionToSgp("sub-1", linked.deps)).status, "enviado");
  assert.equal(linked.calls.sent.length, 0);

  const pend = fakeDeps({}, { ...SUB, syncStatus: "pendente", syncMessage: "x" });
  assert.equal((await sendSubscriptionToSgp("sub-1", pend.deps)).status, "pendente");
  assert.equal(pend.calls.sent.length, 0);

  const busy = fakeDeps({}, { ...SUB, syncStatus: "enviando", syncAt: "2026-12-07T11:59:00Z" });
  assert.equal((await sendSubscriptionToSgp("sub-1", busy.deps)).status, "busy");

  const stale = fakeDeps({}, { ...SUB, syncStatus: "enviando", syncAt: "2026-12-07T11:00:00Z" }, [[], [2564]]);
  assert.equal((await sendSubscriptionToSgp("sub-1", stale.deps)).status, "enviado");

  const lost = fakeDeps({ claim: async () => false });
  assert.equal((await sendSubscriptionToSgp("sub-1", lost.deps)).status, "busy");

  const off = fakeDeps({ config: null });
  assert.equal((await sendSubscriptionToSgp("sub-1", off.deps)).status, "skipped");
});
