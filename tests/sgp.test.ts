import assert from "node:assert/strict";
import { test } from "node:test";

import { can } from "@/features/admin/permissions";
import {
  checkSgpLink,
  extractPixCode,
  findPayableInvoice,
  isOverdue,
  isPixCode,
  normalizeInvoiceStatus,
  parseContracts,
  parseInvoices,
  safeSgpUrl,
  sameDocument,
  sortByDueDate,
  toCents,
  todayIn,
} from "@/features/payments/sgp";

const BASE = "https://demo.sgp.net.br";
const CPF = "24838629001";
const PIX = "00020126580014BR.GOV.BCB.PIX0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913ITAFIBRA TESTE6008CAMPO GR62070503***6304ABCD";

// Exemplo da documentação (URA › Fatura – Listar), com um título a mais de outro cliente
const titulosDoc = {
  paginacao: { offset: 0, limit: 250, parcial: 1, total: 3 },
  titulos: [
    {
      id: 16085,
      clienteNome: "CLIENTE SGP TESTE INTEGRAÇÃO",
      clienteCpfcnpj: "24838629001",
      clienteContrato: 1302,
      portador: "Banco Local",
      numeroDocumento: 3047,
      nossoNumero: "06000000001114",
      link: "https://demo.sgp.net.br/boleto/3047-WUYKEGPDH1/",
      link_cobranca: "https://demo.sgp.net.br/public/pagamento/3047-WUYKEGPDH1/",
      status: "aberto",
      valor: 15.0,
      valorDesconto: 0.0,
      valorCorrigido: 15.0,
      valorPago: 0,
      codigoBarras: "99995135900000015000000060000000011100000000",
      linhaDigitavel: "",
      codigoPix: "",
      dataEmissao: "2026-02-05",
      dataVencimento: "2026-02-16",
      dataPagamento: "",
      dataCancelamento: "",
      demonstrativo: "",
      usuario_baixa: "system",
    },
    {
      id: 16090,
      clienteCpfcnpj: "248.386.290-01",
      clienteContrato: 1302,
      numeroDocumento: 3050,
      link: "https://outro-site.com/boleto/x/",
      status: "aberto",
      valor: "100.00",
      valorCorrigido: "104.13",
      linhaDigitavel: "00491.23409 00123.410003 22152.510008 6 79460000010413",
      codigoPix: PIX,
      dataVencimento: "2026-01-10",
    },
    // Outro cliente no mesmo contrato informado: precisa ser descartado
    { id: 99999, clienteCpfcnpj: "11144477735", clienteContrato: 1302, status: "aberto", valor: 50, valorCorrigido: 50, dataVencimento: "2026-01-01" },
    // Sem CPF: descartado (falha fechada)
    { id: 99998, clienteContrato: 1302, status: "aberto", valor: 50, valorCorrigido: 50, dataVencimento: "2026-01-01" },
    // Outro contrato: descartado
    { id: 99997, clienteCpfcnpj: CPF, clienteContrato: 7, status: "aberto", valor: 50, valorCorrigido: 50, dataVencimento: "2026-01-01" },
  ],
};

// Exemplo da documentação (URA › Cliente – Consultar), com os campos sensíveis
const consultaDoc = {
  msg: "Contrato(s) Localizado(s)",
  contratos: [
    {
      contratoCentralSenha: "SENHA",
      servico_senha: "SERIVO_SENHA",
      servico_wifi_password: "WIFI-SECRETA",
      servico_login: "SERVICO_LOGIN",
      contratoStatus: 1,
      contratoStatusDisplay: " Ativo ",
      cpfCnpj: "248.386.290-01",
      planointernet: "Plano 150 Mega",
      razaoSocial: "CLIENTE TESTE",
      endereco_logradouro: "RUA A",
      endereco_numero: 1,
      endereco_bairro: "CENTRO",
      endereco_cidade: "CIDADE",
      contratoTitulosAReceber: 2,
      contratoValorAberto: 119.13,
      contratoId: 1302,
    },
    // Mesmo contrato repetido (outro serviço): vira um só
    { contratoId: 1302, cpfCnpj: CPF, contratoStatus: 1 },
    // Outro CPF: fora
    { contratoId: 5000, cpfCnpj: "111.444.777-35", contratoStatus: 1 },
  ],
};

