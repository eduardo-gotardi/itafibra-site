import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { cache } from "react";

import { createSessionClient } from "@/server/supabase/server-client";

import { CUSTOMER_LOGIN_PATH } from "./schemas";

export type CustomerSummary = {
  id: string;
  fullName: string;
  email: string;
  mustChangePassword: boolean;
};

export type SessionContext = {
  supabase: SupabaseClient;
  userId: string;
  /** E-mail da conta de acesso (do token verificado) */
  authEmail: string | null;
  /** null quando a conta não tem cadastro de cliente (ex.: conta da equipe) */
  customer: CustomerSummary | null;
};

export type CustomerContext = SessionContext & { customer: CustomerSummary };

/**
 * Lê e VERIFICA a sessão (getClaims valida a assinatura do token) e busca o
 * cadastro do cliente pela RLS. Memorizado por requisição.
 */
export const getSessionContext = cache(async (): Promise<SessionContext | null> => {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || !userId) return null;

  const { data: row, error: rowError } = await supabase
    .from("customers")
    .select("id, full_name, email, must_change_password")
    .eq("user_id", userId)
    .maybeSingle();
  if (rowError) throw new Error(`customers: ${rowError.code ?? "unknown"}`);

  const email = data.claims.email;
  return {
    supabase,
    userId,
    authEmail: typeof email === "string" ? email : null,
    customer: row
      ? {
          id: row.id as string,
          fullName: row.full_name as string,
          email: row.email as string,
          mustChangePassword: row.must_change_password as boolean,
        }
      : null,
  };
});

/**
 * Guarda de páginas e ações: exige sessão válida e cadastro de cliente.
 * Com senha provisória, só a tela de troca de senha fica liberada.
 */
export async function requireCustomer(options: { allowPendingPasswordChange?: boolean } = {}): Promise<CustomerContext> {
  const context = await getSessionContext();
  if (!context) redirect(CUSTOMER_LOGIN_PATH);
  if (!context.customer) redirect("/area-do-cliente/sem-cadastro");
  if (context.customer.mustChangePassword && !options.allowPendingPasswordChange) {
    redirect("/area-do-cliente/trocar-senha");
  }
  return context as CustomerContext;
}
