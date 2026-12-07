import { z } from "zod";

import { addressSchema, personalSchema, planSchema } from "@/features/hiring/schema";
import { checkBirthDate, checkSsid, checkWifiPassword, normalizeRg, onlyDigits } from "@/lib/validation/br";
import { hiringConfig } from "@/config/hiring";

z.config(z.locales.pt());

/**
 * Validações do painel. O servidor sempre revalida; nada que venha do
 * navegador é usado sem passar por aqui.
 */

export const ADMIN_HOME = "/admin";
export const ADMIN_LOGIN_PATH = "/admin/entrar";

const uuid = z.uuid("Registro inválido.");
const protocol = z.string().regex(/^ITF-\d{8}-[A-Z0-9]{6}$/, "Protocolo inválido.");
const note = z.string().trim().max(500, "Observação muito longa (máx. 500 caracteres).");

/* --------------------------------- Pedidos --------------------------------- */

export const requestDecisionSchema = z
  .object({
    protocol,
    decision: z.enum(["EM_ANALISE", "CORRECAO_SOLICITADA", "REJEITADA", "CANCELADA"], "Escolha uma ação."),
    note,
  })
  .refine((d) => d.decision === "EM_ANALISE" || d.note.length >= 5, {
    path: ["note"],
    message: "Explique o motivo (mínimo de 5 caracteres).",
  });

export const leadStatusSchema = z.object({
  leadId: uuid,
  status: z.enum(["INCOMPLETO", "CONTATADO", "DESCARTADO"], "Status inválido."),
});

/* -------------------------------- Clientes -------------------------------- */

/** Mesmas regras do formulário de contratação, já normalizadas. */
export const customerUpdateSchema = personalSchema.transform((d) => {
  const birth = checkBirthDate(d.birthDate, hiringConfig.minAge);
  return {
    fullName: d.fullName.trim().replace(/\s+/g, " "),
    cpf: onlyDigits(d.cpf),
    rg: d.rg.trim() ? normalizeRg(d.rg) : null,
    birthDate: birth.ok ? birth.iso : "",
    phone: onlyDigits(d.phone),
    email: d.email.trim().toLowerCase(),
  };
});

export const subscriptionStatusSchema = z.object({
  subscriptionId: uuid,
  status: z.enum(["AGUARDANDO_INSTALACAO", "ATIVA", "SUSPENSA", "CANCELADA"], "Status inválido."),
});

/* --------------------------- Importar do SGP --------------------------- */

const wifiOptionalMessages = {
  ssid: "O nome da rede deve ter de 2 a 32 caracteres, sem acento.",
  password: `A senha do Wi-Fi deve ter de 8 a ${hiringConfig.wifiPasswordMaxLength} caracteres, com letras e números, diferente do nome da rede.`,
  pair: "Preencha o nome e a senha do Wi-Fi, ou deixe os dois em branco.",
} as const;

/**
 * Importação de cliente do SGP. O CPF vem do formulário só para localizar o
 * contrato: o servidor confere de novo no SGP que o contrato é desse CPF.
 */
export const sgpImportSchema = personalSchema
  .extend({
    ...addressSchema.shape,
    ...planSchema.shape,
    contractId: z.string().regex(/^\d{1,10}$/, "Contrato inválido.").transform(Number),
    wifiSsid: z.string().trim().max(32, wifiOptionalMessages.ssid),
    wifiPassword: z.string().max(64, wifiOptionalMessages.password),
  })
  .superRefine((d, ctx) => {
    const hasSsid = d.wifiSsid !== "";
    const hasPassword = d.wifiPassword !== "";
    if (hasSsid !== hasPassword) {
      ctx.addIssue({ code: "custom", path: [hasSsid ? "wifiPassword" : "wifiSsid"], message: wifiOptionalMessages.pair });
      return;
    }
    if (!hasSsid) return;
    if (!checkSsid(d.wifiSsid).ok) ctx.addIssue({ code: "custom", path: ["wifiSsid"], message: wifiOptionalMessages.ssid });
    if (!checkWifiPassword(d.wifiPassword, d.wifiSsid, hiringConfig.wifiPasswordMaxLength).ok) {
      ctx.addIssue({ code: "custom", path: ["wifiPassword"], message: wifiOptionalMessages.password });
    }
  })
  .transform((d) => {
    const birth = checkBirthDate(d.birthDate, hiringConfig.minAge);
    return {
      contractId: d.contractId,
      fullName: d.fullName.trim().replace(/\s+/g, " "),
      cpf: onlyDigits(d.cpf),
      rg: d.rg.trim() ? normalizeRg(d.rg) : null,
      birthDate: birth.ok ? birth.iso : "",
      phone: onlyDigits(d.phone),
      email: d.email.trim().toLowerCase(),
      planId: d.planId,
      dueDay: Number(d.dueDay),
      address: {
        cep: onlyDigits(d.cep),
        state: d.state.trim().toUpperCase(),
        city: d.city.trim(),
        district: d.district.trim(),
        street: d.street.trim(),
        number: d.number.trim().toUpperCase(),
        complement: d.complement.trim() || null,
        reference: d.reference.trim() || null,
      },
      wifi: d.wifiSsid ? { ssid: d.wifiSsid, password: d.wifiPassword } : null,
    };
  });

