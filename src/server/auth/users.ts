import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Operações em contas de acesso (Supabase Auth) com a chave service_role.
 * Sem "server-only" para poder ser usado também pelos scripts.
 */

/** Marca gravada em app_metadata (não editável pelo usuário) nas contas que o sistema cria. */
export type AccountOrigin = "approval" | "staff";

export type AuthUserSummary = { id: string; origin: AccountOrigin | null };

export async function findAuthUserByEmail(db: SupabaseClient, email: string): Promise<AuthUserSummary | null> {
  const wanted = email.trim().toLowerCase();
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`auth.listUsers: ${error.code ?? error.name}`);
    const found = data.users.find((u) => u.email?.toLowerCase() === wanted);
    if (found) {
      const origin = found.app_metadata?.itafibra_origin;
      return { id: found.id, origin: origin === "approval" || origin === "staff" ? origin : null };
    }
    if (data.users.length < 200) return null;
  }
  return null;
}

export async function createAuthUser(
  db: SupabaseClient,
  input: { email: string; password: string; fullName: string; origin: AccountOrigin },
): Promise<string> {
  const { data, error } = await db.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: { full_name: input.fullName },
    app_metadata: { itafibra_origin: input.origin },
  });
  if (error || !data.user) throw new Error(`auth.createUser: ${error?.code ?? error?.name ?? "sem usuário"}`);
  return data.user.id;
}

export async function setAuthUserPassword(db: SupabaseClient, userId: string, password: string): Promise<void> {
  const { error } = await db.auth.admin.updateUserById(userId, { password });
  if (error) throw new Error(`auth.updateUser: ${error.code ?? error.name}`);
}

export async function setAuthUserEmail(db: SupabaseClient, userId: string, email: string): Promise<void> {
  const { error } = await db.auth.admin.updateUserById(userId, { email, email_confirm: true });
  if (error) throw new Error(`auth.updateUser: ${error.code ?? error.name}`);
}

/** Bloqueia (ou libera) o login. Bloqueio longo = conta desativada. */
export async function setAuthUserBlocked(db: SupabaseClient, userId: string, blocked: boolean): Promise<void> {
  const { error } = await db.auth.admin.updateUserById(userId, { ban_duration: blocked ? "876000h" : "none" });
  if (error) throw new Error(`auth.updateUser: ${error.code ?? error.name}`);
}
