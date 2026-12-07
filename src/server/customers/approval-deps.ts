import type { SupabaseClient } from "@supabase/supabase-js";

import type { ApprovalDeps } from "@/features/customers/approve-service-request";
import { generateTemporaryPassword } from "@/server/auth/temporary-password";
import { createAuthUser, findAuthUserByEmail, setAuthUserPassword } from "@/server/auth/users";
import { toServiceRequest, type ServiceRequestRow } from "@/server/service-requests/row-mapping";

/**
 * Dependências reais (Supabase, chave service_role) da regra de aprovação.
 * Compartilhadas entre o painel e o script. Sem "server-only" por causa do script.
 */

function check<T>(where: string, result: { data: T; error: { code?: string; message: string } | null }): T {
  if (result.error) throw new Error(`${where}: ${result.error.code ?? result.error.message}`);
  return result.data;
}

function checkRow<T>(where: string, result: { data: T; error: { code?: string; message: string } | null }): NonNullable<T> {
  const data = check(where, result);
  if (data === null || data === undefined) throw new Error(`${where}: nenhuma linha retornada`);
  return data;
}

export function supabaseApprovalDeps(db: SupabaseClient, options: { reviewerId?: string | null } = {}): ApprovalDeps {
  return {
    findRequestByProtocol: async (protocol) => {
      const row = check(
        "service_requests",
        await db.from("service_requests").select("*").eq("protocol", protocol).maybeSingle(),
      );
      return row ? toServiceRequest(row as ServiceRequestRow) : null;
    },
    findAuthUserByEmail: (email) => findAuthUserByEmail(db, email),
    createAuthUser: ({ email, password, fullName }) => createAuthUser(db, { email, password, fullName, origin: "approval" }),
    setAuthUserPassword: (userId, password) => setAuthUserPassword(db, userId, password),
    findCustomerByCpf: async (cpf) => {
      const row = check("customers", await db.from("customers").select("id, user_id").eq("cpf", cpf).maybeSingle());
      return row ? { id: row.id as string, userId: (row.user_id as string | null) ?? null } : null;
    },
    findCustomerByUserId: async (userId) => {
      const row = check("customers", await db.from("customers").select("id, cpf").eq("user_id", userId).maybeSingle());
      return row ? { id: row.id as string, cpf: row.cpf as string } : null;
    },
    insertCustomer: async (row) => {
      const data = checkRow("customers", await db.from("customers").insert(row).select("id").single());
      return data.id as string;
    },
    linkCustomerUser: async (customerId, userId) => {
      check(
        "customers",
        await db.from("customers").update({ user_id: userId, must_change_password: true }).eq("id", customerId),
      );
    },
    findSubscriptionByRequest: async (requestId) => {
      const row = check(
        "subscriptions",
        await db.from("subscriptions").select("id").eq("service_request_id", requestId).maybeSingle(),
      );
      return row ? (row.id as string) : null;
    },
    insertSubscription: async (row) => {
      const data = checkRow("subscriptions", await db.from("subscriptions").insert(row).select("id").single());
      return data.id as string;
    },
    markRequestApproved: async (requestId) => {
      const update: Record<string, unknown> = { status: "APROVADA" };
      if (options.reviewerId !== undefined) {
        update.reviewed_by = options.reviewerId;
        update.reviewed_at = new Date().toISOString();
      }
      check("service_requests", await db.from("service_requests").update(update).eq("id", requestId));
    },
    generatePassword: generateTemporaryPassword,
  };
}
