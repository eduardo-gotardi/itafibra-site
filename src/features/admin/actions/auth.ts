"use server";

import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { fieldErrorsOf, loginSchema, newPasswordSchema } from "@/features/customer-area/schemas";
import { rateLimit } from "@/server/rate-limit";
import { getAdminClient } from "@/server/supabase/admin-client";
import { supabasePublicEnv } from "@/server/supabase/env";
import { createSessionClient } from "@/server/supabase/server-client";

import { ADMIN_HOME, ADMIN_LOGIN_PATH } from "../schemas";
import { requireStaff } from "../session";

export type AdminFormState =
  | { error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> }
  | undefined;

async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

function logError(where: string, error: unknown) {
  console.error(`[admin] ${where}: ${(error as Error)?.name ?? "Error"}`);
}

const GENERIC = "E-mail ou senha incorretos.";

export async function staffSignInAction(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const typedEmail = String(formData.get("email") ?? "").slice(0, 254);
  const fail = (state: NonNullable<AdminFormState>): AdminFormState => ({ ...state, values: { email: typedEmail } });

  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return fail({ fieldErrors: fieldErrorsOf(parsed.error) });

  const ip = await clientIp();
  if (
    !rateLimit(`staff-login-ip:${ip}`, 20, 10 * 60_000).allowed ||
    !rateLimit(`staff-login-email:${parsed.data.email}`, 6, 10 * 60_000).allowed
  ) {
    return fail({ error: "Muitas tentativas. Aguarde alguns minutos e tente de novo." });
  }

  try {
    const supabase = await createSessionClient();
    const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error) {
      if (error.code === "invalid_credentials" || error.code === "user_banned") return fail({ error: GENERIC });
      logError("login", error);
      return fail({ error: "Não foi possível entrar agora. Tente novamente em instantes." });
    }

    // Só contas da equipe ativas entram no painel; as demais recebem a mesma
    // mensagem genérica (não revelamos se o e-mail existe) e saem.
    const { data: profile, error: profileError } = await supabase
      .from("staff_profiles")
      .select("active")
      .eq("user_id", data.user.id)
      .maybeSingle();
    if (profileError || !profile?.active) {
      await supabase.auth.signOut();
      if (profileError) logError("login-perfil", profileError);
      return fail({ error: GENERIC });
    }
  } catch (error) {
    logError("login", error);
    return fail({ error: "Não foi possível entrar agora. Tente novamente em instantes." });
  }

  redirect(ADMIN_HOME);
}

export async function staffSignOutAction(): Promise<void> {
  try {
    const supabase = await createSessionClient();
    await supabase.auth.signOut();
  } catch (error) {
    logError("logout", error);
  }
  redirect(ADMIN_LOGIN_PATH);
}

export async function staffChangePasswordAction(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const ctx = await requireStaff({ allowPendingPasswordChange: true });
  const forced = ctx.staff.mustChangePassword;

  const parsed = newPasswordSchema.safeParse({
    currentPassword: forced ? "" : String(formData.get("currentPassword") ?? ""),
    password: String(formData.get("password") ?? ""),
    confirm: String(formData.get("confirm") ?? ""),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };

  if (!rateLimit(`staff-password:${ctx.userId}`, 6, 10 * 60_000).allowed) {
    return { error: "Muitas tentativas. Aguarde alguns minutos e tente de novo." };
  }

  if (!forced) {
    if (!parsed.data.currentPassword) return { fieldErrors: { currentPassword: "Informe a senha atual." } };
    const env = supabasePublicEnv();
    if (!env || !ctx.authEmail) return { error: "Não foi possível confirmar a senha atual." };
    const probe = createClient(env.url, env.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await probe.auth.signInWithPassword({ email: ctx.authEmail, password: parsed.data.currentPassword });
    if (error) return { fieldErrors: { currentPassword: "Senha atual incorreta." } };
    await probe.auth.signOut({ scope: "local" });
  }

  const { error } = await ctx.supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { fieldErrors: { password: "A nova senha precisa ser diferente da atual." } };
    if (error.code === "weak_password") return { fieldErrors: { password: "Senha fraca. Use uma senha mais longa e variada." } };
    logError("trocar-senha", error);
    return { error: "Não foi possível trocar a senha agora. Tente novamente." };
  }

  if (forced) {
    const { error: flagError } = await getAdminClient()
      .from("staff_profiles")
      .update({ must_change_password: false })
      .eq("user_id", ctx.userId);
    if (flagError) {
      logError("trocar-senha-flag", flagError);
      return { error: "Senha alterada, mas não foi possível liberar o acesso. Tente entrar de novo." };
    }
  }

  revalidatePath(ADMIN_HOME, "layout");
  redirect(forced ? ADMIN_HOME : `${ADMIN_HOME}/minha-conta?senha=alterada`);
}
