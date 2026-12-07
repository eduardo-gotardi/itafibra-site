/**
 * Regras puras da integração com o SGP: leitura das respostas da API,
 * conferência de posse das faturas e limpeza de links. Sem acesso à rede,
 * para poder ser testado com os exemplos da documentação.
 *
 * Princípios:
 *  - Lista branca de campos: das respostas do SGP só saem os campos usados
 *    aqui. A consulta de cliente traz senhas (Central, serviço, Wi-Fi) que
 *    NUNCA podem chegar às telas, aos logs ou às mensagens de erro.
 *  - Na dúvida, não mostra: fatura sem contrato ou CPF conferível é descartada.
 */

export type InvoiceStatus = "OPEN" | "PAID" | "CANCELLED" | "OTHER";

export type Invoice = {
  id: number;
  contractId: number;
  documentNumber: string | null;
  status: InvoiceStatus;
  /** Valor original, em centavos */
  amountCents: number;
  /** Valor a pagar hoje (com juros/multa ou desconto), em centavos */
  totalCents: number;
  /** AAAA-MM-DD */
  dueDate: string;
  /** AAAA-MM-DD */
  paidDate: string | null;
  boletoUrl: string | null;
  paymentPageUrl: string | null;
  digitableLine: string | null;
  /** PIX copia e cola já gerado pelo SGP (pode estar vazio) */
  pixCode: string | null;
};

export type SgpContract = {
  contractId: number;
  customerName: string;
  /** Só dígitos */
  document: string;
  statusCode: number | null;
  statusLabel: string;
  planName: string;
  city: string;
  district: string;
  street: string;
  number: string;
  /** Títulos a receber, segundo o SGP (pode faltar) */
  openCount: number | null;
  openAmountCents: number | null;
};

/* ------------------------------- Utilidades ------------------------------- */

export function onlyDigits(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value).replace(/\D/g, "") : "";
}

/** Mesmo CPF/CNPJ, ignorando pontuação. Vazio nunca confere. */
export function sameDocument(a: unknown, b: unknown): boolean {
  const x = onlyDigits(a);
  const y = onlyDigits(b);
  return x.length >= 11 && x === y;
}

/** Reais (número ou texto "9.99") → centavos. Inválido → null. */
export function toCents(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(",", "."));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

