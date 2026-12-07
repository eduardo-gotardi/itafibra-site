import "server-only";

import { randomBytes } from "node:crypto";

import type { SubscriptionForSgp, SendToSgpDeps, SyncStatus } from "@/features/customers/send-to-sgp";
import { parseContracts } from "@/features/payments/sgp";
import type { PrecadastroConfig } from "@/features/payments/sgp-precadastro";
import { decryptSecret } from "@/server/crypto/secret-box";
import { getAdminClient } from "@/server/supabase/admin-client";

import { SgpError, sgpConfig, sgpConsultarCliente, sgpCriarPreCadastro, sgpListarVencimentos } from "./client";

/**
 * Configuração do envio automático (IDs internos do SGP da empresa).
 * Sem SGP_FORMA_COBRANCA_ID o envio fica desligado: o SGP não efetiva o
 * cadastro sem forma de cobrança.
 */
function envId(name: string): number | null {
  const raw = process.env[name]?.trim();
  if (!raw || !/^\d{1,9}$/.test(raw)) return null;
  const n = Number(raw);
  return n > 0 ? n : null;
}

export function precadastroConfig(): PrecadastroConfig | null {
  if (!sgpConfig()) return null;
  const billingMethodId = envId("SGP_FORMA_COBRANCA_ID");
  if (!billingMethodId) return null;
  return {
    billingMethodId,
    portadorId: envId("SGP_PORTADOR_ID"),
    popId: envId("SGP_POP_ID"),
    sellerId: envId("SGP_VENDEDOR_ID"),
  };
}

export function isPrecadastroEnabled(): boolean {
  return precadastroConfig() !== null;
}

type Joined<T> = T | T[] | null;
const one = <T,>(value: Joined<T>): T | null => (Array.isArray(value) ? (value[0] ?? null) : value);

export function supabaseSendToSgpDeps(options: { actorId: string | null }): SendToSgpDeps {
  const db = getAdminClient();
  return {
    config: precadastroConfig(),

    loadSubscription: async (id) => {
      const { data, error } = await db
        .from("subscriptions")
        .select(
          "id, plan_id, plan_name, due_day, cep, state, city, district, street, number, complement, reference, wifi_ssid, wifi_password_encrypted, sgp_contract_id, sgp_sync_status, sgp_sync_message, sgp_sync_at, customers(full_name, cpf, rg, birth_date, phone, email), service_requests(protocol)",
        )
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(`subscriptions: ${error.code ?? "unknown"}`);
      if (!data) return null;
      const c = one(data.customers as Joined<Record<string, string | null>>);
      const r = one(data.service_requests as Joined<{ protocol: string }>);
      if (!c) return null;
      const sub: SubscriptionForSgp = {
        id: data.id as string,
        protocol: r?.protocol ?? null,
        planId: data.plan_id as string,
        planName: data.plan_name as string,
        dueDay: data.due_day as number,
        contractId: (data.sgp_contract_id as number | null) ?? null,
        syncStatus: (data.sgp_sync_status as SyncStatus | null) ?? null,
        syncMessage: (data.sgp_sync_message as string | null) ?? null,
        syncAt: (data.sgp_sync_at as string | null) ?? null,
        customer: {
          fullName: c.full_name ?? "",
          cpf: c.cpf ?? "",
          rg: c.rg ?? null,
          birthDate: c.birth_date ?? "",
          phone: c.phone ?? "",
          email: c.email ?? "",
        },
        address: {
          cep: data.cep as string,
          state: data.state as string,
          city: data.city as string,
          district: data.district as string,
          street: data.street as string,
          number: data.number as string,
          complement: (data.complement as string | null) ?? null,
          reference: (data.reference as string | null) ?? null,
        },
        wifi:
          data.wifi_ssid && data.wifi_password_encrypted
            ? { ssid: data.wifi_ssid as string, passwordEncrypted: data.wifi_password_encrypted as string }
            : null,
      };
      return sub;
    },

    findSgpPlanId: async (planId) => {
      const { data, error } = await db.from("sgp_plan_links").select("sgp_plan_id").eq("plan_id", planId).maybeSingle();
      if (error) throw new Error(`sgp_plan_links: ${error.code ?? "unknown"}`);
      return (data?.sgp_plan_id as number | undefined) ?? null;
    },

    claim: async (id, seen) => {
      let query = db
        .from("subscriptions")
        .update({ sgp_sync_status: "enviando", sgp_sync_message: null, sgp_sync_at: new Date().toISOString() })
        .eq("id", id)
        .is("sgp_contract_id", null);
      query = seen.status === null ? query.is("sgp_sync_status", null) : query.eq("sgp_sync_status", seen.status);
      query = seen.at === null ? query.is("sgp_sync_at", null) : query.eq("sgp_sync_at", seen.at);
      const { data, error } = await query.select("id");
      if (error) throw new Error(`subscriptions: ${error.code ?? "unknown"}`);
      return Boolean(data?.length);
    },

    finish: async (id, patch) => {
      const update: Record<string, unknown> = {
        sgp_sync_status: patch.status,
        sgp_sync_message: patch.message.slice(0, 300),
        sgp_sync_at: new Date().toISOString(),
      };
      if (patch.precadastroId !== undefined) update.sgp_precadastro_id = patch.precadastroId;
      if (patch.clientId !== undefined) update.sgp_client_id = patch.clientId;
      if (patch.login !== undefined) update.sgp_pppoe_login = patch.login?.slice(0, 40) ?? null;
      const { error } = await db.from("subscriptions").update(update).eq("id", id);
      if (error) throw new Error(`subscriptions: ${error.code ?? "unknown"}`);
    },

    linkContract: async (id, contractId) => {
      const { data, error } = await db
        .from("subscriptions")
        .update({ sgp_contract_id: contractId, sgp_linked_at: new Date().toISOString(), sgp_linked_by: options.actorId })
        .eq("id", id)
        .is("sgp_contract_id", null)
        .select("id");
      if (error) {
        if (error.code === "23505") return "taken";
        throw new Error(`subscriptions: ${error.code ?? "unknown"}`);
      }
      return data?.length ? "ok" : "changed";
    },

    contractsOfCpf: async (cpf) => parseContracts(await sgpConsultarCliente(cpf), cpf).map((c) => c.contractId),
    listDueDays: () => sgpListarVencimentos(),
    createPrecadastro: (fields) => sgpCriarPreCadastro(fields),
    decrypt: (payload) => decryptSecret(payload),
    // Senha do PPPoE: só letras e números (evita problema de escape em equipamentos)
    generateSecret: () => randomBytes(12).toString("base64url").replace(/[^A-Za-z0-9]/g, "").slice(0, 12).padEnd(12, "7"),
    errorKind: (error) =>
      error instanceof SgpError ? (error.kind === "timeout" ? "timeout" : error.kind === "auth" ? "auth" : "other") : "other",
    now: () => new Date(),
  };
}
