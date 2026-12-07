import { z } from "zod";

z.config(z.locales.pt());

/**
 * Validações da área do cliente, compartilhadas entre formulários e
 * Server Actions (o servidor sempre revalida).
 */

export const CUSTOMER_AREA_HOME = "/area-do-cliente";
export const CUSTOMER_LOGIN_PATH = "/area-do-cliente/entrar";

/** Aceita apenas caminhos internos da área do cliente (evita redirecionamento aberto). */
export function safeNextPath(next: unknown): string {
  if (typeof next !== "string") return CUSTOMER_AREA_HOME;
  const inArea =
    next === CUSTOMER_AREA_HOME || next.startsWith(`${CUSTOMER_AREA_HOME}/`) || next.startsWith(`${CUSTOMER_AREA_HOME}?`);
  if (!inArea) return CUSTOMER_AREA_HOME;
  if (next.startsWith("//") || next.includes("\\") || next.includes("://")) return CUSTOMER_AREA_HOME;
  if (next.startsWith(CUSTOMER_LOGIN_PATH)) return CUSTOMER_AREA_HOME;
  return next;
}

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Informe o e-mail.")
    .max(254, "E-mail muito longo.")
    .pipe(z.email("E-mail inválido.")),
  password: z.string().min(1, "Informe a senha.").max(72, "Senha muito longa."),
});

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 72;

export const newPasswordSchema = z
  .object({
    /** Exigida em trocas voluntárias; dispensada na troca obrigatória do 1º acesso */
    currentPassword: z.string().max(PASSWORD_MAX),
    password: z
      .string()
      .min(PASSWORD_MIN, `A nova senha deve ter pelo menos ${PASSWORD_MIN} caracteres.`)
      .max(PASSWORD_MAX, `A nova senha deve ter no máximo ${PASSWORD_MAX} caracteres.`)
      .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Use letras e números na nova senha."),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "As senhas não conferem." })
  .refine((d) => d.password !== d.currentPassword, {
    path: ["password"],
    message: "A nova senha precisa ser diferente da atual.",
  });

export const SUPPORT_CATEGORIES = [
  "SEM_CONEXAO",
  "LENTIDAO",
  "WIFI",
  "ALTERACAO_CADASTRAL",
  "FINANCEIRO",
  "OUTRO",
] as const;

export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export const supportCategoryLabels: Record<SupportCategory, string> = {
  SEM_CONEXAO: "Sem conexão",
  LENTIDAO: "Internet lenta",
  WIFI: "Wi-Fi (rede ou senha)",
  ALTERACAO_CADASTRAL: "Alteração de dados cadastrais",
  FINANCEIRO: "Vencimento ou mensalidade",
  OUTRO: "Outro assunto",
};

export const supportRequestSchema = z.object({
  category: z.enum(SUPPORT_CATEGORIES, "Selecione o assunto."),
  subject: z
    .string()
    .trim()
    .min(3, "Descreva o assunto em poucas palavras.")
    .max(120, "Assunto muito longo (máx. 120 caracteres)."),
  description: z
    .string()
    .trim()
    .min(10, "Conte um pouco mais (mínimo de 10 caracteres).")
    .max(2000, "Descrição muito longa (máx. 2000 caracteres)."),
  /** Opcional: instalação relacionada. A posse é conferida no servidor. */
  subscriptionId: z.union([z.literal(""), z.uuid()]).optional(),
});

export type SupportRequestInput = z.input<typeof supportRequestSchema>;

/** Primeiro erro de cada campo, no formato usado pelos formulários. */
export function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    out[key] ??= issue.message;
  }
  return out;
}
