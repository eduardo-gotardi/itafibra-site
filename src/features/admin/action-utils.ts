import "server-only";

import type { Permission } from "./permissions";
import { can } from "./permissions";
import { requireStaff, type StaffContext } from "./session";

/** Resultado padrão das ações do painel. */
export type ActionResult =
  | {
      ok: true;
      message: string;
      /** Senha provisória: mostrada uma vez na tela, nunca em URL, log ou registro */
      temporaryPassword?: string;
      /** Login que acompanha a senha provisória */
      login?: string;
      /** Para links de continuação (ex.: ficha do cliente recém-aprovado) */
      customerId?: string;
      /** Aviso extra (ex.: resultado do envio ao SGP depois da aprovação) */
      notice?: { tone: "success" | "warning"; text: string };
    }
  | { ok: false; message: string; fieldErrors?: Record<string, string>; values?: Record<string, string> };

export type ActionState = ActionResult | undefined;

export const DENIED: ActionResult = { ok: false, message: "Seu perfil não tem permissão para esta ação." };
export const UNAVAILABLE: ActionResult = { ok: false, message: "Não foi possível concluir agora. Tente novamente." };

/**
 * Toda Server Action do painel começa aqui: sessão válida, conta da equipe
 * ativa (senão redireciona) e a permissão pedida (senão devolve DENIED).
 */
export async function staffFor(permission: Permission): Promise<StaffContext | null> {
  const ctx = await requireStaff();
  return can(ctx.staff.role, permission) ? ctx : null;
}

/** Só o tipo do erro: nada de dados pessoais nos logs. */
export function logAdminError(where: string, error: unknown) {
  const e = error as { name?: string; code?: string; message?: string } | null;
  console.error(`[admin] ${where}: ${e?.code ?? e?.name ?? "Error"}`);
}

export function text(formData: FormData, name: string, max = 2000): string {
  return String(formData.get(name) ?? "").slice(0, max);
}
