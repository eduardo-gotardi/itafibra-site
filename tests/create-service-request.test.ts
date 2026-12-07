import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { createServiceRequest, type CreateServiceRequestDeps } from "@/features/hiring/create-service-request";
import { plansSeed } from "@/data/plans.seed";
import { decryptSecret, encryptSecret } from "@/server/crypto/secret-box";
import { LocalFileServiceRequestRepository } from "@/server/service-requests/local-file-repository";
import type { Plan } from "@/types/plan";

const key = randomBytes(32);

function validInput(overrides: Record<string, unknown> = {}) {
  return {
    fullName: "Maria da Silva",
    cpf: "529.982.247-25",
    rg: "12.345.678-9",
    birthDate: "15/03/1990",
    phone: "(67) 99887-2422",
    email: "Maria.Teste@Exemplo.com ",
    cep: "79800-000",
    state: "MS",
    city: "Cidade Teste",
    district: "Centro",
    street: "Rua Teste",
    number: "120",
    complement: "",
    reference: "",
    planId: "plan-250-fid",
    dueDay: "10",
    wifiSsid: "Casa Silva",
    wifiPassword: "senhaSegura26",
    acceptTerms: true,
    acceptContract: false,
    submissionKey: randomUUID(),
    hpExtra: "",
    ...overrides,
  };
}

async function setup(plans: Plan[] = plansSeed) {
  const dir = await mkdtemp(path.join(tmpdir(), "itafibra-test-"));
  const file = path.join(dir, "requests.json");
  const repo = new LocalFileServiceRequestRepository(file);
  let n = 0;
  const deps: CreateServiceRequestDeps = {
    findPlan: async (id) => plans.find((p) => p.id === id),
    createIfAbsent: (input) => repo.createIfAbsent(input),
    encrypt: (s) => encryptSecret(s, key),
    generateProtocol: () => `ITF-TEST-${++n}`,
    now: () => new Date(2026, 11, 4, 10, 0, 0),
  };
  const read = async () => {
    try {
      return JSON.parse(await readFile(file, "utf8"));
    } catch {
      return [];
    }
  };
  return { deps, read, cleanup: () => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }) };
}

test("grava solicitação válida como PENDENTE, normalizada e com preço do servidor", async () => {
  const { deps, read, cleanup } = await setup();
  try {
    const result = await createServiceRequest(validInput(), deps);
    assert.equal(result.ok, true);
    const [record] = await read();
    assert.equal(record.status, "PENDENTE");
    assert.equal(record.applicant.cpf, "52998224725");
    assert.equal(record.applicant.birthDate, "1990-03-15");
    assert.equal(record.applicant.email, "maria.teste@exemplo.com");
    assert.equal(record.plan.monthlyPriceCents, 9000);
    assert.equal(record.address.complement, null);
    assert.ok(!JSON.stringify(record).includes("senhaSegura26"), "senha do Wi-Fi não pode ficar em texto puro");
    assert.equal(decryptSecret(record.wifi.passwordEncrypted, key), "senhaSegura26");
  } finally {
    await cleanup();
  }
});

test("ignora preço/status enviados pelo cliente", async () => {
  const { deps, read, cleanup } = await setup();
  try {
    await createServiceRequest(validInput({ status: "APROVADA", monthlyPriceCents: 1 }), deps);
    const [record] = await read();
    assert.equal(record.status, "PENDENTE");
    assert.equal(record.plan.monthlyPriceCents, 9000);
  } finally {
    await cleanup();
  }
});

test("rejeita plano inexistente (id adulterado) e plano indisponível", async () => {
  const unavailable = plansSeed.map((p) => (p.id === "plan-250-fid" ? { ...p, status: "indisponivel" as const } : p));
  const { deps, read, cleanup } = await setup(unavailable);
  try {
    const tampered = await createServiceRequest(validInput({ planId: "plan-999" }), deps);
    assert.equal(tampered.ok, false);
    assert.equal(!tampered.ok && tampered.code, "plan-unavailable");
    const off = await createServiceRequest(validInput(), deps);
    assert.equal(!off.ok && off.code, "plan-unavailable");
    assert.equal((await read()).length, 0);
  } finally {
    await cleanup();
  }
});

test("rejeita dados inválidos com erros por campo", async () => {
  const { deps, read, cleanup } = await setup();
  try {
    const result = await createServiceRequest(
      validInput({
        cpf: "111.111.111-11",
        phone: "(20) 99999-9999",
        email: "maria@",
        acceptTerms: false,
        wifiPassword: "123",
      }),
      deps,
    );
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.code, "validation");
      assert.ok(result.fieldErrors?.cpf);
      assert.ok(result.fieldErrors?.phone);
      assert.ok(result.fieldErrors?.email);
      assert.ok(result.fieldErrors?.acceptTerms);
      assert.ok(result.fieldErrors?.wifiPassword);
    }
    assert.equal((await read()).length, 0);
  } finally {
    await cleanup();
  }
});

test("mesma chave de envio (duplo clique) gera um único registro e o mesmo protocolo", async () => {
  const { deps, read, cleanup } = await setup();
  try {
    const input = validInput();
    const [a, b] = await Promise.all([createServiceRequest(input, deps), createServiceRequest(input, deps)]);
    assert.ok(a.ok && b.ok);
    assert.equal(a.ok && a.protocol, b.ok && b.protocol);
    assert.equal((await read()).length, 1);
  } finally {
    await cleanup();
  }
});

test("bloqueia segundo pedido em aberto para o mesmo CPF com mensagem neutra", async () => {
  const { deps, read, cleanup } = await setup();
  try {
    await createServiceRequest(validInput(), deps);
    const again = await createServiceRequest(validInput(), deps);
    assert.equal(again.ok, false);
    assert.ok(!again.ok && !/CPF/i.test(again.message), "não deve citar o CPF");
    assert.equal((await read()).length, 1);
  } finally {
    await cleanup();
  }
});

test("RG é opcional (vazio vira null) e senha do Wi-Fi acima de 16 caracteres é recusada", async () => {
  const { deps, read, cleanup } = await setup();
  try {
    const tooLong = await createServiceRequest(validInput({ wifiPassword: "senhaMuitoLonga12345" }), deps);
    assert.equal(!tooLong.ok && tooLong.fieldErrors?.wifiPassword !== undefined, true);
    const ok = await createServiceRequest(validInput({ rg: "" }), deps);
    assert.equal(ok.ok, true);
    const [record] = await read();
    assert.equal(record.applicant.rg, null);
    assert.equal(record.consent.contractVersion, null);
  } finally {
    await cleanup();
  }
});

test("campo-isca preenchido não grava nada", async () => {
  const { deps, read, cleanup } = await setup();
  try {
    const result = await createServiceRequest(validInput({ hpExtra: "spam" }), deps);
    assert.equal(result.ok, true); // resposta indistinguível para o bot
    assert.equal((await read()).length, 0);
  } finally {
    await cleanup();
  }
});
