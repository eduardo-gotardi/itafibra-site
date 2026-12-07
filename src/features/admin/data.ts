import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { SupportStatus } from "@/features/customer-area/data";
import type { SupportCategory } from "@/features/customer-area/schemas";
import type { ServiceRequestStatus } from "@/features/hiring/types";
import type { LeadStatus } from "@/features/leads/types";
import { getAdminClient } from "@/server/supabase/admin-client";
import type { Plan } from "@/types/plan";
import { rowToPlan, type PlanRow } from "@/lib/plan-row";

import type { AuditTarget } from "./audit";
import type { StaffRole } from "./permissions";
import type { SearchQuery, SubscriptionStatus } from "./rules";
import type { StaffContext } from "./session";

/**
 * Leituras do painel. Pelo cliente da SESSÃO sempre que a RLS permite
 * (a equipe ativa lê pedidos, leads, clientes, assinaturas e suporte; a
 * senha do Wi-Fi criptografada nunca vem). Equipe e registro de atividades
 * são lidos com a chave de serviço, só depois da conferência de permissão.
 */

const PAGE_SIZE = 50;

function fail(table: string, error: { code?: string } | null): never {
  throw new Error(`${table}: ${error?.code ?? "unknown"}`);
}

/* --------------------------------- Painel --------------------------------- */

export type DashboardStats = {
  openRequests: number;
  waitingInstall: number;
  activeSubscriptions: number;
  openSupport: number;
  incompleteLeads: number;
};

async function countWhere(
  db: SupabaseClient,
  table: string,
  column: string,
  values: readonly string[],
): Promise<number> {
  const { count, error } = await db.from(table).select("id", { count: "exact", head: true }).in(column, values as string[]);
  if (error) fail(table, error);
  return count ?? 0;
}

export async function getDashboardStats(ctx: StaffContext): Promise<DashboardStats> {
  const db = ctx.supabase;
  const [openRequests, waitingInstall, activeSubscriptions, openSupport, incompleteLeads] = await Promise.all([
    countWhere(db, "service_requests", "status", ["PENDENTE", "EM_ANALISE", "CORRECAO_SOLICITADA"]),
    countWhere(db, "subscriptions", "status", ["AGUARDANDO_INSTALACAO"]),
    countWhere(db, "subscriptions", "status", ["ATIVA"]),
    countWhere(db, "support_requests", "status", ["ABERTO", "EM_ATENDIMENTO", "AGUARDANDO_CLIENTE"]),
    countWhere(db, "leads", "status", ["INCOMPLETO"]),
  ]);
  return { openRequests, waitingInstall, activeSubscriptions, openSupport, incompleteLeads };
}

/* --------------------------------- Pedidos --------------------------------- */

export type RequestListItem = {
  id: string;
  protocol: string;
  status: ServiceRequestStatus;
  fullName: string;
  phone: string;
  planName: string;
  city: string;
  createdAt: string;
};

export const OPEN_REQUEST_STATUSES: readonly ServiceRequestStatus[] = ["PENDENTE", "EM_ANALISE", "CORRECAO_SOLICITADA"];

export async function listRequests(
  ctx: StaffContext,
  options: { statuses?: readonly ServiceRequestStatus[]; search?: SearchQuery; limit?: number } = {},
): Promise<RequestListItem[]> {
  let query = ctx.supabase
    .from("service_requests")
    .select("id, protocol, status, full_name, phone, plan_name, city, created_at")
    .order("created_at", { ascending: false })
    .limit(options.limit ?? PAGE_SIZE);
  if (options.statuses?.length) query = query.in("status", options.statuses as string[]);

  const s = options.search;
  if (s?.kind === "invalid") return [];
  if (s && s.kind !== "none") {
    if (s.kind === "protocol") query = query.eq("protocol", s.value);
    else if (s.kind === "email") query = query.eq("email", s.value);
    else if (s.kind === "name") query = query.ilike("full_name", `%${s.value}%`);
    else query = query.or(`cpf.like.%${s.value}%,phone.like.%${s.value}%`); // só dígitos
  }

  const { data, error } = await query;
  if (error) fail("service_requests", error);
  return (data ?? []).map((r) => ({
    id: r.id,
    protocol: r.protocol,
    status: r.status,
    fullName: r.full_name,
    phone: r.phone,
    planName: r.plan_name,
    city: r.city,
    createdAt: r.created_at,
  }));
}

