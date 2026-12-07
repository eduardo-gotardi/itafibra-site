import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { cache } from "react";

import { createSessionClient } from "@/server/supabase/server-client";

import { can, type Permission, type StaffRole } from "./permissions";
import { ADMIN_HOME, ADMIN_LOGIN_PATH } from "./schemas";

export type StaffMember = {
  userId: string;
  fullName: string;
  role: StaffRole;
  mustChangePassword: boolean;
};

export type StaffSession = {
  supabase: SupabaseClient;
  userId: string;
  authEmail: string | null;
  /** null quando a conta não é da equipe ou está desativada */
  staff: StaffMember | null;
};

export type StaffContext = StaffSession & { staff: StaffMember };

/**
 * Lê e VERIFICA a sessão (getClaims valida a assinatura do token) e busca o
 * perfil da equipe pela RLS (cada um só enxerga a própria linha).
 */
export const getStaffSession = cache(async (): Promise<StaffSession | null> => {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || !userId) return null;

  const { data: row, error: rowError } = await supabase
    .from("staff_profiles")
    .select("user_id, full_name, role, active, must_change_password")
    .eq("user_id", userId)
    .maybeSingle();
  if (rowError) throw new Error(`staff_profiles: ${rowError.code ?? "unknown"}`);

  const email = data.claims.email;
  return {
    supabase,
    userId,
    authEmail: typeof email === "string" ? email : null,
    staff:
      row && row.active
        ? {
            userId,
            fullName: row.full_name as string,
            role: row.role as StaffRole,
            mustChangePassword: row.must_change_password as boolean,
          }
        : null,
  };
});

/**
 * Guarda das páginas e ações do painel: sessão válida + conta da equipe
 * ativa + (opcional) permissão. Com senha provisória, só a troca de senha.
 */
export async function requireStaff(
  options: { permission?: Permission; allowPendingPasswordChange?: boolean } = {},
): Promise<StaffContext> {
  const session = await getStaffSession();
  if (!session) redirect(ADMIN_LOGIN_PATH);
  if (!session.staff) redirect("/admin/sem-acesso");
  if (session.staff.mustChangePassword && !options.allowPendingPasswordChange) redirect("/admin/trocar-senha");
  if (options.permission && !can(session.staff.role, options.permission)) redirect(`${ADMIN_HOME}?aviso=sem-permissao`);
  return session as StaffContext;
}
