"use server";

import { revalidatePath } from "next/cache";

import { fieldErrorsOf } from "@/features/customer-area/schemas";
import { generateTemporaryPassword } from "@/server/auth/temporary-password";
import { createAuthUser, findAuthUserByEmail, setAuthUserBlocked, setAuthUserPassword } from "@/server/auth/users";
import { rateLimit } from "@/server/rate-limit";
import { getAdminClient } from "@/server/supabase/admin-client";

import { DENIED, logAdminError, staffFor, text, UNAVAILABLE, type ActionResult, type ActionState } from "../action-utils";
import { recordAuditSafely } from "../audit";
import { checkStaffChange, staffRoleLabels, type StaffRole } from "../permissions";
import { staffCreateSchema, staffUpdateSchema } from "../schemas";

const STAFF_PATH = "/admin/funcionarios";

/** Cadastra um funcionário com senha provisória (troca obrigatória no 1º acesso). */
export async function createStaffAction(_prev: ActionState, formData: FormData): Promise<ActionResult> {
  const ctx = await staffFor("staff.manage");
  if (!ctx) return DENIED;

  const raw = { fullName: text(formData, "fullName", 200), email: text(formData, "email", 260), role: text(formData, "role", 20) };
  const parsed = staffCreateSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "Confira os campos destacados.", fieldErrors: fieldErrorsOf(parsed.error), values: raw };
  const { fullName, email, role } = parsed.data;

  if (!rateLimit(`staff-create:${ctx.userId}`, 10, 60 * 60_000).allowed) {
    return { ok: false, message: "Muitos cadastros seguidos. Aguarde um pouco.", values: raw };
  }

  const db = getAdminClient();
  let createdUserId: string | null = null;
  try {
    if (await findAuthUserByEmail(db, email)) {
      return { ok: false, message: "Já existe uma conta com este e-mail.", fieldErrors: { email: "E-mail em uso." }, values: raw };
    }
    const temporaryPassword = generateTemporaryPassword();
    createdUserId = await createAuthUser(db, { email, password: temporaryPassword, fullName, origin: "staff" });

    const { error } = await db.from("staff_profiles").insert({
      user_id: createdUserId,
      full_name: fullName,
      email,
      role,
      active: true,
      must_change_password: true,
    });
    if (error) throw error;

    await recordAuditSafely(ctx, {
      action: "staff.create",
      targetType: "staff",
      targetId: createdUserId,
      targetLabel: fullName,
      details: { role },
    });
    revalidatePath(STAFF_PATH);
    return { ok: true, message: `${fullName} foi cadastrado(a) como ${staffRoleLabels[role]}.`, temporaryPassword, login: email };
  } catch (error) {
    // Desfaz a conta criada se o perfil não pôde ser gravado.
    if (createdUserId) {
      const { error: deleteError } = await db.auth.admin.deleteUser(createdUserId);
      if (deleteError) logAdminError("funcionario-desfazer", deleteError);
    }
    logAdminError("funcionario-criar", error);
    return { ...UNAVAILABLE, values: raw } as ActionResult;
  }
}

/** Muda perfil (administrador/atendente) ou ativa/desativa a conta. */
export async function updateStaffAction(_prev: ActionState, formData: FormData): Promise<ActionResult> {
  const ctx = await staffFor("staff.manage");
  if (!ctx) return DENIED;

  const parsed = staffUpdateSchema.safeParse({
    userId: text(formData, "userId", 40),
    role: text(formData, "role", 20),
    active: formData.get("active") === "true",
  });
  if (!parsed.success) return { ok: false, message: "Dados inválidos." };
  const next = parsed.data;

  try {
    const db = getAdminClient();
    const [{ data: target, error }, { count, error: countError }] = await Promise.all([
      db.from("staff_profiles").select("user_id, full_name, role, active").eq("user_id", next.userId).maybeSingle(),
      db.from("staff_profiles").select("user_id", { count: "exact", head: true }).eq("role", "admin").eq("active", true),
    ]);
    if (error) throw error;
    if (countError) throw countError;
    if (!target) return { ok: false, message: "Funcionário não encontrado." };

    const check = checkStaffChange({
      actorId: ctx.userId,
      target: { userId: target.user_id, role: target.role as StaffRole, active: target.active },
      next: { role: next.role, active: next.active },
      activeAdminCount: count ?? 0,
    });
    if (!check.ok) return { ok: false, message: check.message };
    if (target.role === next.role && target.active === next.active) return { ok: true, message: "Nada mudou." };

    // Bloqueia o login antes de desativar; libera depois de reativar.
    if (target.active && !next.active) await setAuthUserBlocked(db, next.userId, true);
    const { error: updateError } = await db
      .from("staff_profiles")
      .update({ role: next.role, active: next.active })
      .eq("user_id", next.userId);
    if (updateError) throw updateError;
    if (!target.active && next.active) await setAuthUserBlocked(db, next.userId, false);

    await recordAuditSafely(ctx, {
      action: "staff.update",
      targetType: "staff",
      targetId: next.userId,
      targetLabel: target.full_name,
      details: { roleFrom: target.role, roleTo: next.role, activeFrom: target.active, activeTo: next.active },
    });
  } catch (error) {
    logAdminError("funcionario-alterar", error);
    return UNAVAILABLE;
  }

  revalidatePath(STAFF_PATH);
  return { ok: true, message: next.active ? "Funcionário atualizado." : "Conta desativada. O acesso ao painel foi bloqueado." };
}

/** Nova senha provisória para outro funcionário. */
export async function resetStaffPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionResult> {
  const ctx = await staffFor("staff.manage");
  if (!ctx) return DENIED;

  const userId = text(formData, "userId", 40);
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return { ok: false, message: "Funcionário inválido." };
  if (userId === ctx.userId) return { ok: false, message: "Para trocar a sua própria senha, use “Minha conta”." };
  if (!rateLimit(`staff-reset:${ctx.userId}`, 10, 10 * 60_000).allowed) {
    return { ok: false, message: "Muitas trocas seguidas. Aguarde alguns minutos." };
  }

  try {
    const db = getAdminClient();
    const { data: target, error } = await db
      .from("staff_profiles")
      .select("user_id, full_name, active, email")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    if (!target) return { ok: false, message: "Funcionário não encontrado." };
    if (!target.active) return { ok: false, message: "Reative a conta antes de gerar uma nova senha." };

    const temporaryPassword = generateTemporaryPassword();
    await setAuthUserPassword(db, userId, temporaryPassword);
    const { error: flagError } = await db.from("staff_profiles").update({ must_change_password: true }).eq("user_id", userId);
    if (flagError) throw flagError;

    await recordAuditSafely(ctx, { action: "staff.reset-password", targetType: "staff", targetId: userId, targetLabel: target.full_name });
    revalidatePath(STAFF_PATH);
    return { ok: true, message: `Nova senha provisória de ${target.full_name}.`, temporaryPassword, login: target.email ?? undefined };
  } catch (error) {
    logAdminError("funcionario-nova-senha", error);
    return UNAVAILABLE;
  }
}
