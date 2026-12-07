"use server";

import { revalidatePath } from "next/cache";

import { fieldErrorsOf } from "@/features/customer-area/schemas";
import { decryptSecret } from "@/server/crypto/secret-box";
import { generateTemporaryPassword } from "@/server/auth/temporary-password";
import { findAuthUserByEmail, setAuthUserEmail, setAuthUserPassword } from "@/server/auth/users";
import { rateLimit } from "@/server/rate-limit";
import { getAdminClient } from "@/server/supabase/admin-client";

import { DENIED, logAdminError, staffFor, text, UNAVAILABLE, type ActionResult, type ActionState } from "../action-utils";
import { recordAudit, recordAuditSafely } from "../audit";
import {
  allowedSubscriptionStatuses,
  customerFieldLabels,
  planCustomerUpdate,
  type CustomerEditable,
  type SubscriptionStatus,
} from "../rules";
import { customerUpdateSchema, subscriptionStatusSchema } from "../schemas";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const FIELDS = ["fullName", "cpf", "rg", "birthDate", "phone", "email"] as const;

/** Corrige dados do cliente. CPF, nascimento e e-mail: só administrador. */
export async function updateCustomerAction(_prev: ActionState, formData: FormData): Promise<ActionResult> {
  const ctx = await staffFor("customers.edit-basic");
  if (!ctx) return DENIED;

  const customerId = text(formData, "customerId", 40);
  if (!UUID.test(customerId)) return { ok: false, message: "Cliente inválido." };

  const raw = Object.fromEntries(FIELDS.map((f) => [f, text(formData, f, 260)])) as Record<(typeof FIELDS)[number], string>;
  const parsed = customerUpdateSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Confira os campos destacados.", fieldErrors: fieldErrorsOf(parsed.error), values: raw };
  }

  try {
    const db = getAdminClient();
    const { data: row, error } = await db
      .from("customers")
      .select("id, user_id, full_name, cpf, rg, birth_date, phone, email")
      .eq("id", customerId)
      .maybeSingle();
    if (error) throw error;
    if (!row) return { ok: false, message: "Cliente não encontrado." };

    const current: CustomerEditable = {
      fullName: row.full_name,
      cpf: row.cpf,
      rg: row.rg,
      birthDate: row.birth_date,
      phone: row.phone,
      email: row.email,
    };
    const { changes, forbidden } = planCustomerUpdate(current, parsed.data, ctx.staff.role);
    if (forbidden.length) {
      return {
        ok: false,
        message: `Só um administrador pode alterar: ${forbidden.map((f) => customerFieldLabels[f]).join(", ")}.`,
        values: raw,
      };
    }
    const changed = Object.keys(changes) as (keyof CustomerEditable)[];
    if (changed.length === 0) return { ok: true, message: "Nada mudou." };

    if (changes.cpf) {
      const { data: other } = await db.from("customers").select("id").eq("cpf", changes.cpf).neq("id", customerId).maybeSingle();
      if (other) return { ok: false, message: "Já existe outro cliente com este CPF.", fieldErrors: { cpf: "CPF já cadastrado." }, values: raw };
    }

    // E-mail é o login: muda primeiro na conta de acesso, depois no cadastro.
    let previousAuthEmail: string | null = null;
    if (changes.email && row.user_id) {
      const holder = await findAuthUserByEmail(db, changes.email);
      if (holder && holder.id !== row.user_id) {
        return { ok: false, message: "Este e-mail já é usado por outra conta.", fieldErrors: { email: "E-mail em uso." }, values: raw };
      }
      previousAuthEmail = row.email;
      await setAuthUserEmail(db, row.user_id, changes.email);
    }

    const update: Record<string, unknown> = {};
    if (changes.fullName !== undefined) update.full_name = changes.fullName;
    if (changes.cpf !== undefined) update.cpf = changes.cpf;
    if (changes.rg !== undefined) update.rg = changes.rg;
    if (changes.birthDate !== undefined) update.birth_date = changes.birthDate;
    if (changes.phone !== undefined) update.phone = changes.phone;
    if (changes.email !== undefined) update.email = changes.email;

    const { error: updateError } = await db.from("customers").update(update).eq("id", customerId);
    if (updateError) {
      if (previousAuthEmail && row.user_id) {
        await setAuthUserEmail(db, row.user_id, previousAuthEmail).catch((e) => logAdminError("cliente-email-reverter", e));
      }
      if (updateError.code === "23505") return { ok: false, message: "CPF ou e-mail já cadastrado em outro cliente.", values: raw };
      throw updateError;
    }

    // Só os NOMES dos campos alterados (nunca os valores) vão para o registro.
    await recordAuditSafely(ctx, { action: "customer.update", targetType: "customer", targetId: customerId, details: { fields: changed } });
  } catch (error) {
    logAdminError("cliente-editar", error);
    return { ...UNAVAILABLE, values: raw } as ActionResult;
  }

  revalidatePath(`/admin/clientes/${customerId}`);
  revalidatePath("/admin/clientes");
  return { ok: true, message: "Dados atualizados." };
}

