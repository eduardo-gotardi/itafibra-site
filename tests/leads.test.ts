import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { saveIncompleteLead } from "@/features/leads/save-incomplete-lead";
import { LocalFileLeadRepository } from "@/server/leads/local-file-repository";

async function setup() {
  const dir = await mkdtemp(path.join(tmpdir(), "itafibra-leads-"));
  const file = path.join(dir, "leads.json");
  const repo = new LocalFileLeadRepository(file);
  const read = async () => {
    try {
      return JSON.parse(await readFile(file, "utf8"));
    } catch {
      return [];
    }
  };
  return { repo, read, cleanup: () => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }) };
}

test("grava só nome e telefone (normalizado) como INCOMPLETO", async () => {
  const { repo, read, cleanup } = await setup();
  try {
    const key = randomUUID();
    const r = await saveIncompleteLead(
      { submissionKey: key, fullName: " Ana  Teste ", phone: "(67) 99999-0000", planId: "plan-50-fid", cpf: "x" },
      { upsert: (i) => repo.upsertIncomplete(i) },
    );
    assert.equal(r.ok, true);
    const [lead] = await read();
    assert.equal(lead.status, "INCOMPLETO");
    assert.equal(lead.fullName, "Ana Teste");
    assert.equal(lead.phone, "67999990000");
    assert.equal("cpf" in lead, false, "não deve guardar campos extras");
  } finally {
    await cleanup();
  }
});

test("mesma sessão atualiza em vez de duplicar; conversão marca protocolo e não regride", async () => {
  const { repo, read, cleanup } = await setup();
  try {
    const key = randomUUID();
    const deps = { upsert: (i: Parameters<typeof repo.upsertIncomplete>[0]) => repo.upsertIncomplete(i) };
    await saveIncompleteLead({ submissionKey: key, fullName: "Ana Teste", phone: "67999990000" }, deps);
    await saveIncompleteLead({ submissionKey: key, fullName: "Ana Teste Silva", phone: "67999990000" }, deps);
    assert.equal((await read()).length, 1);
    assert.equal((await read())[0].fullName, "Ana Teste Silva");

    await repo.markConverted(key, "ITF-TEST-1");
    await saveIncompleteLead({ submissionKey: key, fullName: "Outro Nome", phone: "67999990000" }, deps);
    const [lead] = await read();
    assert.equal(lead.status, "CONVERTIDO");
    assert.equal(lead.protocol, "ITF-TEST-1");
    assert.equal(lead.fullName, "Ana Teste Silva");
  } finally {
    await cleanup();
  }
});

test("rejeita nome/telefone inválidos e ignora bots", async () => {
  const { repo, read, cleanup } = await setup();
  try {
    const deps = { upsert: (i: Parameters<typeof repo.upsertIncomplete>[0]) => repo.upsertIncomplete(i) };
    assert.equal((await saveIncompleteLead({ submissionKey: randomUUID(), fullName: "Ana", phone: "67999990000" }, deps)).ok, false);
    assert.equal((await saveIncompleteLead({ submissionKey: randomUUID(), fullName: "Ana Teste", phone: "2099999000" }, deps)).ok, false);
    assert.equal(
      (await saveIncompleteLead({ submissionKey: randomUUID(), fullName: "Ana Teste", phone: "67999990000", hpExtra: "x" }, deps)).ok,
      true,
    );
    assert.equal((await read()).length, 0);
  } finally {
    await cleanup();
  }
});