/* --------------------------------- Planos --------------------------------- */

const centsFromBRL = z
  .string()
  .trim()
  .min(1, "Informe a mensalidade.")
  .transform((v, ctx) => {
    const normalized = v.replace(/[R$\s.]/g, "").replace(",", ".");
    const value = Number(normalized);
    if (!/^\d+(\.\d{1,2})?$/.test(normalized) || !Number.isFinite(value) || value <= 0 || value > 10000) {
      ctx.addIssue({ code: "custom", message: "Valor inválido. Ex.: 99,90" });
      return z.NEVER;
    }
    return Math.round(value * 100);
  });

/** Atendimento de chamado: situação + resposta curta (o limite fino fica em planSupportUpdate). */
export const supportUpdateSchema = z.object({
  id: uuid,
  /** updated_at lido na tela: impede sobrescrever a mudança de outra pessoa */
  updatedAt: z.string().max(40).regex(/^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/, "Recarregue a página."),
  status: z.enum(["ABERTO", "EM_ATENDIMENTO", "AGUARDANDO_CLIENTE", "RESOLVIDO", "FECHADO"], "Situação inválida."),
  reply: z.string().max(1200, "Resposta muito longa (máx. 1000 caracteres)."),
});

export const planFormSchema = z.object({
  /** Vazio ao criar; o id nunca muda depois */
  id: z.union([z.literal(""), z.string().regex(/^plan-[a-z0-9-]{2,50}$/, "Plano inválido.")]),
  name: z.string().trim().min(2, "Informe o nome.").max(40, "Nome muito longo."),
  category: z.enum(["fidelidade", "sem-fidelidade", "radio"], "Escolha a categoria."),
  speedMbps: z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === "") return null;
      const n = Number(v);
      if (!Number.isInteger(n) || n <= 0 || n > 100000) {
        ctx.addIssue({ code: "custom", message: "Velocidade inválida (número inteiro em Mbps)." });
        return z.NEVER;
      }
      return n;
    }),
  price: centsFromBRL,
  description: z.string().trim().max(300, "Descrição muito longa (máx. 300 caracteres)."),
  benefits: z
    .string()
    .transform((v) =>
      v
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
    )
    .refine((list) => list.length <= 8, "Use no máximo 8 benefícios.")
    .refine((list) => list.every((b) => b.length <= 80), "Cada benefício pode ter até 80 caracteres."),
  featured: z.boolean(),
  featuredLabel: z.string().trim().max(30, "Rótulo muito longo."),
  status: z.enum(["disponivel", "indisponivel", "sob-consulta"], "Escolha a disponibilidade."),
  sortOrder: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const n = Number(v || "0");
      if (!Number.isInteger(n) || n < 0 || n > 999) {
        ctx.addIssue({ code: "custom", message: "Use um número de 0 a 999." });
        return z.NEVER;
      }
      return n;
    }),
});

export type PlanFormData = z.output<typeof planFormSchema>;

/** "700 Mega" + fidelidade → "plan-700-mega-fidelidade" */
export function planIdFor(name: string, category: string): string {
  const slug = slugify(`${name} ${category}`);
  return `plan-${slug}`.slice(0, 45).replace(/-+$/, "");
}

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/* ------------------------------- Funcionários ------------------------------- */

export const staffCreateSchema = z.object({
  fullName: z.string().trim().min(2, "Informe o nome.").max(120, "Nome muito longo."),
  email: z.string().trim().toLowerCase().max(254, "E-mail muito longo.").pipe(z.email("E-mail inválido.")),
  role: z.enum(["admin", "atendente"], "Escolha o perfil."),
});

export const staffUpdateSchema = z.object({
  userId: uuid,
  role: z.enum(["admin", "atendente"], "Escolha o perfil."),
  active: z.boolean(),
});