test("sgp: permissões da equipe", () => {
  assert.equal(can("admin", "sgp.view"), true);
  assert.equal(can("atendente", "sgp.view"), true);
  assert.equal(can("atendente", "sgp.link"), true);
  assert.equal(can(null, "sgp.link"), false);
});

test("sgp: valores em centavos e documentos", () => {
  assert.equal(toCents(15.0), 1500);
  assert.equal(toCents("104.13"), 10413);
  assert.equal(toCents("9,99"), 999);
  assert.equal(toCents(0.1 + 0.2), 30);
  assert.equal(toCents(""), null);
  assert.equal(toCents("abc"), null);
  assert.equal(toCents(-1), null);
  assert.equal(sameDocument("248.386.290-01", "24838629001"), true);
  assert.equal(sameDocument("", ""), false);
  assert.equal(sameDocument("123", "123"), false);
  assert.equal(sameDocument("11144477735", CPF), false);
});

test("sgp: situação das faturas", () => {
  assert.equal(normalizeInvoiceStatus("aberto"), "OPEN");
  assert.equal(normalizeInvoiceStatus("Gerado"), "OPEN");
  assert.equal(normalizeInvoiceStatus("Pago"), "PAID");
  assert.equal(normalizeInvoiceStatus("cancelado"), "CANCELLED");
  assert.equal(normalizeInvoiceStatus("???"), "OTHER");
  assert.equal(normalizeInvoiceStatus(null), "OTHER");
});

test("sgp: faturas só do contrato E do CPF do cliente", () => {
  const { invoices, discarded } = parseInvoices(titulosDoc, { contractId: 1302, document: CPF }, BASE);
  assert.deepEqual(invoices.map((i) => i.id), [16085, 16090]);
  assert.equal(discarded, 3);

  const [a, b] = invoices;
  assert.equal(a.amountCents, 1500);
  assert.equal(a.totalCents, 1500);
  assert.equal(a.dueDate, "2026-02-16");
  assert.equal(a.paidDate, null);
  assert.equal(a.status, "OPEN");
  assert.equal(a.boletoUrl, "https://demo.sgp.net.br/boleto/3047-WUYKEGPDH1/");
  assert.equal(a.paymentPageUrl, "https://demo.sgp.net.br/public/pagamento/3047-WUYKEGPDH1/");
  assert.equal(a.pixCode, null);
  assert.equal(a.digitableLine, null);

  assert.equal(b.totalCents, 10413);
  assert.equal(b.boletoUrl, null, "link de outro site é descartado");
  assert.equal(b.pixCode, PIX);
  assert.equal(b.digitableLine, "00491.23409 00123.410003 22152.510008 6 79460000010413");

  // Outro dono: nada
  assert.equal(parseInvoices(titulosDoc, { contractId: 1302, document: "11144477735" }, BASE).invoices.length, 1);
  assert.equal(parseInvoices(titulosDoc, { contractId: 1, document: CPF }, BASE).invoices.length, 0);
  // Respostas estranhas não quebram
  assert.deepEqual(parseInvoices(null, { contractId: 1302, document: CPF }, BASE), { invoices: [], discarded: 0 });
  assert.deepEqual(parseInvoices({ titulos: "x" }, { contractId: 1302, document: CPF }, BASE), { invoices: [], discarded: 0 });
});

test("sgp: só paga fatura conferida e em aberto", () => {
  const { invoices } = parseInvoices(titulosDoc, { contractId: 1302, document: CPF }, BASE);
  assert.equal(findPayableInvoice(invoices, 16085)?.id, 16085);
  assert.equal(findPayableInvoice(invoices, 99999), null, "fatura de outro cliente");
  assert.equal(findPayableInvoice(invoices, 12345), null);
  const paid = invoices.map((i) => ({ ...i, status: "PAID" as const }));
  assert.equal(findPayableInvoice(paid, 16085), null);
});

