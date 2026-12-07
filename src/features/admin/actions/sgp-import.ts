"use server";

import { revalidatePath } from "next/cache";

import { fieldErrorsOf } from "@/features/customer-area/schemas";
import { importCustomerFromSgp, type ImportDeps } from "@/features/customers/import-from-sgp";
import { parseImportCandidates, type SgpImportPrefill } from "@/features/payments/sgp";
import { isValidCpf, onlyDigits } from "@/lib/validation/br";
import { generateTemporaryPassword } from "@/server/auth/temporary-password";
import { createAuthUser, findAuthUserByEmail, setAuthUserPassword } from "@/server/auth/users";
import { encryptSecret } from "@/server/crypto/secret-box";
import { rateLimit } from "@/server/rate-limit";
import { sgpConfig, sgpConsultarCliente, sgpErrorKind } from "@/server/sgp/client";
import { getAdminClient } from "@/server/supabase/admin-client";

import { DENIED, staffFor, text, UNAVAILABLE, type ActionResult, type ActionState } from "../action-utils";
import { recordAuditSafely } from "../audit";
import { sgpImportSchema } from "../schemas";

function logImport(where: string, error: unknown) {
  console.error(`[admin] ${where}: ${sgpErrorKind(error)}`);
}

/* ------------------------------- Consulta ------------------------------- */

export type SgpImportCandidate = SgpImportPrefill & { linked: boolean };

export type SgpLookupResult =
  | {
      ok: true;
      cpf: string;
      candidates: SgpImportCandidate[];
      /** Cliente que já existe no site com este CPF */
      existing: { id: string; fullName: string; email: string; hasAccess: boolean } | null;
    }
  | { ok: false; message: string };

/** Busca no SGP os contratos de um CPF, para importar. */
export async function lookupSgpImportAction(rawCpf: string): Promise<SgpLookupResult> {
  const ctx = await staffFor("sgp.import");
  if (!ctx) return { ok: false, message: DENIED.message };
  const cpf = onlyDigits(String(rawCpf ?? "").slice(0, 20));
  if (cpf.length === 14) return { ok: false, message: "Clientes com CNPJ ainda não podem ser importados pelo site." };
  if (!isValidCpf(cpf)) return { ok: false, message: "CPF inválido. Confira os números." };
  if (!rateLimit(`sgp-lookup:${ctx.userId}`, 40, 10 * 60_000).allowed) {
    return { ok: false, message: "Muitas consultas seguidas. Aguarde alguns minutos." };
  }
  if (!sgpConfig()) return { ok: false, message: "A integração com o SGP não está configurada." };

  try {
    const candidates = parseImportCandidates(await sgpConsultarCliente(cpf), cpf);
    const db = getAdminClient();
    const [linkedRows, customer] = await Promise.all([
      candidates.length
        ? db.from("subscriptions").select("sgp_contract_id").in("sgp_contract_id", candidates.map((c) => c.contractId))
        : Promise.resolve({ data: [], error: null }),
      db.from("customers").select("id, full_name, email, user_id").eq("cpf", cpf).maybeSingle(),
    ]);
    if (linkedRows.error) throw linkedRows.error;
    if (customer.error) throw customer.error;
    const linked = new Set((linkedRows.data ?? []).map((r) => r.sgp_contract_id as number));
    return {
      ok: true,
      cpf,
      candidates: candidates.map((c) => ({ ...c, linked: linked.has(c.contractId) })),
      existing: customer.data
        ? {
            id: customer.data.id as string,
            fullName: customer.data.full_name as string,
            email: customer.data.email as string,
            hasAccess: Boolean(customer.data.user_id),
          }
        : null,
    };
  } catch (error) {
    logImport("sgp-importar-consulta", error);
    return { ok: false, message: "Não foi possível consultar o SGP agora. Tente novamente." };
  }
}

/* ------------------------------- Importação ------------------------------- */

const FIELDS = [
  "contractId",
  "fullName",
  "cpf",
  "rg",
  "birthDate",
  "phone",
  "email",
  "cep",
  "state",
  "city",
  "district",
  "street",
  "number",
  "complement",
  "reference",
  "planId",
  "dueDay",
  "wifiSsid",
  "wifiPassword",
] as const;

