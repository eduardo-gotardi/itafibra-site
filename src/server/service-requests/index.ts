import "server-only";

import path from "node:path";

import { LocalFileLeadRepository } from "@/server/leads/local-file-repository";
import type { LeadRepository } from "@/server/leads/repository";
import { SupabaseLeadRepository } from "@/server/leads/supabase-repository";

import { LocalFileServiceRequestRepository } from "./local-file-repository";
import type { ServiceRequestRepository } from "./repository";
import { SupabaseServiceRequestRepository } from "./supabase-repository";

export class StorageNotConfiguredError extends Error {
  constructor() {
    super("Armazenamento não configurado (SERVICE_REQUESTS_STORE).");
    this.name = "StorageNotConfiguredError";
  }
}

let requests: ServiceRequestRepository | null = null;
let leads: LeadRepository | null = null;

function localDir(): string {
  return process.env.LOCAL_DATA_DIR ?? path.join(process.cwd(), ".data");
}

/**
 * Seleciona o adaptador pelo ambiente, de forma explícita.
 * - "local-file": arquivos JSON locais (demonstração, até a Fase 3)
 * - "supabase": banco Supabase (Fase 3, exige NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY)
 */
export function getServiceRequestRepository(): ServiceRequestRepository {
  if (requests) return requests;
  const store = process.env.SERVICE_REQUESTS_STORE;
  if (store === "supabase") {
    requests = new SupabaseServiceRequestRepository();
  } else if (store === "local-file") {
    requests = new LocalFileServiceRequestRepository(path.join(localDir(), "service-requests.json"));
  } else {
    throw new StorageNotConfiguredError();
  }
  return requests;
}

export function getLeadRepository(): LeadRepository {
  if (leads) return leads;
  const store = process.env.SERVICE_REQUESTS_STORE;
  if (store === "supabase") {
    leads = new SupabaseLeadRepository();
  } else if (store === "local-file") {
    leads = new LocalFileLeadRepository(path.join(localDir(), "leads.json"));
  } else {
    throw new StorageNotConfiguredError();
  }
  return leads;
}