/** Instalada/ativa, suspensa ou cancelada. */
export async function setSubscriptionStatusAction(_prev: ActionState, formData: FormData): Promise<ActionResult> {
  const ctx = await staffFor("subscriptions.status");
  if (!ctx) return DENIED;

  const parsed = subscriptionStatusSchema.safeParse({
    subscriptionId: text(formData, "subscriptionId", 40),
    status: text(formData, "status", 30),
  });
  if (!parsed.success) return { ok: false, message: "Ação inválida." };
  const { subscriptionId, status } = parsed.data;

  let customerId: string;
  try {
    const db = getAdminClient();
    const { data: sub, error } = await db
      .from("subscriptions")
      .select("id, customer_id, status, installed_at")
      .eq("id", subscriptionId)
      .maybeSingle();
    if (error) throw error;
    if (!sub) return { ok: false, message: "Assinatura não encontrada." };
    customerId = sub.customer_id;

    const from = sub.status as SubscriptionStatus;
    if (!allowedSubscriptionStatuses(from).includes(status)) {
      return { ok: false, message: "Essa mudança de status não é permitida." };
    }

    const update: Record<string, unknown> = { status };
    if (status === "ATIVA" && !sub.installed_at) update.installed_at = new Date().toISOString();

    const { data: updated, error: updateError } = await db
      .from("subscriptions")
      .update(update)
      .eq("id", subscriptionId)
      .eq("status", from)
      .select("id");
    if (updateError) throw updateError;
    if (!updated?.length) return { ok: false, message: "A assinatura foi alterada por outra pessoa. Recarregue a página." };

    await recordAuditSafely(ctx, {
      action: "subscription.status",
      targetType: "subscription",
      targetId: subscriptionId,
      details: { customerId, from, to: status },
    });
  } catch (error) {
    logAdminError("assinatura-status", error);
    return UNAVAILABLE;
  }

  revalidatePath(`/admin/clientes/${customerId}`);
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Status da assinatura atualizado." };
}

export type WifiRevealResult = { ok: true; password: string } | { ok: false; message: string };

/** Mostra a senha do Wi-Fi para a equipe. Só se o registro da consulta for gravado. */
export async function revealCustomerWifiAction(subscriptionId: string): Promise<WifiRevealResult> {
  const ctx = await staffFor("wifi.reveal");
  if (!ctx) return { ok: false, message: DENIED.message };
  if (typeof subscriptionId !== "string" || !UUID.test(subscriptionId)) return { ok: false, message: "Assinatura inválida." };
  if (!rateLimit(`staff-wifi:${ctx.userId}`, 20, 10 * 60_000).allowed) {
    return { ok: false, message: "Muitas consultas seguidas. Aguarde alguns minutos." };
  }

  try {
    const db = getAdminClient();
    const { data, error } = await db
      .from("subscriptions")
      .select("id, customer_id, wifi_password_encrypted")
      .eq("id", subscriptionId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return { ok: false, message: "Assinatura não encontrada." };
    if (!data.wifi_password_encrypted) return { ok: false, message: "Wi-Fi ainda não cadastrado." };

    // Registro ANTES de mostrar: sem registro, sem senha.
    await recordAudit(ctx, {
      action: "wifi.reveal",
      targetType: "subscription",
      targetId: data.id,
      details: { customerId: data.customer_id },
    });
    return { ok: true, password: decryptSecret(data.wifi_password_encrypted as string) };
  } catch (error) {
    logAdminError("wifi-revelar", error);
    return { ok: false, message: "Não foi possível mostrar a senha agora." };
  }
}

/** Nova senha provisória para o cliente (ex.: esqueceu a senha). */
export async function resetCustomerAccessAction(_prev: ActionState, formData: FormData): Promise<ActionResult> {
  const ctx = await staffFor("customers.reset-access");
  if (!ctx) return DENIED;

  const customerId = text(formData, "customerId", 40);
  if (!UUID.test(customerId)) return { ok: false, message: "Cliente inválido." };
  if (!rateLimit(`reset-customer:${ctx.userId}`, 10, 10 * 60_000).allowed) {
    return { ok: false, message: "Muitas trocas seguidas. Aguarde alguns minutos." };
  }

  try {
    const db = getAdminClient();
    const { data: row, error } = await db.from("customers").select("id, user_id").eq("id", customerId).maybeSingle();
    if (error) throw error;
    if (!row) return { ok: false, message: "Cliente não encontrado." };
    if (!row.user_id) return { ok: false, message: "Este cliente não tem conta de acesso." };

    const temporaryPassword = generateTemporaryPassword();
    await setAuthUserPassword(db, row.user_id, temporaryPassword);
    const { error: flagError } = await db.from("customers").update({ must_change_password: true }).eq("id", customerId);
    if (flagError) throw flagError;

    await recordAuditSafely(ctx, { action: "customer.reset-access", targetType: "customer", targetId: customerId });
    revalidatePath(`/admin/clientes/${customerId}`);
    return {
      ok: true,
      message: "Nova senha provisória gerada. A senha anterior deixou de funcionar.",
      temporaryPassword,
    };
  } catch (error) {
    logAdminError("cliente-nova-senha", error);
    return UNAVAILABLE;
  }
}