function importDeps(): ImportDeps {
  const db = getAdminClient();
  const must = <T,>(where: string, r: { data: T; error: { code?: string } | null }): T => {
    if (r.error) throw new Error(`${where}: ${r.error.code ?? "unknown"}`);
    return r.data;
  };
  return {
    findAuthUserByEmail: (email) => findAuthUserByEmail(db, email),
    createAuthUser: ({ email, password, fullName }) => createAuthUser(db, { email, password, fullName, origin: "approval" }),
    setAuthUserPassword: (userId, password) => setAuthUserPassword(db, userId, password),
    deleteAuthUser: async (userId) => {
      const { error } = await db.auth.admin.deleteUser(userId);
      if (error) throw new Error(`auth.deleteUser: ${error.code ?? error.name}`);
    },
    findCustomerByCpf: async (cpf) => {
      const row = must("customers", await db.from("customers").select("id, user_id, email").eq("cpf", cpf).maybeSingle());
      return row ? { id: row.id as string, userId: (row.user_id as string | null) ?? null, email: row.email as string } : null;
    },
    findCustomerByUserId: async (userId) => {
      const row = must("customers", await db.from("customers").select("id, cpf").eq("user_id", userId).maybeSingle());
      return row ? { id: row.id as string, cpf: row.cpf as string } : null;
    },
    insertCustomer: async (row) => {
      const data = must("customers", await db.from("customers").insert(row).select("id").single());
      return (data as { id: string }).id;
    },
    deleteCustomer: async (customerId) => {
      must("customers", await db.from("customers").delete().eq("id", customerId));
    },
    linkCustomerUser: async (customerId, userId) => {
      must("customers", await db.from("customers").update({ user_id: userId, must_change_password: true }).eq("id", customerId));
    },
    isContractLinked: async (contractId) => {
      const row = must("subscriptions", await db.from("subscriptions").select("id").eq("sgp_contract_id", contractId).maybeSingle());
      return Boolean(row);
    },
    insertSubscription: async (row) => {
      const { data, error } = await db.from("subscriptions").insert(row).select("id").single();
      if (error?.code === "23505") return "duplicate";
      if (error || !data) throw new Error(`subscriptions: ${error?.code ?? "unknown"}`);
      return data.id as string;
    },
    generatePassword: generateTemporaryPassword,
    now: () => new Date(),
  };
}

/** Importa o cliente do SGP: cadastro + acesso + assinatura ligada ao contrato. */
export async function importSgpCustomerAction(_prev: ActionState, formData: FormData): Promise<ActionResult> {
  const ctx = await staffFor("sgp.import");
  if (!ctx) return DENIED;

  const raw = Object.fromEntries(FIELDS.map((f) => [f, text(formData, f, 260)])) as Record<(typeof FIELDS)[number], string>;
  const values = { ...raw, wifiPassword: "" }; // senha do Wi-Fi nunca volta para a tela
  const parsed = sgpImportSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Confira os campos destacados.", fieldErrors: fieldErrorsOf(parsed.error), values };
  }
  const d = parsed.data;
  if (!rateLimit(`sgp-import:${ctx.userId}`, 20, 10 * 60_000).allowed) {
    return { ok: false, message: "Muitas importações seguidas. Aguarde alguns minutos.", values };
  }
  if (!sgpConfig()) return { ok: false, message: "A integração com o SGP não está configurada.", values };

  try {
    // O contrato precisa existir no SGP com ESTE CPF (consultado agora, no servidor)
    const candidates = parseImportCandidates(await sgpConsultarCliente(d.cpf), d.cpf);
    if (!candidates.some((c) => c.contractId === d.contractId)) {
      return { ok: false, message: "Este contrato não aparece no SGP com este CPF. Faça a busca de novo.", values };
    }

    const db = getAdminClient();
    const { data: plan, error: planError } = await db
      .from("plans")
      .select("id, name, speed_mbps, monthly_price_cents")
      .eq("id", d.planId)
      .maybeSingle();
    if (planError) throw planError;
    if (!plan) return { ok: false, message: "Escolha um plano do site.", fieldErrors: { planId: "Plano inválido." }, values };

    const result = await importCustomerFromSgp(
      {
        contractId: d.contractId,
        cpf: d.cpf,
        fullName: d.fullName,
        rg: d.rg,
        birthDate: d.birthDate,
        phone: d.phone,
        email: d.email,
        plan: {
          id: plan.id as string,
          name: plan.name as string,
          speedMbps: (plan.speed_mbps as number | null) ?? null,
          monthlyPriceCents: plan.monthly_price_cents as number,
        },
        dueDay: d.dueDay,
        address: d.address,
        wifi: d.wifi ? { ssid: d.wifi.ssid, passwordEncrypted: encryptSecret(d.wifi.password) } : null,
        linkedBy: ctx.userId,
      },
      importDeps(),
    );
    if (!result.ok) return { ok: false, message: result.message, values };

    // Só ids e o número do contrato: nada de dados pessoais no registro
    await recordAuditSafely(ctx, {
      action: "customer.import-sgp",
      targetType: "customer",
      targetId: result.customerId,
      details: { contractId: d.contractId, subscriptionId: result.subscriptionId, existingCustomer: result.existingCustomer },
    });

    revalidatePath("/admin/clientes");
    revalidatePath(`/admin/clientes/${result.customerId}`);
    return {
      ok: true,
      message: result.existingCustomer
        ? "O cliente já existia no site: o contrato foi adicionado à conta dele."
        : "Cliente importado. Entregue o login e a senha provisória ao cliente.",
      customerId: result.customerId,
      login: result.login,
      temporaryPassword: result.temporaryPassword ?? undefined,
    };
  } catch (error) {
    logImport("sgp-importar", error);
    return { ...UNAVAILABLE, values } as ActionResult;
  }
}