function positiveInt(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function str(value: unknown, max = 200): string {
  return typeof value === "string" ? value.trim().slice(0, max) : typeof value === "number" ? String(value) : "";
}

function isoDate(value: unknown): string | null {
  const s = str(value, 30);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeInvoiceStatus(value: unknown): InvoiceStatus {
  const s = str(value, 40).toLowerCase();
  if (s.startsWith("abert") || s === "gerado") return "OPEN";
  if (s.startsWith("pag") || s === "liquidado") return "PAID";
  if (s.startsWith("cancel")) return "CANCELLED";
  return "OTHER";
}

/* --------------------------------- Links --------------------------------- */

/**
 * Link vindo do SGP → só se for https e do MESMO endereço do SGP
 * configurado (aceita caminho relativo). Qualquer outra coisa é descartada.
 */
export function safeSgpUrl(raw: unknown, sgpBaseUrl: string): string | null {
  const value = str(raw, 600);
  if (!value) return null;
  try {
    const base = new URL(sgpBaseUrl);
    const url = new URL(value, base);
    if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocalHost(base.hostname))) return null;
    if (url.origin !== base.origin) return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

/* ------------------------------- Faturas -------------------------------- */

export type InvoiceParseResult = {
  invoices: Invoice[];
  /** Quantas vieram do SGP mas foram descartadas (contrato/CPF não conferem ou dados inválidos) */
  discarded: number;
};

/**
 * Resposta de /api/ura/titulos/ → faturas DO CONTRATO e DO CPF informados.
 * Fatura sem contrato ou sem CPF na resposta é descartada (falha fechada).
 */
export function parseInvoices(
  json: unknown,
  owner: { contractId: number; document: string },
  sgpBaseUrl: string,
): InvoiceParseResult {
  const list = isRecord(json) && Array.isArray(json.titulos) ? json.titulos : null;
  if (!list) return { invoices: [], discarded: 0 };

  const invoices: Invoice[] = [];
  let discarded = 0;
  for (const raw of list) {
    if (!isRecord(raw)) {
      discarded++;
      continue;
    }
    const id = positiveInt(raw.id);
    const contractId = positiveInt(raw.clienteContrato);
    const amount = toCents(raw.valor);
    const total = toCents(raw.valorCorrigido) ?? amount;
    const dueDate = isoDate(raw.dataVencimento);
    const owned = contractId === owner.contractId && sameDocument(raw.clienteCpfcnpj, owner.document);
    if (!id || !owned || amount === null || total === null || !dueDate) {
      discarded++;
      continue;
    }
    const pix = str(raw.codigoPix, 2000);
    invoices.push({
      id,
      contractId,
      documentNumber: str(raw.numeroDocumento, 40) || null,
      status: normalizeInvoiceStatus(raw.status),
      amountCents: amount,
      totalCents: total,
      dueDate,
      paidDate: isoDate(raw.dataPagamento),
      boletoUrl: safeSgpUrl(raw.link, sgpBaseUrl),
      paymentPageUrl: safeSgpUrl(raw.link_cobranca, sgpBaseUrl),
      digitableLine: str(raw.linhaDigitavel, 80).replace(/[^\d. ]/g, "") || null,
      pixCode: isPixCode(pix) ? pix : null,
    });
  }
  return { invoices, discarded };
}

/** Em aberto primeiro pelo vencimento mais antigo. */
export function sortByDueDate(invoices: Invoice[], order: "asc" | "desc" = "asc"): Invoice[] {
  const sign = order === "asc" ? 1 : -1;
  return [...invoices].sort((a, b) => sign * a.dueDate.localeCompare(b.dueDate) || a.id - b.id);
}

/** Vencida = vencimento antes de hoje (hoje no fuso da operação, AAAA-MM-DD). */
export function isOverdue(invoice: Pick<Invoice, "dueDate" | "status">, today: string): boolean {
  return invoice.status === "OPEN" && invoice.dueDate < today;
}

/**
 * A fatura pedida pode ser paga? Só se estiver na lista já filtrada por
 * contrato/CPF e continuar em aberto.
 */
export function findPayableInvoice(invoices: Invoice[], invoiceId: number): Invoice | null {
  return invoices.find((i) => i.id === invoiceId && i.status === "OPEN") ?? null;
}

/* --------------------------------- PIX ---------------------------------- */

/** Código PIX "copia e cola" (padrão EMV do Banco Central). */
export function isPixCode(value: unknown): value is string {
  return typeof value === "string" && /^000201[\x20-\x7E]{20,1000}$/.test(value.trim());
}

/**
 * Procura o código PIX na resposta do SGP. A resposta de
 * /api/ura/pagamento/pix/{id} não está documentada; aceita o código em
 * qualquer campo (ex.: { "pix": "000201…" }), sem seguir mais de 4 níveis.
 */
export function extractPixCode(json: unknown, depth = 0): string | null {
  if (depth > 4) return null;
  if (isPixCode(json)) return json.trim();
  if (Array.isArray(json)) {
    for (const item of json) {
      const found = extractPixCode(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (isRecord(json)) {
    for (const value of Object.values(json)) {
      const found = extractPixCode(value, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

/* ------------------------------- Contratos ------------------------------- */

/**
 * Resposta de /api/ura/consultacliente/ → contratos do CPF informado.
 * Só os campos da lista branca; contratos repetidos (um por serviço) viram um.
 */
export function parseContracts(json: unknown, document: string): SgpContract[] {
  const list = isRecord(json) && Array.isArray(json.contratos) ? json.contratos : [];
  const byId = new Map<number, SgpContract>();
  for (const raw of list) {
    if (!isRecord(raw)) continue;
    const contractId = positiveInt(raw.contratoId);
    if (!contractId || byId.has(contractId)) continue;
    if (!sameDocument(raw.cpfCnpj, document)) continue;
    byId.set(contractId, {
      contractId,
      customerName: str(raw.razaoSocial, 120),
      document: onlyDigits(raw.cpfCnpj),
      statusCode: positiveInt(raw.contratoStatus),
      statusLabel: str(raw.contratoStatusDisplay, 60) || "—",
      planName: str(raw.planointernet, 120) || str(raw.servico_plano, 120) || "—",
      city: str(raw.endereco_cidade, 80),
      district: str(raw.endereco_bairro, 80),
      street: str(raw.endereco_logradouro, 120),
      number: str(raw.endereco_numero, 20),
      openCount: typeof raw.contratoTitulosAReceber === "number" ? raw.contratoTitulosAReceber : null,
      openAmountCents: toCents(raw.contratoValorAberto),
    });
  }
  return [...byId.values()].sort((a, b) => a.contractId - b.contractId);
}

/** Dados do SGP para pré-preencher a importação (a equipe confere e corrige). */
export type SgpImportPrefill = {
  contractId: number;
  statusLabel: string;
  statusCode: number | null;
  planName: string;
  fullName: string;
  /** DD/MM/AAAA (formato do formulário) ou vazio */
  birthDate: string;
  /** Só dígitos (DDD + número) ou vazio */
  phone: string;
  email: string;
  cep: string;
  state: string;
  city: string;
  district: string;
  street: string;
  number: string;
  complement: string;
  reference: string;
  wifiSsid: string;
};

function firstString(list: unknown): string {
  return Array.isArray(list) ? (list.map((x) => str(x, 254)).find(Boolean) ?? "") : "";
}

/** Celular primeiro; só aceita DDD + 8/9 dígitos. */
function pickPhone(raw: Record<string, unknown>): string {
  const all = [
    ...(Array.isArray(raw.telefones) ? raw.telefones : []),
    ...(Array.isArray(raw.telefones_cargos) ? raw.telefones_cargos.map((t) => (isRecord(t) ? t.contato : null)) : []),
  ]
    .map(onlyDigits)
    .map((d) => (d.length > 11 && d.startsWith("55") ? d.slice(2) : d))
    .filter((d) => d.length === 10 || d.length === 11);
  return all.find((d) => d.length === 11) ?? all[0] ?? "";
}

/**
 * Resposta de /api/ura/consultacliente/ → dados para importar os contratos
 * do CPF. Lista branca: senhas de Central, serviço e Wi-Fi nunca saem daqui.
 */
export function parseImportCandidates(json: unknown, document: string): SgpImportPrefill[] {
  const list = isRecord(json) && Array.isArray(json.contratos) ? json.contratos : [];
  const byId = new Map<number, SgpImportPrefill>();
  for (const raw of list) {
    if (!isRecord(raw)) continue;
    const contractId = positiveInt(raw.contratoId);
    if (!contractId || byId.has(contractId) || !sameDocument(raw.cpfCnpj, document)) continue;
    const birth = isoDate(raw.dataNascimento);
    const email = firstString(raw.emails).toLowerCase();
    byId.set(contractId, {
      contractId,
      statusLabel: str(raw.contratoStatusDisplay, 60) || "—",
      statusCode: positiveInt(raw.contratoStatus),
      planName: str(raw.planointernet, 120) || str(raw.servico_plano, 120),
      fullName: str(raw.razaoSocial, 120).replace(/\s+/g, " "),
      birthDate: birth ? `${birth.slice(8, 10)}/${birth.slice(5, 7)}/${birth.slice(0, 4)}` : "",
      phone: pickPhone(raw),
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "",
      cep: onlyDigits(raw.endereco_cep).slice(0, 8),
      state: str(raw.endereco_uf, 2).toUpperCase(),
      city: str(raw.endereco_cidade, 80),
      district: str(raw.endereco_bairro, 80),
      street: str(raw.endereco_logradouro, 120),
      number: str(raw.endereco_numero, 10),
      complement: str(raw.endereco_complemento, 60),
      reference: str(raw.endereco_pontoreferencia, 120),
      wifiSsid: str(raw.servico_wifi_ssid, 32),
    });
  }
  return [...byId.values()].sort((a, b) => a.contractId - b.contractId);
}

/** Plano do site com a mesma velocidade do plano do SGP ("100 mega" → 100 Mbps). */
export function guessPlanId(sgpPlanName: string, plans: { id: string; speedMbps: number | null; available: boolean }[]): string {
  const match = /(\d{1,5})\s*(mb|mega|mbps|m\b)/i.exec(sgpPlanName);
  if (!match) return "";
  const speed = Number(match[1]);
  const same = plans.filter((p) => p.speedMbps === speed);
  return (same.find((p) => p.available) ?? same[0])?.id ?? "";
}

/**
 * Pode ligar a assinatura a este contrato? O contrato precisa ter vindo da
 * consulta pelo CPF do cliente (lista já filtrada por parseContracts).
 */
export function checkSgpLink(input: {
  currentContractId: number | null;
  requestedContractId: number;
  contractsOfCustomer: Pick<SgpContract, "contractId">[];
}): { ok: true } | { ok: false; message: string } {
  if (input.currentContractId === input.requestedContractId) {
    return { ok: false, message: "Esta assinatura já está ligada a este contrato." };
  }
  if (input.currentContractId !== null) {
    return { ok: false, message: "Esta assinatura já está ligada a outro contrato. Desvincule primeiro." };
  }
  if (!input.contractsOfCustomer.some((c) => c.contractId === input.requestedContractId)) {
    return { ok: false, message: "Este contrato não aparece no SGP com o CPF deste cliente." };
  }
  return { ok: true };
}

/** Tom do selo da situação do contrato no SGP (1 ativo, 3 cancelado, 4 suspenso…). */
export function contractTone(statusCode: number | null): "success" | "warning" | "neutral" | "info" {
  if (statusCode === 1 || statusCode === 7) return "success";
  if (statusCode === 4) return "warning";
  if (statusCode === 2 || statusCode === 3 || statusCode === 5) return "neutral";
  return "info";
}

/** "AAAA-MM-DD" de hoje no fuso informado. */
export function todayIn(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return parts; // en-CA já sai como AAAA-MM-DD
}
