"use server";

import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { generateProtocol } from "@/features/hiring/protocol";
import { decryptSecret } from "@/server/crypto/secret-box";
import { rateLimit } from "@/server/rate-limit";
import { getAdminClient } from "@/server/supabase/admin-client";
import { supabasePublicEnv } from "@/server/supabase/env";
import { createSessionClient } from "@/server/supabase/server-client";

import { createSupportRequest, type CreateSupportResult } from "./create-support-request";
import {
  CUSTOMER_AREA_HOME,
  CUSTOMER_LOGIN_PATH,
  fieldErrorsOf,
  loginSchema,
  newPasswordSchema,
  safeNextPath,
} from "./schemas";
import { requireCustomer } from "./session";

export type FormState =
  | { error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> }
  | undefined;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

function logError(where: string, error: unknown) {
  // Somente o tipo do erro: nada de e-mail, senha ou dados pessoais nos logs.
  console.error(`[area-do-cliente] ${where}: ${(error as Error)?.name ?? "Error"}`);
}

/* ------------------------------- Login ------------------------------- */

export async function signInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const typedEmail = String(formData.get("email") ?? "").slice(0, 254);
  const fail = (state: NonNullable<FormState>): FormState => ({ ...state, values: { email: typedEmail } });

  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return fail({ fieldErrors: fieldErrorsOf(parsed.error) });

  const ip = await clientIp();
  if (
    !rateLimit(`login-ip:${ip}`, 20, 10 * 60_000).allowed ||
    !rateLimit(`login-email:${parsed.data.email}`, 8, 10 * 60_000).allowed
  ) {
    return fail({ error: "Muitas tentativas. Aguarde alguns minutos e tente de novo." });
  }

  try {
    const supabase = await createSessionClient();
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error) {
      if (error.code === "invalid_credentials") return fail({ error: "E-mail ou senha incorretos." });
      if (error.code === "email_not_confirmed") return fail({ error: "Conta ainda não confirmada. Fale com a equipe." });
      logError("login", error);
      return fail({ error: "Não foi possível entrar agora. Tente novamente em instantes." });
    }
  } catch (error) {
    logError("login", error);
    return fail({ error: "Não foi possível entrar agora. Tente novamente em instantes." });
  }

  redirect(safeNextPath(formData.get("next")));
}

export async function signOutAction(): Promise<void> {
  try {
    const supabase = await createSessionClient();
    await supabase.auth.signOut();
  } catch (error) {
    logError("logout", error);
  }
  redirect(CUSTOMER_LOGIN_PATH);
}

/* --------------------------- Troca de senha --------------------------- */

export async function changePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const context = await requireCustomer({ allowPendingPasswordChange: true });
  const forced = context.customer.mustChangePassword;

  const parsed = newPasswordSchema.safeParse({
    currentPassword: forced ? "" : String(formData.get("currentPassword") ?? ""),
    password: String(formData.get("password") ?? ""),
    confirm: String(formData.get("confirm") ?? ""),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };

  if (!rateLimit(`password:${context.userId}`, 6, 10 * 60_000).allowed) {
    return { error: "Muitas tentativas. Aguarde alguns minutos e tente de novo." };
  }

  // Troca voluntária: confirma a senha atual num cliente isolado (sem tocar nos cookies)
  if (!forced) {
    if (!parsed.data.currentPassword) return { fieldErrors: { currentPassword: "Informe a senha atual." } };
    const env = supabasePublicEnv();
    if (!env || !context.authEmail) return { error: "Não foi possível confirmar a senha atual." };
    const probe = createClient(env.url, env.publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await probe.auth.signInWithPassword({
      email: context.authEmail,
      password: parsed.data.currentPassword,
    });
    if (error) return { fieldErrors: { currentPassword: "Senha atual incorreta." } };
    await probe.auth.signOut({ scope: "local" });
  }

  const { error } = await context.supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { fieldErrors: { password: "A nova senha precisa ser diferente da atual." } };
    if (error.code === "weak_password") return { fieldErrors: { password: "Senha fraca. Use uma senha mais longa e variada." } };
    logError("trocar-senha", error);
    return { error: "Não foi possível trocar a senha agora. Tente novamente." };
  }

  if (forced) {
    const { error: flagError } = await getAdminClient()
      .from("customers")
      .update({ must_change_password: false })
      .eq("id", context.customer.id);
    if (flagError) {
      logError("trocar-senha-flag", flagError);
      return { error: "Senha alterada, mas não foi possível liberar o acesso. Fale com a equipe." };
    }
  }

  revalidatePath(CUSTOMER_AREA_HOME, "layout");
  redirect(forced ? CUSTOMER_AREA_HOME : `${CUSTOMER_AREA_HOME}/dados?senha=alterada`);
}

