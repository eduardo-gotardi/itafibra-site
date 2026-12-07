import type { ServiceRequestStatus } from "@/features/hiring/types";
import type { LeadStatus } from "@/features/leads/types";

import { can, type StaffRole } from "./permissions";

/**
 * Regras de negócio do painel, sem dependência de framework ou banco
 * (testadas em tests/admin.test.ts).
 */

/* ------------------------- Pedidos de contratação ------------------------- */

export const requestStatusLabels: Record<ServiceRequestStatus, string> = {
  PENDENTE: "Novo",
  EM_ANALISE: "Em análise",
  CORRECAO_SOLICITADA: "Aguardando correção",
  APROVADA: "Aprovado",
  REJEITADA: "Recusado",
  CANCELADA: "Cancelado",
};

export const requestStatusTone: Record<ServiceRequestStatus, "info" | "warning" | "success" | "danger" | "neutral"> = {
  PENDENTE: "info",
  EM_ANALISE: "info",
  CORRECAO_SOLICITADA: "warning",
  APROVADA: "success",
  REJEITADA: "danger",
  CANCELADA: "neutral",
};

/** Decisões manuais (a aprovação tem ação própria, que cria o acesso do cliente). */
export type RequestDecision = "EM_ANALISE" | "CORRECAO_SOLICITADA" | "REJEITADA" | "CANCELADA";

const REQUEST_TRANSITIONS: Record<ServiceRequestStatus, readonly RequestDecision[]> = {
  PENDENTE: ["EM_ANALISE", "CORRECAO_SOLICITADA", "REJEITADA", "CANCELADA"],
  EM_ANALISE: ["CORRECAO_SOLICITADA", "REJEITADA", "CANCELADA"],
  CORRECAO_SOLICITADA: ["EM_ANALISE", "REJEITADA", "CANCELADA"],
  APROVADA: [],
  REJEITADA: [],
  CANCELADA: [],
};

export function allowedRequestDecisions(status: ServiceRequestStatus): readonly RequestDecision[] {
  return REQUEST_TRANSITIONS[status];
}

export function canApproveRequest(status: ServiceRequestStatus): boolean {
  return status === "PENDENTE" || status === "EM_ANALISE" || status === "CORRECAO_SOLICITADA";
}

/** Recusar, cancelar ou pedir correção exige explicar o motivo. */
export function decisionNeedsNote(decision: RequestDecision): boolean {
  return decision !== "EM_ANALISE";
}

/* ------------------------- Cadastros incompletos ------------------------- */

export const leadStatusLabels: Record<LeadStatus, string> = {
  INCOMPLETO: "Não concluído",
  CONTATADO: "Contatado",
  DESCARTADO: "Descartado",
  CONVERTIDO: "Virou pedido",
};

/** A equipe só marca contato/descarte; "convertido" é automático. */
export function canSetLeadStatus(from: LeadStatus, to: LeadStatus): boolean {
  if (from === "CONVERTIDO") return false;
  if (to === "CONVERTIDO" || to === from) return false;
  return true;
}

/* -------------------------------- Assinaturas -------------------------------- */

export type SubscriptionStatus = "AGUARDANDO_INSTALACAO" | "ATIVA" | "SUSPENSA" | "CANCELADA";

const SUBSCRIPTION_TRANSITIONS: Record<SubscriptionStatus, readonly SubscriptionStatus[]> = {
  AGUARDANDO_INSTALACAO: ["ATIVA", "CANCELADA"],
  ATIVA: ["SUSPENSA", "CANCELADA"],
  SUSPENSA: ["ATIVA", "CANCELADA"],
  CANCELADA: [],
};

export function allowedSubscriptionStatuses(from: SubscriptionStatus): readonly SubscriptionStatus[] {
  return SUBSCRIPTION_TRANSITIONS[from];
}

export const subscriptionActionLabels: Record<SubscriptionStatus, string> = {
  ATIVA: "Marcar como instalada / ativa",
  SUSPENSA: "Suspender",
  CANCELADA: "Cancelar assinatura",
  AGUARDANDO_INSTALACAO: "Aguardando instalação",
};

