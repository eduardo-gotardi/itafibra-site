import "server-only";

/**
 * Cliente do SGP (somente servidor). Autenticação por token da aplicação
 * (campos "app" e "token"), que fica só no .env.local.
 *
 * Só existem as chamadas abaixo: consultar cliente, listar faturas, gerar
 * o PIX de uma fatura e, no envio de um pedido aprovado, listar planos e
 * vencimentos e criar o pré-cadastro. De propósito NÃO há uma função
 * genérica para "chamar qualquer rota": baixa, cancelamento, estorno,
 * geração de títulos e ordens de serviço do SGP ficam inalcançáveis.
 *
 * Nada do corpo das respostas vai para o log (elas trazem dados pessoais e
 * senhas); em caso de erro, só o tipo do problema.
 */

export type SgpErrorKind = "not_configured" | "timeout" | "network" | "auth" | "http" | "invalid_response";

export class SgpError extends Error {
  constructor(readonly kind: SgpErrorKind, readonly status?: number) {
    super(`sgp:${kind}${status ? `:${status}` : ""}`);
    this.name = "SgpError";
  }
}

export type SgpConfig = { baseUrl: string; app: string; token: string };

const TIMEOUT_MS = 12_000;

/** Lê a configuração. Endereço precisa ser https (http só para localhost). */
export function sgpConfig(): SgpConfig | null {
  const rawUrl = process.env.SGP_URL?.trim();
  const app = process.env.SGP_APP?.trim();
  const token = process.env.SGP_TOKEN?.trim();
  if (!rawUrl || !app || !token) return null;
  try {
    const url = new URL(rawUrl);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) return null;
    if (url.username || url.password || url.search || url.hash) return null;
    return { baseUrl: url.toString().replace(/\/+$/, ""), app, token };
  } catch {
    return null;
  }
}

export function isSgpConfigured(): boolean {
  return sgpConfig() !== null;
}

type RawResponse = { status: number; json: unknown };

/**
 * POST com app/token. `accept` lista status de erro cujo corpo interessa
 * (ex.: 400/402 do pré-cadastro, que explicam a recusa); os demais viram SgpError.
 */
async function request(path: string, fields: Record<string, string | number>, accept: readonly number[] = []): Promise<RawResponse> {
  const config = sgpConfig();
  if (!config) throw new SgpError("not_configured");

  const body = new FormData();
  body.set("app", config.app);
  body.set("token", config.token);
  for (const [key, value] of Object.entries(fields)) body.set(key, String(value));

  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}${path}`, {
      method: "POST",
      body,
      headers: { Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    const name = (error as Error)?.name;
    throw new SgpError(name === "TimeoutError" || name === "AbortError" ? "timeout" : "network");
  }

  if (response.status === 401 || response.status === 403) throw new SgpError("auth", response.status);
  if (!response.ok && !accept.includes(response.status)) throw new SgpError("http", response.status);

  const text = await response.text();
  try {
    return { status: response.status, json: JSON.parse(text) as unknown };
  } catch {
    throw new SgpError("invalid_response", response.status);
  }
}

async function post(path: string, fields: Record<string, string | number>): Promise<unknown> {
  return (await request(path, fields)).json;
}

function positive(n: number): number {
  if (!Number.isSafeInteger(n) || n <= 0) throw new SgpError("invalid_response");
  return n;
}

/** Contratos de um CPF/CNPJ (resposta bruta; passar por parseContracts). */
export async function sgpConsultarCliente(document: string): Promise<unknown> {
  const digits = document.replace(/\D/g, "");
  if (digits.length !== 11 && digits.length !== 14) throw new SgpError("invalid_response");
  return post("/api/ura/consultacliente/", { cpfcnpj: digits });
}

/** Faturas de UM contrato (resposta bruta; passar por parseInvoices). */
export async function sgpListarTitulos(options: {
  contractId: number;
  status: "abertos" | "pagos";
  invoiceId?: number;
  limit: number;
}): Promise<unknown> {
  const fields: Record<string, string | number> = {
    contrato: positive(options.contractId),
    status: options.status,
    limit: Math.min(Math.max(1, Math.trunc(options.limit)), 100),
    ordenar: options.status === "pagos" ? "data_pagamento" : "data_vencimento",
    ordenar_ordem: options.status === "pagos" ? "desc" : "asc",
  };
  if (options.invoiceId !== undefined) fields.titulo_id = positive(options.invoiceId);
  return post("/api/ura/titulos/", fields);
}

/** Gera (ou devolve o já gerado) PIX de uma fatura. Resposta bruta; passar por extractPixCode. */
export async function sgpGerarPix(contractId: number, invoiceId: number): Promise<unknown> {
  return post(`/api/ura/pagamento/pix/${positive(invoiceId)}`, { contrato: positive(contractId) });
}

/** Planos cadastrados no SGP (resposta bruta; passar por parseSgpPlans). */
export async function sgpListarPlanos(): Promise<unknown> {
  return post("/api/precadastro/plano/list", {});
}

/** Dias de vencimento do SGP (resposta bruta; passar por findDueDayId). */
export async function sgpListarVencimentos(): Promise<unknown> {
  return post("/api/precadastro/vencimento/list", {});
}

/**
 * Cria o pré-cadastro de pessoa física (e, com precadastro_ativar, o cliente e
 * o contrato). Devolve status + corpo também nas recusas 400/402, que dizem o
 * motivo (login ou CPF já existentes). Passar por interpretPrecadastro.
 */
export async function sgpCriarPreCadastro(fields: Record<string, string | number>): Promise<RawResponse> {
  return request("/api/precadastro/F", fields, [400, 402, 409, 422]);
}

/** Só o tipo do erro, para log. */
export function sgpErrorKind(error: unknown): string {
  return error instanceof SgpError ? error.message : ((error as Error)?.name ?? "Error");
}
