import "server-only";

import type { CustomerContext } from "./session";
import type { SupportCategory } from "./schemas";

/**
 * Leituras da área do cliente. Sempre pelo cliente da SESSÃO (chave
 * publishable), então a RLS do banco garante que só venham dados do
 * próprio cliente; o filtro explícito por customer_id é defesa extra.
 */

export type SubscriptionStatus = "AGUARDANDO_INSTALACAO" | "ATIVA" | "SUSPENSA" | "CANCELADA";

export const subscriptionStatusLabels: Record<SubscriptionStatus, string> = {
  AGUARDANDO_INSTALACAO: "Aguardando instalação",
  ATIVA: "Ativa",
  SUSPENSA: "Suspensa",
  CANCELADA: "Cancelada",
};

export type SupportStatus = "ABERTO" | "EM_ATENDIMENTO" | "AGUARDANDO_CLIENTE" | "RESOLVIDO" | "FECHADO";

export const supportStatusLabels: Record<SupportStatus, string> = {
  ABERTO: "Aberta",
  EM_ATENDIMENTO: "Em atendimento",
  AGUARDANDO_CLIENTE: "Aguardando você",
  RESOLVIDO: "Resolvida",
  FECHADO: "Encerrada",
};

export type CustomerDetails = {
  fullName: string;
  cpf: string;
  rg: string | null;
  birthDate: string;
  phone: string;
  email: string;
  createdAt: string;
};

export type SubscriptionView = {
  id: string;
  status: SubscriptionStatus;
  planName: string;
  speedMbps: number | null;
  monthlyPriceCents: number;
  dueDay: number;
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
  /** null = Wi-Fi ainda não cadastrado (ex.: cliente importado do SGP) */
  wifiSsid: string | null;
  installedAt: string | null;
  createdAt: string;
};

export type SupportRequestView = {
  id: string;
  protocol: string;
  category: SupportCategory;
  subject: string;
  description: string;
  status: SupportStatus;
  subscriptionId: string | null;
  /** Resposta curta da equipe (Fase 6) */
  staffReply: string | null;
  staffReplyAt: string | null;
  createdAt: string;
  updatedAt: string;
};

function fail(table: string, error: { code?: string } | null): never {
  throw new Error(`${table}: ${error?.code ?? "unknown"}`);
}

export async function getCustomerDetails(ctx: CustomerContext): Promise<CustomerDetails> {
  const { data, error } = await ctx.supabase
    .from("customers")
    .select("full_name, cpf, rg, birth_date, phone, email, created_at")
    .eq("id", ctx.customer.id)
    .single();
  if (error || !data) fail("customers", error);
  return {
    fullName: data.full_name,
    cpf: data.cpf,
    rg: data.rg,
    birthDate: data.birth_date,
    phone: data.phone,
    email: data.email,
    createdAt: data.created_at,
  };
}

export async function getSubscriptions(ctx: CustomerContext): Promise<SubscriptionView[]> {
  const { data, error } = await ctx.supabase
    .from("subscriptions")
    .select(
      "id, status, plan_name, plan_speed_mbps, monthly_price_cents, due_day, cep, state, city, district, street, number, complement, reference, wifi_ssid, installed_at, created_at",
    )
    .eq("customer_id", ctx.customer.id)
    .order("created_at", { ascending: true });
  if (error) fail("subscriptions", error);
  return (data ?? []).map((row) => ({
    id: row.id,
    status: row.status,
    planName: row.plan_name,
    speedMbps: row.plan_speed_mbps,
    monthlyPriceCents: row.monthly_price_cents,
    dueDay: row.due_day,
    address: {
      cep: row.cep,
      state: row.state,
      city: row.city,
      district: row.district,
      street: row.street,
      number: row.number,
      complement: row.complement,
      reference: row.reference,
    },
    wifiSsid: row.wifi_ssid,
    installedAt: row.installed_at,
    createdAt: row.created_at,
  }));
}

export async function getSupportRequests(ctx: CustomerContext, limit = 50): Promise<SupportRequestView[]> {
  const { data, error } = await ctx.supabase
    .from("support_requests")
    .select("id, protocol, category, subject, description, status, subscription_id, staff_reply, staff_reply_at, created_at, updated_at")
    .eq("customer_id", ctx.customer.id)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) fail("support_requests", error);
  return (data ?? []).map((row) => ({
    id: row.id,
    protocol: row.protocol,
    category: row.category,
    subject: row.subject,
    description: row.description,
    status: row.status,
    subscriptionId: row.subscription_id,
    staffReply: row.staff_reply,
    staffReplyAt: row.staff_reply_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

/** Uma linha de endereço para exibição. */
export function addressLine(a: SubscriptionView["address"]): string {
  const main = `${a.street}, ${a.number}${a.complement ? ` – ${a.complement}` : ""}`;
  return `${main} · ${a.district} · ${a.city}/${a.state}`;
}

export const subscriptionTone: Record<SubscriptionStatus, "info" | "success" | "warning" | "neutral"> = {
  AGUARDANDO_INSTALACAO: "info",
  ATIVA: "success",
  SUSPENSA: "warning",
  CANCELADA: "neutral",
};

export const supportTone: Record<SupportStatus, "info" | "success" | "warning" | "neutral"> = {
  ABERTO: "info",
  EM_ATENDIMENTO: "info",
  AGUARDANDO_CLIENTE: "warning",
  RESOLVIDO: "success",
  FECHADO: "neutral",
};

export const OPEN_SUPPORT: readonly SupportStatus[] = ["ABERTO", "EM_ATENDIMENTO", "AGUARDANDO_CLIENTE"];
