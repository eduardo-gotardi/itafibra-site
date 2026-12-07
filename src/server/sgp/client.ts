import "server-only";

/**
 * Cliente do SGP (somente servidor). Autenticação por token da aplicação
 * (campos "app" e "token"), que fica só no .env.local.
 *
 * Só existem as chamadas abaixo: consultar cliente, listar faturas e gerar
 * o PIX de uma fatura. De propósito NÃO há uma função genérica para "chamar
 * qualquer rota": baixa, cancelamento, estorno, geração de títulos e ordens
 * de serviço do SGP ficam inalcançáveis por este site.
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

async function post(path: string, fields: Record<string, string | number>): Promise<unknown> {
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
  if (!response.ok) throw new SgpError("http", response.status);

  const text = await response.text();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new SgpError("invalid_response", response.status);
  }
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

/** Só o tipo do erro, para log. */
export function sgpErrorKind(error: unknown): string {
  return error instanceof SgpError ? error.message : ((error as Error)?.name ?? "Error");
}
