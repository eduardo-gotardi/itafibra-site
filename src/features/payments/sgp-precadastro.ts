/**
 * Regras puras do envio de um pedido aprovado ao SGP (pré-cadastro com
 * ativação = cliente + contrato). Sem rede e sem banco: testável.
 *
 * O que a demo do SGP mostrou (e estas regras seguem):
 *  - toda resposta "Pre-cadastro criado com sucesso" vem com HTTP 200, até
 *    quando o contrato NÃO foi criado. Sucesso = veio new_contrato_id;
 *  - sem login PPPoE o SGP cria só o cliente, sem contrato;
 *  - CPF já cadastrado: HTTP 402 "Já existe um cliente com o CPF informado";
 *  - login repetido: HTTP 400 "Login x já existe" (nada é criado);
 *  - new_cliente_error traz uma linha crua do banco do SGP: nunca exibir/logar.
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function positiveInt(value: unknown): number | null {
  const n = typeof value === "string" && /^\d{1,10}$/.test(value.trim()) ? Number(value) : value;
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0 ? n : null;
}

function str(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/* --------------------------------- Login --------------------------------- */

const CONNECTORS = new Set(["da", "de", "do", "das", "dos", "e", "di", "du"]);

/**
 * Login PPPoE no padrão nome.sobrenome (primeiro nome + último sobrenome),
 * minúsculo e sem acento. A partir da 2ª tentativa acrescenta o número
 * (joao.silva2, joao.silva3…), para quando o login já existe no SGP.
 */
export function buildPppoeLogin(fullName: string, attempt = 1): string {
  const words = fullName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !CONNECTORS.has(w));
  if (words.length === 0) return "";
  const first = words[0].slice(0, 20);
  const last = words.length > 1 ? words[words.length - 1].slice(0, 20) : "";
  const base = last ? `${first}.${last}` : first;
  return attempt > 1 ? `${base}${attempt}` : base;
}

/* -------------------------------- Listas -------------------------------- */

export type SgpPlanOption = { id: number; name: string; priceCents: number | null };

/** Planos de internet do SGP, em ordem alfabética. */
export function parseSgpPlans(json: unknown): SgpPlanOption[] {
  if (!Array.isArray(json)) return [];
  const out = new Map<number, SgpPlanOption>();
  for (const raw of json) {
    if (!isRecord(raw)) continue;
    const id = positiveInt(raw.id);
    const name = str(raw.descricao, 160);
    if (!id || !name || out.has(id)) continue;
    if (typeof raw.tipo === "string" && raw.tipo.toLowerCase() !== "internet") continue;
    const price = typeof raw.valor === "number" && Number.isFinite(raw.valor) && raw.valor >= 0 ? Math.round(raw.valor * 100) : null;
    out.set(id, { id, name, priceCents: price });
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true }));
}

/** ID do vencimento do SGP para um dia do mês (ou null se o SGP não tiver esse dia). */
export function findDueDayId(json: unknown, day: number): number | null {
  if (!Array.isArray(json)) return null;
  for (const raw of json) {
    if (isRecord(raw) && positiveInt(raw.dia) === day) return positiveInt(raw.id);
  }
  return null;
}

/* ------------------------------- Envio ---------------------------------- */

export type PrecadastroConfig = {
  /** Forma de cobrança (obrigatória para o SGP efetivar o cadastro) */
  billingMethodId: number;
  portadorId: number | null;
  popId: number | null;
  sellerId: number | null;
};

export type PrecadastroInput = {
  protocol: string | null;
  fullName: string;
  cpf: string;
  rg: string | null;
  /** AAAA-MM-DD */
  birthDate: string;
  phone: string;
  email: string;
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
  sgpPlanId: number;
  dueDayId: number;
  login: string;
  /** Senha do PPPoE (gerada; não fica guardada no site) */
  serviceSecret: string;
  wifi: { ssid: string; password: string } | null;
};

/** Texto da observação do cliente no SGP (pedido do site + dados do Wi-Fi). */
export function buildObservation(input: Pick<PrecadastroInput, "protocol" | "wifi">): string {
  const parts = [`Cadastro enviado pelo site ITAFIBRA${input.protocol ? ` (pedido ${input.protocol})` : ""}.`];
  if (input.wifi) parts.push(`Wi-Fi escolhido pelo cliente: rede "${input.wifi.ssid}", senha "${input.wifi.password}".`);
  return parts.join(" ");
}

/** Campos do POST /api/precadastro/F. Sem OS de instalação. */
export function buildPrecadastroFields(input: PrecadastroInput, config: PrecadastroConfig): Record<string, string | number> {
  const number = /^\d{1,9}$/.test(input.address.number.trim()) ? Number(input.address.number.trim()) : null;
  const complement = [number === null && input.address.number.trim() ? `Nº ${input.address.number.trim()}` : "", input.address.complement ?? ""]
    .filter(Boolean)
    .join(" · ");

  const fields: Record<string, string | number> = {
    nome: input.fullName,
    cpfcnpj: input.cpf.replace(/\D/g, ""),
    email: input.email,
    celular: input.phone.replace(/\D/g, ""),
    datanasc: input.birthDate,
    logradouro: input.address.street,
    bairro: input.address.district,
    cidade: input.address.city,
    uf: input.address.state,
    cep: input.address.cep.replace(/\D/g, ""),
    pais: "BR",
    plano_id: input.sgpPlanId,
    vencimento_id: input.dueDayId,
    formacobranca_id: config.billingMethodId,
    login: input.login,
    senha: input.serviceSecret,
    observacao: buildObservation(input),
    precadastro_ativar: 1,
  };
  if (number !== null) fields.numero = number;
  if (complement) fields.complemento = complement.slice(0, 120);
  if (input.address.reference) fields.pontoreferencia = input.address.reference.slice(0, 200);
  if (input.rg) fields.rg = input.rg;
  if (config.portadorId) fields.portador_id = config.portadorId;
  if (config.popId) fields.pop_id = config.popId;
  if (config.sellerId) fields.vendedor_id = config.sellerId;
  return fields;
}

export type PrecadastroOutcome =
  | { kind: "contract"; contractId: number; clientId: number | null; precadastroId: number | null }
  | { kind: "client-only"; clientId: number | null; precadastroId: number | null }
  | { kind: "cpf-exists" }
  | { kind: "login-exists" }
  | { kind: "rejected"; status: number }
  | { kind: "invalid" };

/** Interpreta a resposta do pré-cadastro lendo só os números (nunca o texto cru). */
export function interpretPrecadastro(status: number, json: unknown): PrecadastroOutcome {
  if (!isRecord(json)) return status >= 400 ? { kind: "rejected", status } : { kind: "invalid" };

  if (status >= 400) {
    const message = `${str(json.message, 300)} ${str(json.error, 300)}`.toLowerCase();
    if (/login .* j[aá] existe/.test(message)) return { kind: "login-exists" };
    if (/j[aá] existe um cliente com o cpf/.test(message)) return { kind: "cpf-exists" };
    return { kind: "rejected", status };
  }

  const precadastroId = positiveInt(json.precadastro_id);
  const clientId = positiveInt(json.new_cliente_id);
  const contractId = positiveInt(json.new_contrato_id);
  if (contractId) return { kind: "contract", contractId, clientId, precadastroId };
  if (precadastroId || clientId) return { kind: "client-only", clientId, precadastroId };
  return { kind: "invalid" };
}