test("sgp: ordem e vencidas", () => {
  const { invoices } = parseInvoices(titulosDoc, { contractId: 1302, document: CPF }, BASE);
  assert.deepEqual(sortByDueDate(invoices).map((i) => i.id), [16090, 16085]);
  assert.deepEqual(sortByDueDate(invoices, "desc").map((i) => i.id), [16085, 16090]);
  assert.equal(isOverdue({ dueDate: "2026-02-16", status: "OPEN" }, "2026-02-16"), false, "vence hoje não é vencida");
  assert.equal(isOverdue({ dueDate: "2026-02-16", status: "OPEN" }, "2026-02-17"), true);
  assert.equal(isOverdue({ dueDate: "2026-02-16", status: "PAID" }, "2026-03-01"), false);
  assert.equal(todayIn("America/Campo_Grande", new Date("2026-12-07T02:30:00Z")), "2026-12-06");
});

test("sgp: links só https e do mesmo endereço do SGP", () => {
  assert.equal(safeSgpUrl("/boleto/1-ABC/", BASE), "https://demo.sgp.net.br/boleto/1-ABC/");
  assert.equal(safeSgpUrl("https://demo.sgp.net.br/x", BASE), "https://demo.sgp.net.br/x");
  assert.equal(safeSgpUrl("http://demo.sgp.net.br/x", BASE), null);
  assert.equal(safeSgpUrl("https://evil.com/x", BASE), null);
  assert.equal(safeSgpUrl("javascript:alert(1)", BASE), null);
  assert.equal(safeSgpUrl("//evil.com/x", BASE), null);
  assert.equal(safeSgpUrl("https://user:pw@demo.sgp.net.br/x", BASE), null);
  assert.equal(safeSgpUrl("", BASE), null);
  assert.equal(safeSgpUrl(null, BASE), null);
});

test("sgp: código PIX", () => {
  assert.equal(isPixCode(PIX), true);
  assert.equal(isPixCode("000201"), false);
  assert.equal(isPixCode("https://x"), false);
  assert.equal(extractPixCode({ status: 1, msg: "Dados do Pix", pix: PIX }), PIX);
  assert.equal(extractPixCode({ dados: { qr: { emv: PIX } } }), PIX);
  assert.equal(extractPixCode([{ x: 1 }, { codigoPix: PIX }]), PIX);
  assert.equal(extractPixCode({ status: 0, msg: "Pix indisponível" }), null);
  assert.equal(extractPixCode("<html>"), null);
  assert.equal(extractPixCode({ a: { b: { c: { d: { e: { f: PIX } } } } } }), null, "não desce além de 4 níveis");
});

test("sgp: contratos só do CPF, sem campos sensíveis", () => {
  const contracts = parseContracts(consultaDoc, CPF);
  assert.equal(contracts.length, 1);
  const [c] = contracts;
  assert.equal(c.contractId, 1302);
  assert.equal(c.statusLabel, "Ativo");
  assert.equal(c.planName, "Plano 150 Mega");
  assert.equal(c.openCount, 2);
  assert.equal(c.openAmountCents, 11913);
  assert.equal(c.number, "1");
  const serialized = JSON.stringify(contracts);
  for (const secret of ["SENHA", "SERIVO_SENHA", "WIFI-SECRETA", "SERVICO_LOGIN"]) {
    assert.equal(serialized.includes(secret), false, `vazou ${secret}`);
  }
  assert.deepEqual(parseContracts({}, CPF), []);
  assert.deepEqual(parseContracts(consultaDoc, "11144477735").map((x) => x.contractId), [5000]);
});

test("sgp: regras do vínculo", () => {
  const contracts = [{ contractId: 1302 }];
  assert.deepEqual(checkSgpLink({ currentContractId: null, requestedContractId: 1302, contractsOfCustomer: contracts }), { ok: true });
  assert.equal(checkSgpLink({ currentContractId: null, requestedContractId: 5000, contractsOfCustomer: contracts }).ok, false);
  assert.equal(checkSgpLink({ currentContractId: 1302, requestedContractId: 1302, contractsOfCustomer: contracts }).ok, false);
  assert.equal(checkSgpLink({ currentContractId: 77, requestedContractId: 1302, contractsOfCustomer: contracts }).ok, false);
});
