import "server-only";

import type { SupportStatus } from "@/features/customer-area/data";
import type { SupportCategory } from "@/features/customer-area/schemas";
import { getAdminClient } from "@/server/supabase/admin-client";

import type { SearchQuery } from "./rules";
import type { StaffContext } from "./session";
import { OPEN_SUPPORT_STATUSES } from "./support-rules";

/**
 * Leituras dos chamados de suporte. Pelo cliente da SESSÃO (a RLS deixa a
 * equipe ativa ler todos). Só os nomes da equipe vêm pela chave de serviço,
 * porque cada funcionário só lê o próprio perfil pela RLS.
 */

const PAGE_SIZE = 50;

function fail(table: string, error: { code?: string } | null): never {
  throw new Error(`${table}: ${error?.code ?? "unknown"}`);
}

function one<T>(rel: unknown): T | null {
  const value = Array.isArray(rel) ? rel[0] : rel;
  return (value as T | null) ?? null;
}

export type SupportListItem = {
  id: string;
  protocol: string;
  category: SupportCategory;
  subject: string;
  status: SupportStatus;
  createdAt: string;
  updatedAt: string;
  hasReply: boolean;
  handledBy: string | null;
  customer: { id: string; fullName: string; phone: string } | null;
};

/** Nomes da equipe por id (para "quem está cuidando"). */
export async function staffNames(ids: (string | null)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (unique.length === 0) return new Map();
  const { data, error } = await getAdminClient().from("staff_profiles").select("user_id, full_name").in("user_id", unique);
  if (error) fail("staff_profiles", error);
  return new Map((data ?? []).map((s) => [s.user_id as string, s.full_name as string]));
}

/** Ids dos clientes que batem com a busca (nome, CPF/telefone, e-mail). */
async function customerIdsFor(ctx: StaffContext, search: SearchQuery): Promise<string[] | null> {
  if (search.kind !== "name" && search.kind !== "digits" && search.kind !== "email") return null;
  let query = ctx.supabase.from("customers").select("id").limit(200);
  if (search.kind === "email") query = query.eq("email", search.value);
  else if (search.kind === "name") query = query.ilike("full_name", `%${search.value}%`);
  else query = query.or(`cpf.like.%${search.value}%,phone.like.%${search.value}%`); // só dígitos
  const { data, error } = await query;
  if (error) fail("customers", error);
  return (data ?? []).map((c) => c.id as string);
}

export async function listSupport(
  ctx: StaffContext,
  options: { statuses?: readonly SupportStatus[]; search?: SearchQuery; limit?: number } = {},
): Promise<SupportListItem[]> {
  let query = ctx.supabase
    .from("support_requests")
    .select("id, protocol, category, subject, status, created_at, updated_at, staff_reply_at, handled_by, customers(id, full_name, phone)")
    .order("created_at", { ascending: false })
    .limit(options.limit ?? PAGE_SIZE);
  if (options.statuses?.length) query = query.in("status", options.statuses as string[]);

  const search = options.search ?? { kind: "none" };
  if (search.kind === "invalid") return [];
  if (search.kind === "protocol") {
    // Só protocolos de suporte (SUP-…); protocolo de pedido não identifica chamado
    if (!search.value.startsWith("SUP-")) return [];
    query = query.eq("protocol", search.value);
  } else {
    const ids = await customerIdsFor(ctx, search);
    if (ids) {
      if (ids.length === 0) return [];
      query = query.in("customer_id", ids);
    }
  }

  const { data, error } = await query;
  if (error) fail("support_requests", error);
  return (data ?? []).map((t) => {
    const c = one<{ id: string; full_name: string; phone: string }>(t.customers);
    return {
      id: t.id,
      protocol: t.protocol,
      category: t.category,
      subject: t.subject,
      status: t.status,
      createdAt: t.created_at,
      updatedAt: t.updated_at,
      hasReply: Boolean(t.staff_reply_at),
      handledBy: t.handled_by,
      customer: c ? { id: c.id, fullName: c.full_name, phone: c.phone } : null,
    };
  });
}

export async function countSupport(ctx: StaffContext, statuses: readonly SupportStatus[]): Promise<number> {
  const { count, error } = await ctx.supabase
    .from("support_requests")
    .select("id", { count: "exact", head: true })
    .in("status", statuses as string[]);
  if (error) fail("support_requests", error);
  return count ?? 0;
}

export const countOpenSupport = (ctx: StaffContext) => countSupport(ctx, OPEN_SUPPORT_STATUSES);

export type SupportDetails = {
  id: string;
  protocol: string;
  category: SupportCategory;
  subject: string;
  description: string;
  status: SupportStatus;
  staffReply: string | null;
  staffReplyAt: string | null;
  handledBy: string | null;
  handledAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  customer: { id: string; fullName: string; phone: string; email: string } | null;
  subscription: { planName: string; street: string; number: string; district: string; city: string; state: string } | null;
};

export async function getSupport(ctx: StaffContext, protocol: string): Promise<SupportDetails | null> {
  const { data: t, error } = await ctx.supabase
    .from("support_requests")
    .select(
      "id, protocol, category, subject, description, status, staff_reply, staff_reply_at, handled_by, handled_at, closed_at, created_at, updated_at, customers(id, full_name, phone, email), subscriptions(plan_name, street, number, district, city, state)",
    )
    .eq("protocol", protocol)
    .maybeSingle();
  if (error) fail("support_requests", error);
  if (!t) return null;
  const c = one<{ id: string; full_name: string; phone: string; email: string }>(t.customers);
  const s = one<{ plan_name: string; street: string; number: string; district: string; city: string; state: string }>(
    t.subscriptions,
  );
  return {
    id: t.id,
    protocol: t.protocol,
    category: t.category,
    subject: t.subject,
    description: t.description,
    status: t.status,
    staffReply: t.staff_reply,
    staffReplyAt: t.staff_reply_at,
    handledBy: t.handled_by,
    handledAt: t.handled_at,
    closedAt: t.closed_at,
    createdAt: t.created_at,
    updatedAt: t.updated_at,
    customer: c ? { id: c.id, fullName: c.full_name, phone: c.phone, email: c.email } : null,
    subscription: s
      ? { planName: s.plan_name, street: s.street, number: s.number, district: s.district, city: s.city, state: s.state }
      : null,
  };
}