export type RequestDetails = {
  id: string;
  protocol: string;
  status: ServiceRequestStatus;
  statusNote: string | null;
  reviewedAt: string | null;
  fullName: string;
  cpf: string;
  rg: string | null;
  birthDate: string;
  phone: string;
  email: string | null;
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
  plan: { id: string; name: string; speedMbps: number | null; monthlyPriceCents: number };
  dueDay: number;
  wifiSsid: string;
  consentAcceptedAt: string;
  createdAt: string;
  updatedAt: string;
};

export async function getRequest(ctx: StaffContext, protocol: string): Promise<RequestDetails | null> {
  const { data: r, error } = await ctx.supabase
    .from("service_requests")
    .select(
      "id, protocol, status, status_note, reviewed_at, full_name, cpf, rg, birth_date, phone, email, cep, state, city, district, street, number, complement, reference, plan_id, plan_name, plan_speed_mbps, plan_monthly_price_cents, due_day, wifi_ssid, consent_accepted_at, created_at, updated_at",
    )
    .eq("protocol", protocol)
    .maybeSingle();
  if (error) fail("service_requests", error);
  if (!r) return null;
  return {
    id: r.id,
    protocol: r.protocol,
    status: r.status,
    statusNote: r.status_note,
    reviewedAt: r.reviewed_at,
    fullName: r.full_name,
    cpf: r.cpf,
    rg: r.rg,
    birthDate: r.birth_date,
    phone: r.phone,
    email: r.email,
    address: {
      cep: r.cep,
      state: r.state,
      city: r.city,
      district: r.district,
      street: r.street,
      number: r.number,
      complement: r.complement,
      reference: r.reference,
    },
    plan: { id: r.plan_id, name: r.plan_name, speedMbps: r.plan_speed_mbps, monthlyPriceCents: r.plan_monthly_price_cents },
    dueDay: r.due_day,
    wifiSsid: r.wifi_ssid,
    consentAcceptedAt: r.consent_accepted_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Cliente criado a partir do pedido (depois da aprovação). */
export async function findCustomerIdByRequest(ctx: StaffContext, requestId: string): Promise<string | null> {
  const { data, error } = await ctx.supabase
    .from("subscriptions")
    .select("customer_id")
    .eq("service_request_id", requestId)
    .maybeSingle();
  if (error) fail("subscriptions", error);
  return data?.customer_id ?? null;
}

/* ------------------------- Cadastros incompletos ------------------------- */

export type LeadItem = {
  id: string;
  status: LeadStatus;
  fullName: string;
  phone: string;
  planId: string | null;
  createdAt: string;
  updatedAt: string;
};

export async function listLeads(ctx: StaffContext, statuses: readonly LeadStatus[]): Promise<LeadItem[]> {
  const { data, error } = await ctx.supabase
    .from("leads")
    .select("id, status, full_name, phone, plan_id, created_at, updated_at")
    .in("status", statuses as string[])
    .order("updated_at", { ascending: false })
    .limit(PAGE_SIZE);
  if (error) fail("leads", error);
  return (data ?? []).map((l) => ({
    id: l.id,
    status: l.status,
    fullName: l.full_name,
    phone: l.phone,
    planId: l.plan_id,
    createdAt: l.created_at,
    updatedAt: l.updated_at,
  }));
}

/* -------------------------------- Clientes -------------------------------- */

export type CustomerListItem = {
  id: string;
  fullName: string;
  cpf: string;
  phone: string;
  email: string;
  hasAccess: boolean;
  subscriptionStatuses: SubscriptionStatus[];
  createdAt: string;
};

export type CustomerFilter = "todos" | "instalacao" | "suporte";

export async function listCustomers(
  ctx: StaffContext,
  search: SearchQuery,
  filter: CustomerFilter = "todos",
): Promise<CustomerListItem[]> {
  let query = ctx.supabase
    .from("customers")
    .select("id, full_name, cpf, phone, email, user_id, created_at, subscriptions(status)")
    .order("created_at", { ascending: false })
    .limit(PAGE_SIZE);

  if (filter !== "todos") {
    const { data: ids, error } =
      filter === "instalacao"
        ? await ctx.supabase.from("subscriptions").select("customer_id").eq("status", "AGUARDANDO_INSTALACAO").limit(500)
        : await ctx.supabase
            .from("support_requests")
            .select("customer_id")
            .in("status", ["ABERTO", "EM_ATENDIMENTO", "AGUARDANDO_CLIENTE"])
            .limit(500);
    if (error) fail(filter === "instalacao" ? "subscriptions" : "support_requests", error);
    const unique = [...new Set((ids ?? []).map((r) => r.customer_id as string))];
    if (unique.length === 0) return [];
    query = query.in("id", unique);
  }

  if (search.kind === "invalid") return [];
  else if (search.kind === "email") query = query.eq("email", search.value);
  else if (search.kind === "name") query = query.ilike("full_name", `%${search.value}%`);
  else if (search.kind === "digits") query = query.or(`cpf.like.%${search.value}%,phone.like.%${search.value}%`);
  else if (search.kind === "protocol") {
    // Protocolo do pedido de origem → cliente
    const { data: req } = await ctx.supabase.from("service_requests").select("id").eq("protocol", search.value).maybeSingle();
    if (!req) return [];
    query = query.eq("service_request_id", req.id);
  }

  const { data, error } = await query;
  if (error) fail("customers", error);
  return (data ?? []).map((c) => ({
    id: c.id,
    fullName: c.full_name,
    cpf: c.cpf,
    phone: c.phone,
    email: c.email,
    hasAccess: Boolean(c.user_id),
    subscriptionStatuses: ((c.subscriptions ?? []) as { status: SubscriptionStatus }[]).map((s) => s.status),
    createdAt: c.created_at,
  }));
}

export type CustomerFull = {
  id: string;
  userId: string | null;
  fullName: string;
  cpf: string;
  rg: string | null;
  birthDate: string;
  phone: string;
  email: string;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
  originProtocol: string | null;
  originRequestId: string | null;
};

export type AdminSubscription = {
  id: string;
  status: SubscriptionStatus;
  planName: string;
  speedMbps: number | null;
  monthlyPriceCents: number;
  dueDay: number;
  address: RequestDetails["address"];
  wifiSsid: string | null;
  installedAt: string | null;
  createdAt: string;
  originProtocol: string | null;
};

export type AdminSupportItem = {
  id: string;
  protocol: string;
  category: SupportCategory;
  subject: string;
  description: string;
  status: SupportStatus;
  createdAt: string;
};

export async function getCustomer(
  ctx: StaffContext,
  id: string,
): Promise<{ customer: CustomerFull; subscriptions: AdminSubscription[]; support: AdminSupportItem[] } | null> {
  const { data: c, error } = await ctx.supabase
    .from("customers")
    .select(
      "id, user_id, full_name, cpf, rg, birth_date, phone, email, must_change_password, created_at, updated_at, service_request_id, service_requests(protocol)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) fail("customers", error);
  if (!c) return null;

  const [subs, support] = await Promise.all([
    ctx.supabase
      .from("subscriptions")
      .select(
        "id, status, plan_name, plan_speed_mbps, monthly_price_cents, due_day, cep, state, city, district, street, number, complement, reference, wifi_ssid, installed_at, created_at, service_requests(protocol)",
      )
      .eq("customer_id", id)
      .order("created_at", { ascending: true }),
    ctx.supabase
      .from("support_requests")
      .select("id, protocol, category, subject, description, status, created_at")
      .eq("customer_id", id)
      .order("created_at", { ascending: false })
      .limit(PAGE_SIZE),
  ]);
  if (subs.error) fail("subscriptions", subs.error);
  if (support.error) fail("support_requests", support.error);

  const protocolOf = (rel: unknown): string | null => {
    const value = Array.isArray(rel) ? rel[0] : rel;
    return (value as { protocol?: string } | null)?.protocol ?? null;
  };

  return {
    customer: {
      id: c.id,
      userId: c.user_id,
      fullName: c.full_name,
      cpf: c.cpf,
      rg: c.rg,
      birthDate: c.birth_date,
      phone: c.phone,
      email: c.email,
      mustChangePassword: c.must_change_password,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
      originProtocol: protocolOf(c.service_requests),
      originRequestId: c.service_request_id ?? null,
    },
    subscriptions: (subs.data ?? []).map((s) => ({
      id: s.id,
      status: s.status,
      planName: s.plan_name,
      speedMbps: s.plan_speed_mbps,
      monthlyPriceCents: s.monthly_price_cents,
      dueDay: s.due_day,
      address: {
        cep: s.cep,
        state: s.state,
        city: s.city,
        district: s.district,
        street: s.street,
        number: s.number,
        complement: s.complement,
        reference: s.reference,
      },
      wifiSsid: s.wifi_ssid,
      installedAt: s.installed_at,
      createdAt: s.created_at,
      originProtocol: protocolOf(s.service_requests),
    })),
    support: (support.data ?? []).map((t) => ({
      id: t.id,
      protocol: t.protocol,
      category: t.category,
      subject: t.subject,
      description: t.description,
      status: t.status,
      createdAt: t.created_at,
    })),
  };
}

/* --------------------------------- Planos --------------------------------- */

const PLAN_COLUMNS =
  "id, slug, name, category, speed_mbps, monthly_price_cents, description, benefits, featured, featured_label, status, sort_order";

export async function listPlansForAdmin(ctx: StaffContext): Promise<Plan[]> {
  const { data, error } = await ctx.supabase.from("plans").select(PLAN_COLUMNS).order("sort_order");
  if (error) fail("plans", error);
  return (data ?? []).map((row) => rowToPlan(row as PlanRow));
}

export async function getPlanForAdmin(ctx: StaffContext, id: string): Promise<Plan | null> {
  const { data, error } = await ctx.supabase.from("plans").select(PLAN_COLUMNS).eq("id", id).maybeSingle();
  if (error) fail("plans", error);
  return data ? rowToPlan(data as PlanRow) : null;
}

/* ------------------------- Equipe (chave de serviço) ------------------------- */

export type StaffListItem = {
  userId: string;
  fullName: string;
  email: string | null;
  role: StaffRole;
  active: boolean;
  mustChangePassword: boolean;
  createdAt: string;
};

/** Chamar só depois de conferir a permissão "staff.manage". */
export async function listStaff(): Promise<StaffListItem[]> {
  const { data, error } = await getAdminClient()
    .from("staff_profiles")
    .select("user_id, full_name, email, role, active, must_change_password, created_at")
    .order("full_name");
  if (error) fail("staff_profiles", error);
  return (data ?? []).map((s) => ({
    userId: s.user_id,
    fullName: s.full_name,
    email: s.email,
    role: s.role,
    active: s.active,
    mustChangePassword: s.must_change_password,
    createdAt: s.created_at,
  }));
}

/* ------------------------- Registro de atividades ------------------------- */

export type AuditItem = {
  id: number;
  actorName: string;
  action: string;
  targetType: AuditTarget;
  targetId: string | null;
  targetLabel: string | null;
  details: Record<string, unknown>;
  createdAt: string;
};

function toAuditItem(a: Record<string, unknown>): AuditItem {
  return {
    id: a.id as number,
    actorName: a.actor_name as string,
    action: a.action as string,
    targetType: a.target_type as AuditTarget,
    targetId: (a.target_id as string | null) ?? null,
    targetLabel: (a.target_label as string | null) ?? null,
    details: (a.details as Record<string, unknown>) ?? {},
    createdAt: a.created_at as string,
  };
}

/** Chamar só depois de conferir a permissão "audit.view". */
export async function listAudit(limit = 100): Promise<AuditItem[]> {
  const { data, error } = await getAdminClient()
    .from("staff_audit_log")
    .select("id, actor_name, action, target_type, target_id, target_label, details, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) fail("staff_audit_log", error);
  return (data ?? []).map(toAuditItem);
}

/** Histórico de um registro (pedido, cliente…), visível para a equipe que o atende. */
export async function listTargetHistory(targets: { type: AuditTarget; id: string }[]): Promise<AuditItem[]> {
  if (targets.length === 0) return [];
  const db = getAdminClient();
  const results = await Promise.all(
    targets.map((t) =>
      db
        .from("staff_audit_log")
        .select("id, actor_name, action, target_type, target_id, target_label, details, created_at")
        .eq("target_type", t.type)
        .eq("target_id", t.id)
        .order("created_at", { ascending: false })
        .limit(30),
    ),
  );
  const items: AuditItem[] = [];
  for (const r of results) {
    if (r.error) fail("staff_audit_log", r.error);
    items.push(...(r.data ?? []).map(toAuditItem));
  }
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