/* ------------------------------- Wi-Fi ------------------------------- */

export type RevealResult = { ok: true; password: string } | { ok: false; message: string };

export async function revealWifiPasswordAction(subscriptionId: string): Promise<RevealResult> {
  const context = await requireCustomer();
  if (typeof subscriptionId !== "string" || !UUID.test(subscriptionId)) {
    return { ok: false, message: "Instalação não encontrada." };
  }
  if (!rateLimit(`wifi:${context.userId}`, 10, 10 * 60_000).allowed) {
    return { ok: false, message: "Muitas consultas seguidas. Aguarde alguns minutos." };
  }

  try {
    // Posse conferida pela RLS (cliente da sessão) E pelo filtro explícito do cliente.
    const { data: owned, error: ownError } = await context.supabase
      .from("subscriptions")
      .select("id")
      .eq("id", subscriptionId)
      .eq("customer_id", context.customer.id)
      .maybeSingle();
    if (ownError) throw ownError;
    if (!owned) return { ok: false, message: "Instalação não encontrada." };

    const { data, error } = await getAdminClient()
      .from("subscriptions")
      .select("wifi_password_encrypted")
      .eq("id", owned.id)
      .eq("customer_id", context.customer.id)
      .single();
    if (error || !data) throw error ?? new Error("not found");
    if (!data.wifi_password_encrypted) return { ok: false, message: "O Wi-Fi ainda não foi cadastrado. Fale com a equipe." };

    return { ok: true, password: decryptSecret(data.wifi_password_encrypted as string) };
  } catch (error) {
    logError("wifi", error);
    return { ok: false, message: "Não foi possível mostrar a senha agora. Tente novamente." };
  }
}

/* ------------------------------ Suporte ------------------------------ */

export type SupportFormState = (CreateSupportResult & { values?: Record<string, string> }) | undefined;

export async function createSupportRequestAction(_prev: SupportFormState, formData: FormData): Promise<SupportFormState> {
  const context = await requireCustomer();

  if (!rateLimit(`support:${context.userId}`, 5, 60 * 60_000).allowed) {
    return {
      ok: false,
      code: "unavailable",
      message: "Você abriu várias solicitações seguidas. Aguarde um pouco ou fale conosco pelo WhatsApp.",
    };
  }

  const raw = {
    category: String(formData.get("category") ?? ""),
    subject: String(formData.get("subject") ?? "").slice(0, 120),
    description: String(formData.get("description") ?? "").slice(0, 2000),
    subscriptionId: String(formData.get("subscriptionId") ?? ""),
  };

  try {
    const admin = getAdminClient();
    const result = await createSupportRequest(
      raw,
      {
        customerId: context.customer.id,
        ownsSubscription: async (id) => {
          const { data } = await context.supabase
            .from("subscriptions")
            .select("id")
            .eq("id", id)
            .eq("customer_id", context.customer.id)
            .maybeSingle();
          return Boolean(data);
        },
        insert: async (row) => {
          const { error } = await admin.from("support_requests").insert(row);
          if (!error) return "ok";
          if (error.code === "23505") return "duplicate-protocol";
          throw error;
        },
        generateProtocol: () => generateProtocol(new Date(), "SUP"),
      },
    );
    if (result.ok) {
      revalidatePath(CUSTOMER_AREA_HOME, "layout");
      return result;
    }
    // Devolve o que foi digitado para o formulário não perder o texto.
    return { ...result, values: raw };
  } catch (error) {
    logError("suporte", error);
    return {
      ok: false,
      code: "unavailable",
      message: "Não foi possível registrar agora. Tente novamente em instantes.",
      values: raw,
    };
  }
}