/* ------------------------------ Dados do cliente ------------------------------ */

export type CustomerEditable = {
  fullName: string;
  phone: string;
  rg: string | null;
  cpf: string;
  birthDate: string;
  email: string;
};

const BASIC_FIELDS = ["fullName", "phone", "rg"] as const;
const IDENTITY_FIELDS = ["cpf", "birthDate", "email"] as const;

export const customerFieldLabels: Record<keyof CustomerEditable, string> = {
  fullName: "nome",
  phone: "telefone",
  rg: "RG",
  cpf: "CPF",
  birthDate: "data de nascimento",
  email: "e-mail de login",
};

/**
 * Compara o cadastro atual com o enviado e separa o que mudou. Campos de
 * identidade (CPF, nascimento, e-mail) só podem mudar com a permissão de
 * administrador — a regra vale no servidor, não apenas na tela.
 */
export function planCustomerUpdate(
  current: CustomerEditable,
  next: CustomerEditable,
  role: StaffRole,
): { changes: Partial<CustomerEditable>; forbidden: (keyof CustomerEditable)[] } {
  const changes: Partial<CustomerEditable> = {};
  const forbidden: (keyof CustomerEditable)[] = [];
  for (const field of [...BASIC_FIELDS, ...IDENTITY_FIELDS]) {
    if ((current[field] ?? null) === (next[field] ?? null)) continue;
    const allowed = (IDENTITY_FIELDS as readonly string[]).includes(field)
      ? can(role, "customers.edit-identity")
      : can(role, "customers.edit-basic");
    if (allowed) (changes as Record<string, unknown>)[field] = next[field];
    else forbidden.push(field);
  }
  return { changes, forbidden };
}

/* ---------------------------------- Busca ---------------------------------- */

export type SearchQuery =
  | { kind: "none" }
  /** Texto digitado em formato não reconhecido: a lista fica vazia, não completa */
  | { kind: "invalid" }
  | { kind: "protocol"; value: string }
  /** Só dígitos (CPF ou telefone, inteiro ou parte) */
  | { kind: "digits"; value: string }
  | { kind: "email"; value: string }
  | { kind: "name"; value: string };

/**
 * Interpreta o texto da busca pelo formato, para montar filtros seguros
 * (sem colar o texto do usuário dentro de expressões do PostgREST).
 */
export function parseSearch(raw: string | null | undefined): SearchQuery {
  const text = (raw ?? "").trim().slice(0, 80);
  if (!text) return { kind: "none" };
  const upper = text.toUpperCase();
  if (/^(ITF|SUP)-\d{8}-[A-Z0-9]{6}$/.test(upper)) return { kind: "protocol", value: upper };
  if (text.includes("@")) {
    const email = text.toLowerCase();
    return /^[a-z0-9.@+_-]+$/.test(email) ? { kind: "email", value: email } : { kind: "invalid" };
  }
  if (/^[\d\s.\-()/]+$/.test(text)) {
    const digits = text.replace(/\D/g, "");
    return digits.length >= 3 ? { kind: "digits", value: digits } : { kind: "invalid" };
  }
  // Nome: só letras, espaços, apóstrofo, ponto e hífen (sem curingas do LIKE)
  const name = text.replace(/\s+/g, " ");
  return name.length >= 2 && /^[\p{L} '.-]+$/u.test(name) ? { kind: "name", value: name } : { kind: "invalid" };
}

export const INVALID_SEARCH_MESSAGE =
  "Busca não reconhecida. Use nome, CPF, telefone, e-mail completo ou protocolo (ITF-…).";

export function emptySearchMessage(search: SearchQuery, emptyList: string): string {
  if (search.kind === "none") return emptyList;
  if (search.kind === "invalid") return INVALID_SEARCH_MESSAGE;
  return "Nada encontrado para essa busca.";
}
