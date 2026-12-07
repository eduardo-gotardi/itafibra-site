import { z } from "zod";

// Mensagens padrão do zod em português (para erros não personalizados).
z.config(z.locales.pt());

import { hiringConfig } from "@/config/hiring";
import { contract } from "@/content/contract";
import {
  checkBirthDate,
  checkPhone,
  checkSsid,
  checkWifiPassword,
  isBrazilState,
  isValidCep,
  isValidCpf,
  isValidFullName,
  isValidRg,
} from "@/lib/validation/br";

/**
 * Schemas do formulário de contratação, compartilhados entre o cliente
 * (validação por etapa) e o servidor (validação completa, fonte da verdade).
 * Todos os campos trafegam como texto; a normalização acontece no servidor.
 */

const required = (label: string) => z.string().trim().min(1, `Informe ${label}.`);

const phoneMessages = {
  length: "Telefone incompleto. Informe DDD + número.",
  ddd: "DDD inválido.",
  mobile: "Celular deve começar com 9 após o DDD.",
  landline: "Número de telefone inválido.",
} as const;

const birthMessages = {
  format: "Data inválida. Confira dia, mês e ano (DD/MM/AAAA).",
  future: "A data de nascimento não pode ser no futuro.",
  underage: `O titular precisa ter pelo menos ${hiringConfig.minAge} anos.`,
  "too-old": "Confira o ano de nascimento.",
} as const;

export const personalSchema = z.object({
  fullName: required("o nome completo").refine(isValidFullName, "Informe nome e sobrenome, apenas letras."),
  cpf: required("o CPF").refine(isValidCpf, "CPF inválido. Confira os números digitados."),
  /** Opcional: só é validado quando preenchido */
  rg: z
    .string()
    .trim()
    .refine((v) => v === "" || isValidRg(v), "RG inválido. Use apenas números (e X, se houver)."),
  birthDate: required("a data de nascimento").superRefine((value, ctx) => {
    const result = checkBirthDate(value, hiringConfig.minAge);
    if (!result.ok) ctx.addIssue({ code: "custom", message: birthMessages[result.reason] });
  }),
  phone: required("o telefone").superRefine((value, ctx) => {
    const result = checkPhone(value);
    if (!result.ok) ctx.addIssue({ code: "custom", message: phoneMessages[result.reason] });
  }),
  /** Login da área do cliente */
  email: required("o e-mail")
    .max(254, "E-mail muito longo.")
    .refine((v) => z.email().safeParse(v.toLowerCase()).success, "E-mail inválido. Confira o endereço digitado."),
});

export const addressSchema = z.object({
  cep: required("o CEP").refine(isValidCep, "CEP inválido. Informe os 8 dígitos."),
  state: required("o estado").refine(isBrazilState, "Selecione um estado válido."),
  city: required("a cidade").max(80, "Nome da cidade muito longo."),
  district: required("o bairro").max(80, "Nome do bairro muito longo."),
  street: required("a rua").max(120, "Nome da rua muito longo."),
  number: required("o número (ou S/N)")
    .max(10, "Número muito longo.")
    .refine((v) => /^(\d+[A-Za-z]?|S\/?N)$/i.test(v.trim()), "Use apenas o número (ex.: 120, 45A) ou S/N."),
  complement: z.string().trim().max(60, "Complemento muito longo."),
  reference: z.string().trim().max(120, "Ponto de referência muito longo."),
});

export const planSchema = z.object({
  planId: z.string().min(1, "Selecione um plano."),
  dueDay: z
    .string()
    .min(1, "Selecione o dia de vencimento.")
    .refine((v) => (hiringConfig.dueDays as readonly number[]).includes(Number(v)), "Dia de vencimento inválido."),
});

const ssidMessages = {
  length: "O nome da rede deve ter de 2 a 32 caracteres.",
  charset: "Use apenas letras sem acento, números e símbolos comuns.",
  spaces: "O nome não pode começar nem terminar com espaço.",
} as const;

const wifiPasswordMessages = {
  length: `A senha deve ter de 8 a ${hiringConfig.wifiPasswordMaxLength} caracteres.`,
  charset: "Use apenas letras sem acento, números e símbolos comuns.",
  weak: "A senha precisa ter letras e números.",
  "same-as-ssid": "A senha não pode ser igual ao nome da rede.",
} as const;

export const wifiSchema = z
  .object({
    wifiSsid: z.string().superRefine((value, ctx) => {
      const result = checkSsid(value);
      if (!result.ok) ctx.addIssue({ code: "custom", message: ssidMessages[result.reason] });
    }),
    wifiPassword: z.string(),
  })
  .superRefine((data, ctx) => {
    const result = checkWifiPassword(data.wifiPassword, data.wifiSsid, hiringConfig.wifiPasswordMaxLength);
    if (!result.ok) ctx.addIssue({ code: "custom", path: ["wifiPassword"], message: wifiPasswordMessages[result.reason] });
  });

export const confirmationSchema = z.object({
  acceptTerms: z.boolean().refine((v) => v === true, "É necessário aceitar os termos para enviar a solicitação."),
  /** Obrigatório apenas quando o contrato oficial estiver publicado */
  acceptContract: z
    .boolean()
    .refine((v) => !contract.available || v === true, "É necessário ler e aceitar o contrato."),
});

/** Schema completo (servidor). */
export const hiringFormSchema = z.object({
  ...personalSchema.shape,
  ...addressSchema.shape,
  ...planSchema.shape,
  ...confirmationSchema.shape,
  wifiSsid: z.string(),
  wifiPassword: z.string(),
  /** Chave de idempotência gerada por sessão do formulário */
  submissionKey: z.uuid("Sessão do formulário inválida. Recarregue a página."),
  /** Campo-isca: deve chegar vazio (bots costumam preenchê-lo) */
  hpExtra: z.string().optional(),
}).superRefine((data, ctx) => {
  const wifi = wifiSchema.safeParse({ wifiSsid: data.wifiSsid, wifiPassword: data.wifiPassword });
  if (!wifi.success) for (const issue of wifi.error.issues) ctx.addIssue({ ...issue, code: "custom" });
});

export type HiringFormValues = z.input<typeof hiringFormSchema>;

/** Campos de cada etapa, na ordem do formulário. */
export const stepFields = {
  personal: Object.keys(personalSchema.shape),
  address: Object.keys(addressSchema.shape),
  plan: Object.keys(planSchema.shape),
  wifi: ["wifiSsid", "wifiPassword"],
  confirmation: ["acceptTerms", "acceptContract"],
} as const satisfies Record<string, readonly string[]>;
