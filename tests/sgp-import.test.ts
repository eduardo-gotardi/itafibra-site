import { test } from "node:test";
import assert from "node:assert/strict";
import { guessPlanId, parseImportCandidates } from "../src/features/payments/sgp.ts";

const CPF = "52998224725";

test("parseImportCandidates filtra por CPF e não repete contrato", () => {
  const json = {
    contratos: [
      { contratoId: 10, cpfCnpj: "529.982.247-25", dataNascimento: "1990-05-01", emails: ["A@X.COM"], senha: "segredo" },
      { contratoId: 10, cpfCnpj: CPF },
      { contratoId: 11, cpfCnpj: "11144477735" },
    ],
  };
  const list = parseImportCandidates(json, CPF);
  assert.equal(list.length, 1);
  assert.equal(list[0].contractId, 10);
  assert.equal(list[0].birthDate, "01/05/1990");
  assert.equal(list[0].email, "a@x.com");
  assert.ok(!JSON.stringify(list).includes("segredo"));
});

test("parseImportCandidates tolera resposta inválida", () => {
  assert.deepEqual(parseImportCandidates(null, CPF), []);
  assert.deepEqual(parseImportCandidates({ contratos: "x" }, CPF), []);
});

test("guessPlanId casa pela velocidade e prefere plano disponível", () => {
  const plans = [
    { id: "a", speedMbps: 300, available: false },
    { id: "b", speedMbps: 300, available: true },
    { id: "c", speedMbps: 500, available: true },
  ];
  assert.equal(guessPlanId("FIBRA 300MB", plans), "b");
  assert.equal(guessPlanId("Plano 500 Mega", plans), "c");
  assert.equal(guessPlanId("Plano sem número", plans), "");
});
