import type { SupportStatus } from "@/features/customer-area/data";

/**
 * Regras dos chamados de suporte (Fase 6, versão básica), sem dependência
 * de framework ou banco (testadas em tests/support.test.ts).
 *
 * A conversa de verdade acontece pelo WhatsApp. No painel a equipe só muda a
 * situação do chamado e, se quiser, deixa uma resposta curta que o cliente vê.
 */

/** Rótulos para a equipe (o cliente vê os de customer-area/data). */
export const staffSupportStatusLabels: Record<SupportStatus, string> = {
  ABERTO: "Novo",
  EM_ATENDIMENTO: "Em atendimento",
  AGUARDANDO_CLIENTE: "Aguardando cliente",
  RESOLVIDO: "Resolvido",
  FECHADO: "Encerrado",
};

export const staffSupportTone: Record<SupportStatus, "info" | "warning" | "success" | "neutral"> = {
  ABERTO: "warning",
  EM_ATENDIMENTO: "info",
  AGUARDANDO_CLIENTE: "info",
  RESOLVIDO: "success",
  FECHADO: "neutral",
};

/**
 * Para onde a equipe pode levar o chamado. "Aguardando cliente" não é
 * oferecido: o site não tem como o cliente responder (isso é pelo WhatsApp).
 * Resolvido e encerrado podem ser reabertos (voltam para "em atendimento").
 */
const SUPPORT_TRANSITIONS: Record<SupportStatus, readonly SupportStatus[]> = {
  ABERTO: ["EM_ATENDIMENTO", "RESOLVIDO", "FECHADO"],
  EM_ATENDIMENTO: ["RESOLVIDO", "FECHADO"],
  AGUARDANDO_CLIENTE: ["EM_ATENDIMENTO", "RESOLVIDO", "FECHADO"],
  RESOLVIDO: ["EM_ATENDIMENTO", "FECHADO"],
  FECHADO: ["EM_ATENDIMENTO"],
};

export function allowedSupportStatuses(from: SupportStatus): readonly SupportStatus[] {
  return SUPPORT_TRANSITIONS[from] ?? [];
}

/** Texto da opção no formulário da equipe. */
export function supportStatusOptionLabel(from: SupportStatus, to: SupportStatus): string {
  if (to === "EM_ATENDIMENTO" && (from === "RESOLVIDO" || from === "FECHADO")) return "Reabrir (em atendimento)";
  return staffSupportStatusLabels[to];
}

export const OPEN_SUPPORT_STATUSES: readonly SupportStatus[] = ["ABERTO", "EM_ATENDIMENTO", "AGUARDANDO_CLIENTE"];
export const CLOSED_SUPPORT_STATUSES: readonly SupportStatus[] = ["RESOLVIDO", "FECHADO"];

export const SUPPORT_REPLY_MAX = 1000;

/** Resposta da equipe: sem espaços sobrando; vazia vira "sem resposta". */
export function normalizeReply(raw: string | null | undefined): string | null {
  const text = (raw ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text ? text : null;
}

export type SupportUpdatePlan =
  | { ok: false; message: string }
  | {
      ok: true;
      statusChanged: boolean;
      replyChanged: boolean;
      next: { status: SupportStatus; reply: string | null };
    };

/** Confere o que mudou no chamado e se a mudança de situação é permitida. */
export function planSupportUpdate(
  current: { status: SupportStatus; reply: string | null },
  input: { status: SupportStatus; reply: string | null | undefined },
): SupportUpdatePlan {
  const reply = normalizeReply(input.reply);
  if (reply && reply.length > SUPPORT_REPLY_MAX) {
    return { ok: false, message: `A resposta pode ter até ${SUPPORT_REPLY_MAX} caracteres.` };
  }
  const statusChanged = input.status !== current.status;
  if (statusChanged && !allowedSupportStatuses(current.status).includes(input.status)) {
    return {
      ok: false,
      message: `Um chamado "${staffSupportStatusLabels[current.status]}" não pode passar para "${staffSupportStatusLabels[input.status]}".`,
    };
  }
  const replyChanged = reply !== (current.reply ?? null);
  if (!statusChanged && !replyChanged) return { ok: false, message: "Nada foi alterado." };
  return { ok: true, statusChanged, replyChanged, next: { status: input.status, reply } };
}

/** "há 5 min", "há 3 h", "há 2 dias" (relógio injetável para testes). */
export function formatAge(iso: string, now: Date = new Date()): string {
  const diff = now.getTime() - new Date(iso).getTime();
  if (!Number.isFinite(diff) || diff < 60_000) return "agora";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "há 1 dia" : `há ${days} dias`;
}
